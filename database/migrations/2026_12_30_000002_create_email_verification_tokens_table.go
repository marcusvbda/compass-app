package migrations

import (
	"context"

	"go.laravel.com/schema"
)

// An identity table: a confirmation happens before there is a workspace.
func createEmailVerificationTokensTable(ctx context.Context) error {
	return schema.Create(ctx, "email_verification_tokens", func(table *schema.Blueprint) {
		table.ID()
		// One row per user: issuing again replaces it, so older links stop working.
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.Char("token_hash").Length(64).Unique()
		table.String("email").Length(254)
		table.TimestampTZ("issued_at")
		table.TimestampTZ("expires_at")
		table.TimestampTZ("consumed_at").Nullable()

		table.Unique("user_id")
		table.Check("email_verification_tokens_expires_at_check", "expires_at > issued_at")
	})
}
