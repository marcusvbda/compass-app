package models

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"time"

	"go.laravel.com/auth"
)

type User struct {
	ID              int64      `json:"id"`
	Name            string     `json:"name"`
	Email           string     `json:"email"`
	EmailVerifiedAt *time.Time `json:"email_verified_at"`
	Password        string     `json:"-"`
	RememberToken   *string    `json:"-"`
	// AvatarColor is nil until the person picks one.
	AvatarColor *string `json:"avatar_color"`
	// AvatarPath is where the photo is stored. Screens get [User.AvatarURL].
	AvatarPath *string   `json:"-"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

var _ auth.MustVerifyEmail = User{}

func (u User) AuthIdentifier() string {
	return strconv.FormatInt(u.ID, 10)
}

func (u User) AuthPassword() string {
	return u.Password
}

func (u User) AuthRememberToken() string {
	if u.RememberToken == nil {
		return ""
	}

	return *u.RememberToken
}

// HasVerifiedEmail implements [auth.MustVerifyEmail].
func (u User) HasVerifiedEmail() bool {
	return u.EmailVerifiedAt != nil
}

// EmailForVerification implements [auth.MustVerifyEmail].
func (u User) EmailForVerification() string {
	return u.Email
}

// AvatarURL is where the app serves the person's photo, or nil without one. It
// changes with the photo, so that a browser never shows the one before.
func (u User) AvatarURL() *string {
	if u.AvatarPath == nil {
		return nil
	}
	sum := sha256.Sum256([]byte(*u.AvatarPath))
	url := "/avatars/" + u.AuthIdentifier() + "?v=" + hex.EncodeToString(sum[:8])

	return &url
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}
