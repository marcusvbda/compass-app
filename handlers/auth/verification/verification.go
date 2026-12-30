// Package verification serves the confirmation link.
package verification

import (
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
	Token string `json:"token"`
}

// Rules implements the validation of the posted token.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Token, rule.Required, rule.Max(128)),
	)
}

// Show reads the link and changes nothing: the button spends it.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.verify_email")})
	token := r.PathValue("token")
	state, err := services.From(r).Accounts.InspectLink(r, token)
	if err != nil {
		return web.Fail(err)
	}

	props := inertia.Props{"state": state}
	if state == accounts.LinkValid {
		props["token"] = token
	}

	return inertia.Render("Auth/VerifyEmail", props)
}

// Store confirms the address. It signs nobody in.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	state, err := services.From(r).Accounts.ConfirmEmail(r, input.Token, audit.OriginOf(r))
	if err != nil {
		return web.Fail(err)
	}
	if state == accounts.LinkConfirmed {
		accounts.ForgetPending(r)
	}

	return web.JSON(map[string]accounts.LinkState{"state": state})
}
