// Package lang embeds the backend translations.
package lang

import "embed"

// Files holds one JSON dictionary per language.
//
//go:embed *.json
var Files embed.FS
