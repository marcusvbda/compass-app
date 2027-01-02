package meetings

import (
	"context"
	"slices"

	"go.laravel.com/date"
	"go.laravel.com/lang"

	"app/aiwork"
	"app/deadlines"
	"app/models"
)

// PlanView is the plan on the screen: what was proposed, or the plan as it stands.
// Every date in it was worked out now.
type PlanView struct {
	ID int64 `json:"id"`
	// Seal goes back with the approval.
	Seal   string `json:"seal"`
	Speech string `json:"speech"`
	// Label is what happens on the deadline.
	Label    string    `json:"label"`
	Start    date.Date `json:"start"`
	End      date.Date `json:"end"`
	Deadline date.Date `json:"deadline"`
	// Slack is the workdays between the end of the work and the deadline.
	Slack int `json:"slack"`
	// Heaviest is the title of the longest of the tasks that cannot slip.
	Heaviest string          `json:"heaviest"`
	People   []PlanPerson    `json:"people"`
	Tasks    []PlanTaskView  `json:"tasks"`
	Path     []string        `json:"path"`
	Closed   []ClosedView    `json:"closed"`
	Absences []AbsenceView   `json:"absences"`
	Dropped  []DroppedView   `json:"dropped"`
	Change   *PlanChangeView `json:"change"`
	// Late is the decision over a plan that does not fit its day. With it, the plan
	// is not shown.
	Late *TurnView `json:"late"`
	// Kept is whether there is a plan to go back to.
	Kept bool `json:"kept"`
}

// PlanPerson is someone with work in the plan. The one of nobody has no id.
type PlanPerson struct {
	ID          int64   `json:"id"`
	Name        string  `json:"name"`
	You         bool    `json:"you"`
	Position    string  `json:"position"`
	AvatarColor *string `json:"avatarColor"`
	AvatarURL   *string `json:"avatarUrl"`
}

// Stretch is some days, both included.
type Stretch struct {
	Start date.Date `json:"start"`
	End   date.Date `json:"end"`
}

// PlanTaskView is a task in time.
type PlanTaskView struct {
	Key     string `json:"key"`
	Title   string `json:"title"`
	Details string `json:"details"`
	Person  int64  `json:"person"`
	Stretch
	Days     int  `json:"days"`
	Slack    int  `json:"slack"`
	Critical bool `json:"critical"`
	// Changed is a task that is not as it was in the plan before. Before is when it
	// was, if the days are what changed.
	Changed bool     `json:"changed"`
	Before  *Stretch `json:"before"`
}

// DroppedView is a task that a change takes out.
type DroppedView struct {
	Key    string `json:"key"`
	Title  string `json:"title"`
	Person int64  `json:"person"`
	Stretch
}

// ClosedView is workdays on which nobody works.
type ClosedView struct {
	Stretch
	Name string `json:"name"`
}

// AbsenceView is when someone is away.
type AbsenceView struct {
	Person int64  `json:"person"`
	Reason string `json:"reason"`
	New    bool   `json:"new"`
	Stretch
}

// PlanChangeView is a change being worked out, or waiting for the person.
type PlanChangeView struct {
	Status  models.PlanStatus `json:"status"`
	Failure string            `json:"failure,omitempty"`
	Request SaidView          `json:"request"`
}

