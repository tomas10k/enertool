import { SourceForm } from "@/components/admin/SourceForm";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { saveSource } from "../actions";

async function NewSource({ searchParams }: PageProps<"/admin/sources/new">) {
  await verifyOwner();
  const { sender } = await searchParams;
  // "Add as source" from Health prefills a newsletter with the unknown sender.
  const defaults = typeof sender === "string" ? { kind: "email" as const, sender_match: sender.slice(0, 200) } : undefined;
  return <SourceForm action={saveSource.bind(null, null)} defaults={defaults} />;
}

export default function NewSourcePage(props: PageProps<"/admin/sources/new">) {
  return (
    <PageShell title="Add source">
      <NewSource {...props} />
    </PageShell>
  );
}
