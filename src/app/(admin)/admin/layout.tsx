// The site header and background come from the root layout; admin pages render
// on vellum sheets like the public site. Auth is enforced in each page and
// server action via verifyOwner() (layouts do not rerun on navigation).
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
