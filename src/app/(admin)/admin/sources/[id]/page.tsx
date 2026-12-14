import { notFound } from "next/navigation";
import { z } from "zod";
import { DangerButton } from "@/components/admin/Field";
import { SourceForm } from "@/components/admin/SourceForm";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteSource, saveSource } from "../actions";

async function EditSource({ params }: PageProps<"/admin/sources/[id]">) {
  await verifyOwner();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: source } = await supabase
    .from("sources")
    .select("id, name, slug, kind, url, sender_match, include_match, homepage, language, default_region, enabled")
    .eq("id", id)
    .maybeSingle();
  if (!source) notFound();

  return (
    <div className="flex flex-col gap-8">
      <SourceForm action={saveSource.bind(null, source.id)} defaults={source} />
      <form action={deleteSource} className="border-t border-[var(--border-hairline)] pt-4">
        <input type="hidden" name="id" value={source.id} />
        <DangerButton>Delete this source</DangerButton>
      </form>
    </div>
  );
}

export default function EditSourcePage(props: PageProps<"/admin/sources/[id]">) {
  return (
    <PageShell title="Edit source">
      <EditSource {...props} />
    </PageShell>
  );
}
