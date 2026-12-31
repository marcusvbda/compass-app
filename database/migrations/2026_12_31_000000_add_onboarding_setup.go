package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

// What the onboarding saves: how a workspace looks and works, its maestro, the
// people invited, and what each member does in the team.
func addOnboardingSetup(ctx context.Context) error {
	// The schema builder only creates tables, and has no partial indexes.
	statements := []string{
		"alter table workspaces add column accent_color varchar(7) not null default '#ff7a1a'",
		"alter table workspaces add column about text",
		"alter table workspaces add column task_visibility varchar(8) not null default 'own'",
		"alter table workspaces add constraint workspaces_accent_color_check check (accent_color ~ '^#[0-9a-f]{6}$')",
		"alter table workspaces add constraint workspaces_about_check check (char_length(about) <= 2000)",
		"alter table workspaces add constraint workspaces_task_visibility_check check (task_visibility in ('own', 'all'))",
		"alter table workspace_members add column position varchar(80)",
		"alter table workspace_members add column responsibilities text",
		"alter table workspace_members add constraint workspace_members_responsibilities_check check (char_length(responsibilities) <= 2000)",
		// One workspace per person, for now. Lifting it is dropping this index.
		"create unique index workspace_members_user_unique on workspace_members (user_id)",
	}
	for _, statement := range statements {
		if _, err := db.Exec(ctx, statement); err != nil {
			return fmt.Errorf("add onboarding columns: %w", err)
		}
	}

	err := schema.Create(ctx, "maestros", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.String("name").Length(40)
		table.String("shape").Length(8)
		table.String("eye_color").Length(7)
		table.String("tone").Length(8)
		table.String("autonomy").Length(8)
		table.Double("eye_x").Nullable()
		table.Double("eye_y").Nullable()
		table.Double("eye_scale").Nullable()
		table.Double("eye_spread").Nullable()
		table.String("skin_color").Length(7).Nullable()
		table.String("drawing_path").Nullable()
		table.String("staged_drawing_path").Nullable()
		table.TimestampTZ("drawing_failed_at").Nullable()
		table.TimestampsTZ()

		table.Unique("workspace_id")
		table.Check("maestros_shape_check", "shape in ('ball', 'blue', 'pink', 'own')")
		table.Check("maestros_tone_check", "tone in ('serious', 'light', 'playful')")
		table.Check("maestros_autonomy_check", "autonomy in ('lowest', 'low', 'medium', 'high', 'highest')")
		table.Check("maestros_eye_color_check", "eye_color ~ '^#[0-9a-f]{6}$'")
		table.Check("maestros_skin_color_check", "skin_color ~ '^#[0-9a-f]{6}$'")
	})
	if err != nil {
		return err
	}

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
		table.Check("workspace_invitations_role_check", "role = 'operator'")
		table.Check("workspace_invitations_responsibilities_check", "char_length(responsibilities) <= 2000")
	})
}
