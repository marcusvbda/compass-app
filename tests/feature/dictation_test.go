package feature_test

import (
	"context"
	"encoding/base64"
	"net/http"
	"strings"
	"testing"

	"go.laravel.com/ai"
	"go.laravel.com/aitest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/dictation"
	"app/models"
	"app/tests"
)

// How a recording begins in Chrome and Firefox, and in Safari.
var (
	webm = append([]byte{0x1A, 0x45, 0xDF, 0xA3}, make([]byte, 64)...)
	mp4  = append([]byte("\x00\x00\x00\x1cftypiso5"), make([]byte, 64)...)
)

func dictate(client *laraveltest.Client, name string, content []byte) *webtest.Response {
	return client.WithHeader("Accept", "application/json").
		Upload("/dictations", nil, webtest.File{Field: "recording", Name: name, Content: content})
}

func TestWhatIsDictatedComesBackAsText(t *testing.T) {
	client := tests.New(t)
	fake := aitest.FakeTranscriptions(client).PreventStray().Respond(" Quero abrir uma loja. ").Respond("Até março")
	operator, _ := member(t, client, models.RoleOperator)
	signedIn := client.ActingAs(&operator)

	dictate(signedIn, "../../etc/passwd", webm).AssertOK().AssertExactJSON(map[string]any{"text": "Quero abrir uma loja."})
	dictate(signedIn, "a.exe", mp4).AssertOK().AssertExactJSON(map[string]any{"text": "Até março"})

	sent := fake.Recorded()
	for i, want := range []struct{ media, name string }{{"audio/webm", "recording.webm"}, {"audio/mp4", "recording.mp4"}} {
		audio := sent[i].Audio
		if audio.MediaType != want.media || audio.Filename != want.name || sent[i].Language != "pt" {
			t.Errorf("sent %q %q in %q", audio.MediaType, audio.Filename, sent[i].Language)
		}
	}
	if sent[0].Audio.Data != base64.StdEncoding.EncodeToString(webm) {
		t.Error("another recording was sent")
	}
	rows := usages(t, client)
	if len(rows) != 2 || rows[0].Work != "dictation" || rows[0].UserID != operator.ID {
		t.Errorf("usage = %+v", rows)
	}
	if kept := files(t, client); len(kept) != 0 {
		t.Errorf("the recording was kept: %v", kept)
	}
}

func TestOnlyARecordingIsHeard(t *testing.T) {
	client := tests.New(t)
	fake := aitest.FakeTranscriptions(client).PreventStray()
	owner, _ := member(t, client, models.RoleOwner)
	signedIn := client.ActingAs(&owner)

	for name, content := range map[string][]byte{
		"page.webm": []byte("<html><script>alert(1)</script></html>"), "empty.webm": {}, "image.mp4": []byte("\x89PNG\r\n\x1a\n0000000000"),
	} {
		dictate(signedIn, name, content).AssertUnprocessable()
	}
	dictate(signedIn, "long.webm", append(webm[:4:4], make([]byte, dictation.MaxBytes)...)).AssertUnprocessable()
	signedIn.PostJSON("/dictations", map[string]any{"recording": "text"}).AssertUnprocessable()
	dictate(client, "a.webm", webm)
	fake.AssertNothingGenerated()
}

func TestADictationThatFailsSaysWhy(t *testing.T) {
	client := tests.New(t)
	aitest.FakeTranscriptions(client).PreventStray().Respond("  ").
		RespondErr(&ai.ProviderError{Status: 500, Message: "secret detail"}).RespondErr(context.DeadlineExceeded)
	owner, _ := member(t, client, models.RoleOwner)
	signedIn := client.ActingAs(&owner)

	dictate(signedIn, "a.webm", webm).AssertOK().AssertExactJSON(map[string]any{"text": ""})
	dictate(signedIn, "a.webm", webm).AssertStatus(http.StatusServiceUnavailable).
		AssertJSONPath("reason", "unavailable").AssertDontSee("secret detail")
	dictate(signedIn, "a.webm", webm).AssertJSONPath("reason", "timed_out")
	if rows := usages(t, client); len(rows) != 3 || rows[1].Result != models.AIFailed || rows[2].Result != models.AITimedOut {
		t.Errorf("usage = %+v", rows)
	}
}

func TestThereIsNoDictationWithoutAProviderThatHears(t *testing.T) {
	for provider, key := range map[string]string{"anthropic": "ANTHROPIC_API_KEY", "openai": "OTHER", "gemini": "OTHER", "eleven": "OTHER"} {
		t.Run(provider, func(t *testing.T) {
			client := tests.New(t, laraveltest.Env(map[string]string{
				"AI_TRANSCRIPTION_PROVIDER": provider, key: "test-key",
				"OPENAI_API_KEY": "", "GEMINI_API_KEY": "", "ELEVENLABS_API_KEY": "",
			}))
			owner, _ := member(t, client, models.RoleOwner)
			signedIn := client.ActingAs(&owner)
			signedIn.Get("/").AssertProp("dictation", false)
			signedIn.Get("/projects").AssertProp("dictation", false)
			dictate(signedIn, "a.webm", webm).AssertStatus(http.StatusServiceUnavailable)
		})
	}
	client := tests.New(t, laraveltest.Env(map[string]string{"AI_TRANSCRIPTION_PROVIDER": "openai", "OPENAI_API_KEY": "test-key"}))
	owner, _ := member(t, client, models.RoleOwner)
	client.ActingAs(&owner).Get("/").AssertProp("dictation", true)
}

func TestTheMicrophoneIsOnlyForOurOwnPages(t *testing.T) {
	policy := tests.New(t).Get("/login").Header.Get("Permissions-Policy")
	if !strings.Contains(policy, "microphone=(self)") || !strings.Contains(policy, "camera=()") || !strings.Contains(policy, "geolocation=()") {
		t.Errorf("policy = %q", policy)
	}
}
