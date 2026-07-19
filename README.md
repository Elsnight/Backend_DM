# RescateFresco API

Food-rescue marketplace backend — a capstone project at Universidad de Montevideo.

## Prerequisites

- Node.js 20+
- Docker & Docker Compose

## Setup

```bash
# 1. Start infrastructure
docker compose up -d

# 2. Install dependencies
npm install

# 3. Copy environment variables
cp .env.example .env
# Edit .env with your secrets (or keep defaults for local dev)

# 4. Run database migrations
npx prisma migrate dev --name init

# 5. Seed demo data
npm run db:seed
```

## Running

```bash
# Start the API server (with hot reload)
npm run dev

# Start the notifications worker (separate terminal)
npm run worker
```

The API will be available at `http://localhost:3000`.

## Swagger Documentation

Once the server is running, visit `http://localhost:3000/docs` for the interactive API documentation.

## Demo Accounts (after seeding)

| Role     | Email                   | Password   |
|----------|-------------------------|------------|
| CONSUMER | consumer@example.com    | password1  |
| MERCHANT | merchant@example.com    | password1  |
| ADMIN    | admin@example.com       | password1  |

## Running Tests

```bash
npm test
```

## Project Structure

```
src/
├── app.ts                     # Express app setup
├── index.ts                   # Entry point
├── config/                    # Configuration (env, logger, db, redis)
├── middleware/                 # Auth, error handling, response helpers
├── routes/
│   ├── auth/                  # Register, login, refresh, logout
│   ├── offers/                # FoodOffer CRUD
│   ├── reservations/          # Reservation + N+1 fix
│   ├── payments/              # Payment confirmation + notification queue
│   ├── users/                 # Profile (lazy) & favorites (eager)
│   └── admin/                 # Block/unblock users, approve/suspend businesses
├── workers/                   # BullMQ notifications worker
├── test/                      # Jest + Supertest integration tests
└── docs/                      # Security notes, N+1 reference, video talking points
```

## API Endpoints

| Method | Path                          | Auth          | Description                |
|--------|-------------------------------|---------------|----------------------------|
| POST   | /api/auth/register            | Public        | Register a new user        |
| POST   | /api/auth/login               | Public        | Login                      |
| POST   | /api/auth/refresh             | Public        | Refresh access token       |
| POST   | /api/auth/logout              | Protected     | Logout                     |
| GET    | /api/offers                   | Public        | List food offers           |
| POST   | /api/offers                   | MERCHANT      | Create an offer            |
| GET    | /api/offers/:id               | Public        | Get offer details          |
| PUT    | /api/offers/:id               | MERCHANT      | Update an offer            |
| PATCH  | /api/offers/:id/status        | MERCHANT      | Update offer status        |
| DELETE | /api/offers/:id               | MERCHANT      | Soft-delete an offer       |
| POST   | /api/reservations             | CONSUMER      | Create a reservation       |
| GET    | /api/reservations/mine        | CONSUMER      | List my reservations       |
| POST   | /api/payments/confirm         | CONSUMER      | Confirm payment            |
| GET    | /api/users/profile            | Protected     | Get profile (lazy)         |
| GET    | /api/users/favorites          | Protected     | Get favorites (eager)      |
| PATCH  | /api/admin/users/:userId/block| ADMIN         | Block a user               |
| PATCH  | /api/admin/users/:userId/unblock| ADMIN       | Unblock a user             |
| PATCH  | /api/admin/businesses/:id/approve| ADMIN       | Approve a business         |
| PATCH  | /api/admin/businesses/:id/suspend| ADMIN       | Suspend a business         |