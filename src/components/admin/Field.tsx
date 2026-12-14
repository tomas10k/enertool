import type { ReactNode } from "react";

export const fieldClass = "w-full border border-[var(--border-hairline)] bg-transparent px-3 py-2 text-[15px]";

export interface FormState {
  error: string | null;
  fieldErrors: Record<string, string[] | undefined>;
}
export const initialFormState: FormState = { error: null, fieldErrors: {} };

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="mono text-[10px] tracking-[0.05em] text-[var(--ink-muted)] uppercase">{label}</span>
      {children}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </label>
  );
}

export function SaveButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="mono self-start border border-[var(--ink-primary)] px-4 py-2 text-[11px] tracking-[0.05em] uppercase hover:bg-[var(--bg-vellum-subtle)] disabled:opacity-50"
    >
      {pending ? "Saving…" : "Save"}
    </button>
  );
}

export function DangerButton({ children }: { children: ReactNode }) {
  return (
    <button type="submit" className="mono text-[11px] tracking-[0.05em] text-destructive uppercase underline-offset-4 hover:underline">
      {children}
    </button>
  );
}
