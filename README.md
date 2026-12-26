# ClientTrack

ClientTrack is a small employee-only CRM for tracking customers, lead statuses, and follow-up notes. The frontend uses HTML, CSS, and vanilla JavaScript; the backend uses Node.js, Express, MongoDB, and Mongoose.

## Requirements

- Node.js 20 or newer
- npm
- A MongoDB Atlas cluster or a local MongoDB server

## Install and configure

1. Install dependencies from the project root:

   ```sh
   npm install
   ```

2. Copy `backend/.env.example` to `backend/.env`.
3. Set the environment variables in `backend/.env`:

   | Variable | Purpose |
   | --- | --- |
   | `PORT` | HTTP port; defaults to `3000`. |
   | `MONGODB_URI` | MongoDB connection string for the application database. |
   | `JWT_SECRET` | A private, randomly generated secret of at least 32 characters. |
   | `EMPLOYEE_SEED_NAME` | Name for the initial employee account. |
   | `EMPLOYEE_SEED_EMAIL` | Email for the initial employee account. |
   | `EMPLOYEE_SEED_PASSWORD` | Initial employee password; must be at least 12 characters. |

   Generate a suitable JWT secret locally with:

   ```sh
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   Do not commit `backend/.env` or share its contents. In MongoDB Atlas, create a database user and allow connections from the machine or deployment host running ClientTrack.

4. Create the initial employee account:

   ```sh
   npm run seed:employee
   ```

   The seed command does not overwrite an employee with the same email.

## Run locally

Start the development server:

```sh
npm run dev
```

Or start the regular server:

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000). Keep the server process running while using the app. The production cookie is marked `Secure` when `NODE_ENV=production`; local HTTP development intentionally omits that flag.

## Tests

Run the API integration suite:

```sh
npm test
```

Tests connect to MongoDB using `MONGODB_URI` but override the database name with a unique `clienttrack_test_...` database. They create and remove only their own records in that isolated database; they do not modify the application database's customer records. The MongoDB account used for tests must be allowed to create and write to that test database.

## API overview

All API responses use JSON. Errors have the form `{ "message": "..." }`.

### Authentication

- `POST /api/auth/login` — authenticate with `{ "email", "password" }`; sets an HTTP-only JWT cookie.
- `GET /api/auth/me` — return the current employee's public details.
- `POST /api/auth/logout` — revoke the employee's active JWT version and clear the cookie. Existing sessions for that employee are invalidated.
- `GET /api/health` — process health check.

### Customers and follow-ups

These routes require an authenticated employee:

- `GET /api/customers?search=...&status=...&page=1&limit=25` — list, search, filter, and paginate customers. `page` is positive; `limit` is 1–100. The response contains `customers` and pagination metadata (`page`, `limit`, `totalCustomers`, `totalPages`).
- `POST /api/customers` — create a customer.
- `GET /api/customers/:id` — retrieve one customer.
- `PUT /api/customers/:id` — update customer fields or lead status.
- `DELETE /api/customers/:id` — delete a customer.
- `GET /api/customers/:id/notes` — list follow-up notes.
- `POST /api/customers/:id/notes` — add a follow-up note.
- `PUT /api/customers/:id/notes/:noteId` — update a follow-up note.
- `DELETE /api/customers/:id/notes/:noteId` — delete a follow-up note.

Lead statuses are `New`, `Contacted`, `Converted`, and `Lost`.

### Dashboard

- `GET /api/dashboard/stats` — live status counts, conversion rate, recent customers, and recent follow-ups. Requires authentication.

## Deployment notes

- Deploy on a maintained Node.js 20+ host and run `npm ci` followed by `npm start`.
- Set `NODE_ENV=production`, `PORT`, `MONGODB_URI`, and `JWT_SECRET` in the host's secret/environment configuration. Configure the seed account variables only for the initial seed task; do not use them as deployment secrets longer than necessary.
- Put the Node process behind HTTPS. The application sets the authentication cookie's `Secure` flag in production; the TLS endpoint or trusted reverse proxy should also configure HSTS.
- Restrict Atlas network access to the deployment host. Use a least-privilege database user and enable managed backups.
- Serve the frontend and API from the same origin. No CORS allowance is needed; state-changing requests with a mismatched browser `Origin` are rejected.
- Keep `.env` files and database credentials out of source control, logs, and build artifacts.

## Production limitations

This is a small single-employee CRM, not a complete enterprise deployment package. Authentication attempts are not rate-limited, and the server uses plain process-level logging rather than a centralized monitoring/alerting service. Review operational limits, backups, TLS termination, and abuse controls for the target hosting environment before exposing it publicly.
