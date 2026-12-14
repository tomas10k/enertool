// Where each quiz topic is taught, so a question can send you to its Learn section
// and a Learn section can start a quiz on its own topic.

export const LEARN_TABS = [
  { href: "/study", label: "Practice" },
  { href: "/study/grid", label: "Grid" },
  { href: "/study/storage", label: "Storage" },
  { href: "/study/players", label: "Players" },
] as const;

/** Quiz filters accepted by /study?topic=… : a topic, or a prefix ending in "_*". */
export const QUIZ_TOPICS = ["grid", "storage", "grid_history", "grid_models", "grid_scenarios", "grid_players", "grid_today"] as const;
export type QuizTopic = (typeof QUIZ_TOPICS)[number];

export function isQuizTopic(t: string | undefined): t is QuizTopic {
  return !!t && (QUIZ_TOPICS as readonly string[]).includes(t);
}

/** "grid" covers every grid topic plus the grid glossary; other values match exactly. */
export function topicMatches(filter: QuizTopic, topic: string): boolean {
  return filter === "grid" ? topic === "grid" || topic.startsWith("grid_") : topic === filter;
}

export function quizHref(topic: QuizTopic): string {
  return `/study?topic=${topic}`;
}

const SECTION_BY_TOPIC: Record<string, string> = {
  grid_history: "/study/grid#history",
  grid_models: "/study/grid#models",
  grid_scenarios: "/study/grid#four-answers",
  grid_players: "/study/grid#owners",
  grid_today: "/study/grid#today",
  grid: "/study/grid#chain",
  storage: "/study/storage#ladder",
};

/** Finer targets, keyed "topic:subtopic". */
const SECTION_BY_SUBTOPIC: Record<string, string> = {
  "storage:Units": "/study/storage#units",
  "storage:Classification": "/study/storage#techs",
  "storage:Design": "/study/storage#techs",
  "storage:Companies": "/study/storage#techs",
  "storage:Maturity": "/study/storage#techs",
  "grid_history:The federal line": "/study/grid#chain",
  "grid_history:Timeline": "/study/grid#history",
  "grid_players:Bottlenecks": "/study/grid#valve",
  "grid_players:Demand": "/study/grid#valve",
};

/** The Learn section that teaches a question's topic, or null (news questions). */
export function learnHref(topic: string, subtopic?: string | null): string | null {
  return (subtopic && SECTION_BY_SUBTOPIC[`${topic}:${subtopic}`]) || SECTION_BY_TOPIC[topic] || null;
}
