# shoppingplace-backend

API for the ShoppingPlace storefront, agent console, and owner console. It follows the frontend at `shoppingplace-frontend` and listens on the URL that project already expects: `http://localhost:5000/api`.

## Stack

- Node.js 20+
- Express 4
- TypeScript
- Prisma 6 with SQLite for local development
- JWT auth for customers, agents, and the owner

SQLite is the local database so the API runs without Postgres or Docker. The schema uses portable types. When you want a server database, point `DATABASE_URL` at PostgreSQL (a compose file is included) and change the Prisma provider.

## Setup

```bash
npm install
npm run db:setup
npm run dev
```

Swagger UI is at [http://localhost:5000/api/docs](http://localhost:5000/api/docs). The OpenAPI document is at [http://localhost:5000/api/docs.json](http://localhost:5000/api/docs.json).

`db:setup` creates the SQLite file and loads the catalog, agents, sample orders, payouts, and promo codes that match the frontend mock.

## Demo logins

Every seeded account uses the password `Password123`.

| Role | Email |
| --- | --- |
| Owner | owner@shoppingplace.example |
| Customer | asha@example.com |
| Agent, Atelier North | leela@ateliernorth.example |
| Agent, Meadow Textiles | ishaan@meadow.example |
| Agent, Northline | kabir@northline.example |

Loom & Co is accepted but not activated. Activate it with `POST /api/auth/activate` and token `loom-demo-token`. The seeded token stays valid for 90 days so the setup path can be tried locally. A real acceptance email should expire in 72 hours.

## Routes in this setup

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Process and database check |
| POST | `/api/auth/register` | Customer registration |
| POST | `/api/auth/login` | Customer, agent, or owner login |
| POST | `/api/auth/activate` | One-time agent setup link |
| GET | `/api/auth/me` | Current user, `Authorization: Bearer` |
| GET | `/api/catalog/categories` | Category tiles |
| GET | `/api/catalog/products` | Listed products, with the storefront filters |
| GET | `/api/catalog/products/:slug` | Product detail |
| GET | `/api/store/home` | Banners, featured products, collections |
| GET | `/api/store/settings` | Store rules the storefront reads |
| POST | `/api/pricing/quote` | Cart totals, promo, and shipping |

Catalog query params match the storefront: `q`, `category`, `brand`, `seller`, `minRating`, `minPrice`, `maxPrice`, `sort`.

Successful responses use `{ "data": ... }`. Failures use `{ "error": { "code", "message" } }`.

## Layout

```text
src/
  config/        Environment
  domain/        Status values and cart pricing
  middleware/    Auth, validation, errors
  modules/       auth, catalog, store, pricing
prisma/
  schema.prisma  Customers, agents, catalog, orders, payouts
  seed.ts        Operating data from the frontend
```

Orders, child orders, commission lines, payouts, and recoveries are in the database. Checkout, agent fulfillment, and the owner ledger actions are the next modules. They should write through these tables rather than a second model.
