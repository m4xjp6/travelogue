/* =====================================================================
   °•* Flâneur *•° 旅價尋蹤（Travel Watch）前端邏輯（watch/watch.js）
   相依：Chart.js 4.x、watch/index.html、watch/watch.css
   ===================================================================== */

/* 【⚙️ 功能設定】Google 試算表雲端同步網址（與全站共用同一個 /exec） */
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbyRbstjJeBCcJaO4hfQxovl46GEmA_l0YrY9UkhglvVA1zRG7RVazHrbHcIau8gl2c4/exec';

/* 【⚙️ 功能設定】編輯密碼快取鍵名（與 journal / collection 共用） */
const WATCH_PWD_STORAGE_KEY = 'flaneur_gas_pwd';

/* === 1. 全域狀態與共用工具 === */
const watchState = {
  password: '',
  fxWatch: [],
  fxHistory: [],
  fxLots: [],
  bookings: [],
  deals: [],
  selectedFxCode: 'JPY',
  selectedDays: 90,
  selectedDealCategory: 'ALL',
  chartInstance: null,
  calcRows: [
    { amount: 50000, rate: 0.215 },
    { amount: 50000, rate: 0.210 }
  ],
  activeModalSubmit: null,
  isModalSubmitting: false
};

const $w = id => document.getElementById(id);

