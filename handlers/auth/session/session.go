// Package session serves sign-in and sign-out.
package session

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/accounts"
	"app/audit"
	"app/models"
	"app/services"
)

type form struct {
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

// Rules implements the validation of the sign-in form.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(254)),
		rule.Field(&f.Password, rule.Required),
	)
}

// Create renders the sign-in screen.
func Create(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.login")})

	return inertia.Render("Auth/Login", inertia.Props{"canRegister": services.From(r).Accounts.SignUpOpen()})
}

// Store signs in. An unconfirmed account gets no session.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	user, err := auth.Validate[models.User](r, input.Email, input.Password)
	if err != nil {
		return web.Fail(err)
	}
	if user == nil {
		return web.Fail(&web.InputError{Fields: validation.Errors{{
			Field:    "email",
			Messages: []string{lang.Get(r, "These credentials do not match our records.")},
		}}})
	}

	accountsService := services.From(r).Accounts
	if !user.HasVerifiedEmail() {
		if err := accountsService.SignInBlocked(r, *user, audit.OriginOf(r)); err != nil {
			return web.Fail(err)
		}
		accounts.RememberPending(r, user.Email, false)

		return web.JSON(map[string]string{
			"code":    "email_unverified",
			"message": lang.Get(r, "auth.email_unverified"),
		}).WithStatus(http.StatusForbidden)
	}

	if err := auth.Login(r, user, input.Remember); err != nil {
		return web.Fail(err)
	}
	accounts.ForgetPending(r)
	if err := accountsService.SignedIn(r, *user, audit.OriginOf(r)); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}

// Destroy signs this device out and makes its browser history unreadable.
func Destroy(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	if err := auth.LogoutCurrentDevice(r); err != nil {
		return web.Fail(err)
	}
	inertia.ClearHistory(r)
	if err := services.From(r).Accounts.SignedOut(r, user.ID, audit.OriginOf(r)); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
