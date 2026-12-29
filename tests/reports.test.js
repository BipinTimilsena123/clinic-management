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

beforeEach(() => execute.mockReset());

describe('report upload and visibility', () => {
  test('missing report returns 400 JSON', async () => {
    const response = await request
      .post('/api/reports')
      .set('Authorization', `Bearer ${tokenFor(1, 'PATIENT')}`)
      .field('description', 'test');
    expect(response.status).toBe(400);
    expect(response.body.error).toBeDefined();
  });

  test('invalid MIME returns 400 JSON', async () => {
    const response = await request
      .post('/api/reports')
      .set('Authorization', `Bearer ${tokenFor(1, 'PATIENT')}`)
      .attach('report', Buffer.from('not an image'), {
        filename: 'report.txt',
        contentType: 'text/plain'
      });
    expect(response.status).toBe(400);
    expect(response.body.error).toBeDefined();
  });

  test('oversized report returns 400 JSON', async () => {
    const response = await request
      .post('/api/reports')
      .set('Authorization', `Bearer ${tokenFor(1, 'PATIENT')}`)
      .attach('report', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'large.pdf',
        contentType: 'application/pdf'
      });
    expect(response.status).toBe(400);
    expect(response.body.error).toBeDefined();
  });

  test('doctor without relationship is forbidden', async () => {
    execute.mockResolvedValueOnce([[], []]);
    const response = await request
      .get('/api/reports?patientId=2')
      .set('Authorization', `Bearer ${tokenFor(5, 'DOCTOR')}`);
    expect(response.status).toBe(403);
  });

  test('patient cannot request another patient reports', async () => {
    const response = await request
      .get('/api/reports?patientId=2')
      .set('Authorization', `Bearer ${tokenFor(1, 'PATIENT')}`);
    expect(response.status).toBe(403);
  });
});
