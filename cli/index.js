#!/usr/bin/env node

/**
 * @fileoverview CLI for hermes-memory — manage conversation memory from the command line.
 *
 * Usage:
 *   hermes-memory add --role user --content "Hello"
 *   hermes-memory context [--max-tokens 4000]
 *   hermes-memory summary
 *   hermes-memory profile [--set name=Hanun]
 *   hermes-memory search "query" [--top-k 5]
 *   hermes-memory export [--output memory.json]
 *   hermes-memory clear [--conversation-id default]
 *
 * Uses node:util parseArgs — zero external dependencies.
 */

import { parseArgs } from 'node:util';
import { writeFileSync } from 'node:fs';
import { createMemory } from '../src/index.js';

// ── CLI Configuration ──────────────────────────────────────────

const DEFAULT_STORAGE_PATH = './hermes-memory-data.json';
const DEFAULT_MAX_TOKENS = 4000;
const DEFAULT_TOP_K = 5;
const DEFAULT_CONVERSATION_ID = 'default';

// ── Command Definitions ────────────────────────────────────────

const COMMANDS = {
  add: {
    description: 'Add a message to the conversation',
    options: {
      role: { type: 'string', short: 'r', default: 'user' },
      content: { type: 'string', short: 'c' },
      'conversation-id': { type: 'string', default: DEFAULT_CONVERSATION_ID },
    },
  },
  context: {
    description: 'Show current conversation context',
    options: {
      'max-tokens': { type: 'string', short: 't', default: String(DEFAULT_MAX_TOKENS) },
      'conversation-id': { type: 'string', default: DEFAULT_CONVERSATION_ID },
    },
  },
  summary: {
    description: 'Show conversation summary',
    options: {
      'conversation-id': { type: 'string', default: DEFAULT_CONVERSATION_ID },
    },
  },
  profile: {
    description: 'View or update user profile',
    options: {
      set: { type: 'string', short: 's' },
      get: { type: 'string', short: 'g' },
    },
  },
  search: {
    description: 'Search past messages',
    options: {
      'top-k': { type: 'string', short: 'k', default: String(DEFAULT_TOP_K) },
      role: { type: 'string' },
    },
  },
  export: {
    description: 'Export all memory data',
    options: {
      output: { type: 'string', short: 'o', default: 'hermes-memory-export.json' },
    },
  },
  clear: {
    description: 'Clear conversation data',
    options: {
      'conversation-id': { type: 'string', default: DEFAULT_CONVERSATION_ID },
    },
  },
  help: {
    description: 'Show help message',
    options: {},
  },
};

