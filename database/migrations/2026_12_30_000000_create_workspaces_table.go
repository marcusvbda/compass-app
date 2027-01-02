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
		table.String("accent_color").Length(7).Default("#ff7a1a")
		// A logo is a picture, or the initials over a color of their own.
		table.String("logo_color").Length(7).Nullable()
		table.String("logo_path").Nullable()
		table.Text("about").Nullable()
		table.String("task_visibility").Length(8).Default("own")
		// What "today" is for the workspace's deadlines. An IANA name.
		table.String("timezone").Length(64).Default("America/Sao_Paulo")
		table.TimestampsTZ()

		table.Unique("created_by_user_id", "creation_key")
		table.Check("workspaces_name_check", "btrim(name) <> ''")
		table.Check("workspaces_accent_color_check", "accent_color ~ '^#[0-9a-f]{6}$'")
		table.Check("workspaces_logo_color_check", "logo_color ~ '^#[0-9a-f]{6}$'")
		table.Check("workspaces_about_check", "char_length(about) <= 2000")
		table.Check("workspaces_task_visibility_check", "task_visibility in ('own', 'all')")
	})
}
