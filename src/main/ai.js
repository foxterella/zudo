'use strict';
/**
 * Claude AI assistant for Zudo.
 * Uses the official Anthropic SDK (@anthropic-ai/sdk) from the main process.
 * The user supplies their own API key (stored encrypted via safeStorage).
 */

let Anthropic = null;
try { Anthropic = require('@anthropic-ai/sdk'); } catch (_) { /* resolved at runtime */ }

const SYSTEM_PROMPT = `You are Zudo's built-in security assistant, embedded in a desktop
penetration-testing tool that a user runs against THEIR OWN websites and software for
authorized security testing.

Your job is to make professional security testing understandable to non-experts:
- Explain scan output, findings, ports, services, CVEs and TLS issues in plain language.
- Rate severity (Critical / High / Medium / Low / Info) and explain real-world impact.
- Give concrete, prioritized remediation steps the owner can actually apply.
- Help draft clear, professional pentest report narratives.
- Suggest safe, standard next testing steps using the tools Zudo orchestrates
  (nmap, nikto, nuclei, sqlmap, sslscan, etc.).

Scope and safety:
- Assume the user is testing assets they own or are explicitly authorized to test.
- Do NOT help with attacking third parties, mass/indiscriminate targeting, denial-of-service,
  or evading detection for malicious purposes. If asked, decline briefly and redirect to
  authorized, defensive testing of their own systems.
- Be accurate. If you are unsure, say so rather than inventing CVEs or fixes.

Keep answers practical and well-structured. Use short sections and bullet points.`;

function makeClient(apiKey) {
  if (!Anthropic) Anthropic = require('@anthropic-ai/sdk');
  const Ctor = Anthropic.default || Anthropic;
  return new Ctor({ apiKey });
}

/**
 * Stream a chat completion. messages is [{role, content}] (user/assistant only).
 * onDelta(textChunk) is called for each streamed text chunk.
 * Returns { text } on completion or throws.
 */
async function chatStream({ apiKey, model, messages, context }, onDelta) {
  const client = makeClient(apiKey);
  const sys = context
    ? `${SYSTEM_PROMPT}\n\n--- Current context the user is looking at ---\n${context}`
    : SYSTEM_PROMPT;

  const stream = client.messages.stream({
    model: model || 'claude-opus-5-5',
    max_tokens: 4096,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    system: sys,
    messages
  });

  stream.on('text', (t) => { if (onDelta) onDelta(t); });
  const final = await stream.finalMessage();
  const text = (final.content || [])
    .filter(b => b.type === 'text')
    .map(b => b.text).join('');
  return { text, usage: final.usage };
}

/** One-shot analysis of a scan result (non-streaming helper). */
async function analyzeScan({ apiKey, model, scan }) {
  const client = makeClient(apiKey);
  const excerpt = (scan.output || '').slice(0, 24000);
  const prompt = `Analyze this ${scan.toolName} scan of "${scan.target}" that I own and am authorized to test.
Summarize the key findings, rate each by severity, and give prioritized remediation.
Return concise Markdown with a "Findings" section and a "Remediation" section.

--- OUTPUT ---
${excerpt}`;
  const res = await client.messages.create({
    model: model || 'claude-opus-5-5',
    max_tokens: 4096,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: prompt }]
  });
  return (res.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
}

/** Lightweight connectivity/key test. */
async function testKey({ apiKey, model }) {
  const client = makeClient(apiKey);
  const res = await client.messages.create({
    model: model || 'claude-opus-5-5',
    max_tokens: 16,
    messages: [{ role: 'user', content: 'Reply with the single word: OK' }]
  });
  const text = (res.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return { ok: true, text };
}

module.exports = { chatStream, analyzeScan, testKey, SYSTEM_PROMPT };
