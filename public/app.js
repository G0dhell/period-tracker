const authView = document.getElementById('auth-view');
const dashboardView = document.getElementById('dashboard-view');

// ---------- Util ----------
async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}

function formatDateID(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

// ---------- Auth tab switching ----------
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const target = tab.dataset.tab;
    document.getElementById('login-form').classList.toggle('hidden', target !== 'login');
    document.getElementById('register-form').classList.toggle('hidden', target !== 'register');
    hideAuthError();
  });
});

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg;
  el.classList.remove('hidden');
}
function hideAuthError() {
  document.getElementById('auth-error').classList.add('hidden');
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAuthError();
  const fd = new FormData(e.target);
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') })
    });
    onLoggedIn(data.user);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAuthError();
  const fd = new FormData(e.target);
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') })
    });
    onLoggedIn(data.user);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  location.reload();
});

// ---------- View switching ----------
function onLoggedIn(user) {
  authView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  document.getElementById('username-display').textContent = `Halo, ${user.username}`;
  loadDashboard();
}

function showAuthView() {
  dashboardView.classList.add('hidden');
  authView.classList.remove('hidden');
}

// ---------- Dashboard data ----------
async function loadDashboard() {
  await Promise.all([loadPredict(), loadHistory()]);
}

async function loadPredict() {
  try {
    const p = await api('/api/predict');
    renderRing(p);
    renderPredictSummary(p);
    renderFertility(p);
  } catch (err) {
    console.error(err);
  }
}

function renderRing(p) {
  const dayEl = document.getElementById('ring-day');
  const progress = document.getElementById('ring-progress');
  const circumference = 597;

  if (p.cycleDay && p.avgCycleLength) {
    const dayInCycle = ((p.cycleDay - 1) % p.avgCycleLength) + 1;
    dayEl.textContent = dayInCycle;
    const fraction = Math.min(dayInCycle / p.avgCycleLength, 1);
    progress.style.strokeDashoffset = circumference - fraction * circumference;
  } else {
    dayEl.textContent = '—';
    progress.style.strokeDashoffset = circumference;
  }
}

function renderPredictSummary(p) {
  const el = document.getElementById('predict-summary');
  if (p.totalRecords === 0) {
    el.innerHTML = `<p class="muted">Catat siklus pertamamu untuk mulai melihat prediksi.</p>`;
    return;
  }
  el.innerHTML = `
    <div class="predict-row"><span>Perkiraan haid berikutnya</span><strong>${formatDateID(p.nextPeriodStart)}</strong></div>
    <div class="predict-row"><span>Rata-rata panjang siklus</span><strong>${p.avgCycleLength} hari</strong></div>
    <div class="predict-row"><span>Rata-rata lama haid</span><strong>${p.avgPeriodLength} hari</strong></div>
    ${!p.hasEnoughData ? '<p class="muted" style="margin-top:0.8rem;">*Perkiraan masih pakai nilai standar karena data belum cukup (minimal 2 catatan siklus untuk akurasi lebih baik).</p>' : ''}
  `;
}

function renderFertility(p) {
  const el = document.getElementById('fertility-info');
  if (p.totalRecords === 0) {
    el.innerHTML = `<p class="muted">Belum ada data yang cukup.</p>`;
    return;
  }
  el.innerHTML = `
    <div class="badge-row">
      <span class="badge badge-period">Haid: ${formatDateShort(p.nextPeriodStart)}</span>
      <span class="badge badge-fertile">Masa subur: ${formatDateShort(p.fertileStart)} – ${formatDateShort(p.fertileEnd)}</span>
    </div>
    <div class="fertility-detail">
      <p>Perkiraan ovulasi jatuh sekitar <strong>${formatDateID(p.ovulationDate)}</strong>.
      Masa subur (peluang lebih tinggi untuk hamil) diperkirakan antara
      <strong>${formatDateID(p.fertileStart)}</strong> sampai <strong>${formatDateID(p.fertileEnd)}</strong>.</p>
    </div>
  `;
}

async function loadHistory() {
  try {
    const { cycles } = await api('/api/cycles');
    renderHistory(cycles);
  } catch (err) {
    console.error(err);
  }
}

function renderHistory(cycles) {
  const el = document.getElementById('history-list');
  if (cycles.length === 0) {
    el.innerHTML = `<p class="muted">Belum ada riwayat. Tambahkan catatan pertamamu di form sebelah kiri.</p>`;
    return;
  }
  el.innerHTML = cycles.map(c => `
    <div class="history-item">
      <div>
        <div class="dates">${formatDateID(c.start_date)}${c.end_date ? ' – ' + formatDateID(c.end_date) : ''}</div>
        ${c.notes ? `<div class="notes">${escapeHtml(c.notes)}</div>` : ''}
      </div>
      <button class="delete-btn" data-id="${c.id}">Hapus</button>
    </div>
  `).join('');

  el.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Hapus catatan ini?')) return;
      await api(`/api/cycles/${btn.dataset.id}`, { method: 'DELETE' });
      await loadDashboard();
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Add cycle form ----------
document.getElementById('cycle-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = document.getElementById('form-error');
  errorEl.classList.add('hidden');
  const fd = new FormData(e.target);
  try {
    await api('/api/cycles', {
      method: 'POST',
      body: JSON.stringify({
        start_date: fd.get('start_date'),
        end_date: fd.get('end_date') || null,
        notes: fd.get('notes') || null
      })
    });
    e.target.reset();
    await loadDashboard();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  }
});

// ---------- Bootstrapping: check if already logged in ----------
(async function init() {
  try {
    const { user } = await api('/api/auth/me');
    onLoggedIn(user);
  } catch (err) {
    showAuthView();
  }
})();
