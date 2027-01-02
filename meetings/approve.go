package meetings

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json/v2"
	"fmt"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"

	"app/audit"
	"app/deadlines"
	"app/models"
	"app/projects"
	"app/prompts"
	"app/workspaces"
)

// seal names what a person sees of a plan: each task, who does it, and when. The
// approval sends it back, so that nobody approves what was not on the screen.
func seal(content models.PlanContent, plan deadlines.Schedule) string {
	type sealed struct {
		Title      string
		Person     int64
		Start, End date.Date
		Critical   bool
	}
	seen := struct {
		Deadline date.Date
		Tasks    []sealed
	}{Deadline: content.Deadline}
	for i, slot := range plan.Slots {
		seen.Tasks = append(seen.Tasks, sealed{content.Tasks[i].Title, slot.Person, slot.Start, slot.End, slot.Critical})
	}
	encoded, err := json.Marshal(seen)
	if err != nil {
		panic(fmt.Sprintf("meetings: seal a plan: %v", err)) // Only text, numbers, and dates.
	}
	sum := sha256.Sum256(encoded)

	return hex.EncodeToString(sum[:12])
}

// Approve turns the plan on the person's screen into a project, and returns it.
// Approving again returns the same one. The role, the people, and the dates are
// checked now: a plan that is not what the person saw is refused.
func (s *Service) Approve(
	ctx context.Context, by workspaces.Membership, meetingID, planID int64, seen string, origin audit.Origin,
) (int64, error) {
	var project int64
	err := db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		allowed, err := conducts(ctx, by.WorkspaceID, by.UserID)
		if err != nil {
			return err
		}
		if !allowed {
			return ErrForbidden
		}
		if t.meeting.Status == models.MeetingApproved {
			project, err = projects.MadeFrom(ctx, by.WorkspaceID, meetingID)

			return err
		}
		plans, err := t.plans(ctx)
		if err != nil {
			return err
		}
		accepted := plans.accepted()
		if t.meeting.Status != models.MeetingPlanned || plans.open() != nil || accepted == nil || accepted.ID != planID {
			return ErrStale
		}
		team, err := workspaces.Assignable(ctx, by.WorkspaceID)
		if err != nil {
			return err
		}
		content := standing(accepted.Content.V, team)
		plan := timed(t.today, content)
		if !plan.Fits(content.Deadline) || seal(content, plan) != seen {
			return ErrPlanChanged
		}

		if project, err = projects.Create(ctx, by.WorkspaceID, t.project(content, plan)); err != nil {
			return err
		}
		t.meeting.Status = models.MeetingApproved
		if err := save(ctx, t.meeting); err != nil {
			return err
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.ProjectApproved, Result: models.AuditSuccess, ActorUserID: by.UserID, RecordID: project,
			WorkspaceID: by.WorkspaceID, Origin: origin,
		})
	})
	// Someone left between the check and the writing of their tasks.
	if db.FailureOf(err) == db.ForeignKeyViolation {
		return 0, ErrPlanChanged
	}
	if err != nil {
		return 0, err
	}
	notify(ctx, Ready{WorkspaceID: by.WorkspaceID, MeetingID: meetingID})

	return project, nil
}

func (t talk) project(content models.PlanContent, plan deadlines.Schedule) projects.Draft {
	draft := projects.Draft{
		MeetingID: t.meeting.ID, Name: t.name(), Goal: t.meeting.Goal, EndLabel: content.Label,
		StartsOn: plan.Start, EndsOn: content.Deadline,
	}
	for i, slot := range plan.Slots {
		task := content.Tasks[i]
		draft.Tasks = append(draft.Tasks, projects.DraftTask{
			Key: task.Key, Title: task.Title, Details: task.Details, MemberID: task.Person,
			StartsOn: slot.Start, EndsOn: slot.End, Critical: slot.Critical, After: task.After,
		})
	}

	draft.Milestones = milestones(t.meeting.State.V.Stages, content, plan)

	return draft
}

// milestones dates what the meeting named: each is reached when the last task that
// leads to it is over. One that no task leads to has no day, and is left out.
func milestones(stages []models.MeetingStage, content models.PlanContent, plan deadlines.Schedule) []projects.DraftMilestone {
	var found []projects.DraftMilestone
	for _, stage := range stages {
		var last date.Date
		for i, slot := range plan.Slots {
			if content.Tasks[i].Milestone == stage.Key && slot.End.After(last) {
				last = slot.End
			}
		}
		if stage.Milestone != "" && !last.IsZero() {
			found = append(found, projects.DraftMilestone{Name: stage.Milestone, ReachedOn: last})
		}
	}

	return found
}

// name is what the maestro called the project, or the beginning of the goal.
func (t talk) name() string {
	if t.meeting.Title != "" {
		return t.meeting.Title
	}

	return shortened(t.meeting.Goal, 60)
}

// Reject ends the meeting with nothing made. What was said stays as history.
func (s *Service) Reject(ctx context.Context, by workspaces.Membership, meetingID int64, origin audit.Origin) error {
	err := db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		if t.meeting.Status == models.MeetingRejected {
			return nil
		}
		if t.meeting.Status != models.MeetingPlanned {
			return ErrStale
		}
		if err := t.close(ctx); err != nil {
			return err
		}
		t.meeting.Status = models.MeetingRejected
		if err := save(ctx, t.meeting); err != nil {
			return err
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.PlanRejected, Result: models.AuditSuccess, ActorUserID: by.UserID, RecordID: meetingID,
			WorkspaceID: by.WorkspaceID, Origin: origin,
		})
	})
	if err == nil {
		notify(ctx, Ready{WorkspaceID: by.WorkspaceID, MeetingID: meetingID})
	}

	return err
}

// shortened cuts a text that has more characters than it may have.
func shortened(text string, length int) string {
	text = prompts.Clean(text)
	if runes := []rune(text); len(runes) > length {
		return fmt.Sprintf("%s…", strings.TrimSpace(string(runes[:length-1])))
	}

	return text
}
