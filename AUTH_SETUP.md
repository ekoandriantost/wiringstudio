# GitHub Login Setup

The login uses a GitHub OAuth App and a Cloudflare Worker. The OAuth client secret and GitHub access token stay on the Worker; do not put either in `index.html` or send them in chat.

## 1. Create the Cloudflare Worker

1. In Cloudflare, create a Worker named for this app and deploy [`auth-worker.js`](./auth-worker.js).
2. Note its HTTPS URL, for example `https://ews-github-auth.example-subdomain.workers.dev`.

## 2. Create the GitHub OAuth App

In GitHub, open **Settings → Developer settings → OAuth Apps → New OAuth App**:

- **Homepage URL:** `https://ekoandriantost.github.io/wiringstudio/`.
- **Authorization callback URL:** the Worker URL followed by `/auth/callback`, for example `https://ews-github-auth.example-subdomain.workers.dev/auth/callback`.
- The app requests only the `read:user` scope.

Copy the OAuth App's Client ID and create a Client Secret. Keep the secret private.

## 3. Configure Worker variables and secrets

In the Worker settings, add these values:

| Name | Type | Value |
| --- | --- | --- |
| `APP_ORIGIN` | Variable | `https://ekoandriantost.github.io` (origin only; no path or trailing slash) |
| `ALLOWED_GITHUB_USERNAME` | Variable | `ekoandriantost` |
| `GITHUB_CLIENT_ID` | Variable | Client ID from the GitHub OAuth App |
| `GITHUB_CLIENT_SECRET` | Secret | Client Secret from the GitHub OAuth App |
| `SESSION_SECRET` | Secret | A random secret of at least 32 bytes |

You can generate a value for `SESSION_SECRET` in PowerShell:

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Save/deploy the Worker after adding the settings.

## 4. Connect the page to the Worker

In `index.html`, set `AUTH_CONFIG.apiBase` near the start of the main script to your Worker URL, without a trailing slash:

```js
apiBase: "https://ews-github-auth.example-subdomain.workers.dev",
```

Publish the updated files to the `wiringstudio` repository and open `https://ekoandriantost.github.io/wiringstudio/`. Local `file://` access is intentionally not supported for GitHub OAuth.

## Notes

- The Worker checks the GitHub username server-side and issues an 8-hour app session. The session token is kept in this tab's `sessionStorage`; signing in again may be needed after the tab is closed.
- The GitHub access token is never sent to the page and is not stored by the Worker.
- GitHub Pages serves static, public files. This login gates the UI, but it does **not** make the HTML or its application data private or prevent a visitor from inspecting/modifying client-side code. Do not put secrets or private data in this app. For real content protection, host it behind a server-side access-control layer such as Cloudflare Access.
