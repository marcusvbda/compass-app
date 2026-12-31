package workspaces

import (
	"context"
	"net/http"
	"slices"
	"strconv"

	"go.laravel.com/inertia"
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

// PageHeader names the workspace of the page a request was sent from. The
// session is shared by every tab, and another one may have changed workspace.
const PageHeader = "X-Workspace-ID"

type accessKey struct{}

// access is what the signed-in user can reach in this request.
type access struct {
	current     *Membership
	memberships []Membership
}

func accessOf(ctx context.Context) access {
	found, _ := ctx.Value(accessKey{}).(access)

	return found
}

// Current returns the signed-in user's workspace for this request, or nil.
func Current(ctx context.Context) *Membership {
	return accessOf(ctx).current
}

// All returns every workspace the signed-in user belongs to.
func All(ctx context.Context) []Membership {
	return accessOf(ctx).memberships
}

// Enter makes workspaceID the one the user works in from the next request on.
// Whoever calls it has checked the membership, and [Resolve] checks it again.
func Enter(r *web.Request, workspaceID int64) {
	if current := Current(r.Context()); current != nil && current.WorkspaceID != workspaceID {
		// The browser keeps the pages of the workspace left behind.
		inertia.ClearHistory(r)
	}
	r.Session().Put(SessionKey, workspaceID)
}

// Resolve loads the signed-in user's memberships on every request, so a removed
// member loses access at once. It runs after auth.Session.
type Resolve struct{}

// Handle implements [web.Middleware].
func (Resolve) Handle(r *web.Request, next web.Next) *web.Response {
	user := models.CurrentUser(r)
	if user == nil {
		return next(r)
	}

	preferred, _ := r.Session().Value[int64](SessionKey)
	memberships, err := List(r, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	workspaceID := int64(0)
	current := choose(memberships, preferred)
	if current != nil {
		workspaceID = current.WorkspaceID
		if workspaceID != preferred {
			r.Session().Put(SessionKey, workspaceID)
		}
	}
	r = r.WithContext(context.WithValue(r.Context(), accessKey{}, access{current: current, memberships: memberships}))
	observability.Identify(r.Context(), user.ID, workspaceID)

	return next(r)
}

// Require keeps out a user who belongs to no workspace: a page sends them to
// create their first one, and a JSON request is refused.
//
// It also refuses a request from a page of another workspace than the current
// one, which would otherwise be applied to the wrong one.
type Require struct{}

// Handle implements [web.Middleware].
func (Require) Handle(r *web.Request, next web.Next) *web.Response {
	if current := Current(r.Context()); current != nil {
		page := r.Header.Get(PageHeader)
		if page != "" && page != strconv.FormatInt(current.WorkspaceID, 10) {
			return web.JSON(map[string]string{"code": "workspace_changed"}).WithStatus(http.StatusConflict)
		}

		return next(r)
	}
	if r.ExpectsJSON() {
		return web.Abort(http.StatusForbidden)
	}

	return web.RedirectRoute(OnboardingRoute)
}

// BelowOwnedLimit keeps the onboarding for people who can own another
// workspace, whether or not they belong to someone else's.
type BelowOwnedLimit struct{}

// Handle implements [web.Middleware].
func (BelowOwnedLimit) Handle(r *web.Request, next web.Next) *web.Response {
	if !CanOwnAnother(All(r.Context())) {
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
