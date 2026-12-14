# Changelog

This project uses [Semantic Versioning](https://semver.org).

## 2.0.0 - 2026-12-14

### Breaking

- `POST /user` is removed. `POST /auth/login` creates the account.
- Only the owner can change or delete an account or tweet.
- Create returns 201. Delete returns 204. List routes are paginated.
- `JWT_SECRET` (32 characters or more) and `EMAIL_FROM` are required.
- The migrations are a new PostgreSQL baseline. Old databases must be baselined again.

### Added

- `POST /auth/logout`, `GET /health`, rate limits, input validation.
- Tests, CI, Docker image.

### Fixed

- The JWT secret was hardcoded.
- Invalid API tokens did not stop the request correctly.
- The email did not contain the code.
- Database errors could stop the process.

## 1.0.0

First version.
