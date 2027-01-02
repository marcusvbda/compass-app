package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func createMeetingPlansTable(ctx context.Context) error {
	err := schema.Create(ctx, "meeting_plans", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("meeting_id")
		table.Integer("version")
		table.ForeignID("based_on").Nullable()
		table.Text("request").Default("")
		table.Boolean("spoken").Default(false)
		table.String("status").Length(16)
		table.String("failure").Length(24).Nullable()
		table.JSONB("content")
		table.TimestampsTZ()

		table.Foreign("workspace_id", "meeting_id").References("meetings", "workspace_id", "id").CascadeOnDelete()
		table.Unique("workspace_id", "meeting_id", "id")
		table.Foreign("workspace_id", "meeting_id", "based_on").
			References("meeting_plans", "workspace_id", "meeting_id", "id").CascadeOnDelete()
		table.Check("meeting_plans_status_check", "status in ('thinking', 'ready', 'failed', 'accepted', 'discarded')")
		table.Check("meeting_plans_failure_check", "(status = 'failed') = (failure is not null) or status = 'discarded'")
		table.Check("meeting_plans_request_check", "char_length(request) <= 2000")
		table.Unique("meeting_id", "version")
	})
	if err != nil {
		return err
	}

	// One version is looked at a time, whatever the number of clicks and tabs. The
	// schema builder has no partial indexes.
	const open = "create unique index meeting_plans_open_unique on meeting_plans (meeting_id) " +
		"where status in ('thinking', 'ready', 'failed')"
	if _, err := db.Exec(ctx, open); err != nil {
		return fmt.Errorf("create the open plan index: %w", err)
	}

	return nil
}
