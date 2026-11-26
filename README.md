# smartkitchen

Restaurant operations workspace built with React, Vite, a TypeScript/Hono API, Supabase Auth, and PostgreSQL.

## Local setup

Requirements: Node.js 20+, pnpm, and Docker Desktop or OrbStack.

1. Install packages with `pnpm install`.
2. Start the local Supabase stack with `pnpm db:start`.
3. Copy the local API URL, anon key, and service role key from `pnpm db:status` into an ignored `.env.local` file. Use `.env.example` as the template. Keep the service role key server-side; never add it to a `VITE_` variable.
4. Apply the schema with `pnpm db:reset`.
5. Seed the isolated public demo accounts with `pnpm seed:demo`.
6. Run the API and Vite together with `pnpm dev`.

Local Supabase Auth has email confirmation disabled so the seeded and local signup flows can be tested without an SMTP service. Hosted Supabase should use a verified email provider and confirmation links pointed at the deployed domain.

## Demo access

The sign-in page lists public Owner, Manager, Server, and Kitchen credentials. These accounts share only the `is_demo` Morrow House tenant. `pnpm seed:demo` is repeatable and recreates the demo snapshot. Supabase Cron resets that tenant daily at 02:00 UTC from inside Postgres; the reset function selects by `is_demo` and never accepts a restaurant ID from the request. Guest QR and kiosk actions can write only to the isolated demo tenant through demo-scoped capability tokens.

## Data and security model

- Each signup creates a restaurant, owner membership, profile, settings row, starter table layout, and starter menu in an Auth trigger.
- Restaurant records are normalized. Menu prices, order items, and payment amounts use integer paise; the UI converts them to rupees.
- The API uses Supabase SSR cookies with `HttpOnly`, `SameSite=Lax`, and `Secure` on hosted HTTPS. The browser does not receive a service role key or store bearer tokens.
- Every restaurant-owned relation carries a `restaurant_id`; composite foreign keys prevent rows from referencing another tenant's tables, menus, or orders. RLS scopes database reads and writes to active membership.
- The order creation and payment functions run as a database transaction and derive menu prices from the restaurant's menu. Client-submitted prices are ignored.
- Online payments are simulations for the isolated demo only. Customer workspaces may record cash payments; connect a payment provider before accepting real online payments.
- Staff invites should only be issued from authenticated manager workflows. Never share a service role key or invite token in a public channel.

## Migrations and deployment

Use `pnpm db:reset` locally to recreate the schema from `supabase/migrations`. Apply the migration to the dedicated hosted Supabase project after reviewing it. Configure these Vercel environment variables for Production and Preview:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Keep `SUPABASE_SERVICE_ROLE_KEY` out of Vercel. It is needed only for the local admin seed script and must never be a `VITE_` variable. Set the hosted Supabase Auth Site URL and redirect allowlist to the deployed SmartKitchen domain. Verify the email provider, cookie/session behavior, cron run history, backup policy, and tenant isolation before inviting restaurant customers.

The hosted demo uses Vercel Hobby for personal use and Supabase Free. Supabase Free projects can pause after a week of low activity, so this setup cannot promise uninterrupted always-on availability at no cost; see [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

## Checks

- `pnpm lint`
- `pnpm test`
- `pnpm test:e2e`
- `pnpm build`
