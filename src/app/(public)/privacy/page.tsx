import { PageShell } from "@/components/shell/PageShell";

export const metadata = { title: "Privacy · Enertool" };

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "Who we are",
    body: [
      "Enertool is a personal project that publishes a daily brief on energy, macro and technology news, plus profiles of cleantech and AI infrastructure companies. It is operated by its owner for personal and educational use.",
    ],
  },
  {
    title: "Visitors",
    body: [
      "You can read the public site without an account. We do not run advertising, analytics trackers or third party marketing cookies. Our hosting provider may keep standard server logs (such as IP address and browser type) for security and reliability.",
      "Company logos are loaded from Brandfetch, which receives standard request information from your browser when a logo is displayed.",
    ],
  },
  {
    title: "Sign in",
    body: [
      "Only the site owner can sign in, using Google Sign In, to manage content. Sign in uses a session cookie that is needed for that purpose only. No one else can create an account.",
    ],
  },
  {
    title: "Google user data (Gmail)",
    body: [
      "With the owner's consent, Enertool requests read only access (gmail.readonly) to the owner's own newsletter inboxes. It reads only messages from newsletter senders the owner has listed, extracts the news stories they contain, and stores those stories to build the daily brief. Messages from any other sender are not read beyond the sender address and are never stored.",
      "Enertool never sends, deletes or changes email, does not access any other Google data, does not sell or share Google user data, and does not use it for advertising. Data is stored in our database provider (Supabase) and processed by the AI services that sort and summarize stories.",
      "Enertool's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
      "Access can be revoked at any time from the Google Account permissions page, after which no further email is read.",
    ],
  },
  {
    title: "Retention and changes",
    body: [
      "Stored stories and briefs are kept to power the site and its archive and can be deleted by the owner at any time. If this policy changes, the updated version will be posted on this page.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <PageShell title="Privacy" meta="Last updated November 21, 2026">
      {SECTIONS.map((s) => (
        <section key={s.title} className="mb-8">
          <h2 className="digest-meta mono">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p.slice(0, 32)} className="digest-summary mb-3">
              {p}
            </p>
          ))}
        </section>
      ))}
    </PageShell>
  );
}
