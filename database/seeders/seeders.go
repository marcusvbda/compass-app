package seeders

import (
	"context"

	laravel "go.laravel.com"

	"app/demo"
	"app/services"
)

var All = []laravel.Seeder{
	{Name: "demo_workspace", Run: demoWorkspace, WithoutEvents: true},
	{Name: "unverified_user", Run: unverifiedUser, WithoutEvents: true},
}

func demoWorkspace(ctx context.Context) error {
	return demo.SeedWorkspace(ctx, services.From(ctx).Demo)
}

func unverifiedUser(ctx context.Context) error {
	return demo.SeedUnverifiedAccount(ctx, services.From(ctx).Demo)
}
