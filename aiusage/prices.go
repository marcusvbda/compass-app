package aiusage

import (
	_ "embed"
	"encoding/json/v2"
	"errors"
	"fmt"
	"maps"
	"regexp"
	"strings"

	"go.laravel.com/ai"
	"go.laravel.com/config"
)

// Price is what a model costs, in millionths of a dollar: for a million tokens of
// each kind, and for a minute of audio.
type Price struct {
	Input       int64 `json:"input"`
	Output      int64 `json:"output"`
	CacheRead   int64 `json:"cache_read"`
	CacheWrite  int64 `json:"cache_write"`
	AudioMinute int64 `json:"audio_minute"`
}

// Prices is the price of each "provider/model".
//
// Claude Haiku 5.5 costs five times as much in a prompt of more than 100,000
// tokens. No prompt of this application comes near that.
type Prices map[string]Price

// The list prices read on 2027-01-02 at platform.claude.com/docs/en/about-claude/pricing
// and developers.openai.com/api/docs/models/gpt-transcribe.
//
//go:embed prices.json
var listed []byte

// ReadPrices returns the listed prices with those of AI_PRICES. A value that makes
// no sense stops the application, which names the variable.
func ReadPrices(env *config.Env) Prices {
	prices := env.Value("AI_PRICES", nil, ParsePrices)
	if prices == nil {
		prices, _ = ParsePrices("")
	}

	return prices
}

// ParsePrices returns the listed prices with the ones in extra, a JSON object of
// the same shape, added to or in place of them. Empty adds none.
func ParsePrices(extra string) (Prices, error) {
	prices := Prices{}
	if err := json.Unmarshal(listed, &prices); err != nil {
		return nil, fmt.Errorf("read the listed prices: %w", err)
	}
	if strings.TrimSpace(extra) == "" {
		return prices, nil
	}

	added := Prices{}
	if err := json.Unmarshal([]byte(extra), &added, json.RejectUnknownMembers(true)); err != nil {
		return nil, errors.New(`must be a JSON object such as {"provider/model": {"input": 2000000, "output": 10000000}}, in millionths of a dollar`)
	}
	for model, price := range added {
		if !strings.Contains(model, "/") || min(price.Input, price.Output, price.CacheRead, price.CacheWrite, price.AudioMinute) < 0 {
			return nil, fmt.Errorf("the price of %q needs a name such as provider/model and no negative value", model)
		}
	}
	maps.Copy(prices, added)

	return prices, nil
}

// A provider may answer with the dated name of the model it was asked for.
var dated = regexp.MustCompile(`-\d{4}-?\d{2}-?\d{2}$`)

// Of returns the price of a model, and whether there is one. A gateway names its
// models as "provider/model" already.
func (p Prices) Of(provider, model string) (Price, bool) {
	undated := dated.ReplaceAllString(model, "")
	for _, name := range []string{provider + "/" + model, provider + "/" + undated, model, undated} {
		if price, found := p[name]; found {
			return price, true
		}
	}

	return Price{}, false
}

// tokens returns the cost of a text call, rounded up.
func (p Price) tokens(usage ai.Usage) int64 {
	// The SDK leaves what was written to the cache among the uncached tokens.
	plain := max(0, int64(usage.UncachedInputTokens())-int64(usage.CacheWriteTokens))
	total := plain*p.Input +
		int64(usage.CacheReadTokens)*p.CacheRead +
		int64(usage.CacheWriteTokens)*p.CacheWrite +
		int64(usage.OutputTokens)*p.Output

	return ceil(total, 1_000_000)
}

// audio returns the cost of a transcription, rounded up.
func (p Price) audio(milliseconds int64) int64 { return ceil(milliseconds*p.AudioMinute, 60_000) }

func ceil(value, by int64) int64 { return (value + by - 1) / by }
