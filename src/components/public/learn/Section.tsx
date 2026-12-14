import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { quizHref, type QuizTopic } from "@/lib/study/learn/links";
import type { Source } from "@/lib/study/learn/sources";
import { Sources } from "./Sources";

/** A Learn section: a short headline that states the idea, the visual, then a quiz on it. */
export function Section({ id, kicker, title, children, quiz, sources }: { id: string; kicker: string; title: string; children: ReactNode; quiz?: QuizTopic; sources?: Source[] }) {
  return (
    <section id={id} className="ls">
      <span className="ls-kicker mono">{kicker}</span>
      <h2 className="ls-title">{title}</h2>
      {children}
      {sources && <Sources items={sources} />}
      {quiz && <QuizMe topic={quiz} />}
    </section>
  );
}

export function QuizMe({ topic, label = "Quiz me on this" }: { topic: QuizTopic; label?: string }) {
  return (
    <Link href={quizHref(topic)} className="ls-quiz">
      {label} <ArrowRight size={16} aria-hidden />
    </Link>
  );
}
