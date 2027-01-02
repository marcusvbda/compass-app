package deadlines

import (
	"errors"
	"fmt"
	"slices"

	"go.laravel.com/date"
)

var (
	// ErrCycle reports steps that wait for each other.
	ErrCycle = errors.New("the steps depend on each other in a circle")
	// ErrUnknownStep reports a dependency on a step that is not there.
	ErrUnknownStep = errors.New("a step depends on one that does not exist")
	// ErrRepeatedStep reports two steps of one key.
	ErrRepeatedStep = errors.New("two steps have the same key")
	// ErrDuration reports a duration outside 1 to [MaxDays].
	ErrDuration = errors.New("a step lasts less than a day or too long")
	// ErrTooManySteps reports more than [MaxSteps].
	ErrTooManySteps = errors.New("there are too many steps")
)

// The limits that keep the arithmetic small, whatever a model proposes.
const (
	MaxSteps = 100
	MaxDays  = 260
)

// Step is a piece of work and what it waits for.
type Step struct {
	Key string
	// Days is how many workdays it takes.
	Days int
	// Person does one step at a time. Zero is nobody yet, who waits for nobody.
	Person int64
	After  []string
	// NotBefore is a day it cannot start before. Zero is any day.
	NotBefore date.Date
}

// Absence is a stretch in which a person starts and does nothing, both days
// included.
type Absence struct {
	Person   int64
	From, To date.Date
}

// Slot is when a step happens.
type Slot struct {
	Step
	Start, End date.Date
	// Slack is how many workdays it may slip without moving the end.
	Slack int
	// Critical is a step with no slack.
	Critical bool
}

// Schedule is the steps in time, in the order they were given.
type Schedule struct {
	Slots      []Slot
	Start, End date.Date
	// Days is how many workdays there are from the start to the end.
	Days int
}

// Fits reports whether everything ends by the deadline.
func (s Schedule) Fits(deadline date.Date) bool { return !s.End.After(deadline) }

// Missing is how many workdays the deadline is short of, or 0 when it fits.
func (s Schedule) Missing(deadline date.Date) int {
	if s.Fits(deadline) {
		return 0
	}

	return s.Days - Workdays(s.Start, deadline)
}

// Plan puts the steps in time from the first workday on. A step starts when what
// it waits for has ended and its person is free. The end is the first date that
// fits them all.
//
// Giving people one step at a time in the best order is a hard problem. Two rules
// are tried, and the one that ends first is kept: the step with the most work
// behind it goes first, or the order the steps were given in.
func Plan(start date.Date, steps []Step, absences ...Absence) (Schedule, error) {
	graph, err := newGraph(steps)
	if err != nil {
		return Schedule{}, err
	}
	start = NextWorkday(start)
	if len(steps) == 0 {
		return Schedule{Start: start, End: start}, nil
	}
	away := newCalendar(start, absences)

	tail := graph.tails()
	best := graph.place(away, func(a, b int) bool {
		if tail[a] != tail[b] {
			return tail[a] > tail[b]
		}

		return a < b
	})
	if other := graph.place(away, func(a, b int) bool { return a < b }); other.length() < best.length() {
		best = other
	}

	return best.schedule(away), nil
}

// graph is the steps by position, with who waits for whom.
type graph struct {
	steps         []Step
	before, after [][]int
	// order has every step behind what it waits for.
	order []int
}

func newGraph(steps []Step) (*graph, error) {
	if len(steps) > MaxSteps {
		return nil, ErrTooManySteps
	}
	position := make(map[string]int, len(steps))
	for i, step := range steps {
		if _, repeated := position[step.Key]; repeated {
			return nil, fmt.Errorf("%w: %q", ErrRepeatedStep, step.Key)
		}
		if step.Days < 1 || step.Days > MaxDays {
			return nil, fmt.Errorf("%w: %q", ErrDuration, step.Key)
		}
		position[step.Key] = i
	}

	g := &graph{steps: steps, before: make([][]int, len(steps)), after: make([][]int, len(steps))}
	waiting := make([]int, len(steps))
	for i, step := range steps {
		for _, key := range slices.Compact(slices.Sorted(slices.Values(step.After))) {
			other, found := position[key]
			if !found {
				return nil, fmt.Errorf("%w: %q", ErrUnknownStep, key)
			}
			g.before[i] = append(g.before[i], other)
			g.after[other] = append(g.after[other], i)
			waiting[i]++
		}
	}

	for i, count := range waiting {
		if count == 0 {
			g.order = append(g.order, i)
		}
	}
	for at := 0; at < len(g.order); at++ {
		for _, next := range g.after[g.order[at]] {
			if waiting[next]--; waiting[next] == 0 {
				g.order = append(g.order, next)
			}
		}
	}
	if len(g.order) < len(steps) {
		return nil, ErrCycle
	}

	return g, nil
}

