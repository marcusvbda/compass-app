// Package summary shares what the settings' sidebar shows of each choice.
package summary

import (
	"context"

	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/aiusage"
	"app/kanban"
	"app/maestros"
	"app/services"
	"app/workspaces"
)

type values struct {
	MaestroName string `json:"maestroName"`
	Autonomy    string `json:"autonomy"`
	Columns     int    `json:"columns"`
	// People is everyone in the workspace.
	People int `json:"people"`
	// UsagePercent is the share of the month's cap that is used. Nil is no cap.
	UsagePercent *int64 `json:"usagePercent"`
}

// Share gives the settings pages of whoever runs the workspace the sidebar's
// values, read after the handler has saved what it saves. Nobody else gets them.
func Share(r *web.Request, next web.Next) *web.Response {
	current := workspaces.Current(r.Context())
	if current != nil && current.Role.Manages() {
		workspaceID := current.WorkspaceID
		// Live, as the team is: someone may join while the page is open.
		inertia.Share(r, "summary", inertia.Lazy(func(ctx context.Context) (values, error) {
			return of(ctx, workspaceID)
		}).Live(workspaces.SetupChanged{WorkspaceID: workspaceID}))
	}

	return next(r)
}

func of(ctx context.Context, workspaceID int64) (values, error) {
	maestro, err := maestros.Find(ctx, workspaceID)
	if err != nil {
		return values{}, err
	}
	columns, err := kanban.Columns(ctx, workspaceID)
	if err != nil {
		return values{}, err
	}
	people, err := workspaces.Members(ctx, workspaceID)
	if err != nil {
		return values{}, err
	}

	month, err := services.From(ctx).AIUsage.Month(ctx, workspaceID)
	if err != nil {
		return values{}, err
	}
	shown := values{MaestroName: maestro.Name, Autonomy: maestro.Autonomy, Columns: len(columns), People: len(people)}
	if month.State() != aiusage.Uncapped {
		shown.UsagePercent = new(month.Percent())
	}

	return shown, nil
}
