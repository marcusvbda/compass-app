package aiusage

import (
	"testing"

	"go.laravel.com/ai"
)

func TestThePriceOfAModel(t *testing.T) {
	prices, err := ParsePrices(`{"acme/big-1": {"input": 7}, "openai/gpt-transcribe": {"audio_minute": 9000}}`)
	if err != nil {
		t.Fatal(err)
	}

	for _, test := range []struct {
		provider, model string
		input           int64
		found           bool
	}{
		{"anthropic", "claude-sonnet-5-5", 2_000_000, true},
		{"anthropic", "claude-sonnet-5-5-20261001", 2_000_000, true},
		{"laravel-cloud", "anthropic/claude-haiku-5-5", 100_000, true},
		{"acme", "big-1", 7, true},
		// Another model, and not a dated name of one that has a price.
		{"anthropic", "claude-sonnet-5", 0, false},
		{"anthropic", "claude-sonnet-5-5-fast", 0, false},
		{"bedrock", "claude-sonnet-5-5", 0, false},
	} {
		if price, found := prices.Of(test.provider, test.model); found != test.found || price.Input != test.input {
			t.Errorf("%s/%s = %+v, %t", test.provider, test.model, price, found)
		}
	}
	if price, _ := prices.Of("openai", "gpt-transcribe"); price.AudioMinute != 9000 {
		t.Errorf("the added price did not replace the listed one: %+v", price)
	}
}

func TestPricesThatMakeNoSense(t *testing.T) {
	for _, extra := range []string{`[]`, `{"acme/x": {"inputs": 1}}`, `{"x": {"input": 1}}`, `{"acme/x": {"input": -1}}`, `no`} {
		if _, err := ParsePrices(extra); err == nil {
			t.Errorf("%s was accepted", extra)
		}
	}
}

func TestTheCostIsInMillionthsRoundedUp(t *testing.T) {
	price := Price{Input: 2_000_000, Output: 10_000_000, CacheRead: 100_000, CacheWrite: 2_500_000, AudioMinute: 4_500}

	cost := price.tokens(ai.Usage{InputTokens: 10_000, CacheReadTokens: 6_000, CacheWriteTokens: 1_000, OutputTokens: 500})
	// 3,000 plain, 6,000 read, 1,000 written, 500 out.
	if cost != 6_000+600+2_500+5_000 {
		t.Errorf("cost = %d", cost)
	}
	if cost := price.tokens(ai.Usage{CacheReadTokens: 1, InputTokens: 1}); cost != 1 {
		t.Errorf("the cost of one token = %d", cost)
	}
	if cost := price.audio(90_000); cost != 6_750 {
		t.Errorf("the cost of audio = %d", cost)
	}
}
