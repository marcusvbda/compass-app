package models

import (
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
)

// PlanStatus is where a version of a plan is.
type PlanStatus string

const (
	PlanThinking PlanStatus = "thinking"
	// PlanReady waits for the person: a change to the plan, or a first plan that
	// does not fit the day.
	PlanReady  PlanStatus = "ready"
	PlanFailed PlanStatus = "failed"
	// PlanAccepted is a version that was the plan. The last one is.
	PlanAccepted  PlanStatus = "accepted"
	PlanDiscarded PlanStatus = "discarded"
)

// OpenPlans are the states in which a version is on the screen and is not the plan.
var OpenPlans = []PlanStatus{PlanThinking, PlanReady, PlanFailed}

// MeetingPlan is a version of the plan a meeting led to. None is ever deleted.
type MeetingPlan struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	MeetingID   int64 `json:"meeting_id"`
	Version     int   `json:"version"`
	// BasedOn is the version that was changed. Nil starts from the meeting.
	BasedOn *int64 `json:"based_on"`
	// Request is what the person asked to change, or empty.
	Request   string               `json:"request"`
	Spoken    bool                 `json:"spoken"`
	Status    PlanStatus           `json:"status"`
	Failure   *string              `json:"failure"`
	Content   db.JSON[PlanContent] `json:"content"`
	CreatedAt time.Time            `json:"created_at"`
	UpdatedAt time.Time            `json:"updated_at"`
}

// PlanContent is the work and how long it takes. It has no dates of its own: they
// are worked out from the day it is read.
type PlanContent struct {
	Speech string     `json:"speech"`
	Tasks  []PlanTask `json:"tasks"`
	// Deadline is the day everything has to be over, and Label what happens on it.
	Deadline date.Date     `json:"deadline,omitzero"`
	Label    string        `json:"label"`
	Absences []PlanAbsence `json:"absences"`
	// Cut is the smaller plan, should time be short.
	Cut             *MeetingCut `json:"cut"`
	MoveConsequence string      `json:"move_consequence"`
}

// PlanTask is a task before there is a project.
type PlanTask struct {
	Key     string   `json:"key"`
	Title   string   `json:"title"`
	Details string   `json:"details"`
	Days    int      `json:"days"`
	After   []string `json:"after"`
	// Person is the member who does it, or zero.
	Person int64 `json:"person"`
	// NotBefore is a day the person said it cannot start before.
	NotBefore date.Date `json:"not_before,omitzero"`
	// Reduced is how long it takes in the smaller plan, as in [MeetingStage], and
	// ReducedTitle what it is called there, when that changes.
	Reduced      *int   `json:"reduced"`
	ReducedTitle string `json:"reduced_title"`
	// Milestone is the key of the stage of the meeting whose milestone it leads to,
	// or empty.
	Milestone string `json:"milestone"`
	// Fixed is a duration a person decided.
	Fixed bool `json:"fixed"`
}

// PlanAbsence is a stretch the person said someone is away for. It holds only in
// the plan where it was said.
type PlanAbsence struct {
	Person int64     `json:"person"`
	From   date.Date `json:"from"`
	To     date.Date `json:"to"`
	// Reason is how it is shown, such as "Bia's holiday".
	Reason string `json:"reason"`
}
