package deadlines_test

import (
	"errors"
	"fmt"
	"testing"

	"app/deadlines"
)

func plan(t *testing.T, start string, steps []deadlines.Step, absences ...deadlines.Absence) deadlines.Schedule {
	t.Helper()

	schedule, err := deadlines.Plan(day(t, start), steps, absences...)
	if err != nil {
		t.Fatal(err)
	}

	return schedule
}

// expect compares a slot written as "start end slack".
func expect(t *testing.T, schedule deadlines.Schedule, want map[string]string) {
	t.Helper()

	for _, slot := range schedule.Slots {
		got := fmt.Sprintf("%s %s %d", slot.Start, slot.End, slot.Slack)
		if got != want[slot.Key] {
			t.Errorf("%s = %s, want %s", slot.Key, got, want[slot.Key])
		}
		if slot.Critical != (slot.Slack == 0) {
			t.Errorf("%s: critical = %t with slack %d", slot.Key, slot.Critical, slot.Slack)
		}
	}
}

// chain is steps that wait for the one before.
func chain(days ...int) []deadlines.Step {
	steps := make([]deadlines.Step, len(days))
	for i, count := range days {
		steps[i] = deadlines.Step{Key: string(rune('a' + i)), Days: count}
		if i > 0 {
			steps[i].After = []string{steps[i-1].Key}
		}
	}

	return steps
}

func TestAQueueOfStepsSaysHowMuchIsMissing(t *testing.T) {
	schedule := plan(t, "2027-01-04", chain(5, 10, 5, 2, 14, 2))

	if schedule.Days != 38 || schedule.End != day(t, "2027-02-26") {
		t.Fatalf("days = %d, end = %s", schedule.Days, schedule.End)
	}
	if schedule.Fits(day(t, "2027-02-05")) || schedule.Missing(day(t, "2027-02-05")) != 13 {
		t.Errorf("missing = %d", schedule.Missing(day(t, "2027-02-05")))
	}
	if !schedule.Fits(day(t, "2027-02-26")) || schedule.Missing(day(t, "2027-02-26")) != 0 {
		t.Error("the first date that fits does not")
	}
	for _, slot := range schedule.Slots {
		if !slot.Critical {
			t.Errorf("%s has slack in a queue", slot.Key)
		}
	}
}

func TestTwoPathsHaveOneThatCannotSlip(t *testing.T) {
	expect(t, plan(t, "2027-01-04", []deadlines.Step{
		{Key: "photos", Days: 5, Person: 1},
		{Key: "texts", Days: 2, Person: 2},
		{Key: "page", Days: 3, Person: 3, After: []string{"photos", "texts", "texts"}},
	}), map[string]string{
		"photos": "2027-01-04 2027-01-08 0",
		"texts":  "2027-01-04 2027-01-05 3",
		"page":   "2027-01-11 2027-01-13 0",
	})
}

func TestAPersonDoesOneStepAtATime(t *testing.T) {
	// Nothing makes one wait for the other but the person.
	expect(t, plan(t, "2027-01-04", []deadlines.Step{
		{Key: "short", Days: 1, Person: 1},
		{Key: "long", Days: 4, Person: 1},
		{Key: "after", Days: 3, Person: 2, After: []string{"long"}},
	}), map[string]string{
		// The longest chain goes first.
		"long":  "2027-01-04 2027-01-07 0",
		"after": "2027-01-08 2027-01-12 0",
		"short": "2027-01-08 2027-01-08 2",
	})
	// Without a person, they happen together.
	if free := plan(t, "2027-01-04", []deadlines.Step{{Key: "a", Days: 3}, {Key: "b", Days: 3}}); free.Days != 3 {
		t.Errorf("days = %d", free.Days)
	}
}

