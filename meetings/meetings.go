// Package meetings turns a goal into what a plan needs: a short conversation in
// which the maestro asks, the person answers, and the server counts the questions
// and the days. Only a person's approval of the plan creates a project.
package meetings

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/aiwork"
	"app/models"
	"app/workspaces"
)

var (
	// ErrNotFound reports a meeting that is not this person's, in this workspace.
	ErrNotFound = errors.New("meeting not found")
	// ErrStale reports an action on a question that is not the current one: a second
	// click, another tab, or a page left open.
	ErrStale = errors.New("the meeting moved on")
	// ErrAnswer reports an answer that is not one of those the turn takes.
	ErrAnswer = errors.New("not an answer to this turn")
	// ErrRoutine reports the choice of something that never ends.
	ErrRoutine = errors.New("a routine is not a project")
)

// MaxWords is the longest goal or answer. The client's is in
// features/conversation/OwnWords.tsx.
const MaxWords = 2000

// Service conducts the meetings.
type Service struct {
	runner *aiwork.Runner
	// questions is the limit that a new meeting starts with.
	questions int
}

// NewService returns a service whose meetings have that many questions at most.
func NewService(runner *aiwork.Runner, questions int) *Service {
	return &Service{runner: runner, questions: questions}
}

// QuestionLimit reads AI_MEETING_QUESTIONS. A value that makes no sense stops the
// application.
func QuestionLimit(env *config.Env) int {
	return env.Value("AI_MEETING_QUESTIONS", 10, func(text string) (int, error) {
		var limit int
		if _, err := fmt.Sscanf(text, "%d", &limit); err != nil || fmt.Sprint(limit) != text || limit < 1 || limit > 30 {
			return 0, errors.New("must be a whole number from 1 to 30")
		}

		return limit, nil
	})
}

// talk is a meeting with all that was said in it, and the day it is there.
type talk struct {
	meeting models.Meeting
	// turns has every one, in order, the superseded too.
	turns []models.MeetingTurn
	// answers has the one that counts for each turn.
	answers map[int64]*models.MeetingAnswer
	// corrections is what the person added about the goal itself.
	corrections []string
	today       date.Date
}

// live is the turns that still mean something.
func (t talk) live() []models.MeetingTurn {
	return slices.DeleteFunc(slices.Clone(t.turns), func(turn models.MeetingTurn) bool { return turn.SupersededAt != nil })
}

// current is the turn that waits for an answer, or nil.
func (t talk) current() *models.MeetingTurn {
	live := t.live()
	if len(live) == 0 || t.answers[live[len(live)-1].ID] != nil {
		return nil
	}

	return &live[len(live)-1]
}

// left is how many questions the maestro still has.
func (t talk) left() int {
	left := t.meeting.QuestionLimit
	for _, turn := range t.live() {
		if turn.Counted {
			left--
		}
	}

	return max(left, 0)
}

// room is what an answer of the maestro is checked against.
func (t talk) room(team []workspaces.Person) room {
	words := []string{t.meeting.Goal}
	words = append(words, t.corrections...)
	r := room{today: t.today, team: team, closing: t.left() == 0}
	for _, turn := range t.live() {
		if answer := t.answers[turn.ID]; answer != nil {
			r.answered = append(r.answered, turn.Position)
			words = append(words, answer.Text)
		}
	}
	r.words = strings.ToLower(strings.Join(words, "\n"))
	deadline := t.meeting.State.V.Deadline
	r.decided = deadline != nil && deadline.Firm

	return r
}

func mine(workspaceID, userID, meetingID int64) *model.Builder[models.Meeting] {
	return model.Query[models.Meeting]().
		Where("workspace_id", "=", workspaceID).Where("user_id", "=", userID).Where("id", "=", meetingID)
}

// find reads a meeting of the person's. With lock, it holds the meeting until the
// transaction ends, so that one change is made at a time.
func find(ctx context.Context, workspaceID, userID, meetingID int64, lock bool) (talk, error) {
	query := mine(workspaceID, userID, meetingID)
	if lock {
		query = query.LockForUpdate()
	}
	meeting, err := query.First(ctx)
	if db.IsNotFound(err) {
		return talk{}, ErrNotFound
	}
	if err != nil {
		return talk{}, fmt.Errorf("find meeting: %w", err)
	}

	return tell(ctx, meeting)
}

