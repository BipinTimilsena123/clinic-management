# Complete the Clinic Management Backend — Full Spec Implementation

You are implementing the remaining requirements for a Clinic Management Backend API. The baseline implementation already exists (auth, users, appointments, email notifications, reports upload, edge-case handling). Your job is to extend it with the remaining features below **in one continuous run**.

## Hard Rules
- Do NOT stop for confirmation between files.
- Do NOT regenerate or rewrite working files — extend them with minimal diffs.
- Preserve EVERY existing edge case: IDOR protection, strict appointment state machine, doctor patient-profile gate, email failure isolation (commit before mailer, try/catch, never roll back), Multer single-file handling, duplicate email 409, doctor missing specialization 400, and the 3-email-only rule (no email on COMPLETED).
- No placeholders, no TODOs, no truncated code, no "rest unchanged" markers.
- Output every file in the Deliverables list at the end, in order.
- Every new endpoint enforces ownership + role with an inline comment stating the rule it enforces.
- All SQL uses `?` placeholders — never string concatenation.
- Every async controller is wrapped in `asyncHandler`. Errors flow to `errorHandler`.
- Output format per file: `### <relative/path>` followed by ONE fenced code block with the complete contents.

---

## Remaining Requirements (the delta from the complete spec)

1. **Download report** — patient owner fetches the stored file.
2. **Delete report** — patient owner deletes the DB row AND unlinks the stored file.
3. **Report upload constraints** — PDF, JPG/JPEG, PNG only; max 5 MB; **`title` is required** (new form field).
4. **Doctor notes** — assigned doctor adds a note to an appointment; patients and authorized doctors can read; patients cannot edit or delete.
5. **Completion gate** — an appointment can only be marked `COMPLETED` after the assigned doctor has added at least one note.
6. **Swagger/OpenAPI** — `swagger.yaml` at repo root + Swagger UI at `/docs`.
7. **Docker** — `Dockerfile` + `docker-compose.yml` for one-click deploy.
8. **README** — document all new endpoints, business rules, Docker, docs URL.
9. **Meaningful commits** — output a commit plan (do not run `git commit` yourself).

---

## Part A — Database migrations

Create `db/migrations/001_add_title_and_notes.sql` with exactly:

```sql
ALTER TABLE medical_reports
  ADD COLUMN title VARCHAR(255) NOT NULL DEFAULT '' AFTER patient_id;

CREATE TABLE doctor_notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL,
  doctor_id INT NOT NULL,
  patient_id INT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_notes_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_doctor FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_patient FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notes_appointment (appointment_id),
  INDEX idx_notes_doctor (doctor_id),
  INDEX idx_notes_patient (patient_id)
);
```

Create `db/migrations/README.md` explaining: apply in order with `mysql -u <user> -p <db> < db/migrations/001_add_title_and_notes.sql`.

Append the same statements to `db/schema.sql` so a fresh setup includes them.

---

## Part B — Reports module (title, download, delete)

Update `src/modules/reports/service.js`:

- `uploadReport`: read `req.body.title`, required, trim, non-empty, max 255 chars → else `throw new ApiError(400, 'title is required')`. Allowed MIME list exactly: `application/pdf`, `image/jpeg`, `image/jpg`, `image/png`. Insert `title`, `original_name`, `storage_path`, `mime_type`, `size_bytes`, `patient_id = req.user.id`. Return created row.
- `getReportForDownload(reportId, userId)`: `SELECT * FROM medical_reports WHERE id = ?` → not found → `ApiError(404, 'Report not found')`. Comment: `// IDOR protection: only the owning patient may download this report`. If `report.patient_id !== userId` → `ApiError(403, 'Forbidden')`. Check file exists with `fs.existsSync` → missing → `ApiError(404, 'File missing on disk')`. Return `{ report, absolutePath: path.resolve(report.storage_path) }`.
- `deleteReport(reportId, userId)`: same lookup + `404` + ownership `403`. Comment: `// Ownership check: patient may only delete own reports`. `DELETE FROM medical_reports WHERE id = ?` FIRST. Then inside its own try/catch, `fs.promises.unlink(path.resolve(report.storage_path))` — if unlink fails, log a warning and still return success (DB row already gone; do not roll back). Return `{ deleted: true, id: reportId }`.

