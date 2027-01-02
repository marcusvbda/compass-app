// Package security sets the response headers the framework leaves to us.
package security

import (
	"crypto/rand"
	"slices"
	"strings"

	"go.laravel.com/config"
	"go.laravel.com/vite"
	"go.laravel.com/web"
)

// Headers adds a Content Security Policy, Referrer-Policy, Permissions-Policy,
// and in production HSTS. While the Vite development server runs, the policy
// only reports: its modules come from another origin and are not built.
type Headers struct{}

// Handle implements [web.Middleware].
func (Headers) Handle(r *web.Request, next web.Next) *web.Response {
	nonce := rand.Text()
	r = r.WithContext(vite.WithCSPNonce(r.Context(), nonce))

	res := next(r)

	header := "Content-Security-Policy"
	if _, developing := vite.From(r.Context()).HotURL(); developing {
		header = "Content-Security-Policy-Report-Only"
	}
	res.Header.Set(header, policy(nonce))
	// The microphone is for dictation, and only for our own pages.
	res.Header.Set("Permissions-Policy", "camera=(), microphone=(self), geolocation=(), payment=(), usb=()")
	referrer := "strict-origin-when-cross-origin"
	// These addresses carry a secret that must not travel to another page.
	if carriesSecret(r.URL.Path) {
		referrer = "no-referrer"
	}
	res.Header.Set("Referrer-Policy", referrer)
	if config.From(r).App.Env == config.Production {
		res.Header.Set("Strict-Transport-Security", "max-age=31536000")
	}

	return res
}

func carriesSecret(path string) bool {
	return slices.ContainsFunc([]string{"/email/verify/", "/reset-password/", "/invitations/"}, func(prefix string) bool {
		return strings.HasPrefix(path, prefix)
	})
}

func policy(nonce string) string {
	return strings.Join([]string{
		"default-src 'self'",
		"script-src 'self' 'nonce-" + nonce + "'",
		"style-src 'self' 'nonce-" + nonce + "'",
		"style-src-attr 'unsafe-inline'",
		"img-src 'self' data:",
		"font-src 'self'",
		"connect-src 'self' ws: wss:",
		"object-src 'none'",
		"base-uri 'self'",
		"form-action 'self'",
	}, "; ")
}
