package listeners

import (
	"context"
	"errors"
	"log/slog"

	"go.laravel.com/mail"
	"go.laravel.com/queue"
)

// The framework's name for the job that delivers a queued email.
const mailJob = "laravel.mail.deliver"

// logFailedEmail records an email that will not be retried. It logs no address,
// token, or provider message.
func logFailedEmail(ctx context.Context, event queue.JobFailed) error {
	if event.Job.Name != mailJob {
		return nil
	}

	status := 0
	var rejected *mail.RejectedError
	if errors.As(event.Err, &rejected) {
		status = rejected.Status
	}
	slog.ErrorContext(ctx, "system email failed",
		"job_id", event.Job.ID,
		"attempt", event.Job.Attempt,
		"provider_status", status,
	)

	return nil
}
