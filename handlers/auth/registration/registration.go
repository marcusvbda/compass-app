// Package registration serves sign-up.
package registration

import (
	"net/http"

	"go.laravel.com/hash"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/accounts"
	"app/audit"
	"app/services"
)

type form struct {
	Name                 string `json:"name"`
	Email                string `json:"email" transform:"lowercase"`
	Password             string `json:"password"`
	PasswordConfirmation string `json:"password_confirmation"`
}

// Rules has no "already taken" check, which would reveal which addresses have
// an account.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(120)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(254)),
		rule.Field(&f.Password, rule.Required, rule.Password, hash.Password, rule.Confirmed),
	)
}

// Create renders the sign-up screen.
func Create(r *web.Request) *web.Response {
	if !services.From(r).Accounts.SignUpOpen() {
		return web.Abort(http.StatusNotFound)
	}

	head.Merge(r, head.Head{Title: lang.Get(r, "title.register")})

	return inertia.Render("Auth/Register")
}

// Store signs up. The answer is the same whether or not the address is free.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	if err := accounts.SignUpLimit.Attempt(r, input.Email); err != nil {
		return web.Fail(err)
	}

	signUp := accounts.SignUp{Name: input.Name, Email: input.Email, Password: input.Password}
	if err := services.From(r).Accounts.Register(r, signUp, audit.OriginOf(r)); err != nil {
		return web.Fail(err)
	}
	accounts.RememberPending(r, input.Email, true)

	return web.NoContent().WithStatus(http.StatusAccepted)
}
