package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createMaestrosTable(ctx context.Context) error {
	return schema.Create(ctx, "maestros", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.String("name").Length(40)
		table.String("shape").Length(8)
		table.String("eye_color").Length(7)
		table.String("tone").Length(8)
		table.String("autonomy").Length(8)
		table.Double("eye_x").Nullable()
		table.Double("eye_y").Nullable()
		table.Double("eye_scale").Nullable()
		table.Double("eye_spread").Nullable()
		table.String("skin_color").Length(7).Nullable()
		table.String("drawing_path").Nullable()
		table.String("staged_drawing_path").Nullable()
		table.TimestampTZ("drawing_failed_at").Nullable()
		table.TimestampsTZ()

		table.Unique("workspace_id")
		table.Check("maestros_shape_check", "shape in ('ball', 'blue', 'pink', 'own')")
		table.Check("maestros_tone_check", "tone in ('serious', 'light', 'playful')")
		table.Check("maestros_autonomy_check", "autonomy in ('lowest', 'low', 'medium', 'high', 'highest')")
		table.Check("maestros_eye_color_check", "eye_color ~ '^#[0-9a-f]{6}$'")
		table.Check("maestros_skin_color_check", "skin_color ~ '^#[0-9a-f]{6}$'")
	})
}
