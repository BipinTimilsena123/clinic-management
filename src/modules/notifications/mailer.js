import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

const transporter = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined
    })
  : null;

async function sendEmail(subject, text) {
  if (!transporter) {
    console.error('Email not sent: SMTP_HOST is not configured');
    return false;
  }

  try {
    await transporter.sendMail({ from: env.smtp.from, to: text.to, subject, text: text.body });
    return true;
  } catch (error) {
    console.error('Email send failed:', error);
    return false;
  }
}

export async function sendNewAppointmentEmail(doctorEmail, appointment) {
  return sendEmail('New appointment request', {
    to: doctorEmail,
    body: `A new appointment has been requested for ${appointment.appointment_date}. Reason: ${appointment.reason}`
  });
}

export async function sendAcceptanceEmail(patientEmail, appointment) {
  return sendEmail('Appointment accepted', {
    to: patientEmail,
    body: `Your appointment scheduled for ${appointment.appointment_date} was accepted.`
  });
}

export async function sendRejectionEmail(patientEmail, appointment) {
  return sendEmail('Appointment rejected', {
    to: patientEmail,
    body: `Your appointment scheduled for ${appointment.appointment_date} was rejected.`
  });
}
