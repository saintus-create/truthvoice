export type EvidenceStatus = "unreviewed" | "supported" | "challenged" | "mixed" | "insufficient";

export interface StatementReviewItem {
  id: string;
  text: string;
  status: EvidenceStatus;
  source: string;
  notes: string;
}

export interface PotentialDiscrepancy {
  firstId: string;
  secondId: string;
  reasons: Array<"negation marker differs" | "numeric detail differs">;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "i", "me", "my", "mine", "you", "your", "yours", "he", "him", "his", "she", "her", "hers", "it", "its", "we", "us", "our", "ours", "they", "them", "their", "theirs",
  "this", "that", "these", "those", "who", "what", "when", "where", "why", "how", "and", "or", "but", "if", "then", "because", "as", "to", "of", "in", "on", "at", "by", "from", "for", "with", "about", "into", "over", "under", "before", "after",
]);

const WORD_NUMBERS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19", twenty: "20",
};

const NEGATION = /\b(?:not|never|no|without|cannot|can't|didn't|doesn't|isn't|wasn't|weren't|won't|wouldn't|shouldn't|couldn't|haven't|hasn't|hadn't|ain't|[a-z]+n't)\b/i;
const TOKEN = /\b(?:\d+(?:[.,]\d+)*|[a-z]+(?:'[a-z]+)?)\b/g;

export function createStatementItem(text: string): StatementReviewItem {
  const id = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `statement-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { id, text, status: "unreviewed", source: "", notes: "" };
}

/** Split only on explicit line breaks and ordinary sentence punctuation; users can edit every result. */
export function parseStatementLines(transcript: string): StatementReviewItem[] {
  return transcript
    .split(/\r?\n+|(?<=[.!?])\s+/u)
    .map((text) => text.trim())
    .filter(Boolean)
    .map(createStatementItem);
}

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[’]/g, "'").match(TOKEN) ?? [];
}

function normalizedNumbers(tokens: string[]): Set<string> {
  return new Set(tokens.flatMap((token) => {
    const number = WORD_NUMBERS[token];
    if (number !== undefined) return [number];
    return /^\d/.test(token) ? [token.replace(/,/g, "")] : [];
  }));
}

function contentWords(tokens: string[]): Set<string> {
  return new Set(tokens.filter((token) =>
    !STOP_WORDS.has(token) && WORD_NUMBERS[token] === undefined && !/^\d/.test(token) && !NEGATION.test(token),
  ));
}

/**
 * Surface-form check only: suggests a human compare two highly similar lines
 * when negation markers or explicit numeric values differ. It does not determine
 * whether either line is factual, contradictory in context, or intentionally false.
 */
export function findPotentialDiscrepancies(items: StatementReviewItem[]): PotentialDiscrepancy[] {
  const results: PotentialDiscrepancy[] = [];
  for (let i = 0; i < items.length; i++) {
    const first = items[i];
    const firstTokens = tokenize(first.text);
    const firstWords = contentWords(firstTokens);
    const firstNumbers = normalizedNumbers(firstTokens);
    const firstNegated = NEGATION.test(first.text);
    if (!firstWords.size) continue;

    for (let j = i + 1; j < items.length; j++) {
      const second = items[j];
      const secondTokens = tokenize(second.text);
      const secondWords = contentWords(secondTokens);
      if (!secondWords.size) continue;

      const shared = [...firstWords].filter((word) => secondWords.has(word)).length;
      const union = new Set([...firstWords, ...secondWords]).size;
      const overlap = union ? shared / union : 0;
      if (shared === 0 || overlap < 0.6) continue;

      const reasons: PotentialDiscrepancy["reasons"] = [];
      if (firstNegated !== NEGATION.test(second.text)) reasons.push("negation marker differs");

      const secondNumbers = normalizedNumbers(secondTokens);
      const sameNumbers = firstNumbers.size === secondNumbers.size && [...firstNumbers].every((n) => secondNumbers.has(n));
      if (firstNumbers.size > 0 && secondNumbers.size > 0 && !sameNumbers) reasons.push("numeric detail differs");

      if (reasons.length) results.push({ firstId: first.id, secondId: second.id, reasons });
    }
  }
  return results;
}

export const EVIDENCE_STATUS_LABELS: Record<EvidenceStatus, string> = {
  unreviewed: "Not reviewed",
  supported: "Supporting evidence",
  challenged: "Contrary evidence",
  mixed: "Mixed evidence",
  insufficient: "Insufficient evidence",
};