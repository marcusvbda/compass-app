package meetings

import (
	"context"
	"slices"

	"go.laravel.com/date"

	"app/aiwork"
	"app/deadlines"
	"app/models"
	"app/projects"
	"app/workspaces"
)

// View is a meeting as its page shows it. Every number of days in it was worked
// out now, from today.
type View struct {
	ID      int64                `json:"id"`
	Status  models.MeetingStatus `json:"status"`
	Failure string               `json:"failure,omitempty"`
	Round   int                  `json:"round"`
	Title   string               `json:"title"`
	Goal    GoalView             `json:"goal"`
	// Turn is what the person has to answer, or nil while the maestro thinks.
	Turn *TurnView `json:"turn"`
	// Sent is what the person said last, while it is on its way or when it changed
	// the subject.
	Sent *SaidView `json:"sent"`
	// Topics is the subjects already answered, and the current one.
	Topics   []TopicView   `json:"topics"`
	Facts    []FactView    `json:"facts"`
	Line     LineView      `json:"line"`
	Stages   []StageView   `json:"stages"`
	Revision *RevisionView `json:"revision"`
	// Planning is whether the questions are over, and Plan what came of them. It is
	// nil while the maestro works the first one out.
	Planning bool      `json:"planning"`
	Plan     *PlanView `json:"plan"`
	// Project is what the meeting became, or zero.
	Project int64 `json:"project"`
}

// GoalView is the person's sentence, and what was understood of it.
type GoalView struct {
	Text       string   `json:"text"`
	Understood []string `json:"understood"`
	Unclear    string   `json:"unclear"`
}

// SaidView is something the person said.
type SaidView struct {
	Text   string `json:"text"`
	Spoken bool   `json:"spoken"`
}

// TopicView is a subject of the meeting, and the way back to it.
type TopicView struct {
	Label   string `json:"label"`
	Current bool   `json:"current"`
	// Turn is the question again, for who goes back. It is nil for the current one.
	Turn   *TurnView          `json:"turn,omitempty"`
	Answer *SaidView          `json:"answer,omitempty"`
	Value  models.AnswerValue `json:"value"`
}

// FactView is a fact in the strip below.
type FactView struct {
	Key   string                  `json:"key"`
	Text  string                  `json:"text"`
	State models.MeetingFactState `json:"state"`
	New   bool                    `json:"new"`
	// TurnID is where it can be changed, or zero for the goal.
	TurnID int64 `json:"turnId"`
	// Deciding is an open fact that the current question is about.
	Deciding bool `json:"deciding"`
}

// TurnView is a question, with what its control needs.
type TurnView struct {
	ID           int64              `json:"id"`
	Kind         models.TurnKind    `json:"kind"`
	Topic        string             `json:"topic"`
	Speech       string             `json:"speech"`
	Question     string             `json:"question"`
	OpenQuestion string             `json:"openQuestion"`
	Submit       string             `json:"submit"`
	Number       *models.TurnAmount `json:"number,omitempty"`
	Options      []OptionView       `json:"options,omitempty"`
	Split        *models.TurnHalves `json:"split,omitempty"`
	Calendar     *CalendarView      `json:"calendar,omitempty"`
	People       []PersonView       `json:"people,omitempty"`
	Suggested    int64              `json:"suggested,omitempty"`
	Shortage     *ShortageView      `json:"shortage,omitempty"`
	Summary      []SummaryLine      `json:"summary,omitempty"`
}

// OptionView is one way to go.
type OptionView struct {
	Label       string             `json:"label"`
	Consequence string             `json:"consequence"`
	Amount      *models.TurnAmount `json:"amount,omitempty"`
	Measure     string             `json:"measure,omitempty"`
	Goal        string             `json:"goal,omitempty"`
	GoalUnknown string             `json:"goalUnknown,omitempty"`
	Routine     bool               `json:"routine,omitempty"`
}

// DayState is whether the project can end on a day.
type DayState string

const (
	DayFits DayState = "fits"
	// DayCut fits only the smaller project.
	DayCut DayState = "cut"
	DayNo  DayState = "no"
	// DayOff is not a workday.
	DayOff DayState = "off"
)