Update `src/modules/reports/controller.js`:
- `upload` — passes `req.body.title` through.
- `download` — sets `Content-Type: report.mime_type`, `Content-Disposition: attachment; filename="<original_name>"`, `Content-Length: report.size_bytes`, then `res.sendFile(absolutePath)`.
- `remove` — calls `deleteReport`, returns `res.json({ deleted: true, id })`.

Update `src/modules/reports/routes.js`:
- `POST /api/reports` — `auth`, `requireRole('PATIENT')`, `upload.single('report')`, `controller.upload` (existing, keep).
- `GET /api/reports` — `auth`, `controller.list` (existing, keep).
- `GET /api/reports/:id/download` — `auth`, `requireRole('PATIENT')`, `controller.download`.
- `DELETE /api/reports/:id` — `auth`, `requireRole('PATIENT')`, `controller.remove`.

---

## Part C — Doctor notes module (new)

Create `src/modules/notes/service.js`:

- `createNote(appointmentId, doctorId, noteText)`:
  - Validate `noteText` — required, trim, non-empty, max 5000 chars → `ApiError(400, 'note is required')`.
  - `SELECT * FROM appointments WHERE id = ?` → not found → `ApiError(404, 'Appointment not found')`.
  - Comment: `// IDOR protection: only the assigned doctor may add notes to this appointment`. If `appointment.doctor_id !== doctorId` → `ApiError(403, 'Forbidden')`.
  - Comment: `// Business rule: notes may only be added to ACCEPTED or COMPLETED appointments`. If status not in `['ACCEPTED','COMPLETED']` → `ApiError(409, 'Notes can only be added to ACCEPTED or COMPLETED appointments')`.
  - Insert into `doctor_notes (appointment_id, doctor_id, patient_id, note)` with `appointment.patient_id`.
  - Return inserted row.
- `listNotes(appointmentId, userId)`:
  - Load appointment → `404` if missing.
  - Comment: `// Access rule: only the patient on this appointment or the assigned doctor may read notes`. Allowed if `appointment.patient_id === userId` OR `appointment.doctor_id === userId`, else `ApiError(403, 'Forbidden')`.
  - `SELECT dn.*, u.full_name AS doctor_name FROM doctor_notes dn JOIN users u ON u.id = dn.doctor_id WHERE dn.appointment_id = ? ORDER BY dn.created_at ASC`.
- `getNote(noteId, userId)`:
  - Join `doctor_notes`, `users`, `appointments`; not found → `404`.
  - Allowed if `app_patient_id === userId` OR `app_doctor_id === userId`, else `403`.
- `updateNote(noteId, doctorId, noteText)`:
  - Validate `noteText` (same as create). Load note → `404`. If `note.doctor_id !== doctorId` → `403`. `UPDATE doctor_notes SET note = ? WHERE id = ?`. Return updated row with `doctor_name`.
- `deleteNote(noteId, doctorId)`:
  - Load note → `404`. If `note.doctor_id !== doctorId` → `403`. `DELETE FROM doctor_notes WHERE id = ?`. Return `{ deleted: true, id: noteId }`.

Create `src/modules/notes/controller.js` with handlers: `create`, `listForAppointment`, `getOne`, `update`, `remove`.

Create `src/modules/notes/routes.js` exporting two routers:
- Router A (mounted at `/api/appointments`): `POST /:id/notes` — `auth`, `requireRole('DOCTOR')`, `controller.create`; `GET /:id/notes` — `auth`, `controller.listForAppointment`.
- Router B (mounted at `/api/notes`): `GET /:id` — `auth`, `controller.getOne`; `PATCH /:id` — `auth`, `requireRole('DOCTOR')`, `controller.update`; `DELETE /:id` — `auth`, `requireRole('DOCTOR')`, `controller.remove`.

