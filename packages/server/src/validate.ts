import type { EmoteType } from '@ddz/shared';

const VALID_EMOTES = new Set<string>(['egg', 'water', 'tomato', 'flower', 'slap']);

export function validateNickname(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (s.length < 1 || s.length > 16) return null;
  return s;
}

export function validateRoomCode(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toUpperCase();
  if (s.length < 1 || s.length > 8) return null;
  if (!/^[A-Z0-9]+$/.test(s)) return null;
  return s;
}

export function validateCardIds(v: unknown): number[] | null {
  if (!Array.isArray(v)) return null;
  if (v.length > 20) return null;
  const ids: number[] = [];
  for (const item of v) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item > 53) return null;
    ids.push(item);
  }
  return ids;
}

export function validateBidValue(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isInteger(v)) return null;
  if (v < 0 || v > 3) return null;
  return v;
}

export function validateChatMessage(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  if (v.length < 1 || v.length > 200) return null;
  return v;
}

export function validateEmoteType(v: unknown): EmoteType | null {
  if (typeof v !== 'string') return null;
  if (!VALID_EMOTES.has(v)) return null;
  return v as EmoteType;
}

export function validateTargetIndex(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isInteger(v)) return null;
  if (v < 0 || v > 2) return null;
  return v;
}

export function validateBoolean(v: unknown): boolean | null {
  if (typeof v !== 'boolean') return null;
  return v;
}
