package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createAIUsageTable(ctx context.Context) error {
	return schema.Create(ctx, "ai_usage", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("workspace_id").Constrained().CascadeOnDelete()
		table.ForeignID("user_id").Constrained().RestrictOnDelete()
		table.String("work").Length(24)
		table.String("provider").Length(40)
		table.String("model").Length(120)
		table.String("effort").Length(16)
		table.String("prompt_version").Length(120)
		table.BigInteger("input_tokens")
		table.BigInteger("output_tokens")
		table.BigInteger("cache_read_tokens")
		table.BigInteger("cache_write_tokens")
		table.BigInteger("reasoning_tokens")
		table.BigInteger("audio_ms").Nullable()
		// Null is a cost nobody knows, which the monthly cap cannot count.
		table.BigInteger("cost_micros").Nullable()
		table.BigInteger("duration_ms")
		table.String("result").Length(16)
		table.TimestampTZ("created_at")

		// The cost of a workspace's month.
		table.Index("workspace_id", "created_at")
		table.Check("ai_usage_result_check", "result in ('succeeded', 'rejected', 'invalid', 'timed_out', 'failed')")
		table.Check("ai_usage_cost_micros_check", "cost_micros >= 0")
	})
}
