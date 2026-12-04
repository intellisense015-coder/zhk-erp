import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

const PASSWORD_RECOVERY_COOKIE = "solexa-password-recovery-user";

function redirect(request: NextRequest, path: string, recoveryUserId?: string) {
  const response = NextResponse.redirect(new URL(path, request.nextUrl.origin));
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (recoveryUserId) {
    response.cookies.set(PASSWORD_RECOVERY_COOKIE, recoveryUserId, {
      httpOnly: true,
      maxAge: 15 * 60,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const type = request.nextUrl.searchParams.get("type");

  if (!code) return redirect(request, "/login?error=recovery_expired");

  const supabase = await createSupabaseServerClient();
  if (!supabase) return redirect(request, "/login?error=auth_unavailable");

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return redirect(request, "/login?error=recovery_expired");

  if (type === "recovery") {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return redirect(request, "/login?error=recovery_expired");
    return redirect(request, "/reset-password", userData.user.id);
  }

  return redirect(request, "/dashboard");
}
