// Package forms holds the input that both the onboarding and the settings take,
// so that they cannot accept different things. The client's limits are in
// features/onboarding/schemas.ts and features/team/schemas.ts.
package forms

import (
	"context"
	"unicode"

	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/invitations"
	"app/maestros"
	"app/models"
	"app/workspaces"
)

// Color is the rule of a color a person picks, as the browser's picker writes
// it. It arrives in lowercase.
var Color = rule.Regex(`^#[0-9a-f]{6}$`)

// Workspace is how a workspace looks and what is known about it.
type Workspace struct {
	WorkspaceName string `json:"workspace_name"`
	Color         string `json:"color" transform:"lowercase"`
	About         string `json:"about"`
	// LogoColor is nil for a logo that follows the workspace's color.
	LogoColor *string `json:"logo_color" transform:"lowercase"`
}

// Fields returns the rules of the workspace's fields.
func (f *Workspace) Fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&f.WorkspaceName, rule.Required, rule.Min(2), rule.Max(120)),
		rule.Field(&f.Color, rule.Required, Color),
		rule.Field(&f.About, rule.Max(2000)),
		rule.Field(&f.LogoColor, Color),
	}
}

// Details converts the validated input. The visibility is chosen with the team.
func (f *Workspace) Details() workspaces.Details {
	return workspaces.Details{Name: f.WorkspaceName, AccentColor: f.Color, About: f.About, LogoColor: f.LogoColor}
}

// Eyes is where the eyes of a shape are, within what the sliders allow.
type Eyes struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Scale  float64 `json:"scale"`
	Spread float64 `json:"spread"`
}

// Rules implements the validation of the eyes' position.
func (f *Eyes) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.X, rule.Between(-260.0, 260.0)),
		rule.Field(&f.Y, rule.Between(-240.0, 360.0)),
		rule.Field(&f.Scale, rule.Between(0.4, 1.6)),
		rule.Field(&f.Spread, rule.Between(-90.0, 180.0)),
	)
}

// Maestro is what an owner configures, but for the autonomy.
type Maestro struct {
	MaestroName string  `json:"maestro_name"`
	Shape       string  `json:"shape"`
	EyeColor    string  `json:"eye_color" transform:"lowercase"`
	Tone        string  `json:"tone"`
	Eyes        *Eyes   `json:"eyes"`
	Drawing     *string `json:"drawing"`
	SkinColor   *string `json:"skin_color" transform:"lowercase"`
}

// Fields returns the rules of the maestro's fields.
func (f *Maestro) Fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&f.MaestroName, rule.Required, rule.Max(40)),
		rule.Field(&f.Shape, rule.Required, rule.In("ball", "blue", "pink", maestros.ShapeOwn)),
		rule.Field(&f.EyeColor, rule.Required, Color),
		rule.Field(&f.Tone, rule.Required, rule.In("serious", "light", "playful")),
		rule.Field(&f.SkinColor, rule.When(f.Drawing != nil, rule.Required), Color),
	}
}

// Settings converts the validated input. It refuses a drawing that is not what
// it says it is, on the drawing's field.
func (f *Maestro) Settings(r *web.Request) (maestros.Settings, *web.Response) {
	settings := maestros.Settings{Name: f.MaestroName, Shape: f.Shape, EyeColor: f.EyeColor, Tone: f.Tone}
	if f.Eyes != nil {
		settings.Eyes = &maestros.Eyes{X: f.Eyes.X, Y: f.Eyes.Y, Scale: f.Eyes.Scale, Spread: f.Eyes.Spread}
	}
	if f.Shape == maestros.ShapeOwn && f.Drawing != nil {
		drawing, err := maestros.DecodeDrawing(*f.Drawing)
		if err != nil {
			return settings, web.Invalid("drawing", lang.Get(r, "onboarding.drawing"))
		}
		settings.Drawing = drawing
		settings.SkinColor = *f.SkinColor
	}

	return settings, nil
}

// AutonomyRules limits the levels of autonomy.
func AutonomyRules() []validation.Rule {
	return []validation.Rule{rule.Required, rule.In("lowest", "low", "medium", "high", "highest")}
}

// TeamRole is what a person may do in the workspace, and what they do in its team.
type TeamRole struct {
	Role             string `json:"role"`
	Position         string `json:"position"`
	Responsibilities string `json:"responsibilities"`
}

// Fields returns the rules of the role's fields.
func (f *TeamRole) Fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&f.Role, rule.Required, rule.In(string(models.RoleAdmin), string(models.RoleOperator))),
		PositionField(&f.Position, models.Role(f.Role).Manages()),
		ResponsibilitiesField(&f.Responsibilities),
	}
}

// PositionField is the rule of what a person is called in the team. An
// administrator's follows from the role, and nobody writes it.
func PositionField(position *string, administrator bool) validation.FieldRules {
	return rule.Field(position,
		rule.When(administrator, rule.Prohibited),
		rule.When(!administrator, rule.Required, rule.Max(80)),
	)
}

// ResponsibilitiesField is the rule of what a person does day to day.
func ResponsibilitiesField(responsibilities *string) validation.FieldRules {
	return rule.Field(responsibilities, rule.Max(2000))
}

// NameField is the rule of a person's name, wherever one is written. The
// client's is in lib/personName.ts.
func NameField(name *string) validation.FieldRules {
	return rule.Field(name, rule.Required, rule.Max(120), twoLetters)
}

// A person without a photo is shown by two letters of their name. They are
// counted here because what the database takes for a letter depends on its
// collation.
var twoLetters = rule.Func(func(ctx context.Context, field validation.Field) error {
	letters := 0
	for _, character := range field.String() {
		if unicode.IsLetter(character) {
			letters++
		}
	}
	if letters < 2 {
		return field.Fail(lang.Get(ctx, "validation.name_letters"))
	}

	return nil
})

// Invitee is someone to invite.
type Invitee struct {
	TeamRole
	Email string `json:"email" transform:"lowercase"`
	Name  string `json:"name"`
}

// Rules implements the validation of one person.
func (f *Invitee) Rules() validation.Rules {
	return validation.For(f, append(f.TeamRole.Fields(),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(254)),
		NameField(&f.Name),
	)...)
}

// Person converts the validated input.
func (f Invitee) Person() invitations.Person {
	return invitations.Person{
		Email: f.Email, Name: f.Name, Role: models.Role(f.Role),
		Position: f.Position, Responsibilities: f.Responsibilities,
	}
}
