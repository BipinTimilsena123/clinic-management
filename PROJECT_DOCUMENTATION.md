# Clinic Management Backend - Project Documentation

## 1. What This Project Does

The Clinic Management Backend is a REST API for a clinic. It connects patients and doctors for:

- account registration and login;
- doctor discovery;
- patient profiles;
- appointment requests and status changes;
- medical report upload, download, listing, and deletion;
- private doctor notes linked to appointments;
- email notifications; and
- API documentation through Swagger.

The system has two main user roles:

| Role | Main responsibilities |
|---|---|
| PATIENT | Maintains a personal profile, uploads reports, requests appointments, and views allowed records |
| DOCTOR | Reviews appointments, changes appointment status, views authorized patient data, and writes appointment notes |

The backend does not provide a graphical interface. Users access it through HTTP requests or Swagger UI.

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| Node.js 20+ | Runs the backend |
| Express.js | Handles HTTP routes and middleware |
| MySQL | Stores users, profiles, appointments, reports, and notes |
| mysql2/promise | Runs parameterized MySQL queries |
| JWT | Authenticates API users |
| bcrypt | Hashes passwords |
| Multer | Handles report file uploads |
| Nodemailer | Sends SMTP emails |
| Swagger UI and YAML | Displays interactive API documentation |
| Docker and Docker Compose | Runs the API and MySQL in containers |
| Jest and Supertest | Runs automated integration tests |

## 3. High-Level Architecture

```text
HTTP Client
    |
    v
Express Application
    |
    +-- Authentication middleware
    +-- Role middleware
    +-- Multer upload middleware
    +-- Route modules
    |      +-- Auth
    |      +-- Users
    |      +-- Appointments
    |      +-- Reports
    |      +-- Notes
    |
    +-- Service functions
    |      +-- Validation
    |      +-- Authorization
    |      +-- Business rules
    |      +-- Database operations
    |
    +-- MySQL database
    +-- Local uploads folder
    +-- SMTP email server
```

The application starts in [src/server.js](src/server.js), which opens the HTTP port. The middleware and routes are assembled in [src/app.js](src/app.js).

The source code is divided by responsibility:

- `src/config/` - environment values and MySQL connection pool;
- `src/middleware/` - authentication, roles, uploads, and errors;
- `src/modules/` - endpoint logic for each business area;
- `src/utils/` - reusable errors, async handling, and validation; and
- `db/` - schema and migrations.

## 4. Database Model

The schema is in [db/schema.sql](db/schema.sql).

```text
users
  |
  +-- one doctor_profiles record for a doctor
  |
  +-- one patient_profiles record for a patient
  |
  +-- many appointments as patient or doctor
  |
  +-- many medical_reports
  |
  +-- many doctor_notes
```

### Main Tables

| Table | Stores |
|---|---|
| `users` | Email, password hash, role, name, and creation time |
| `doctor_profiles` | Doctor specialization |
| `patient_profiles` | Date of birth, blood group, and allergies |
| `appointments` | Patient, doctor, date, reason, and status |
| `medical_reports` | Report title, original name, disk path, MIME type, size, and owner |
| `doctor_notes` | Note text and links to appointment, doctor, and patient |

### Appointment Statuses

```text
REQUESTED --> ACCEPTED --> COMPLETED
    |
    +--> REJECTED
```

Allowed transitions are:

- `REQUESTED` to `ACCEPTED`;
- `REQUESTED` to `REJECTED`;
- `ACCEPTED` to `COMPLETED`.

An appointment cannot be completed until the assigned doctor has created at least one doctor note.

## 5. Authentication and Authorization

### Login

Passwords are hashed with bcrypt and compared during login. A successful login returns a signed JWT. The token contains the user's ID and role.

Clients send the token as:

```http
Authorization: Bearer <token>
```

Authentication middleware verifies the token and sets:

```js
req.user = { id, role }
```

### Role Enforcement

The role middleware rejects requests if the logged-in user does not have the required role.

### Ownership and IDOR Protection

The API uses authorization checks, not only login:

- patients can change or view only their own profile;
- patients can list, download, and delete only their own reports;
- doctors can update only appointments assigned to them;
- doctors can add notes only to their own appointments;
- doctors can edit/delete only notes they created;
- a doctor can view a patient's profile or reports only after an accepted/completed appointment exists.

“IDOR” means insecure object reference: a user could otherwise change the ID in a URL or body to access another person's record.

