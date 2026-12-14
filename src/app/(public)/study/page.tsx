import "./study.css";
import "./learn.css";
import { LearnTabs } from "@/components/public/learn/LearnTabs";
import { StudySession } from "@/components/public/study/StudySession";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { viewerOwner } from "@/lib/auth/dal";
import { getOwnerProgress, getStudyItems } from "@/lib/public/study";
import { buildSession, itemKey, type QuestionItem } from "@/lib/study/session";
import { isQuizTopic, topicMatches, type QuizTopic } from "@/lib/study/learn/links";
import { computeStats, masteryByTopic, ptDay } from "@/lib/study/stats";

export const metadata = { title: "Study · Enertool" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Study({ searchParams }: { searchParams: SearchParams }) {
  const raw = (await searchParams).topic;
  const topic: QuizTopic | null = typeof raw === "string" && isQuizTopic(raw) ? raw : null;
  const all = await getStudyItems();
  // "Quiz me on this" from a Learn page: only that topic's cards.
  const items = topic ? all.filter((i) => topicMatches(topic, i.topic)) : all;
  if (!items.length) return <EmptyState>Study cards are coming soon.</EmptyState>;

  // Visitors get a practice set; nothing is saved. The owner gets the spaced repetition queue.
  const owner = await viewerOwner();
  if (!owner) return <StudySession owner={false} pool={items.filter((i): i is QuestionItem => i.type === "question")} />;

  const progress = await getOwnerProgress(owner.userId);
  const now = new Date();
  const today = ptDay(now);

  // New cards introduced today: first ever answer was today.
  const firstSeen = new Map<string, string>();
  for (const a of progress.attempts) {
    const k = itemKey(a.item_type as QuestionItem["type"], a.item_id);
    if (!firstSeen.has(k)) firstSeen.set(k, ptDay(new Date(a.answered_at)));
  }
  const newIntroducedToday = [...firstSeen.values()].filter((d) => d === today).length;

  // A topic quiz right after reading may introduce up to 8 new cards beyond today's quota.
  const rules = topic ? { newPerDay: newIntroducedToday + 8 } : undefined;
  const cards = buildSession({ items, reviews: progress.reviews, now, today, newIntroducedToday, rules });
  if (topic && !cards.length) {
    // Everything here is scheduled for later: a practice round that does not touch the schedule.
    return (
      <>
        <p className="st-note">Nothing in this topic is due yet. Here is a practice round; it does not change your schedule.</p>
        <StudySession owner={false} pool={items.filter((i): i is QuestionItem => i.type === "question")} />
      </>
    );
  }
  const inSession = new Set(cards.map((c) => itemKey(c.item.type, c.item.id)));
  const tomorrow = now.getTime() + 36 * 3_600_000;
  const dueTomorrow = progress.reviews.filter(
    (r) => !inSession.has(itemKey(r.item_type, r.item_id)) && new Date(r.due_at).getTime() <= tomorrow,
  ).length;
  const reviewMap = new Map(progress.reviews.map((r) => [itemKey(r.item_type, r.item_id), r]));
  const mastery = masteryByTopic(all.map((i) => ({ key: itemKey(i.type, i.id), topic: i.type === "question" && i.origin === "news" ? "news" : i.topic })), reviewMap);

  return (
    <StudySession owner cards={cards} stats={computeStats(progress.attempts, now)} mastery={mastery} dueTomorrow={dueTomorrow} />
  );
}

export default function StudyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageShell title="Study" meta="Grid, storage and the players">
      <LearnTabs />
      <Study searchParams={searchParams} />
    </PageShell>
  );
}
