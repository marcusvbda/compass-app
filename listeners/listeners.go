// Package listeners holds the application's event listeners.
package listeners

import laravel "go.laravel.com"

// All lists the listeners the application registers. An unlisted listener
// never runs.
var All = []laravel.Listener{
	laravel.Listen(logFailedEmail),
	laravel.Listen(recordPrompt),
	laravel.Listen(recordFailedPrompt),
	laravel.Listen(recordTranscription),
	laravel.Listen(recordFailedTranscription),
}