// ── Main CLI Logic ─────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    process.exit(0);
  }

  if (!COMMANDS[command]) {
    console.error(`Unknown command: ${command}`);
    console.error('Run "hermes-memory help" for available commands.');
    process.exit(1);
  }

  const cmdDef = COMMANDS[command];

  // Parse command-specific options
  let parsed;
  try {
    parsed = parseArgs({
      args: args.slice(1),
      options: cmdDef.options,
      allowPositionals: true,
    });
  } catch (err) {
    console.error(`Error parsing arguments: ${err.message}`);
    process.exit(1);
  }

  const { values: opts, positionals } = parsed;

  // Initialize memory with storage
  const memory = createMemory({
    storagePath: opts.storage || DEFAULT_STORAGE_PATH,
    autoSave: true,
  });

  try {
    switch (command) {
      case 'add':
        cmdAdd(memory, opts);
        break;
      case 'context':
        cmdContext(memory, opts);
        break;
      case 'summary':
        cmdSummary(memory, opts);
        break;
      case 'profile':
        cmdProfile(memory, opts);
        break;
      case 'search':
        cmdSearch(memory, opts, positionals);
        break;
      case 'export':
        cmdExport(memory, opts);
        break;
      case 'clear':
        cmdClear(memory, opts);
        break;
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

// ── Command Handlers ───────────────────────────────────────────

/**
 * Add a message to the conversation.
 */
function cmdAdd(memory, opts) {
  const role = opts.role || 'user';
  const content = opts.content;

  if (!content) {
    console.error('Error: --content is required');
    console.error('Usage: hermes-memory add --role user --content "Hello"');
    process.exit(1);
  }

  if (!['user', 'assistant', 'system'].includes(role)) {
    console.error(`Error: --role must be 'user', 'assistant', or 'system' (got '${role}')`);
    process.exit(1);
  }

  memory.addMessage(role, content);
  console.log(`✓ Added ${role} message (${content.length} chars)`);
}

/**
 * Show current conversation context.
 */
function cmdContext(memory, opts) {
  const maxTokens = parseInt(opts['max-tokens'], 10) || DEFAULT_MAX_TOKENS;
  const context = memory.getContext(maxTokens);

  if (!context) {
    console.log('[Empty conversation — no context to show]');
    return;
  }

  console.log(`\n═══ Context Window (${maxTokens} tokens) ═══\n`);
  console.log(context);
  console.log(`\n═══════════════════════════════════════════`);
}

/**
 * Show conversation summary.
 */
function cmdSummary(memory, opts) {
  const summary = memory.getSummary();

  console.log('\n═══ Conversation Summary ═══\n');
  console.log(summary);
  console.log(`\n═══════════════════════════`);
}

/**
 * View or update user profile.
 */
function cmdProfile(memory, opts) {
  if (opts.set) {
    // Parse key=value pairs
    const pairs = opts.set.split(',').map(p => p.trim());
    const profileData = {};

    for (const pair of pairs) {
      const eqIndex = pair.indexOf('=');
      if (eqIndex === -1) {
        console.error(`Error: Invalid format "${pair}" — expected key=value`);
        process.exit(1);
      }
      const key = pair.slice(0, eqIndex).trim();
      const value = pair.slice(eqIndex + 1).trim();
      profileData[key] = value;
    }

    memory.setUserProfile(profileData);
    console.log(`✓ Updated profile: ${Object.keys(profileData).join(', ')}`);
  }

  if (opts.get) {
    const profile = memory.getUserProfile();
    const value = profile[opts.get];
    if (value !== undefined) {
      console.log(`${opts.get}: ${value}`);
    } else {
      console.log(`[Field "${opts.get}" not found in profile]`);
    }
  } else if (!opts.set) {
    // Show full profile
    const profile = memory.getUserProfile();
    const entries = Object.entries(profile);

    console.log('\n═══ User Profile ═══');
    if (entries.length === 0) {
      console.log('[No profile data]');
    } else {
      for (const [key, value] of entries) {
        console.log(`  ${key}: ${value}`);
      }
    }
    console.log(`═══════════════════════`);
  }
}

/**
 * Search past messages.
 */
function cmdSearch(memory, opts, positionals) {
  const query = positionals[0] || opts.query;

  if (!query) {
    console.error('Error: search query is required');
    console.error('Usage: hermes-memory search "your query" [--top-k 5]');
    process.exit(1);
  }

  const topK = parseInt(opts['top-k'], 10) || DEFAULT_TOP_K;
  const filters = {};
  if (opts.role) filters.role = opts.role;

  const results = memory.search(query, topK, filters);

  console.log(`\n═══ Search Results for "${query}" ═══\n`);

  if (results.length === 0) {
    console.log('[No matching messages found]');
  } else {
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const preview = r.text.length > 100 ? r.text.slice(0, 100) + '...' : r.text;
      console.log(`  ${i + 1}. [${r.role}] (score: ${r.score})`);
      console.log(`     "${preview}"`);
      console.log();
    }
  }

  console.log(`══════════════════════════════════════════════`);
}

/**
 * Export all memory data.
 */
function cmdExport(memory, opts) {
  const data = memory.export();
  const output = opts.output || 'hermes-memory-export.json';

  writeFileSync(output, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`✓ Exported memory data to ${output}`);
}

/**
 * Clear conversation data.
 */
function cmdClear(memory, opts) {
  const convId = opts['conversation-id'] || DEFAULT_CONVERSATION_ID;
  memory.clear(convId);
  console.log(`✓ Cleared conversation "${convId}"`);
}

// ── Help ───────────────────────────────────────────────────────

function printHelp() {
  console.log(`
🧠 hermes-memory — Conversation Memory for LLM Agents

USAGE:
  hermes-memory <command> [options]

COMMANDS:
  add        Add a message to the conversation
             --role, -r    Message role: user, assistant, system (default: user)
             --content, -c Message content (required)
             --conversation-id  Conversation ID (default: "default")

  context    Show current conversation context
             --max-tokens, -t  Token budget (default: 4000)
             --conversation-id Conversation ID

  summary    Show conversation summary
             --conversation-id Conversation ID

  profile    View or update user profile
             --set, -s     Set profile field(s): key=value[,key2=value2]
             --get, -g     Get a specific field

  search     Search past messages
             --top-k, -k   Number of results (default: 5)
             --role        Filter by role

  export     Export all memory data
             --output, -o  Output file (default: hermes-memory-export.json)

  clear      Clear conversation data
             --conversation-id Conversation ID to clear

  help       Show this help message

EXAMPLES:
  hermes-memory add --role user --content "My name is Hanun and I'm allergic to peanuts"
  hermes-memory add --role assistant --content "Nice to meet you, Hanun!"
  hermes-memory context --max-tokens 2000
  hermes-memory search "allergies" --top-k 3
  hermes-memory profile --set name=Hanun,allergy=peanuts
  hermes-memory export --output backup.json
`);
}

// ── Run ────────────────────────────────────────────────────────

main();
