package models

import "time"

// EmailVerificationToken holds the hash of the only confirmation link that
// still works for a user. The link's token itself is never stored.
type EmailVerificationToken struct {
	ID         int64      `json:"-"`
	UserID     int64      `json:"-"`
	TokenHash  string     `json:"-"`
	Email      string     `json:"-"`
	IssuedAt   time.Time  `json:"-"`
	ExpiresAt  time.Time  `json:"-"`
	ConsumedAt *time.Time `json:"-"`
}
