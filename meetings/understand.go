package meetings

import (
	"context"
	"strings"
	"unicode/utf8"

	"go.laravel.com/ai"

	"app/aiwork"
	"app/prompts"
	"app/workspaces"
)

// Understood is what a message of the home is.
type Understood struct {
	Goal bool `json:"goal" description:"Whether the message states a goal for a new project."`
}

var classifier = ai.AgentOf[Understood]("meetings.understand")

// Hear reads what a person wrote to the maestro on the home. A goal opens a
// meeting, whose id it returns; for anything else it returns zero. The same key
// gives the same meeting.
func (s *Service) Hear(ctx context.Context, by workspaces.Membership, words, key string) (int64, error) {
	words = strings.TrimSpace(words)
	if words == "" || utf8.RuneCountInString(words) > MaxWords {
		return 0, ErrAnswer
	}
	if meeting, found, err := startedBy(ctx, by, key); err != nil || found {
		return meeting.ID, err
	}
	maestro, _, err := teller(ctx, by.WorkspaceID)
	if err != nil {
		return 0, err
	}
	understood, err := s.runner.Ask(ctx, classifier, aiwork.Request[Understood]{
		Work: aiwork.Understand, WorkspaceID: by.WorkspaceID, UserID: by.UserID,
		Prompt: promptOf(maestro, classify), Input: prompts.Data("message", words),
	})
	if err != nil || !understood.Goal {
		return 0, err
	}

	return s.Start(ctx, by, words, key)
}
