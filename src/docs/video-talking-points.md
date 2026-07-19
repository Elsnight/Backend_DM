# Video Talking Points — RescateFresco API Demo

## 1. Authentication & Authorization
- Register a new user → show 201 response with both tokens.
- Register same email again → show 409 Conflict.
- Login with correct creds → 200 with access + refresh token.
- Login with wrong password → 401 generic "Invalid email or password" (no leak).
- Access `/api/auth/logout` without token → 401 TOKEN_MISSING.
- Use an expired token → 401 TOKEN_EXPIRED.
- CONSUMER tries POST `/api/offers` → 403 ROLE_NOT_ALLOWED.
- MERCHANT A tries to edit MERCHANT B's offer → 403 RESOURCE_NOT_OWNED.
- Reuse a rotated refresh token → 401 TOKEN_INVALID (family revoked).

## 2. FoodOffer CRUD
- MERCHANT creates an offer → 201 with full offer object.
- GET `/api/offers` with filters → paginated results.
- PUT offer with `offerPrice >= originalPrice` → 422 UNPROCESSABLE_ENTITY.
- PATCH `/api/offers/:id/status` → status changes.
- DELETE offer → soft delete (status = EXPIRED, record stays).

## 3. Caching (cache-aside pattern)
- First GET `/api/offers` → `meta.cache: "MISS"`.
- Repeat same request immediately → `meta.cache: "HIT"` and visibly faster.
- Create a new offer → repeat GET → `meta.cache: "MISS"` again (cache invalidated).

## 4. N+1 Query Fix
- Show the "before" code in `src/docs/n-plus-one-before.ts` (commented out).
- Show the "after" code in `src/routes/reservations/reservations.service.ts` (single `findMany` with nested `include`).
- Open Prisma query log (or use query counter middleware) → `/api/reservations/mine` issues exactly 1 query, not N+1.

## 5. Async Job Queue (BullMQ)
- Confirm a payment → response returns immediately with `notificationEnqueued: true`.
- Switch to worker terminal → show the worker log: `[FAKE MAILER] Pickup code notification sent`.
- Show the HTTP response returned before the worker processed the job.

## 6. Lazy vs Eager Loading
- GET `/api/users/profile` → returns only user fields (no favorites). Comment explains why: "lazy — loaded on demand."
- GET `/api/users/favorites` → eagerly loads all businesses. Comment explains: "eager — caller navigated to favorites page."

## 7. API Documentation
- Navigate to `http://localhost:3000/docs` → Swagger UI renders.
- Show the auth endpoints and offer CRUD schemas.

## 8. Automated Tests
- Run `npm test` → all tests pass (green).
- Show test names: registration, duplicate email, login, wrong password, token missing, token expired, role check, resource ownership, refresh rotation, and offer price validation.

## 9. Local Dev Experience
- `docker compose up` → Postgres and Redis start.
- `npx prisma db seed` → 3 roles, 3 categories, 1 business, 1 branch, 3 offers seeded.
- `npm run dev` → API starts on port 3000.
- `npm run worker` → notifications worker starts separately.

## 10. Security
- Show `.env.example` (no real secrets).
- Show pino redaction config in `src/config/logger.ts`.
- Point to `src/docs/security-notes.md` for BOLA and input validation write-ups.