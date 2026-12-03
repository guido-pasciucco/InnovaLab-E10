-- RLS is intentionally not enabled here. The server role has BYPASSRLS and
-- the public Data API is revoked, so row isolation is enforced by services
-- filtering on VerifiedUserId. See issue #353.
CREATE OR REPLACE FUNCTION reject_changes_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'changes is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER changes_reject_update
  BEFORE UPDATE ON "changes"
  FOR EACH ROW EXECUTE FUNCTION reject_changes_mutation();
--> statement-breakpoint
CREATE TRIGGER changes_reject_delete
  BEFORE DELETE ON "changes"
  FOR EACH ROW EXECUTE FUNCTION reject_changes_mutation();
