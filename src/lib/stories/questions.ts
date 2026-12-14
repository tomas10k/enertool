import { choice, noul, score } from "@typesafe-ai/sdk";
import { MAX_KNOWN, type LoggedStory } from "./match.ts";

// Story log judgments: typed Jev answers only, never text. These questions are
// constants; article text and logged stories go ONLY into `state`.
// Bump STORY_PROMPT_VERSION whenever a question or criterion changes.

export const STORY_PROMPT_VERSION = "story-v2";

/** Call 1: is the article a story the reader already read, and what kind of piece is it. */
export const MATCH_QUESTIONS = {
  match: choice(
    "Is `article` about the same story as one of the entries in `known` (stories the reader already read)? The same story means the same event or the same ongoing development (the same negotiation, deal, bill, court case, financing or company event), even from another outlet, in another language or with a different angle. A different event that only shares a topic, a company or a country is none. Entries whose title is empty do not exist.",
    {
      known_1: "The same story as `known[0]`.",
      known_2: "The same story as `known[1]`.",
      known_3: "The same story as `known[2]`.",
      known_4: "The same story as `known[3]`.",
      none: "None of them: a different story.",
    },
  ),
  piece_type: choice("What kind of piece is `article`?", {
    news: "A news report or brief: mainly what happened.",
    analysis: "Analysis: explains causes, consequences, numbers or what it means, beyond the facts.",
    opinion: "Opinion, column or editorial: argues a view.",
    explainer: "A background explainer or guide.",
  }),
  depth: score("How worth reading in full is `article` for an informed reader who already knows the basic facts of the story?", [
    "A bare headline or a recap of facts already known.",
    "A short report with little beyond the basic facts.",
    "Some useful detail or context.",
    "Substantial: original reporting, numbers or a clear argument.",
    "Exceptional: a sharp original argument or deep analysis worth reading in full.",
  ]),
} as const;

/** Call 2, only for matched articles: what is new compared with what the reader read. */
export const FOLLOW_QUESTIONS = {
  new_fact: noul(
    "Does `article` report a material fact that is not in `already_read`: a new number, party, date, decision, outcome or a significant reaction? Rewording, background, or the same facts from another outlet do not count.",
  ),
  decision: noul(
    "Does `article` report a decision or completed outcome in this story that is not in `already_read`: a vote passed or failed, a deal signed or closed, a court ruling, a regulatory approval or rejection, a resignation or appointment, a final agreement, or an action that `already_read` described as expected, planned or being prepared and that has now been officially announced or unveiled with its specifics (for example rates, amounts, targets or dates)? An action still only expected, or new commentary on it, does not count.",
  ),
} as const;

export interface StoryArticle {
  title: string;
  excerpt: string;
  source: string;
  language: "en" | "es";
}

const article = (a: StoryArticle) => ({ title: a.title, excerpt: a.excerpt.slice(0, 700), source: a.source, language: a.language });

/** The only place untrusted text enters a match request. Always exactly MAX_KNOWN entries (empty ones padded). */
export function matchState(a: StoryArticle, known: LoggedStory[]) {
  const padded = Array.from({ length: MAX_KNOWN }, (_, i) => {
    const s = known[i];
    return s ? { title: s.title, already_read: s.summary.slice(-900) } : { title: "", already_read: "" };
  });
  return { article: article(a), known: padded };
}

export function followState(a: StoryArticle, story: LoggedStory) {
  return { article: article(a), already_read: { title: story.title, text: story.summary.slice(-1500) } };
}
