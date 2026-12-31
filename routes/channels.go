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
}

// setup lets in only the owner of the workspace the channel names.
func setup(r *web.Request, _ *models.User) (bool, error) {
	current := workspaces.Current(r.Context())

	return current != nil && current.Role == models.RoleOwner &&
		strconv.FormatInt(current.WorkspaceID, 10) == r.PathValue("workspace"), nil
}
