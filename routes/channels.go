package routes

import (
	"strconv"

	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/models"
	"app/workspaces"
)

// Channels authorizes private and presence channel subscriptions.
func Channels(channel *routing.Channels) {
	// The pattern of workspaces.SetupChannel.
	channel.Private("workspaces.{workspace}.setup", setup)
	// The pattern of workspaces.MemberChannel.
	channel.Private("workspaces.{workspace}.members.{user}", membership)
}

// setup lets in only the owner of the workspace the channel names.
func setup(r *web.Request, _ *models.User) (bool, error) {
	current := workspaces.Current(r.Context())

	return current != nil && current.Role == models.RoleOwner && names(r, current), nil
}

// membership lets in only the person the channel names, while they are in the
// workspace it names.
func membership(r *web.Request, user *models.User) (bool, error) {
	current := workspaces.Current(r.Context())

	return current != nil && names(r, current) && strconv.FormatInt(user.ID, 10) == r.PathValue("user"), nil
}

// names reports whether the channel is of the current workspace.
func names(r *web.Request, current *workspaces.Membership) bool {
	return strconv.FormatInt(current.WorkspaceID, 10) == r.PathValue("workspace")
}
