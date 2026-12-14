import { z } from "zod";

// Pure schemas, safe to import anywhere (including tests).
// Runtime access goes through env.public.ts (browser safe) or env.server.ts (server only).

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  /** Brandfetch Logo API client ID (public by design). Optional: lettermarks without it. */
  NEXT_PUBLIC_BRANDFETCH_CLIENT_ID: z.string().min(4).optional(),
});

export const serverEnvSchema = publicEnvSchema.extend({
  ALLOWED_EMAIL: z.email(),
  /** Admin, Digests: send test and resend. Optional: those buttons explain when it is missing. */
  RESEND_API_KEY: z.string().min(10).optional(),
});

/** Jobs and scripts: service role access, never imported by app code. */
export const jobEnvSchema = serverEnvSchema.extend({
  SUPABASE_SECRET_KEY: z.string().min(20),
});

/** The daily pipeline (GitHub Actions or local): Jev and Gmail credentials on top of jobEnv. */
export const pipelineEnvSchema = jobEnvSchema.extend({
  TYPESAFE_API_KEY: z.string().min(20),
  GMAIL_CLIENT_ID: z.string().optional(),
  GMAIL_CLIENT_SECRET: z.string().optional(),
  GMAIL_REFRESH_TOKEN_PERSONAL: z.string().optional(),
  GMAIL_REFRESH_TOKEN_SCHOOL: z.string().optional(),
  GMAIL_ADDRESS_PERSONAL: z.string().optional(),
  GMAIL_ADDRESS_SCHOOL: z.string().optional(),
  /** Digest stage (write, spot check) and email send; required only by those stages. */
  ANTHROPIC_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
});
export type PipelineEnv = z.infer<typeof pipelineEnvSchema>;

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type JobEnv = z.infer<typeof jobEnvSchema>;

/** Parse with a readable error that names missing keys but never prints values. */
export function parseEnv<T extends z.ZodType>(schema: T, source: Record<string, unknown>): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const keys = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${keys}`);
  }
  return result.data;
}
