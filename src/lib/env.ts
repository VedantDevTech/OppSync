export const supabaseConfigStatus = {
  get url() {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  },
  get publishableKey() {
    return (
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      ""
    );
  },
  get isConfigured() {
    return Boolean(this.url && this.publishableKey);
  },
};

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}
