// Package usage serves the setting that shows what the workspace used of the AI
// this month.
package usage

import (
	"time"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"

	"app/aiusage"
	"app/maestros"
	"app/services"
	"app/workspaces"
)

// month is in millionths of a dollar, and its days are in UTC, as the cap's.
type month struct {
	State    aiusage.State `json:"state"`
	Start    string        `json:"start"`
	Renews   string        `json:"renews"`
	Spent    int64         `json:"spent"`
	Cap      int64         `json:"cap"`
	Left     int64         `json:"left"`
	Percent  int64         `json:"percent"`
	Unpriced int64         `json:"unpriced"`
}

// Show shows the month.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})
	workspaceID := workspaces.Current(r.Context()).WorkspaceID

	maestro, err := maestros.Find(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}
	used, err := services.From(r).AIUsage.Month(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Usage", inertia.Props{
		"maestro": maestros.ProfileOf(maestro),
		"usage": month{
			State: used.State(), Start: used.Start.Format(time.DateOnly), Renews: used.Renews().Format(time.DateOnly),
			Spent: used.Spent, Cap: used.Cap, Left: used.Left(), Percent: used.Percent(), Unpriced: used.Unpriced,
		},
	})
}
