# Twitter Backend

[![CI](https://github.com/oohsai/twitter-backend-app/actions/workflows/ci.yml/badge.svg)](https://github.com/oohsai/twitter-backend-app/actions/workflows/ci.yml)

A REST API for a simplified version of Twitter. It uses Node.js, TypeScript, Express, Prisma, PostgreSQL and Amazon SES. Login is passwordless: the API sends a one-time code by email.

## Highlights

- Passwordless login with single-use codes. The database stores only a hash of each code.
- Revocable API tokens.
- Owner-only changes, input validation and rate limits.
- Integration tests against PostgreSQL, CI and a Docker image.

```mermaid
flowchart LR
  Client --> API[Express API]
  API --> DB[(PostgreSQL)]
  API --> SES[Amazon SES]
```

## Requirements

- Node.js 22 or later
- PostgreSQL
- Amazon SES credentials and a verified sender address

## Setup

```sh
cp .env.sample .env   # then fill in the values
npm ci
npm run db:migrate
npm run dev
```

## API

All `/user` and `/tweet` routes need the header `Authorization: Bearer <token>`.

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/auth/login` | `email` | Sends a code. Creates the account if necessary. |
| POST | `/auth/authenticate` | `email`, `emailToken` | Returns `authToken`, valid for 12 hours. |
| POST | `/auth/logout` | | Revokes the token. |
| GET | `/user` | | Paginated. |
| GET | `/user/:id` | | Includes the latest 20 tweets. |
| PUT | `/user/:id` | `name`, `username`, `bio`, `image` | Own account only. |
| DELETE | `/user/:id` | | Own account only. Deletes its tweets. |
| POST | `/tweet` | `content`, `image` | `content` has 280 characters at most. |
| GET | `/tweet` | | Paginated. |
| GET | `/tweet/:id` | | |
| PUT | `/tweet/:id` | `content`, `image` | Own tweets only. |
| DELETE | `/tweet/:id` | | Own tweets only. |
| GET | `/health` | | Checks the database. |

For paginated routes, use `?limit=` (default 20, maximum 100). For the next page, set `?cursor=` to the last `id` that you received.

## Test

The tests write to the database in `DATABASE_URL`. Use a disposable database.

```sh
npm run db:migrate
npm run build
npm test
```

## Deploy

```sh
docker build -t twitter-backend .
docker run --rm --env-file .env twitter-backend npm run db:migrate
docker run -p 3000:3000 --env-file .env twitter-backend
```

Do not put quotation marks around the values in a file that you give to `--env-file`.

- Put the app behind a proxy that terminates TLS. Set `TRUST_PROXY`.
- The rate limits are in memory. Use a shared store before you run more than one instance.

## License

[ISC](LICENSE)
