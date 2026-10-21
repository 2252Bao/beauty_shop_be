# Beauty Shop Backend

Node.js, Express, TypeScript, Prisma, and PostgreSQL backend for a beauty shop management system.

## Requirements

- Node.js 20 or newer
- PostgreSQL

## Local setup

1. Clone the repository and install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and configure a local PostgreSQL database:

   ```powershell
   Copy-Item .env.example .env
   ```

   Set `DATABASE_URL` and `DIRECT_URL` to your own local database. Generate a unique `JWT_SECRET` with at least 32 random characters. Never use production credentials for local development.

3. Generate the Prisma client and apply the schema to your local development database:

   ```sh
   npm run prisma:generate
   npx prisma db push
   ```

4. Start the development server:

   ```sh
   npm run dev
   ```

The API defaults to `http://localhost:5000`. Check `GET /api/health` to verify the server and database.

## Seed development data

The seed creates sample roles, permissions, users, customer tiers, and customers. It updates the named fixture users' passwords and profile fields when rerun. Use only a disposable local/development database.

Set `SEED_COMMON_PASSWORD` in the current shell, then run `npm run db:seed`. For PowerShell:

```powershell
$env:SEED_COMMON_PASSWORD = Read-Host "Development-only seed password"
npm run db:seed
Remove-Item Env:SEED_COMMON_PASSWORD
```

The seed does not contain a default password. Do not point it at production or a shared database.

## API overview

- `GET /api/health`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh-token`
- `POST /api/v1/auth/change-password` (Bearer token required)
- `POST /api/v1/auth/logout` (Bearer token required)
- `/api/v1/users`
- `/api/v1/rbac`
- `/api/v1/customers`

User-management and RBAC administration endpoints require an authenticated `ADMIN` account.

## Secrets and collaboration

- `.env` and all `.env.*` files are ignored by Git. `.env.example` contains placeholders only.
- Never commit database URLs, JWT secrets, access/refresh tokens, seed passwords, or real customer/staff data.
- Each collaborator should create their own `.env` and use a separate local database.
- If a secret has ever been committed or shared, rotate it; deleting it in a later commit does not remove it from Git history.
