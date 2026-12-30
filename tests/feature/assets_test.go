package feature_test

import (
	"encoding/json"
	"os"
	"testing"

	"go.laravel.com/config"

	"app/tests"
)

func TestOnlyBuiltFilesThatExistAreCachedForGood(t *testing.T) {
	data, err := os.ReadFile(config.Root() + "/public/build/manifest.json")
	if err != nil {
		t.Skip("nothing is built: run `npm run build`")
	}
	var manifest map[string]struct {
		File string `json:"file"`
	}
	if err := json.Unmarshal(data, &manifest); err != nil {
		t.Fatal(err)
	}
	client := tests.New(t)

	client.Get("/build/"+manifest["resources/js/app.tsx"].File).
		AssertOK().
		AssertHeader("Cache-Control", "public, max-age=31536000, immutable")

	missing := client.Get("/build/assets/missing-0000.js").AssertNotFound()
	if cache := missing.Header.Get("Cache-Control"); cache == "public, max-age=31536000, immutable" {
		t.Error("a missing file must not be cached for good")
	}
}
