import nodemailer from 'nodemailer';
import { env } from '../config/env';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const verificationUrl = `${env.FRONTEND_URL}/verify-email?token=${token}`;

  await transporter.sendMail({
    from: `"Matcha Dating" <${env.SMTP_FROM}>`,
    to: email,
    subject: 'Matcha - Verify Your Email Address',
    html: `
      <h2>Welcome to Matcha!</h2>
      <p>Please click the link below to verify your email address and activate your account:</p>
      <a href="${verificationUrl}" style="padding: 10px 20px; background-color: #e11d48; color: #fff; text-decoration: none; border-radius: 5px;">Verify Email</a>
      <p>Or copy and paste this URL into your browser:</p>
      <p><a href="${verificationUrl}">${verificationUrl}</a></p>
    `,
  });
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${token}`;

  await transporter.sendMail({
    from: `"Matcha Dating" <${env.SMTP_FROM}>`,
    to: email,
    subject: 'Matcha - Password Reset Request',
    html: `
      <h2>Reset Your Password</h2>
      <p>We received a request to reset your Matcha account password. Click the link below to proceed:</p>
      <a href="${resetUrl}" style="padding: 10px 20px; background-color: #2563eb; color: #fff; text-decoration: none; border-radius: 5px;">Reset Password</a>
      <p>Or copy and paste this URL into your browser:</p>
      <p><a href="${resetUrl}">${resetUrl}</a></p>
      <p>If you did not request this, please ignore this email.</p>
    `,
  });
}
