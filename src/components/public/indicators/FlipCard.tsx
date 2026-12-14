"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Phase = "closed" | "opening" | "open" | "closing";
interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const MS = 520;

function target(): Box {
  const vw = window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight; // iOS: excludes the browser bars
  const phone = vw < 640;
  const width = Math.min(820, vw - (phone ? 16 : 24));
  const height = Math.min(phone ? 600 : 560, vh - (phone ? 32 : 96));
  return { width, height, left: (vw - width) / 2, top: Math.max(16, (vh - height) / 2) };
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A home card that lifts out of the grid as a callout: it grows from its spot to
// a large centered panel while turning over to the chart. A click anywhere outside
// the panel, or Escape, shrinks it back. The grid keeps an invisible placeholder,
// so nothing around it moves.
// Fronts with their own scrolling (the power pager) sit above the stretched button;
// a tap on any element marked `data-opens-callout` opens the callout too.
export function FlipCard({ label, front, back, className = "" }: { label: string; front: ReactNode; back: ReactNode; className?: string }) {
  const [phase, setPhase] = useState<Phase>("closed");
  const [box, setBox] = useState<Box | null>(null);
  // The chart mounts once the panel has landed: resizing it every animation frame stutters on phones.
  const [settled, setSettled] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardBox = (): Box => {
    const r = card.current!.getBoundingClientRect();
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  };

  const open = () => {
    if (phase !== "closed") return;
    if (reduced()) {
      setBox(target());
      setPhase("open");
      setSettled(true);
      return;
    }
    setBox(cardBox());
    setPhase("opening");
  };

  const close = () => {
    if (phase !== "open" && phase !== "opening") return;
    if (reduced()) {
      setPhase("closed");
      return;
    }
    setSettled(false);
    setBox(cardBox());
    setPhase("closing");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPhase("closed"), MS + 40);
  };

  // Opening: paint once at the card's spot, then move to the target (so it animates).
  useLayoutEffect(() => {
    if (phase !== "opening") return;
    panel.current?.getBoundingClientRect();
    const id = requestAnimationFrame(() => {
      setBox(target());
      setPhase("open");
    });
    return () => cancelAnimationFrame(id);
  }, [phase]);

  // Lock the page behind the callout (iOS keeps scrolling the body otherwise).
  useEffect(() => {
    if (phase === "closed") return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "open" || settled) return;
    const t = setTimeout(() => setSettled(true), MS + 40);
    return () => clearTimeout(t);
  }, [phase, settled]);

  useEffect(() => {
    if (phase === "open") panel.current?.focus({ preventScroll: true });
    if (phase === "closed" && box) hit.current?.focus({ preventScroll: true });
    if (phase !== "open") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onResize = () => setBox(target());
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const turned = phase === "open";
  const style: CSSProperties | undefined = box ? { top: box.top, left: box.left, width: box.width, height: box.height } : undefined;

  return (
    <div
      ref={card}
      className={`flip-card ${className} ${phase !== "closed" ? "is-lifted" : ""}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-opens-callout]")) open();
      }}
    >
      {front}
      {/* Covers the whole card (stretched button), so the reading stays plain content. */}
      <button ref={hit} type="button" className="flip-hit" aria-haspopup="dialog" aria-expanded={phase === "open"} aria-label={`${label}: show chart`} onClick={open} />
      {phase !== "closed" &&
        createPortal(
          <>
            <div className={`callout-backdrop ${turned ? "is-on" : ""}`} onClick={close} aria-hidden />
            <div
              ref={panel}
              className={`callout ${turned ? "is-turned" : ""}`}
              style={style}
              role="dialog"
              aria-modal="true"
              aria-label={`${label} chart`}
              tabIndex={-1}
            >
              <div className={`callout-face callout-front ${className}`} aria-hidden>
                {front}
              </div>
              <div className="callout-face callout-back">
                <div className="callout-head mono">{label}</div>
                {settled && phase === "open" && <div className="callout-body">{back}</div>}
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