function escWatch(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function showWatchToast(msg) {
  const el = $w('watch-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showWatchToast._timer);
  showWatchToast._timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function todayWatchISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* === 2. 雲端 API 讀寫與密碼解鎖 === */
async function callWatchGasPost(payload, pwdOverride = null) {
  const pwd = pwdOverride !== null ? pwdOverride : watchState.password;
  const res = await fetch(GAS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 避開 CORS 預檢請求
    body: JSON.stringify({ ...payload, password: pwd })
  });
  return res.json();
}

async function loadWatchData() {
  const statusEl = $w('watch-sync-status');
  if (statusEl) statusEl.textContent = '⏳ 雲端同步中...';

  try {
    const qs = new URLSearchParams({
      action: 'getWatch',
      days: String(watchState.selectedDays),
      password: watchState.password || '',
      t: String(Date.now())
    });
    const res = await fetch(`${GAS_API_URL}?${qs.toString()}`, { cache: 'no-store' });
    const data = await res.json();
    if (!data || !data.ok) throw new Error(data?.error || '讀取失敗');

    // 若快取的密碼已失效，自動恢復鎖定狀態避免畫面顯示空白私人區
    if (watchState.password && data.privateLocked) {
      watchState.password = '';
      try { localStorage.removeItem(WATCH_PWD_STORAGE_KEY); } catch {}
    }

    watchState.fxWatch = Array.isArray(data.fxWatch) ? data.fxWatch : [];
    watchState.fxHistory = Array.isArray(data.fxHistory) ? data.fxHistory : [];
    watchState.fxLots = Array.isArray(data.fxLots) ? data.fxLots : [];
    watchState.bookings = Array.isArray(data.bookings) ? data.bookings : [];
    watchState.deals = Array.isArray(data.deals) ? data.deals : [];

    if (watchState.fxWatch.length && !watchState.fxWatch.some(x => x.code === watchState.selectedFxCode)) {
      watchState.selectedFxCode = watchState.fxWatch[0].code;
    }

    if (statusEl) statusEl.textContent = '☁️ Google 試算表已同步';
    renderAllWatchSections();
  } catch (err) {
    console.error('[Travel Watch 讀取錯誤]', err);
    if (statusEl) statusEl.textContent = '⚠️ 雲端連線異常';
    showWatchToast('無法取得雲端監控資料，請稍後再試');
  }
}

async function unlockWatchAuth() {
  const pwd = prompt('請輸入你的雲端編輯密碼（Apps Script 中設定的 EDIT_PASSWORD）：');
  if (!pwd) return false;
  try {
    const res = await callWatchGasPost({ action: 'verifyPassword' }, pwd);
    if (res?.ok) {
      watchState.password = pwd;
      try { localStorage.setItem(WATCH_PWD_STORAGE_KEY, pwd); } catch {}
      showWatchToast('🔓 已解鎖私人監控與編輯模式');
      await loadWatchData();
      return true;
    }
    alert(res?.error || '密碼錯誤，請再確認一次！');
    return false;
  } catch {
    alert('連線雲端驗證失敗，請稍後再試。');
    return false;
  }
}

function lockWatchAuth() {
  watchState.password = '';
  watchState.fxLots = [];
  watchState.bookings = [];
  try { localStorage.removeItem(WATCH_PWD_STORAGE_KEY); } catch {}
  showWatchToast('🔒 已鎖定私人資料');
  renderAllWatchSections();
}

function renderAuthUI() {
  const isAuthed = Boolean(watchState.password);
  const authBtn = $w('btn-watch-auth');
  const lockBanner = $w('private-locked-banner');
  const privatePanels = $w('private-panels-wrap');
  const runBtn = $w('btn-run-watch-now');

  if (authBtn) {
    authBtn.textContent = isAuthed ? '🔓 已解鎖（點此鎖定）' : '🔑 解鎖編輯';
    authBtn.classList.toggle('unlocked', isAuthed);
  }
  if (lockBanner) lockBanner.style.display = isAuthed ? 'none' : 'flex';
  if (privatePanels) privatePanels.style.display = isAuthed ? 'block' : 'none';
  if (runBtn) runBtn.style.display = isAuthed ? 'inline-flex' : 'none';
}

/* === 3. 渲染全部區塊 === */
function renderAllWatchSections() {
  renderAuthUI();
  renderFxCards();
  renderFxChartPills();
  renderFxChart();
  renderCalcTable();
  renderDealsSection();
  renderFxLotsTable();
  renderBookingsTable();
}

/* --- 3A. 匯率甜價紅綠燈卡片 --- */
function renderFxCards() {
  const grid = $w('fx-watch-grid');
  if (!grid) return;

  if (!watchState.fxWatch.length) {
    grid.innerHTML = `<div class="watch-empty">尚未取得匯率監控資料，請先在 Apps Script 執行一次 <code>runDailyWatchJob</code>。</div>`;
    return;
  }

  const isAuthed = Boolean(watchState.password);
  grid.innerHTML = watchState.fxWatch.map(item => {
    const targetRate = Number(item.targetRate) || 0;
    const curRate = Number(item.currentRate) || 0;
    const prevRate = Number(item.prevRate) || 0;
    const hasTarget = targetRate > 0;

    const isHit = hasTarget && (item.status === '達標' || (curRate > 0 && curRate <= targetRate));
    const isDrop = !hasTarget && (item.status === '下跌' || (curRate > 0 && prevRate > 0 && curRate < prevRate));
    const cardCls = isHit ? 'hit' : (isDrop ? 'drop' : '');
    const badgeCls = isHit ? 'hit' : (isDrop ? 'drop' : 'watch');
    const badgeText = isHit ? '✨ 甜價達標' : (isDrop ? '📉 今日下跌' : '👀 追蹤中');

    const diffVal = (curRate > 0 && prevRate > 0) ? (curRate - prevRate) : 0;
    const diff = Number(item.diffPct) || 0;
    const diffCls = (diffVal < 0 || diff < 0) ? 'down' : ((diffVal > 0 || diff > 0) ? 'up' : '');
    let diffText = '較前次持平';
    if (Math.abs(diffVal) >= 0.00005) {
      const absDiff = Math.abs(diffVal).toFixed(4);
      const signPct = diff > 0 ? `+${diff}%` : `${diff}%`;
      diffText = diffVal < 0 ? `跌 ${absDiff} (${signPct})` : `漲 ${absDiff} (${signPct})`;
    } else if (diff !== 0) {
      diffText = `較前次 ${diff > 0 ? '+' : ''}${diff}%`;
    }

    const curDisplay = curRate > 0 ? curRate : '—';
    const notifyTag = item.enabled ? '🔔' : '🔕';
    const targetFootHtml = hasTarget
      ? `${notifyTag} 目標線：<strong>${targetRate}</strong>`
      : `${notifyTag} <strong>📉 有跌就通知</strong>`;

    return `
      <div class="fx-card ${cardCls}">
        <div class="fx-card-top">
          <div>
            <span class="fx-currency-label">${escWatch(item.name)}</span>
            <span class="fx-currency-code">${escWatch(item.code)} / TWD</span>
          </div>
          <span class="fx-badge ${badgeCls}">${badgeText}</span>
        </div>
        <div class="fx-rate-row">
          <span class="fx-current-rate">${curDisplay}</span>
          <span class="fx-diff ${diffCls}">${diffText}</span>
        </div>
        <div class="fx-foot-info">
          <span>${targetFootHtml}</span>
          <span>${isAuthed
            ? `<button type="button" class="watch-btn sm" onclick="openFxTargetModal('${escWatch(item.code)}')">調整目標</button>`
            : (item.updatedAt ? `更新 ${escWatch(item.updatedAt.slice(5, 16))}` : '待巡邏')
          }</span>
        </div>
      </div>`;
  }).join('');
}

/* --- 3B. 匯率歷史走勢圖 --- */
function renderFxChartPills() {
  const wrap = $w('fx-chart-currency-pills');
  if (!wrap) return;

  const codes = watchState.fxWatch.length
    ? watchState.fxWatch.map(x => x.code)
    : ['JPY', 'KRW', 'MYR', 'USD', 'EUR', 'SGD'];

  wrap.innerHTML = codes.map(code => `
    <button type="button" class="filter-pill ${watchState.selectedFxCode === code ? 'active' : ''}" onclick="selectFxChartCode('${escWatch(code)}')">${escWatch(code)}</button>
  `).join('');

  document.querySelectorAll('[data-fx-days]').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.fxDays) === watchState.selectedDays);
  });
}

