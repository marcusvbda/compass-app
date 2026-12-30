package factories

import (
	"strings"

	"go.laravel.com/factory"

	"app/models"
)

// User makes a verified user whose password is "password".
var User = factory.New(func(fake *factory.Faker) models.User {
	return models.User{
		Name:            fake.Name(),
		Email:           strings.ToLower(fake.Unique().Email()),
		EmailVerifiedAt: new(fake.Now()),
		Password:        fake.Password(),
	}
})

// Unverified makes the user's email address unconfirmed.
func Unverified(_ *factory.Faker, user *models.User) {
	user.EmailVerifiedAt = nil
}
