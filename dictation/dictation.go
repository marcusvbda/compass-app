// Package dictation turns what a person says into text, for them to read before
// anything is sent. No audio is kept.
package dictation

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"strings"

	"app/aiwork"
	"app/workspaces"
)

// MaxBytes is the largest recording. It is above two minutes in the formats that
// browsers record, which is where the page stops. The client's is in
// features/dictation/useDictation.ts.
const MaxBytes = 4 << 20

var (
	// ErrRecording reports a file that is not a recording of a browser.
	ErrRecording = errors.New("not a recording that can be read")
	// ErrSilent reports a recording in which nobody says anything.
	ErrSilent = errors.New("nothing was said")
)

// Transcriber writes down a recording.
type Transcriber interface {
	Transcribe(ctx context.Context, recording aiwork.Recording) (string, error)
}

// Service takes dictation.
type Service struct{ transcriber Transcriber }

// NewService returns a service that uses the transcriber.
func NewService(transcriber Transcriber) *Service { return &Service{transcriber: transcriber} }

// Write returns what was said in the recording.
func (s *Service) Write(ctx context.Context, by workspaces.Membership, recording io.Reader) (string, error) {
	audio, err := io.ReadAll(io.LimitReader(recording, MaxBytes+1))
	if err != nil {
		return "", fmt.Errorf("read the recording: %w", err)
	}
	format, known := formatOf(audio)
	if !known || len(audio) > MaxBytes {
		return "", ErrRecording
	}
	text, err := s.transcriber.Transcribe(ctx, aiwork.Recording{
		WorkspaceID: by.WorkspaceID, UserID: by.UserID, Audio: audio, Type: format.media, Name: "recording." + format.extension,
	})
	if err != nil {
		return "", err
	}
	if text = strings.TrimSpace(text); text == "" {
		return "", ErrSilent
	}

	return text, nil
}

type format struct{ media, extension string }

// formatOf tells the two containers that browsers record in by how they begin:
// Chrome and Firefox write WebM, and Safari writes MP4.
func formatOf(audio []byte) (format, bool) {
	switch {
	case bytes.HasPrefix(audio, []byte{0x1A, 0x45, 0xDF, 0xA3}):
		return format{media: "audio/webm", extension: "webm"}, true
	case len(audio) > 12 && bytes.Equal(audio[4:8], []byte("ftyp")):
		return format{media: "audio/mp4", extension: "mp4"}, true
	default:
		return format{}, false
	}
}