function selectFxChartCode(code) {
  watchState.selectedFxCode = code;
  renderFxChartPills();
  renderFxChart();
}

function renderFxChart() {
  const canvas = $w('fx-history-canvas');
  if (!canvas || typeof Chart === 'undefined') return;

  const filtered = watchState.fxHistory
    .filter(row => row.code === watchState.selectedFxCode && row.rate > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const labels = filtered.map(r => r.date);
  const values = filtered.map(r => r.rate);
  const targetObj = watchState.fxWatch.find(x => x.code === watchState.selectedFxCode);
  const targetLine = (targetObj && targetObj.targetRate > 0) ? labels.map(() => targetObj.targetRate) : null;

  if (watchState.chartInstance) {
    watchState.chartInstance.destroy();
    watchState.chartInstance = null;
  }

  if (!labels.length) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#756D66';
    ctx.font = '14px "Noto Sans TC", sans-serif';
    ctx.fillText(`尚無 ${watchState.selectedFxCode} 近 ${watchState.selectedDays} 日歷史資料，執行每日巡邏後會自動累積。`, 18, 42);
    return;
  }

  const datasets = [{
    label: `${watchState.selectedFxCode} / TWD 匯率`,
    data: values,
    borderColor: '#5E747F',
    backgroundColor: 'rgba(94, 116, 127, 0.12)',
    borderWidth: 2.2,
    pointRadius: labels.length > 30 ? 1.5 : 3.5,
    tension: 0.25,
    fill: true
  }];

  if (targetLine) {
    datasets.push({
      label: `目標甜價 (${targetObj.targetRate})`,
      data: targetLine,
      borderColor: '#7A9A8B',
      borderDash: [6, 5],
      borderWidth: 1.8,
      pointRadius: 0,
      fill: false
    });
  }

  watchState.chartInstance = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'top' } },
      scales: { x: { ticks: { maxTicksLimit: 8 } } }
    }
  });
}

/* --- 3C. 分批換匯均價試算器（公開試玩版） --- */
function renderCalcTable() {
  const tbody = $w('fx-calc-tbody');
  if (!tbody) return;

  let totalForeign = 0;
  let totalTwd = 0;

  tbody.innerHTML = watchState.calcRows.map((row, idx) => {
    const amt = Math.max(0, Number(row.amount) || 0);
    const rate = Math.max(0, Number(row.rate) || 0);
    const subTwd = Math.round(amt * rate);
    totalForeign += amt;
    totalTwd += subTwd;

    return `
      <tr>
        <td>第 ${idx + 1} 批</td>
        <td><input type="number" min="0" step="100" value="${amt}" onchange="updateCalcRow(${idx}, 'amount', this.value)" style="width:120px;padding:5px 8px;border:1px solid #E8E0D5;border-radius:8px;"></td>
        <td><input type="number" min="0" step="0.0001" value="${rate}" onchange="updateCalcRow(${idx}, 'rate', this.value)" style="width:110px;padding:5px 8px;border:1px solid #E8E0D5;border-radius:8px;"></td>
        <td>NT$ ${subTwd.toLocaleString()}</td>
        <td>${watchState.calcRows.length > 1 ? `<button type="button" class="watch-btn sm danger" onclick="removeCalcRow(${idx})">移除</button>` : '—'}</td>
      </tr>`;
  }).join('');

  const avgRate = totalForeign > 0 ? (totalTwd / totalForeign).toFixed(4) : '0.0000';
  if ($w('calc-total-foreign')) $w('calc-total-foreign').textContent = totalForeign.toLocaleString();
  if ($w('calc-total-twd')) $w('calc-total-twd').textContent = `NT$ ${totalTwd.toLocaleString()}`;
  if ($w('calc-avg-rate')) $w('calc-avg-rate').textContent = avgRate;
}

function updateCalcRow(idx, field, val) {
  if (!watchState.calcRows[idx]) return;
  watchState.calcRows[idx][field] = Number(val) || 0;
  renderCalcTable();
}

function addCalcRow() {
  const lastRate = watchState.calcRows.at(-1)?.rate || 0.215;
  watchState.calcRows.push({ amount: 30000, rate: lastRate });
  renderCalcTable();
}

function removeCalcRow(idx) {
  if (watchState.calcRows.length <= 1) return;
  watchState.calcRows.splice(idx, 1);
  renderCalcTable();
}

