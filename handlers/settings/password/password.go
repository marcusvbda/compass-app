// Package password changes the password of the signed-in person.
package password

import (
	"go.laravel.com/auth"
	"go.laravel.com/hash"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/models"
)

type form struct {
	CurrentPassword      string `json:"current_password"`
	Password             string `json:"password"`
	PasswordConfirmation string `json:"password_confirmation"`
}

// Rules asks for the current password, so that an open session is not enough.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.CurrentPassword, rule.Required, auth.CurrentPassword),
		rule.Field(&f.Password, rule.Required, rule.Password, hash.Password, rule.Confirmed),
	)
}

// Update saves the new password, which signs the person out everywhere else.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	if err := auth.UpdatePassword(r, input.Password); err != nil {
		return web.Fail(err)
	}
	err = audit.Record(r, audit.Event{
		Action: audit.AccountPasswordChanged, Result: models.AuditSuccess, ActorUserID: user.ID, Origin: audit.OriginOf(r),
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
