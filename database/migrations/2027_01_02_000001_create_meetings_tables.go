package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func createMeetingsTables(ctx context.Context) error {
	err := schema.Create(ctx, "meetings", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		// Who started it, and the only one who sees it.
		table.ForeignID("user_id").Constrained().RestrictOnDelete()
		table.String("creation_key").Length(36)
		table.Text("goal")
		table.String("title").Length(80).Default("")
		table.String("status").Length(16)
		table.Integer("round").Default(1)
		table.Integer("question_limit")
		table.String("failure").Length(24).Nullable()
		table.JSONB("state")
		table.TimestampsTZ()

		table.Check("meetings_status_check", "status in ('thinking', 'asking', 'failed', 'planned', 'approved', 'rejected')")
		table.Check("meetings_failure_check", "(status = 'failed') = (failure is not null)")
		table.Check("meetings_goal_check", "char_length(goal) between 1 and 2000")
		table.Check("meetings_question_limit_check", "question_limit > 0")
		table.Unique("workspace_id", "user_id", "creation_key")
		table.Unique("workspace_id", "id")
		// The open meetings of a person, the last one first.
		table.Index("workspace_id", "user_id", "updated_at")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "meeting_turns", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("meeting_id")
		table.Integer("position")
		table.Integer("round")
		table.String("kind").Length(16)
		table.Boolean("counted")
		table.String("topic").Length(40)
		table.JSONB("content")
		table.TimestampTZ("superseded_at").Nullable()
		table.TimestampTZ("created_at")

		table.Foreign("workspace_id", "meeting_id").References("meetings", "workspace_id", "id").CascadeOnDelete()
		table.Check("meeting_turns_kind_check",
			"kind in ('number', 'options', 'date', 'person', 'split', 'yes_no', 'text', 'deadline', 'close')")
		table.Check("meeting_turns_counted_check", "not counted or kind not in ('deadline', 'close')")
		table.Unique("meeting_id", "position")
		// A job that runs twice makes one turn.
		table.Unique("meeting_id", "round")
		table.Unique("workspace_id", "meeting_id", "id")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "meeting_answers", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("meeting_id")
		table.ForeignID("turn_id").Nullable()
		table.JSONB("value")
		table.Text("text")
		table.Boolean("spoken").Default(false)
		table.TimestampTZ("superseded_at").Nullable()
		table.TimestampTZ("created_at")

		table.Foreign("workspace_id", "meeting_id").References("meetings", "workspace_id", "id").CascadeOnDelete()
		table.Foreign("workspace_id", "meeting_id", "turn_id").
			References("meeting_turns", "workspace_id", "meeting_id", "id").CascadeOnDelete()
		table.Check("meeting_answers_text_check", "char_length(text) between 1 and 2000")
		table.Index("meeting_id")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "meeting_revisions", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("meeting_id")
		table.ForeignID("turn_id").Nullable()
		table.JSONB("value")
		table.Text("text")
		table.Boolean("spoken").Default(false)
		table.Integer("round")
		table.String("status").Length(16)
		table.String("failure").Length(24).Nullable()
		table.JSONB("result")
		table.TimestampsTZ()

		table.Foreign("workspace_id", "meeting_id").References("meetings", "workspace_id", "id").CascadeOnDelete()
		table.Foreign("workspace_id", "meeting_id", "turn_id").
			References("meeting_turns", "workspace_id", "meeting_id", "id").CascadeOnDelete()
		table.Check("meeting_revisions_status_check",
			"status in ('thinking', 'ready', 'failed', 'applied', 'discarded')")
		table.Check("meeting_revisions_text_check", "char_length(text) between 1 and 2000")
	})
	if err != nil {
		return err
	}

	// The schema builder has no partial indexes.
	for _, statement := range []string{
		// A turn has one answer, whatever the number of clicks and tabs. The ones
		// replaced stay as history. What is added about the goal piles up.
		"create unique index meeting_answers_current_unique on meeting_answers (turn_id) where superseded_at is null",
		// One change is looked at a time.
		"create unique index meeting_revisions_open_unique on meeting_revisions (meeting_id) " +
			"where status in ('thinking', 'ready', 'failed')",
	} {
		if _, err := db.Exec(ctx, statement); err != nil {
			return fmt.Errorf("create a meeting index: %w", err)
		}
	}

	return nil
}
