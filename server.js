require('dotenv').config();
const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'ganti-secret-ini-di-production';

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Inisialisasi tabel database secara otomatis ----------
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cycles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date DATE NOT NULL,
      end_date DATE,
      notes TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_cycles_user_id ON cycles(user_id);`);
  console.log('Database siap.');
}

// ---------- Middleware autentikasi ----------
function authMiddleware(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Belum login' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Sesi tidak valid, silakan login kembali' });
  }
}

function setAuthCookie(res, userId) {
  const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
}

// ---------- AUTH ROUTES ----------
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password minimal 6 karakter' });
    }
    const existing = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Username sudah dipakai' });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
      [username, hash]
    );
    setAuthCookie(res, result.rows[0].id);
    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Username atau password salah' });
    }
    const user = result.rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(400).json({ error: 'Username atau password salah' });
    }
    setAuthCookie(res, user.id);
    res.json({ user: { id: user.id, username: user.username } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  const result = await pool.query('SELECT id, username FROM users WHERE id = $1', [req.userId]);
  if (result.rows.length === 0) return res.status(401).json({ error: 'Tidak ditemukan' });
  res.json({ user: result.rows[0] });
});

// ---------- CYCLES ROUTES ----------
app.get('/api/cycles', authMiddleware, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM cycles WHERE user_id = $1 ORDER BY start_date DESC',
    [req.userId]
  );
  res.json({ cycles: result.rows });
});

app.post('/api/cycles', authMiddleware, async (req, res) => {
  try {
    const { start_date, end_date, notes } = req.body;
    if (!start_date) return res.status(400).json({ error: 'Tanggal mulai wajib diisi' });
    if (end_date && new Date(end_date) < new Date(start_date)) {
      return res.status(400).json({ error: 'Tanggal selesai tidak boleh sebelum tanggal mulai' });
    }
    const result = await pool.query(
      'INSERT INTO cycles (user_id, start_date, end_date, notes) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.userId, start_date, end_date || null, notes || null]
    );
    res.json({ cycle: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
});

app.put('/api/cycles/:id', authMiddleware, async (req, res) => {
  const { start_date, end_date, notes } = req.body;
  const result = await pool.query(
    `UPDATE cycles SET start_date = COALESCE($1, start_date), end_date = $2, notes = $3
     WHERE id = $4 AND user_id = $5 RETURNING *`,
    [start_date, end_date || null, notes || null, req.params.id, req.userId]
  );
  if (result.rows.length === 0) return res.status(404).json({ error: 'Data tidak ditemukan' });
  res.json({ cycle: result.rows[0] });
});

app.delete('/api/cycles/:id', authMiddleware, async (req, res) => {
  const result = await pool.query(
    'DELETE FROM cycles WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.userId]
  );
  if (result.rows.length === 0) return res.status(404).json({ error: 'Data tidak ditemukan' });
  res.json({ ok: true });
});

// ---------- PREDIKSI ----------
app.get('/api/predict', authMiddleware, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM cycles WHERE user_id = $1 ORDER BY start_date ASC',
    [req.userId]
  );
  const cycles = result.rows;

  const DEFAULT_CYCLE_LENGTH = 28;
  const DEFAULT_PERIOD_LENGTH = 5;

  let avgCycleLength = DEFAULT_CYCLE_LENGTH;
  let avgPeriodLength = DEFAULT_PERIOD_LENGTH;

  if (cycles.length >= 2) {
    const gaps = [];
    for (let i = 1; i < cycles.length; i++) {
      const prev = new Date(cycles[i - 1].start_date);
      const curr = new Date(cycles[i].start_date);
      const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
      if (diffDays > 0 && diffDays < 90) gaps.push(diffDays);
    }
    if (gaps.length > 0) {
      avgCycleLength = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
    }
  }

  const periodLengths = cycles
    .filter(c => c.end_date)
    .map(c => {
      const s = new Date(c.start_date);
      const e = new Date(c.end_date);
      return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
    })
    .filter(d => d > 0 && d < 15);

  if (periodLengths.length > 0) {
    avgPeriodLength = Math.round(periodLengths.reduce((a, b) => a + b, 0) / periodLengths.length);
  }

  let nextPeriodStart = null;
  let ovulationDate = null;
  let fertileStart = null;
  let fertileEnd = null;
  let cycleDay = null;

  if (cycles.length > 0) {
    const lastStart = new Date(cycles[cycles.length - 1].start_date);
    nextPeriodStart = new Date(lastStart);
    nextPeriodStart.setDate(nextPeriodStart.getDate() + avgCycleLength);

    ovulationDate = new Date(nextPeriodStart);
    ovulationDate.setDate(ovulationDate.getDate() - 14);

    fertileStart = new Date(ovulationDate);
    fertileStart.setDate(fertileStart.getDate() - 5);
    fertileEnd = new Date(ovulationDate);
    fertileEnd.setDate(fertileEnd.getDate() + 1);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    cycleDay = Math.round((today - lastStart) / (1000 * 60 * 60 * 24)) + 1;
  }

  const fmt = (d) => (d ? d.toISOString().split('T')[0] : null);

  res.json({
    avgCycleLength,
    avgPeriodLength,
    nextPeriodStart: fmt(nextPeriodStart),
    ovulationDate: fmt(ovulationDate),
    fertileStart: fmt(fertileStart),
    fertileEnd: fmt(fertileEnd),
    cycleDay,
    totalRecords: cycles.length,
    hasEnoughData: cycles.length >= 2
  });
});

// Fallback ke index.html untuk semua route selain /api
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDb()
  .then(() => {
    app.listen(PORT, () => console.log(`Server jalan di port ${PORT}`));
  })
  .catch((err) => {
    console.error('Gagal inisialisasi database:', err);
    process.exit(1);
  });