func tell(ctx context.Context, meeting models.Meeting) (talk, error) {
	t := talk{meeting: meeting, answers: map[int64]*models.MeetingAnswer{}}
	var err error
	if t.today, err = workspaces.Today(ctx, meeting.WorkspaceID); err != nil {
		return t, err
	}
	t.turns, err = model.Query[models.MeetingTurn]().
		Where("workspace_id", "=", meeting.WorkspaceID).Where("meeting_id", "=", meeting.ID).OrderBy("position").Get(ctx)
	if err != nil {
		return t, fmt.Errorf("list turns: %w", err)
	}
	answers, err := model.Query[models.MeetingAnswer]().
		Where("workspace_id", "=", meeting.WorkspaceID).Where("meeting_id", "=", meeting.ID).
		WhereNull("superseded_at").OrderBy("id").Get(ctx)
	if err != nil {
		return t, fmt.Errorf("list answers: %w", err)
	}
	for i := range answers {
		if answers[i].TurnID == nil {
			t.corrections = append(t.corrections, answers[i].Text)
		} else {
			t.answers[*answers[i].TurnID] = &answers[i]
		}
	}

	return t, nil
}

// Exists reports whether the meeting is this person's, in this workspace.
func Exists(ctx context.Context, workspaceID, userID, meetingID int64) (bool, error) {
	exists, err := mine(workspaceID, userID, meetingID).Exists(ctx)
	if err != nil {
		return false, fmt.Errorf("find meeting: %w", err)
	}

	return exists, nil
}

// startedBy returns the meeting that a request of the person's made.
func startedBy(ctx context.Context, by workspaces.Membership, key string) (meeting models.Meeting, found bool, err error) {
	meeting, err = model.Query[models.Meeting]().Where("workspace_id", "=", by.WorkspaceID).
		Where("user_id", "=", by.UserID).Where("creation_key", "=", key).First(ctx)
	if db.IsNotFound(err) {
		return meeting, false, nil
	}
	if err != nil {
		return meeting, false, fmt.Errorf("find meeting: %w", err)
	}

	return meeting, true, nil
}

// Start opens a meeting over a goal. The same key always gives the same meeting.
// Whoever calls it has checked that the person runs the workspace.
func (s *Service) Start(ctx context.Context, by workspaces.Membership, goal, key string) (int64, error) {
	goal = strings.TrimSpace(goal)
	if goal == "" || utf8.RuneCountInString(goal) > MaxWords {
		return 0, ErrAnswer
	}
	if meeting, found, err := startedBy(ctx, by, key); err != nil || found {
		return meeting.ID, err
	}

	meeting := models.Meeting{
		WorkspaceID: by.WorkspaceID, UserID: by.UserID, CreationKey: key, Goal: goal,
		Status: models.MeetingThinking, Round: 1, QuestionLimit: s.questions,
	}
	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := model.Create(ctx, &meeting); err != nil {
			return err
		}

		return think(ctx, meeting)
	})
	if db.IsUniqueViolation(err) {
		// The same request, at the same time.
		if same, found, findErr := startedBy(ctx, by, key); findErr == nil && found {
			return same.ID, nil
		}
	}
	if err != nil {
		return 0, fmt.Errorf("start meeting: %w", err)
	}

	return meeting.ID, nil
}

// think queues the maestro's next turn, once the transaction commits.
func think(ctx context.Context, meeting models.Meeting) error {
	job := Think{WorkspaceID: meeting.WorkspaceID, UserID: meeting.UserID, MeetingID: meeting.ID, Round: meeting.Round}
	if _, err := queue.Dispatch(ctx, job); err != nil {
		return fmt.Errorf("queue the maestro's turn: %w", err)
	}
	notify(ctx, Started{WorkspaceID: meeting.WorkspaceID, MeetingID: meeting.ID})

	return nil
}

