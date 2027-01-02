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

// month has no amount of money: what the AI costs is ours, and whatever is here
// can be read in the browser. Its days are in UTC, as the cap's.
type month struct {
	State   aiusage.State `json:"state"`
	Start   string        `json:"start"`
	Renews  string        `json:"renews"`
	Percent int64         `json:"percent"`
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
			Percent: used.Percent(),
		},
	})
}
