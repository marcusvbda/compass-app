package meetings

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/lang"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/deadlines"
	"app/models"
	"app/workspaces"
)

// versions is the plans of a meeting, the first one at the front.
type versions []models.MeetingPlan

func plansOf(workspaceID, meetingID int64) *model.Builder[models.MeetingPlan] {
	return model.Query[models.MeetingPlan]().Where("workspace_id", "=", workspaceID).Where("meeting_id", "=", meetingID)
}

func (t talk) plans(ctx context.Context) (versions, error) {
	plans, err := plansOf(t.meeting.WorkspaceID, t.meeting.ID).OrderBy("version").Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list plans: %w", err)
	}

	return plans, nil
}

// accepted is the plan as it stands, or nil before there is one.
func (v versions) accepted() *models.MeetingPlan {
	for i := range slices.Backward(v) {
		if v[i].Status == models.PlanAccepted {
			return &v[i]
		}
	}

	return nil
}

// open is the version being worked out or waiting for the person, or nil.
func (v versions) open() *models.MeetingPlan {
	at := slices.IndexFunc(v, func(plan models.MeetingPlan) bool { return slices.Contains(models.OpenPlans, plan.Status) })
	if at < 0 {
		return nil
	}

	return &v[at]
}

// shown is the version whose work is on the screen: what was proposed, or what a
// change that is not ready yet started from.
func (v versions) shown() *models.MeetingPlan {
	open := v.open()
	if open == nil {
		return v.accepted()
	}
	if open.Status == models.PlanReady {
		return open
	}
	at := slices.IndexFunc(v, func(plan models.MeetingPlan) bool { return open.BasedOn != nil && plan.ID == *open.BasedOn })
	if at < 0 {
		return nil
	}

	return &v[at]
}

// timed puts the tasks of a plan in time from today. They were checked when they
// were saved.
func timed(today date.Date, content models.PlanContent) deadlines.Schedule {
	list := make([]deadlines.Step, len(content.Tasks))
	for i, task := range content.Tasks {
		list[i] = deadlines.Step{Key: task.Key, Days: task.Days, Person: task.Person, After: task.After, NotBefore: task.NotBefore}
	}
	away := make([]deadlines.Absence, len(content.Absences))
	for i, absence := range content.Absences {
		away[i] = deadlines.Absence{Person: absence.Person, From: absence.From, To: absence.To}
	}
	plan, err := deadlines.Plan(today, list, away...)
	if err != nil {
		return deadlines.Schedule{Start: deadlines.NextWorkday(today), End: deadlines.NextWorkday(today)}
	}

	return plan
}

// standing is the plan with who can still be given work. The tasks of anyone else
// have nobody.
func standing(content models.PlanContent, team []workspaces.Person) models.PlanContent {
	here := func(member int64) bool {
		return slices.ContainsFunc(team, func(person workspaces.Person) bool { return person.ID == member })
	}
	content.Tasks = slices.Clone(content.Tasks)
	for i := range content.Tasks {
		if !here(content.Tasks[i].Person) {
			content.Tasks[i].Person = 0
		}
	}
	content.Absences = slices.DeleteFunc(slices.Clone(content.Absences), func(absence models.PlanAbsence) bool {
		return !here(absence.Person)
	})

	return content
}

// reduced is the smaller plan, and whether there is one.
func reduced(content models.PlanContent) (models.PlanContent, bool) {
	if content.Cut == nil {
		return content, false
	}
	stages, durations := make([]models.MeetingStage, len(content.Tasks)), map[string]models.MeetingDuration{}
	for i, task := range content.Tasks {
		stages[i] = models.MeetingStage{Key: task.Key, Days: task.Days, After: task.After}
		if task.Reduced != nil && *task.Reduced < task.Days {
			durations[task.Key] = models.MeetingDuration{Days: *task.Reduced}
		}
	}
	// What waited for a task that is left out waits for what it waited for.
	left := withDurations(stages, durations)
	if len(durations) == 0 || len(left) == 0 {
		return content, false
	}
	smaller := content
	smaller.Cut, smaller.Tasks = nil, make([]models.PlanTask, len(left))
	for i, stage := range left {
		at := slices.IndexFunc(content.Tasks, func(task models.PlanTask) bool { return task.Key == stage.Key })
		task := content.Tasks[at]
		if _, shorter := durations[task.Key]; shorter && task.ReducedTitle != "" {
			task.Title = task.ReducedTitle
		}
		task.Days, task.After, task.Reduced, task.ReducedTitle = stage.Days, stage.After, nil, ""
		smaller.Tasks[i] = task
	}

	return smaller, true
}

// outlets returns only the ways out of a day that does not fit that do fit,
// worked out now.
func outlets(today date.Date, content models.PlanContent) map[string]models.PlanContent {
	moved := content
	moved.Deadline = timed(today, content).End
	found := map[string]models.PlanContent{models.WayMove: moved}
	if smaller, possible := reduced(content); possible && timed(today, smaller).Fits(content.Deadline) {
		found[models.WayCut] = smaller
	}

	return found
}

