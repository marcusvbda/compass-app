package workspaces

import (
	"context"
	"fmt"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

// Today returns the day it is where the workspace is. Deadlines count from it,
// and never from the server's day.
func Today(ctx context.Context, workspaceID int64) (date.Date, error) {
	workspace, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).First(ctx)
	if db.IsNotFound(err) {
		return date.Date{}, ErrNotFound
	}
	if err != nil {
		return date.Date{}, fmt.Errorf("find the workspace's timezone: %w", err)
	}
	location, err := time.LoadLocation(workspace.Timezone)
	if err != nil {
		return date.Date{}, fmt.Errorf("load the workspace's timezone: %w", err)
	}

	return date.TodayIn(ctx, location), nil
}
