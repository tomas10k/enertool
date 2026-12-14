import { notFound } from "next/navigation";
import { z } from "zod";
import { AssetUploader } from "@/components/admin/AssetUploader";
import { CompanyForm } from "@/components/admin/CompanyForm";
import { DangerButton } from "@/components/admin/Field";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clearCompanyLogo, deleteCompany, setCompanyLogo, updateCompany } from "../actions";

async function EditCompany({ params }: PageProps<"/admin/companies/[id]">) {
  await verifyOwner();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: company } = await supabase
    .from("companies")
    .select("id, slug, name, website, logo_path, category, what_they_do, how_it_works, status, identity_flag, pitchbook_name, pitchbook_industry, hq_location, country, valuation_usd_m, valuation_source, valuation_as_of, last_round_type, last_round_date, last_round_amount_usd, total_raised_usd")
    .eq("id", id)
    .maybeSingle();
  if (!company) notFound();

  return (
    <div className="flex flex-col gap-8">
      {company.identity_flag && (
        <p className="border border-[var(--accent-grid)] p-3 text-sm">
          <span className="mono ink-grid text-[10px] uppercase">Unsure this is the right company</span>
          <br />
          {company.identity_flag}
          {company.pitchbook_name && <span className="mono block text-[11px] text-[var(--ink-muted)]">PitchBook name: {company.pitchbook_name}</span>}
          <span className="mono block text-[11px] text-[var(--ink-muted)]">Saving this form marks it as reviewed.</span>
        </p>
      )}
      <section className="flex flex-wrap items-center gap-6 border-b border-[var(--border-hairline)] pb-6">
        <CompanyLogo company={company} name={company.name} size={72} />
        <CompanyLogo company={company} name={company.name} size={36} variant="logo" />
        <div className="flex flex-col gap-2">
          <span className="mono text-[10px] tracking-[0.05em] text-[var(--ink-muted)] uppercase">
            {company.logo_path ? "Uploaded logo" : "Automatic logo from the website"}
          </span>
          <AssetUploader folder="logos" name={company.slug} label={company.logo_path ? "Replace logo" : "Upload logo"} onSaved={setCompanyLogo.bind(null, company.id)} />
          {company.logo_path && (
            <form action={clearCompanyLogo}>
              <input type="hidden" name="id" value={company.id} />
              <button type="submit" className="mono text-[11px] text-[var(--ink-muted)] uppercase hover:text-destructive">
                Use automatic logo
              </button>
            </form>
          )}
          <span className="text-xs text-[var(--ink-muted)]">PNG, WebP or SVG, up to 1 MB. Square works best.</span>
        </div>
      </section>
      <CompanyForm action={updateCompany.bind(null, company.id)} defaults={company} />
      <form action={deleteCompany} className="border-t border-[var(--border-hairline)] pt-4">
        <input type="hidden" name="id" value={company.id} />
        <DangerButton>Delete {company.name}</DangerButton>
      </form>
    </div>
  );
}

export default function EditCompanyPage(props: PageProps<"/admin/companies/[id]">) {
  return (
    <PageShell title="Edit company">
      <EditCompany {...props} />
    </PageShell>
  );
}