// DayView is a day of the calendar.
type DayView struct {
	Date  date.Date `json:"date"`
	State DayState  `json:"state"`
	// Workdays is how many there are until it, and Slack how many would be left.
	// Slack is nil while nothing was estimated.
	Workdays int  `json:"workdays"`
	Slack    *int `json:"slack"`
}

// CalendarView is the days on which the project may end.
type CalendarView struct {
	Days      []DayView `json:"days"`
	Suggested date.Date `json:"suggested"`
	// Tight is the stage that weighs the most among those that cannot slip.
	Tight string `json:"tight"`
}

// PersonView is someone who can be given work. Nothing about them is supposed.
type PersonView struct {
	ID               int64   `json:"id"`
	Name             string  `json:"name"`
	You              bool    `json:"you"`
	Position         string  `json:"position"`
	Responsibilities string  `json:"responsibilities"`
	AvatarColor      *string `json:"avatarColor"`
	AvatarURL        *string `json:"avatarUrl"`
	OpenTasks        int     `json:"openTasks"`
	// NextDue is the day the first of them ends, or nil.
	NextDue *date.Date `json:"nextDue"`
}

// ShortageView is the count over a day that does not fit.
type ShortageView struct {
	Day       date.Date `json:"day"`
	Available int       `json:"available"`
	Needed    int       `json:"needed"`
	Missing   int       `json:"missing"`
	// Queue is what waits for each other, and Parallel what runs beside it.
	Queue    []QueuedStage `json:"queue"`
	Parallel []string      `json:"parallel"`
	Ways     []WayView     `json:"ways"`
}

// QueuedStage is a stage of the queue.
type QueuedStage struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	Days int    `json:"days"`
	// Wait is time in which nothing of the queue is done.
	Wait bool `json:"wait,omitempty"`
}

// WayView is a way out that fits.
type WayView struct {
	Way string `json:"way"`
	// Title, Consequence, and Submit are empty where the screen has words of its own.
	Title       string    `json:"title"`
	Consequence string    `json:"consequence"`
	Submit      string    `json:"submit"`
	Day         date.Date `json:"day"`
	Needed      int       `json:"needed"`
	Slack       int       `json:"slack"`
}

// SummaryLine is a line of the closing, which can be changed where it is.
type SummaryLine struct {
	Label  string    `json:"label"`
	Text   string    `json:"text"`
	Date   date.Date `json:"date,omitzero"`
	TurnID int64     `json:"turnId"`
}

// StageView is a stage whose duration can be corrected.
type StageView struct {
	Key       string `json:"key"`
	Name      string `json:"name"`
	Days      int    `json:"days"`
	Corrected bool   `json:"corrected"`
}

// LineView is the way from today to the end. Places go from 0 to 1.
type LineView struct {
	Today      date.Date       `json:"today"`
	Milestones []MilestoneView `json:"milestones"`
	End        *EndView        `json:"end"`
	// Lit is how far everything is settled.
	Lit float64 `json:"lit"`
	// Slack is the workdays to spare, or nil while it cannot be known.
	Slack *int `json:"slack"`
}

// MilestoneView is a state the project will reach.
type MilestoneView struct {
	Key     string    `json:"key"`
	Label   string    `json:"label"`
	At      float64   `json:"at"`
	Date    date.Date `json:"date"`
	Path    string    `json:"path"`
	Settled bool      `json:"settled"`
	// Late is how many workdays it is after the end.
	Late int `json:"late"`
	// Heaviest is the longest of the stages that cannot slip.
	Heaviest bool `json:"heaviest"`
}

// EndView is the end of the project, as far as it is known.
type EndView struct {
	At    float64   `json:"at"`
	Date  date.Date `json:"date,omitzero"`
	Said  string    `json:"said"`
	Label string    `json:"label"`
	Firm  bool      `json:"firm"`
}

