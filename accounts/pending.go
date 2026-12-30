package accounts

import (
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/web"
)

// The address waiting for confirmation is remembered in the guest session, for
// the next screen only. It grants no access.
const (
	pendingEmailKey = "verification_email"
	sentAtKey       = "verification_sent_at"
)

// RememberPending keeps email for the confirmation screen. Pass sent when a
// link was just requested, to start the countdown.
func RememberPending(r *web.Request, email string, sent bool) {
	r.Session().Put(pendingEmailKey, email)
	if sent {
		r.Session().Put(sentAtKey, date.Now(r).Unix())
	} else {
		r.Session().Forget(sentAtKey)
	}
}

// ForgetPending drops the remembered address.
func ForgetPending(r *web.Request) {
	r.Session().Forget(pendingEmailKey, sentAtKey)
}

// PendingEmail returns the remembered address, or "".
func PendingEmail(r *web.Request) string {
	email, _ := r.Session().Value[string](pendingEmailKey)

	return email
}

// ResendWait is how long the screen should wait before offering another email.
// It comes from what this session asked for, so it says nothing about whether
// an account exists.
func ResendWait(r *web.Request) time.Duration {
	sentAt, ok := r.Session().Value[int64](sentAtKey)
	if !ok {
		return 0
	}

	return max(0, ResendCooldown-date.Now(r).Sub(time.Unix(sentAt, 0)))
}

// Mask hides most of an address, such as "vo••@empresa.com.br".
func Mask(email string) string {
	local, domain, found := strings.Cut(email, "@")
	if !found {
		return ""
	}
	shown := []rune(local)
	shown = shown[:min(len(shown), 2)]
	if len([]rune(local)) <= 2 && len(shown) > 0 {
		shown = shown[:1]
	}

	return string(shown) + "••@" + domain
}
