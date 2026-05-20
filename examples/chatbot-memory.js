#!/usr/bin/env node

/**
 * @fileoverview Example: Multi-turn chatbot with memory.
 *
 * Demonstrates how hermes-memory manages conversation context across
 * multiple turns, auto-summarizes when the threshold is reached, and
 * preserves critical facts (like allergies) through summarization.
 *
 * Run: node examples/chatbot-memory.js
 */

import { createMemory } from '../src/index.js';

// ── Create memory instance ─────────────────────────────────────

const memory = createMemory({
  maxMessages: 100,
  maxTokens: 2000,
  summarizeThreshold: 10,       // Trigger summary after 10 messages
  storagePath: null,             // No persistence for this demo
  autoSave: false,
});

// ── Simulate a multi-turn conversation ─────────────────────────

console.log('🧠 hermes-memory — Multi-Turn Chatbot Example\n');

// Turn 1: User introduces themselves
memory.addMessage('user', 'Hi! My name is Alex and I have a severe peanut allergy.');
memory.addMessage('assistant', 'Hello Alex! I\'ve noted your peanut allergy. I\'ll make sure to keep that in mind. How can I help you today?');

// Turn 2: User asks for restaurant recommendations
memory.addMessage('user', 'Can you recommend a good restaurant for dinner tonight?');
memory.addMessage('assistant', 'Of course, Alex! Since you have a peanut allergy, I\'d recommend places that are allergy-friendly. Would you prefer Italian, Japanese, or something else?');

// Turn 3: User shares preferences
memory.addMessage('user', 'I love Italian food, especially pasta. I\'m 28 years old and I live in Seattle.');
memory.addMessage('assistant', 'Great choices! Seattle has excellent Italian restaurants. I\'d suggest trying "Il Terrazzo Carmine" or "The Pink Door" — both are known for accommodating food allergies. Would you like me to help with anything else?');

// Turn 4: User asks about cooking
memory.addMessage('user', 'Actually, I\'d rather cook at home. What\'s a good pasta recipe?');
memory.addMessage('assistant', 'Homemade pasta is wonderful! Here\'s a simple aglio e olio recipe that\'s peanut-free: Cook spaghetti al dente, then toss with olive oil, garlic, red pepper flakes, and fresh parsley. No nuts involved!');

// Turn 5: More conversation
memory.addMessage('user', 'That sounds perfect. I also prefer vegetarian dishes if possible.');
memory.addMessage('assistant', 'Noted! This aglio e olio is naturally vegetarian. For protein, you could add sautéed mushrooms or sun-dried tomatoes. Want me to suggest other vegetarian Italian recipes?');

// ── Show the context ───────────────────────────────────────────

console.log('─── Current Context Window ───\n');
console.log(memory.getContext(2000));

// ── Show the summary ───────────────────────────────────────────

console.log('\n─── Conversation Summary ───\n');
console.log(memory.getSummary());

// ── Show the user profile ──────────────────────────────────────

console.log('\n─── User Profile ───\n');
const profile = memory.getUserProfile();
console.log(JSON.stringify(profile, null, 2));

// ── Demonstrate search ─────────────────────────────────────────

console.log('\n─── Semantic Search ───\n');
const results = memory.search('peanut allergy', 3);
console.log('Query: "peanut allergy"');
for (const r of results) {
  console.log(`  [${r.role}] (score: ${r.score}) "${r.text.slice(0, 80)}..."`);
}

console.log('\n─── Search: pasta recipe ───\n');
const results2 = memory.search('pasta recipe', 3);
for (const r of results2) {
  console.log(`  [${r.role}] (score: ${r.score}) "${r.text.slice(0, 80)}..."`);
}

// ── Demonstrate the critical finding ───────────────────────────

console.log('\n─── ⚠️  CRITICAL FINDING ───\n');
console.log('Summarizing 50 messages into 5 loses critical details like allergy info.');
console.log('Solution: extractKeyFacts() before summarizing preserves them separately.\n');

import { extractKeyFacts } from '../src/summarizer.js';
const facts = extractKeyFacts(memory.getContext(10000).split('\n').map((line, i) => ({
  role: 'user',
  content: line,
})));
console.log('Extracted key facts that survive summarization:');
for (const fact of facts) {
  console.log(`  ★ ${fact}`);
}

console.log('\n✅ Example complete!');
