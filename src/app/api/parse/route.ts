import { NextResponse } from 'next/server';
import { buildUserMessage, extractJson, sanitizeRequirement, SYSTEM_PROMPT } from '@/lib/parser/llm';
import { parseRequirementRegex, guessKind } from '@/lib/parser/regex';
import { findUncertain } from '@/lib/parser/uncertain';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import type { ParseResponse, Requirement } from '@/lib/types';

/**
 * POST /api/parse  { text: string }
 *
 * Only the pasted requirement TEXT reaches this endpoint — never a file.
 * The text is not logged or stored. API keys live in server env vars only.
 */

export const runtime = 'nodejs';
export const maxDuration = 20;

const MAX_TEXT = 2000;
const MAX_BODY = 8 * 1024;
const LLM_TIMEOUT_MS = 12_000;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

async function callAnthropic(text: string, signal: AbortSignal): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY as string,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: 500,
      temperature: 0,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserMessage(text) }],
    }),
  });
  if (!res.ok) throw new Error(`anthropic ${res.status}`);
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  return data.content?.find((c) => c.type === 'text')?.text ?? '';
}

async function callOpenAI(text: string, signal: AbortSignal): Promise<string> {
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 500,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserMessage(text) },
      ],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '';
}

async function askLlm(text: string): Promise<Requirement | null> {
  const useAnthropic = !!process.env.ANTHROPIC_API_KEY;
  const useOpenAI = !useAnthropic && !!process.env.OPENAI_API_KEY;
  if (!useAnthropic && !useOpenAI) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LLM_TIMEOUT_MS);
  try {
    const reply = useAnthropic ? await callAnthropic(text, ctrl.signal) : await callOpenAI(text, ctrl.signal);
    return sanitizeRequirement(extractJson(reply));
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  // Same-origin only: keeps other websites from spending our API budget from a visitor's browser.
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return json({ error: 'Forbidden' }, 403);
    } catch {
      return json({ error: 'Forbidden' }, 403);
    }
  }

  const limit = await rateLimit(clientIp(req.headers));
  if (!limit.ok) {
    return json({ error: 'Too many requests. Please wait a moment.', retryAfter: limit.retryAfter }, 429, {
      'Retry-After': String(limit.retryAfter),
    });
  }

  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_BODY) return json({ error: 'Request too large' }, 413);

  let text = '';
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: 'Request too large' }, 413);
    const body = JSON.parse(raw) as { text?: unknown };
    text = typeof body.text === 'string' ? body.text.trim() : '';
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  if (!text) return json({ error: 'Please enter the requirement text.' }, 400);
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);

  const regex = parseRequirementRegex(text);

  let ai: Requirement | null = null;
  let warning: string | undefined;
  try {
    ai = await askLlm(text);
    if (!ai && (process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY)) {
      warning = 'The AI reply could not be understood, so the built-in parser was used.';
    }
  } catch {
    warning = 'The AI service is unavailable right now, so the built-in parser was used.';
  }

  const requirement = ai ?? regex.requirement;
  const response: ParseResponse = {
    requirement,
    kind: guessKind(text, requirement.format),
    source: ai ? 'ai' : 'regex',
    uncertain: findUncertain(requirement, ai ? regex.requirement : null, text),
    warning,
  };
  return json(response);
}
