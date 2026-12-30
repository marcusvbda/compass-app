package migrations

import (
	"context"
	"fmt"

	"go.laravel.com/db"
)

// A person may own several workspaces. How many is a limit that will depend on
// their plan, so it lives in the domain (workspaces.MaxOwned), not here. A
// workspace still has a single owner.
func allowSeveralOwnedWorkspaces(ctx context.Context) error {
	if _, err := db.Exec(ctx, "drop index workspace_members_owner_user_unique"); err != nil {
		return fmt.Errorf("drop the single owned workspace index: %w", err)
	}

	return nil
}
