package feature_test

import (
	"fmt"
	"hash/fnv"
	"os"

	"go.laravel.com/config"
)

// inertiaVersion is the asset version the application compares: a hash of the
// build's manifest, or empty when nothing was built.
func inertiaVersion() string {
	manifest, err := os.ReadFile(config.Root() + "/public/build/manifest.json")
	if err != nil {
		return ""
	}
	sum := fnv.New64a()
	_, _ = sum.Write(manifest)

	return fmt.Sprintf("%016x", sum.Sum64())
}
