package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createUsersTable(ctx context.Context) error {
	return schema.Create(ctx, "users", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Length(120)
		table.String("email").Length(254).Unique()
		table.TimestampTZ("email_verified_at").Nullable()
		table.String("password")
		table.RememberToken()
		table.String("avatar_color").Length(7).Nullable()
		table.String("avatar_path").Nullable()
		table.TimestampsTZ()

		table.Check("users_name_check", "char_length(btrim(name)) >= 2")
		table.Check("users_avatar_color_check", "avatar_color ~ '^#[0-9a-f]{6}$'")
		// Stored lowercase so that the unique index treats addresses as one.
		table.Check("users_email_check", "email = lower(email)")
	})
}
