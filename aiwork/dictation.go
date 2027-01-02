package aiwork

import (
	"context"
	"errors"
	"time"

	"go.laravel.com/ai"
	"go.laravel.com/config"

	"app/aiscript"
	"app/aiusage"
)

// dictationTimeout is for a recording of the longest a person may make.
const dictationTimeout = 45 * time.Second

// Hears reports whether there is a provider that turns speech into text. Not
// every one that answers does.
func Hears(ctx context.Context) bool {
	cfg := config.From(ctx).AI
	switch cfg.TranscriptionProvider {
	case "openai":
		return cfg.OpenAI.APIKey != ""
	case "gemini":
		return cfg.Gemini.APIKey != ""
	case "eleven":
		return cfg.ElevenLabs.APIKey != ""
	case aiscript.Name:
		return true
	default:
		return false
	}
}

// Recording is someone speaking.
type Recording struct {
	WorkspaceID int64
	UserID      int64
	Audio       []byte
	// Type is the media type of the audio, found in it.
	Type string
	// Name has the extension by which providers know the format.
	Name string
}

// Transcribe writes down what was said, in Portuguese. The audio goes to the
// provider and nowhere else.
func (r *Runner) Transcribe(ctx context.Context, recording Recording) (string, error) {
	if !Hears(ctx) {
		return "", &Error{Reason: Unavailable}
	}
	if err := r.Allow(ctx, recording.WorkspaceID, recording.UserID); err != nil {
		return "", err
	}
	ctx = aiusage.Attribute(ctx, aiusage.Call{
		WorkspaceID: recording.WorkspaceID, UserID: recording.UserID, Work: string(Dictation),
	})
	limited, cancel := context.WithTimeout(ctx, dictationTimeout)
	defer cancel()

	audio := ai.FromBytes(recording.Audio, recording.Type).Name(recording.Name)
	response, err := ai.Transcribe(audio).Language("pt").Timeout(dictationTimeout).Run(limited)
	if err != nil {
		if limited.Err() != nil && ctx.Err() == nil {
			err = errors.Join(context.DeadlineExceeded, err)
		}

		return "", r.failure(ctx, Dictation, err)
	}

	return response.Text, nil
}
