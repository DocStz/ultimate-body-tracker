# Security

UBT stores health data. If you find a vulnerability, please report it privately rather than in a public issue.

**How**: open a [private security advisory](../../security/advisories/new) on this repository, or email **info@ubt.mobi**. Describe the issue, how to reproduce it, and which version or commit you tested.

**What to expect**: an acknowledgement within seven days, a fix or a mitigation plan within thirty days for confirmed issues, and credit in the release notes if you want it.

**In scope**: the web app, the Android app, the sync and encryption code, the Supabase schema and policies in `supabase/migrations/`, the GitHub workflows.

**Out of scope**: the hosted instance operated by the author (report issues with it to info@ubt.mobi, not here), Supabase itself, and the user's own device.

**Encryption model, in short**: records are sealed on the device with a key derived from the user's passphrase (Argon2id via hash-wasm) before upload; the server holds ciphertext under a keyed id, the key envelope, and nothing else readable. There is no recovery without the passphrase or the recovery key, by design.
