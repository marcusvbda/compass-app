// Package commands holds the application's console commands and schedule.
package commands

import laravel "go.laravel.com"

// All lists the commands the application registers.
var All = []laravel.Command{
	&RehearseMaestro{},
}
