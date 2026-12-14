"use client";

import { useRef, useState, useTransition } from "react";
import { ASSET_RULES, assetPath, checkAsset, type AssetFolder } from "@/lib/admin/assets";
import { ASSET_BUCKET } from "@/lib/storage";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/**
 * Uploads an image straight to Supabase Storage as the signed in owner, then
 * hands the stored path to a server action that saves it (and removes the old file).
 */
export function AssetUploader({
  folder,
  name,
  label,
  onSaved,
}: {
  folder: AssetFolder;
  name: string;
  label: string;
  onSaved: (path: string) => Promise<{ error: string | null }>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function upload(file: File) {
    setError(null);
    const problem = checkAsset(folder, file);
    if (problem) return setError(problem);

    const path = assetPath(folder, name, file.type, crypto.randomUUID());
    const { error: uploadError } = await createSupabaseBrowserClient()
      .storage.from(ASSET_BUCKET)
      .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (uploadError) return setError(uploadError.message);

    const res = await onSaved(path);
    if (res.error) setError(res.error);
  }

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={input}
        type="file"
        accept={Object.keys(ASSET_RULES[folder].types).join(",")}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) startTransition(() => upload(file));
        }}
      />
      <button
        type="button"
        disabled={pending}
        onClick={() => input.current?.click()}
        className="mono self-start border border-[var(--border-hairline)] px-3 py-1 text-[11px] tracking-[0.04em] uppercase hover:bg-[var(--bg-vellum-subtle)] disabled:opacity-50"
      >
        {pending ? "Uploading…" : label}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
