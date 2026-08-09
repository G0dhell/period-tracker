require('dotenv').config();
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diatur di environment variable / file .env');
}

// SSL diperlukan untuk kebanyakan provider Postgres gratis (Neon, Render, Supabase)
// tapi dimatikan otomatis kalau kita konek ke localhost saat development.
const isLocal = (process.env.DATABASE_URL || '').includes('localhost');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false }
});

pool.on('error', (err) => {
  console.error('Koneksi database bermasalah:', err.message);
});

module.exports = pool;
