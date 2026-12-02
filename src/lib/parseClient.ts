import { parseRequirementRegex } from './parser/regex';
import { findUncertain } from './parser/uncertain';
import type { ParseResponse } from './types';

/**
 * Sends ONLY the requirement text to our serverless function. If the call
 * fails for any reason (offline, rate limit, server error) the built-in regex
 * parser runs locally so the user is never stuck.
 */
export async function parseRequirement(text: string): Promise<ParseResponse> {
  try {
    const res = await fetch('/api/parse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return (await res.json()) as ParseResponse;
    throw new Error(res.status === 429 ? 'rate' : 'server');
  } catch (e) {
    const local = parseRequirementRegex(text);
    const rate = e instanceof Error && e.message === 'rate';
    return {
      requirement: local.requirement,
      kind: local.kind,
      source: 'regex',
      uncertain: findUncertain(local.requirement, null, text),
      warning: rate
        ? 'Too many requests to the AI right now, so the built-in parser was used.'
        : 'Could not reach the AI, so the built-in parser was used. Please check the values.',
    };
  }
}
