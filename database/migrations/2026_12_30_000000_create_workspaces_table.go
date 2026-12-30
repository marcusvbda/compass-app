package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createWorkspacesTable(ctx context.Context) error {
	return schema.Create(ctx, "workspaces", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Length(120)
		table.TimestampsTZ()

		table.Check("workspaces_name_check", "btrim(name) <> ''")
	})
}
