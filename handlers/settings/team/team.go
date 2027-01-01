// Package team serves the settings of the team: who joined, and who is invited.
package team

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"

	"app/invitations"
	"app/maestros"
	"app/models"
	"app/workspaces"
)

// Where an invitation's email, or its link, stands.
const (
	statusSending = "sending"
	statusSent    = "sent"
	statusFailed  = "failed"
	statusExpired = "expired"
)

type invited struct {
	ID               int64       `json:"id"`
	Email            string      `json:"email"`
	Name             string      `json:"name"`
	Role             models.Role `json:"role"`
	Position         string      `json:"position"`
	Responsibilities string      `json:"responsibilities"`
	Status           string      `json:"status"`
}

type team struct {
	Visibility  models.TaskVisibility `json:"visibility"`
	Members     []workspaces.Person   `json:"members"`
	Invitations []invited             `json:"invitations"`
}

// Show lists the team.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})
	workspaceID := workspaces.Current(r.Context()).WorkspaceID

	maestro, err := maestros.Find(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Team", inertia.Props{
		"ownEmail": models.CurrentUser(r).Email,
		"maestro":  maestros.ProfileOf(maestro),
		// Reloaded on its own as emails leave and people join.
		"team": inertia.Lazy(func(ctx context.Context) (team, error) {
			return current(ctx, workspaceID)
		}).Live(workspaces.SetupChanged{WorkspaceID: workspaceID}),
	})
}

func current(ctx context.Context, workspaceID int64) (team, error) {
	workspace, err := workspaces.Get(ctx, workspaceID)
	if err != nil {
		return team{}, err
	}
	members, err := workspaces.Members(ctx, workspaceID)
	if err != nil {
		return team{}, err
	}
	pending, err := invitations.Pending(ctx, workspaceID)
	if err != nil {
		return team{}, err
	}

	now := date.Now(ctx)
	list := make([]invited, len(pending))
	for i, invitation := range pending {
		status := statusSending
		switch {
		case !now.Before(invitation.ExpiresAt):
			status = statusExpired
		case invitation.SentAt != nil:
			status = statusSent
		case invitation.FailedAt != nil:
			status = statusFailed
		}
		responsibilities := ""
		if invitation.Responsibilities != nil {
			responsibilities = *invitation.Responsibilities
		}
		list[i] = invited{
			ID: invitation.ID, Email: invitation.Email, Name: invitation.Name,
			Role:             invitation.Role,
			Position:         workspaces.PositionOf(ctx, invitation.Role, invitation.Position),
			Responsibilities: responsibilities, Status: status,
		}
	}

	return team{Visibility: workspace.TaskVisibility, Members: members, Invitations: list}, nil
}
