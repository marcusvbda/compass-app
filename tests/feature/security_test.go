package feature_test

import (
	"strings"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/tests"
)

func assertSecurityHeaders(t *testing.T, res *webtest.Response) {
	t.Helper()
	res.AssertHeader("X-Frame-Options", "SAMEORIGIN").
		AssertHeader("X-Content-Type-Options", "nosniff").
		AssertHeader("Referrer-Policy", "strict-origin-when-cross-origin").
		AssertHeaderPresent("Permissions-Policy").
		AssertHeaderContains("Content-Security-Policy-Report-Only", "default-src 'self'")
}

func TestSecurityHeadersCoverPagesAndErrorPages(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	ok := client.ActingAs(&user).Get("/").AssertOK().AssertHeaderMissing("Strict-Transport-Security")
	assertSecurityHeaders(t, ok)
	assertSecurityHeaders(t, client.Get("/no-such-page").AssertNotFound())

	_, after, found := strings.Cut(ok.Header.Get("Content-Security-Policy-Report-Only"), "'nonce-")
	nonce, _, _ := strings.Cut(after, "'")
	if !found || !strings.Contains(ok.Body, `nonce="`+nonce+`"`) {
		t.Errorf("the page's scripts do not carry the policy's nonce %q", nonce)
	}
}

func TestProductionRefusesAForgedHostAndAMissingCSRFToken(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"APP_ENV": "production", "APP_DEBUG": "false", "MAIL_MAILER": "resend",
	}))

	client.Get("http://evil.example/no-such-page").AssertBadRequest()
	client.Get("http://localhost/no-such-page").AssertNotFound().
		AssertHeader("Strict-Transport-Security", "max-age=31536000")
	// The test client declares its requests same-origin, so this one says it
	// comes from another site and carries no token.
	client.WithHeader("Sec-Fetch-Site", "cross-site").
		PostJSON("http://localhost/login", signIn("a@example.com", "x")).
		AssertForbidden().AssertGuest().AssertHeader("X-CSRF-Error", "token-mismatch")
}
