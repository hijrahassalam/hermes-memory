#!/usr/bin/env node

/**
 * @fileoverview Example: User profile extraction and injection.
 *
 * Demonstrates how hermes-memory automatically extracts user profile data
 * from conversations and how to manually set profile fields. Shows how
 * the profile is formatted for injection into LLM system prompts.
 *
 * Run: node examples/user-profile.js
 */

import { createMemory } from '../src/index.js';

// ── Create memory instance ─────────────────────────────────────

const memory = createMemory({
  maxMessages: 50,
  maxTokens: 4000,
  storagePath: null,
  autoSave: false,
});

console.log('🧠 hermes-memory — User Profile Example\n');

// ── Auto-extraction from conversation ──────────────────────────

console.log('─── Auto-Extracting Profile from Messages ───\n');

// These messages will trigger automatic profile extraction
const messages = [
  ['user', 'My name is Sarah and I\'m 32 years old.'],
  ['user', 'I live in San Francisco and I work as a software engineer.'],
  ['user', 'I speak English and Spanish fluently.'],
  ['user', 'I\'m vegetarian and I\'m allergic to shellfish.'],
  ['user', 'I prefer dark mode in all applications.'],
];

for (const [role, content] of messages) {
  memory.addMessage(role, content);
  console.log(`  Added: "${content}"`);
}

console.log('\n─── Auto-Extracted Profile ───\n');
const autoProfile = memory.getUserProfile();
for (const [key, value] of Object.entries(autoProfile)) {
  console.log(`  ${key}: ${value} (auto-detected)`);
}

// ── Manual profile updates ─────────────────────────────────────

console.log('\n─── Manual Profile Updates ───\n');

memory.setUserProfile({
  timezone: 'PST (UTC-8)',
  preferred_language: 'English',
  communication_style: 'concise and technical',
});

console.log('  Set timezone: PST (UTC-8)');
console.log('  Set preferred_language: English');
console.log('  Set communication_style: concise and technical');

console.log('\n─── Full Profile ───\n');
const fullProfile = memory.getUserProfile();
for (const [key, value] of Object.entries(fullProfile)) {
  console.log(`  ${key}: ${value}`);
}

// ── System prompt injection ────────────────────────────────────

console.log('\n─── Profile as System Prompt Injection ───\n');

// Simulate how you'd use the profile in an LLM prompt
const systemPrompt = `You are a helpful assistant.

${_formatProfileForPrompt(fullProfile)}

Respond in a way that respects the user's preferences and constraints.`;

console.log(systemPrompt);

// ── Context with profile ───────────────────────────────────────

console.log('\n─── Full Context with Profile ───\n');
const context = memory.getContext(3000);
console.log(context);

// ── Demonstrate profile persistence ────────────────────────────

console.log('\n─── Profile Export ───\n');
const exported = memory.export();
console.log('Exported profile:');
console.log(JSON.stringify(exported.profile, null, 2));

// ── Helper ─────────────────────────────────────────────────────

function _formatProfileForPrompt(profile) {
  const lines = ['[User Profile]'];
  for (const [key, value] of Object.entries(profile)) {
    lines.push(`- ${key}: ${value}`);
  }
  return lines.join('\n');
}

console.log('\n✅ Example complete!');
