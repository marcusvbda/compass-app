package feature_test

import (
	"encoding/json"
	"io/fs"
	"os"
	"regexp"
	"strings"
	"testing"

	"go.laravel.com/config"
)

// A missing semantic key would be shown to the user as the key itself.
func TestEverySemanticKeyInUseIsInTheDictionary(t *testing.T) {
	data, err := os.ReadFile(config.Root() + "/lang/pt_BR.json")
	if err != nil {
		t.Fatal(err)
	}
	var dictionary map[string]any
	if err := json.Unmarshal(data, &dictionary); err != nil {
		t.Fatal(err)
	}

	// `lang.Get(r, "title.login")` and `{{__ "mail.action"}}` alike.
	use := regexp.MustCompile(`(?:lang\.(?:Get|Choice)\([^"\n]*|__ )"([a-z_]+(?:\.[a-z_]+)+)"`)
	root := os.DirFS(config.Root())
	found := 0
	err = fs.WalkDir(root, ".", func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if path == "node_modules" || path == "public" || path == "storage" {
				return fs.SkipDir
			}

			return nil
		}
		if !strings.HasSuffix(path, ".go") && !strings.HasSuffix(path, ".html") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		source, err := fs.ReadFile(root, path)
		if err != nil {
			return err
		}
		for _, match := range use.FindAllStringSubmatch(string(source), -1) {
			found++
			if _, ok := dictionary[match[1]]; !ok {
				t.Errorf("%s uses %q, which lang/pt_BR.json lacks", path, match[1])
			}
		}

		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if found == 0 {
		t.Error("the scan found no key, so it checks nothing")
	}
}
