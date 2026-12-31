package maestros

import "app/models"

// Profile is the maestro as the screens take it.
type Profile struct {
	Name     string `json:"name"`
	Shape    string `json:"shape"`
	EyeColor string `json:"eyeColor"`
	Tone     string `json:"tone"`
	Autonomy string `json:"autonomy"`
	Eyes     *Point `json:"eyes"`
	// Skin is the color of the own drawing around the eyes.
	Skin *string `json:"skin"`
	// HasDrawing reports a stored drawing, which /maestro/drawing serves.
	HasDrawing bool `json:"hasDrawing"`
	// DrawingPending reports a first drawing still on its way to being stored.
	DrawingPending bool `json:"drawingPending"`
}

// Point is [Eyes] as the screens take it.
type Point struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Scale  float64 `json:"scale"`
	Spread float64 `json:"spread"`
}

// ProfileOf describes maestro without its storage paths.
func ProfileOf(maestro models.Maestro) Profile {
	profile := Profile{
		Name: maestro.Name, Shape: maestro.Shape, EyeColor: maestro.EyeColor, Tone: maestro.Tone,
		Autonomy: maestro.Autonomy, Skin: maestro.SkinColor, HasDrawing: maestro.DrawingPath != nil,
		DrawingPending: maestro.DrawingPath == nil && StateOfDrawing(maestro) == DrawingPending,
	}
	if maestro.EyeX != nil && maestro.EyeY != nil && maestro.EyeScale != nil && maestro.EyeSpread != nil {
		profile.Eyes = &Point{*maestro.EyeX, *maestro.EyeY, *maestro.EyeScale, *maestro.EyeSpread}
	}

	return profile
}
