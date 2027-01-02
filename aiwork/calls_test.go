package aiwork_test

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// Every call goes through aiwork, where it gets its limits. The ones that import
// the SDK beside it only describe agents, tools, and answers.
func TestOnlyOnePackageRunsAgents(t *testing.T) {
	allowed := []string{"aiwork", "aiusage", "aiscript", "listeners", "tests"}
	root := ".."
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() && slices.Contains([]string{"node_modules", ".git", "storage", "public", ".agents"}, entry.Name()) {
			return fs.SkipDir
		}
		inside, _ := filepath.Rel(root, path)
		top, _, _ := strings.Cut(filepath.ToSlash(inside), "/")
		if entry.IsDir() || filepath.Ext(path) != ".go" || slices.Contains(allowed, top) {
			return nil
		}
		file, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.SkipObjectResolution)
		if err != nil {
			return err
		}
		for _, name := range runs(file) {
			t.Errorf("%s calls ai.%s outside aiwork", inside, name)
		}

		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// What reaches a provider in the SDK, by the function or the method called.
var reaches = map[string]bool{
	"Prompt": true, "Messages": true, "ContinueWith": true, "Resume": true, "Transcribe": true, "TranscribeUpload": true,
	"Decide": true, "Classify": true, "Embed": true, "Embeddings": true, "Image": true, "Audio": true, "AgentTool": true,
}

// runs returns the calls of a file that reach a provider. It only looks at files
// that import the SDK.
func runs(file *ast.File) []string {
	uses := false
	for _, spec := range file.Imports {
		uses = uses || spec.Path.Value == `"go.laravel.com/ai"`
	}
	if !uses {
		return nil
	}

	var found []string
	ast.Inspect(file, func(node ast.Node) bool {
		call, ok := node.(*ast.CallExpr)
		if !ok {
			return true
		}
		if selector, ok := call.Fun.(*ast.SelectorExpr); ok && reaches[selector.Sel.Name] {
			found = append(found, selector.Sel.Name)
		}

		return true
	})

	return found
}
