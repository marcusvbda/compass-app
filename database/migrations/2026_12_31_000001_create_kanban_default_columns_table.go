package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func createKanbanDefaultColumnsTable(ctx context.Context) error {
	err := schema.Create(ctx, "kanban_default_columns", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.String("place").Length(8)
		table.String("name").Length(24)
		table.String("color").Length(7).Nullable()
		table.String("description").Length(240).Nullable()
		table.TimestampsTZ()

		table.Unique("workspace_id", "place")
		table.Check("kanban_default_columns_place_check", "place in ('todo', 'ready', 'doing', 'review', 'done')")
		table.Check("kanban_default_columns_name_check", "btrim(name) <> ''")
		table.Check("kanban_default_columns_color_check", "color ~ '^#[0-9a-f]{6}$'")
		// The fixed places say what they are: only the optional stages explain themselves.
		table.Check("kanban_default_columns_description_check", "description is null or place in ('ready', 'review')")
	})
	if err != nil {
		return err
	}

	// The schema builder has no indexes over expressions.
	_, err = db.Exec(ctx,
		"create unique index kanban_default_columns_workspace_id_name_unique on kanban_default_columns (workspace_id, lower(name))")
	if err != nil {
		return fmt.Errorf("index kanban column names: %w", err)
	}

	return nil
}
