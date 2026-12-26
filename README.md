# ConvoTalk

Real-time chat and social platform built with the MERN stack, Socket.IO and WebRTC.

[![CI](https://github.com/slowdroph/ConvoTalk/actions/workflows/ci.yml/badge.svg)](https://github.com/slowdroph/ConvoTalk/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)

[Live app](https://convotalk.live) · [Report a bug](https://github.com/slowdroph/ConvoTalk/issues)

---

## Overview

ConvoTalk is a full-stack communication platform where people can chat in real time, publish to a social feed, discover new contacts and make one-to-one audio/video calls.

The client, server and shared contracts are written in strict TypeScript. Every external input — REST bodies, route/query parameters and Socket.IO payloads — is validated with Zod, and the backend applies layered rate limiting, structured logging and centralized error handling.

## Features

### Accounts & security

- Email/password registration with email verification (transactional email via Resend)
- Short-lived JWT access tokens (15 minutes) with refresh tokens (7 days) stored hashed and delivered in `httpOnly` cookies
- Password reset, password change and confirmed email change
- Active session listing with individual or global revocation
- Account deletion with cleanup of stored media
- Unverified accounts can send up to 20 messages per UTC day; confirmed accounts are unlimited

### Profiles & discovery

- Public profile with display name, `#publicId`, avatar, custom status, bio, location, birthday, gender, interests and languages with proficiency levels
- Photo gallery and publications tab
- Discover page with search and filters for country, city, languages, interests and recent activity, with sorting and pagination

### Social feed

- Text and image posts, plus polls with live voting
- Comments, likes and saved posts
- Trending topics and post search
- Per-user publication lists and profile statistics

### Friends & blocking

- Friend requests: send, accept, reject and cancel
- Friend list, removal and per-user friendship state
- Block/unblock with a blocked-users list; blocked users are excluded from discovery, feed and messaging

### Real-time messaging

- Direct and group conversations over Socket.IO
- Optimistic sending with client-generated message IDs; messages are persisted before broadcast and deduplicated with a unique partial index on `(sender, clientMessageId)`
- Message editing and deletion (for everyone or for the current user)
- Emoji reactions, threaded replies and pinned messages (up to 10 per conversation)
- Read receipts, read-details, typing indicators and multi-device presence
- Mentions, per-conversation search and global cross-conversation search
- Server-side link previews with SSRF protection
- Cursor-based pagination for message history
- Offline message queue backed by IndexedDB
- Conversation export to PDF

### Groups

- Public and private groups
- Join/leave, member and admin management, group rename/description/avatar
- System messages for membership and moderation events
- Unread counts per conversation

### Calls

- One-to-one audio and video calls in direct conversations
- Full call lifecycle: initiate, incoming, accept, reject and end
- WebRTC signaling over Socket.IO
- Mute/unmute and camera toggle
- STUN by default; optional TURN relay for restrictive networks

### Optional AI assistant

- Conversation summaries and reply suggestions (short, friendly or formal tone)
- Powered by OpenRouter through the server; disabled when `OPENROUTER_API_KEY` is missing

### Notifications & PWA

- Web Push subscriptions with localized notifications (VAPID)
- Installable PWA with a service worker, offline page and cached static assets

### Interface

- English, Spanish, Brazilian Portuguese and French
- Dark/light theme with persistence
- Virtual scrolling for large message lists
- Lazy-loaded routes, loading skeletons, error boundaries and toast notifications
- Responsive, mobile-first layout with touch gestures and keyboard shortcuts
- Localized, prerendered marketing and legal pages (`/features`, `/how-it-works`, `/architecture`, `/security`, `/terms`, `/privacy`)

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Axios |
| Internationalization | i18next, react-i18next |
| Real-time | Socket.IO 4.8 (client and server) |
| Backend | Node.js 22, Express 5, TypeScript 5.8 |
| Database | MongoDB with Mongoose 9 |
| Validation | Zod 4 (REST and Socket.IO) |
| Auth | JSON Web Tokens, bcryptjs |
| Media & email | Cloudinary, Multer, Resend |
| Push | web-push (VAPID) |
| Documents | PDFKit (streaming export) |
| AI | OpenRouter (optional) |
| Observability | Pino structured logging, health/readiness endpoints |
| Testing | Vitest 4, Supertest, MongoDB Memory Server, Playwright |
| Infrastructure | Docker, Docker Compose, Nginx, GitHub Actions, Netlify, Railway |

## Architecture

```mermaid
flowchart LR
  U[Browser / PWA] -->|REST /api| API[Express 5 API]
  U <-->|Socket.IO| WS[Socket.IO gateway]
  API --> DB[(MongoDB)]
  WS --> DB
  API --> CLD[Cloudinary]
  API --> MAIL[Resend]
  API --> PUSH[Web Push]
  API --> AI[OpenRouter]
  WS --> RTC[STUN / optional TURN]
```

```text
Client → Socket.IO event → socket auth → Zod validation
       → room authorization → message service → MongoDB persist
       → broadcast to room participants
```

- Messages are persisted before broadcast, ordered by database timestamps and deduplicated through a unique partial index on `(sender, clientMessageId)`.
- Client and server share payload contracts through the `@shared/*` path alias (`shared/types.ts`), so REST and Socket.IO shapes cannot drift silently.
- Access tokens carry `{ userId, sessionId }`; the session record is validated so revoked sessions stop working immediately.

## Project structure

```text
chat-app/
├── client/                     React SPA (Vite + TypeScript + Tailwind CSS 4)
│   ├── e2e/specs/              Playwright specs (chat, friends)
│   ├── public/                 Manifest, service worker, offline page, icons
│   ├── scripts/                Prerender, SEO check and asset generators
│   └── src/
│       ├── components/         Shared UI, auth, chat and settings components
│       ├── contexts/           Auth, Socket, Theme and Toast contexts
│       ├── data/               Static data (countries, cities, languages)
│       ├── features/           ai, discover, feed, friends, profile
│       ├── hooks/              Reusable hooks
│       ├── i18n/               i18next config and en/es/pt-BR/fr locales
│       ├── layouts/            Public and authenticated layouts
│       ├── lib/                API URL builder, IndexedDB offline storage
│       ├── pages/              Route pages
│       ├── providers/          Context providers (Auth, Socket, Theme)
│       ├── services/           REST client and push service
│       ├── types/              Re-exports from @shared/types
│       ├── utils/              Formatting, errors, sounds, gestures
│       └── __tests__/          Vitest component and hook tests
│
├── server/                     REST API + Socket.IO + WebRTC signaling
│   └── src/
│       ├── config/             Env validation, database, Cloudinary, logger
│       ├── controllers/        HTTP request handlers
│       ├── i18n/               Localized server-side copy (push, email)
│       ├── middleware/         Auth, rate limiting, uploads, errors
│       ├── models/             User, Room, Message, Post, Comment, Friendship,
│       │                       SavedPost, Session, ReadLog, PushSubscription
│       ├── routes/             Express route definitions
│       ├── scripts/            Maintenance scripts (purge deleted posts)
│       ├── services/           auth, message, post, room, friendship, ai, ...
│       ├── socket/             Messaging, typing, read, pin, preview, WebRTC
│       ├── types/              Server-side types
│       ├── utils/              Audit logging, SSRF guard, socket helpers
│       ├── validations/        Zod schemas for REST and Socket.IO payloads
│       └── index.ts            App bootstrap
│
├── shared/                     types.ts, i18n.ts, profile.ts, interests.ts, mentions.ts
├── docs/                       Screenshots used by this README
├── .github/workflows/ci.yml    Continuous integration
├── docker-compose.yml          MongoDB + server + Nginx client
├── server/Dockerfile           Multi-stage API image
├── client/Dockerfile           Multi-stage client image (Nginx)
├── client/nginx.conf           SPA fallback, gzip, proxying, noindex rules
├── railway.json                Railway backend config
├── nixpacks.toml               Railway build (Node 22)
└── client/netlify.toml         Netlify frontend config and API proxy
```

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 22+
- [MongoDB](https://www.mongodb.com/) 7+ (local instance or [Atlas](https://www.mongodb.com/atlas))
- [npm](https://www.npmjs.com/) (bundled with Node)
- [Docker](https://www.docker.com/) and Docker Compose (optional)

### 1. Clone the repository

```bash
git clone https://github.com/slowdroph/ConvoTalk.git
cd ConvoTalk
```

### 2. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 3. Configure the server environment

```bash
cd server
cp .env.example .env
```

Edit `server/.env` with your own values. At minimum:

```dotenv
MONGO_URI=mongodb://localhost:27017/convotalk
JWT_SECRET=<random string with at least 32 characters>
REFRESH_TOKEN_SECRET=<a different random string>
CLIENT_URL=http://localhost:5173
```

See [Environment variables](#environment-variables) for the full reference.

### 4. Run the application

#### Option A — Docker Compose

```bash
docker compose up --build
```

Starts MongoDB, the API and the Nginx-served client. The app is available at `http://localhost:8080`.

#### Option B — Local development

From the repository root:

```bash
npm run server   # API + Socket.IO on http://localhost:3001
npm run client   # Vite dev server on http://localhost:5173
```

Or run each workspace directly:

```bash
cd server && npm run dev
cd client && npm run dev
```

The Vite dev server proxies `/api` and `/socket.io` (including WebSocket upgrades) to `http://localhost:3001`, so `VITE_API_URL` can stay unset during development.

## Environment variables

The server validates required variables at startup and shuts down if any are missing. See `server/.env.example` for the template.

### Required

| Variable | Description |
| --- | --- |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Access-token secret; minimum 32 characters in production |
| `REFRESH_TOKEN_SECRET` | Refresh-token secret; must differ from `JWT_SECRET` in production |
| `CLIENT_URL` | Frontend URL used for CORS and email links; must be a valid `http(s)` URL |

### Optional

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | API listening port | `3001` |
| `CORS_ORIGINS` | Extra allowed origins, comma-separated | `CLIENT_URL` only |
| `TRUST_PROXY` | Express `trust proxy` setting (`true`, `false` or a number/string) | `2` in production, `loopback` otherwise |
| `COOKIE_SECURE` | Force the `Secure` flag on the refresh cookie | `true` in production |
| `COOKIE_SAMESITE` | Refresh-cookie `SameSite` policy (`lax`, `strict`, `none`) | `lax` |
| `EMAIL_FROM` | Sender for transactional email | `ConvoTalk <noreply@convotalk.live>` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (enables uploads) | — |
| `CLOUDINARY_API_KEY` | Cloudinary API key | — |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | — |
| `RESEND_API_KEY` | Resend key (enables verification/reset email) | — |
| `VAPID_PUBLIC_KEY` | Web Push public key | — |
| `VAPID_PRIVATE_KEY` | Web Push private key | — |
| `VAPID_SUBJECT` | Web Push contact | `mailto:admin@convotalk.com` |
| `LOG_LEVEL` | Pino level (`trace`, `debug`, `info`, `warn`, `error`, `fatal`) | `info` |
| `TURN_URL` | TURN relay URL (without it, calls are STUN-only) | — |
| `TURN_USERNAME` | TURN REST API username | — |
| `TURN_SECRET` | TURN REST API shared secret | — |
| `OPENROUTER_API_KEY` | Enables the AI assistant | — |
| `AI_ENABLED` | Explicitly disable AI features with `false` | `true` |
| `AI_MODEL` | Primary OpenRouter model | `nvidia/nemotron-3.5-super-vl:free` |
| `AI_FALLBACK_MODELS` | Comma-separated fallback models | `nvidia/nemotron-3-super-120b-a12b:free` |
| `AI_TIMEOUT_MS` | AI request timeout | `30000` |
| `AI_MAX_CONTEXT_MESSAGES` | Messages sent as context | `100` |
| `AI_SUMMARY_MAX_TOKENS` | Summary output limit | `1800` |
| `AI_SUGGESTIONS_MAX_TOKENS` | Suggestions output limit | `1500` |

Missing optional integrations degrade gracefully: without Cloudinary uploads are unavailable, without Resend transactional emails fail in the queue, without VAPID push is disabled and without `OPENROUTER_API_KEY` the AI endpoints report themselves as unavailable.

### Client environment

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Absolute API origin (for example `https://api.example.com`). When unset, the client uses same-origin `/api` and `/socket.io`, which is the recommended setup behind a reverse proxy. |

## Available scripts

| Location | Command | Description |
| --- | --- | --- |
| Root | `npm run client` | Start the Vite dev server |
| Root | `npm run server` | Start the API with hot reload |
| Client | `npm run dev` | Vite dev server (port 5173) |
| Client | `npm run build` | Type-check, build and prerender public pages |
| Client | `npm run lint` | Run ESLint |
| Client | `npm run preview` | Preview the production build |
| Client | `npm test` | Run Vitest once |
| Client | `npm run test:watch` | Run Vitest in watch mode |
| Client | `npm run verify:seo` | Validate generated SEO metadata |
| Server | `npm run dev` | Start with nodemon (TypeScript entrypoint) |
| Server | `npm run build` | Compile TypeScript |
| Server | `npm start` | Run the compiled server |
| Server | `npm test` | Run the Vitest suite |
| Server | `npm run purge:deleted-posts` | Purge soft-deleted post media |

## API overview

All protected routes require `Authorization: Bearer <access-token>`. Request and response shapes are defined in `shared/types.ts`.

| Group | Representative endpoints |
| --- | --- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/verify/:token`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/resend-verification` |
| Account | `GET /api/user/me`, `PUT /api/user/profile`, `PUT /api/user/about`, `PUT /api/user/location`, `PUT /api/user/preferences`, `PUT /api/user/password`, `PUT /api/user/avatar`, `DELETE /api/user/account` |
| Sessions | `GET /api/sessions`, `DELETE /api/sessions/:sessionId`, `DELETE /api/sessions` |
| Discovery | `GET /api/users/search`, `GET /api/users/discover`, `GET /api/users/suggestions`, `GET /api/user/:id/profile` |
| Feed | `GET/POST /api/posts`, `GET /api/posts/trending`, `GET /api/posts/search`, `GET /api/posts/saved`, `POST /api/posts/:id/like`, `POST /api/posts/:id/save`, `POST /api/posts/:id/vote`, `GET/POST /api/posts/:id/comments` |
| Friends | `GET /api/friends`, `GET /api/friends/requests`, `POST /api/friends/requests`, `POST /api/friends/requests/:id/accept`, `DELETE /api/friends/:userId`, `GET /api/friends/states` |
| Rooms | `GET /api/rooms`, `POST /api/rooms/direct`, `POST /api/rooms/group`, `POST /api/rooms/:id/join`, `POST /api/rooms/:id/leave`, `PUT /api/rooms/:id`, `PUT /api/rooms/:id/avatar` |
| Messages | `GET /api/messages/:roomId`, `GET /api/messages/search`, `POST /api/messages/:roomId/attachments`, `GET /api/messages/:roomId/export`, `GET /api/messages/:roomId/thread/:messageId` |
| Push | `GET /api/push/vapid-public-key`, `POST /api/push/subscribe`, `POST /api/push/unsubscribe` |
| Calls | `GET /api/webrtc/turn-credentials` |
| AI | `POST /api/ai/rooms/:roomId/summarize`, `POST /api/ai/rooms/:roomId/suggest-replies` |
| Link previews | `POST /api/links/preview` |
| Health | `GET /api/health` (readiness), `GET /api/health/live` (liveness) |

Real-time traffic uses explicit Socket.IO events, including `join`, `leave`, `message`, `reply`, `edit_message`, `delete_message`, `toggle_reaction`, `clear_conversation`, `pin_message`, `unpin_message`, `typing`, `read_messages`, `call:initiate`, `call:accept`, `call:reject`, `call:end`, `webrtc:offer` and `webrtc:answer`. Every payload is validated with a Zod schema before handling.

## Testing

### Unit & integration tests

```bash
# Server (integration tests backed by MongoDB Memory Server)
cd server && npm test

# Client (component and hook tests in jsdom)
cd client && npm test

# Client with coverage
cd client && npx vitest run --coverage
```

### End-to-end tests

Playwright drives Chromium against a real server and client:

```bash
cd client
npx playwright install --with-deps chromium
npx playwright test
```

`client/playwright.config.ts` starts the API on port `3100` and the Vite dev server on port `5174` automatically, without reusing existing servers. Override them with `E2E_SERVER_PORT` and `E2E_CLIENT_PORT` if needed.

### Continuous integration

`.github/workflows/ci.yml` runs on pushes and pull requests targeting `main` with three jobs:

1. **Server** — install, TypeScript build and tests against a MongoDB 7 service.
2. **Client** — install, lint, production build and tests with coverage.
3. **E2E** — install both workspaces and run Playwright.

## Deployment

The reference deployment uses a split frontend/backend topology:

- **Frontend (Netlify)** — `client/netlify.toml` serves the prerendered public pages and rewrites authenticated routes to the SPA shell. `/api/*` and `/socket.io/*` are proxied to the Railway backend, so the browser stays on one origin.
- **Backend (Railway)** — `railway.json` uses Nixpacks; `nixpacks.toml` installs Node 22 and builds `server/` before `npm start`.
- **Docker Compose** — `docker-compose.yml` runs MongoDB 7, the API and the Nginx client (`client/nginx.conf`) on port `8080`.
- **GitHub Actions** — the CI pipeline described above.

Both Dockerfiles use multi-stage builds; the API image runs as the non-root `node` user. The client image serves prerendered files with SPA fallback, gzip and `noindex` headers for private routes.

## Security

- Access tokens expire in 15 minutes; refresh tokens expire in 7 days, are stored hashed and rotated, and never reach client JavaScript.
- Passwords are hashed with bcryptjs.
- Dedicated REST rate limiters for auth, refresh/reset, search, posts, profile updates, uploads, AI and push, plus per-socket, per-IP and per-room limits on socket events.
- Zod validation on every REST endpoint and Socket.IO event.
- Helmet security headers with an explicit CSP and `frameAncestors: none`.
- Origin-restricted CORS with credentials.
- SSRF-hardened link previews: DNS pinning, private-IP rejection, redirect limits and response caching.
- Regex escaping for user-provided search input to prevent ReDoS/injection.
- Upload restrictions by MIME type and size (10 MB per attachment, 5 attachments per message).
- Startup validation of environment variables and graceful shutdown on `SIGTERM`/`SIGINT`.
- Secrets stay in `.env` files and are never committed.

## Internationalization

The interface ships in English (`en`), Spanish (`es`), Brazilian Portuguese (`pt-BR`) and French (`fr`). English is the default and is served without a path prefix; other locales use `/es`, `/pt-br` and `/fr`.

Language resolution order:

1. The account preference, when authenticated.
2. The language previously chosen on the device (`localStorage`).
3. The browser language.
4. English (`en`).

Changing the language is immediate. Signed-in users persist the choice to their account; visitors keep it locally. Dates, numbers and relative times use `Intl` formatters. Error responses carry stable codes that the client maps to translated messages, and push notifications are localized per recipient.

## Contributing

1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/my-feature`).
3. Keep changes focused and follow the existing structure.
4. Run the checks before committing:

   ```bash
   cd client && npm run lint && npm test
   cd ../server && npm run build && npm test
   ```

5. Commit with a descriptive message and open a pull request.

## License

Released under the [MIT License](LICENSE).
