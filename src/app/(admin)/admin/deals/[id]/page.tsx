import { notFound } from "next/navigation";
import { z } from "zod";
import { DealForm } from "@/components/admin/DealForm";
import { DangerButton } from "@/components/admin/Field";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteDeal, saveDeal } from "../actions";

async function EditDeal({ params }: PageProps<"/admin/deals/[id]">) {
  await verifyOwner();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createSupabaseServerClient();
  const [{ data: deal }, { data: companies }] = await Promise.all([
    supabase
      .from("deals")
      .select("id, company, company_id, amount_usd, round, investors, announced_on, source_name, source_url, hidden")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("companies").select("id, name").order("name"),
  ]);
  if (!deal) notFound();

  return (
    <div className="flex flex-col gap-8">
      <DealForm action={saveDeal.bind(null, deal.id)} defaults={deal} companies={companies ?? []} />
      <form action={deleteDeal} className="border-t border-[var(--border-hairline)] pt-4">
        <input type="hidden" name="id" value={deal.id} />
        <DangerButton>Delete this deal</DangerButton>
      </form>
    </div>
  );
}

export default function EditDealPage(props: PageProps<"/admin/deals/[id]">) {
  return (
    <PageShell title="Edit deal">
      <EditDeal {...props} />
    </PageShell>
  );
}
