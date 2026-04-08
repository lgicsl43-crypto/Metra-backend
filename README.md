# Metra Backend

Anonymous social backend built with **NestJS**, **Supabase Postgres**, and **Socket.IO**. Deployed on **Railway**.

---

## Architecture

```
Client (mobile/web)
  │
  ├── REST API (NestJS on Railway)
  │     ├── POST   /api/v1/auth/anonymous
  │     ├── GET    /api/v1/ghosts/nearby
  │     ├── POST   /api/v1/ghosts/update-location
  │     ├── POST   /api/v1/chats
  │     ├── GET    /api/v1/chats
  │     ├── POST   /api/v1/messages
  │     ├── GET    /api/v1/messages/:chatId
  │     ├── POST   /api/v1/contacts/save
  │     ├── GET    /api/v1/contacts
  │     └── GET    /api/v1/health
  │
  └── WebSocket (Socket.IO)
        ├── join_chat        → join a chat room
        ├── leave_chat       → leave a chat room
        ├── send_message     → send + persist a message
        ├── receive_message  → broadcast to room (server → client)
        └── typing_indicator → broadcast to room (server → client)

Infrastructure
  ├── Supabase Auth   — anonymous user creation
  ├── Supabase Postgres — hosted database (TypeORM)
  └── Railway         — NestJS server hosting
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | NestJS 10 |
| Language | TypeScript 5 |
| Database | PostgreSQL (Supabase hosted) |
| ORM | TypeORM 0.3 |
| Auth | Supabase Auth + JWT (passport-jwt) |
| Real-time | Socket.IO 4 |
| Scheduling | @nestjs/schedule (cron) |
| Validation | class-validator + class-transformer |
| Rate limiting | @nestjs/throttler |
| Deployment | Railway (Docker) |

---

## Database Schema

```
users
  id UUID PK
  username VARCHAR(50) UNIQUE
  avatar_url TEXT
  is_anonymous BOOLEAN
  created_at / updated_at TIMESTAMPTZ

ghost_profiles
  id UUID PK
  user_id UUID FK → users.id
  display_name VARCHAR(50)
  avatar_url TEXT
  visibility_status ENUM(visible, hidden, ghost)
  latitude / longitude DECIMAL(9,6)
  last_seen_at TIMESTAMPTZ
  created_at / updated_at TIMESTAMPTZ

chats
  id UUID PK
  user1_id UUID FK → users.id   ← always the lexicographically smaller UUID
  user2_id UUID FK → users.id
  status ENUM(active, expired, saved)
  trust_score INT
  expires_at TIMESTAMPTZ
  last_message_at TIMESTAMPTZ
  created_at / updated_at TIMESTAMPTZ

messages
  id UUID PK
  chat_id UUID FK → chats.id
  sender_id UUID FK → users.id
  content TEXT
  status ENUM(sent, delivered, read)
  created_at TIMESTAMPTZ

saved_contacts
  id UUID PK
  saver_id UUID FK → users.id
  saved_user_id UUID FK → users.id
  chat_id UUID FK → chats.id
  nickname VARCHAR(50)
  created_at TIMESTAMPTZ
```

---

## Local Setup

### Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project (free tier is fine)

### 1. Clone and install

```bash
git clone https://github.com/your-org/metra-backend.git
cd metra-backend
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in your `.env`:

| Variable | Where to find it |
|---|---|
| `SUPABASE_URL` | Supabase Dashboard → Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Supabase Dashboard → Project Settings → API → anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Project Settings → API → service_role secret |
| `DATABASE_URL` | Supabase Dashboard → Project Settings → Database → URI (Session mode, port 5432) |
| `JWT_SECRET` | Supabase Dashboard → Project Settings → API → JWT Secret |

> **Important:** `JWT_SECRET` must be your Supabase JWT secret — the same one Supabase uses
> to sign tokens, so NestJS can validate them.

### 3. Run database migrations

```bash
npm run migration:run
```

This creates all tables, enums, indexes, and foreign key constraints in your Supabase Postgres.

### 4. Start development server

```bash
npm run start:dev
```

Server starts at `http://localhost:3000`. WebSocket available on the same port.

---

## API Reference

All endpoints are prefixed with `/api/v1`.

### Authentication

#### `POST /auth/anonymous`
Creates an anonymous user. No body required.

**Response 201:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "user": {
    "id": "uuid",
    "username": "silent_ghost_4821",
    "avatarUrl": "https://api.dicebear.com/7.x/bottts/svg?seed=silent_ghost_4821",
    "isAnonymous": true
  }
}
```

Pass the `token` as `Authorization: Bearer <token>` on all subsequent requests.

---

### Ghosts

#### `GET /ghosts/nearby?latitude=&longitude=&radiusKm=`
Returns visible ghost profiles within range (default 5km).

#### `POST /ghosts/update-location`
```json
{ "latitude": 51.5074, "longitude": -0.1278, "visibilityStatus": "visible" }
```

---

### Chats

#### `POST /chats`
Creates or retrieves a chat with another user.
```json
{ "recipientId": "uuid" }
```

#### `GET /chats`
Returns all chats for the authenticated user.

---

### Messages

#### `POST /messages` (REST fallback)
```json
{ "chatId": "uuid", "content": "Hello" }
```

#### `GET /messages/:chatId`
Returns message history for a chat.

---

### Contacts

#### `POST /contacts/save`
Saves the other participant as a contact. Marks the chat as `saved` (exempt from expiry).
```json
{ "chatId": "uuid", "nickname": "Optional nickname" }
```

#### `GET /contacts`
Returns all saved contacts.

---

## WebSocket

Connect with `Authorization` in handshake:

```javascript
const socket = io('https://your-railway-app.railway.app', {
  auth: { token: 'Bearer eyJ...' }
});

