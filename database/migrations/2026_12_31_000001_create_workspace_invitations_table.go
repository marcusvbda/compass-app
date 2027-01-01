package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createWorkspaceInvitationsTable(ctx context.Context) error {
	return schema.Create(ctx, "workspace_invitations", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.String("email").Length(254)
		table.String("name").Length(120)
		table.String("position").Length(80)
		table.Text("responsibilities").Nullable()
		table.String("role").Length(16)
		table.ForeignID("invited_by_user_id").References("users").RestrictOnDelete()
		table.Char("token_hash").Length(64).Unique()
		table.String("delivery_id").Length(64)
		table.TimestampTZ("expires_at")
		table.TimestampTZ("sent_at").Nullable()
		table.TimestampTZ("failed_at").Nullable()
		table.TimestampTZ("accepted_at").Nullable()
		table.TimestampsTZ()

		table.Unique("workspace_id", "email")
		table.Unique("workspace_id", "id")
		// An invitation never makes a second owner.
		table.Check("workspace_invitations_role_check", "role in ('admin', 'operator')")
		table.Check("workspace_invitations_responsibilities_check", "char_length(responsibilities) <= 2000")
	})
}
