import { CompanyForm } from "@/components/admin/CompanyForm";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createCompany } from "../actions";

async function NewCompany() {
  await verifyOwner();
  return <CompanyForm action={createCompany} />;
}

export default function NewCompanyPage() {
  return (
    <PageShell title="Add company">
      <NewCompany />
    </PageShell>
  );
}
