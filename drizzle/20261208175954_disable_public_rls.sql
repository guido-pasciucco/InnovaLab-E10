-- public has no row level security. Drizzle connects as postgres (BYPASSRLS)
-- and anon/authenticated have no grants, so policies never filtered the app.
-- Analyst views do not depend on them. Auth (schema auth) is not touched,
-- and service_role grants stay as they are.
--
-- The statement below is what drizzle-kit emitted for knowledge_chunks.
-- The block covers every ordinary table in public, including that one.
ALTER TABLE "knowledge_chunks" DISABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
DECLARE
  target record;
  policy_name text;
BEGIN
  FOR target IN
    SELECT c.oid, c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
  LOOP
    FOR policy_name IN
      SELECT p.polname
      FROM pg_policy p
      WHERE p.polrelid = target.oid
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', policy_name, target.relname);
    END LOOP;

    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', target.relname);
    EXECUTE format('ALTER TABLE public.%I NO FORCE ROW LEVEL SECURITY', target.relname);
  END LOOP;
END
$$;
