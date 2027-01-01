// Package account serves a person's own registration. The address cannot be
// changed here: it is how the account is known.
package account

import (
	"errors"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/accounts"
	"app/audit"
	"app/handlers/forms"
	"app/maestros"
	"app/models"
	"app/photos"
	"app/workspaces"
)

type form struct {
	Name        string  `json:"name"`
	AvatarColor *string `json:"avatar_color" transform:"lowercase"`
	// Photo is left out to keep it, and null to remove it.
	Photo validation.Sometimes[*string] `json:"photo"`
}

// Rules implements the validation of the profile. The photo is checked by its
// content, once the rest has passed.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		forms.NameField(&f.Name),
		rule.Field(&f.AvatarColor, forms.Color),
	)
}

// Edit shows the account.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})
	user := models.CurrentUser(r)
	membership := workspaces.Current(r.Context())
	maestro, err := maestros.Find(r, membership.WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Account", inertia.Props{
		"account": map[string]any{
			"name": user.Name, "email": user.Email,
			"avatarColor": user.AvatarColor, "avatarUrl": user.AvatarURL(),
		},
		// What they do in this workspace, which settings/operation saves.
		"operation": map[string]any{
			"position": membership.Position, "responsibilities": membership.Responsibilities,
			"participates": membership.ParticipatesInOperation,
		},
		// Who reads it.
		"maestroName": maestro.Name,
	})
}

// Update saves the name, the avatar's color, and the photo.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	profile := accounts.Profile{Name: input.Name, Color: input.AvatarColor}
	if photo, sent := input.Photo.Get(); sent {
		if photo == nil {
			profile.Photo.Remove = true
		} else if profile.Photo.New, err = photos.Decode(*photo); errors.Is(err, photos.ErrPhoto) {
			return web.Invalid("photo", lang.Get(r, "account.photo"))
		} else if err != nil {
			return web.Fail(err)
		}
	}
	if err := accounts.UpdateProfile(r, models.CurrentUser(r).ID, profile, audit.OriginOf(r)); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
