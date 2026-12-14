"use client";

import { useActionState } from "react";
import { Field, fieldClass, initialFormState, SaveButton, type FormState } from "./Field";

export interface DealDefaults {
  company?: string;
  company_id?: string | null;
  amount_usd?: number | null;
  round?: string | null;
  investors?: string[];
  announced_on?: string;
  source_name?: string | null;
  source_url?: string | null;
  hidden?: boolean;
}

export function DealForm({
  action,
  defaults,
  companies,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults?: DealDefaults;
  companies: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = (k: string) => state.fieldErrors[k]?.[0];

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company" error={err("company")}>
          <input name="company" required defaultValue={defaults?.company ?? ""} className={fieldClass} />
        </Field>
        <Field label="Linked company (shows its logo)" error={err("company_id")}>
          <select name="company_id" defaultValue={defaults?.company_id ?? ""} className={fieldClass}>
            <option value="">None</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Amount (USD)" error={err("amount_usd")}>
          <input name="amount_usd" inputMode="decimal" placeholder="405000000" defaultValue={defaults?.amount_usd ?? ""} className={fieldClass} />
        </Field>
        <Field label="Round" error={err("round")}>
          <input name="round" placeholder="Series F" defaultValue={defaults?.round ?? ""} className={fieldClass} />
        </Field>
        <Field label="Announced" error={err("announced_on")}>
          <input name="announced_on" type="date" required defaultValue={defaults?.announced_on ?? ""} className={fieldClass} />
        </Field>
        <Field label="Investors (comma separated)" error={err("investors")}>
          <input name="investors" defaultValue={defaults?.investors?.join(", ") ?? ""} className={fieldClass} />
        </Field>
        <Field label="Source name" error={err("source_name")}>
          <input name="source_name" defaultValue={defaults?.source_name ?? ""} className={fieldClass} />
        </Field>
        <Field label="Source link" error={err("source_url")}>
          <input name="source_url" type="url" placeholder="https://" defaultValue={defaults?.source_url ?? ""} className={fieldClass} />
        </Field>
      </div>
      <label className="mono flex items-center gap-2 text-[11px] uppercase text-[var(--ink-muted)]">
        <input name="hidden" type="checkbox" defaultChecked={defaults?.hidden ?? false} /> Hide from the public site
      </label>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <SaveButton pending={pending} />
    </form>
  );
}
