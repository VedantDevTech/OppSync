-- ==============================================================================
-- OppSync — Supabase Live Integration Hardening & Least-Privilege Grants
-- Non-destructive additive migration:
--   1. Explicit schema, table, and sequence grants for authenticated/service_role
--   2. Zero anonymous (anon) table/sequence access across private user tables
--   3. Restrict SECURITY DEFINER background-worker & bootstrap RPCs to service_role
--   4. Ensure handle_new_user() trigger stays attached to auth.users
-- ==============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- All 85 application tables enforce strict per-user RLS (auth.uid() = user_id / id).
-- Ensure anon has no table or sequence privileges on private user data.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

alter default privileges in schema public
  revoke all on tables from anon;
alter default privileges in schema public
  revoke all on sequences from anon;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant all on sequences to service_role;

-- Lock down SECURITY DEFINER queue-claim and bootstrap helpers so they cannot
-- be invoked across tenants via PostgREST RPC by anon or authenticated clients.
revoke all on function public.claim_due_notification_jobs(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_due_notification_jobs(integer, integer) to service_role;

revoke all on function public.claim_due_ai_import_jobs(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_due_ai_import_jobs(integer, integer) to service_role;

revoke all on function public.claim_due_discovery_jobs(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_due_discovery_jobs(integer, integer) to service_role;

revoke all on function public.ensure_default_opportunity_categories(uuid) from public, anon, authenticated;
grant execute on function public.ensure_default_opportunity_categories(uuid) to service_role;

-- Re-verify auth.users trigger attachment idempotently
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
