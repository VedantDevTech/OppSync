import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfigStatus } from "@/lib/env";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/important-opportunities",
  "/calendar",
  "/priority-reminders",
  "/daily-tasks",
  "/opportunities",
  "/internships",
  "/hackathons",
  "/events",
  "/skills",
  "/career-assets",
  "/ai-intelligence",
  "/settings",
  "/profile",
  "/help",
  "/onboarding",
];

const AUTH_ROUTES = ["/sign-in", "/sign-up", "/forgot-password"];

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (!supabaseConfigStatus.isConfigured) {
    if (isProtected) {
      const signInUrl = request.nextUrl.clone();
      signInUrl.pathname = "/sign-in";
      signInUrl.searchParams.set("next", pathname);
      signInUrl.searchParams.set("setup", "required");
      return NextResponse.redirect(signInUrl);
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseConfigStatus.url,
    supabaseConfigStatus.publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtected) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = "/sign-in";
    const intended = `${pathname}${request.nextUrl.search}`;
    signInUrl.searchParams.set("next", intended);
    return NextResponse.redirect(signInUrl);
  }

  if (user && isAuthRoute) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  return supabaseResponse;
}
