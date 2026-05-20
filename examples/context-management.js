#!/usr/bin/env node

/**
 * @fileoverview Example: Context window optimization.
 *
 * Demonstrates how hermes-memory manages token budgets, allocates space
 * between profile/summary/messages, and handles overflow gracefully.
 *
 * Shows the priority system:
 *   System prompt > User profile > Summary > Recent messages
 *
 * Run: node examples/context-management.js
 */

import { createMemory } from '../src/index.js';
import { estimateTokens } from '../src/conversation.js';
import { buildContext } from '../src/context.js';

console.log('🧠 hermes-memory — Context Window Management Example\n');

// ── Scenario 1: Small context window ───────────────────────────

console.log('═══ Scenario 1: Small Context Window (500 tokens) ═══\n');

const memory1 = createMemory({
  maxMessages: 100,
  maxTokens: 500,       // Very small window
  storagePath: null,
  autoSave: false,
});

// Add a conversation
memory1.addMessage('system', 'You are a helpful cooking assistant.');
memory1.addMessage('user', 'I need a recipe for dinner. I\'m allergic to nuts and shellfish.');
memory1.addMessage('assistant', 'I understand your allergies. Let me suggest some safe recipes. What cuisine do you prefer?');
memory1.addMessage('user', 'I love Thai food, but make sure it\'s nut-free.');
memory1.addMessage('assistant', 'Great choice! Here\'s a nut-free Pad Thai using sunflower seed butter instead of peanuts...');
memory1.addMessage('user', 'That sounds amazing! Can you also make it vegetarian?');
memory1.addMessage('assistant', 'Absolutely! I\'ll use tofu instead of shrimp and ensure no fish sauce — using soy sauce instead.');

// Set profile
memory1.setUserProfile({
  allergies: 'nuts, shellfish',
  preference: 'vegetarian, Thai food',
});

const context500 = memory1.getContext(500);
const tokens500 = estimateTokens(context500);
console.log(`Context (${tokens500} estimated tokens):`);
console.log(context500);
console.log(`\n⚠️  Notice: With only 500 tokens, older messages are dropped!`);
console.log(`    But allergies and profile are preserved.\n`);

// ── Scenario 2: Medium context window ──────────────────────────

console.log('═══ Scenario 2: Medium Context Window (2000 tokens) ═══\n');

const context2000 = memory1.getContext(2000);
const tokens2000 = estimateTokens(context2000);
console.log(`Context (${tokens2000} estimated tokens):`);
console.log(context2000);
console.log();

// ── Scenario 3: Token budget allocation visualization ──────────

console.log('═══ Scenario 3: Token Budget Allocation ═══\n');

const maxTokens = 4000;
console.log(`Total budget: ${maxTokens} tokens`);
console.log(`  Profile:    ${Math.floor(maxTokens * 0.20)} tokens (20%)`);
console.log(`  Summary:    ${Math.floor(maxTokens * 0.30)} tokens (30%)`);
console.log(`  Messages:   ${Math.floor(maxTokens * 0.50)} tokens (50%)`);
console.log();

// ── Scenario 4: Demonstrating truncation ───────────────────────

console.log('═══ Scenario 4: Long Conversation Truncation ═══\n');

const memory4 = createMemory({
  maxMessages: 200,
  maxTokens: 1000,
  storagePath: null,
  autoSave: false,
});

// Add many messages to exceed the context window
const topics = [
  'Tell me about machine learning.',
  'What is deep learning?',
  'How do neural networks work?',
  'Explain backpropagation.',
  'What are transformers?',
  'How does GPT work?',
  'What is attention mechanism?',
  'Explain BERT architecture.',
  'What is transfer learning?',
  'How do LLMs handle context?',
  'What is fine-tuning?',
  'Explain few-shot learning.',
  'What is prompt engineering?',
  'How do embeddings work?',
  'What is vector search?',
];

for (const topic of topics) {
  memory4.addMessage('user', topic);
  memory4.addMessage('assistant', `Great question about ${topic.toLowerCase().replace('?', '')}. Here's a detailed explanation with examples and practical applications...`);
}

console.log(`Added ${topics.length * 2} messages about AI topics.`);
console.log(`Max tokens: 1000\n`);

const contextTruncated = memory4.getContext(1000);
const tokensTruncated = estimateTokens(contextTruncated);
console.log(`Context (${tokensTruncated} estimated tokens, budget: 1000):`);
console.log(contextTruncated);
console.log(`\n⚠️  Only the most recent messages fit within the 1000 token budget.`);
console.log(`    Older messages are automatically dropped.\n`);

// ── Scenario 5: Key facts preservation ─────────────────────────

console.log('═══ Scenario 5: Key Facts Preservation ═══\n');

import { extractKeyFacts } from '../src/summarizer.js';

const importantMessages = [
  { role: 'user', content: 'My name is Dr. Chen and I\'m a cardiologist.' },
  { role: 'user', content: 'I\'m allergic to aspirin and ibuprofen.' },
  { role: 'user', content: 'I prefer evidence-based medicine only.' },
  { role: 'user', content: 'I live in Boston and work at Mass General.' },
  { role: 'user', content: 'Please never recommend alternative medicine.' },
];

const facts = extractKeyFacts(importantMessages);
console.log('Messages:');
for (const msg of importantMessages) {
  console.log(`  [${msg.role}] "${msg.content}"`);
}
console.log('\nExtracted key facts (preserved through any summarization):');
for (const fact of facts) {
  console.log(`  ★ ${fact}`);
}

console.log(`\n⚠️  These facts survive even aggressive summarization!`);
console.log(`    They are stored separately and always included in context.\n`);

console.log('✅ Example complete!');