// RevisionView is what a change would do.
type RevisionView struct {
	ID       int64                 `json:"id"`
	Status   models.RevisionStatus `json:"status"`
	Failure  string                `json:"failure,omitempty"`
	TurnID   int64                 `json:"turnId"`
	Answer   SaidView              `json:"answer"`
	Value    models.AnswerValue    `json:"value"`
	Speech   string                `json:"speech"`
	Question string                `json:"question"`
	Later    []LaterView           `json:"later"`
	// CurrentHolds is whether the meeting goes back to the question it was at.
	CurrentHolds bool       `json:"currentHolds"`
	Facts        []FactView `json:"facts"`
	Line         *LineView  `json:"line"`
	// Short is a change after which the day does not fit anymore.
	Short bool `json:"short"`
}

// LaterView is what becomes of a later answer.
type LaterView struct {
	TurnID int64           `json:"turnId"`
	Topic  string          `json:"topic"`
	Kind   models.TurnKind `json:"kind"`
	Text   string          `json:"text"`
	Keeps  bool            `json:"keeps"`
	Note   string          `json:"note"`
}

// Show returns the meeting for its page.
func (s *Service) Show(ctx context.Context, by workspaces.Membership, meetingID int64) (View, error) {
	t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, false)
	if err != nil {
		return View{}, err
	}
	team, err := workspaces.Assignable(ctx, by.WorkspaceID)
	if err != nil {
		return View{}, err
	}
	you, err := workspaces.MemberOf(ctx, by)
	if err != nil {
		return View{}, err
	}
	revision, err := opened(ctx, t.meeting)
	if err != nil {
		return View{}, err
	}

	loads, err := projects.Workload(ctx, by.WorkspaceID)
	if err != nil {
		return View{}, err
	}

	d := display{talk: t, team: team, you: you, loads: loads}
	state := t.meeting.State.V
	view := View{
		ID: t.meeting.ID, Status: t.meeting.Status, Round: t.meeting.Round, Title: t.meeting.Title,
		Goal:  GoalView{Text: t.meeting.Goal, Understood: list(state.Understood), Unclear: state.Unclear},
		Sent:  t.sent(),
		Facts: d.facts(state.Facts), Line: line(t.today, state), Topics: d.topics(), Stages: []StageView{},
	}
	if t.meeting.Failure != nil {
		view.Failure = *t.meeting.Failure
	}
	if t.lost(ctx) {
		view.Status, view.Failure = models.MeetingFailed, string(aiwork.TimedOut)
	}
	if turn := t.current(); turn != nil && view.Status == models.MeetingAsking {
		view.Turn = d.turn(*turn)
	}
	for _, stage := range state.Stages {
		_, corrected := state.Fixed[stage.Key]
		view.Stages = append(view.Stages, StageView{Key: stage.Key, Name: stage.Name, Days: stage.Days, Corrected: corrected})
	}
	if revision != nil {
		view.Revision = d.revision(ctx, *revision)
	}

	return d.planned(ctx, view)
}

// planned adds the plan to a meeting whose questions are over.
func (d display) planned(ctx context.Context, view View) (View, error) {
	switch d.meeting.Status {
	case models.MeetingAsking, models.MeetingRejected:
		return view, nil
	case models.MeetingApproved:
		var err error
		view.Project, err = projects.MadeFrom(ctx, d.meeting.WorkspaceID, d.meeting.ID)

		return view, err
	}
	plans, err := d.plans(ctx)
	if err != nil {
		return view, err
	}
	view.Planning = plans.accepted() != nil || plans.open() != nil
	if d.meeting.Status != models.MeetingPlanned {
		return view, nil
	}
	view.Sent = nil
	if view.Plan = d.plan(ctx, plans); view.Plan != nil && view.Plan.Late != nil {
		content := standing(plans.shown().Content.V, d.team)
		view.Stages, view.Line = durations(content), lateLine(d.today, content)
	}

	return view, nil
}

// sent is the last thing the person said, when it is worth showing.
func (t talk) sent() *SaidView {
	var last *models.MeetingAnswer
	for _, turn := range t.live() {
		if answer := t.answers[turn.ID]; answer != nil {
			last = answer
		}
	}
	thinking := t.meeting.Status != models.MeetingAsking
	if last == nil {
		if thinking {
			return &SaidView{Text: t.meeting.Goal}
		}

		return nil
	}
	// A choice speaks for itself once the next question is there. What they wrote
	// may have changed the subject.
	if thinking || last.Value.V == (models.AnswerValue{}) {
		return &SaidView{Text: last.Text, Spoken: last.Spoken}
	}

	return nil
}

