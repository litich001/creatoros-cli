# HTTP interface

| Command | Request | Output |
| --- | --- | --- |
| `status` | `GET /api/health` | Reachability |
| `auth status` | `GET /api/auth/me` | Credential acceptance |
| `articles list` | `GET /api/articles` | Article summaries |
| `articles get <slug>` | `GET /api/articles/{slug}` | Article title, summary and content |
| `jobs get <id>` | `GET /api/article-jobs/{id}` | Existing job status and article slug |

Authenticated calls use the Authorization bearer header. API key authentication also sends the X-CreatorOS-Key header. Use a trusted service origin and a credential issued for that origin. The CLI rejects redirects.

## Environment

| Variable | Purpose |
| --- | --- |
| `CREATOROS_URL` | Trusted API origin, defaulting to the Creator OS website. `--url` takes precedence. |
| `CREATOROS_API_KEY` | API key with precedence over the access token. |
| `CREATOROS_TOKEN` | Access token used when no API key is supplied. |

Credentials must use visible ASCII (bytes `0x21` through `0x7E`). An invalid selected credential returns `CONFIG` with exit code 2. The public `status` command omits credentials.

`status` requires `ok: true` or `healthy: true`. An explicit negative value without a positive confirmation returns `UNHEALTHY`. `auth status` requires `authenticated: true`, or `ok: true` when `authenticated` is absent. A response that fails the account check returns `AUTH_REQUIRED` with exit code 3.

Each request has a 10-second timeout. JSON response bodies larger than 5 MiB (5,242,880 bytes after transport decompression) return `INVALID_RESPONSE` with exit code 1.
