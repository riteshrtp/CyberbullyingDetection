# Operations

## Settings

All settings are environment variables, listed with comments in [`.env.example`](../.env.example). For a public site:

| Setting                         | Why                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `APP_URL`                       | Must be the public `https://` address. It makes the session cookie HTTPS-only and builds reset links |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Create the first administrator. Remove the password afterwards                                       |
| `SMTP_URL`, `MAIL_FROM`         | Without a mail server nobody can reset a password                                                    |
| `TRUST_PROXY`                   | `true` only behind a proxy that sets `X-Forwarded-For`. Enables limits per address                   |

## Data and backups

The Docker volume (or `.data/` locally) holds the database and photos. Back up both together:

```bash
sqlite3 kindred.db ".backup backup.db"    # safe while the app is running
```

SQLite suits one server. To run several, use a hosted libSQL database (`DATABASE_URL=libsql://…`) and shared storage for `UPLOAD_DIR`. Migrations run at startup. `GET /api/health` answers 200 when the database is reachable.

## Security

- Passwords are hashed with scrypt. Session and reset tokens are stored only as hashes.
- Sign-in, posting, reporting and password resets are rate limited.
- Photos are re-encoded, which removes location data, and are served only to people who can see the post.
- A content security policy with a nonce per page blocks injected scripts. Server actions accept requests from the same site only.

## Before inviting real people

- [ ] Serve it over HTTPS
- [ ] Have moderators who check the queue daily. Held messages wait for them
- [ ] Publish a privacy policy and house rules
- [ ] Check the law on children's accounts and on reporting threats where you are. The "13 or older" box is a statement by the user, not a check
- [ ] Verify email addresses if spam accounts become a problem. The app does not do this yet

## Known quirk

On macOS the server may print `mutex lock failed` when it stops. It comes from ONNX Runtime, after the app has finished, and does no harm.
