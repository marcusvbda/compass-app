package systemmail

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"go.laravel.com/mail"
)

// GuardTransport wraps a provider's transport. It refuses recipients outside a
// non-empty allowlist, and drops the provider's own message from a rejection,
// which may repeat an address and would reach logs and failed_jobs.
//
// An allowlist entry is a full address, or "@domain" for a whole domain.
func GuardTransport(next mail.Transport, allowlist []string) mail.Transport {
	entries := make([]string, 0, len(allowlist))
	for _, entry := range allowlist {
		if entry = strings.ToLower(strings.TrimSpace(entry)); entry != "" {
			entries = append(entries, entry)
		}
	}

	return guarded{next: next, allowlist: entries}
}

type guarded struct {
	next      mail.Transport
	allowlist []string
}

// Send implements [mail.Transport].
func (g guarded) Send(ctx context.Context, email *mail.Email) error {
	for _, recipient := range slices.Concat(email.To, email.CC, email.BCC) {
		if !g.allows(recipient.Email) {
			return ErrRecipientNotAllowed
		}
	}

	err := g.next.Send(ctx, email)

	var rejected *mail.RejectedError
	if errors.As(err, &rejected) {
		return &mail.RejectedError{
			Provider: rejected.Provider,
			Status:   rejected.Status,
			Err:      fmt.Errorf("%s rejected the email with HTTP %d", rejected.Provider, rejected.Status),
		}
	}

	return err
}

func (g guarded) allows(address string) bool {
	if len(g.allowlist) == 0 {
		return true
	}
	address = strings.ToLower(address)
	at := strings.LastIndex(address, "@")

	return slices.Contains(g.allowlist, address) || (at >= 0 && slices.Contains(g.allowlist, address[at:]))
}

// ErrRecipientNotAllowed reports a recipient outside the allowlist. Retrying
// cannot change the answer.
var ErrRecipientNotAllowed error = notAllowed{}

type notAllowed struct{}

func (notAllowed) Error() string   { return "mail: the recipient is not in MAIL_RECIPIENT_ALLOWLIST" }
func (notAllowed) Permanent() bool { return true }
