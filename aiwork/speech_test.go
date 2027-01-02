package aiwork

import (
	"strings"
	"testing"

	"app/prompts"
)

func TestTheSpeechIsReadWhileItArrives(t *testing.T) {
	answer := `{ "speech": "Ação \"rápida\" \u00e9 \ud83c\udf89 boa\\.", "question": "Quando?"}`

	var voice speech
	var heard []string
	for i := range len(answer) {
		if said := voice.add(answer[i : i+1]); len(heard) == 0 || said != heard[len(heard)-1] {
			heard = append(heard, said)
		}
	}

	if last := heard[len(heard)-1]; last != `Ação "rápida" é boa\.` {
		t.Errorf("heard %q", last)
	}
	for _, said := range heard {
		if strings.ContainsRune(said, '\uFFFD') || strings.Contains(said, "Quando") {
			t.Errorf("heard %q on the way", said)
		}
	}
}

func TestOnlyTheSpeechIsHeard(t *testing.T) {
	for _, answer := range []string{`{"question":"Secret"}`, `{"note":"x","speech":"late"}`, `plain text`, ``} {
		var voice speech
		if said := voice.add(answer); said != "" {
			t.Errorf("heard %q from %s", said, answer)
		}
	}

	var voice speech
	if said := voice.add(`{"speech":"` + strings.Repeat("é", 400)); len([]rune(said)) != prompts.MaxSpeech {
		t.Errorf("heard %d characters", len([]rune(said)))
	}
	voice.reset()
	if said := voice.add(`{"speech":"again"}`); said != "again" {
		t.Errorf("heard %q after starting over", said)
	}
}
