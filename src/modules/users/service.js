import { pool } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';

export async function listDoctors(specialization) {
  if (specialization) {
    const [rows] = await pool.execute(
      `SELECT u.id, u.full_name, dp.specialization
       FROM users u
       JOIN doctor_profiles dp ON dp.user_id = u.id
       WHERE u.role = 'DOCTOR'
         AND LOWER(dp.specialization) LIKE CONCAT('%', LOWER(?), '%')`,
      [specialization]
    );
    return rows;
  }

  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, dp.specialization
     FROM users u
     JOIN doctor_profiles dp ON dp.user_id = u.id
     WHERE u.role = 'DOCTOR'`
  );
  return rows;
}

export async function getOwnProfile(patientId) {
  const [rows] = await pool.execute(
    'SELECT user_id, date_of_birth, blood_group, allergies FROM patient_profiles WHERE user_id = ? LIMIT 1',
    [patientId]
  );
  if (!rows[0]) throw new ApiError(404, 'Patient profile not found', 'NOT_FOUND');
  return rows[0];
}

export async function updateOwnProfile(patientId, body) {
  await pool.execute(
    `UPDATE patient_profiles
     SET date_of_birth = ?, blood_group = ?, allergies = ?
     WHERE user_id = ?`,
    [body.date_of_birth ?? null, body.blood_group ?? null, body.allergies ?? null, patientId]
  );
  return getOwnProfile(patientId);
}

export async function getDoctorVisibleProfile(doctorId, patientId) {
  const [appointments] = await pool.execute(
    `SELECT 1 FROM appointments
     WHERE doctor_id = ? AND patient_id = ? AND status IN ('ACCEPTED','COMPLETED')
     LIMIT 1`,
    [doctorId, patientId]
  );
  // Authorization check: doctors may only view profiles linked by accepted/completed appointments.
  if (!appointments[0]) throw new ApiError(403, 'Forbidden', 'FORBIDDEN');

  const [profiles] = await pool.execute(
    'SELECT user_id, date_of_birth, blood_group, allergies FROM patient_profiles WHERE user_id = ? LIMIT 1',
    [patientId]
  );
  if (!profiles[0]) throw new ApiError(404, 'Patient profile not found', 'NOT_FOUND');
  return profiles[0];
}
