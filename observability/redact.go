package observability

import (
	"context"
	"log/slog"
	"regexp"
	"slices"
)

// The paths that carry a secret. The framework writes raw paths in its request
// and error lines, so the token is masked where every line passes.
var tokenPath = regexp.MustCompile(`(/email/verify/|/reset-password/|/invitations/)[^\s?#"{][^\s?#"]*`)

func redact(text string) string {
	return tokenPath.ReplaceAllString(text, "${1}{token}")
}

// Redact wraps a log handler so link tokens never reach it. A line whose
// message is in keep passes untouched: local development reads its links from
// the logged email.
func Redact(next slog.Handler, keep ...string) slog.Handler {
	return redacting{next, keep}
}

type redacting struct {
	next slog.Handler
	keep []string
}

func (h redacting) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h redacting) Handle(ctx context.Context, record slog.Record) error {
	if slices.Contains(h.keep, record.Message) {
		return h.next.Handle(ctx, record)
	}
	clean := slog.NewRecord(record.Time, record.Level, redact(record.Message), record.PC)
	record.Attrs(func(attr slog.Attr) bool {
		clean.AddAttrs(redactAttr(attr))

		return true
	})

	return h.next.Handle(ctx, clean)
}

func (h redacting) WithAttrs(attrs []slog.Attr) slog.Handler {
	clean := make([]slog.Attr, len(attrs))
	for i, attr := range attrs {
		clean[i] = redactAttr(attr)
	}

	return redacting{h.next.WithAttrs(clean), h.keep}
}

func (h redacting) WithGroup(name string) slog.Handler {
	return redacting{h.next.WithGroup(name), h.keep}
}

func redactAttr(attr slog.Attr) slog.Attr {
	switch value := attr.Value.Resolve(); value.Kind() {
	case slog.KindString:
		return slog.String(attr.Key, redact(value.String()))
	case slog.KindGroup:
		group := value.Group()
		clean := make([]slog.Attr, len(group))
		for i, member := range group {
			clean[i] = redactAttr(member)
		}

		return slog.Attr{Key: attr.Key, Value: slog.GroupValue(clean...)}
	case slog.KindAny:
		if err, ok := value.Any().(error); ok {
			return slog.String(attr.Key, redact(err.Error()))
		}
	}

	return attr
}
