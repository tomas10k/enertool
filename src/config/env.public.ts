import { parseEnv, publicEnvSchema } from "./env.schema";

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them.
export const publicEnv = parseEnv(publicEnvSchema, {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_BRANDFETCH_CLIENT_ID: process.env.NEXT_PUBLIC_BRANDFETCH_CLIENT_ID || undefined,
});
