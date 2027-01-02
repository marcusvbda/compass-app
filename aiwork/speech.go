package aiwork

import (
	"regexp"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"

	"app/prompts"
)

// speech reads what the maestro says out of an answer that is still arriving.
// The answer is JSON whose first field is "speech"; nothing else in it is shown
// before it is complete and checked.
type speech struct{ raw strings.Builder }

var opening = regexp.MustCompile(`^\s*\{\s*"speech"\s*:\s*"`)

func (s *speech) reset() { s.raw.Reset() }

// add takes the next piece and returns what was said so far, within the limit.
func (s *speech) add(piece string) string {
	s.raw.WriteString(piece)
	raw := s.raw.String()
	start := opening.FindStringIndex(raw)
	if start == nil {
		return ""
	}

	said := []rune(prompts.Clean(unquote(raw[start[1]:])))

	return string(said[:min(len(said), prompts.MaxSpeech)])
}

var escapes = map[byte]byte{'"': '"', '\\': '\\', '/': '/', 'b': ' ', 'f': ' ', 'n': ' ', 'r': ' ', 't': ' '}

// unquote reads a JSON string up to its closing quote, or up to where it stops
// making sense for now: in the middle of an escape or of a character.
func unquote(raw string) string {
	var text strings.Builder
	for at := 0; at < len(raw); {
		switch raw[at] {
		case '"':
			return text.String()
		case '\\':
			if at+1 == len(raw) {
				return text.String()
			}
			if raw[at+1] != 'u' {
				text.WriteByte(escapes[raw[at+1]])
				at += 2

				continue
			}
			unit, ok := hexUnit(raw, at)
			if !ok {
				return text.String()
			}
			at += 6
			if utf16.IsSurrogate(unit) {
				low, ok := hexUnit(raw, at)
				if !ok {
					return text.String()
				}
				unit = utf16.DecodeRune(unit, low)
				at += 6
			}
			text.WriteRune(unit)
		default:
			if !utf8.FullRuneInString(raw[at:]) {
				return text.String()
			}
			character, size := utf8.DecodeRuneInString(raw[at:])
			text.WriteRune(character)
			at += size
		}
	}

	return text.String()
}

// hexUnit reads the \uXXXX at a position.
func hexUnit(raw string, at int) (rune, bool) {
	if at+6 > len(raw) || raw[at:at+2] != `\u` {
		return 0, false
	}
	value, err := strconv.ParseUint(raw[at+2:at+6], 16, 16)

	return rune(value), err == nil
}