func fits(today date.Date, content models.PlanContent) bool {
	return timed(today, content).Fits(content.Deadline)
}

// Build asks for the plan, once the questions are over.
func (s *Service) Build(ctx context.Context, by workspaces.Membership, meetingID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		turn := t.current()
		if t.meeting.Status != models.MeetingAsking || turn == nil || turn.Kind != models.TurnClose {
			return ErrStale
		}
		if err := discard(ctx, t.meeting); err != nil {
			return err
		}
		agreed := Answer{Value: models.AnswerValue{Yes: new(true)}, Text: lang.Get(ctx, "meeting.answer.build")}
		if err := t.record(ctx, &turn.ID, agreed); err != nil {
			return err
		}
		t.meeting.Round++
		t.meeting.Status, t.meeting.Failure = models.MeetingThinking, nil

		return t.propose(ctx, nil, models.MeetingPlan{Status: models.PlanThinking})
	})
}

// propose adds a version after the ones there are, and saves the meeting, which
// the caller holds. One to be thought of goes to the maestro.
func (t *talk) propose(ctx context.Context, made versions, plan models.MeetingPlan) error {
	plan.WorkspaceID, plan.MeetingID, plan.Version = t.meeting.WorkspaceID, t.meeting.ID, 1
	if len(made) > 0 {
		plan.Version = made[len(made)-1].Version + 1
	}
	if err := t.close(ctx); err != nil {
		return err
	}
	if err := model.Create(ctx, &plan); err != nil {
		return fmt.Errorf("add plan: %w", err)
	}
	if err := save(ctx, t.meeting); err != nil {
		return err
	}
	if plan.Status != models.PlanThinking {
		notify(ctx, Ready{WorkspaceID: plan.WorkspaceID, MeetingID: plan.MeetingID})

		return nil
	}

	return t.work(ctx, plan.ID)
}

// close gives up the version that is open, if there is one.
func (t *talk) close(ctx context.Context) error {
	_, err := plansOf(t.meeting.WorkspaceID, t.meeting.ID).WhereIn("status", models.OpenPlans).
		Update(ctx, db.Values{"status": models.PlanDiscarded})
	if err != nil {
		return fmt.Errorf("discard the open plan: %w", err)
	}

	return nil
}

// work queues a version, once the transaction commits.
func (t *talk) work(ctx context.Context, planID int64) error {
	job := Draw{WorkspaceID: t.meeting.WorkspaceID, UserID: t.meeting.UserID, MeetingID: t.meeting.ID, PlanID: planID}
	if _, err := queue.Dispatch(ctx, job); err != nil {
		return fmt.Errorf("queue the plan: %w", err)
	}
	notify(ctx, Started{WorkspaceID: t.meeting.WorkspaceID, MeetingID: t.meeting.ID})

	return nil
}

// planning finds a meeting that has a plan, and holds it. planID is the version on
// the person's screen: anything else is from a page that is old.
func planning(ctx context.Context, by workspaces.Membership, meetingID, planID int64) (talk, versions, error) {
	t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
	if err != nil {
		return t, nil, err
	}
	if t.meeting.Status != models.MeetingPlanned {
		return t, nil, ErrStale
	}
	plans, err := t.plans(ctx)
	if err != nil {
		return t, nil, err
	}
	if shown := plans.shown(); shown == nil || shown.ID != planID {
		return t, nil, ErrStale
	}

	return t, plans, nil
}

// Adjust asks the maestro to change the plan. Nothing of it changes until
// [Service.Accept].
func (s *Service) Adjust(ctx context.Context, by workspaces.Membership, meetingID, planID int64, request string, spoken bool) error {
	request = strings.TrimSpace(request)
	if request == "" || utf8.RuneCountInString(request) > MaxWords {
		return ErrAnswer
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		t, plans, err := planning(ctx, by, meetingID, planID)
		if err != nil {
			return err
		}
		if open := plans.open(); open != nil && open.Status == models.PlanThinking && !overdue(ctx, *open) {
			return ErrStale
		}

		return t.propose(ctx, plans, models.MeetingPlan{
			BasedOn: &planID, Request: request, Spoken: spoken, Status: models.PlanThinking,
		})
	})
}

// settled is what a version that was not asked of the maestro becomes. There is
// nothing to compare a first plan with, nor one that took the place of a plan that
// stopped fitting.
func (v versions) settled(today date.Date, from models.MeetingPlan, content models.PlanContent) models.PlanStatus {
	if from.Status == models.PlanAccepted || v.accepted() == nil && fits(today, content) {
		return models.PlanAccepted
	}

	return models.PlanReady
}

