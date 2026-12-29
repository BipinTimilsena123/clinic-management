import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';

export async function uploadReport(patientId, file, title) {
  const normalizedTitle = typeof title === 'string' ? title.trim() : '';
  if (!normalizedTitle || normalizedTitle.length > 255) {
    if (file) fs.rmSync(file.path, { force: true });
    throw new ApiError(400, 'title is required');
  }

  const storagePath = path.posix.join('uploads', file.filename);
  try {
    const [result] = await pool.execute(
      `INSERT INTO medical_reports
       (patient_id, title, original_name, storage_path, mime_type, size_bytes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [patientId, normalizedTitle, file.originalname, storagePath, file.mimetype, file.size]
    );
    const [rows] = await pool.execute(
      'SELECT * FROM medical_reports WHERE id = ? LIMIT 1',
      [result.insertId]
    );
    return rows[0];
  } catch (error) {
    fs.rmSync(file.path, { force: true });
    throw error;
  }
}

export async function getReportForDownload(reportId, userId) {
  const [rows] = await pool.execute(
    'SELECT * FROM medical_reports WHERE id = ?',
    [reportId]
  );
  if (!rows[0]) throw new ApiError(404, 'Report not found');
  const report = rows[0];
  // IDOR protection: only the owning patient may download this report.
  if (Number(report.patient_id) !== Number(userId)) {
    throw new ApiError(403, 'Forbidden');
  }

  const absolutePath = path.resolve(report.storage_path);
  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(404, 'File missing on disk');
  }
  return { report, absolutePath };
}

export async function deleteReport(reportId, userId) {
  const [rows] = await pool.execute(
    'SELECT * FROM medical_reports WHERE id = ?',
    [reportId]
  );
  if (!rows[0]) throw new ApiError(404, 'Report not found');
  const report = rows[0];
  // Ownership check: patient may only delete own reports.
  if (Number(report.patient_id) !== Number(userId)) {
    throw new ApiError(403, 'Forbidden');
  }

  await pool.execute(
    'DELETE FROM medical_reports WHERE id = ?',
    [reportId]
  );

  try {
    await fs.promises.unlink(path.resolve(report.storage_path));
  } catch (error) {
    console.warn(`Could not unlink report file ${report.storage_path}:`, error.message);
  }
  return { deleted: true, id: reportId };
}

export async function listReports(user, query = {}) {
  if (user.role === 'PATIENT') {
    if (query.patientId && Number(query.patientId) !== Number(user.id)) {
      // Authorization check: a patient may only access their own reports.
      throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
    }
    const [rows] = await pool.execute(
      'SELECT * FROM medical_reports WHERE patient_id = ?',
      [user.id]
    );
    return rows;
  }

  if (user.role === 'DOCTOR') {
    if (!query.patientId) {
      throw new ApiError(400, 'patientId is required for doctor report access', 'VALIDATION_ERROR');
    }
    const patientId = Number(query.patientId);
    const [appointments] = await pool.execute(
      `SELECT 1 FROM appointments
       WHERE doctor_id = ? AND patient_id = ? AND status IN ('ACCEPTED','COMPLETED')
       LIMIT 1`,
      [user.id, patientId]
    );
    // Authorization check: doctors may only list reports of patients with accepted/completed appointments.
    if (!appointments[0]) throw new ApiError(403, 'Forbidden', 'FORBIDDEN');

    const [rows] = await pool.execute(
      'SELECT * FROM medical_reports WHERE patient_id = ?',
      [patientId]
    );
    return rows;
  }

  throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
}
