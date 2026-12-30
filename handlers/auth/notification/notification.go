// Package notification sends the confirmation email again.
package notification

import (
	"net/http"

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

// Rules implements the validation of the address, when one is needed.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(254)),
	)
}

// Store asks for a new link. The answer is the same for an unknown address.
func Store(r *web.Request) *web.Response {
	email := accounts.PendingEmail(r)
	if user := models.CurrentUser(r); user != nil {
		email = user.Email
	}
	// The field is only read when the session no longer knows the address.
	if email == "" {
		input, err := r.Validate[form]()
		if err != nil {
			return web.Fail(err)
		}
		email = input.Email
	}

	if err := accounts.ResendLimit.Attempt(r, email); err != nil {
		return web.Fail(err)
	}
	if err := services.From(r).Accounts.ResendVerification(r, email); err != nil {
		return web.Fail(err)
	}
	accounts.RememberPending(r, email, true)

	return web.JSON(map[string]int{"retry_after": int(accounts.ResendCooldown.Seconds())}).
		WithStatus(http.StatusAccepted)
}