// display builds what the page shows of a talk.
type display struct {
	talk
	team []workspaces.Person
	you  int64
	// loads is what each member already has to do.
	loads map[int64]projects.Load
}

func (d display) topics() []TopicView {
	topics := []TopicView{}
	for _, turn := range d.live() {
		answer := d.answers[turn.ID]
		switch {
		case turn.Kind == models.TurnClose:
		case answer == nil:
			// The decision over a day takes the place of the question that named it.
			topics = slices.DeleteFunc(topics, func(topic TopicView) bool {
				return turn.Kind == models.TurnDeadline && topic.Label == turn.Topic
			})
			topics = append(topics, TopicView{Label: turn.Topic, Current: true})
		case turn.Kind != models.TurnDeadline:
			topics = append(topics, TopicView{
				Label: turn.Topic, Turn: d.turn(turn), Value: answer.Value.V, Answer: &SaidView{Text: answer.Text, Spoken: answer.Spoken},
			})
		}
	}

	return topics
}

func (d display) facts(known []models.MeetingFact) []FactView {
	current := ""
	if turn := d.current(); turn != nil {
		current = turn.Topic
	}
	facts := make([]FactView, len(known))
	for i, fact := range known {
		facts[i] = FactView{
			Key: fact.Key, Text: fact.Text, State: fact.State, New: fact.New, TurnID: d.id(fact.Turn),
			Deciding: fact.State == models.FactOpen && current != "" && fact.Label == current,
		}
	}

	return facts
}

// id returns the turn at a position, or zero for the goal.
func (d display) id(position int) int64 {
	for _, turn := range d.turns {
		if turn.Position == position {
			return turn.ID
		}
	}

	return 0
}

func (d display) turn(turn models.MeetingTurn) *TurnView {
	content, state := turn.Content.V, d.meeting.State.V
	view := &TurnView{
		ID: turn.ID, Kind: turn.Kind, Topic: turn.Topic, Speech: content.Speech, Question: content.Question,
		OpenQuestion: content.OpenQuestion, Submit: content.Submit, Number: content.Number, Split: content.Split,
	}
	switch turn.Kind {
	case models.TurnOptions:
		for _, option := range content.Options {
			shown := OptionView{
				Label: option.Label, Consequence: option.Consequence, Amount: option.Amount, Goal: option.Goal,
				GoalUnknown: option.GoalUnknown, Routine: option.Routine,
			}
			if option.Measure != nil {
				shown.Measure = option.Measure.Label
			}
			view.Options = append(view.Options, shown)
		}
	case models.TurnDate:
		view.Calendar = calendar(d.today, state, content.Date)
	case models.TurnPerson:
		view.Suggested = content.Person
		view.People = []PersonView{}
		for _, person := range d.team {
			view.People = append(view.People, PersonView{
				ID: person.ID, Name: person.Name, You: person.ID == d.you, Position: person.Position,
				Responsibilities: person.Responsibilities, AvatarColor: person.AvatarColor, AvatarURL: person.AvatarURL,
				OpenTasks: d.loads[person.ID].Open, NextDue: d.loads[person.ID].Next,
			})
		}
	case models.TurnDeadline:
		view.Shortage = shortage(d.today, state)
	case models.TurnClose:
		view.Summary = d.summary(state)
	}

	return view
}

// summary is the closing in a few lines: when it ends, and what is confirmed.
func (d display) summary(state models.MeetingState) []SummaryLine {
	lines := []SummaryLine{}
	if deadline := state.Deadline; deadline != nil {
		lines = append(lines, SummaryLine{Label: deadline.Label, Text: deadline.Said, Date: deadline.Date, TurnID: d.id(deadline.Turn)})
	}
	for _, fact := range state.Facts {
		if fact.State != models.FactConfirmed || state.Deadline != nil && d.saysDay(fact, *state.Deadline) {
			continue
		}
		lines = append(lines, SummaryLine{Label: fact.Label, Text: fact.Text, TurnID: d.id(fact.Turn)})
	}

	return lines
}

