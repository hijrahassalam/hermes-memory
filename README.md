# 🧠 hermes-memory

**Conversation Memory for LLM Agents — Context, Profiles, Summarization, and Semantic Search**

[![npm version](https://img.shields.io/npm/v/hermes-memory.svg)](https://www.npmjs.com/package/hermes-memory)
[![license](https://img.shields.io/npm/l/hermes-memory.svg)](LICENSE)
[![node version](https://img.shields.io/node/v/hermes-memory.svg)](https://nodejs.org)
[![zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](https://github.com/hijrah-assalam/hermes-memory)

A production-ready framework for managing multi-turn conversation context in LLM-powered applications. Zero external dependencies. Pure ESM.

---

## ✨ Features

- **Conversation Buffer** — Bounded message store with automatic trimming
- **Auto-Summarization** — Key fact extraction that preserves critical info (allergies, names, constraints)
- **User Profiles** — Auto-extract and persist structured user data from conversations
- **Semantic Search** — TF-IDF based retrieval over conversation history (no embedding model needed)
- **Context Window Management** — Priority-based token allocation with configurable budgets
- **Persistent Storage** — JSON-based persistence with backup management
- **CLI Tool** — Full command-line interface for managing memory
- **Zero Dependencies** — Pure Node.js, no external packages required

---

## 🚀 Quick Start

### 1. Install

```bash
npm install hermes-memory
```

### 2. Create Memory

```javascript
import { createMemory } from 'hermes-memory';

const memory = createMemory({
  maxMessages: 200,
  maxTokens: 4000,
  summarizeThreshold: 50,
  storagePath: './memory.json',
});
```

### 3. Use in Your Chatbot

```javascript
// Add messages
memory.addMessage('user', 'Hi, my name is Alex and I\'m allergic to peanuts.');
memory.addMessage('assistant', 'Hello Alex! I\'ll remember your peanut allergy.');

// Get optimized context for the LLM
const context = memory.getContext(4000);

// Search past conversations
const results = memory.search('allergies', 5);

// Get user profile
const profile = memory.getUserProfile();
// → { name: 'Alex', ... }
```

---

## 📖 CLI Reference

```bash
# Add a message
hermes-memory add --role user --content "Hello, my name is Alex"

# View context window
hermes-memory context --max-tokens 4000

# View summary
hermes-memory summary

# Manage user profile
hermes-memory profile --set name=Alex,allergy=peanuts
hermes-memory profile --get name

# Search past messages
hermes-memory search "allergies" --top-k 5

# Export all data
hermes-memory export --output backup.json

# Clear conversation
hermes-memory clear --conversation-id default
```

---

## 📚 API Reference

### `createMemory(config)`

Create a new memory instance.

**Config options:**

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `maxMessages` | number | 200 | Maximum messages before auto-trim |
| `maxTokens` | number | 4000 | Default token budget for context |
| `summarizeThreshold` | number | 50 | Auto-summarize after this many messages |
| `storagePath` | string | null | File path for persistent storage |
| `autoSave` | boolean | true | Auto-save on every message add |
| `conversationId` | string | 'default' | Default conversation ID |
| `maxBackups` | number | 5 | Number of backup files to retain |

**Returns:** Memory API object with methods below.

### Memory API Methods

#### `addMessage(role, content, metadata?, convId?)`

Add a message to the conversation buffer.

- **role**: `'user'`, `'assistant'`, or `'system'`
- **content**: Message text
- **metadata**: Optional object with arbitrary metadata
- **convId**: Optional conversation ID (defaults to configured default)

```javascript
memory.addMessage('user', 'Hello!');
memory.addMessage('assistant', 'Hi there!', { importance: 'high' });
```

#### `getContext(maxTokens?, convId?)`

Get optimized context string for LLM injection.

```javascript
const context = memory.getContext(4000);
// Returns formatted string with profile, summary, and recent messages
```

#### `getSummary(convId?)`

Get the current conversation summary.

```javascript
const summary = memory.getSummary();
// Returns key facts and summary text
```

#### `getUserProfile()`

Get the full user profile as an object.

```javascript
const profile = memory.getUserProfile();
// → { name: 'Alex', age: '28', allergies: 'peanuts', ... }
```

#### `setUserProfile(profileData)`

Update user profile fields.

```javascript
memory.setUserProfile({
  name: 'Alex',
  allergies: 'peanuts',
  preference: 'vegetarian',
});
```

#### `search(query, topK?, filters?)`

Search past messages using TF-IDF.

```javascript
const results = memory.search('allergies', 5);
// → [{ text: '...', role: 'user', score: 0.85, ... }, ...]

// With filters
const filtered = memory.search('recipe', 3, { role: 'assistant' });
```

#### `clear(convId?)`

Clear a conversation buffer.

```javascript
memory.clear(); // Clear default conversation
memory.clear('other-conv'); // Clear specific conversation
```

#### `export()`

Export all memory data as a serializable object.

```javascript
const data = memory.export();
// → { conversations: {...}, profile: {...}, summary: '...', keyFacts: [...] }
```

#### `import(data)`

Import memory data from a previously exported object.

```javascript
memory.import(exportedData);
```

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        hermes-memory                            │
│                                                                 │
│  ┌──────────┐  ┌──────────────┐  ┌────────────┐  ┌──────────┐ │
│  │conversation│  │  summarizer  │  │   profile   │  │ retrieval │ │
│  │  buffer    │  │              │  │             │  │           │ │
│  │            │  │ extractKey   │  │ autoExtract │  │ TF-IDF   │ │
│  │ addMessage │  │ summarize    │  │ set/get     │  │ search   │ │
│  │ getContext │  │ incremental  │  │ toPrompt    │  │ index    │ │
│  │ trim       │  │              │  │             │  │           │ │
│  └──────────┘  └──────────────┘  └────────────┘  └──────────┘ │
│       │              │                  │               │       │
│       └──────────────┴──────────────────┴───────────────┘       │
│                              │                                  │
│                    ┌─────────▼─────────┐                        │
│                    │      context      │                        │
│                    │                   │                        │
│                    │  buildContext     │                        │
│                    │  priority alloc   │                        │
│                    │  truncation       │                        │
│                    └─────────┬─────────┘                        │
│                              │                                  │
│                    ┌─────────▼─────────┐                        │
│                    │     storage       │                        │
│                    │                   │                        │
│                    │  save/load        │                        │
│                    │  backups          │                        │
│                    │  multi-conv       │                        │
│                    └───────────────────┘                        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎯 Context Window Management

The context window is allocated with priority-based token budgets:

```
┌─────────────────────────────────────────────────────────────┐
│                    Total Token Budget                        │
├──────────────┬───────────────────┬───────────────────────────┤
│    Profile   │      Summary      │     Recent Messages       │
│     20%      │       30%         │          50%              │
├──────────────┴───────────────────┴───────────────────────────┤
│ Priority: system > profile > summary > messages              │
│ Strategy: drop oldest messages first, preserve system        │
└─────────────────────────────────────────────────────────────┘
```

**Key behaviors:**
- **System context** (profile + facts) is always preserved
- **Summary** captures older conversation beyond threshold
- **Recent messages** fill remaining space, oldest dropped first
- **Key facts** (allergies, constraints) survive summarization

---

## ⚠️ Critical Finding

**Summarizing 50 messages into 5 loses critical details.**

When you summarize a long conversation, aggressive compression can lose vital information like:
- Allergy information ("I'm allergic to peanuts")
- Medical constraints ("Don't recommend ibuprofen")
- Personal preferences ("I only eat halal food")
- Dietary restrictions ("I'm vegan")

**Solution: Extract key facts BEFORE summarizing and preserve them separately.**

```javascript
import { extractKeyFacts } from 'hermes-memory';

// Extract critical facts from messages
const facts = extractKeyFacts(messages);
// → ['[ALLERGY] allergic to peanuts', '[CONSTRAINT] halal only', ...]

// These facts are ALWAYS included in context, regardless of summarization
// They are never compressed or dropped
```

hermes-memory does this automatically. Key facts are extracted using pattern matching and stored separately from the conversation summary. They are always included in the context window, even when the summary is aggressively compressed.

---

## 🚨 Pitfalls

### Token Overflow Loses Critical Info

If your context window is too small, older messages are dropped. Always:
1. Use `setUserProfile()` for persistent user data
2. Rely on auto-extracted key facts for critical information
3. Set appropriate `maxTokens` for your LLM's context window

### Summarization Drops Allergies

Without key fact extraction, summarization can lose critical health information. hermes-memory's `extractKeyFacts()` function uses pattern matching to identify and preserve:
- Allergies and intolerances
- Medical conditions
- Dietary restrictions
- Personal constraints

### Profile Auto-Extract Is Imperfect

Auto-extraction uses regex patterns, not NLP models. It works best with:
- Clear statements: "My name is Alex"
- Standard patterns: "I'm 28 years old"
- Direct claims: "I'm allergic to peanuts"

It may miss:
- Implicit information
- Complex sentences
- Non-English patterns

For critical data, use `setUserProfile()` explicitly.

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details.

---

**Made with 🧠 by [Hijrah Assalam](https://github.com/hijrah-assalam)**
