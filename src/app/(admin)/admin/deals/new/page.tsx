import { DealForm } from "@/components/admin/DealForm";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveDeal } from "../actions";

async function NewDeal() {
  await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const { data: companies } = await supabase.from("companies").select("id, name").order("name");
  return <DealForm action={saveDeal.bind(null, null)} companies={companies ?? []} />;
}

export default function NewDealPage() {
  return (
    <PageShell title="Add deal">
      <NewDeal />
    </PageShell>
  );
}
