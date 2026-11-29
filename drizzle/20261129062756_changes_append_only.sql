ALTER TABLE "changes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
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