// save writes the meeting, which the caller holds.
func save(ctx context.Context, meeting models.Meeting) error {
	_, err := mine(meeting.WorkspaceID, meeting.UserID, meeting.ID).Update(ctx, db.Values{
		"title": meeting.Title, "status": meeting.Status, "round": meeting.Round, "failure": meeting.Failure,
		"state": meeting.State,
	})
	if err != nil {
		return fmt.Errorf("save meeting: %w", err)
	}

	return nil
}

// goOn starts another round and hands it to the maestro.
func (t *talk) goOn(ctx context.Context) error {
	t.meeting.Round++
	t.meeting.Status, t.meeting.Failure = models.MeetingThinking, nil
	if err := save(ctx, t.meeting); err != nil {
		return err
	}

	return think(ctx, t.meeting)
}

// supersede takes turns out of the meeting, with their answers. They stay as
// history.
func (t *talk) supersede(ctx context.Context, turns ...int64) error {
	if len(turns) == 0 {
		return nil
	}
	now := date.Now(ctx)
	_, err := model.Query[models.MeetingTurn]().Where("workspace_id", "=", t.meeting.WorkspaceID).
		Where("meeting_id", "=", t.meeting.ID).WhereIn("id", turns).Update(ctx, db.Values{"superseded_at": now})
	if err != nil {
		return fmt.Errorf("supersede turns: %w", err)
	}
	_, err = model.Query[models.MeetingAnswer]().Where("workspace_id", "=", t.meeting.WorkspaceID).
		Where("meeting_id", "=", t.meeting.ID).WhereIn("turn_id", turns).WhereNull("superseded_at").
		Update(ctx, db.Values{"superseded_at": now})
	if err != nil {
		return fmt.Errorf("supersede answers: %w", err)
	}
	for i := range t.turns {
		if slices.Contains(turns, t.turns[i].ID) {
			t.turns[i].SupersededAt = &now
		}
	}

	return nil
}

// stalled is how long a meeting may think. After it the job is lost, as when the
// server stopped between the commit and the queue, and the person may ask again.
const stalled = longestJob + time.Minute

// lost reports a maestro that will not answer anymore.
func (t talk) lost(ctx context.Context) bool {
	return t.meeting.Status == models.MeetingThinking && date.Now(ctx).Sub(t.meeting.UpdatedAt) > stalled
}

// Retry asks the maestro again after a failure. Everything said is kept.
func (s *Service) Retry(ctx context.Context, by workspaces.Membership, meetingID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		if t.meeting.Status != models.MeetingFailed && !t.lost(ctx) {
			return ErrStale
		}
		// It may be the plan that failed, and not a question.
		if again, err := t.redraw(ctx); err != nil || again {
			return err
		}

		return t.goOn(ctx)
	})
}

// Summary is a meeting to take up again.
type Summary struct {
	ID    int64  `json:"id"`
	Title string `json:"title"`
	// Waiting is whether the maestro has asked something.
	Waiting bool `json:"waiting"`
	// Planned is whether there is a plan to approve.
	Planned   bool      `json:"planned"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// maxOpen is how many open meetings the projects show.
const maxOpen = 20

// Open returns the person's meetings that did not end, the last one first.
func Open(ctx context.Context, workspaceID, userID int64) ([]Summary, error) {
	meetings, err := model.Query[models.Meeting]().
		Where("workspace_id", "=", workspaceID).Where("user_id", "=", userID).WhereIn("status", models.OpenMeetings).
		OrderByDesc("updated_at").OrderByDesc("id").Limit(maxOpen).Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list open meetings: %w", err)
	}
	list := make([]Summary, len(meetings))
	for i, meeting := range meetings {
		list[i] = Summary{
			ID: meeting.ID, Title: meeting.Title, Waiting: meeting.Status != models.MeetingThinking,
			Planned: meeting.Status == models.MeetingPlanned, UpdatedAt: meeting.UpdatedAt,
		}
		if meeting.Title == "" {
			list[i].Title = meeting.Goal
		}
	}

	return list, nil
}
