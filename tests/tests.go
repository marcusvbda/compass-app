package tests

import (
	"path/filepath"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/vite"

	"app/bootstrap"
)

func New(t testing.TB, with ...laraveltest.Option) *laraveltest.Client {
	with = append([]laraveltest.Option{
		laraveltest.Env(map[string]string{
			"APP_ENV":   "testing",
			"APP_DEBUG": "true",
			// Reaches nothing, should a test forget its fake.
			"AI_PROVIDER":               "script",
			"AI_TRANSCRIPTION_PROVIDER": "script",
			"BCRYPT_ROUNDS":             "4",
			"BROADCAST_CONNECTION":      "discard",
			"CACHE_STORE":               "memory",
			"FEATURE_STORE":             "memory",
			"INERTIA_SSR":               "false",
			"MAIL_MAILER":               "log",
			"OTEL_SDK_DISABLED":         "true",
			"QUEUE_CONNECTION":          "sync",
			"REGISTRATION_ENABLED":      "true",
			"SEARCH_ENGINE":             "database",
			"SESSION_DRIVER":            "memory",
			"SMS_SENDER":                "log",
			"WORKFLOW_STORE":            "memory",
		}),
		laraveltest.RefreshDatabase,
	}, with...)

	client := laraveltest.New(t, bootstrap.Options(), with...)
	// A developer's running Vite server must not change what a test sees.
	vite.From(client.Context()).HotFile = filepath.Join(t.TempDir(), "hot")

	return client
}
