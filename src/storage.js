/**
 * @fileoverview Persistence layer — save/load conversation memory to JSON files,
 * with backup management and multi-conversation support.
 *
 * @module hermes-memory/storage
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';

/**
 * Storage — handles persistence of memory data to the filesystem.
 */
export class Storage {
  /**
   * @param {Object} options
   * @param {string} [options.path=null] - Base path for storage files
   * @param {number} [options.maxBackups=5] - Maximum backup files to retain
   */
  constructor({ path = null, maxBackups = 5 } = {}) {
    this.path = path;
    this.maxBackups = maxBackups;
  }

  /**
   * Save data to the configured storage path.
   * Creates parent directories if needed.
   * Manages backups of previous saves.
   *
   * @param {Object} data - Data to persist
   * @throws {Error} If save fails
   */
  save(data) {
    if (!this.path) {
      throw new Error('[hermes-memory] No storage path configured');
    }

    // Ensure directory exists
    const dir = dirname(this.path);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    // Create backup of existing file before overwriting
    if (existsSync(this.path)) {
      this._createBackup();
    }

    // Write new data
    const serialized = JSON.stringify(data, null, 2);
    writeFileSync(this.path, serialized, 'utf-8');
  }

  /**
   * Load data from the configured storage path.
   *
   * @returns {Object|null} Loaded data, or null if file doesn't exist
   * @throws {Error} If file exists but cannot be parsed
   */
  load() {
    if (!this.path) return null;
    if (!existsSync(this.path)) return null;

    try {
      const raw = readFileSync(this.path, 'utf-8');
      return JSON.parse(raw);
    } catch (err) {
      throw new Error(`[hermes-memory] Failed to load from ${this.path}: ${err.message}`);
    }
  }

  /**
   * Save data for a specific conversation ID.
   * Uses the pattern: {basePath}_{conversationId}.json
   *
   * @param {string} conversationId - Conversation identifier
   * @param {Object} data - Data to persist
   */
  saveConversation(conversationId, data) {
    const convPath = this._conversationPath(conversationId);
    const dir = dirname(convPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(convPath, JSON.stringify(data, null, 2), 'utf-8');
  }

  /**
   * Load data for a specific conversation ID.
   *
   * @param {string} conversationId - Conversation identifier
   * @returns {Object|null} Loaded conversation data
   */
  loadConversation(conversationId) {
    const convPath = this._conversationPath(conversationId);
    if (!existsSync(convPath)) return null;
    try {
      return JSON.parse(readFileSync(convPath, 'utf-8'));
    } catch {
      return null;
    }
  }

  /**
   * List all stored conversation IDs.
   *
   * @returns {Array<string>} Conversation IDs
   */
  listConversations() {
    if (!this.path) return [];
    const dir = dirname(this.path);
    const prefix = basename(this.path, '.json');
    const suffix = '.json';

    try {
      const files = readdirSync(dir);
      return files
        .filter(f => f.startsWith(`${prefix}_`) && f.endsWith(suffix))
        .map(f => f.slice(prefix.length + 1, -suffix.length));
    } catch {
      return [];
    }
  }

  /**
   * Delete storage file for a conversation.
   *
   * @param {string} conversationId - Conversation to delete
   */
  deleteConversation(conversationId) {
    const convPath = this._conversationPath(conversationId);
    if (existsSync(convPath)) {
      unlinkSync(convPath);
    }
  }

  /**
   * Create a timestamped backup of the current storage file.
   * Manages backup retention (keeps last N backups).
   *
   * @private
   */
  _createBackup() {
    if (!this.path || !existsSync(this.path)) return;

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${this.path}.backup.${timestamp}`;

    try {
      copyFileSync(this.path, backupPath);
    } catch {
      // Backup failure shouldn't prevent saving
    }

    // Clean up old backups
    this._cleanupBackups();
  }

  /**
   * Remove old backups, keeping only maxBackups most recent.
   *
   * @private
   */
  _cleanupBackups() {
    if (!this.path) return;
    const dir = dirname(this.path);
    const baseName = basename(this.path);

    try {
      const files = readdirSync(dir)
        .filter(f => f.startsWith(`${baseName}.backup.`))
        .sort()
        .reverse();

      // Delete oldest backups beyond limit
      for (let i = this.maxBackups; i < files.length; i++) {
        const fullPath = join(dir, files[i]);
        try {
          unlinkSync(fullPath);
        } catch {
          // Ignore deletion errors
        }
      }
    } catch {
      // Ignore directory read errors
    }
  }

  /**
   * Generate the storage path for a specific conversation.
   *
   * @param {string} conversationId - Conversation identifier
   * @returns {string} File path
   * @private
   */
  _conversationPath(conversationId) {
    const dir = dirname(this.path);
    const base = basename(this.path, '.json');
    return join(dir, `${base}_${conversationId}.json`);
  }
}
