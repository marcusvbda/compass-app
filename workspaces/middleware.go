package workspaces

import (
	"context"
	"net/http"
	"slices"

	"go.laravel.com/web"

	"app/models"
	"app/observability"
)

// SessionKey holds the workspace a user last worked in.
const SessionKey = "current_workspace_id"

// The names of the routes the gate sends people between.
const (
	OnboardingRoute = "onboarding"
	HomeRoute       = "home"
)

type currentKey struct{}

// Current returns the signed-in user's workspace for this request, or nil.
func Current(ctx context.Context) *Membership {
	membership, _ := ctx.Value(currentKey{}).(*Membership)

	return membership
}

// Resolve loads the signed-in user's membership on every request, so a removed
// member loses access at once. It runs after auth.Session.
type Resolve struct{}

// Handle implements [web.Middleware].
func (Resolve) Handle(r *web.Request, next web.Next) *web.Response {
	user := models.CurrentUser(r)
	if user == nil {
		return next(r)
	}

	preferred, _ := r.Session().Value[int64](SessionKey)
	membership, err := Find(r, user.ID, preferred)
	if err != nil {
		return web.Fail(err)
	}

	workspaceID := int64(0)
	if membership != nil {
		workspaceID = membership.WorkspaceID
		if workspaceID != preferred {
			r.Session().Put(SessionKey, workspaceID)
		}
		r = r.WithContext(context.WithValue(r.Context(), currentKey{}, membership))
	}
	observability.Identify(r.Context(), user.ID, workspaceID)

	return next(r)
}

// Require keeps out a user who belongs to no workspace: a page sends them to
// create their first one, and a JSON request is refused.
type Require struct{}

// Handle implements [web.Middleware].
func (Require) Handle(r *web.Request, next web.Next) *web.Response {
	if Current(r.Context()) != nil {
		return next(r)
	}
	if r.ExpectsJSON() {
		return web.Abort(http.StatusForbidden)
	}

	return web.RedirectRoute(OnboardingRoute)
}

// WithoutWorkspace keeps the onboarding for people who belong to no workspace,
// as an owner or otherwise.
type WithoutWorkspace struct{}

// Handle implements [web.Middleware].
func (WithoutWorkspace) Handle(r *web.Request, next web.Next) *web.Response {
	if Current(r.Context()) != nil {
		return web.RedirectRoute(HomeRoute)
	}

	return next(r)
}

// RequireRole refuses a member whose role is not listed. A record of another
// workspace is a different matter: queries scope it out and answer 404.
type RequireRole struct {
	Roles []models.Role
}

// Handle implements [web.Middleware].
func (m RequireRole) Handle(r *web.Request, next web.Next) *web.Response {
	membership := Current(r.Context())
	if membership == nil || !slices.Contains(m.Roles, membership.Role) {
		return web.Abort(http.StatusForbidden)
	}

	return next(r)
}
