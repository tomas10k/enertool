import type { Confidence } from "@/lib/study/schedule";

export interface CardResult {
  topic: string;
  isCorrect: boolean;
  confidence: Confidence | null;
  ms: number | null;
}

/** Ignore keys typed into inputs, and with modifier keys held. */
export function plainKey(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !e.metaKey && !e.ctrlKey && !e.altKey && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}
