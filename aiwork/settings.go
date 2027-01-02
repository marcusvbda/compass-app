// Package aiwork is the only way the application calls an AI provider. It picks
// the model and the limits of each kind of work, keeps people and workspaces
// within theirs, and checks what comes back before anyone sees it.
package aiwork

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"

	"go.laravel.com/ai"
	"go.laravel.com/config"
)

// Work is a kind of work, each with a model and limits of its own.
type Work string

const (
	// Understand says what a message of the home is about.
	Understand Work = "understand"
	// Meeting conducts the planning meeting.
	Meeting Work = "meeting"
	// Plan builds and adjusts the plan.
	Plan Work = "plan"
	// Dictation turns speech into text. It has no model here: the transcription
	// provider has one.
	Dictation Work = "dictation"
)

// Settings is how one kind of work runs.
type Settings struct {
	Model  ai.Model
	Effort ai.ReasoningEffort
	// MaxOutputTokens includes what the model spends on reasoning.
	MaxOutputTokens int
	// MaxSteps counts the calls to the provider for one answer, tools included.
	MaxSteps int
	// Timeout is for the whole answer, all its steps included.
	Timeout time.Duration
}

// Limits is how much a person and a workspace may ask for.
type Limits struct {
	PersonPerMinute  int
	WorkspacePerHour int
}

// Config is what the environment decides.
type Config struct {
	Works  map[Work]Settings
	Limits Limits
}

var defaults = map[Work]Settings{
	Understand: {Model: ai.Cheapest, Effort: ai.ReasoningNone, MaxOutputTokens: 1_000, MaxSteps: 1, Timeout: 15 * time.Second},
	Meeting:    {Model: ai.Balanced, Effort: ai.ReasoningLow, MaxOutputTokens: 6_000, MaxSteps: 4, Timeout: 90 * time.Second},
	Plan:       {Model: ai.Balanced, Effort: ai.ReasoningHigh, MaxOutputTokens: 24_000, MaxSteps: 6, Timeout: 4 * time.Minute},
}

// LongestTimeout is the most a kind of work may be given. A job that runs one,
// and its second try, has to end before its worker gives up on it.
const LongestTimeout = 5 * time.Minute

// Read takes the settings from AI_<WORK>_MODEL, _EFFORT, _MAX_OUTPUT_TOKENS,
// _MAX_STEPS, and _TIMEOUT_SECONDS. A value that makes no sense stops the
// application, which names the variable.
func Read(env *config.Env) Config {
	cfg := Config{
		Works: make(map[Work]Settings, len(defaults)),
		Limits: Limits{
			PersonPerMinute:  env.Value("AI_PERSON_PER_MINUTE", 20, between(1, 1_000)),
			WorkspacePerHour: env.Value("AI_WORKSPACE_PER_HOUR", 300, between(1, 100_000)),
		},
	}
	for work, settings := range defaults {
		prefix := "AI_" + strings.ToUpper(string(work)) + "_"
		cfg.Works[work] = Settings{
			Model:           env.Value(prefix+"MODEL", settings.Model, parseModel),
			Effort:          env.Value(prefix+"EFFORT", settings.Effort, parseEffort),
			MaxOutputTokens: env.Value(prefix+"MAX_OUTPUT_TOKENS", settings.MaxOutputTokens, between(200, 128_000)),
			MaxSteps:        env.Value(prefix+"MAX_STEPS", settings.MaxSteps, between(1, 20)),
			Timeout: time.Second * time.Duration(env.Value(prefix+"TIMEOUT_SECONDS",
				int(settings.Timeout.Seconds()), between(5, int(LongestTimeout.Seconds())))),
		}
	}

	return cfg
}

var tiers = map[string]ai.Model{"cheapest": ai.Cheapest, "balanced": ai.Balanced, "smartest": ai.Smartest}

// A model's name has a number or a separator, which tells it from a tier that
// was misspelled.
var (
	modelName   = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:/-]*$`)
	notJustWord = regexp.MustCompile(`[0-9._:/-]`)
)

func parseModel(text string) (ai.Model, error) {
	if tier, found := tiers[text]; found {
		return tier, nil
	}
	if !modelName.MatchString(text) || !notJustWord.MatchString(text) {
		return ai.Model{}, errors.New("must be cheapest, balanced, smartest, or the name of a model")
	}

	return ai.ModelID(text), nil
}

var efforts = []ai.ReasoningEffort{
	ai.ReasoningNone, ai.ReasoningMinimal, ai.ReasoningLow, ai.ReasoningMedium, ai.ReasoningHigh, ai.ReasoningMax,
}

func parseEffort(text string) (ai.ReasoningEffort, error) {
	if effort := ai.ReasoningEffort(text); slices.Contains(efforts, effort) {
		return effort, nil
	}

	return "", errors.New("must be none, minimal, low, medium, high, or max")
}

func between(least, most int) func(string) (int, error) {
	return func(text string) (int, error) {
		var value int
		if _, err := fmt.Sscanf(text, "%d", &value); err != nil || fmt.Sprint(value) != text || value < least || value > most {
			return 0, fmt.Errorf("must be a whole number from %d to %d", least, most)
		}

		return value, nil
	}
}
