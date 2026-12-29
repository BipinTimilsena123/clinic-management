# Clinic Management Backend API

## Authentication

The API uses JWT Bearer authentication. Send `Authorization: Bearer <token>` with protected requests. JWT signing and expiration are controlled by `JWT_SECRET` and `JWT_EXPIRES_IN`.

## Assumptions & Decisions

- Request bodies are validated with small manual validators in `src/utils/validators.js`; no additional validation library is used.
- Doctors may list reports only for patients who have an `ACCEPTED` or `COMPLETED` appointment with that doctor. The doctor must provide `?patientId=<id>`.
- The appointment API does not enforce double-booking or appointment conflicts.
- The doctors endpoint is protected with JWT authentication.
- Report uploads are stored in `uploads/` on local disk, and only the relative `uploads/<filename>` path is saved in the database.

## Email Notifications

The system sends emails for exactly three events:
1. New appointment request → to the doctor
2. Appointment accepted → to the patient
3. Appointment rejected → to the patient

No email is sent when an appointment is marked `COMPLETED` (not required by spec).
Email delivery happens after the DB commit; failures are logged and never roll back the DB change — the API response includes `emailSent: true|false` to indicate delivery status.

## Environment Variables

| Variable | Purpose |
|---|---|
| `PORT` | HTTP server port |
| `DB_HOST` | MySQL host |
| `DB_PORT` | MySQL port |
| `DB_USER` | MySQL user |
| `DB_PASSWORD` | MySQL password |
| `DB_NAME` | MySQL database name |
| `JWT_SECRET` | JWT signing secret |
| `JWT_EXPIRES_IN` | JWT lifetime |
| `SMTP_HOST` | SMTP server host |
| `SMTP_PORT` | SMTP server port |
| `SMTP_SECURE` | `true` for implicit TLS |
| `SMTP_USER` | SMTP username |
| `SMTP_PASSWORD` | SMTP password |
| `SMTP_FROM` | From header for emails |

## Setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and configure MySQL, JWT, and SMTP values.
4. Create the schema:
   ```bash
   mysql -u root -p < db/schema.sql
   ```
5. Start the API:
   ```bash
   npm start
   ```
6. For development with reload:
   ```bash
   npm run dev
   ```

## Tests

Configure `DB_NAME=clinic_test` or provide an isolated test database, then run:

```bash
npm test
```

## API Changes

| Method | Path | Role |
|---|---|---|
| GET | `/api/reports/:id/download` | PATIENT owner |
| DELETE | `/api/reports/:id` | PATIENT owner |
| POST | `/api/appointments/:id/notes` | Assigned DOCTOR |
| GET | `/api/appointments/:id/notes` | Assigned DOCTOR or appointment PATIENT |
| GET | `/api/notes/:id` | Assigned DOCTOR or appointment PATIENT |
| PATCH | `/api/notes/:id` | DOCTOR note owner |
| DELETE | `/api/notes/:id` | DOCTOR note owner |

## Business Rules

- An appointment can only transition to `COMPLETED` after the assigned doctor has added at least one note.
- Patients cannot edit or delete doctor notes.
- Emails are sent for exactly three events: new request to the doctor, acceptance to the patient, and rejection to the patient.
- No email is sent on `COMPLETED`.
- Email failures never roll back the DB change; the API response includes `emailSent: true|false`.
- Reports support PDF, JPG/JPEG, and PNG only, with a 5 MB maximum. A non-empty `title` is required for every upload.
- Patients may download and delete only reports they own.

## Docs

- Swagger UI: `http://localhost:3000/docs`
- Raw OpenAPI spec: `http://localhost:3000/swagger.yaml`
- Postman collection: `postman/clinic-management.postman_collection.json` (not present in this repository)

## Docker

Start the database and API:

```bash
docker compose up --build
```

Then open `http://localhost:3000/docs`.

## Migrations

Apply the report-title and doctor-notes migration in order:

```bash
mysql -u <user> -p <db> < db/migrations/001_add_title_and_notes.sql
```
