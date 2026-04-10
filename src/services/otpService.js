const nodemailer = require('nodemailer');
const Otp = require('../models/Otp');

// ─── Mailer setup ─────────────────────────────────────────────────────────────
// Uses Gmail SMTP (free, no credit card).
// For Gmail you need an App Password (not your account password):
//   Google Account → Security → 2-Step Verification → App Passwords → generate one
// Set SMTP_USER=you@gmail.com  SMTP_PASS=your-16-char-app-password  in .env
let _transporter;
const getTransporter = () => {
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return _transporter;
};

// ─── Generate & store OTP ─────────────────────────────────────────────────────
const createOtp = async (email) => {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  await Otp.deleteMany({ phone: email }); // reuse "phone" field as identifier
  await Otp.create({
    phone: email,
    otp,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 min
  });
  return otp;
};

// ─── Send OTP ─────────────────────────────────────────────────────────────────
const sendOtp = async (email) => {
  const otp = await createOtp(email);

  // Dev mode: just log it, no email sent
  if (!process.env.SMTP_USER || process.env.NODE_ENV === 'development') {
    console.log(`\n📧 [DEV] OTP for ${email}: ${otp}\n`);
    return { messageId: 'dev-mock' };
  }

  const html = `
    <div style="font-family:sans-serif;max-width:420px;margin:0 auto;padding:32px 24px;background:#f8fafc;border-radius:12px">
      <div style="text-align:center;margin-bottom:24px">
        <span style="font-size:40px">🛡️</span>
        <h2 style="margin:8px 0 0;color:#0f172a;font-size:1.3rem">FamilySafe</h2>
      </div>
      <p style="color:#475569;margin-bottom:8px;font-size:0.95rem">Your verification code is:</p>
      <div style="text-align:center;background:#fff;border:2px solid #e2e8f0;border-radius:10px;padding:20px;margin:16px 0">
        <span style="font-size:2.2rem;font-weight:700;letter-spacing:10px;color:#0f172a">${otp}</span>
      </div>
      <p style="color:#94a3b8;font-size:0.8rem;text-align:center">Expires in 10 minutes. Do not share this code.</p>
    </div>
  `;

  const info = await getTransporter().sendMail({
    from: `"FamilySafe" <${process.env.SMTP_USER}>`,
    to: email,
    subject: `${otp} — your FamilySafe verification code`,
    html,
  });

  console.log(`📧 OTP email sent to ${email}: ${info.messageId}`);
  return { messageId: info.messageId };
};

// ─── Verify OTP ───────────────────────────────────────────────────────────────
const verifyOtp = async (email, otp) => {
  const record = await Otp.findOne({ phone: email, otp, verified: false });
  if (!record || record.expiresAt < new Date()) return false;
  record.verified = true;
  await record.save();
  return true;
};

module.exports = { sendOtp, verifyOtp };
