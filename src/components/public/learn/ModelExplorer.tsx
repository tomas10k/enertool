"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { MODELS } from "@/lib/study/learn/gridModels";
import { cn } from "@/lib/utils";
import { ChainBar } from "./ChainBar";

/** The four models: pick one to see its chain, how it works, and what breaks. */
export function ModelExplorer() {
  const [key, setKey] = useState(MODELS[0]!.key);
  const m = MODELS.find((x) => x.key === key)!;

  return (
    <div className="me">
      <div className="me-tabs" role="tablist">
        {MODELS.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={x.key === key} className={cn("me-tab", `model-${x.key}`, x.key === key && "is-active")} onClick={() => setKey(x.key)}>
            <span className="me-tab-name">{x.name}</span>
            <span className="me-tab-where">{x.where}</span>
          </button>
        ))}
      </div>

      <div key={key} className="me-body">
        <div className="me-qs">
          <Answer yes={m.rto} q="An RTO runs the grid" />
          <Answer yes={m.brokenUp} q="The state broke up its utility" />
        </div>

        <ChainBar chain={m.chain} />

        <ol className="me-steps">
          {m.steps.map((s, n) => (
            <li key={s.title}>
              <span className="me-step-num mono">{n + 1}</span>
              <b>{s.title}</b>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>

        {m.works.length > 0 && (
          <div className="me-split">
            <List title="What works" tone="good" items={m.works} />
            <List title="Where it sticks" tone="bad" items={m.sticks} />
          </div>
        )}

        <dl className="me-players">
          {m.players.map((p) => (
            <div key={p.role}>
              <dt className="mono">{p.role}</dt>
              <dd>{p.names}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function Answer({ yes, q }: { yes: boolean; q: string }) {
  return (
    <span className={cn("me-q", yes ? "is-yes" : "is-no")}>
      {yes ? <Check size={15} aria-hidden /> : <X size={15} aria-hidden />} {q}
      <span className="sr-only">{yes ? ": yes" : ": no"}</span>
    </span>
  );
}

function List({ title, tone, items }: { title: string; tone: "good" | "bad"; items: { title: string; text: string }[] }) {
  return (
    <div className={cn("me-list", `is-${tone}`)}>
      <h4>{title}</h4>
      {items.map((i) => (
        <p key={i.title}>
          <b>{i.title}.</b> {i.text}
        </p>
      ))}
    </div>
  );
}