Note: patients calling POST/PATCH/DELETE are blocked by `requireRole('DOCTOR')` → `403` (satisfies "patients cannot edit or delete doctor notes").

---

## Part D — Completion gate in appointments

Update `src/modules/appointments/service.js` — inside `updateStatus`, AFTER the ownership check (`appointment.doctor_id !== req.user.id → 403`) and AFTER the `canTransition(...)` check (`→ 409`), and BEFORE the `UPDATE` query, insert exactly:

```js
// Business rule: an appointment can only be COMPLETED after the assigned doctor has added at least one note
if (newStatus === 'COMPLETED') {
  const [noteRows] = await pool.execute(
    'SELECT 1 FROM doctor_notes WHERE appointment_id = ? LIMIT 1',
    [appointmentId]
  );
  if (noteRows.length === 0) {
    throw new ApiError(409, 'Cannot complete appointment without doctor notes');
  }
}
```

Do NOT touch the existing commit-before-mailer logic, the IDOR check, or the state machine. COMPLETED still sends no email.

---

## Part E — Wire routes + Swagger UI in `src/app.js`

- Import and mount the notes routers at `/api/appointments` and `/api/notes`.
- Mount Swagger UI at `/docs` using `swagger-ui-express` and `yamljs`:
  ```js
  import swaggerUi from 'swagger-ui-express';
  import YAML from 'yamljs';
  const swaggerDoc = YAML.load('./swagger.yaml');
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));
  app.get('/swagger.yaml', (req, res) =>
    res.type('application/yaml').sendFile(path.resolve('./swagger.yaml'))
  );
  app.use('/api/appointments', notesAppointmentRouter);
  app.use('/api/notes', notesRouter);
  ```
- Keep every existing middleware, CORS, JSON parser, and errorHandler unchanged.

---

## Part F — `swagger.yaml` (OpenAPI 3.0.3) at repo root

Include:
- `openapi: 3.0.3`, `info` (title "Clinic Management API", version "1.0.0", description), `servers: [{ url: "http://localhost:3000" }]`.
- `components.securitySchemes.bearerAuth`: `{ type: http, scheme: bearer, bearerFormat: JWT }`.
- `components.schemas`: User, DoctorProfile, PatientProfile, Appointment, MedicalReport, DoctorNote, Error.
- `components.responses`: BadRequest, Unauthorized, Forbidden, NotFound, Conflict.
- Paths — every endpoint with method, summary, description (stating the authorization rule), parameters, requestBody, responses, and `security: [{ bearerAuth: [] }]` on protected routes:
  - `POST /api/auth/register`
  - `POST /api/auth/login`
  - `GET /api/doctors` (query `specialization`)
  - `GET /api/patients/me/profile`
  - `PUT /api/patients/me/profile`
  - `GET /api/patients/{patientId}/profile`
  - `POST /api/appointments`
  - `GET /api/appointments`
  - `PATCH /api/appointments/{id}/status`
  - `POST /api/reports` (multipart/form-data: `report` file + `title` string)
  - `GET /api/reports`
  - `GET /api/reports/{id}/download`
  - `DELETE /api/reports/{id}`
  - `POST /api/appointments/{id}/notes`
  - `GET /api/appointments/{id}/notes`
  - `GET /api/notes/{id}`
  - `PATCH /api/notes/{id}`
  - `DELETE /api/notes/{id}`
- Status codes: 200/201 success, 400 validation, 401 unauth, 403 forbidden, 404 not found, 409 conflict.
- Each description must state the exact rule, e.g. "Doctor must have an ACCEPTED or COMPLETED appointment with the patient."

---

## Part G — Docker

