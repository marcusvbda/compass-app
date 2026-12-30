package systemmail_test

import (
	"testing"

	"go.laravel.com/config"

	"app/systemmail"
)

func TestDeliveryCheck(t *testing.T) {
	for name, test := range map[string]struct {
		delivery systemmail.Delivery
		allowed  bool
	}{
		"local log":      {systemmail.Delivery{Environment: config.Local, Mailer: "log"}, true},
		"local resend":   {systemmail.Delivery{Environment: config.Local, Mailer: "resend"}, false},
		"local failover": {systemmail.Delivery{Environment: config.Local, Mailer: "failover"}, false},
		"local on purpose": {systemmail.Delivery{
			Environment: config.Local, Mailer: "resend", AllowRealDelivery: true,
		}, true},
		"testing resend":            {systemmail.Delivery{Environment: config.Testing, Mailer: "resend"}, false},
		"staging log":               {systemmail.Delivery{Environment: config.Staging, Mailer: "log", Allowlist: []string{"a@b.c"}}, false},
		"staging without allowlist": {systemmail.Delivery{Environment: config.Staging, Mailer: "resend"}, false},
		"staging with allowlist": {systemmail.Delivery{
			Environment: config.Staging, Mailer: "resend", Allowlist: []string{"a@b.c"},
		}, true},
		"allowlist that another mailer would ignore": {systemmail.Delivery{
			Environment: config.Staging, Mailer: "ses", Allowlist: []string{"a@b.c"},
		}, false},
		"production resend": {systemmail.Delivery{Environment: config.Production, Mailer: "resend"}, true},
		"production log":    {systemmail.Delivery{Environment: config.Production, Mailer: "log"}, false},
		"production failover to log": {systemmail.Delivery{
			Environment: config.Production, Mailer: "failover", Failover: []string{"resend", "log"},
		}, false},
		"unknown environment": {systemmail.Delivery{Environment: "preview", Mailer: "log"}, false},
	} {
		t.Run(name, func(t *testing.T) {
			if err := test.delivery.Check(); (err == nil) != test.allowed {
				t.Errorf("Check() = %v, want allowed %t", err, test.allowed)
			}
		})
	}
}
