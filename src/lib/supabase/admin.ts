import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfigStatus } from "@/lib/env";

/**
 * Resolves the privileged Supabase backend key strictly from server-only
 * environment variables (supports both legacy `service_role` JWTs and newer
 * `sb_secret_...` secret keys; never exposed to browser bundles).
 */
export function getSupabaseAdminKeyStatus(): {
  isConfigured: boolean;
  keyFormat: "service_role_jwt" | "sb_secret" | "custom" | "missing";
} {
  const key = (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();

  if (!key || !supabaseConfigStatus.url) {
    return { isConfigured: false, keyFormat: "missing" };
  }
  if (key.startsWith("sb_secret_")) {
    return { isConfigured: true, keyFormat: "sb_secret" };
  }
  if (key.startsWith("eyJ")) {
    return { isConfigured: true, keyFormat: "service_role_jwt" };
  }
  return { isConfigured: true, keyFormat: "custom" };
}

/**
 * Creates a strictly server-side privileged Supabase client for autonomous
 * background workers and admin maintenance tasks. NEVER use for ordinary
 * user-initiated CRUD operations where RLS (`createServerSupabaseClient`) applies.
 */
export function createAdminSupabaseClient(): SupabaseClient | null {
  const key = (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();

  if (!supabaseConfigStatus.url || !key) {
    return null;
  }

  return createClient(supabaseConfigStatus.url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
