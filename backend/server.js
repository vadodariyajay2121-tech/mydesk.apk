const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const geoip = require('geoip-lite');
const multer = require('multer');
const AdmZip = require('adm-zip');
const PDFDocument = require('pdfkit');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const JWT_SECRET = process.env.JWT_SECRET || 'change_me_in_prod';
const upload = multer({ storage: multer.memoryStorage() });

const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});

// Middleware: Verify JWT + Active Session in DB
async function authenticate(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const { rows } = await pool.query(
      'SELECT l.is_active, u.status, u.role, u.permissions FROM login_logs l JOIN users u ON u.id = l.user_id WHERE l.session_token = $1',
      [token]
    );
    if (!rows[0] || !rows[0].is_active || rows[0].status === 'suspended') {
      return res.status(401).json({ error: 'Session revoked or account suspended' });
    }
    req.user = { ...decoded, role: rows[0].role, permissions: rows[0].permissions };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// Login + Real-Time Email Alert
app.post('/api/auth/login', async (req, res) => {
  const { email, password, deviceType, browserOs } = req.body;
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'Account suspended by Server User' });
  }

  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '12h' });
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const geo = geoip.lookup(ip);
  const location = geo ? `${geo.city}, ${geo.region}, ${geo.country}` : 'Unknown Location';

  await pool.query(
    'INSERT INTO login_logs (user_id, ip_address, location, device_type, browser_os, session_token) VALUES ($1,$2,$3,$4,$5,$6)',
    [user.id, ip, location, deviceType || 'Desktop', browserOs || req.headers['user-agent'], token]
  );

  // Notify Server User
  const SERVER_ADMIN_EMAIL = 'vadodariyajay2121@gmail.com';
  const adminRes = await pool.query("SELECT email FROM users WHERE email = $1 OR role = 'server_user' LIMIT 1", [SERVER_ADMIN_EMAIL]);
  if (adminRes.rows[0] && process.env.SMTP_HOST) {
    mailer.sendMail({
      to: adminRes.rows[0].email,
      subject: `MyDesk Login Alert: ${user.name} (${user.role})`,
      text: `${user.name} logged in at ${new Date().toISOString()} from IP ${ip} (${location}) on ${deviceType}.`
    }).catch(console.error);
  }

  res.json({ token, user: { id: user.id, name: user.name, role: user.role, permissions: user.permissions } });
});

// Admin: Force Logout Session
app.post('/api/admin/sessions/:token/revoke', authenticate, async (req, res) => {
  if (req.user.role !== 'server_user') return res.status(403).json({ error: 'Forbidden' });
  await pool.query('UPDATE login_logs SET is_active = FALSE, revoked_at = NOW() WHERE session_token = $1', [req.params.token]);
  res.json({ ok: true });
});

// Admin: Block / Unblock Sub User
app.patch('/api/admin/users/:id/status', authenticate, async (req, res) => {
  if (req.user.role !== 'server_user') return res.status(403).json({ error: 'Forbidden' });
  const { status } = req.body;
  await pool.query('UPDATE users SET status = $1 WHERE id = $2', [status, req.params.id]);
  if (status === 'suspended') {
    await pool.query('UPDATE login_logs SET is_active = FALSE, revoked_at = NOW() WHERE user_id = $1', [req.params.id]);
  }
  res.json({ ok: true });
});

// TRACES ZIP-to-PDF Endpoint
app.post('/api/traces/convert', authenticate, upload.single('file'), async (req, res) => {
  const { tan, quarter, formType } = req.body;
  let textData = '';
  if (req.file.originalname.endsWith('.zip')) {
    const zip = new AdmZip(req.file.buffer);
    const entry = zip.getEntries().find(e => e.entryName.endsWith('.txt'));
    textData = entry ? entry.getData().toString('utf8') : '';
  } else {
    textData = req.file.buffer.toString('utf8');
  }
  const outZip = new AdmZip();
  const lines = textData.trim().split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    const [pan, name, gross, tds] = line.split('|');
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.fontSize(16).text(`TDS/TCS Certificate (${formType})`, 50, 50);
    doc.fontSize(12).text(`TAN: ${tan} | Quarter: ${quarter}\nPAN: ${pan}\nDeductee: ${name}\nGross: ${gross} | TDS: ${tds}`, 50, 90);
    doc.end();
    await new Promise(r => doc.on('end', r));
    const cleanName = (name || 'Deductee').replace(/[^a-zA-Z0-9]/g, '');
    outZip.addFile(`${pan}_${cleanName}_${quarter}_${formType}.pdf`, Buffer.concat(chunks));
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename=TRACES_${quarter}.zip`);
  res.send(outZip.toBuffer());
});

app.listen(process.env.PORT || 4000, () => console.log('MyDesk Backend running'));