`Dockerfile`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p uploads
EXPOSE 3000
CMD ["node", "src/server.js"]
```

`docker-compose.yml`:

```yaml
version: "3.9"
services:
  db:
    image: mysql:8.0
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: rootpass
      MYSQL_DATABASE: clinic
    ports:
      - "3306:3306"
    volumes:
      - db_data:/var/lib/mysql
      - ./db/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-uroot", "-prootpass"]
      interval: 5s
      timeout: 5s
      retries: 20
  app:
    build: .
    depends_on:
      db:
        condition: service_healthy
    environment:
      NODE_ENV: production
      PORT: 3000
      DB_HOST: db
      DB_PORT: 3306
      DB_USER: root
      DB_PASSWORD: rootpass
      DB_NAME: clinic
      JWT_SECRET: change-me-in-prod
      JWT_EXPIRES_IN: 1d
      UPLOAD_DIR: uploads
      SMTP_HOST: ""
      SMTP_PORT: "587"
      SMTP_USER: ""
      SMTP_PASS: ""
      MAIL_FROM: clinic@example.com
    ports:
      - "3000:3000"
    volumes:
      - ./uploads:/app/uploads
volumes:
  db_data:
```

`.dockerignore`:

```
node_modules
.env
.env.*
uploads
tests
.git
.gitignore
README.md
```

---

## Part H — README updates

Append to `README.md`:

- **API Changes** section listing every new endpoint with method + path + role.
- **Business Rules** section with:
  - "An appointment can only transition to `COMPLETED` after the assigned doctor has added at least one note."
  - "Patients cannot edit or delete doctor notes."
  - "Emails are sent for exactly three events: new request → doctor, acceptance → patient, rejection → patient. No email is sent on COMPLETED. Email failures never roll back the DB change; the API response includes `emailSent: true|false`."
  - "Reports: PDF, JPG/JPEG, PNG only; max 5 MB; `title` required."
- **Docs** section: Swagger UI at `http://localhost:3000/docs`; raw spec at `/swagger.yaml`; Postman collection at `postman/clinic-management.postman_collection.json`.
- **Docker** section: `docker compose up --build` then open `http://localhost:3000/docs`.
- **Migrations** section: `mysql -u <user> -p <db> < db/migrations/001_add_title_and_notes.sql`.

---

## Part I — `package.json`

Add to `dependencies`: `"swagger-ui-express": "^5.0.0"`, `"yamljs": "^0.3.0"`. Keep all existing deps and scripts unchanged.

---

## Part J — Postman collection (only if it exists)

If `postman/clinic-management.postman_collection.json` exists, add to "4. Medical Reports":
- `GET /api/reports/{{reportId}}/download` (Bearer {{patientToken}})
- `DELETE /api/reports/{{reportId}}` (Bearer {{patientToken}})

Add a new folder "6. Doctor Notes":
- `POST /api/appointments/{{appointmentId}}/notes` (Doctor, body `{ note }`)
- `GET /api/appointments/{{appointmentId}}/notes` (Doctor)
- `GET /api/appointments/{{appointmentId}}/notes` (Patient)
- `GET /api/notes/{{noteId}}` (Doctor)
- `PATCH /api/notes/{{noteId}}` (Doctor, body `{ note }`)
- `DELETE /api/notes/{{noteId}}` (Doctor)
- `PATCH /api/notes/{{noteId}}` (Patient → expect 403)
- `DELETE /api/notes/{{noteId}}` (Patient → expect 403)

Add collection variables `reportId` and `noteId` (empty defaults). If the Postman file doesn't exist, skip.

---

## Part K — Self-verification + commit plan (required at the end)

After generating all files, output:

### `## New Edge Cases — Implementation Map`

For each of the following, state `file.js → functionName` and the exact check:

1. Upload without `title` → 400
2. Upload with `title` + valid PDF → 201; DB row has `title`
3. Download own report → 200, `Content-Disposition` header, file streams
4. Download another patient's report → 403 (IDOR)
5. Download non-existent report → 404
6. Download report with missing file on disk → 404 clean message
7. Delete own report → 200; DB row gone; file unlinked
8. Delete another patient's report → 403
9. Delete report whose file is already missing → 200; DB row gone; warning logged
10. Patient POST note → 403
11. Doctor B POST note on Doctor A's appointment → 403
12. Doctor POST note on REQUESTED appointment → 409
13. Doctor POST note on REJECTED appointment → 409
14. Doctor POST note on ACCEPTED appointment → 201; DB row present
15. Patient GET notes on own appointment → 200
16. Doctor GET notes on own appointment → 200
17. Doctor B GET notes on Doctor A's appointment → 403
18. Patient GET notes on another patient's appointment → 403
19. Patient PATCH note → 403
20. Patient DELETE note → 403
21. Doctor B PATCH Doctor A's note → 403
22. Doctor B DELETE Doctor A's note → 403
23. Doctor PATCH own note → 200; `updated_at` changed
24. Doctor DELETE own note → 200; DB row gone
25. PATCH status ACCEPTED → COMPLETED with NO notes → 409
26. PATCH status ACCEPTED → COMPLETED WITH at least one note → 200
27. Regression: patient PATCH status → 403 (unchanged)
28. Regression: Doctor B PATCH Doctor A's appointment → 403 (unchanged)
29. Regression: invalid transitions → 409 (unchanged)
30. Regression: email failure after commit → 200/201 with `emailSent:false` (unchanged)
31. Regression: duplicate email → 409 (unchanged)
32. Regression: doctor missing specialization → 400 (unchanged)

If any item is NOT implemented, implement it before writing the summary.

### `## Commit Plan`

Output a list of commit messages (do NOT run `git commit` yourself):

1. `chore(db): add migration for report title and doctor_notes table`
2. `chore(db): update schema.sql to include doctor_notes and report title`
3. `feat(reports): require title on upload and support PDF/JPG/JPEG/PNG up to 5MB`
4. `feat(reports): add download and delete endpoints with ownership checks`
5. `feat(notes): add doctor notes module with authorization gates`
6. `feat(appointments): block COMPLETED transition until doctor notes exist`
7. `feat(docs): add swagger.yaml and /docs Swagger UI`
8. `chore(docker): add Dockerfile and docker-compose for one-click deploy`
9. `docs: update README with new endpoints, business rules, and Docker setup`
10. `test: add verification for new notes/reports/completion-gate edge cases`

### `## Submission Checklist`

Mark each item done or "manual step required":

- [ ] GitHub repo link — manual: push all commits
- [ ] README.md — generated (updated)
- [ ] db/schema.sql — generated (updated)
- [ ] swagger.yaml — generated
- [ ] Postman collection — updated if present, else manual
- [ ] .env.example — existing (verify complete)
- [ ] Dockerfile + docker-compose.yml — generated
- [ ] Deployed server — manual (optional)

---

## Deliverables — generate ALL of these in this exact order

1. `db/migrations/001_add_title_and_notes.sql`
2. `db/migrations/README.md`
3. Updated `db/schema.sql` (full file)
4. Updated `src/modules/reports/service.js` (full file)
5. Updated `src/modules/reports/controller.js` (full file)
6. Updated `src/modules/reports/routes.js` (full file)
7. `src/modules/notes/service.js`
8. `src/modules/notes/controller.js`
9. `src/modules/notes/routes.js`
10. Updated `src/modules/appointments/service.js` (full file — only the completion-gate insert is new; everything else identical to current)
11. Updated `src/app.js` (full file)
12. `swagger.yaml`
13. `Dockerfile`
14. `docker-compose.yml`
15. `.dockerignore`
16. Updated `README.md` (full file)
17. Updated `package.json` (full file)
18. `## New Edge Cases — Implementation Map`
19. `## Commit Plan`
20. `## Submission Checklist`

For each file: `### <path>` then ONE fenced code block with the COMPLETE contents. No truncation. No "unchanged" markers. No stopping to ask for confirmation. Begin now.