// plan describes the plan for the page, or returns nil while there is none.
func (d display) plan(ctx context.Context, plans versions) *PlanView {
	shown := plans.shown()
	if shown == nil {
		return nil
	}
	content := standing(shown.Content.V, d.team)
	plan := timed(d.today, content)
	view := &PlanView{
		ID: shown.ID, Seal: seal(content, plan), Speech: content.Speech, Label: content.Label, Start: plan.Start, End: plan.End,
		Deadline: content.Deadline, Slack: max(deadlines.Workdays(plan.Start, content.Deadline)-plan.Days, 0),
		Tasks: make([]PlanTaskView, len(content.Tasks)), Path: []string{}, Dropped: []DroppedView{}, Absences: []AbsenceView{},
		Kept: plans.accepted() != nil,
	}
	heaviest := 0
	for i, slot := range plan.Slots {
		task := content.Tasks[i]
		view.Tasks[i] = PlanTaskView{
			Key: task.Key, Title: task.Title, Details: task.Details, Person: task.Person,
			Stretch: Stretch{Start: slot.Start, End: slot.End}, Days: slot.Days, Slack: slot.Slack, Critical: slot.Critical,
		}
		if slot.Critical && slot.Days > heaviest {
			view.Heaviest, heaviest = task.Title, slot.Days
		}
	}
	for _, slot := range chain(plan) {
		view.Path = append(view.Path, slot.Key)
	}

	open := plans.open()
	if open != nil {
		view.Change = &PlanChangeView{Status: open.Status, Request: SaidView{Text: open.Request, Spoken: open.Spoken}}
		if open.Failure != nil {
			view.Change.Failure = *open.Failure
		}
		if overdue(ctx, *open) {
			view.Change.Status, view.Change.Failure = models.PlanFailed, string(aiwork.TimedOut)
		}
	}
	before := models.PlanContent{}
	if accepted := plans.accepted(); accepted != nil {
		before = standing(accepted.Content.V, d.team)
		if accepted.ID != shown.ID {
			view.compare(d.today, before)
		}
	}
	for _, absence := range content.Absences {
		view.Absences = append(view.Absences, AbsenceView{
			Person: absence.Person, Reason: absence.Reason, Stretch: Stretch{Start: absence.From, End: absence.To},
			New: view.Change != nil && !slices.Contains(before.Absences, absence),
		})
	}
	last := content.Deadline
	if plan.End.After(last) {
		last = plan.End
	}
	view.Closed = closed(ctx, plan.Start, last)
	view.People = d.working(view)
	if !plan.Fits(content.Deadline) {
		view.Late = lateTurn(ctx, d.today, content)
	}

	return view
}

// compare marks what is not as in the plan before.
func (v *PlanView) compare(today date.Date, before models.PlanContent) {
	old := timed(today, before)
	for i := range v.Tasks {
		task := &v.Tasks[i]
		at := slices.IndexFunc(before.Tasks, func(other models.PlanTask) bool { return other.Key == task.Key })
		if at < 0 {
			task.Changed = true

			continue
		}
		was := Stretch{Start: old.Slots[at].Start, End: old.Slots[at].End}
		if was != task.Stretch {
			task.Before = &was
		}
		task.Changed = was != task.Stretch || before.Tasks[at].Person != task.Person || before.Tasks[at].Title != task.Title
	}
	for i, task := range before.Tasks {
		if !slices.ContainsFunc(v.Tasks, func(other PlanTaskView) bool { return other.Key == task.Key }) {
			v.Dropped = append(v.Dropped, DroppedView{
				Key: task.Key, Title: task.Title, Person: task.Person,
				Stretch: Stretch{Start: old.Slots[i].Start, End: old.Slots[i].End},
			})
		}
	}
}

// working returns who the plan gives work to, in the order they start. Who has
// none left because of a change is there too.
func (d display) working(view *PlanView) []PlanPerson {
	first := map[int64]date.Date{}
	note := func(person int64, day date.Date) {
		if known, found := first[person]; !found || day.Before(known) {
			first[person] = day
		}
	}
	for _, task := range view.Tasks {
		note(task.Person, task.Start)
	}
	for _, task := range view.Dropped {
		note(task.Person, task.Start)
	}
	people := []PlanPerson{}
	for _, person := range d.team {
		if _, works := first[person.ID]; works {
			people = append(people, PlanPerson{
				ID: person.ID, Name: person.Name, You: person.ID == d.you, Position: person.Position,
				AvatarColor: person.AvatarColor, AvatarURL: person.AvatarURL,
			})
		}
	}
	slices.SortStableFunc(people, func(a, b PlanPerson) int { return first[b.ID].DaysUntil(first[a.ID]) })
	if _, works := first[0]; works {
		people = append(people, PlanPerson{})
	}

	return people
}

// closed returns the holidays that fall on weekdays, each with all its days.
func closed(ctx context.Context, from, to date.Date) []ClosedView {
	found, last := []ClosedView{}, deadlines.Holiday("")
	for day := from; !day.After(to); day = day.AddDays(1) {
		holiday := deadlines.HolidayOn(day)
		if holiday != "" && holiday == last {
			found[len(found)-1].End = day
		} else if holiday != "" && !weekend(day) {
			found = append(found, ClosedView{Stretch: Stretch{Start: day, End: day}, Name: lang.Get(ctx, "holiday."+string(holiday))})
		} else {
			holiday = ""
		}
		last = holiday
	}

	return found
}

func weekend(day date.Date) bool { return (day.Weekday()+6)%7 >= 5 }

