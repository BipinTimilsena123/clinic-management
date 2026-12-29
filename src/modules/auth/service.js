import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool } from '../../config/db.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { validateRegister, validateLogin } from '../../utils/validators.js';

export async function register(body) {
  validateRegister(body);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const passwordHash = await bcrypt.hash(body.password, 10);
    let result;
    try {
      [result] = await connection.execute(
        'INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, ?, ?)',
        [body.email.trim().toLowerCase(), passwordHash, body.role, body.full_name]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'Email already registered', 'EMAIL_EXISTS');
      }
      throw error;
    }

    if (body.role === 'DOCTOR') {
      await connection.execute(
        'INSERT INTO doctor_profiles (user_id, specialization) VALUES (?, ?)',
        [result.insertId, body.specialization.trim()]
      );
    } else {
      await connection.execute(
        'INSERT INTO patient_profiles (user_id, date_of_birth, blood_group, allergies) VALUES (?, NULL, NULL, NULL)',
        [result.insertId]
      );
    }
    await connection.commit();
    return { id: result.insertId, email: body.email.trim().toLowerCase(), role: body.role, full_name: body.full_name };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function login(body) {
  validateLogin(body);
  const [rows] = await pool.execute(
    'SELECT id, email, password_hash, role, full_name FROM users WHERE email = ? LIMIT 1',
    [body.email.trim().toLowerCase()]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
  return {
    token,
    user: { id: user.id, email: user.email, role: user.role, full_name: user.full_name }
  };
}
