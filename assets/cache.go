// Package assets tells browsers how long to keep the built frontend.
package assets

import (
	"net/http"
	"strings"

	"go.laravel.com/web"
)

// Cache marks the built files as immutable: each name carries a hash of its
// content, so a new build has new names. Compression belongs to the proxy in
// front of the application, which the framework leaves to it.
type Cache struct{}

// Handle implements [web.Middleware].
func (Cache) Handle(r *web.Request, next web.Next) *web.Response {
	res := next(r)

	found := res.Status == 0 || res.Status == http.StatusOK || res.Status == http.StatusPartialContent
	if found && strings.HasPrefix(r.URL.Path, "/build/assets/") {
		res.Header.Set("Cache-Control", "public, max-age=31536000, immutable")
	}

	return res
}