func TestAStepFillsAGapOfItsPerson(t *testing.T) {
	schedule := plan(t, "2027-01-04", []deadlines.Step{
		{Key: "first", Days: 3, Person: 2},
		{Key: "waits", Days: 4, Person: 1, After: []string{"first"}},
		{Key: "fills", Days: 2, Person: 1},
	})

	if schedule.Days != 7 || schedule.Slots[2].Start != day(t, "2027-01-04") {
		t.Errorf("schedule = %+v", schedule)
	}
}

func TestTheWorkGoesAroundAnAbsence(t *testing.T) {
	away := deadlines.Absence{Person: 1, From: day(t, "2027-01-06"), To: day(t, "2027-01-12")}
	expect(t, plan(t, "2027-01-04", []deadlines.Step{
		{Key: "long", Days: 3, Person: 1},
		{Key: "other", Days: 9, Person: 2},
		{Key: "before", Days: 2, Person: 1},
	}, away), map[string]string{
		// Three days do not fit before the absence, and two do.
		"before": "2027-01-04 2027-01-05 0",
		"long":   "2027-01-13 2027-01-15 0",
		"other":  "2027-01-04 2027-01-14 1",
	})
	// Of someone else, or written backwards, it changes nothing.
	for _, absence := range []deadlines.Absence{
		{Person: 2, From: away.From, To: away.To}, {Person: 1, From: away.To, To: away.From},
	} {
		if schedule := plan(t, "2027-01-04", []deadlines.Step{{Key: "a", Days: 3, Person: 1}}, absence); schedule.Days != 3 {
			t.Errorf("days = %d with %+v", schedule.Days, absence)
		}
	}
}

func TestAPlanStartsOnAWorkday(t *testing.T) {
	schedule := plan(t, "2027-02-06", chain(1))

	if schedule.Start != day(t, "2027-02-10") || schedule.End != schedule.Start {
		t.Errorf("schedule = %+v", schedule)
	}
	if empty := plan(t, "2027-02-06", nil); empty.Days != 0 || empty.End != day(t, "2027-02-10") {
		t.Errorf("empty = %+v", empty)
	}
}

func TestWhatCannotBePlanned(t *testing.T) {
	many := make([]deadlines.Step, deadlines.MaxSteps+1)
	for name, test := range map[string]struct {
		steps []deadlines.Step
		want  error
	}{
		"a circle": {[]deadlines.Step{
			{Key: "a", Days: 1, After: []string{"b"}}, {Key: "b", Days: 1, After: []string{"a"}},
		}, deadlines.ErrCycle},
		"itself":   {[]deadlines.Step{{Key: "a", Days: 1, After: []string{"a"}}}, deadlines.ErrCycle},
		"unknown":  {[]deadlines.Step{{Key: "a", Days: 1, After: []string{"z"}}}, deadlines.ErrUnknownStep},
		"repeated": {[]deadlines.Step{{Key: "a", Days: 1}, {Key: "a", Days: 1}}, deadlines.ErrRepeatedStep},
		"no time":  {[]deadlines.Step{{Key: "a"}}, deadlines.ErrDuration},
		"too long": {[]deadlines.Step{{Key: "a", Days: deadlines.MaxDays + 1}}, deadlines.ErrDuration},
		"too many": {many, deadlines.ErrTooManySteps},
	} {
		if _, err := deadlines.Plan(day(t, "2027-01-04"), test.steps); !errors.Is(err, test.want) {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestAStepWaitsForItsDay(t *testing.T) {
	expect(t, plan(t, "2027-01-04", []deadlines.Step{
		{Key: "delivery", Days: 2, NotBefore: day(t, "2027-01-09")},
		{Key: "open", Days: 1, After: []string{"delivery"}},
		{Key: "paint", Days: 3},
	}), map[string]string{
		// The ninth is a Saturday.
		"delivery": "2027-01-11 2027-01-12 0",
		"open":     "2027-01-13 2027-01-13 0",
		"paint":    "2027-01-04 2027-01-06 5",
	})
}
