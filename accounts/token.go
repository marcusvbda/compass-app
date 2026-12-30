package accounts

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
)

// newToken returns 256 random bits as text for a link.
func newToken() string {
	var secret [32]byte
	// Read never fails: it stops the program instead.
	_, _ = rand.Read(secret[:])

	return hex.EncodeToString(secret[:])
}

// hashToken is what the database keeps. A fast hash is enough for a token with
// 256 bits of entropy.
func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}
