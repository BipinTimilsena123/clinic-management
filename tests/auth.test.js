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
const supertest = (await import('supertest')).default;
const request = supertest(app);

beforeEach(() => {
  execute.mockReset();
  connection.beginTransaction.mockReset();
  connection.commit.mockReset();
  connection.rollback.mockReset();
});

describe('auth integration', () => {
  test('DOCTOR registration without specialization returns 400', async () => {
    const response = await request.post('/api/auth/register').send({
      email: 'doctor@example.com',
      password: 'secret123',
      full_name: 'Dr Test',
      role: 'DOCTOR'
    });
    expect(response.status).toBe(400);
  });

  test('duplicate email returns 409', async () => {
    execute.mockRejectedValueOnce({ code: 'ER_DUP_ENTRY' });
    const response = await request.post('/api/auth/register').send({
      email: 'patient@example.com',
      password: 'secret123',
      full_name: 'Patient',
      role: 'PATIENT'
    });
    expect(response.status).toBe(409);
  });
});
