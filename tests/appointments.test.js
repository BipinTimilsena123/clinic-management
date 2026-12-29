import { jest } from '@jest/globals';

const execute = jest.fn();
const connection = {
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn(),
  execute
};
const pool = {
  execute,
  getConnection: jest.fn(async () => connection)
};

jest.unstable_mockModule('mysql2/promise', () => ({
  default: { createPool: () => pool }
}));

jest.unstable_mockModule('nodemailer', () => ({
  default: { createTransport: () => ({ sendMail: jest.fn(async () => ({ accepted: true })) }) }
}));

const { default: app } = await import('../src/app.js');
const jwt = (await import('jsonwebtoken')).default;
const supertest = (await import('supertest')).default;
const request = supertest(app);

const tokenFor = (id, role) => jwt.sign({ id, role }, process.env.JWT_SECRET || 'development-secret');

beforeEach(() => {
  execute.mockReset();
  connection.beginTransaction.mockReset();
  connection.commit.mockReset();
  connection.rollback.mockReset();
  connection.release.mockReset();
});

describe('appointment authorization', () => {
  test('patient cannot change appointment status', async () => {
    const response = await request
      .patch('/api/appointments/1/status')
      .set('Authorization', `Bearer ${tokenFor(1, 'PATIENT')}`)
      .send({ status: 'ACCEPTED' });
    expect(response.status).toBe(403);
  });

  test('doctor cannot update another doctor appointment', async () => {
    execute.mockResolvedValueOnce([[{
      id: 1,
      patient_id: 2,
      doctor_id: 99,
      status: 'REQUESTED',
      appointment_date: '2030-01-01',
      reason: 'Checkup'
    }], []]);

    const response = await request
      .patch('/api/appointments/1/status')
      .set('Authorization', `Bearer ${tokenFor(5, 'DOCTOR')}`)
      .send({ status: 'ACCEPTED' });
    expect(response.status).toBe(403);
  });

  test.each([
    ['REQUESTED', 'COMPLETED'],
    ['REJECTED', 'ACCEPTED'],
    ['COMPLETED', 'REJECTED']
  ])('invalid transition %s -> %s returns 409', async (from, to) => {
    execute.mockResolvedValueOnce([[{
      id: 1,
      patient_id: 2,
      doctor_id: 5,
      status: from,
      appointment_date: '2030-01-01',
      reason: 'Checkup'
    }], []]);

    const response = await request
      .patch('/api/appointments/1/status')
      .set('Authorization', `Bearer ${tokenFor(5, 'DOCTOR')}`)
      .send({ status: to });
    expect(response.status).toBe(409);
  });
});
