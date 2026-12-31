package accounts

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
)

// NewToken returns 256 random bits as text for a link.
func NewToken() string {
	var secret [32]byte
	// Read never fails: it stops the program instead.
	_, _ = rand.Read(secret[:])

	return hex.EncodeToString(secret[:])
}

// HashToken is what the database keeps. A fast hash is enough for a token with
// 256 bits of entropy.
func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}
