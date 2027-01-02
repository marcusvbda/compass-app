package meetings

import (
	"maps"
	"slices"

	"go.laravel.com/date"

	"app/deadlines"
	"app/models"
)

// steps turns the stages into what the arithmetic of deadlines takes.
func steps(stages []models.MeetingStage) []deadlines.Step {
	list := make([]deadlines.Step, len(stages))
	for i, stage := range stages {
		list[i] = deadlines.Step{Key: stage.Key, Days: stage.Days, Person: stage.Person, After: stage.After}
	}

	return list
}

// schedule puts the stages in time from today. They were checked when they were
// saved, so there is always one. It is empty while nothing was estimated.
func schedule(today date.Date, stages []models.MeetingStage) deadlines.Schedule {
	plan, err := deadlines.Plan(today, steps(stages))
	if err != nil {
		return deadlines.Schedule{Start: deadlines.NextWorkday(today), End: deadlines.NextWorkday(today)}
	}

	return plan
}

// smaller is the stages of the smaller project, and whether there is one.
func smaller(state models.MeetingState) ([]models.MeetingStage, bool) {
	if state.Cut == nil {
		return nil, false
	}
	durations := map[string]models.MeetingDuration{}
	for _, stage := range state.Stages {
		if stage.Reduced != nil && *stage.Reduced < stage.Days {
			durations[stage.Key] = models.MeetingDuration{Days: *stage.Reduced}
		}
	}

	return withDurations(state.Stages, durations), len(durations) > 0
}

// withDurations returns the stages with the durations given. One of no days is
// taken out, and what waited for it waits for what it waited for.
func withDurations(stages []models.MeetingStage, durations map[string]models.MeetingDuration) []models.MeetingStage {
	list := make([]models.MeetingStage, 0, len(stages))
	waits := map[string][]string{}
	for _, stage := range stages {
		waits[stage.Key] = stage.After
	}
	gone := func(key string) bool {
		fixed, found := durations[key]

		return found && fixed.Days == 0
	}
	var behind func(after []string) []string
	behind = func(after []string) []string {
		kept := []string{}
		for _, key := range after {
			if gone(key) {
				kept = append(kept, behind(waits[key])...)
			} else {
				kept = append(kept, key)
			}
		}
		slices.Sort(kept)

		return slices.Compact(kept)
	}
	for _, stage := range stages {
		if gone(stage.Key) {
			continue
		}
		stage.After = behind(stage.After)
		if fixed, found := durations[stage.Key]; found {
			stage.Days = fixed.Days
			// It was already reduced, or a person decided how long it takes.
			stage.Reduced = nil
		}
		list = append(list, stage)
	}

	return list
}

// short reports whether the day the person named does not leave enough time.
func short(today date.Date, state models.MeetingState) bool {
	deadline := state.Deadline

	return deadline != nil && deadline.Firm && len(state.Stages) > 0 && !schedule(today, state.Stages).Fits(deadline.Date)
}

// way is a way out of a day that does not fit.
type way struct {
	stages []models.MeetingStage
	day    date.Date
}

// ways returns only the ways out that do fit, worked out now.
func ways(today date.Date, state models.MeetingState) map[string]way {
	found := map[string]way{
		models.WayMove: {stages: state.Stages, day: schedule(today, state.Stages).End},
	}
	if stages, possible := smaller(state); possible && len(stages) > 0 {
		if schedule(today, stages).Fits(state.Deadline.Date) {
			found[models.WayCut] = way{stages: stages, day: state.Deadline.Date}
		}
	}

	return found
}

// take applies a way out, decided in the turn of that position.
func take(state models.MeetingState, chosen string, out way, position int) models.MeetingState {
	deadline := *state.Deadline
	deadline.Date, deadline.Firm, deadline.Decided, deadline.Turn = out.day, true, true, position
	state.Deadline = &deadline
	if chosen == models.WayCut {
		fixed := maps.Clone(state.Fixed)
		if fixed == nil {
			fixed = map[string]models.MeetingDuration{}
		}
		for _, stage := range state.Stages {
			if stage.Reduced != nil && *stage.Reduced < stage.Days {
				fixed[stage.Key] = models.MeetingDuration{Days: *stage.Reduced, Turn: position}
			}
		}
		state.Fixed, state.Stages, state.Cut = fixed, out.stages, nil
	}

	return state
}

// chain is what waits for each other up to the end, which is what decides it. Each
// one is followed by what was waiting for it the most.
func chain(plan deadlines.Schedule) []deadlines.Slot {
	var line []deadlines.Slot
	for {
		best := -1
		for i, slot := range plan.Slots {
			if len(line) == 0 {
				if slot.End == plan.End && (best < 0 || slot.Critical && !plan.Slots[best].Critical) {
					best = i
				}

				continue
			}
			next := line[0]
			holds := slices.Contains(next.After, slot.Key) || slot.Person != 0 && slot.Person == next.Person
			if holds && slot.End.Before(next.Start) && (best < 0 || slot.End.After(plan.Slots[best].End)) {
				best = i
			}
		}
		if best < 0 {
			return line
		}
		line = slices.Insert(line, 0, plan.Slots[best])
	}
}

func workdayBefore(day date.Date) date.Date {
	day = day.AddDays(-1)
	for !deadlines.Workday(day) {
		day = day.AddDays(-1)
	}

	return day
}
