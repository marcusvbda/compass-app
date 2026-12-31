package accounts

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
)

// ErrAccountExists reports a confirmed account that has to sign in instead.
var ErrAccountExists = errors.New("the address has a confirmed account")

// ClaimAccount gives the person who proved they own an address a confirmed
// account with the password they chose. It works whether or not public sign-up
// is open, because whoever calls it holds an authorization of its own. Call it
// inside the transaction that gives the account what the proof was for.
//
// An unconfirmed account takes the new name and password: someone else may
// have created it with that address, and their password must not survive.
func ClaimAccount(ctx context.Context, claim SignUp, origin audit.Origin) (models.User, error) {
	password, err := hash.Make(ctx, claim.Password)
	if err != nil {
		return models.User{}, fmt.Errorf("hash password: %w", err)
	}

	user, found, err := lockByEmail(ctx, claim.Email)
	if err != nil {
		return user, err
	}
	now := date.Now(ctx)

	if !found {
		user = models.User{Name: claim.Name, Email: claim.Email, Password: password, EmailVerifiedAt: &now}
		if err := model.Create(ctx, &user); err != nil {
			return user, fmt.Errorf("create account: %w", err)
		}

		return user, audit.Record(ctx, audit.Event{
			Action: audit.AccountRegistered, Result: models.AuditSuccess, ActorUserID: user.ID, Origin: origin,
		})
	}
	if user.EmailVerifiedAt != nil {
		return user, ErrAccountExists
	}

	_, err = model.Query[models.User]().Where("id", "=", user.ID).Update(ctx, db.Values{
		"name": claim.Name, "password": password, "email_verified_at": now, "remember_token": nil,
	})
	if err != nil {
		return user, fmt.Errorf("claim account: %w", err)
	}
	if _, err := model.Query[models.EmailVerificationToken]().Where("user_id", "=", user.ID).Delete(ctx); err != nil {
		return user, fmt.Errorf("drop confirmation link: %w", err)
	}
	user.Name, user.Password, user.EmailVerifiedAt, user.RememberToken = claim.Name, password, &now, nil

	return user, audit.Record(ctx, audit.Event{
		Action: audit.AccountEmailConfirmed, Result: models.AuditSuccess, ActorUserID: user.ID, Origin: origin,
	})
}

// Rename changes the name a person goes by.
func Rename(ctx context.Context, userID int64, name string, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		if _, err := model.Query[models.User]().Where("id", "=", userID).Update(ctx, db.Values{"name": name}); err != nil {
			return fmt.Errorf("rename account: %w", err)
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.AccountUpdated, Result: models.AuditSuccess, ActorUserID: userID, Origin: origin,
		})
	})
}