// saysDay reports a fact that only repeats the day the project ends.
func (d display) saysDay(fact models.MeetingFact, deadline models.MeetingDeadline) bool {
	if fact.Turn == 0 || fact.Turn != deadline.Turn {
		return false
	}
	at := slices.IndexFunc(d.turns, func(turn models.MeetingTurn) bool { return turn.Position == fact.Turn })

	return at >= 0 && (d.turns[at].Kind == models.TurnDate || d.turns[at].Kind == models.TurnDeadline)
}

// beyond is how many days the calendar goes past the ones that matter.
const beyond = 75

// calendar marks each day by what fits until it.
func calendar(today date.Date, state models.MeetingState, suggested *date.Date) *CalendarView {
	plan := schedule(today, state.Stages)
	least := plan.Days
	if stages, possible := smaller(state); possible {
		least = schedule(today, stages).Days
	}
	view := &CalendarView{Suggested: plan.End}
	if state.Deadline != nil && !state.Deadline.Date.IsZero() && !suits(today, plan, state.Deadline.Date).IsZero() {
		view.Suggested = suits(today, plan, state.Deadline.Date)
	}
	if suggested != nil && !suits(today, plan, *suggested).IsZero() {
		view.Suggested = suits(today, plan, *suggested)
	}
	last := plan.End
	if view.Suggested.After(last) {
		last = view.Suggested
	}
	workdays := 0
	for day := today; !day.After(last.AddDays(beyond)); day = day.AddDays(1) {
		if !deadlines.Workday(day) {
			view.Days = append(view.Days, DayView{Date: day, State: DayOff, Workdays: workdays})

			continue
		}
		workdays++
		shown := DayView{Date: day, State: DayFits, Workdays: workdays}
		if len(state.Stages) > 0 {
			shown.Slack = new(workdays - plan.Days)
			switch {
			case workdays < least:
				shown.State = DayNo
			case workdays < plan.Days:
				shown.State = DayCut
			}
		}
		view.Days = append(view.Days, shown)
	}
	view.Tight = heaviest(state.Stages, plan)

	return view
}

// suits returns the last workday until a day, when the plan fits by then.
func suits(today date.Date, plan deadlines.Schedule, day date.Date) date.Date {
	if !deadlines.Workday(day) {
		day = workdayBefore(day)
	}
	if day.Before(today) || !plan.Fits(day) {
		return date.Date{}
	}

	return day
}

// heaviest names the longest of the stages that cannot slip.
func heaviest(stages []models.MeetingStage, plan deadlines.Schedule) string {
	name, days := "", 0
	for i, slot := range plan.Slots {
		if slot.Critical && slot.Days > days {
			name, days = stages[i].Name, slot.Days
		}
	}

	return name
}

func shortage(today date.Date, state models.MeetingState) *ShortageView {
	plan, day := schedule(today, state.Stages), state.Deadline.Date
	view := &ShortageView{
		Day: day, Available: deadlines.Workdays(today, day), Needed: plan.Days, Missing: plan.Missing(day),
		Queue: []QueuedStage{}, Parallel: []string{}, Ways: []WayView{},
	}
	names := map[string]string{}
	for _, stage := range state.Stages {
		names[stage.Key] = stage.Name
	}
	queued := map[string]bool{}
	for _, slot := range chain(plan) {
		queued[slot.Key] = true
		view.Queue = append(view.Queue, QueuedStage{Key: slot.Key, Name: names[slot.Key], Days: slot.Days})
	}
	for _, stage := range state.Stages {
		if !queued[stage.Key] {
			view.Parallel = append(view.Parallel, stage.Name)
		}
	}
	out := ways(today, state)
	if cut, possible := out[models.WayCut]; possible {
		needed := schedule(today, cut.stages).Days
		view.Ways = append(view.Ways, WayView{
			Way: models.WayCut, Title: state.Cut.Title, Consequence: state.Cut.Consequence, Submit: state.Cut.Submit,
			Day: cut.day, Needed: needed, Slack: deadlines.Workdays(today, cut.day) - needed,
		})
	}
	move := out[models.WayMove]
	view.Ways = append(view.Ways, WayView{Way: models.WayMove, Consequence: state.MoveConsequence, Day: move.day, Needed: plan.Days})

	return view
}