// Join a chat room before sending/receiving
socket.emit('join_chat', { chatId: 'uuid' });

// Send a message
socket.emit('send_message', { chatId: 'uuid', content: 'Hello ghost' });

// Listen for messages
socket.on('receive_message', (msg) => console.log(msg));

// Typing indicator
socket.emit('typing_indicator', { chatId: 'uuid', isTyping: true });
socket.on('typing_indicator', ({ userId, isTyping }) => { ... });

// Chat expired notification
socket.on('chat_expired', ({ chatId }) => { ... });
```

---

## Trust Score

Stored in `chats.trust_score`. Updated after every message.

| Component | Points |
|---|---|
| Per message | +1 (max 50) |
| Per 10 minutes of chat age | +1 (max 50) |
| **Maximum** | **100** |

Score is monotonically non-decreasing — it never goes down.

---

## Background Workers

**ChatExpiryWorker** — runs every 5 minutes.

- Finds all `active` chats where `expires_at < NOW()`
- Marks them as `expired`
- Emits `chat_expired` event to connected clients via WebSocket
- Idempotent — safe to run concurrently (guarded by in-memory lock)
- `saved` chats are never expired

---

## Testing

```bash
# All tests
npm test

# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration

# Coverage report
npm run test:cov
```

---

## Deployment on Railway

### First deploy

1. Push your code to GitHub
2. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**
3. Select your repository
4. Railway auto-detects the `Dockerfile` and `railway.json`

### Set environment variables on Railway

In your Railway project → **Variables**, add all variables from `.env.example`:

```
NODE_ENV=production
PORT=3000
SUPABASE_URL=...
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
DATABASE_URL=...
JWT_SECRET=...
JWT_EXPIRES_IN=30d
WS_CORS_ORIGIN=https://your-frontend-domain.com
CHAT_EXPIRY_HOURS=24
TRUST_SCORE_MAX=100
THROTTLE_TTL=60
THROTTLE_LIMIT=30
```

### Run migrations on Railway

In Railway → your service → **Shell** (or via Railway CLI):

```bash
npm run migration:run
```

Only needs to be run once. Re-running is safe (migrations track which have already run).

### Custom domain

Railway → your service → **Settings** → **Domains** → Generate or add your own.

---

## Project Structure

```
src/
├── main.ts                         # Bootstrap — CORS, validation, Socket.IO adapter
├── app.module.ts                   # Root module — global guards, filters, interceptors
├── health.controller.ts            # GET /health — Railway liveness probe
├── config/
│   ├── configuration.ts            # Typed config factories (app, db, jwt, supabase, throttle)
│   ├── config.module.ts
│   └── supabase.service.ts         # Supabase service-role admin client
├── database/
│   ├── database.module.ts          # TypeORM → Supabase Postgres via DATABASE_URL
│   ├── data-source.ts              # TypeORM CLI entry point
│   └── migrations/
│       └── 1700000000000-InitialSchema.ts
├── common/
│   ├── decorators/
│   │   ├── public.decorator.ts     # @Public() — opt out of JWT guard
│   │   └── current-user.decorator.ts
│   ├── guards/
│   │   ├── jwt-auth.guard.ts       # Global HTTP JWT guard
│   │   └── ws-jwt.guard.ts         # WebSocket JWT guard
│   ├── filters/
│   │   └── global-exception.filter.ts
│   └── interceptors/
│       └── logging.interceptor.ts
├── auth/                           # POST /auth/anonymous
├── users/                          # User lookup service
├── ghosts/                         # GET /ghosts/nearby, POST /ghosts/update-location
├── chats/                          # POST /chats, GET /chats
├── messages/                       # POST /messages, GET /messages/:chatId, WS gateway
├── contacts/                       # POST /contacts/save, GET /contacts
├── trust/                          # TrustService — scoring logic
└── workers/                        # ChatExpiryWorker — cron job

test/
├── unit/
│   ├── auth/auth.service.spec.ts
│   ├── trust/trust.service.spec.ts
│   ├── chats/chats.service.spec.ts
│   └── messages/messages.service.spec.ts
└── integration/
    ├── auth.integration.spec.ts
    ├── chats.integration.spec.ts
    └── messaging.integration.spec.ts
```

---

## Security Notes

- `SUPABASE_SERVICE_ROLE_KEY` is **never** sent to clients — server-side only
- `JWT_SECRET` must match your Supabase project JWT secret
- All endpoints except `POST /auth/anonymous` and `GET /health` require a valid JWT
- Input is validated and unknown properties are stripped on every request
- Rate limiting: 30 requests / 60 seconds per IP (configurable via env)
- WebSocket connections are rejected immediately if the token is missing or invalid
- Database connections use SSL (`rejectUnauthorized: false` for Supabase compatibility)
- Docker image runs as a non-root user
