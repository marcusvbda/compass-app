package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createWorkspacesTable(ctx context.Context) error {
	return schema.Create(ctx, "workspaces", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Length(120)
		// Tells a repeated request of one onboarding from another workspace.
		table.ForeignID("created_by_user_id").Nullable().References("users").RestrictOnDelete()
		table.UUID("creation_key").Nullable()
		table.TimestampsTZ()

		table.Unique("created_by_user_id", "creation_key")
		table.Check("workspaces_name_check", "btrim(name) <> ''")
	})
}