// lateTurn is the decision over a plan that does not fit its day, in the shape of
// the meeting's own.
func lateTurn(ctx context.Context, today date.Date, content models.PlanContent) *TurnView {
	plan, out := timed(today, content), outlets(today, content)
	view := &ShortageView{
		Day: content.Deadline, Available: deadlines.Workdays(today, content.Deadline), Needed: plan.Days,
		Missing: plan.Missing(content.Deadline), Queue: []QueuedStage{}, Parallel: []string{}, Ways: []WayView{},
	}
	titles, free := map[string]string{}, plan.Start
	for _, task := range content.Tasks {
		titles[task.Key] = task.Title
	}
	queued := map[string]bool{}
	for _, slot := range chain(plan) {
		queued[slot.Key] = true
		// The person is away, or it may not start yet.
		if waiting := deadlines.Workdays(free, slot.Start) - 1; waiting > 0 {
			view.Queue = append(view.Queue, QueuedStage{Name: whyWait(ctx, content, slot, free), Days: waiting, Wait: true})
		}
		view.Queue = append(view.Queue, QueuedStage{Key: slot.Key, Name: titles[slot.Key], Days: slot.Days})
		free = slot.End.AddDays(1)
	}
	for _, task := range content.Tasks {
		if !queued[task.Key] {
			view.Parallel = append(view.Parallel, task.Title)
		}
	}
	question := "meeting.deadline.only_move"
	if smaller, possible := out[models.WayCut]; possible {
		question = "meeting.deadline.question"
		needed := timed(today, smaller).Days
		view.Ways = append(view.Ways, WayView{
			Way: models.WayCut, Title: content.Cut.Title, Consequence: content.Cut.Consequence, Submit: content.Cut.Submit,
			Day: content.Deadline, Needed: needed, Slack: max(view.Available-needed, 0),
		})
	}
	view.Ways = append(view.Ways, WayView{Way: models.WayMove, Consequence: content.MoveConsequence, Day: plan.End, Needed: plan.Days})

	return &TurnView{
		Kind: models.TurnDeadline, Topic: lang.Get(ctx, "meeting.deadline.topic"), Question: lang.Get(ctx, question), Shortage: view,
		Speech: lang.Get(ctx, "meeting.deadline.speech", "day", dayText(ctx, today, content.Deadline)),
	}
}

func whyWait(ctx context.Context, content models.PlanContent, slot deadlines.Slot, free date.Date) string {
	for _, absence := range content.Absences {
		if absence.Person == slot.Person && absence.From.Before(slot.Start) && !absence.To.Before(free) {
			return absence.Reason
		}
	}

	return lang.Get(ctx, "meeting.deadline.wait")
}

// durations is the tasks of a plan that does not fit. Each can be corrected.
func durations(content models.PlanContent) []StageView {
	stages := make([]StageView, len(content.Tasks))
	for i, task := range content.Tasks {
		stages[i] = StageView{Key: task.Key, Name: task.Title, Days: task.Days, Corrected: task.Fixed}
	}

	return stages
}

// lineTasks is how many tasks the line below the meeting has room for.
const lineTasks = 6

// lateLine is the way to the end of a plan that does not fit: the heaviest of what
// waits for each other.
func lateLine(today date.Date, content models.PlanContent) LineView {
	plan := timed(today, content)
	slots := chain(plan)
	longest := slices.Clone(slots)
	slices.SortStableFunc(longest, func(a, b deadlines.Slot) int { return b.Days - a.Days })
	longest = longest[:min(len(longest), lineTasks)]
	total := max(plan.Days, 1)
	place := func(day date.Date) float64 { return min(float64(deadlines.Workdays(today, day))/float64(total), 1) }
	view := LineView{
		Today: today, Milestones: []MilestoneView{}, Slack: new(deadlines.Workdays(today, content.Deadline) - plan.Days),
		End: &EndView{At: place(content.Deadline), Date: content.Deadline, Label: content.Label, Firm: true},
	}
	for _, slot := range slots {
		if !slices.ContainsFunc(longest, func(other deadlines.Slot) bool { return other.Key == slot.Key }) {
			continue
		}
		at := slices.IndexFunc(content.Tasks, func(task models.PlanTask) bool { return task.Key == slot.Key })
		milestone := MilestoneView{
			Key: slot.Key, Label: content.Tasks[at].Title, At: place(slot.End), Date: slot.End, Settled: true, Heaviest: slot.Key == longest[0].Key,
		}
		if slot.End.After(content.Deadline) {
			milestone.Late = deadlines.Workdays(content.Deadline.AddDays(1), slot.End)
		}
		view.Milestones = append(view.Milestones, milestone)
	}

	return view
}
