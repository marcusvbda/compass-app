// Package passwordlink serves the request for a password reset link.
package passwordlink

import (
	"context"
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/accounts"
	"app/models"
	"app/services"
)

type form struct {
	Email string `json:"email" transform:"lowercase"`
}

// Rules implements the validation of the address.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(254)),
	)
}

// Create renders the form.
func Create(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.forgot_password")})

	return inertia.Render("Auth/ForgotPassword")
}

// Store emails a reset link if the account exists, and answers the same way if
// it does not.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	if err := accounts.PasswordLinkLimit.Attempt(r, input.Email); err != nil {
		return web.Fail(err)
	}

	mailer := services.From(r).Mail
	err = auth.SendResetLinkWith(r, input.Email, func(ctx context.Context, user *models.User, link string) error {
		return mailer.SendPasswordReset(ctx, *user, link)
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent().WithStatus(http.StatusAccepted)
}
