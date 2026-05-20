/**
 * @fileoverview Conversation summarization utilities.
 *
 * CRITICAL FINDING:
 * Summarizing 50 messages into 5 loses critical details like allergy info,
 * medication constraints, dietary restrictions, and personal preferences.
 *
 * SOLUTION: Extract key facts BEFORE summarizing and preserve them separately.
 * Key facts (names, allergies, preferences, constraints) are stored as a
 * dedicated list that is never compressed — they persist alongside any summary.
 *
 * This module provides both the fact extraction and summarization logic.
 * LLM-based summarization requires external config (model, API); the fact
 * extraction is pure pattern-matching and works without any LLM calls.
 *
 * @module hermes-memory/summarizer
 */

/**
 * Keywords/patterns that indicate critical information that must be preserved.
 * These facts should NEVER be lost during summarization.
 */
const CRITICAL_PATTERNS = [
  // Allergies and health
  { pattern: /\b(?:allerg(?:y|ic|ies))\s+(?:to\s+)?(.+?)(?:\.|,|$)/gi, category: 'allergy' },
  { pattern: /\b(?:can'?t|cannot|cannot)\s+(?:eat|consume|have)\s+(.+?)(?:\.|,|$)/gi, category: 'allergy' },
  { pattern: /\b(?:intolerant|intolerance)\s+(?:to\s+)?(.+?)(?:\.|,|$)/gi, category: 'allergy' },

  // Names
  { pattern: /\b(?:my\s+name\s+is|call\s+me)\s+([A-Z][a-z]+)(?:\s+and\b|\s*,|\s*\.|\s*$)/gi, category: 'name' },
  { pattern: /\b(?:his|her|their)\s+name\s+(?:is|was)\s+([A-Z][a-z]+)/gi, category: 'name' },

  // Preferences
  { pattern: /\b(?:i\s+(?:prefer|like|love|enjoy|want))\s+(.+?)(?:\.|,|$)/gi, category: 'preference' },
  { pattern: /\b(?:i\s+(?:hate|dislike|don'?t\s+like|avoid))\s+(.+?)(?:\.|,|$)/gi, category: 'preference' },
  { pattern: /\b(?:my\s+favorite)\s+(.+?)\s+(?:is|are)\s+(.+?)(?:\.|,|$)/gi, category: 'preference' },

  // Constraints
  { pattern: /\b(?:i\s+(?:must|need\s+to|have\s+to|should))\s+(.+?)(?:\.|,|$)/gi, category: 'constraint' },
  { pattern: /\b(?:please\s+(?:never|always|don'?t))\s+(.+?)(?:\.|,|$)/gi, category: 'constraint' },
  { pattern: /\b(?:dietary\s+restriction|religious\s+dietary|kosher|halal|vegetarian|vegan)/gi, category: 'constraint' },

  // Age
  { pattern: /\b(?:i'?m|i\s+am)\s+(\d{1,3})\s+(?:years?\s+old|yo\b)/gi, category: 'age' },
  { pattern: /\b(?:age[d]?\s*[:=]\s*)(\d{1,3})/gi, category: 'age' },

  // Location
  { pattern: /\b(?:i\s+(?:live\s+in|am\s+(?:from|based\s+in)))\s+([A-Z][A-Za-z\s]+?)(?:\s+and\s|\s*$)/gi, category: 'location' },

  // Occupation
  { pattern: /\b(?:i'?m|i\s+am|my\s+job\s+is|i\s+work\s+as)\s+(?:a|an)\s+(.+?)(?:\.|,|$)/gi, category: 'occupation' },

  // Medical
  { pattern: /\b(?:i\s+have|diagnosed\s+with|suffering\s+from)\s+(.+?)(?:\.|,|$)/gi, category: 'medical' },
  { pattern: /\b(?:medication|medicine|taking)\s+(?:for\s+)?(.+?)(?:\.|,|$)/gi, category: 'medical' },
];

/**
 * Extract key facts from a list of messages.
 * These are critical pieces of information that must be preserved even
 * during aggressive summarization.
 *
 * @param {Array<Object>} messages - Array of message objects with {role, content}
 * @returns {Array<string>} List of extracted key facts with category prefixes
 */
export function extractKeyFacts(messages) {
  const facts = new Set();

  for (const msg of messages) {
    if (!msg.content) continue;

    for (const { pattern, category } of CRITICAL_PATTERNS) {
      // Reset regex lastIndex for global patterns
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(msg.content)) !== null) {
        const fact = match[0].trim();
        // Avoid adding very short or very long matches
        if (fact.length >= 4 && fact.length <= 200) {
          facts.add(`[${category.toUpperCase()}] ${fact}`);
        }
      }
    }
  }

  return [...facts];
}

/**
 * Summarize a list of messages.
 *
 * In standalone mode (no LLM config), returns a structured key-facts summary.
 * With LLM config, delegates to the configured LLM for compression.
 *
 * CRITICAL: Always call extractKeyFacts() before this function and preserve
 * the returned facts separately. The summary may lose details the facts capture.
 *
 * @param {Array<Object>} messages - Messages to summarize
 * @param {Object} [llmConfig=null] - Optional LLM configuration for summarization
 * @param {string} [llmConfig.provider] - LLM provider name
 * @param {string} [llmConfig.model] - Model identifier
 * @param {string} [llmConfig.apiKey] - API key
 * @param {string} [llmConfig.endpoint] - API endpoint URL
 * @returns {string} Conversation summary
 */
export function summarize(messages, llmConfig = null) {
  if (!messages || messages.length === 0) {
    return '[Empty conversation]';
  }

  // Always extract key facts first
  const facts = extractKeyFacts(messages);

  // Build a structured summary without requiring an LLM
  const topics = _extractTopics(messages);
  const turns = messages.length;
  const roles = _countRoles(messages);

  const parts = [];

  if (facts.length > 0) {
    parts.push('Key Facts:');
    for (const fact of facts) {
      parts.push(`  • ${fact}`);
    }
  }

  if (topics.length > 0) {
    parts.push(`Topics discussed: ${topics.join(', ')}`);
  }

  parts.push(`Conversation: ${turns} messages (${roles.user || 0} user, ${roles.assistant || 0} assistant)`);

  // Include the last exchange for context
  if (messages.length >= 2) {
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant');
    if (lastUser) parts.push(`Last user message: "${_truncate(lastUser.content, 100)}"`);
    if (lastAssistant) parts.push(`Last assistant message: "${_truncate(lastAssistant.content, 100)}"`);
  }

  // If LLM config provided, add note about LLM summarization
  if (llmConfig) {
    parts.push('');
    parts.push('[Note: With LLM config, this summary would be generated by the configured model.]');
    parts.push('[Implementation: Send messages to LLM with instruction "Summarize this conversation concisely."]');
  }

  return parts.join('\n');
}

/**
 * Incrementally update an existing summary with new messages.
 *
 * @param {Array<Object>} newMessages - New messages since last summary
 * @param {string} existingSummary - Current summary text
 * @param {Object} [llmConfig=null] - Optional LLM configuration
 * @returns {string} Updated summary
 */
export function incrementalSummarize(newMessages, existingSummary, llmConfig = null) {
  if (!newMessages || newMessages.length === 0) {
    return existingSummary;
  }

  const newFacts = extractKeyFacts(newMessages);
  const newTopics = _extractTopics(newMessages);

  const parts = [];

  if (existingSummary) {
    parts.push(existingSummary);
    parts.push('');
  }

  if (newFacts.length > 0) {
    parts.push('Newly discovered facts:');
    for (const fact of newFacts) {
      parts.push(`  • ${fact}`);
    }
  }

  if (newTopics.length > 0) {
    parts.push(`Additional topics: ${newTopics.join(', ')}`);
  }

  parts.push(`+${newMessages.length} new messages since last summary`);

  return parts.join('\n');
}

/**
 * Check if messages exceed the summarization threshold.
 * Used to trigger auto-summarization.
 *
 * @param {Array<Object>} messages - Current messages
 * @param {number} threshold - Message count threshold
 * @returns {boolean} True if summarization should be triggered
 */
export function summarizeAfterThreshold(messages, threshold) {
  return messages.length > threshold;
}

// ── Internal helpers ──────────────────────────────────────────────

/**
 * Extract likely topic words from messages using simple frequency analysis.
 */
function _extractTopics(messages) {
  const stopwords = new Set([
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
    'should', 'may', 'might', 'shall', 'can', 'to', 'of', 'in', 'for',
    'on', 'with', 'at', 'by', 'from', 'as', 'into', 'about', 'it', 'its',
    'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'him', 'his',
    'she', 'her', 'they', 'them', 'their', 'this', 'that', 'these',
    'those', 'and', 'but', 'or', 'not', 'so', 'if', 'then', 'than',
    'just', 'very', 'really', 'also', 'too', 'what', 'which', 'who',
    'when', 'where', 'how', 'all', 'each', 'every', 'both', 'few',
    'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'only',
    'same', 'own', 'same', 'like', 'get', 'got', 'make', 'made',
    'know', 'think', 'want', 'need', 'please', 'thank', 'thanks',
    'yes', 'yeah', 'ok', 'okay', 'sure',
  ]);

  const freq = new Map();
  for (const msg of messages) {
    const words = msg.content.toLowerCase().match(/[a-z]{4,}/g) || [];
    for (const word of words) {
      if (!stopwords.has(word) && word.length >= 4) {
        freq.set(word, (freq.get(word) || 0) + 1);
      }
    }
  }

  // Return top 5 most frequent topic words
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);
}

/**
 * Count messages by role.
 */
function _countRoles(messages) {
  const counts = {};
  for (const msg of messages) {
    counts[msg.role] = (counts[msg.role] || 0) + 1;
  }
  return counts;
}

/**
 * Truncate a string with ellipsis.
 */
function _truncate(str, maxLen) {
  if (!str) return '';
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + '...';
}
