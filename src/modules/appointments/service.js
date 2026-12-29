import { pool } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { validateAppointment, validateStatus } from '../../utils/validators.js';
import { canTransition } from './stateMachine.js';
import {
  sendNewAppointmentEmail,
  sendAcceptanceEmail,
  sendRejectionEmail
} from '../notifications/mailer.js';

export async function createAppointment(patientId, body) {
  validateAppointment(body);
  const doctorId = Number(body.doctor_id);

  const [doctors] = await pool.execute(
    'SELECT u.id, u.email, u.full_name FROM users u WHERE u.id = ? AND u.role = ? LIMIT 1',
    [doctorId, 'DOCTOR']
  );
  if (!doctors[0]) throw new ApiError(400, 'Doctor not found', 'INVALID_DOCTOR');

  const connection = await pool.getConnection();
  let appointment;
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, reason, status)
       VALUES (?, ?, ?, ?, 'REQUESTED')`,
      [patientId, doctorId, body.date, body.reason]
    );
    const [rows] = await connection.execute(
      'SELECT * FROM appointments WHERE id = ? LIMIT 1',
      [result.insertId]
    );
    appointment = rows[0];
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  let emailSent = false;
  try {
    emailSent = await sendNewAppointmentEmail(doctors[0].email, appointment);
  } catch (error) {
    console.error('Failed to send new appointment email:', error);
  }

  return { appointment, emailSent };
}

export async function listAppointments(user) {
  if (user.role === 'PATIENT') {
    const [rows] = await pool.execute(
      'SELECT * FROM appointments WHERE patient_id = ?',
      [user.id]
    );
    return rows;
  }
  if (user.role === 'DOCTOR') {
    const [rows] = await pool.execute(
      'SELECT * FROM appointments WHERE doctor_id = ?',
      [user.id]
    );
    return rows;
  }
  throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
}

export async function updateAppointmentStatus(doctorId, appointmentId, body) {
  validateStatus(body);
  const newStatus = body.status;
  const [rows] = await pool.execute(
    'SELECT * FROM appointments WHERE id = ? LIMIT 1',
    [appointmentId]
  );
  const appointment = rows[0];
  if (!appointment) throw new ApiError(404, 'Appointment not found', 'NOT_FOUND');

  // Authorization check: a doctor may update only appointments assigned to that doctor.
  if (Number(appointment.doctor_id) !== Number(doctorId)) {
    throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
  }

  if (!canTransition(appointment.status, body.status)) {
    throw new ApiError(409, `Invalid status transition from ${appointment.status} to ${body.status}`, 'INVALID_TRANSITION');
  }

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

  const connection = await pool.getConnection();
  let updated;
  try {
    await connection.beginTransaction();
    await connection.execute(
      'UPDATE appointments SET status = ? WHERE id = ?',
      [body.status, appointmentId]
    );
    const [updatedRows] = await connection.execute(
      'SELECT * FROM appointments WHERE id = ? LIMIT 1',
      [appointmentId]
    );
    updated = updatedRows[0];
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  let emailSent = false;
  if (body.status !== 'COMPLETED') {
    try {
      const [patients] = await pool.execute(
        'SELECT u.email FROM users u WHERE u.id = ? LIMIT 1',
        [updated.patient_id]
      );
      if (patients[0]) {
        emailSent = body.status === 'ACCEPTED'
          ? await sendAcceptanceEmail(patients[0].email, updated)
          : await sendRejectionEmail(patients[0].email, updated);
      }
    } catch (error) {
      console.error('Failed to send appointment status email:', error);
    }
  }

  return { appointment: updated, emailSent };
}