// change makes a version out of the one on the screen, without the maestro.
func (s *Service) change(
	ctx context.Context, by workspaces.Membership, meetingID, planID int64,
	make func(today date.Date, content models.PlanContent) (models.PlanContent, error),
) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, plans, err := planning(ctx, by, meetingID, planID)
		if err != nil {
			return err
		}
		if open := plans.open(); open != nil && open.Status != models.PlanReady {
			return ErrStale
		}
		team, err := workspaces.Assignable(ctx, by.WorkspaceID)
		if err != nil {
			return err
		}
		shown := *plans.shown()
		content, err := make(t.today, standing(shown.Content.V, team))
		if err != nil {
			return err
		}

		return t.propose(ctx, plans, models.MeetingPlan{
			BasedOn: &planID, Request: shown.Request, Spoken: shown.Spoken, Content: db.NewJSON(content),
			Status: plans.settled(t.today, shown, content),
		})
	})
}

// Choose takes a way out of a plan that does not fit its day.
func (s *Service) Choose(ctx context.Context, by workspaces.Membership, meetingID, planID int64, way string) error {
	return s.change(ctx, by, meetingID, planID, func(today date.Date, content models.PlanContent) (models.PlanContent, error) {
		if fits(today, content) {
			return content, ErrStale
		}
		// Worked out again: what fitted when the page opened may not fit today.
		chosen, possible := outlets(today, content)[way]
		if !possible {
			return content, ErrAnswer
		}

		return chosen, nil
	})
}

// Correct changes how long some tasks of a plan that does not fit take, by their
// keys.
func (s *Service) Correct(ctx context.Context, by workspaces.Membership, meetingID, planID int64, durations map[string]int) error {
	return s.change(ctx, by, meetingID, planID, func(_ date.Date, content models.PlanContent) (models.PlanContent, error) {
		for key, days := range durations {
			at := slices.IndexFunc(content.Tasks, func(task models.PlanTask) bool { return task.Key == key })
			if at < 0 || days < 1 || days > deadlines.MaxDays {
				return content, ErrAnswer
			}
			task := &content.Tasks[at]
			task.Days, task.Fixed = days, true
			if task.Reduced != nil && *task.Reduced > days {
				task.Reduced = nil
			}
		}

		return content, nil
	})
}

// Accept makes the change the person saw.
func (s *Service) Accept(ctx context.Context, by workspaces.Membership, meetingID, planID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, plans, err := planning(ctx, by, meetingID, planID)
		if err != nil {
			return err
		}
		open := plans.open()
		if open == nil || open.ID != planID || !fits(t.today, open.Content.V) {
			return ErrStale
		}
		_, err = plansOf(by.WorkspaceID, meetingID).Where("id", "=", planID).Update(ctx, db.Values{"status": models.PlanAccepted})
		if err != nil {
			return fmt.Errorf("accept the plan: %w", err)
		}

		return save(ctx, t.meeting)
	})
}

// Keep gives a change up. The plan is as it was.
func (s *Service) Keep(ctx context.Context, by workspaces.Membership, meetingID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		plans, err := t.plans(ctx)
		if err != nil {
			return err
		}
		if t.meeting.Status != models.MeetingPlanned || plans.accepted() == nil {
			return ErrStale
		}

		return t.close(ctx)
	})
}

// Redraw asks the maestro again for a change that failed.
func (s *Service) Redraw(ctx context.Context, by workspaces.Membership, meetingID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		if t.meeting.Status != models.MeetingPlanned {
			return ErrStale
		}
		again, err := t.redraw(ctx)
		if err == nil && !again {
			return ErrStale
		}

		return err
	})
}

// redraw puts a plan that failed back to work, and reports whether there is one.
func (t *talk) redraw(ctx context.Context) (bool, error) {
	plans, err := t.plans(ctx)
	if err != nil {
		return false, err
	}
	open := plans.open()
	if open == nil || open.Status != models.PlanFailed && !overdue(ctx, *open) {
		return false, nil
	}
	_, err = plansOf(t.meeting.WorkspaceID, t.meeting.ID).Where("id", "=", open.ID).
		Update(ctx, db.Values{"status": models.PlanThinking, "failure": nil})
	if err != nil {
		return false, fmt.Errorf("try the plan again: %w", err)
	}
	if t.meeting.Status != models.MeetingPlanned {
		t.meeting.Status, t.meeting.Failure = models.MeetingThinking, nil
	}
	if err := save(ctx, t.meeting); err != nil {
		return false, err
	}

	return true, t.work(ctx, open.ID)
}

// overdue reports a plan that will not be worked out anymore.
func overdue(ctx context.Context, plan models.MeetingPlan) bool {
	return plan.Status == models.PlanThinking && date.Now(ctx).Sub(plan.UpdatedAt) > stalled
}

var (
	// ErrPlanChanged reports a plan that is not what the person saw anymore: a day
	// went by, or someone left.
	ErrPlanChanged = errors.New("the plan is not what the person saw")
	// ErrForbidden reports someone who does not run the workspace anymore.
	ErrForbidden = errors.New("only who runs the workspace decides")
)
