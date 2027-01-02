// Package jobs lists the application's queued jobs. A job may live with the
// domain it belongs to.
package jobs

import (
	"app/invitations"
	"app/maestros"
	"app/meetings"
)

// All registers every job, so the worker can decode it.
var All = []any{
	invitations.Send{},
	maestros.StoreDrawing{},
	meetings.Think{},
	meetings.Revise{},
	meetings.Draw{},
}
