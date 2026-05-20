/**
 * @fileoverview Main module for hermes-memory — a conversation memory framework
 * for LLM agents. Provides a unified API for managing multi-turn conversation
 * context, user profiles, summarization, and semantic memory retrieval.
 *
 * Zero external dependencies. ESM throughout.
 *
 * @module hermes-memory
 */

import { ConversationBuffer } from './conversation.js';
import { extractKeyFacts, summarizeAfterThreshold } from './summarizer.js';
import { UserProfile } from './profile.js';
import { MemoryRetrieval } from './retrieval.js';
import { buildContext } from './context.js';
import { Storage } from './storage.js';

/**
 * Create a new memory instance for managing LLM conversation context.
 *
 * @param {Object} config - Configuration options
 * @param {number} [config.maxMessages=200] - Maximum messages to retain in buffer
 * @param {number} [config.maxTokens=4000] - Default token budget for context
 * @param {number} [config.summarizeThreshold=50] - Auto-summarize after this many messages
 * @param {string} [config.storagePath=null] - File path for persistent storage
 * @param {boolean} [config.autoSave=true] - Auto-save on every message add
 * @param {string} [config.conversationId='default'] - Default conversation ID
 * @param {number} [config.maxBackups=5] - Number of backup files to retain
 * @returns {Object} Memory API with all public methods
 */
