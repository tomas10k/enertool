import { AssetUploader } from "@/components/admin/AssetUploader";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { BACKGROUND_TABS, PALETTES } from "@/lib/public/settings";
import { publicAssetUrl } from "@/lib/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { clearBackground, setBackground, setPalette } from "./actions";

const PALETTE_INFO: Record<(typeof PALETTES)[number], { name: string; swatches: string[] }> = {
  verdant: { name: "Gallery Verdant", swatches: ["#264E36", "#2B4C65", "#8C5327"] },
  cedar: { name: "Kyoto Cedar", swatches: ["#3B523A", "#5A4638", "#964B28"] },
  cyanotype: { name: "Cyanotype", swatches: ["#1D5B6E", "#263F73", "#7A4E2D"] },
  mineral: { name: "Mineral Monograph", swatches: ["#3A5A40", "#3D405B", "#7F4F24"] },
  quartz: { name: "Nordic Quartz", swatches: ["#2D5A4C", "#4A3F6B", "#8A4B38"] },
};

async function Appearance() {
  await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("site_settings").select("palette, backgrounds").eq("id", true).single();
  const palette = data?.palette ?? "verdant";
  const backgrounds = (data?.backgrounds ?? {}) as Record<string, string | null>;

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h2 className="digest-meta mono">Palette</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {PALETTES.map((p) => (
            <form key={p} action={setPalette}>
              <input type="hidden" name="palette" value={p} />
              <button
                type="submit"
                className={cn(
                  "flex w-full items-center justify-between border px-3 py-2 text-left text-[15px]",
                  p === palette ? "border-[var(--ink-primary)]" : "border-[var(--border-hairline)] hover:bg-[var(--bg-vellum-subtle)]",
                )}
              >
                <span>
                  {PALETTE_INFO[p].name}
                  {p === palette && <span className="mono ml-2 text-[10px] text-[var(--ink-muted)] uppercase">Active</span>}
                </span>
                <span className="inline-flex gap-[3px]">
                  {PALETTE_INFO[p].swatches.map((c) => (
                    <span key={c} className="inline-block size-[10px]" style={{ background: c }} />
                  ))}
                </span>
              </button>
            </form>
          ))}
        </div>
      </section>

      <section>
        <h2 className="digest-meta mono">Backgrounds</h2>
        <p className="company-thesis mb-4">One photograph per tab. JPG or WebP, up to 8 MB; wide images (2400px or more) look best. Admin and Study pages use the Home photo.</p>
        <div className="flex flex-col">
          {BACKGROUND_TABS.map((tab) => {
            const url = publicAssetUrl(backgrounds[tab]);
            return (
              <div key={tab} className="ledger-row no-logo">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-28 shrink-0 border border-[var(--border-hairline)] bg-[#2B3138]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {url && <img src={url} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <span className="company-name capitalize">{tab}</span>
                </div>
                <AssetUploader folder="backgrounds" name={tab} label={url ? "Replace" : "Upload"} onSaved={setBackground.bind(null, tab)} />
                {url ? (
                  <form action={clearBackground}>
                    <input type="hidden" name="tab" value={tab} />
                    <button type="submit" className="mono text-[11px] text-[var(--ink-muted)] uppercase hover:text-destructive">
                      Remove
                    </button>
                  </form>
                ) : (
                  <span className="mono text-[11px] text-[var(--ink-muted)] uppercase">Default</span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function AppearancePage() {
  return (
    <PageShell title="Appearance" meta="Palette and backgrounds">
      <Appearance />
    </PageShell>
  );
}
