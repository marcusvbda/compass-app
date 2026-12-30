package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func createWorkspaceMembersTable(ctx context.Context) error {
	err := schema.Create(ctx, "workspace_members", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.ForeignID("user_id").Constrained().RestrictOnDelete()
		table.String("role").Length(16)
		table.TimestampsTZ()

		table.Check("workspace_members_role_check", "role in ('owner', 'operator')")
		table.Unique("workspace_id", "user_id")
		// Lets later tables reference a member together with its workspace.
		table.Unique("workspace_id", "id")
		table.Index("user_id", "workspace_id")
	})
	if err != nil {
		return err
	}

	// The schema builder has no partial indexes.
	for _, statement := range []string{
		"create unique index workspace_members_owner_user_unique on workspace_members (user_id) where role = 'owner'",
		"create unique index workspace_members_owner_workspace_unique on workspace_members (workspace_id) where role = 'owner'",
	} {
		if _, err := db.Exec(ctx, statement); err != nil {
			return fmt.Errorf("create owner index: %w", err)
		}
	}

	return nil
}
