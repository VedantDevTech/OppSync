import { createBrowserClient } from "@supabase/ssr";
import { supabaseConfigStatus } from "@/lib/env";

export function createClient() {
  if (!supabaseConfigStatus.isConfigured) {
    return null;
  }

  return createBrowserClient(
    supabaseConfigStatus.url,
    supabaseConfigStatus.publishableKey
  );
}
