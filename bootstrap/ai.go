package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/aiscript"
)

// registerAI refuses the scripted provider where real people are, and adds it
// everywhere else.
func registerAI(app *laravel.Registrar) error {
	cfg := app.Config()
	if err := aiscript.Check(cfg.App.Env, cfg.AI.Default, cfg.AI.TranscriptionProvider); err != nil {
		return err
	}
	if cfg.App.Env == config.Local || cfg.App.Env == config.Testing {
		app.AIProvider(aiscript.Name, aiscript.New())
	}

	return nil
}
