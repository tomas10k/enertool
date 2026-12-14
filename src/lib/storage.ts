import { publicEnv } from "@/config/env.public";

export const ASSET_BUCKET = "public-assets";

/** Public URL for a file in the public-assets bucket (backgrounds, uploaded logos). */
export function publicAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const clean = path.split("/").map(encodeURIComponent).join("/");
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${ASSET_BUCKET}/${clean}`;
}
