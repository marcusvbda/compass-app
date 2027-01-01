// Package onboarding turns the wizard's answers into a workspace.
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
	Invite(ctx context.Context, by workspaces.Membership, people []invitations.Person, origin audit.Origin) error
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
	// Key is the wizard's own, the same however many times it sends its answers.
	Key       string
	Workspace workspaces.Details
	// Duties is what the owner does in the operation, whether or not there is a team.
	Duties workspaces.Duties
	// Logo is from photos.Decode, or nil.
	Logo     []byte
	Maestro  maestros.Settings
	Autonomy string
	People   []invitations.Person
}

// Complete saves every answer in one transaction, or nothing. The logo is a
// file, so it is stored after the commit: a failure there is returned, and
// sending the answers again stores it.
//
// A repeated request, such as a retry after a lost answer, returns the workspace
// already made. Someone who can own no more gets [workspaces.ErrOwnedLimit].
func (s *Service) Complete(ctx context.Context, userID int64, answers Answers, origin audit.Origin) (int64, error) {
	var workspaceID int64
	var staged string

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := workspaces.Lock(ctx, userID); err != nil {
			return err
		}
		made, err := workspaces.CreatedWith(ctx, userID, answers.Key)
		if err != nil {
			return err
		}
		if made != 0 {
			workspaceID = made

			return nil
		}

		workspace, err := workspaces.Create(ctx, userID, answers.Key, answers.Workspace, answers.Duties)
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
		owner := workspaces.Membership{WorkspaceID: workspace.ID, UserID: userID, Role: models.RoleOwner}
		if err := s.inviter.Invite(ctx, owner, answers.People, origin); err != nil {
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
	if answers.Logo != nil {
		if err := workspaces.GiveLogo(ctx, workspaceID, answers.Logo); err != nil {
			return 0, fmt.Errorf("complete the onboarding: %w", err)
		}
	}

	return workspaceID, nil
}
