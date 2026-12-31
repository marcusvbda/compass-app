package maestros

import "app/models"

// Appearance is the maestro as every member of the workspace sees it.
type Appearance struct {
	Name     string `json:"name"`
	Shape    string `json:"shape"`
	EyeColor string `json:"eyeColor"`
	Eyes     *Point `json:"eyes"`
	// Skin is the color of the own drawing around the eyes.
	Skin *string `json:"skin"`
	// HasDrawing reports a stored drawing, which /maestro/drawing serves.
	HasDrawing bool `json:"hasDrawing"`
	// DrawingPending reports a first drawing still on its way to being stored.
	DrawingPending bool `json:"drawingPending"`
}

// Profile is the maestro as its owner's screens take it.
type Profile struct {
	Appearance
	Tone     string `json:"tone"`
	Autonomy string `json:"autonomy"`
}

// Point is [Eyes] as the screens take it.
type Point struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Scale  float64 `json:"scale"`
	Spread float64 `json:"spread"`
}

// AppearanceOf describes maestro without its storage paths, nor what only the
// owner decides.
func AppearanceOf(maestro models.Maestro) Appearance {
	appearance := Appearance{
		Name: maestro.Name, Shape: maestro.Shape, EyeColor: maestro.EyeColor,
		Skin: maestro.SkinColor, HasDrawing: maestro.DrawingPath != nil,
		DrawingPending: maestro.DrawingPath == nil && StateOfDrawing(maestro) == DrawingPending,
	}
	if maestro.EyeX != nil && maestro.EyeY != nil && maestro.EyeScale != nil && maestro.EyeSpread != nil {
		appearance.Eyes = &Point{*maestro.EyeX, *maestro.EyeY, *maestro.EyeScale, *maestro.EyeSpread}
	}

	return appearance
}

// ProfileOf is [AppearanceOf] with what the owner decides about the maestro.
func ProfileOf(maestro models.Maestro) Profile {
	return Profile{Appearance: AppearanceOf(maestro), Tone: maestro.Tone, Autonomy: maestro.Autonomy}
}
