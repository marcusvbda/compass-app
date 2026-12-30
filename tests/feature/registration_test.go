package feature_test

import (
	"errors"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/mailtest"

	"app/accounts"
	"app/audit"
	"app/systemmail"
	"app/tests"
)

func TestSignUpIsClosedUnlessTheEnvironmentOpensIt(t *testing.T) {
	for name, value := range map[string]string{"unset": "", "off": "false"} {
		t.Run(name, func(t *testing.T) {
			client := tests.New(t, laraveltest.Env(map[string]string{"REGISTRATION_ENABLED": value}))
			emails := mailtest.New(client)

			client.Get("/register").AssertNotFound()
			client.PostJSON("/register", signUp("new@example.com")).AssertNotFound()
			// Nothing about the input is examined, or said.
			client.PostJSON("/register", map[string]any{}).AssertNotFound()
			// Without a CSRF token the route does not give itself away either.
			client.WithHeader("Sec-Fetch-Site", "cross-site").
				PostJSON("/register", signUp("new@example.com")).AssertNotFound()
			page(client, "/login").AssertOK().AssertInertia("Auth/Login").AssertProp("canRegister", false)

			client.AssertDatabaseMissing("users", db.Values{"email": "new@example.com"})
			emails.AssertQueuedTimes[systemmail.VerificationEmail](0)
		})
	}
}

func TestSignUpIsOfferedWhenOpen(t *testing.T) {
	client := tests.New(t)

	page(client, "/register").AssertOK().AssertInertia("Auth/Register")
	page(client, "/login").AssertOK().AssertProp("canRegister", true)
}

func TestSignUpStillNeedsACSRFTokenWhenOpen(t *testing.T) {
	client := tests.New(t)

	client.WithHeader("Sec-Fetch-Site", "cross-site").
		PostJSON("/register", signUp("new@example.com")).
		AssertForbidden().AssertHeader("X-CSRF-Error", "token-mismatch")

	client.AssertDatabaseEmpty("users")
}

func TestAClosedSignUpLeavesExistingAccountsAlone(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"REGISTRATION_ENABLED": "false"}))
	emails := mailtest.New(client)
	confirmed := account(t, client)
	pending := account(t, client, unverified)

	client.NewBrowser().PostJSON("/login", signIn(confirmed.Email, secret)).
		AssertNoContent().AssertAuthenticatedAs(&confirmed)

	client.PostJSON("/login", signIn(pending.Email, secret)).
		AssertForbidden().AssertJSONPath("code", "email_unverified")
	client.PostJSON("/email/verification-notification", map[string]any{}).AssertAccepted()
	client.PostJSON("/email/verify", map[string]any{"token": linkToken(t, emails)}).
		AssertOK().AssertJSONPath("state", "confirmed")
	client.PostJSON("/login", signIn(pending.Email, secret)).AssertNoContent()
}

func TestTheAccountServiceRefusesAClosedSignUp(t *testing.T) {
	service := accounts.NewService(&countingMailer{}, accounts.Settings{})

	err := service.Register(t.Context(), accounts.SignUp{}, audit.Origin{})

	if !errors.Is(err, accounts.ErrSignUpClosed) {
		t.Errorf("error = %v, want %v", err, accounts.ErrSignUpClosed)
	}
}
