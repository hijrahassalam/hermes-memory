/**
 * @fileoverview User profile management — stores structured user data,
 * supports auto-extraction from conversations, and provides formatted
 * output for system prompt injection.
 *
 * @module hermes-memory/profile
 */

/**
 * Patterns for auto-extracting user profile data from messages.
 */
const EXTRACT_PATTERNS = {
  name: [
    /(?:my\s+name\s+is|call\s+me)\s+([A-Z][a-z]+)(?:\s+and\b|\s*,|\s*\.|\s*$)/i,
    /^([A-Z][a-z]+)\s+here\b/i,
  ],
  age: [
    /(?:i'?m|i\s+am)\s+(\d{1,3})\s+(?:years?\s+old|yo\b)/i,
    /age[d]?\s*[:=]\s*(\d{1,3})/i,
  ],
  location: [
    /(?:i\s+(?:live\s+in|am\s+(?:from|based\s+in)))\s+([A-Z][A-Za-z\s]+?)(?:\s+and\s|\s*$)/i,
  ],
  occupation: [
    /(?:i'?m|i\s+am|my\s+job\s+is|i\s+work\s+as)\s+(?:a|an)\s+(.+?)(?:\.|,|$)/i,
  ],
  language: [
    /(?:i\s+speak|i(?:'?m)?\s+(?:a\s+)?(?:native|fluent)\s+(?:in\s+)?)(.+?)(?:\.|,|$)/i,
  ],
};

/**
 * UserProfile — stores structured user data with auto-extraction support.
 */
export class UserProfile {
  constructor() {
    /** @type {Object} Profile data store */
    this.data = {};
    /** @type {Set<string>} Fields that were auto-extracted (vs manually set) */
    this.autoFields = new Set();
  }

  /**
   * Set a profile field.
   *
   * @param {string} key - Field name (e.g., 'name', 'age', 'preference_food')
   * @param {*} value - Field value
   */
  set(key, value) {
    this.data[key] = value;
    this.autoFields.delete(key); // Manual set overrides auto
  }

  /**
   * Get a profile field.
   *
   * @param {string} key - Field name
   * @returns {*} Field value or undefined
   */
  get(key) {
    return this.data[key];
  }

  /**
   * Get the full profile as a plain object.
   *
   * @returns {Object} Profile data
   */
  getAll() {
    return { ...this.data };
  }

  /**
   * Format the profile as a string suitable for injection into a system prompt.
   *
   * @param {Object} [options={}]
   * @param {boolean} [options.includeAutoNote=true] - Note which fields were auto-extracted
   * @returns {string} Formatted profile string
   */
  toPromptString(options = {}) {
    const { includeAutoNote = true } = options;
    const entries = Object.entries(this.data);

    if (entries.length === 0) {
      return '[No user profile data available]';
    }

    const lines = ['User Profile:'];
    for (const [key, value] of entries) {
      const autoNote = includeAutoNote && this.autoFields.has(key) ? ' (auto-detected)' : '';
      lines.push(`  - ${key}: ${value}${autoNote}`);
    }

    return lines.join('\n');
  }

  /**
   * Auto-extract profile data from a user message.
   * Uses pattern matching to detect names, ages, locations, etc.
   *
   * @param {string} messageText - Raw user message text
   * @returns {Object} Extracted fields (also stored in profile)
   */
  autoExtract(messageText) {
    if (!messageText) return {};

    const extracted = {};

    for (const [field, patterns] of Object.entries(EXTRACT_PATTERNS)) {
      // Don't overwrite manually set fields
      if (this.data[field] && !this.autoFields.has(field)) continue;

      for (const pattern of patterns) {
        const match = messageText.match(pattern);
        if (match && match[1]) {
          const value = match[1].trim();
          // Only extract if it looks reasonable
          if (value.length >= 2 && value.length <= 100) {
            extracted[field] = value;
            this.data[field] = value;
            this.autoFields.add(field);
            break; // First match wins
          }
        }
      }
    }

    return extracted;
  }

  /**
   * Import profile data from an object (e.g., from persisted storage).
   *
   * @param {Object} data - Profile data to import
   */
  import(data) {
    if (data && typeof data === 'object') {
      Object.assign(this.data, data);
    }
  }

  /**
   * Clear all profile data.
   */
  clear() {
    this.data = {};
    this.autoFields.clear();
  }

  /**
   * Get the number of profile fields.
   *
   * @returns {number} Field count
   */
  get size() {
    return Object.keys(this.data).length;
  }
}
