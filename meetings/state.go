package meetings

import (
	"maps"
	"slices"
	"strings"

	"go.laravel.com/date"

	"app/models"
	"app/prompts"
)

// learn puts what the maestro now knows over what it knew. The person's own
// decisions on days and durations stay, whatever the maestro says.
func learn(before models.MeetingState, known Understanding) models.MeetingState {
	after := models.MeetingState{
		Facts: facts(before.Facts, known.Facts), Fixed: before.Fixed, Deadline: deadline(before.Deadline, known.Deadline),
		MoveConsequence: prompts.Clean(known.MoveConsequence), Unclear: known.Unclear, Understood: known.Understood,
	}
	stages := make([]models.MeetingStage, len(known.Stages))
	for i, stage := range known.Stages {
		stages[i] = models.MeetingStage{
			Key: stage.Key, Name: prompts.Clean(stage.Name), Milestone: prompts.Clean(stage.Milestone), Days: stage.Days,
			After: stage.After, Person: stage.Person, Reduced: stage.ReducedDays, Path: prompts.Clean(stage.Path), Settled: stage.Settled,
		}
	}
	after.Stages = withDurations(stages, before.Fixed)
	if cut := known.Cut; cut != nil {
		after.Cut = &models.MeetingCut{
			Title: prompts.Clean(cut.Title), Consequence: prompts.Clean(cut.Consequence), Submit: prompts.Clean(cut.Submit),
		}
	}

	return after
}

// facts marks what is new, and keeps for one turn what stopped being true.
func facts(before []models.MeetingFact, known []Fact) []models.MeetingFact {
	list := make([]models.MeetingFact, 0, len(known))
	for _, fact := range known {
		kept := models.MeetingFact{
			Key: fact.Key, Label: prompts.Clean(fact.Label), Text: prompts.Clean(fact.Text),
			State: models.MeetingFactState(fact.State), Turn: fact.FromTurn,
		}
		if kept.State == models.FactOpen {
			kept.Turn = 0
		}
		kept.New = kept.State == models.FactConfirmed && !slices.ContainsFunc(before, func(old models.MeetingFact) bool {
			return old.State == models.FactConfirmed && strings.EqualFold(old.Text, kept.Text)
		})
		list = append(list, kept)
	}
	for _, old := range before {
		stands := slices.ContainsFunc(list, func(fact models.MeetingFact) bool {
			return fact.Key == old.Key && (strings.EqualFold(fact.Text, old.Text) || fact.State == models.FactOpen) ||
				strings.EqualFold(fact.Text, old.Text)
		})
		if old.State == models.FactConfirmed && !stands {
			old.State, old.New = models.FactDiscarded, false
			// Next to what took its place, when something did.
			at := slices.IndexFunc(list, func(fact models.MeetingFact) bool { return fact.Key == old.Key })
			if at < 0 {
				at = len(list)
			}
			list = slices.Insert(list, at, old)
		}
	}

	return list
}

func deadline(before *models.MeetingDeadline, known *Deadline) *models.MeetingDeadline {
	// A day chosen on the calendar only changes with what the person said after it.
	if before != nil && before.Decided && (known == nil || known.Date == "" || known.FromTurn <= before.Turn) {
		kept := *before
		if known != nil && known.Label != "" {
			kept.Label = prompts.Clean(known.Label)
		}

		return &kept
	}
	if known == nil {
		return nil
	}
	day, _ := date.Parse(known.Date)

	return &models.MeetingDeadline{
		Date: day, Said: prompts.Clean(known.Said), Label: prompts.Clean(known.Label), Firm: known.Firm, Turn: known.FromTurn,
	}
}

// decide makes a day chosen on the calendar the end of the project.
func decide(state models.MeetingState, day date.Date, position int) models.MeetingState {
	deadline := models.MeetingDeadline{Date: day, Firm: true, Decided: true, Turn: position}
	if state.Deadline != nil {
		deadline.Label = state.Deadline.Label
	}
	state.Deadline = &deadline

	return state
}

// undo takes back what was decided in the turn of that position or later, which
// the person is about to answer again.
func undo(state models.MeetingState, position int) models.MeetingState {
	fixed := maps.Clone(state.Fixed)
	maps.DeleteFunc(fixed, func(_ string, duration models.MeetingDuration) bool {
		return duration.Turn > 0 && duration.Turn >= position
	})
	state.Fixed = fixed
	if state.Deadline != nil && state.Deadline.Decided && state.Deadline.Turn >= position {
		loose := *state.Deadline
		loose.Decided = false
		state.Deadline = &loose
	}

	return state
}
