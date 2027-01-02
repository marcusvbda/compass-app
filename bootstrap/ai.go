package bootstrap

import (
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/aiscript"
	"app/meetings"
)

// scriptPause lets the speech of a scripted maestro be seen arriving.
const scriptPause = 15 * time.Millisecond

// registerAI refuses the scripted provider where real people are, and adds it
// everywhere else.
func registerAI(app *laravel.Registrar) error {
	cfg := app.Config()
	if err := aiscript.Check(cfg.App.Env, cfg.AI.Default, cfg.AI.TranscriptionProvider); err != nil {
		return err
	}
	if cfg.App.Env == config.Local || cfg.App.Env == config.Testing {
		script := aiscript.New(meetings.Scripts...)
		if cfg.App.Env == config.Local {
			script.Pause = scriptPause
		}
		app.AIProvider(aiscript.Name, script)
	}

	return nil
}
