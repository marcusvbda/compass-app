// Package onboardingready serves the screen after the wizard: the queued work
// as it happens, and then the success message.
package onboardingready

import (
	"context"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"

	"app/invitations"
	"app/maestros"
	"app/workspaces"
)

type setup struct {
	Drawing     maestros.DrawingState `json:"drawing"`
	Invitations invitations.Delivery  `json:"invitations"`
}

// Show renders the screen for the workspace's owner.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.onboarding_ready")})
	workspaceID := workspaces.Current(r.Context()).WorkspaceID

	maestro, err := maestros.Find(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("OnboardingReady", inertia.Props{
		"maestro": maestros.ProfileOf(maestro),
		// Reloaded on its own as the jobs report.
		"setup": inertia.Lazy(func(ctx context.Context) (setup, error) {
			return current(ctx, workspaceID)
		}).Live(workspaces.SetupChanged{WorkspaceID: workspaceID}),
	})
}

func current(ctx context.Context, workspaceID int64) (setup, error) {
	maestro, err := maestros.Find(ctx, workspaceID)
	if err != nil {
		return setup{}, err
	}
	delivery, err := invitations.DeliveryOf(ctx, workspaceID)
	if err != nil {
		return setup{}, err
	}

	return setup{Drawing: maestros.StateOfDrawing(maestro), Invitations: delivery}, nil
}