## 6. Functional Workflows

### A. Registration

1. The client sends email, password, name, role, and optional specialization.
2. The role must be `PATIENT` or `DOCTOR`.
3. Doctor registration requires a specialization.
4. The password is hashed with bcrypt.
5. The user row is inserted.
6. A doctor profile or empty patient profile is created.
7. The database transaction is committed.

Duplicate email registration returns HTTP `409`.

### B. Appointment Request

1. A patient sends doctor ID, date, and reason.
2. The API verifies that the doctor exists.
3. The appointment is inserted with `REQUESTED` status.
4. The database transaction is committed.
5. The API attempts to email the doctor.

Email failure does not undo the appointment or fail the request.

### C. Appointment Status Change

1. A doctor loads the appointment.
2. The API verifies that this is the assigned doctor.
3. The state machine rejects invalid transitions.
4. A completion request requires at least one doctor note.
5. The database is updated and committed.
6. Acceptance or rejection sends the patient an email.
7. Completion sends no email.

### D. Medical Reports

1. A patient uploads one file and a required title.
2. Multer limits the file to 5 MB.
3. Allowed types are PDF, JPEG/JPG, and PNG.
4. The file is stored under `uploads/`.
5. The database stores the relative path and file metadata.

Reports can be:

- listed by the owner patient;
- listed for an eligible patient by an accepted/completed doctor relationship;
- downloaded only by the owning patient;
- deleted only by the owning patient.

Deleting a report removes the database row first. If the disk file is already missing or cannot be removed, the database operation still succeeds and the failure is logged.

### E. Doctor Notes

A doctor can add a note to an assigned appointment only when the appointment is `ACCEPTED` or `COMPLETED`.

Notes can be:

- added by the assigned doctor;
- read by the assigned doctor or appointment patient;
- updated or deleted only by the doctor who created the note.

The note business rules make notes an important prerequisite for appointment completion.

## 7. API Groups

Interactive documentation is available at:

- Swagger UI: `http://localhost:3000/docs`
- Raw OpenAPI YAML: `http://localhost:3000/swagger.yaml`

### Authentication

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register a patient or doctor |
| POST | `/api/auth/login` | Return a JWT and user data |

### Users and Profiles

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/doctors?specialization=...` | Search doctors by specialization |
| GET | `/api/patients/me/profile` | Patient reads own profile |
| PUT | `/api/patients/me/profile` | Patient updates own profile |
| GET | `/api/patients/:patientId/profile` | Authorized doctor reads a patient profile |

### Appointments

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/appointments` | Patient creates an appointment |
| GET | `/api/appointments` | Actor receives only assigned/owned appointments |
| PATCH | `/api/appointments/:id/status` | Assigned doctor changes status |
| POST | `/api/appointments/:id/notes` | Assigned doctor creates a note |
| GET | `/api/appointments/:id/notes` | Patient or assigned doctor reads notes |

### Reports

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/reports` | Patient uploads a titled report |
| GET | `/api/reports` | Patient or authorized doctor lists reports |
| GET | `/api/reports/:id/download` | Patient downloads own report |
| DELETE | `/api/reports/:id` | Patient deletes own report |

### Individual Notes

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/notes/:id` | Read an allowed note |
| PATCH | `/api/notes/:id` | Doctor updates own note |
| DELETE | `/api/notes/:id` | Doctor deletes own note |

### Health

`GET /api/health` currently returns a server-is-up response.

## 8. Error Format

Most errors return a consistent JSON structure:

```json
{
  "error": {
    "message": "Forbidden",
    "code": "FORBIDDEN"
  }
}
```

Common status codes:

| Status | Meaning |
|---|---|
| `400` | Validation or malformed request |
| `401` | Missing or invalid authentication |
| `403` | Authenticated user lacks permission |
| `404` | Record or file was not found |
| `409` | Conflict or invalid business transition |

Multer errors are converted into clean `400` JSON responses instead of raw stack traces.

## 9. Email Behavior

The mailer sends exactly three kinds of email:

1. new appointment request to the doctor;
2. acceptance to the patient; and
3. rejection to the patient.

No email is sent for `COMPLETED`.

Database changes happen before email calls. An SMTP failure is caught and logged. The API responds with `emailSent: false`, not a server failure.

## 10. Project Structure

