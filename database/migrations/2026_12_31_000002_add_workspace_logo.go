package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
)

// A workspace's logo: a picture, or its initials over a color of their own.
func addWorkspaceLogo(ctx context.Context) error {
	statements := []string{
		"alter table workspaces add column logo_color varchar(7)",
		"alter table workspaces add column logo_path varchar(255)",
		"alter table workspaces add constraint workspaces_logo_color_check check (logo_color ~ '^#[0-9a-f]{6}$')",
	}
	for _, statement := range statements {
		if _, err := db.Exec(ctx, statement); err != nil {
			return fmt.Errorf("add the logo columns: %w", err)
		}
	}

	return nil
}
