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
		table.String("position").Length(80).Nullable()
		table.Text("responsibilities").Nullable()
		table.Boolean("participates_in_operation").Default(true)
		table.TimestampsTZ()

		table.Check("workspace_members_role_check", "role in ('owner', 'admin', 'operator')")
		table.Check("workspace_members_responsibilities_check", "char_length(responsibilities) <= 2000")
		// Whoever does not run the workspace is in the team to work in it.
		table.Check("workspace_members_participation_check", "participates_in_operation or role in ('owner', 'admin')")
		table.Unique("workspace_id", "user_id")
		// Lets later tables reference a member together with its workspace.
		table.Unique("workspace_id", "id")
		table.Index("user_id", "workspace_id")
	})
	if err != nil {
		return err
	}

	// A workspace has one owner. How many a person owns depends on their plan, so
	// that limit lives in the domain (workspaces.MaxOwned), not here.
	//
	// The schema builder has no partial indexes.
	const owner = "create unique index workspace_members_owner_workspace_unique " +
		"on workspace_members (workspace_id) where role = 'owner'"
	if _, err := db.Exec(ctx, owner); err != nil {
		return fmt.Errorf("create owner index: %w", err)
	}

	return nil
}
