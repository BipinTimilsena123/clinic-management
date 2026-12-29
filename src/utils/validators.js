import { ApiError } from './ApiError.js';

export function requireFields(body, fields) {
  for (const field of fields) {
    if (body[field] === undefined || body[field] === null || body[field] === '') {
      throw new ApiError(400, `${field} is required`, 'VALIDATION_ERROR');
    }
  }
}

export function validateEmail(email) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'A valid email is required', 'VALIDATION_ERROR');
  }
}

export function validateRegister(body) {
  requireFields(body, ['email', 'password', 'full_name', 'role']);
  validateEmail(body.email);
  if (body.password.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters', 'VALIDATION_ERROR');
  }
  if (!['PATIENT', 'DOCTOR'].includes(body.role)) {
    throw new ApiError(400, 'role must be PATIENT or DOCTOR', 'VALIDATION_ERROR');
  }
  if (body.role === 'DOCTOR' && !body.specialization) {
    throw new ApiError(400, 'specialization is required for DOCTOR', 'VALIDATION_ERROR');
  }
}

export function validateLogin(body) {
  requireFields(body, ['email', 'password']);
  validateEmail(body.email);
}

export function validateAppointment(body) {
  requireFields(body, ['doctor_id', 'date', 'reason']);
  if (!Number.isInteger(Number(body.doctor_id)) || Number(body.doctor_id) <= 0) {
    throw new ApiError(400, 'A valid doctor_id is required', 'VALIDATION_ERROR');
  }
  if (Number.isNaN(Date.parse(body.date))) {
    throw new ApiError(400, 'A valid date is required', 'VALIDATION_ERROR');
  }
}

export function validateStatus(body) {
  requireFields(body, ['status']);
}
