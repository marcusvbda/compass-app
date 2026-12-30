package observability_test

import (
	"bytes"
	"errors"
	"log/slog"
	"strings"
	"testing"

	"app/observability"
)

func TestLinkTokensAreMaskedEverywhereALineCanCarryThem(t *testing.T) {
	var out bytes.Buffer
	logger := slog.New(observability.Redact(slog.NewTextHandler(&out, nil)))

	logger.With("referer", "http://localhost/email/verify/secret-1").
		WithGroup("request").
		Info("GET /reset-password/secret-2?email=a%40b.c 200",
			"path", "/email/verify/secret-3",
			"error", errors.New("open /reset-password/secret-4: failed"),
			slog.Group("redirect", "to", "/email/verify/secret-5"),
		)

	line := out.String()
	if strings.Contains(line, "secret-") {
		t.Errorf("a token reached the log: %s", line)
	}
	for _, want := range []string{"/email/verify/{token}", "/reset-password/{token}"} {
		if !strings.Contains(line, want) {
			t.Errorf("the line lost the path %s: %s", want, line)
		}
	}
}

func TestOtherPathsAndRoutePatternsAreLeftAlone(t *testing.T) {
	var out bytes.Buffer
	logger := slog.New(observability.Redact(slog.NewTextHandler(&out, nil)))

	logger.Info("POST /email/verification-notification 202", "route", "/reset-password/{token}", "attempt", 1)

	line := out.String()
	for _, want := range []string{"/email/verification-notification", "route=/reset-password/{token}", "attempt=1"} {
		if !strings.Contains(line, want) {
			t.Errorf("the line lost %s: %s", want, line)
		}
	}
}

func TestAKeptLineStillCarriesItsLink(t *testing.T) {
	var out bytes.Buffer
	logger := slog.New(observability.Redact(slog.NewTextHandler(&out, nil), "mail logged")).With("attempt", 1)

	logger.Info("mail logged", "text", "http://localhost/email/verify/kept")
	logger.Info("GET /email/verify/secret 200")

	line := out.String()
	if !strings.Contains(line, "/email/verify/kept") || strings.Contains(line, "secret") {
		t.Errorf("only the kept line may carry a token: %s", line)
	}
}
