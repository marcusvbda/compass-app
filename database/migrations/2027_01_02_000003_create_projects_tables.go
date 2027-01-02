package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func createProjectsTables(ctx context.Context) error {
	err := schema.Create(ctx, "projects", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.ForeignID("meeting_id")
		table.String("name").Length(80)
		table.Text("goal")
		table.Date("starts_on")
		table.Date("ends_on")
		table.String("end_label").Length(40).Default("")
		table.TimestampsTZ()

		// The way back to where it was agreed. A meeting that became a project stays.
		table.Foreign("workspace_id", "meeting_id").References("meetings", "workspace_id", "id").NoActionOnDelete()
		table.Check("projects_name_check", "char_length(name) > 0")
		table.Check("projects_dates_check", "ends_on >= starts_on")
		// Approving twice makes one project.
		table.Unique("workspace_id", "meeting_id")
		table.Unique("workspace_id", "id")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "project_milestones", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("project_id")
		table.String("name").Length(60)
		table.Date("reached_on")

		table.Foreign("workspace_id", "project_id").References("projects", "workspace_id", "id").CascadeOnDelete()
		table.Check("project_milestones_name_check", "char_length(name) > 0")
		table.Index("workspace_id", "project_id", "reached_on")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "project_columns", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("project_id")
		table.String("place").Length(16)
		table.String("name").Length(24)
		table.String("color").Length(7).Nullable()
		table.String("description").Length(240).Nullable()
		table.TimestampsTZ()

		table.Foreign("workspace_id", "project_id").References("projects", "workspace_id", "id").CascadeOnDelete()
		table.Check("project_columns_place_check", "place in ('todo', 'ready', 'doing', 'review', 'done')")
		table.Unique("project_id", "place")
		table.Unique("workspace_id", "project_id", "id")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "tasks", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("project_id")
		table.ForeignID("column_id")
		table.ForeignID("member_id").Nullable()
		table.String("title").Length(40)
		table.String("details").Length(200).Default("")
		table.Date("starts_on")
		table.Date("ends_on")
		table.Integer("position")
		table.Boolean("critical").Default(false)
		table.TimestampsTZ()

		table.Foreign("workspace_id", "project_id").References("projects", "workspace_id", "id").CascadeOnDelete()
		// A column goes only without tasks, or together with its project.
		table.Foreign("workspace_id", "project_id", "column_id").
			References("project_columns", "workspace_id", "project_id", "id").NoActionOnDelete()
		table.Check("tasks_title_check", "char_length(title) > 0")
		table.Check("tasks_dates_check", "ends_on >= starts_on")
		table.Unique("workspace_id", "project_id", "id")
		table.Index("workspace_id", "project_id", "position")
		// What each person has to do, and what loses its person when they leave.
		table.Index("workspace_id", "member_id", "ends_on")
	})
	if err != nil {
		return err
	}

	// Leaving the workspace leaves the tasks without a person. Only that column is
	// cleared, which the schema builder cannot say: it would clear the tenant too.
	const member = "alter table tasks add constraint tasks_member_foreign foreign key (workspace_id, member_id) " +
		"references workspace_members (workspace_id, id) on delete set null (member_id)"
	if _, err := db.Exec(ctx, member); err != nil {
		return fmt.Errorf("reference the task's member: %w", err)
	}

	return schema.Create(ctx, "task_dependencies", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id")
		table.ForeignID("project_id")
		table.ForeignID("task_id")
		table.ForeignID("depends_on_id")

		table.Foreign("workspace_id", "project_id", "task_id").
			References("tasks", "workspace_id", "project_id", "id").CascadeOnDelete()
		table.Foreign("workspace_id", "project_id", "depends_on_id").
			References("tasks", "workspace_id", "project_id", "id").CascadeOnDelete()
		table.Check("task_dependencies_self_check", "task_id <> depends_on_id")
		table.Unique("task_id", "depends_on_id")
	})
}
