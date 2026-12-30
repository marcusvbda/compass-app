package systemmail

import (
	"errors"
	"slices"

	"go.laravel.com/config"
)

// Delivery describes how the application is set to deliver email.
type Delivery struct {
	Environment config.Environment
	Mailer      string
	Failover    []string
	// AllowRealDelivery lets a developer send real email on purpose.
	AllowRealDelivery bool
	// Allowlist limits the recipients. An empty list limits nothing.
	Allowlist []string
}

// Check refuses a setup that would send email by accident, or write links that
// carry tokens to the log of a deployed application.
func (d Delivery) Check() error {
	switch d.Environment {
	case config.Local, config.Testing:
		if d.Mailer != "log" && !d.AllowRealDelivery {
			return errors.New("mail: APP_ENV is local or testing, so MAIL_MAILER must be log; set MAIL_ALLOW_REAL_DELIVERY=true to send real email on purpose")
		}
	default:
		if d.Mailer == "log" || (d.Mailer == "failover" && slices.Contains(d.Failover, "log")) {
			return errors.New("mail: the log mailer writes links to the log and is only for local and testing; set MAIL_MAILER=resend")
		}
	}

	if d.Environment == config.Staging && len(d.Allowlist) == 0 {
		return errors.New("mail: staging needs MAIL_RECIPIENT_ALLOWLIST")
	}
	// The list is enforced on the resend transport, so no other may bypass it.
	if len(d.Allowlist) > 0 && d.Mailer != "resend" && d.Mailer != "log" {
		return errors.New("mail: MAIL_RECIPIENT_ALLOWLIST works only with MAIL_MAILER=resend")
	}

	return nil
}