export function createMemory(config = {}) {
  const {
    maxMessages = 200,
    maxTokens = 4000,
    summarizeThreshold = 50,
    storagePath = null,
    autoSave = true,
    conversationId = 'default',
    maxBackups = 5,
  } = config;

  // Initialize internal components
  const buffer = new ConversationBuffer({ maxMessages });
  const profile = new UserProfile();
  const retrieval = new MemoryRetrieval();
  const storage = new Storage({ path: storagePath, maxBackups });

  // Track conversation state
  let summary = '';
  let keyFacts = [];
  let conversations = new Map(); // Multi-conversation support
  conversations.set(conversationId, buffer);

  // Load from storage if path provided
  if (storagePath) {
    try {
      const saved = storage.load();
      if (saved) {
        _restoreFromData(saved);
      }
    } catch {
      // No saved data yet — fresh start
    }
  }

  /**
   * Add a message to the conversation buffer.
   *
   * @param {string} role - Message role: 'user', 'assistant', or 'system'
   * @param {string} content - Message content
   * @param {Object} [metadata={}] - Optional metadata (e.g., source, importance)
   * @param {string} [convId] - Conversation ID (defaults to configured default)
   */
  function addMessage(role, content, metadata = {}, convId = null) {
    const cid = convId || conversationId;
    let buf = conversations.get(cid);
    if (!buf) {
      buf = new ConversationBuffer({ maxMessages });
      conversations.set(cid, buf);
    }

    buf.addMessage(role, content, metadata);

    // Build retrieval index from message
    retrieval.addDocument({
      id: `${cid}-${buf.messages.length - 1}`,
      text: content,
      role,
      timestamp: Date.now(),
      conversationId: cid,
    });

    // Auto-extract profile data from user messages
    if (role === 'user') {
      profile.autoExtract(content);
    }

    // Check if we need to summarize (only for default conversation)
    if (cid === conversationId && summarizeAfterThreshold(buf.messages, summarizeThreshold)) {
      const newKeyFacts = extractKeyFacts(buf.messages);
      keyFacts = _mergeKeyFacts(keyFacts, newKeyFacts);
      // Note: actual LLM summarization requires external config.
      // The framework extracts key facts automatically without LLM calls.
    }

    // Auto-save if configured
    if (autoSave && storagePath) {
      _persist();
    }
  }

  /**
   * Get optimized context for the current conversation.
   * Builds a context window respecting token budget with priority-based allocation.
   *
   * @param {number} [maxTokensOverride] - Override default token budget
   * @param {string} [convId] - Conversation ID
   * @returns {string} Formatted context string ready for injection
   */
  function getContext(maxTokensOverride, convId = null) {
    const cid = convId || conversationId;
    const buf = conversations.get(cid);
    if (!buf) return '';

    const budget = maxTokensOverride || maxTokens;
    return buildContext(
      buf.messages,
      profile,
      summary,
      budget,
      keyFacts
    );
  }

  /**
   * Get the current conversation summary.
   *
   * @param {string} [convId] - Conversation ID
   * @returns {string} Summary text
   */
  function getSummary(convId = null) {
    const cid = convId || conversationId;
    const buf = conversations.get(cid);
    if (!buf) return '';

    // If no LLM-generated summary, produce a key-facts-based summary
    if (!summary) {
      const facts = extractKeyFacts(buf.messages);
      if (facts.length > 0) {
        return `[Auto-extracted key facts]\n${facts.map(f => `- ${f}`).join('\n')}`;
      }
      return '[No summary available — conversation below threshold]';
    }
    return summary;
  }

  /**
   * Get the current user profile.
   *
   * @returns {Object} User profile object
   */
  function getUserProfile() {
    return profile.getAll();
  }

  /**
   * Set the user profile (partial or full update).
   *
   * @param {Object} profileData - Key-value pairs to update
   */
  function setUserProfile(profileData) {
    if (typeof profileData === 'object' && profileData !== null) {
      for (const [key, value] of Object.entries(profileData)) {
        profile.set(key, value);
      }
    }
    if (autoSave && storagePath) {
      _persist();
    }
  }

  /**
   * Search past messages using TF-IDF semantic retrieval.
   *
   * @param {string} query - Search query
   * @param {number} [topK=5] - Number of results to return
   * @param {Object} [filters={}] - Optional filters: { role, startDate, endDate }
   * @returns {Array<Object>} Ranked search results
   */
  function search(query, topK = 5, filters = {}) {
    return retrieval.search(query, topK, filters);
  }

  /**
   * Clear a conversation buffer.
   *
   * @param {string} [convId] - Conversation ID to clear
   */
  function clear(convId = null) {
    const cid = convId || conversationId;
    const buf = conversations.get(cid);
    if (buf) {
      buf.clear();
    }
    if (cid === conversationId) {
      summary = '';
      keyFacts = [];
    }
    if (autoSave && storagePath) {
      _persist();
    }
  }

  /**
   * Export all memory data as a serializable object.
   *
   * @returns {Object} Complete memory state
   */
  function exportData() {
    const convData = {};
    for (const [cid, buf] of conversations) {
      convData[cid] = buf.messages;
    }
    return {
      conversations: convData,
      profile: profile.getAll(),
      summary,
      keyFacts,
      exportedAt: new Date().toISOString(),
    };
  }

  /**
   * Import memory data from a previously exported object.
   *
   * @param {Object} data - Exported memory data
   */
  function importData(data) {
    if (!data) return;
    _restoreFromData(data);
    if (autoSave && storagePath) {
      _persist();
    }
  }

  // ── Internal helpers ──────────────────────────────────────────────

  /** Restore state from serialized data */
  function _restoreFromData(data) {
    if (data.conversations) {
      for (const [cid, messages] of Object.entries(data.conversations)) {
        let buf = conversations.get(cid);
        if (!buf) {
          buf = new ConversationBuffer({ maxMessages });
          conversations.set(cid, buf);
        }
        for (const msg of messages) {
          buf.addMessage(msg.role, msg.content, msg.metadata || {});
        }
      }
    }
    if (data.profile) {
      profile.import(data.profile);
    }
    if (data.summary) {
      summary = data.summary;
    }
    if (data.keyFacts) {
      keyFacts = data.keyFacts;
    }
  }

  /** Merge old and new key facts, deduplicating */
  function _mergeKeyFacts(existing, incoming) {
    const merged = new Set(existing);
    for (const fact of incoming) {
      merged.add(fact);
    }
    return [...merged];
  }

  /** Persist current state to storage */
  function _persist() {
    try {
      storage.save(exportData());
    } catch (err) {
      // Storage failure should not break memory operations
      console.error(`[hermes-memory] Failed to persist: ${err.message}`);
    }
  }

  // ── Public API ────────────────────────────────────────────────────

  return {
    addMessage,
    getContext,
    getSummary,
    getUserProfile,
    setUserProfile,
    search,
    clear,
    export: exportData,
    import: importData,
  };
}

// Re-export individual modules for advanced usage
export { ConversationBuffer } from './conversation.js';
export { UserProfile } from './profile.js';
export { MemoryRetrieval } from './retrieval.js';
export { buildContext } from './context.js';
export { Storage } from './storage.js';
export * from './summarizer.js';
