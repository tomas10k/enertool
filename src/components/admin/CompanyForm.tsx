"use client";

import { useActionState } from "react";
import { COMPANY_CATEGORIES, COMPANY_STATUSES, type CompanyInput } from "@/lib/admin/companySchema";
import { Field, fieldClass, initialFormState, SaveButton, type FormState } from "./Field";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const TRACKER_FIELDS: [keyof CompanyInput, string, "text" | "date"][] = [
  ["hq_location", "HQ (city, state or country)", "text"],
  ["country", "Country", "text"],
  ["pitchbook_industry", "Type (PitchBook industry)", "text"],
  ["valuation_usd_m", "Valuation ($M)", "text"],
  ["valuation_source", "Valuation source", "text"],
  ["valuation_as_of", "Valuation as of", "date"],
  ["last_round_type", "Last round (e.g. Series B)", "text"],
  ["last_round_date", "Last round date", "date"],
  ["last_round_amount_usd", "Last round amount (USD)", "text"],
  ["total_raised_usd", "Total raised (USD)", "text"],
];

export function CompanyForm({ action, defaults }: { action: Action; defaults?: Partial<CompanyInput> }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const err = (name: string) => state.fieldErrors[name]?.[0];

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={err("name")}>
          <input name="name" required defaultValue={defaults?.name ?? ""} className={fieldClass} />
        </Field>
        <Field label="Website (used to find the logo)" error={err("website")}>
          <input name="website" type="url" placeholder="https://" defaultValue={defaults?.website ?? ""} className={fieldClass} />
        </Field>
        <Field label="Category" error={err("category")}>
          <select name="category" className={fieldClass} defaultValue={defaults?.category ?? "other"}>
            {COMPANY_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Status" error={err("status")}>
          <select name="status" className={fieldClass} defaultValue={defaults?.status ?? "proposed"}>
            {COMPANY_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {TRACKER_FIELDS.map(([name, label, type]) => (
          <Field key={name} label={label} error={err(name)}>
            <input
              name={name}
              type={type}
              inputMode={type === "text" && /usd|valuation/.test(name) ? "decimal" : undefined}
              defaultValue={(defaults?.[name] as string | number | null | undefined) ?? ""}
              className={fieldClass}
            />
          </Field>
        ))}
      </div>
      <Field label="What they do: what, who they sell to, how they differentiate (2 to 3 sentences)" error={err("what_they_do")}>
        <textarea name="what_they_do" rows={4} className={fieldClass} defaultValue={defaults?.what_they_do ?? ""} />
      </Field>
      <Field label="How it works: plain language, with the key tradeoff (80 to 120 words)" error={err("how_it_works")}>
        <textarea name="how_it_works" rows={6} className={fieldClass} defaultValue={defaults?.how_it_works ?? ""} />
      </Field>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <SaveButton pending={pending} />
    </form>
  );
}
