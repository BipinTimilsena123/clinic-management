import { pool } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';

function validateNoteText(noteText) {
  const normalized = typeof noteText === 'string' ? noteText.trim() : '';
  if (!normalized || normalized.length > 5000) {
    throw new ApiError(400, 'note is required');
  }
  return normalized;
}

export async function createNote(appointmentId, doctorId, noteText) {
  const note = validateNoteText(noteText);
  const [appointments] = await pool.execute(
    'SELECT * FROM appointments WHERE id = ?',
    [appointmentId]
  );
  if (!appointments[0]) throw new ApiError(404, 'Appointment not found');
  const appointment = appointments[0];

  // IDOR protection: only the assigned doctor may add notes to this appointment.
  if (Number(appointment.doctor_id) !== Number(doctorId)) {
    throw new ApiError(403, 'Forbidden');
  }
  // Business rule: notes may only be added to ACCEPTED or COMPLETED appointments.
  if (!['ACCEPTED', 'COMPLETED'].includes(appointment.status)) {
    throw new ApiError(409, 'Notes can only be added to ACCEPTED or COMPLETED appointments');
  }

  const [result] = await pool.execute(
    `INSERT INTO doctor_notes (appointment_id, doctor_id, patient_id, note)
     VALUES (?, ?, ?, ?)`,
    [appointmentId, doctorId, appointment.patient_id, note]
  );
  const [rows] = await pool.execute(
    `SELECT dn.*, u.full_name AS doctor_name
     FROM doctor_notes dn
     JOIN users u ON u.id = dn.doctor_id
     WHERE dn.id = ?`,
    [result.insertId]
  );
  return rows[0];
}

export async function listNotes(appointmentId, userId) {
  const [appointments] = await pool.execute(
    'SELECT * FROM appointments WHERE id = ?',
    [appointmentId]
  );
  if (!appointments[0]) throw new ApiError(404, 'Appointment not found');
  const appointment = appointments[0];

  // Access rule: only the patient on this appointment or the assigned doctor may read notes.
  if (
    Number(appointment.patient_id) !== Number(userId) &&
    Number(appointment.doctor_id) !== Number(userId)
  ) {
    throw new ApiError(403, 'Forbidden');
  }

  const [rows] = await pool.execute(
    `SELECT dn.*, u.full_name AS doctor_name
     FROM doctor_notes dn
     JOIN users u ON u.id = dn.doctor_id
     WHERE dn.appointment_id = ?
     ORDER BY dn.created_at ASC`,
    [appointmentId]
  );
  return rows;
}

export async function getNote(noteId, userId) {
  const [rows] = await pool.execute(
    `SELECT dn.*, u.full_name AS doctor_name,
            a.patient_id AS app_patient_id, a.doctor_id AS app_doctor_id
     FROM doctor_notes dn
     JOIN users u ON u.id = dn.doctor_id
     JOIN appointments a ON a.id = dn.appointment_id
     WHERE dn.id = ?`,
    [noteId]
  );
  if (!rows[0]) throw new ApiError(404, 'Note not found');
  const note = rows[0];
  if (
    Number(note.app_patient_id) !== Number(userId) &&
    Number(note.app_doctor_id) !== Number(userId)
  ) {
    throw new ApiError(403, 'Forbidden');
  }
  return note;
}

export async function updateNote(noteId, doctorId, noteText) {
  const noteValue = validateNoteText(noteText);
  const [rows] = await pool.execute(
    'SELECT * FROM doctor_notes WHERE id = ?',
    [noteId]
  );
  if (!rows[0]) throw new ApiError(404, 'Note not found');
  if (Number(rows[0].doctor_id) !== Number(doctorId)) {
    throw new ApiError(403, 'Forbidden');
  }

  await pool.execute(
    'UPDATE doctor_notes SET note = ? WHERE id = ?',
    [noteValue, noteId]
  );
  const [updated] = await pool.execute(
    `SELECT dn.*, u.full_name AS doctor_name
     FROM doctor_notes dn
     JOIN users u ON u.id = dn.doctor_id
     WHERE dn.id = ?`,
    [noteId]
  );
  return updated[0];
}

export async function deleteNote(noteId, doctorId) {
  const [rows] = await pool.execute(
    'SELECT * FROM doctor_notes WHERE id = ?',
    [noteId]
  );
  if (!rows[0]) throw new ApiError(404, 'Note not found');
  if (Number(rows[0].doctor_id) !== Number(doctorId)) {
    throw new ApiError(403, 'Forbidden');
  }

  await pool.execute(
    'DELETE FROM doctor_notes WHERE id = ?',
    [noteId]
  );
  return { deleted: true, id: noteId };
}
