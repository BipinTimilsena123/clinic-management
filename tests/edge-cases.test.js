import { jest } from '@jest/globals';

const execute = jest.fn();
const connection = {
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn(),
  execute
};
const pool = { execute, getConnection: jest.fn(async () => connection) };
const sendMail = jest.fn(async () => ({ accepted: true }));

jest.unstable_mockModule('mysql2/promise', () => ({
  default: { createPool: () => pool }
}));
jest.unstable_mockModule('nodemailer', () => ({
  default: { createTransport: () => ({ sendMail }) }
}));

const { default: app } = await import('../src/app.js');
const jwt = (await import('jsonwebtoken')).default;
const supertest = (await import('supertest')).default;
const request = supertest(app);
const tokenFor = (id, role) => jwt.sign({ id, role }, process.env.JWT_SECRET || 'development-secret');

beforeEach(() => {
  execute.mockReset();
  sendMail.mockReset();
  sendMail.mockResolvedValue({ accepted: true });
  connection.beginTransaction.mockReset();
  connection.commit.mockReset();
  connection.rollback.mockReset();
  connection.release.mockReset();
});

describe('required edge cases', () => {
  test('doctor patient profile requires accepted/completed relationship', async () => {
    execute.mockResolvedValueOnce([[], []]);
    const response = await request
      .get('/api/patients/2/profile')
      .set('Authorization', `Bearer ${tokenFor(5, 'DOCTOR')}`);
    expect(response.status).toBe(403);
  });

  test('email failure after status commit does not roll back or fail response', async () => {
    execute
      .mockResolvedValueOnce([[{
        id: 1,
        patient_id: 2,
        doctor_id: 5,
        status: 'REQUESTED',
        appointment_date: '2030-01-01',
        reason: 'Checkup'
      }], []])
      .mockResolvedValueOnce([[{
        id: 1,
        patient_id: 2,
        doctor_id: 5,
        status: 'ACCEPTED',
        appointment_date: '2030-01-01',
        reason: 'Checkup'
      }], []])
      .mockResolvedValueOnce([[{ email: 'patient@example.com' }], []]);
    sendMail.mockRejectedValueOnce(new Error('SMTP unavailable'));

    const response = await request
      .patch('/api/appointments/1/status')
      .set('Authorization', `Bearer ${tokenFor(5, 'DOCTOR')}`)
      .send({ status: 'ACCEPTED' });

    expect(connection.commit).toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.body.emailSent).toBe(false);
  });

  test('patient mutation only mutates own profile', async () => {
    execute.mockResolvedValueOnce([[{
      user_id: 1,
      date_of_birth: '1990-01-01',
      blood_group: 'O+',
      allergies: 'None'
    }], []]);
    execute.mockResolvedValueOnce([[{
      user_id: 1,
      date_of_birth: '1991-02-02',
      blood_group: 'A+',
      allergies: 'Pollen'
    }], []]);

    const response = await request
      .put('/api/patients/me/profile')
      .set('Authorization', `Bearer ${tokenFor(1, 'PATIENT')}`)
      .send({ date_of_birth: '1991-02-02', blood_group: 'A+', allergies: 'Pollen' });

    expect(response.status).toBe(200);
    expect(execute.mock.calls.some(([sql, params]) =>
      String(sql).includes('WHERE user_id = ?') && params.at(-1) === 1
    )).toBe(true);
  });
});
