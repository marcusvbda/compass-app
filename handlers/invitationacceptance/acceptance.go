// Package invitationacceptance turns an invitation into a membership.
package invitationacceptance

import (
	"errors"

	"go.laravel.com/auth"
	"go.laravel.com/hash"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/invitations"
	"app/models"
	"app/workspaces"
)

type form struct {
	Token                string `json:"token"`
	Name                 string `json:"name"`
	Password             string `json:"password"`
	PasswordConfirmation string `json:"password_confirmation"`
}

// Rules asks for a name and a password only of someone who is not signed in.
func (f *form) Rules(r *web.Request) (validation.Rules, error) {
	fields := []validation.FieldRules{rule.Field(&f.Token, rule.Required, rule.Max(255))}
	if models.CurrentUser(r) == nil {
		fields = append(fields,
			rule.Field(&f.Name, rule.Required, rule.Max(120)),
			rule.Field(&f.Password, rule.Required, rule.Password, hash.Password, rule.Confirmed),
		)
	}

	return validation.For(f, fields...), nil
}

// Store accepts an invitation. Someone without a confirmed account leaves it
// signed in: the link proved the address, and they just chose the password.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	viewer := models.CurrentUser(r)

	accepted, err := invitations.Accept(r, invitations.Acceptance{
		Token: input.Token, Name: input.Name, Password: input.Password,
	}, viewer, audit.OriginOf(r))
	var unacceptable *invitations.UnacceptableError
	if errors.As(err, &unacceptable) {
		// The page reloads and shows what the link can do now.
		return web.Invalid("token", lang.Get(r, "invitation.changed"))
	}
	if err != nil {
		return web.Fail(err)
	}

	if viewer == nil {
		if err := auth.Login(r, &accepted.User, false); err != nil {
			return web.Fail(err)
		}
	}
	r.Session().Put(workspaces.SessionKey, accepted.WorkspaceID)

	return web.NoContent()
}
