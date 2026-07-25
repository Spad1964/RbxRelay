# RbxRelay

A lightweight HTTP relay between a Roblox game and the outside world. A Roblox
game (via `HttpService`) posts events to this server; the server authenticates
them with a shared secret, forwards them to a Discord webhook, and can drive
Roblox group actions (accept join requests, etc.).

```
Roblox game ──HTTP POST /event──▶ RbxRelay ──▶ Discord webhook
                                      └──▶ Roblox Group API (optional)
```

## Requirements

- Node.js **18+**

## Setup

```bash
git clone https://github.com/Spad1964/RbxRelay.git
cd RbxRelay
npm install
cp .env.example .env   # then edit .env
npm start              # or: npm run dev  (auto-restart on change)
```

## Configuration

All configuration is via environment variables (loaded from `.env`).

| Variable              | Required | Description                                                                 |
| --------------------- | -------- | --------------------------------------------------------------------------- |
| `SHARED_SECRET`       | **Yes**  | Secret the game must send in every request. The server won't start without it. |
| `PORT`                | No       | Port to listen on. Default `3000`.                                          |
| `DISCORD_WEBHOOK_URL` | No       | Discord webhook to forward events to. Omit to disable Discord forwarding.   |
| `ROBLOX_COOKIE`       | No       | `.ROBLOSECURITY` cookie, only for group management. **Treat as a password.** |
| `ROBLOX_GROUP_ID`     | No       | Target group id for group management.                                       |

## API

### `GET /health`

Liveness probe. Returns `200 { "status": "ok" }`.

### `POST /event`

Receive an event from the Roblox game.

Request body (JSON):

```json
{
  "secret": "your-shared-secret",
  "userId": 123456,
  "username": "SomePlayer",
  "action": "join"
}
```

Responses:

| Status | Meaning                                     |
| ------ | ------------------------------------------- |
| `200`  | Event received (and forwarded to Discord).  |
| `400`  | Missing `action` or `userId`.               |
| `403`  | Bad or missing `secret`.                    |

### `POST /rank`

Set a group member's rank via the Roblox group API. Requires `ROBLOX_COOKIE`
and `ROBLOX_GROUP_ID` to be configured. The game can't rank users itself, so it
posts here and the relay performs the change with the group's cookie.

Request body (JSON):

```json
{
  "secret": "your-shared-secret",
  "userId": 123456,
  "rank": 100
}
```

Responses:

| Status | Meaning                                          |
| ------ | ------------------------------------------------ |
| `200`  | Rank updated.                                    |
| `400`  | Missing `userId` or `rank`.                      |
| `403`  | Bad or missing `secret`.                         |
| `502`  | Roblox API call failed (or no role of that rank).|

## Roblox game examples

See [`robloxScripts/`](robloxScripts/). `RankRelay.server.lua` is a complete,
runnable example: a `!setrank <username> <rank>` chat command, gated by group
rank, that calls `POST /rank`. Drop it in `ServerScriptService` as a **server**
Script and enable HTTP requests in Game Settings.

Minimal call from any server Script:

```lua
local HttpService = game:GetService("HttpService")

HttpService:PostAsync("https://your-host/event", HttpService:JSONEncode({
    secret = "your-shared-secret",
    userId = player.UserId,
    username = player.Name,
    action = "join",
}))
```

## Group management

`server/groupManager.js` exports a `RobloxGroupManager` class — a minimal
authenticated Roblox group API client. It is **scaffolded**, not wired into the
`/event` route, so untrusted game payloads can't trigger group writes. Use it
from your own code:

```js
const RobloxGroupManager = require("./server/groupManager");

const group = new RobloxGroupManager(); // reads ROBLOX_COOKIE / ROBLOX_GROUP_ID
await group.getInfo();
await group.acceptJoinRequest(123456);
```

It handles the Roblox CSRF-token flow automatically. Add more actions
(rank, exile, …) by following the `acceptJoinRequest` pattern.

## Security notes

- **Secret in the body:** `POST /event` is only as private as your transport.
  Run it behind HTTPS so the shared secret isn't sent in cleartext. The secret
  is compared in constant time to avoid timing attacks.
- **`.ROBLOSECURITY` is a full-account credential.** Never commit it; keep it in
  `.env` (which is gitignored) or a secrets manager. Rotate if leaked.
- **No rate limiting** is built in. If the endpoint is public, put it behind a
  reverse proxy / WAF or add `express-rate-limit`.

## Documentation

The documentation in this repository was generated with the assistance of a large language model (LLM). If you rely on the docs, please verify any implementation details against the source code. To report errors or suggest improvements, open an issue.

## License

MIT
