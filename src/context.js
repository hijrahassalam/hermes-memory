/**
 * @fileoverview Context window management — builds optimized context for LLM
 * prompts with priority-based token allocation.
 *
 * Context window allocation strategy:
 * ┌─────────────────────────────────────────────────────────┐
 * │                  Total Token Budget                     │
 * ├────────────┬──────────────────┬─────────────────────────┤
 * │  Profile   │     Summary      │    Recent Messages      │
 * │    20%     │      30%         │        50%              │
 * ├────────────┴──────────────────┴─────────────────────────┤
 * │ Priority: system > profile > summary > messages         │
 * │ Strategy: drop oldest messages first, preserve system   │
 * └─────────────────────────────────────────────────────────┘
 *
 * @module hermes-memory/context
 */

import { estimateTokens } from './conversation.js';

/**
 * Token budget allocation ratios.
 */
const BUDGET_RATIOS = {
  profile: 0.20,   // 20% for user profile
  summary: 0.30,   // 30% for conversation summary + key facts
  messages: 0.50,  // 50% for recent messages
};

/**
 * Build an optimized context string for injection into an LLM prompt.
 *
 * Allocates token budget across profile, summary, and recent messages
 * with priority: system prompt > user profile > summary > messages.
 *
 * @param {Array<Object>} messages - Recent conversation messages
 * @param {Object} profile - UserProfile instance (with toPromptString())
 * @param {string} summary - Conversation summary text
 * @param {number} maxTokens - Total token budget
 * @param {Array<string>} [keyFacts=[]] - Critical facts to always preserve
 * @returns {string} Formatted context string
 */
export function buildContext(messages, profile, summary, maxTokens, keyFacts = []) {
  const sections = [];

  // Calculate token budgets per section
  const profileBudget = Math.floor(maxTokens * BUDGET_RATIOS.profile);
  const summaryBudget = Math.floor(maxTokens * BUDGET_RATIOS.summary);
  const messagesBudget = Math.floor(maxTokens * BUDGET_RATIOS.messages);

  // ── Section 1: Key Facts (always included, from summary budget) ──
  if (keyFacts && keyFacts.length > 0) {
    const factsText = _formatKeyFacts(keyFacts);
    const factsTokens = estimateTokens(factsText);
    if (factsTokens <= summaryBudget) {
      sections.push({ text: factsText, tokens: factsTokens, priority: 1 });
    }
  }

  // ── Section 2: User Profile ──
  const profileText = _getProfileString(profile);
  if (profileText) {
    const profileTokens = estimateTokens(profileText);
    if (profileTokens <= profileBudget) {
      sections.push({ text: profileText, tokens: profileTokens, priority: 2 });
    } else {
      // Truncate profile to fit
      sections.push({
        text: _truncateToTokens(profileText, profileBudget),
        tokens: profileBudget,
        priority: 2,
      });
    }
  }

  // ── Section 3: Summary ──
  if (summary) {
    const summaryTokens = estimateTokens(summary);
    const remainingSummaryBudget = summaryBudget -
      (sections.find(s => s.priority === 1)?.tokens || 0);
    if (summaryTokens <= remainingSummaryBudget) {
      sections.push({ text: summary, tokens: summaryTokens, priority: 3 });
    } else {
      sections.push({
        text: _truncateToTokens(summary, remainingSummaryBudget),
        tokens: remainingSummaryBudget,
        priority: 3,
      });
    }
  }

  // ── Section 4: Recent Messages ──
  const usedTokens = sections.reduce((sum, s) => sum + s.tokens, 0);
  const remainingBudget = maxTokens - usedTokens;
  const messageText = _formatMessages(messages, Math.max(remainingBudget, messagesBudget));
  if (messageText) {
    sections.push({
      text: messageText,
      tokens: estimateTokens(messageText),
      priority: 4,
    });
  }

  // ── Assemble final context ──
  return sections
    .sort((a, b) => a.priority - b.priority)
    .map(s => s.text)
    .join('\n\n');
}

/**
 * Format key facts for context injection.
 *
 * @param {Array<string>} facts - Key facts
 * @returns {string} Formatted facts section
 */
function _formatKeyFacts(facts) {
  if (!facts || facts.length === 0) return '';
  return [
    '═══ CRITICAL FACTS (never lose these) ═══',
    ...facts.map(f => `  ★ ${f}`),
    '═══════════════════════════════════════════',
  ].join('\n');
}

/**
 * Get a formatted profile string, or empty if no profile.
 *
 * @param {Object} profile - UserProfile instance
 * @returns {string} Formatted profile
 */
function _getProfileString(profile) {
  if (!profile || typeof profile.toPromptString !== 'function') return '';
  const str = profile.toPromptString();
  if (str === '[No user profile data available]') return '';
  return str;
}

/**
 * Format messages into a conversation string within token budget.
 * Includes messages from most recent, adding older ones until budget is hit.
 *
 * @param {Array<Object>} messages - Messages to format
 * @param {number} tokenBudget - Maximum tokens for messages
 * @returns {string} Formatted messages
 */
function _formatMessages(messages, tokenBudget) {
  if (!messages || messages.length === 0) return '';

  const formatted = [];
  let usedTokens = 0;

  // Walk backwards to include most recent messages first
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const line = `${msg.role}: ${msg.content}`;
    const lineTokens = estimateTokens(line);

    if (usedTokens + lineTokens > tokenBudget) {
      // Try to include a truncation notice
      const remaining = messages.length - formatted.length;
      if (remaining > 0) {
        formatted.unshift(`[${remaining} earlier messages omitted]`);
      }
      break;
    }

    formatted.unshift(line);
    usedTokens += lineTokens;
  }

  return formatted.join('\n');
}

/**
 * Truncate text to fit within a token budget.
 *
 * @param {string} text - Text to truncate
 * @param {number} maxTokens - Maximum tokens
 * @returns {string} Truncated text
 */
function _truncateToTokens(text, maxTokens) {
  const maxChars = maxTokens * 4; // Reverse of chars/4 estimation
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 20) + '\n[...truncated]';
}
