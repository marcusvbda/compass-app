// Package onboarding turns the wizard's answers into a first workspace.
package onboarding

import (
	"context"
	"fmt"

	"go.laravel.com/db"

	"app/audit"
	"app/invitations"
	"app/maestros"
	"app/models"
	"app/workspaces"
)

// Inviter invites the team.
type Inviter interface {
	Invite(ctx context.Context, workspaceID, inviterID int64, people []invitations.Person, origin audit.Origin) error
}

// Service completes the onboarding.
type Service struct {
	inviter Inviter
}

// NewService returns a service that invites through inviter.
func NewService(inviter Inviter) *Service {
	return &Service{inviter: inviter}
}

// Answers is everything the wizard asked, already validated.
type Answers struct {
	Workspace workspaces.Details
	Maestro   maestros.Settings
	Autonomy  string
	People    []invitations.Person
}

// Complete saves every answer in one transaction, or nothing.
//
// A repeated request, such as a retry after a lost answer, returns the workspace
// already made. Someone who joined another person's workspace gets
// [workspaces.ErrAlreadyMember].
func (s *Service) Complete(ctx context.Context, userID int64, answers Answers, origin audit.Origin) (int64, error) {
	var workspaceID int64
	var staged string

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := workspaces.Lock(ctx, userID); err != nil {
			return err
		}
		existing, err := workspaces.Find(ctx, userID, 0)
		if err != nil {
			return err
		}
		if existing != nil {
			if existing.Role != models.RoleOwner {
				return workspaces.ErrAlreadyMember
			}
			workspaceID = existing.WorkspaceID

			return nil
		}

		workspace, err := workspaces.Create(ctx, userID, answers.Workspace)
		if err != nil {
			return err
		}
		workspaceID = workspace.ID

		if staged, err = maestros.Save(ctx, workspace.ID, answers.Maestro); err != nil {
			return err
		}
		if err := maestros.SetAutonomy(ctx, workspace.ID, answers.Autonomy); err != nil {
			return err
		}
		if err := s.inviter.Invite(ctx, workspace.ID, userID, answers.People, origin); err != nil {
			return err
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.WorkspaceCreated, Result: models.AuditSuccess,
			ActorUserID: userID, WorkspaceID: workspace.ID, Origin: origin,
		})
	})
	if err != nil {
		maestros.Discard(ctx, staged)

		return 0, fmt.Errorf("complete the onboarding: %w", err)
	}

	return workspaceID, nil
}
