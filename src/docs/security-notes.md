# Security Notes — RescateFresco API

## HTTPS Enforcement in Production

In production, TLS termination should be handled at the reverse proxy or hosting
platform level, not by the Node.js application itself. Recommended approaches:

- **Render / Railway / Fly.io**: These platforms provide automatic TLS certificates
  and HTTPS termination for all custom domains. No additional configuration is
  needed inside the application.
- **Self-hosted (Nginx + Let's Encrypt)**: Use Certbot to obtain free TLS
  certificates from Let's Encrypt and configure Nginx to terminate HTTPS. The
  Express app listens on a local-only port (e.g., 3000) behind the Nginx reverse
  proxy. The proxy or platform should also enforce HTTP‑to‑HTTPS redirects and
  set the `Strict-Transport-Security` header.

The Express app does not serve HTTPS directly — it delegates to the infrastructure
layer, which is the standard practice for production Node.js deployments.

## Known Security Risks and Mitigations

### 1. Broken Object-Level Authorization (BOLA)

BOLA occurs when an API does not verify that the authenticated user owns or is
authorized to access the resource identified by a URL parameter (e.g.,
`PUT /api/offers/:id`). An attacker could tamper with the `:id` to access or modify
another merchant's offer.

**Mitigation in this codebase**: The `requireOwnership` middleware (and inline
checks in the offer routes) fetches the `businessId` from the requested resource's
branch and compares it against `req.user.businessId` (set from the JWT at login).
If they don't match, a `403 RESOURCE_NOT_OWNED` error is returned. This happens
on every mutating endpoint for merchant-owned resources, ensuring that even if an
attacker forges a valid JWT for role `MERCHANT`, they cannot access resources
belonging to another business.

### 2. Insufficient Input Validation / Injection

Without rigorous input validation, an attacker could send malformed payloads,
SQL injection via raw queries, or cause unexpected application behavior by
supplying out-of-range values.

**Mitigation in this codebase**: All request payloads are validated with **Zod
schemas** before reaching business logic. The schemas enforce:
- Correct types (string, number, UUID format, datetime format)
- String length limits (e.g., max 500 chars for descriptions)
- Numeric ranges (positive integers, positive decimals)
- Business rules via `.refine()` (e.g., `offerPrice < originalPrice`)

The Prisma ORM parameterizes all queries, eliminating SQL injection vectors.
No raw SQL is used in application code. Additionally, the logger redacts
sensitive fields (passwords, tokens, hashes) so secrets are never leaked in
log output.