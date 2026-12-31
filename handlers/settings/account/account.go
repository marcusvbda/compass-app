// Package account serves a person's own registration. The address cannot be
// changed here: it is how the account is known.
package account

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/accounts"
	"app/audit"
	"app/models"
)

type form struct {
	Name string `json:"name"`
}

// Rules implements the validation of the name.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Name, rule.Required, rule.Max(120)))
}

// Edit shows the account.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})
	user := models.CurrentUser(r)

	return inertia.Render("Settings/Account", inertia.Props{
		"account": map[string]any{"name": user.Name, "email": user.Email},
	})
}

// Update saves the name.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	if err := accounts.Rename(r, models.CurrentUser(r).ID, input.Name, audit.OriginOf(r)); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
