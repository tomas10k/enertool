"use client";

import { useActionState } from "react";
import { Field, fieldClass, initialFormState, SaveButton, type FormState } from "./Field";

export interface SourceDefaults {
  name?: string;
  slug?: string;
  kind?: "rss" | "email";
  url?: string | null;
  sender_match?: string | null;
  include_match?: string | null;
  homepage?: string | null;
  language?: "en" | "es";
  default_region?: string | null;
  enabled?: boolean;
}

export function SourceForm({
  action,
  defaults,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults?: SourceDefaults;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = (k: string) => state.fieldErrors[k]?.[0];

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={err("name")}>
          <input name="name" required defaultValue={defaults?.name ?? ""} className={fieldClass} />
        </Field>
        <Field label="Slug (optional, from the name)" error={err("slug")}>
          <input name="slug" defaultValue={defaults?.slug ?? ""} className={fieldClass} />
        </Field>
        <Field label="Kind" error={err("kind")}>
          <select name="kind" defaultValue={defaults?.kind ?? "email"} className={fieldClass}>
            <option value="email">Newsletter (email)</option>
            <option value="rss">Feed (RSS)</option>
          </select>
        </Field>
        <Field label="Language" error={err("language")}>
          <select name="language" defaultValue={defaults?.language ?? "en"} className={fieldClass}>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </Field>
        <Field label="Feed URL (feeds only)" error={err("url")}>
          <input name="url" type="url" placeholder="https://" defaultValue={defaults?.url ?? ""} className={fieldClass} />
        </Field>
        <Field label="Sender address (newsletters only, private)" error={err("sender_match")}>
          <input name="sender_match" placeholder="newsletters@example.com" defaultValue={defaults?.sender_match ?? ""} className={fieldClass} />
        </Field>
        <Field label="Only these issues (newsletters sharing a sender, separate with |)" error={err("include_match")}>
          <input name="include_match" placeholder="Energy Source|Moral Money" defaultValue={defaults?.include_match ?? ""} className={fieldClass} />
        </Field>
        <Field label="Homepage (shown publicly)" error={err("homepage")}>
          <input name="homepage" type="url" placeholder="https://" defaultValue={defaults?.homepage ?? ""} className={fieldClass} />
        </Field>
        <Field label="Region" error={err("default_region")}>
          <input name="default_region" placeholder="US, Mexico, Spain, Europe" defaultValue={defaults?.default_region ?? ""} className={fieldClass} />
        </Field>
      </div>
      <label className="mono flex items-center gap-2 text-[11px] uppercase text-[var(--ink-muted)]">
        <input name="enabled" type="checkbox" defaultChecked={defaults?.enabled ?? true} /> Enabled (used by the pipeline and shown publicly)
      </label>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <SaveButton pending={pending} />
    </form>
  );
}
