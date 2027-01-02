package listeners

import (
	"context"

	"go.laravel.com/ai"

	"app/services"
)

// These record every call to an AI provider, whoever makes it.

func recordPrompt(ctx context.Context, event ai.Prompted) error {
	return services.From(ctx).AIUsage.Prompted(ctx, event)
}

func recordFailedPrompt(ctx context.Context, event ai.PromptFailed) error {
	return services.From(ctx).AIUsage.PromptFailed(ctx, event)
}

func recordTranscription(ctx context.Context, event ai.TranscriptionGenerated) error {
	return services.From(ctx).AIUsage.Transcribed(ctx, event)
}

func recordFailedTranscription(ctx context.Context, event ai.TranscriptionFailed) error {
	return services.From(ctx).AIUsage.TranscriptionFailed(ctx, event)
}
