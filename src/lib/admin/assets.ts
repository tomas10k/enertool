// Rules for uploaded images, shared by the browser uploader and server actions.

export const ASSET_RULES = {
  backgrounds: { maxBytes: 8 * 1024 * 1024, types: { "image/jpeg": "jpg", "image/webp": "webp" } },
  logos: { maxBytes: 1024 * 1024, types: { "image/png": "png", "image/webp": "webp", "image/svg+xml": "svg" } },
} as const;

export type AssetFolder = keyof typeof ASSET_RULES;

/** Returns an error message, or null when the file is acceptable. */
export function checkAsset(folder: AssetFolder, file: { size: number; type: string }): string | null {
  const rule = ASSET_RULES[folder];
  if (!(file.type in rule.types)) return `Use ${Object.values(rule.types).join(", ").toUpperCase()}.`;
  if (file.size > rule.maxBytes) return `Max ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`;
  return null;
}

/** Storage path for a new upload: folder/name-uuid.ext */
export function assetPath(folder: AssetFolder, name: string, type: string, uuid: string): string {
  const ext = (ASSET_RULES[folder].types as Record<string, string>)[type] ?? "bin";
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "asset";
  return `${folder}/${safe}-${uuid}.${ext}`;
}

/** Server side check that a path came from assetPath() for the expected folder. */
export function isAssetPath(folder: AssetFolder, path: string): boolean {
  const exts = Object.values(ASSET_RULES[folder].types).join("|");
  return new RegExp(`^${folder}/[a-z0-9-]{1,40}-[0-9a-f-]{36}\\.(${exts})$`).test(path);
}
