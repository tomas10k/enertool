import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSET_RULES, isAssetPath, type AssetFolder } from "@/lib/admin/assets";
import { ASSET_BUCKET } from "@/lib/storage";

/**
 * Confirms a browser upload landed where expected and respects the folder's size
 * and type rules (the client check alone is not trusted). Removes it if not.
 */
export async function verifyUpload(supabase: SupabaseClient, folder: AssetFolder, path: string): Promise<string | null> {
  if (!isAssetPath(folder, path)) return "Unexpected file path.";
  const name = path.slice(folder.length + 1);
  const { data, error } = await supabase.storage.from(ASSET_BUCKET).list(folder, { search: name, limit: 1 });
  const meta = data?.find((o) => o.name === name)?.metadata as { size?: number; mimetype?: string } | undefined;
  if (error || !meta) return "Upload not found. Try again.";

  const rule = ASSET_RULES[folder];
  if ((meta.size ?? Infinity) > rule.maxBytes || !(String(meta.mimetype) in rule.types)) {
    await supabase.storage.from(ASSET_BUCKET).remove([path]);
    return "File too large or wrong type.";
  }
  return null;
}

/** Best effort removal of a replaced file; never blocks the save. */
export async function removeAsset(supabase: SupabaseClient, path: string | null | undefined): Promise<void> {
  if (!path) return;
  const { error } = await supabase.storage.from(ASSET_BUCKET).remove([path]);
  if (error) console.warn("[assets] could not remove old file:", error.message);
}
