/**
 * @fileoverview Conversation buffer — stores messages with timestamps,
 * supports token-budgeted context retrieval, and automatic trimming.
 *
 * Token estimation: ~4 characters per token (standard English approximation).
 * This is a reasonable heuristic for GPT-style tokenizers without requiring
 * external dependencies.
 *
 * @module hermes-memory/conversation
 */

/**
 * Estimate the number of tokens in a string.
 * Uses the standard heuristic: 1 token ≈ 4 characters for English text.
 *
 * @param {string} text - Text to estimate
 * @returns {number} Estimated token count
 */
export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * ConversationBuffer — a bounded, timestamped message store.
 *
 * Each message is stored as:
 * ```json
 * { "role": "user", "content": "Hello", "timestamp": 1700000000000, "metadata": {} }
 * ```
 */
export class ConversationBuffer {
  /**
   * @param {Object} options
   * @param {number} [options.maxMessages=200] - Maximum messages before auto-trim
   */
  constructor({ maxMessages = 200 } = {}) {
    this.maxMessages = maxMessages;
    this.messages = [];
  }

  /**
   * Append a message to the buffer.
   *
   * @param {string} role - 'user', 'assistant', or 'system'
   * @param {string} content - Message text
   * @param {Object} [metadata={}] - Arbitrary metadata (importance, source, etc.)
   */
  addMessage(role, content, metadata = {}) {
    const message = {
      role,
      content,
      timestamp: Date.now(),
      metadata,
    };
    this.messages.push(message);
    this.trim();
  }

  /**
   * Get the N most recent messages.
   *
   * @param {number} n - Number of recent messages
   * @returns {Array<Object>} Recent messages
   */
  getRecent(n) {
    return this.messages.slice(-n);
  }

  /**
   * Get messages that fit within a token budget.
   * Works backwards from the most recent message, including as many as possible.
   *
   * @param {number} maxTokens - Token budget
   * @returns {Array<Object>} Messages that fit in budget
   */
  getContext(maxTokens) {
    const result = [];
    let tokenCount = 0;

    // Walk backwards from most recent
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const msg = this.messages[i];
      const msgTokens = estimateTokens(msg.content);

      if (tokenCount + msgTokens > maxTokens) {
        break;
      }

      result.unshift(msg);
      tokenCount += msgTokens;
    }

    return result;
  }

  /**
   * Trim the buffer to maxMessages, removing oldest messages first.
   */
  trim() {
    while (this.messages.length > this.maxMessages) {
      this.messages.shift();
    }
  }

  /**
   * Clear all messages from the buffer.
   */
  clear() {
    this.messages = [];
  }

  /**
   * Get total estimated tokens across all messages.
   *
   * @returns {number} Total token estimate
   */
  totalTokens() {
    return this.messages.reduce((sum, msg) => sum + estimateTokens(msg.content), 0);
  }

  /**
   * Get the number of messages in the buffer.
   *
   * @returns {number} Message count
   */
  get length() {
    return this.messages.length;
  }
}