// line places what is known on the way from today to the end.
func line(today date.Date, state models.MeetingState) LineView {
	plan := schedule(today, state.Stages)
	view := LineView{Today: today, Milestones: []MilestoneView{}}
	last, end := plan.End, state.Deadline
	dated := end != nil && !end.Date.IsZero()
	if dated && end.Date.After(last) {
		last = end.Date
	}
	total := max(deadlines.Workdays(today, last), 1)
	place := func(day date.Date) float64 { return min(float64(deadlines.Workdays(today, day))/float64(total), 1) }

	if end != nil {
		view.End = &EndView{At: 1, Date: end.Date, Said: end.Said, Label: end.Label, Firm: end.Firm}
		if dated {
			view.End.At = place(end.Date)
			if len(state.Stages) > 0 {
				view.Slack = new(deadlines.Workdays(today, end.Date) - plan.Days)
			}
		}
	}
	heavy, settled := heaviest(state.Stages, plan), true
	for i, slot := range plan.Slots {
		stage := state.Stages[i]
		milestone := MilestoneView{
			Key: stage.Key, Label: stage.Milestone, At: place(slot.End), Date: slot.End, Path: stage.Path,
			Settled: stage.Settled, Heaviest: stage.Name == heavy,
		}
		if dated && end.Firm && slot.End.After(end.Date) {
			milestone.Late = deadlines.Workdays(end.Date.AddDays(1), slot.End)
		}
		view.Milestones = append(view.Milestones, milestone)
	}
	slices.SortStableFunc(view.Milestones, func(a, b MilestoneView) int { return a.Date.DaysUntil(b.Date) * -1 })
	for _, milestone := range view.Milestones {
		if settled = settled && milestone.Settled; settled {
			view.Lit = milestone.At
		}
	}

	return view
}

func (d display) revision(ctx context.Context, revision models.MeetingRevision) *RevisionView {
	result := revision.Result.V
	view := &RevisionView{
		ID: revision.ID, Status: revision.Status, Answer: SaidView{Text: revision.Text, Spoken: revision.Spoken},
		Value: revision.Value.V, Speech: result.Speech, Question: result.Question, Later: []LaterView{},
		CurrentHolds: result.CurrentHolds, Facts: []FactView{},
	}
	if revision.TurnID != nil {
		view.TurnID = *revision.TurnID
	}
	if revision.Failure != nil {
		view.Failure = *revision.Failure
	}
	if lostChange(ctx, revision) {
		view.Status, view.Failure = models.RevisionFailed, string(aiwork.TimedOut)
	}
	if revision.Status != models.RevisionReady {
		return view
	}
	for index, verdict := range result.Turns {
		for _, turn := range d.turns {
			if turn.ID != verdict.TurnID || turn.Kind == models.TurnClose || d.answers[turn.ID] == nil {
				continue
			}
			// The day that holds is the decided one. The asked one before it would only repeat the subject.
			if turn.Kind == models.TurnDate && verdict.Keeps && d.decided(result.Turns[index+1:]) {
				continue
			}
			view.Later = append(view.Later, LaterView{
				TurnID: turn.ID, Topic: turn.Topic, Kind: turn.Kind, Text: d.answers[turn.ID].Text, Keeps: verdict.Keeps, Note: verdict.Note,
			})
		}
	}
	view.Facts = d.facts(result.State.Facts)
	view.Line = new(line(d.today, result.State))
	view.Short = short(d.today, result.State)

	return view
}

// decided reports that one of these answers settled the day, and stands.
func (d display) decided(later []models.RevisionVerdict) bool {
	return slices.ContainsFunc(later, func(verdict models.RevisionVerdict) bool {
		return verdict.Keeps && slices.ContainsFunc(d.turns, func(turn models.MeetingTurn) bool {
			return turn.ID == verdict.TurnID && turn.Kind == models.TurnDeadline
		})
	})
}

func list(texts []string) []string {
	if texts == nil {
		return []string{}
	}

	return texts
}
