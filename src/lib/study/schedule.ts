import { DefaultScheduler, Rating, type DefaultSchedulerCard, type Grade } from "ts-fsrs";

// Spaced repetition with ts-fsrs (FSRS 7, pinned so stored cards stay readable).
// The app never asks for four buttons: the answer and one confidence tap pick the grade.

export type Card = DefaultSchedulerCard<"FSRS-7">;
export type Confidence = "knew" | "unsure";

/** wrong → Again; right but unsure → Hard; right and knew it → Good. Recall mode uses the same map. */
export function gradeFor(isCorrect: boolean, confidence: Confidence | null): Grade {
  if (!isCorrect) return Rating.Again;
  return confidence === "knew" ? Rating.Good : Rating.Hard;
}

let schedulerPromise: ReturnType<typeof makeScheduler> | null = null;
function makeScheduler(enableFuzz: boolean) {
  return DefaultScheduler({ version: "FSRS-7", desiredRetention: 0.9, enableFuzz });
}
/** One scheduler per process (fuzz spreads cards learned together over nearby days). */
export function scheduler(enableFuzz = true) {
  if (!enableFuzz) return makeScheduler(false);
  return (schedulerPromise ??= makeScheduler(true));
}

/** A stored card (JSON from reviews.card) back to the scheduler's shape. */
export function reviveCard(json: unknown): Card {
  const c = json as Card & { dueAt: string | Date; lastReviewAt: string | Date | null };
  return { ...c, dueAt: new Date(c.dueAt), lastReviewAt: c.lastReviewAt ? new Date(c.lastReviewAt) : null } as Card;
}

/** The columns stored next to the card JSON, for queries. */
export function reviewColumns(card: Card) {
  return {
    card: JSON.parse(JSON.stringify(card)) as Record<string, unknown>,
    due_at: card.dueAt.toISOString(),
    stability: card.stability,
    state: card.state,
    reps: card.reps,
    lapses: card.lapses,
    last_reviewed_at: card.lastReviewAt ? card.lastReviewAt.toISOString() : null,
  };
}

/** Apply one answer to a card (a new card when there is no stored one). */
export async function reviewCard(stored: unknown | null, grade: Grade, now: Date, enableFuzz = true): Promise<Card> {
  const s = await scheduler(enableFuzz);
  const card = stored ? reviveCard(stored) : s.newCard({ now });
  return s.review({ card, grade, now }).card as Card;
}