/* --- 3D. 優惠雷達卡片牆 --- */
function renderDealsSection() {
  const pillsWrap = $w('deals-category-pills');
  const grid = $w('deals-grid');
  if (!grid) return;

  const categories = ['ALL', ...new Set(watchState.deals.map(d => d.category).filter(Boolean))];
  if (!categories.includes(watchState.selectedDealCategory)) {
    watchState.selectedDealCategory = 'ALL';
  }

  if (pillsWrap) {
    pillsWrap.innerHTML = categories.map(cat => `
      <button type="button" class="filter-pill ${watchState.selectedDealCategory === cat ? 'active' : ''}" onclick="selectDealCategory('${escWatch(cat)}')">${cat === 'ALL' ? '全部情報' : escWatch(cat)}</button>
    `).join('');
  }

  const today = todayWatchISO();
  const visibleDeals = watchState.deals.filter(d => {
    if (d.status && d.status !== '有效') return false;
    if (d.endDate && /^\d{4}-\d{2}-\d{2}$/.test(d.endDate) && d.endDate < today) return false;
    if (watchState.selectedDealCategory !== 'ALL' && d.category !== watchState.selectedDealCategory) return false;
    return true;
  });

  if (!visibleDeals.length) {
    grid.innerHTML = `<div class="watch-empty">目前沒有進行中的促銷或折扣碼，稍後再來逛逛或解鎖新增精選優惠。</div>`;
    return;
  }

  const isAuthed = Boolean(watchState.password);
  grid.innerHTML = visibleDeals.map(deal => {
    const periodText = [deal.startDate, deal.endDate].filter(Boolean).join(' ~ ');
    return `
      <div class="deal-card">
        <div>
          <div class="deal-card-tags">
            <span class="deal-tag">${escWatch(deal.category || '促銷快訊')}</span>
            ${deal.region ? `<span class="deal-tag">${escWatch(deal.region)}</span>` : ''}
            <span class="deal-tag source">${escWatch(deal.sourceType || '精選')}</span>
          </div>
          <h3 class="deal-title">${escWatch(deal.title)}</h3>
          ${deal.content ? `<p class="deal-content">${escWatch(deal.content)}</p>` : ''}
          ${deal.code ? `
            <div class="deal-code-box">
              <span>折扣碼</span>
              <span class="deal-code-text">${escWatch(deal.code)}</span>
              <button type="button" class="watch-btn sm" onclick="copyDealCode('${escWatch(deal.code)}')">複製</button>
            </div>` : ''}
        </div>
        <div class="deal-card-foot">
          <span>${escWatch(deal.platform || '')}${periodText ? ` ｜ ${escWatch(periodText)}` : ''}</span>
          <div style="display:flex;gap:6px;align-items:center;">
            ${isAuthed ? `<button type="button" class="watch-btn sm danger" onclick="deleteWatchDeal('${escWatch(deal.id)}')">刪除</button>` : ''}
            ${deal.url ? `<a href="${escWatch(deal.url)}" target="_blank" rel="noopener sponsored" class="watch-btn sm primary">前往查看 ↗</a>` : ''}
          </div>
        </div>
      </div>`;
  }).join('');
}

function selectDealCategory(cat) {
  watchState.selectedDealCategory = cat;
  renderDealsSection();
}

function copyDealCode(code) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(code).then(() => showWatchToast(`已複製折扣碼：${code}`));
  } else {
    showWatchToast(`折扣碼：${code}`);
  }
}

/* --- 3E. 私人區：換匯批次帳本 --- */
function renderFxLotsTable() {
  const tbody = $w('fx-lots-tbody');
  const summaryEl = $w('fx-lots-summary');
  if (!tbody) return;

  if (!watchState.password) {
    tbody.innerHTML = '';
    return;
  }

  if (!watchState.fxLots.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#756D66;padding:18px;">尚無換匯批次紀錄，點選右上角「＋ 新增換匯批次」開始記錄。</td></tr>`;
    if (summaryEl) summaryEl.textContent = '累計換匯：尚無紀錄';
    return;
  }

  const byCur = {};
  tbody.innerHTML = watchState.fxLots.map(lot => {
    const cur = lot.currency || 'JPY';
    if (!byCur[cur]) byCur[cur] = { foreign: 0, twd: 0 };
    byCur[cur].foreign += Number(lot.foreignAmount) || 0;
    byCur[cur].twd += Number(lot.twdCost) || 0;

    return `
      <tr>
        <td>${escWatch(lot.date)}</td>
        <td>${escWatch(lot.tripId || '—')}</td>
        <td><strong>${escWatch(cur)}</strong></td>
        <td>${(Number(lot.foreignAmount) || 0).toLocaleString()}</td>
        <td>NT$ ${(Number(lot.twdCost) || 0).toLocaleString()}</td>
        <td>${Number(lot.rate) || 0}</td>
        <td>${escWatch(lot.channel || lot.note || '—')}</td>
        <td><button type="button" class="watch-btn sm danger" onclick="deleteWatchFxLot('${escWatch(lot.id)}')">刪除</button></td>
      </tr>`;
  }).join('');

  if (summaryEl) {
    const parts = Object.entries(byCur).map(([cur, s]) => {
      const avg = s.foreign > 0 ? (s.twd / s.foreign).toFixed(4) : '0.0000';
      return `${cur} ${s.foreign.toLocaleString()}（NT$ ${s.twd.toLocaleString()}，均價 ${avg}）`;
    });
    summaryEl.textContent = `共 ${watchState.fxLots.length} 筆｜${parts.join(' ｜ ')}`;
  }
}

