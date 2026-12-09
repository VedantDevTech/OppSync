import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfigStatus } from "@/lib/env";

export async function createServerSupabaseClient() {
  if (!supabaseConfigStatus.isConfigured) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(
    supabaseConfigStatus.url,
    supabaseConfigStatus.publishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Called from a Server Component where setting cookies is a no-op;
            // middleware handles session refresh.
          }
        },
      },
    }
  );
}