// tails returns, for each step, the work of the longest chain it begins.
func (g *graph) tails() []int {
	tails := make([]int, len(g.steps))
	for _, i := range slices.Backward(g.order) {
		for _, next := range g.after[i] {
			tails[i] = max(tails[i], tails[next])
		}
		tails[i] += g.steps[i].Days
	}

	return tails
}

// placement is when each step starts, in workdays from the first one.
type placement struct {
	*graph
	starts []int
}

func (p placement) end(i int) int { return p.starts[i] + p.steps[i].Days }

func (p placement) length() int {
	length := 0
	for i := range p.steps {
		length = max(length, p.end(i))
	}

	return length
}

// place gives each step the first moment in which it fits, taking first, among
// those that wait for nothing unplaced, the one that goes ahead of the others.
func (g *graph) place(away *calendar, ahead func(a, b int) bool) placement {
	p := placement{graph: g, starts: make([]int, len(g.steps))}
	placed := make([]bool, len(g.steps))
	busy := map[int64][]int{}

	for range g.steps {
		next := -1
		for i := range g.steps {
			ready := !placed[i] && !slices.ContainsFunc(g.before[i], func(other int) bool { return !placed[other] })
			if ready && (next < 0 || ahead(i, next)) {
				next = i
			}
		}

		step := g.steps[next]
		at := away.from(step.NotBefore)
		for _, other := range g.before[next] {
			at = max(at, p.end(other))
		}
		for moved := true; moved; {
			moved = false
			if until := away.free(step.Person, at, step.Days); until != at {
				at, moved = until, true
			}
			for _, other := range busy[step.Person] {
				if at < p.end(other) && p.starts[other] < at+step.Days {
					at, moved = p.end(other), true
				}
			}
		}
		p.starts[next], placed[next] = at, true
		if step.Person != 0 {
			busy[step.Person] = append(busy[step.Person], next)
		}
	}

	return p
}

// schedule works out the slack: how late each step may start with everything
// after it, and the next step of the same person, still on time.
func (p placement) schedule(away *calendar) Schedule {
	length := p.length()
	order := make([]int, len(p.steps))
	for i := range order {
		order[i] = i
	}
	slices.SortStableFunc(order, func(a, b int) int { return p.starts[b] - p.starts[a] })

	latest := make([]int, len(p.steps))
	following := map[int64]int{}
	for _, i := range order {
		step, limit := p.steps[i], length
		for _, next := range p.after[i] {
			limit = min(limit, latest[next])
		}
		if next, found := following[step.Person]; found {
			limit = min(limit, latest[next])
		}
		latest[i] = away.lastFree(step.Person, p.starts[i], limit-step.Days, step.Days)
		if step.Person != 0 {
			following[step.Person] = i
		}
	}

	result := Schedule{
		Slots: make([]Slot, len(p.steps)), Start: away.day(0), End: away.day(length - 1), Days: length,
	}
	for i, step := range p.steps {
		slack := latest[i] - p.starts[i]
		result.Slots[i] = Slot{
			Step: step, Start: away.day(p.starts[i]), End: away.day(p.end(i) - 1), Slack: slack, Critical: slack == 0,
		}
	}

	return result
}

// calendar numbers the workdays from the first one, and knows who is away.
type calendar struct {
	days []date.Date
	away map[int64][]Absence
}

func newCalendar(start date.Date, absences []Absence) *calendar {
	c := &calendar{days: []date.Date{start}, away: map[int64][]Absence{}}
	for _, absence := range absences {
		if absence.Person != 0 && !absence.To.Before(absence.From) {
			c.away[absence.Person] = append(c.away[absence.Person], absence)
		}
	}

	return c
}

func (c *calendar) day(index int) date.Date {
	for len(c.days) <= index {
		c.days = append(c.days, NextWorkday(c.days[len(c.days)-1].AddDays(1)))
	}

	return c.days[index]
}

// from returns the first moment that is not before a day.
func (c *calendar) from(day date.Date) int {
	at := 0
	for c.day(at).Before(day) {
		at++
	}

	return at
}

// free returns the first moment from `at` in which the person is there for the
// whole of the work.
func (c *calendar) free(person int64, at, days int) int {
	for moved := true; moved; {
		moved = false
		for _, absence := range c.away[person] {
			for !absence.To.Before(c.day(at)) && !absence.From.After(c.day(at+days-1)) {
				at, moved = at+1, true
			}
		}
	}

	return at
}

// lastFree returns the last moment up to `latest` in which the person is there
// for the whole of the work. `at` is one.
func (c *calendar) lastFree(person int64, at, latest, days int) int {
	for latest > at && c.free(person, latest, days) != latest {
		latest--
	}

	return latest
}
