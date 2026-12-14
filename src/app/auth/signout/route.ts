import { NextResponse } from "next/server";
import { serverEnv } from "@/config/env.server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(`${serverEnv.NEXT_PUBLIC_SITE_URL}/login`, { status: 303 });
}