```text
src/
  app.js                  Express setup and route mounting
  server.js               HTTP server startup
  config/
    env.js                Environment settings
    db.js                 MySQL pool
  db/
    schema.sql            Fresh database schema
    migrations/           Upgrade scripts
  middleware/
    auth.js               JWT verification
    requireRole.js        Role authorization
    upload.js             Multer and file constraints
    errorHandler.js       Consistent API errors
  modules/
    auth/                 Registration and login
    users/                Doctors and profiles
    appointments/         Appointments and state machine
    reports/              Report upload/list/download/delete
    notes/                Doctor notes
    notifications/        SMTP mailer
  utils/
    ApiError.js
    asyncHandler.js
    validators.js
tests/                    Jest and Supertest integration tests
swagger.yaml              OpenAPI specification
Dockerfile                API container image
docker-compose.yml        API and MySQL containers
```

## 11. Local Setup

### Requirements

- Node.js 20 or newer;
- MySQL 5.7+ or MySQL 8;
- npm.

### Steps

```bash
npm install
cp .env.example .env
mysql -u root -p < db/schema.sql
npm start
```

Open:

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/docs`
- Raw specification: `http://localhost:3000/swagger.yaml`

For development reload:

```bash
npm run dev
```

For tests:

```bash
npm test
```

## 12. Environment Variables

The application reads these values:

| Variable | Example purpose |
|---|---|
| `PORT` | HTTP port |
| `DB_HOST` | MySQL host |
| `DB_PORT` | MySQL port |
| `DB_USER` | MySQL user |
| `DB_PASSWORD` | MySQL password |
| `DB_NAME` | Database name |
| `JWT_SECRET` | Secret used to sign tokens |
| `JWT_EXPIRES_IN` | Token lifetime |
| `SMTP_HOST` | SMTP server |
| `SMTP_PORT` | SMTP port |
| `SMTP_SECURE` | Enable secure SMTP |
| `SMTP_USER` | SMTP username |
| `SMTP_PASSWORD` | SMTP password |
| `SMTP_FROM` | Sender address |

Do not commit real passwords or SMTP credentials.

## 13. Docker Deployment

Docker Compose runs MySQL and the API:

```bash
docker compose up --build
```

Stop and remove containers:

```bash
docker compose down
```

Add `-v` to remove the MySQL volume, but this permanently deletes database data:

```bash
docker compose down -v
```

### Current Docker Configuration Notes

Before relying on Docker Compose for a production-like deployment, review these configuration details:

- [docker-compose.yml](docker-compose.yml) uses database name `clinic`, while [db/schema.sql](db/schema.sql) creates and selects `clinic_management`. The Compose database environment should match the schema's database name.
- Compose uses `SMTP_PASS` and `MAIL_FROM`, while [src/config/env.js](src/config/env.js) reads `SMTP_PASSWORD` and `SMTP_FROM`. The variable names should match if SMTP is needed in containers.
- The JWT secret and database password are development placeholders and should be replaced with deployment secrets.

## 14. Database Migration

The migration adds the report title and doctor-notes table:

```bash
mysql -u <user> -p <db> < db/migrations/001_add_title_and_notes.sql
```

The migration README is in [db/migrations/README.md](db/migrations/README.md).

For a fresh database, [db/schema.sql](db/schema.sql) already includes the title column and doctor-notes table.

## 15. Testing

The test suite contains Jest and Supertest integration tests for:

- duplicate registration;
- doctor specialization;
- patient status-change authorization;
- appointment IDOR protection;
- invalid transitions;
- profile relationship gates;
- report upload and visibility;
- Multer missing, invalid-MIME, and oversized files;
- email-failure isolation behavior.

Tests use mock database behavior or mocked services where appropriate, and they should be run against an isolated test database for real database integration.

## 16. Important Business Assumptions

The project does not:

- perform conflict or double-booking checks;
- send notifications to in-app channels;
- prevent a completed/rejected appointment from receiving notes except as defined by the status rules;
- add a downloadable report if the local file is missing;
- expose a patient route that trusts a patient ID in query or body for a self-operation.

No double-booking check means two appointments may be created for the same doctor and time.

## 17. Quick Example Journey

1. Register a patient.
2. Register a doctor with a specialization.
3. Log in as both users.
4. The patient lists doctors.
5. The patient creates an appointment.
6. The doctor accepts the appointment.
7. The doctor adds an appointment note.
8. The doctor completes the appointment.
9. The patient uploads a titled PDF or PNG report.
10. The patient downloads or deletes the report.
11. The patient can read the appointment notes.