/* --- 3F. 私人區：旅宿 / 機票價格與免費取消追蹤 --- */
function renderBookingsTable() {
  const tbody = $w('booking-watch-tbody');
  if (!tbody) return;

  if (!watchState.password) {
    tbody.innerHTML = '';
    return;
  }

  if (!watchState.bookings.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#756D66;padding:18px;">尚無旅宿或機票追蹤項目，點選「＋ 新增追蹤項目」加入。</td></tr>`;
    return;
  }

  const todayMs = new Date(`${todayWatchISO()}T00:00:00+08:00`).getTime();
  tbody.innerHTML = watchState.bookings.map(b => {
    let cancelBadge = '<span class="alert-badge normal">—</span>';
    if (/^\d{4}-\d{2}-\d{2}$/.test(b.freeCancelDate)) {
      const daysLeft = Math.round((new Date(`${b.freeCancelDate}T00:00:00+08:00`).getTime() - todayMs) / 86400000);
      if (daysLeft < 0) cancelBadge = `<span class="alert-badge normal">已過期 (${escWatch(b.freeCancelDate)})</span>`;
      else if (daysLeft <= 3) cancelBadge = `<span class="alert-badge urgent">⚠️ 剩 ${daysLeft} 天 (${escWatch(b.freeCancelDate)})</span>`;
      else cancelBadge = `<span class="alert-badge normal">${escWatch(b.freeCancelDate)}</span>`;
    }

    const isHit = b.currentPrice > 0 && b.targetPrice > 0 && b.currentPrice <= b.targetPrice;
    const statusBadge = isHit
      ? '<span class="alert-badge hit">✨ 達標</span>'
      : `<span class="alert-badge normal">${escWatch(b.status || '追蹤中')}</span>`;

    return `
      <tr>
        <td><strong>${escWatch(b.type)}</strong></td>
        <td>
          <div><strong>${escWatch(b.title)}</strong></div>
          <div style="font-size:0.78rem;color:#756D66;">${escWatch(b.dateRange || '')}${b.condition ? ` · ${escWatch(b.condition)}` : ''}</div>
        </td>
        <td>${escWatch(b.currency)} ${(Number(b.targetPrice) || 0).toLocaleString()}</td>
        <td>${escWatch(b.currency)} ${(Number(b.currentPrice) || 0).toLocaleString()}</td>
        <td>${cancelBadge}</td>
        <td>${statusBadge}</td>
        <td>${b.url ? `<a href="${escWatch(b.url)}" target="_blank" rel="noopener sponsored" class="watch-btn sm">連結 ↗</a>` : escWatch(b.platform || '—')}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <button type="button" class="watch-btn sm" onclick="openBookingWatchModal('${escWatch(b.id)}')">編輯</button>
            <button type="button" class="watch-btn sm danger" onclick="deleteWatchBooking('${escWatch(b.id)}')">刪除</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

/* === 4. 共用彈窗與雲端寫入操作 === */
function closeWatchModal() {
  if (watchState.isModalSubmitting) return;
  watchState.activeModalSubmit = null;
  $w('watch-modal-backdrop')?.classList.remove('open');
}

function openWatchModal(title, bodyHtml, onSubmit) {
  watchState.activeModalSubmit = onSubmit;
  $w('watch-modal-title').textContent = title;
  $w('watch-modal-body').innerHTML = bodyHtml;
  $w('watch-modal-backdrop').classList.add('open');
}

async function handleWatchModalConfirm() {
  if (watchState.isModalSubmitting || typeof watchState.activeModalSubmit !== 'function') return;
  const btn = $w('watch-modal-confirm');
  watchState.isModalSubmitting = true;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 儲存中...'; }
  try {
    await watchState.activeModalSubmit();
  } catch (err) {
    alert(err?.message || '雲端儲存失敗，請稍後再試');
  } finally {
    watchState.isModalSubmitting = false;
    if (btn) { btn.disabled = false; btn.textContent = '💾 儲存'; }
  }
}

/* --- 4A. 調整目標匯率 --- */
function openFxTargetModal(code) {
  if (!watchState.password) return unlockWatchAuth();
  const item = watchState.fxWatch.find(x => x.code === code) || { code, name: code, targetRate: 0, enabled: true };
  openWatchModal(`調整 ${item.name} (${item.code}) 通知規則`, `
    <div class="form-field">
      <label>目標匯率（留空或填 0 ＝ 📉 有跌就通知；填入數值 ＝ 低於或等於才通知）</label>
      <input type="number" id="m-fx-target" step="0.0001" min="0" placeholder="留空或填 0 代表有跌就通知" value="${item.targetRate > 0 ? item.targetRate : ''}">
    </div>
    <div class="form-field">
      <label><input type="checkbox" id="m-fx-enabled" ${item.enabled ? 'checked' : ''}> 啟用 LINE 推播通知（達標或下跌時推播）</label>
    </div>
  `, async () => {
    const targetRate = Math.max(0, Number($w('m-fx-target').value) || 0);
    const enabled = Boolean($w('m-fx-enabled').checked);
    const res = await callWatchGasPost({ action: 'saveFxWatch', data: { code: item.code, name: item.name, targetRate, enabled } });
    if (!res?.ok) throw new Error(res?.error || '儲存失敗');
    showWatchToast(targetRate > 0 ? `已更新 ${item.code} 目標匯率為 ${targetRate}` : `已將 ${item.code} 設為「有跌就通知」`);
    watchState.isModalSubmitting = false;
    closeWatchModal();
    await loadWatchData();
  });
}

/* --- 4B. 新增 / 刪除換匯批次 --- */
function openFxLotModal() {
  if (!watchState.password) return unlockWatchAuth();
  openWatchModal('新增換匯批次紀錄', `
    <div class="form-row-2">
      <div class="form-field"><label>換匯日期</label><input type="date" id="m-lot-date" value="${todayWatchISO()}"></div>
      <div class="form-field"><label>幣別</label>
        <select id="m-lot-cur">
          <option value="JPY">JPY 日圓</option><option value="KRW">KRW 韓元</option>
          <option value="MYR">MYR 馬幣</option><option value="SGD">SGD 新幣</option>
          <option value="USD">USD 美元</option><option value="EUR">EUR 歐元</option>
        </select>
      </div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>外幣金額</label><input type="number" id="m-lot-amt" step="1" placeholder="例如 50000"></div>
      <div class="form-field"><label>台幣成本（NT$）</label><input type="number" id="m-lot-twd" step="1" placeholder="例如 10650"></div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>成交匯率（留空自動算）</label><input type="number" id="m-lot-rate" step="0.0001" placeholder="例如 0.2130"></div>
      <div class="form-field"><label>對應旅程 ID（選填）</label><input type="text" id="m-lot-trip" placeholder="例如 tohoku_2026"></div>
    </div>
    <div class="form-field"><label>換匯管道 / 備註</label><input type="text" id="m-lot-channel" placeholder="例如 台銀線上結匯、ATM 提領"></div>
  `, async () => {
    const foreignAmount = Number($w('m-lot-amt').value) || 0;
    const twdCost = Math.round(Number($w('m-lot-twd').value) || 0);
    if (foreignAmount <= 0 || twdCost <= 0) return alert('請輸入有效的外幣金額與台幣成本');
    const rateInput = Number($w('m-lot-rate').value) || 0;
    const res = await callWatchGasPost({
      action: 'saveFxLot',
      data: {
        date: $w('m-lot-date').value,
        currency: $w('m-lot-cur').value,
        foreignAmount,
        twdCost,
        rate: rateInput || Number((twdCost / foreignAmount).toFixed(4)),
        tripId: $w('m-lot-trip').value.trim(),
        channel: $w('m-lot-channel').value.trim()
      }
    });
    if (!res?.ok) throw new Error(res?.error || '儲存失敗');
    showWatchToast('已新增換匯批次');
    watchState.isModalSubmitting = false;
    closeWatchModal();
    await loadWatchData();
  });
}

async function deleteWatchFxLot(id) {
  if (!confirm('確定要刪除這筆換匯紀錄嗎？')) return;
  const res = await callWatchGasPost({ action: 'deleteFxLot', id });
  if (!res?.ok) return alert(res?.error || '刪除失敗');
  showWatchToast('已刪除換匯紀錄');
  await loadWatchData();
}

/* --- 4C. 新增 / 編輯 / 刪除旅宿與機票追蹤 --- */
function openBookingWatchModal(editId = '') {
  if (!watchState.password) return unlockWatchAuth();
  const existing = editId ? watchState.bookings.find(b => b.id === editId) : null;
  const d = existing || {
    id: '', type: '飯店', currency: 'TWD', title: '', dateRange: '',
    freeCancelDate: '', targetPrice: '', currentPrice: '', platform: '',
    tripId: '', condition: '', url: '', status: '追蹤中', notify: true
  };

  openWatchModal(existing ? '編輯旅宿 / 機票追蹤' : '新增旅宿 / 機票價格追蹤', `
    <div class="form-row-2">
      <div class="form-field"><label>類型</label>
        <select id="m-bkw-type">
          ${['飯店', '機票', '票券'].map(v => `<option value="${v}" ${d.type === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
      <div class="form-field"><label>幣別</label>
        <select id="m-bkw-cur">
          ${['TWD', 'JPY', 'MYR', 'KRW', 'SGD', 'USD', 'EUR'].map(v => `<option value="${v}" ${d.currency === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-field"><label>項目名稱</label><input type="text" id="m-bkw-title" value="${escWatch(d.title)}" placeholder="例如 御宿野乃 仙台 或 KHH→NRT 機票"></div>
    <div class="form-row-2">
      <div class="form-field"><label>入住 / 出發日期區間</label><input type="text" id="m-bkw-range" value="${escWatch(d.dateRange)}" placeholder="例如 2027-04-07 ~ 2027-04-10"></div>
      <div class="form-field"><label>可免費取消日（YYYY-MM-DD）</label><input type="date" id="m-bkw-cancel" value="${escWatch(d.freeCancelDate)}"></div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>目標價格</label><input type="number" id="m-bkw-target" step="1" value="${d.targetPrice || ''}"></div>
      <div class="form-field"><label>目前報價</label><input type="number" id="m-bkw-curprice" step="1" value="${d.currentPrice || ''}"></div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>平台 / 航司</label><input type="text" id="m-bkw-plat" value="${escWatch(d.platform)}" placeholder="例如 Agoda、Trip.com、虎航"></div>
      <div class="form-field"><label>狀態</label>
        <select id="m-bkw-status">
          ${['追蹤中', '達標', '已完成', '已取消'].map(v => `<option value="${v}" ${d.status === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>方案條件備註</label><input type="text" id="m-bkw-cond" value="${escWatch(d.condition)}" placeholder="雙人房、含早餐、可免費取消"></div>
      <div class="form-field"><label>對應旅程 ID（選填）</label><input type="text" id="m-bkw-trip" value="${escWatch(d.tripId)}"></div>
    </div>
    <div class="form-field"><label>比價 / 訂房網址（選填）</label><input type="url" id="m-bkw-url" value="${escWatch(d.url)}" placeholder="https://..."></div>
    <div class="form-field">
      <label><input type="checkbox" id="m-bkw-notify" ${d.notify !== false ? 'checked' : ''}> 啟用達標與免費取消倒數 LINE 提醒</label>
    </div>
  `, async () => {
    const title = $w('m-bkw-title').value.trim();
    if (!title) return alert('請輸入項目名稱');
    const res = await callWatchGasPost({
      action: 'saveBookingWatch',
      data: {
        id: d.id || undefined,
        type: $w('m-bkw-type').value,
        currency: $w('m-bkw-cur').value,
        title,
        dateRange: $w('m-bkw-range').value.trim(),
        freeCancelDate: $w('m-bkw-cancel').value,
        targetPrice: Number($w('m-bkw-target').value) || 0,
        currentPrice: Number($w('m-bkw-curprice').value) || 0,
        platform: $w('m-bkw-plat').value.trim(),
        status: $w('m-bkw-status').value,
        tripId: $w('m-bkw-trip').value.trim(),
        condition: $w('m-bkw-cond').value.trim(),
        url: $w('m-bkw-url').value.trim(),
        notify: Boolean($w('m-bkw-notify').checked)
      }
    });
    if (!res?.ok) throw new Error(res?.error || '儲存失敗');
    showWatchToast(existing ? '已更新追蹤項目' : '已加入價格追蹤');
    watchState.isModalSubmitting = false;
    closeWatchModal();
    await loadWatchData();
  });
}

async function deleteWatchBooking(id) {
  if (!confirm('確定要移除這筆追蹤項目嗎？')) return;
  const res = await callWatchGasPost({ action: 'deleteBookingWatch', id });
  if (!res?.ok) return alert(res?.error || '刪除失敗');
  showWatchToast('已移除追蹤項目');
  await loadWatchData();
}

/* --- 4D. 新增 / 刪除優惠雷達 --- */
function openDealModal() {
  if (!watchState.password) return unlockWatchAuth();
  openWatchModal('新增精選優惠 / 折扣碼', `
    <div class="form-row-2">
      <div class="form-field"><label>分類</label>
        <select id="m-deal-cat">
          <option value="折扣碼">折扣碼</option><option value="機票促銷">機票促銷</option>
          <option value="飯店優惠">飯店優惠</option><option value="票券體驗">票券體驗</option>
          <option value="網卡交通">網卡交通</option><option value="信用卡活動">信用卡活動</option>
        </select>
      </div>
      <div class="form-field"><label>國家 / 地區</label><input type="text" id="m-deal-reg" placeholder="例如 日本、全站、馬來西亞"></div>
    </div>
    <div class="form-field"><label>優惠標題</label><input type="text" id="m-deal-title" placeholder="例如 Klook 日本體驗滿千折百"></div>
    <div class="form-field"><label>優惠內容說明</label><textarea id="m-deal-cnt" rows="2" placeholder="適用日期、門檻或注意事項"></textarea></div>
    <div class="form-row-2">
      <div class="form-field"><label>折扣碼（選填）</label><input type="text" id="m-deal-code" placeholder="例如 TRAVEL100"></div>
      <div class="form-field"><label>來源平台</label><input type="text" id="m-deal-plat" placeholder="例如 Klook、KKday、Agoda"></div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>開始日期</label><input type="date" id="m-deal-start" value="${todayWatchISO()}"></div>
      <div class="form-field"><label>截止日期</label><input type="date" id="m-deal-end"></div>
    </div>
    <div class="form-field"><label>前往連結（選填）</label><input type="url" id="m-deal-url" placeholder="https://..."></div>
  `, async () => {
    const title = $w('m-deal-title').value.trim();
    if (!title) return alert('請輸入優惠標題');
    const res = await callWatchGasPost({
      action: 'saveDeal',
      data: {
        category: $w('m-deal-cat').value,
        region: $w('m-deal-reg').value.trim(),
        title,
        content: $w('m-deal-cnt').value.trim(),
        code: $w('m-deal-code').value.trim(),
        platform: $w('m-deal-plat').value.trim(),
        startDate: $w('m-deal-start').value,
        endDate: $w('m-deal-end').value,
        url: $w('m-deal-url').value.trim(),
        sourceType: '手動精選',
        status: '有效'
      }
    });
    if (!res?.ok) throw new Error(res?.error || '儲存失敗');
    showWatchToast('已新增優惠情報');
    watchState.isModalSubmitting = false;
    closeWatchModal();
    await loadWatchData();
  });
}

async function deleteWatchDeal(id) {
  if (!confirm('確定要刪除這則優惠嗎？')) return;
  const res = await callWatchGasPost({ action: 'deleteDeal', id });
  if (!res?.ok) return alert(res?.error || '刪除失敗');
  showWatchToast('已刪除優惠');
  await loadWatchData();
}

/* --- 4E. 手動觸發立即巡邏 --- */
async function triggerWatchJobNow() {
  if (!watchState.password) return unlockWatchAuth();
  const btn = $w('btn-run-watch-now');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 巡邏中...'; }
  try {
    const res = await callWatchGasPost({ action: 'runWatchNow', forceNotify: false });
    if (!res?.ok) throw new Error(res?.error || '執行失敗');
    showWatchToast(`巡邏完成：匯率提醒 ${res.summary?.fxAlertsCount || 0} 筆、促銷 ${res.summary?.promoAlertsCount || 0} 則`);
    await loadWatchData();
  } catch (err) {
    alert(err?.message || '立即巡邏失敗');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⚡ 立即巡邏'; }
  }
}

/* === 5. 初始化事件 === */
function initWatchPage() {
  try {
    const savedPwd = localStorage.getItem(WATCH_PWD_STORAGE_KEY);
    if (savedPwd) watchState.password = savedPwd;
  } catch {}

  $w('btn-watch-auth')?.addEventListener('click', () => {
    if (watchState.password) lockWatchAuth();
    else unlockWatchAuth();
  });

  $w('btn-unlock-banner')?.addEventListener('click', unlockWatchAuth);
  $w('btn-refresh-watch')?.addEventListener('click', loadWatchData);
  $w('btn-run-watch-now')?.addEventListener('click', triggerWatchJobNow);
  $w('btn-add-calc-row')?.addEventListener('click', addCalcRow);
  $w('btn-add-fx-lot')?.addEventListener('click', openFxLotModal);
  $w('btn-add-booking')?.addEventListener('click', () => openBookingWatchModal(''));
  $w('btn-add-deal')?.addEventListener('click', openDealModal);

  $w('watch-modal-close')?.addEventListener('click', closeWatchModal);
  $w('watch-modal-cancel')?.addEventListener('click', closeWatchModal);
  $w('watch-modal-backdrop')?.addEventListener('click', e => {
    if (e.target === $w('watch-modal-backdrop')) closeWatchModal();
  });
  $w('watch-modal-confirm')?.addEventListener('click', handleWatchModalConfirm);

  document.querySelectorAll('[data-fx-days]').forEach(btn => {
    btn.addEventListener('click', async () => {
      watchState.selectedDays = Number(btn.dataset.fxDays) || 90;
      renderFxChartPills();
      await loadWatchData();
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $w('watch-modal-backdrop')?.classList.contains('open')) {
      closeWatchModal();
    }
  });

  loadWatchData();
}

document.addEventListener('DOMContentLoaded', initWatchPage);
