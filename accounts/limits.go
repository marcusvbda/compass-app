package accounts

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"go.laravel.com/rate"
)

// EmailLimit caps how often one address may ask for something, whoever asks.
type EmailLimit struct {
	bucket string
	limits []rate.Limit
}

// Limits per address. The ones per network are set on the routes.
var (
	SignUpLimit       = EmailLimit{"signup", []rate.Limit{rate.PerHour(3)}}
	ResendLimit       = EmailLimit{"verification-send", []rate.Limit{rate.PerMinute(1), rate.PerHour(5)}}
	PasswordLinkLimit = EmailLimit{"password-email", []rate.Limit{rate.PerMinute(1), rate.PerHour(5)}}
)

// Attempt counts one use of the limit by email, and returns a
// [*rate.TooManyAttemptsError] once it is spent. Known and unknown addresses
// count alike, and the cache holds only a hash of each.
func (l EmailLimit) Attempt(ctx context.Context, email string) error {
	sum := sha256.Sum256([]byte(strings.ToLower(strings.TrimSpace(email))))
	_, err := rate.Attempt(ctx, "email:"+l.bucket+":"+hex.EncodeToString(sum[:]), l.limits[0], l.limits[1:]...)

	return err
}
