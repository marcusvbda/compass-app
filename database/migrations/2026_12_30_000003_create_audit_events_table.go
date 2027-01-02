package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func createAuditEventsTable(ctx context.Context) error {
	err := schema.Create(ctx, "audit_events", func(table *schema.Blueprint) {
		table.ID()
		// No foreign keys: a record must outlive what it describes. The first two
		// are null for events about an identity that has no session or workspace.
		table.BigInteger("workspace_id").Nullable()
		table.BigInteger("actor_user_id").Nullable()
		// Whom the action was done to, when it is someone other than the actor.
		table.BigInteger("subject_user_id").Nullable()
		// What it was done to, when that is not a person. The action says which table.
		table.BigInteger("record_id").Nullable()
		table.String("action").Length(64)
		table.String("result").Length(16)
		table.String("ip").Length(45).Nullable()
		table.String("request_id").Length(64).Nullable()
		table.TimestampTZ("created_at")

		table.Check("audit_events_result_check", "result in ('success', 'denied', 'failure')")
		table.Index("workspace_id", "created_at", "id")
		table.Index("actor_user_id", "created_at", "id")
	})
	if err != nil {
		return err
	}

	// The trail is append-only, whichever code or console writes to it.
	for _, statement := range []string{
		`create function reject_audit_events_change() returns trigger language plpgsql as $$
		begin
			raise exception 'audit_events is append-only' using errcode = 'restrict_violation';
		end
		$$`,
		`create trigger audit_events_append_only before update or delete or truncate on audit_events
		for each statement execute function reject_audit_events_change()`,
	} {
		if _, err := db.Unprepared(ctx, statement); err != nil {
			return fmt.Errorf("protect audit events: %w", err)
		}
	}

	return nil
}
