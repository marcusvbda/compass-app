// Package password serves the choice of a new password.
package password

import (
	"go.laravel.com/auth"
	"go.laravel.com/hash"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/models"
	"app/services"
)

type query struct {
	Email string `json:"email" transform:"lowercase"`
}

type form struct {
	Token                string `json:"token"`
	Email                string `json:"email" transform:"lowercase"`
	Password             string `json:"password"`
	PasswordConfirmation string `json:"password_confirmation"`
}

// Rules implements the validation of the new password.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Token, rule.Required, rule.Max(255)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(254)),
		rule.Field(&f.Password, rule.Required, rule.Password, hash.Password, rule.Confirmed),
	)
}

// Edit shows the form, or says the link no longer works.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.reset_password")})
	input, err := r.Query[query]()
	if err != nil {
		return web.Fail(err)
	}
	token := r.PathValue("token")
	user, err := auth.ValidateResetToken[models.User](r, input.Email, token)
	if err != nil {
		return web.Fail(err)
	}
	if user == nil {
		return inertia.Render("Auth/ResetPassword", inertia.Props{"valid": false})
	}

	return inertia.Render("Auth/ResetPassword", inertia.Props{"valid": true, "token": token, "email": input.Email})
}

// Update saves the new password. It ends every session and signs nobody in.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	user, err := auth.ResetPassword[models.User](r, input.Email, input.Token, input.Password)
	if err != nil {
		return web.Fail(err)
	}
	if err := services.From(r).Accounts.PasswordWasReset(r, *user, audit.OriginOf(r)); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
