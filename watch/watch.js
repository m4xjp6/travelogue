/* =====================================================================
   °•* Flâneur *•° 旅價尋蹤（Travel Watch）前端邏輯（watch/watch.js）
   相依：Chart.js 4.x、watch/index.html、watch/watch.css
   ===================================================================== */

/* 【⚙️ 功能設定】Google 試算表雲端同步網址（與全站共用同一個 /exec） */
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbyRbstjJeBCcJaO4hfQxovl46GEmA_l0YrY9UkhglvVA1zRG7RVazHrbHcIau8gl2c4/exec';

/* 【⚙️ 功能設定】編輯密碼快取鍵名（與 journal / collection 共用） */
const WATCH_PWD_STORAGE_KEY = 'flaneur_gas_pwd';

/* 試算器各幣別預設參考金額與備援匯率 */
const CALC_DEFAULTS = {
  JPY: { amount: 50000, rate: 0.2100 },
  KRW: { amount: 300000, rate: 0.0230 },
  MYR: { amount: 1000, rate: 7.2000 },
  SGD: { amount: 500, rate: 24.0000 },
  HKD: { amount: 2000, rate: 4.1800 },
  USD: { amount: 300, rate: 32.0000 },
  EUR: { amount: 300, rate: 34.5000 }
};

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
  bookingSortBy: 'cancel', // 'cancel'（預設：依免費取消日）| 'checkin'（依入住日）
  chartInstance: null,
  calcCurrency: 'JPY',
  calcRows: [
    { amount: '50000', rate: '0.2150' },
    { amount: '50000', rate: '0.2100' }
  ],
  calcRateSyncedOnce: false,
  activeModalSubmit: null,
  isModalSubmitting: false
};

const $w = id => document.getElementById(id);

function escWatch(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({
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

/* 依台灣時區取得今日日期（確保跨國旅遊時免費取消倒數一致） */
function todayWatchISO() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getLatestRateForCode(code) {
  const found = watchState.fxWatch.find(x => x.code === code);
  if (found && Number(found.currentRate) > 0) return Number(found.currentRate);
  return CALC_DEFAULTS[code]?.rate || 1;
}

/* --- 日期區間與多平台比價連結解析工具 --- */
function parseBookingDateRange(dateRangeStr) {
  const matches = String(dateRangeStr || '').match(/\d{4}-\d{2}-\d{2}/g) || [];
  if (matches.length >= 2) return { startDate: matches[0], endDate: matches[1] };
  if (matches.length === 1) return { startDate: matches[0], endDate: '' };
  return { startDate: '', endDate: '' };
}

function calcBookingNights(startDate, endDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return 0;
  const startMs = new Date(`${startDate}T00:00:00+08:00`).getTime();
  const endMs = new Date(`${endDate}T00:00:00+08:00`).getTime();
  const diff = Math.round((endMs - startMs) / 86400000);
  return diff > 0 ? diff : 0;
}

function formatBookingDateRange(startDate, endDate) {
  const s = String(startDate || '').trim();
  const e = String(endDate || '').trim();
  if (s && e && e > s) return `${s} ~ ${e}`;
  return s || e || '';
}

function inferPlatformLabelFromUrl(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    if (host.includes('agoda')) return 'Agoda';
    if (host.includes('booking')) return 'Booking';
    if (host.includes('trip.com')) return 'Trip.com';
    if (host.includes('hotels.com')) return 'Hotels';
    if (host.includes('expedia')) return 'Expedia';
    if (host.includes('klook')) return 'Klook';
    if (host.includes('kkday')) return 'KKday';
    if (host.includes('skyscanner')) return 'Skyscanner';
    if (host.includes('google.')) return 'Google';
    if (host.includes('airbnb')) return 'Airbnb';
    if (host.includes('rakuten')) return '樂天';
    if (host.includes('jalan')) return 'Jalan';
    if (host.includes('tigerair')) return '虎航';
    if (host.includes('starlux')) return '星宇';
    if (host.includes('evaair')) return '長榮';
    if (host.includes('china-airlines')) return '華航';
    return host.replace(/^www\./, '').split('.')[0] || '連結';
  } catch {
    return '連結';
  }
}

function normalizeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || /^(javascript|data|vbscript):/i.test(s)) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

function parseBookingLinks(rawUrlField, fallbackPlatform = '') {
  const lines = String(rawUrlField || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  if (!lines.length) return [];

  return lines.map((line, idx) => {
    const pipeIdx = line.indexOf('|');
    if (pipeIdx > 0) {
      const label = line.slice(0, pipeIdx).trim();
      const url = normalizeHttpUrl(line.slice(pipeIdx + 1));
      if (!url) return null;
      return { label: label || inferPlatformLabelFromUrl(url), url };
    }
    const url = normalizeHttpUrl(line);
    if (!url) return null;
    const autoLabel = inferPlatformLabelFromUrl(url);
    const label = (lines.length === 1 && fallbackPlatform && !fallbackPlatform.includes('+') && fallbackPlatform.length <= 14)
      ? fallbackPlatform.trim()
      : (autoLabel || `連結${idx + 1}`);
    return { label, url };
  }).filter(Boolean);
}

function serializeBookingLinks(linkItems) {
  const cleaned = (Array.isArray(linkItems) ? linkItems : [])
    .map(it => ({
      label: String(it.label || '').replace(/\|/g, '').trim(),
      url: normalizeHttpUrl(it.url)
    }))
    .filter(it => it.url);

  if (!cleaned.length) return '';
  if (cleaned.length === 1 && !cleaned[0].label) return cleaned[0].url;
  return cleaned.map(it => (it.label ? `${it.label} | ${it.url}` : it.url)).join('\n');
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
  if (statusEl) statusEl.textContent = '⏳ 雲端同步中…';

  try {
    const qs = new URLSearchParams({
      action: 'getWatch',
      days: String(watchState.selectedDays),
      t: String(Date.now())
    });
    if (watchState.password) qs.set('password', watchState.password);

    const res = await fetch(`${GAS_API_URL}?${qs.toString()}`, { cache: 'no-store' });
    const data = await res.json();
    if (!data?.ok) throw new Error(data?.error || '讀取失敗');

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

    // 初次同步到最新匯率時，自動幫試算機帶入當前幣別的即時參考匯率
    if (!watchState.calcRateSyncedOnce && watchState.fxWatch.length) {
      const liveRate = getLatestRateForCode(watchState.calcCurrency);
      if (liveRate > 0) {
        const defAmt = String(CALC_DEFAULTS[watchState.calcCurrency]?.amount || 50000);
        watchState.calcRows = [
          { amount: defAmt, rate: liveRate.toFixed(4) },
          { amount: defAmt, rate: Math.max(0.0001, liveRate * 0.985).toFixed(4) }
        ];
        watchState.calcRateSyncedOnce = true;
      }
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
  renderCalcToolbar();
  renderCalcTable();
  renderDealsSection();
  renderFxLotsTable();
  renderBookingToolbar();
  renderBookingsTable();
}

/* --- 3A. 匯率甜價紅綠燈卡片 --- */
function renderFxCards() {
  const grid = $w('fx-watch-grid');
  if (!grid) return;

  if (!watchState.fxWatch.length) {
    grid.innerHTML = '<div class="watch-empty">尚未取得匯率監控資料，請先在 Apps Script 執行一次 <code>runDailyWatchJob</code>。</div>';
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
    : Object.keys(CALC_DEFAULTS);

  wrap.innerHTML = codes.map(code => {
    const isAct = watchState.selectedFxCode === code;
    return `<button type="button" class="filter-pill ${isAct ? 'active' : ''}" aria-pressed="${isAct}" onclick="selectFxChartCode('${escWatch(code)}')">${escWatch(code)}</button>`;
  }).join('');

  document.querySelectorAll('[data-fx-days]').forEach(btn => {
    const isAct = Number(btn.dataset.fxDays) === watchState.selectedDays;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', String(isAct));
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
    ctx.fillStyle = '#9E887E';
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

/* --- 3C. 分批換匯均價試算器（幣別切換＋即時流暢輸入） --- */
function renderCalcToolbar() {
  const wrap = $w('fx-calc-toolbar');
  if (!wrap) return;

  const codes = watchState.fxWatch.length
    ? watchState.fxWatch.map(x => x.code)
    : Object.keys(CALC_DEFAULTS);
  if (!codes.includes(watchState.calcCurrency)) {
    watchState.calcCurrency = codes[0] || 'JPY';
  }

  const liveRate = getLatestRateForCode(watchState.calcCurrency);
  wrap.innerHTML = `
    <div class="filter-pill-group" role="group" aria-label="試算幣別選擇">
      ${codes.map(code => {
        const isAct = watchState.calcCurrency === code;
        return `<button type="button" class="filter-pill ${isAct ? 'active' : ''}" aria-pressed="${isAct}" onclick="selectCalcCurrency('${escWatch(code)}')">${escWatch(code)}</button>`;
      }).join('')}
    </div>
    <div class="calc-toolbar-actions">
      <span class="calc-rate-hint">今日參考匯率：<strong>${liveRate}</strong></span>
      <button type="button" class="watch-btn sm" onclick="applyLiveRateToCalc()">套用今日匯率</button>
    </div>`;
}

function selectCalcCurrency(code) {
  if (!code) return;
  watchState.calcCurrency = code;
  const liveRate = getLatestRateForCode(code);
  const defAmt = String(CALC_DEFAULTS[code]?.amount || 1000);

  watchState.calcRows = watchState.calcRows.map((_, idx) => ({
    amount: defAmt,
    rate: (idx === 0 ? liveRate : Math.max(0.0001, liveRate * (1 - idx * 0.015))).toFixed(4)
  }));
  renderCalcToolbar();
  renderCalcTable();
  showWatchToast(`試算幣別已切換為 ${code}（參考匯率 ${liveRate}）`);
}

function applyLiveRateToCalc() {
  const liveRate = getLatestRateForCode(watchState.calcCurrency);
  watchState.calcRows = watchState.calcRows.map(row => ({
    ...row,
    rate: liveRate.toFixed(4)
  }));
  renderCalcTable();
  showWatchToast(`已套用 ${watchState.calcCurrency} 今日匯率 ${liveRate}`);
}

function renderCalcTable() {
  const tbody = $w('fx-calc-tbody');
  if (!tbody) return;

  tbody.innerHTML = watchState.calcRows.map((row, idx) => {
    const amtNum = Math.max(0, Number(row.amount) || 0);
    const rateNum = Math.max(0, Number(row.rate) || 0);
    const subTwd = Math.round(amtNum * rateNum);

    return `
      <tr>
        <td>第 ${idx + 1} 批</td>
        <td>
          <input type="number" class="calc-input" min="0" step="any" inputmode="decimal"
            placeholder="輸入金額"
            value="${escWatch(row.amount)}"
            oninput="updateCalcRow(${idx}, 'amount', this.value)">
        </td>
        <td>
          <input type="number" class="calc-input rate" min="0" step="any" inputmode="decimal"
            placeholder="輸入匯率"
            value="${escWatch(row.rate)}"
            oninput="updateCalcRow(${idx}, 'rate', this.value)">
        </td>
        <td id="calc-sub-${idx}">NT$ ${subTwd.toLocaleString()}</td>
        <td>${watchState.calcRows.length > 1 ? `<button type="button" class="watch-btn sm danger" onclick="removeCalcRow(${idx})">移除</button>` : '—'}</td>
      </tr>`;
  }).join('');

  recalcSummaryOnly();
}

function recalcSummaryOnly() {
  let totalForeign = 0;
  let totalTwd = 0;

  watchState.calcRows.forEach((row, idx) => {
    const amt = Math.max(0, Number(row.amount) || 0);
    const rate = Math.max(0, Number(row.rate) || 0);
    const subTwd = Math.round(amt * rate);
    totalForeign += amt;
    totalTwd += subTwd;

    const subEl = $w(`calc-sub-${idx}`);
    if (subEl) subEl.textContent = `NT$ ${subTwd.toLocaleString()}`;
  });

  const avgRate = totalForeign > 0 ? (totalTwd / totalForeign).toFixed(4) : '0.0000';
  if ($w('calc-total-foreign')) {
    $w('calc-total-foreign').textContent = `${watchState.calcCurrency} ${totalForeign.toLocaleString()}`;
  }
  if ($w('calc-total-twd')) $w('calc-total-twd').textContent = `NT$ ${totalTwd.toLocaleString()}`;
  if ($w('calc-avg-rate')) $w('calc-avg-rate').textContent = avgRate;
}

function updateCalcRow(idx, field, val) {
  if (!watchState.calcRows[idx]) return;
  // 保留原始輸入字串並只重算數字，不重畫 DOM，確保游標不跳動、可自由刪改
  watchState.calcRows[idx][field] = val;
  recalcSummaryOnly();
}

function addCalcRow() {
  const liveRate = getLatestRateForCode(watchState.calcCurrency);
  const lastRate = Number(watchState.calcRows.at(-1)?.rate) || liveRate;
  const defAmt = CALC_DEFAULTS[watchState.calcCurrency]?.amount || 1000;
  watchState.calcRows.push({
    amount: String(defAmt),
    rate: Number(lastRate).toFixed(4)
  });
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
    pillsWrap.innerHTML = categories.map(cat => {
      const isAct = watchState.selectedDealCategory === cat;
      return `<button type="button" class="filter-pill ${isAct ? 'active' : ''}" aria-pressed="${isAct}" onclick="selectDealCategory('${escWatch(cat)}')">${cat === 'ALL' ? '全部情報' : escWatch(cat)}</button>`;
    }).join('');
  }

  const today = todayWatchISO();
  const visibleDeals = watchState.deals.filter(d => {
    if (d.status && d.status !== '有效') return false;
    if (d.endDate && /^\d{4}-\d{2}-\d{2}$/.test(d.endDate) && d.endDate < today) return false;
    if (watchState.selectedDealCategory !== 'ALL' && d.category !== watchState.selectedDealCategory) return false;
    return true;
  });

  if (!visibleDeals.length) {
    grid.innerHTML = '<div class="watch-empty">目前沒有進行中的促銷或折扣碼，稍後再來逛逛或解鎖新增精選優惠。</div>';
    return;
  }

  const isAuthed = Boolean(watchState.password);
  grid.innerHTML = visibleDeals.map(deal => {
    const periodText = [deal.startDate, deal.endDate].filter(Boolean).join(' ~ ');
    const safeDealUrl = normalizeHttpUrl(deal.url);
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
            ${safeDealUrl ? `<a href="${escWatch(safeDealUrl)}" target="_blank" rel="noopener noreferrer sponsored" class="watch-btn sm primary">前往查看 ↗</a>` : ''}
          </div>
        </div>
      </div>`;
  }).join('');
}

function selectDealCategory(cat) {
  watchState.selectedDealCategory = cat;
  renderDealsSection();
}

async function copyDealCode(code) {
  try {
    await navigator.clipboard.writeText(code);
    showWatchToast(`已複製折扣碼：${code}`);
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showWatchToast(`已複製折扣碼：${code}`);
    } catch {
      showWatchToast(`折扣碼：${code}`);
    }
  }
}

/* --- 3E. 私人區：換匯批次帳本（支援編輯與刪除） --- */
function renderFxLotsTable() {
  const tbody = $w('fx-lots-tbody');
  const summaryEl = $w('fx-lots-summary');
  if (!tbody) return;

  if (!watchState.password) {
    tbody.innerHTML = '';
    return;
  }

  if (!watchState.fxLots.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--ink-muted);padding:18px;">尚無換匯批次紀錄，點選右上角「＋ 新增換匯批次」開始記錄。</td></tr>';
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
        <td>
          <div style="display:flex;gap:6px;">
            <button type="button" class="watch-btn sm" onclick="openFxLotModal('${escWatch(lot.id)}')">編輯</button>
            <button type="button" class="watch-btn sm danger" onclick="deleteWatchFxLot('${escWatch(lot.id)}')">刪除</button>
          </div>
        </td>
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

/* --- 3F. 私人區：旅宿 / 機票價格與免費取消追蹤（排序＋退房晚數＋多平台連結） --- */
function renderBookingToolbar() {
  const wrap = $w('booking-sort-toolbar');
  if (!wrap) return;

  if (!watchState.password) {
    wrap.innerHTML = '';
    return;
  }

  const byCancel = watchState.bookingSortBy === 'cancel';
  wrap.innerHTML = `
    <div class="filter-pill-group" role="group" aria-label="旅宿追蹤排序方式">
      <span class="booking-sort-label">排序方式：</span>
      <button type="button" class="filter-pill ${byCancel ? 'active' : ''}" aria-pressed="${byCancel}" onclick="selectBookingSort('cancel')">⏳ 免費取消日（急 → 緩）</button>
      <button type="button" class="filter-pill ${!byCancel ? 'active' : ''}" aria-pressed="${!byCancel}" onclick="selectBookingSort('checkin')">📅 入住日（近 → 遠）</button>
    </div>
    <span class="booking-sort-label">共 ${watchState.bookings.length} 筆追蹤</span>`;
}

function selectBookingSort(mode) {
  watchState.bookingSortBy = mode === 'checkin' ? 'checkin' : 'cancel';
  renderBookingToolbar();
  renderBookingsTable();
}

function getSortedBookings() {
  const isArchived = b => b.status === '已完成' || b.status === '已取消';
  const getCancelKey = b => (/^\d{4}-\d{2}-\d{2}$/.test(b.freeCancelDate) ? b.freeCancelDate : '9999-99-99');
  const getCheckinKey = b => parseBookingDateRange(b.dateRange).startDate || '9999-99-99';

  return watchState.bookings.slice().sort((a, b) => {
    const archDiff = Number(isArchived(a)) - Number(isArchived(b));
    if (archDiff !== 0) return archDiff;

    if (watchState.bookingSortBy === 'checkin') {
      return getCheckinKey(a).localeCompare(getCheckinKey(b)) || getCancelKey(a).localeCompare(getCancelKey(b));
    }
    return getCancelKey(a).localeCompare(getCancelKey(b)) || getCheckinKey(a).localeCompare(getCheckinKey(b));
  });
}

function renderBookingsTable() {
  const tbody = $w('booking-watch-tbody');
  if (!tbody) return;

  if (!watchState.password) {
    tbody.innerHTML = '';
    return;
  }

  if (!watchState.bookings.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--ink-muted);padding:18px;">尚無旅宿或機票追蹤項目，點選「＋ 新增追蹤項目」加入。</td></tr>';
    return;
  }

  const sortedList = getSortedBookings();
  const todayMs = new Date(`${todayWatchISO()}T00:00:00+08:00`).getTime();

  tbody.innerHTML = sortedList.map(b => {
    const isArchived = b.status === '已完成' || b.status === '已取消';
    let cancelBadge = '<span class="alert-badge normal">—</span>';
    if (/^\d{4}-\d{2}-\d{2}$/.test(b.freeCancelDate)) {
      const daysLeft = Math.round((new Date(`${b.freeCancelDate}T00:00:00+08:00`).getTime() - todayMs) / 86400000);
      if (daysLeft < 0) cancelBadge = `<span class="alert-badge normal">已過期 (${escWatch(b.freeCancelDate)})</span>`;
      else if (daysLeft <= 3) cancelBadge = `<span class="alert-badge urgent">⚠️ 剩 ${daysLeft} 天 (${escWatch(b.freeCancelDate)})</span>`;
      else cancelBadge = `<span class="alert-badge normal">${escWatch(b.freeCancelDate)}</span>`;
    }

    const isHit = b.currentPrice > 0 && b.targetPrice > 0 && b.currentPrice <= b.targetPrice;
    const statusBadge = (isHit && !isArchived)
      ? '<span class="alert-badge hit">✨ 達標</span>'
      : `<span class="alert-badge normal">${escWatch(b.status || '追蹤中')}</span>`;

    const { startDate, endDate } = parseBookingDateRange(b.dateRange);
    const nights = calcBookingNights(startDate, endDate);
    const displayRange = formatBookingDateRange(startDate, endDate) || (b.dateRange || '');
    const nightsTag = nights > 0
      ? `<span class="booking-nights-tag">${b.type === '機票' ? `${nights + 1} 天` : `${nights} 晚`}</span>`
      : '';

    const links = parseBookingLinks(b.url, b.platform);
    const linkCellHtml = links.length
      ? `<div class="booking-links-wrap">
          ${links.map(lk => `<a href="${escWatch(lk.url)}" target="_blank" rel="noopener noreferrer sponsored" class="booking-link-chip">${escWatch(lk.label)} ↗</a>`).join('')}
        </div>`
      : escWatch(b.platform || '—');

    return `
      <tr class="${isArchived ? 'booking-row-archived' : ''}">
        <td><strong>${escWatch(b.type)}</strong></td>
        <td>
          <div><strong>${escWatch(b.title)}</strong></div>
          <div style="font-size:0.78rem;color:var(--ink-muted);">
            ${escWatch(displayRange)}${nightsTag}${b.condition ? ` · ${escWatch(b.condition)}` : ''}
          </div>
        </td>
        <td>${escWatch(b.currency)} ${(Number(b.targetPrice) || 0).toLocaleString()}</td>
        <td>${escWatch(b.currency)} ${(Number(b.currentPrice) || 0).toLocaleString()}</td>
        <td>${cancelBadge}</td>
        <td>${statusBadge}</td>
        <td>${linkCellHtml}</td>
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
function closeWatchModal(force = false) {
  if (watchState.isModalSubmitting && !force) return;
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
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 儲存中…'; }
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
    closeWatchModal(true);
    await loadWatchData();
  });
}

/* --- 4B. 新增 / 編輯 / 刪除換匯批次 --- */
function openFxLotModal(editId = '') {
  if (!watchState.password) return unlockWatchAuth();
  const existing = editId ? watchState.fxLots.find(x => x.id === editId) : null;
  const d = existing || {
    id: '', date: todayWatchISO(), currency: 'JPY',
    foreignAmount: '', twdCost: '', rate: '', tripId: '', channel: '', note: ''
  };

  openWatchModal(existing ? '編輯換匯批次紀錄' : '新增換匯批次紀錄', `
    <div class="form-row-2">
      <div class="form-field"><label>換匯日期</label><input type="date" id="m-lot-date" value="${escWatch(d.date || todayWatchISO())}"></div>
      <div class="form-field"><label>幣別</label>
        <select id="m-lot-cur">
          ${[
            ['JPY', 'JPY 日圓'], ['KRW', 'KRW 韓元'], ['MYR', 'MYR 馬幣'],
            ['SGD', 'SGD 新幣'], ['HKD', 'HKD 港幣'], ['USD', 'USD 美元'], ['EUR', 'EUR 歐元']
          ].map(([v, lbl]) => `<option value="${v}" ${d.currency === v ? 'selected' : ''}>${lbl}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>外幣金額</label><input type="number" id="m-lot-amt" step="any" value="${d.foreignAmount || ''}" placeholder="例如 50000"></div>
      <div class="form-field"><label>台幣成本（NT$）</label><input type="number" id="m-lot-twd" step="1" value="${d.twdCost || ''}" placeholder="例如 10650"></div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>成交匯率（留空自動算）</label><input type="number" id="m-lot-rate" step="0.0001" value="${d.rate || ''}" placeholder="例如 0.2130"></div>
      <div class="form-field"><label>對應旅程 ID（選填）</label><input type="text" id="m-lot-trip" value="${escWatch(d.tripId)}" placeholder="例如 2027-malaysia-singapore"></div>
    </div>
    <div class="form-field"><label>換匯管道 / 備註</label><input type="text" id="m-lot-channel" value="${escWatch(d.channel || d.note || '')}" placeholder="例如 台銀線上結匯、ATM 提領"></div>
  `, async () => {
    const foreignAmount = Number($w('m-lot-amt').value) || 0;
    const twdCost = Math.round(Number($w('m-lot-twd').value) || 0);
    if (foreignAmount <= 0 || twdCost <= 0) return alert('請輸入有效的外幣金額與台幣成本');
    const rateInput = Number($w('m-lot-rate').value) || 0;
    const res = await callWatchGasPost({
      action: 'saveFxLot',
      data: {
        id: d.id || undefined,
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
    showWatchToast(existing ? '已更新換匯批次' : '已新增換匯批次');
    closeWatchModal(true);
    await loadWatchData();
  });
}

async function deleteWatchFxLot(id) {
  if (!watchState.password && !(await unlockWatchAuth())) return;
  if (!confirm('確定要刪除這筆換匯紀錄嗎？')) return;
  try {
    const res = await callWatchGasPost({ action: 'deleteFxLot', id });
    if (!res?.ok) return alert(res?.error || '刪除失敗');
    showWatchToast('已刪除換匯紀錄');
    await loadWatchData();
  } catch {
    alert('雲端連線失敗，請稍後再試');
  }
}

/* --- 4C. 新增 / 編輯 / 刪除旅宿與機票追蹤（雙日曆＋多平台連結） --- */
function buildLinkEditorRowHtml(label = '', url = '') {
  return `
    <div class="link-editor-row">
      <input type="text" class="m-bkw-link-label" value="${escWatch(label)}" placeholder="平台名（如 Agoda）">
      <input type="url" class="m-bkw-link-url" value="${escWatch(url)}" placeholder="https://…">
      <button type="button" class="watch-btn sm danger" onclick="removeBookingLinkRow(this)" title="移除此連結">✕</button>
    </div>`;
}

function addBookingLinkRow() {
  const listEl = $w('m-bkw-links-list');
  if (!listEl) return;
  listEl.insertAdjacentHTML('beforeend', buildLinkEditorRowHtml('', ''));
}

function removeBookingLinkRow(btn) {
  const listEl = $w('m-bkw-links-list');
  const row = btn?.closest('.link-editor-row');
  if (!listEl || !row) return;
  if (listEl.querySelectorAll('.link-editor-row').length <= 1) {
    row.querySelector('.m-bkw-link-label').value = '';
    row.querySelector('.m-bkw-link-url').value = '';
    return;
  }
  row.remove();
}

function updateModalNightsPreview() {
  const startVal = $w('m-bkw-start')?.value || '';
  const endVal = $w('m-bkw-end')?.value || '';
  const typeVal = $w('m-bkw-type')?.value || '飯店';
  const hint = $w('m-bkw-nights-hint');
  if (!hint) return;
  if (startVal && endVal) {
    const nights = calcBookingNights(startVal, endVal);
    if (endVal < startVal) {
      hint.textContent = '⚠️ 退房 / 回程日不能早於入住 / 出發日';
      hint.style.color = '#8F3B3B';
    } else if (nights > 0) {
      const spanText = typeVal === '機票' ? `共 ${nights + 1} 天` : `共 ${nights} 晚`;
      hint.textContent = `✓ 自動組合：${startVal} ~ ${endVal}（${spanText}）`;
      hint.style.color = '#2B624B';
    } else {
      hint.textContent = `✓ 單日行程：${startVal}`;
      hint.style.color = '';
    }
  } else if (startVal) {
    hint.textContent = `單日可留空退房日（目前：${startVal}）`;
    hint.style.color = '';
  } else {
    hint.textContent = '選擇入住與退房日後將自動計算晚數 / 天數';
    hint.style.color = '';
  }
}

function openBookingWatchModal(editId = '') {
  if (!watchState.password) return unlockWatchAuth();
  const existing = editId ? watchState.bookings.find(b => b.id === editId) : null;
  const d = existing || {
    id: '', type: '飯店', currency: 'TWD', title: '', dateRange: '',
    freeCancelDate: '', targetPrice: '', currentPrice: '', platform: '',
    tripId: '', condition: '', url: '', status: '追蹤中', notify: true
  };

  const { startDate, endDate } = parseBookingDateRange(d.dateRange);
  const existingLinks = parseBookingLinks(d.url, d.platform);
  const linkRowsHtml = existingLinks.length
    ? existingLinks.map(lk => buildLinkEditorRowHtml(lk.label, lk.url)).join('')
    : buildLinkEditorRowHtml('', '');

  openWatchModal(existing ? '編輯旅宿 / 機票追蹤' : '新增旅宿 / 機票價格追蹤', `
    <div class="form-row-2">
      <div class="form-field"><label>類型</label>
        <select id="m-bkw-type" onchange="updateModalNightsPreview()">
          ${['飯店', '機票', '票券'].map(v => `<option value="${v}" ${d.type === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
      <div class="form-field"><label>幣別</label>
        <select id="m-bkw-cur">
          ${['TWD', 'JPY', 'MYR', 'KRW', 'SGD', 'HKD', 'USD', 'EUR'].map(v => `<option value="${v}" ${d.currency === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-field"><label>項目名稱</label><input type="text" id="m-bkw-title" value="${escWatch(d.title)}" placeholder="例如 御宿野乃 仙台 或 KHH→NRT 機票"></div>
    <div class="form-row-2">
      <div class="form-field"><label>入住 / 出發日期</label><input type="date" id="m-bkw-start" value="${escWatch(startDate)}" onchange="updateModalNightsPreview()"></div>
      <div class="form-field"><label>退房 / 回程日期（選填）</label><input type="date" id="m-bkw-end" value="${escWatch(endDate)}" onchange="updateModalNightsPreview()"></div>
    </div>
    <div id="m-bkw-nights-hint" class="form-hint"></div>
    <div class="form-row-2">
      <div class="form-field"><label>可免費取消日（YYYY-MM-DD）</label><input type="date" id="m-bkw-cancel" value="${escWatch(d.freeCancelDate)}"></div>
      <div class="form-field"><label>狀態</label>
        <select id="m-bkw-status">
          ${['追蹤中', '達標', '已完成', '已取消'].map(v => `<option value="${v}" ${d.status === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>目標價格</label><input type="number" id="m-bkw-target" step="1" value="${d.targetPrice || ''}"></div>
      <div class="form-field"><label>目前報價</label><input type="number" id="m-bkw-curprice" step="1" value="${d.currentPrice || ''}"></div>
    </div>
    <div class="form-row-2">
      <div class="form-field"><label>主平台 / 航司（未貼網址時顯示）</label><input type="text" id="m-bkw-plat" value="${escWatch(d.platform)}" placeholder="例如 Agoda、Trip.com、虎航"></div>
      <div class="form-field"><label>對應旅程 ID（選填）</label><input type="text" id="m-bkw-trip" value="${escWatch(d.tripId)}" placeholder="例如 2027-malaysia-singapore"></div>
    </div>
    <div class="form-field"><label>方案條件備註</label><input type="text" id="m-bkw-cond" value="${escWatch(d.condition)}" placeholder="雙人房、含早餐、可免費取消"></div>
    <div class="form-field">
      <div class="link-editor-head">
        <label>比價 / 訂房連結（可掛多個平台，一鍵比價）</label>
        <button type="button" class="watch-btn sm" onclick="addBookingLinkRow()">＋ 新增連結</button>
      </div>
      <div id="m-bkw-links-list" class="link-editor-list">${linkRowsHtml}</div>
    </div>
    <div class="form-field">
      <label><input type="checkbox" id="m-bkw-notify" ${d.notify !== false ? 'checked' : ''}> 啟用達標與免費取消倒數 LINE 提醒</label>
    </div>
  `, async () => {
    const title = $w('m-bkw-title').value.trim();
    if (!title) return alert('請輸入項目名稱');

    const startVal = $w('m-bkw-start').value;
    const endVal = $w('m-bkw-end').value;
    if (startVal && endVal && endVal < startVal) {
      return alert('退房 / 回程日期不能早於入住 / 出發日期');
    }

    const linkItems = Array.from(document.querySelectorAll('#m-bkw-links-list .link-editor-row')).map(row => ({
      label: row.querySelector('.m-bkw-link-label')?.value || '',
      url: row.querySelector('.m-bkw-link-url')?.value || ''
    })).filter(it => it.url.trim());

    const serializedUrl = serializeBookingLinks(linkItems);
    let platformText = $w('m-bkw-plat').value.trim();
    if (!platformText && linkItems.length) {
      platformText = linkItems.map(it => it.label.trim() || inferPlatformLabelFromUrl(normalizeHttpUrl(it.url))).join(' + ');
    }

    const res = await callWatchGasPost({
      action: 'saveBookingWatch',
      data: {
        id: d.id || undefined,
        type: $w('m-bkw-type').value,
        currency: $w('m-bkw-cur').value,
        title,
        dateRange: formatBookingDateRange(startVal, endVal),
        freeCancelDate: $w('m-bkw-cancel').value,
        targetPrice: Number($w('m-bkw-target').value) || 0,
        currentPrice: Number($w('m-bkw-curprice').value) || 0,
        platform: platformText,
        status: $w('m-bkw-status').value,
        tripId: $w('m-bkw-trip').value.trim(),
        condition: $w('m-bkw-cond').value.trim(),
        url: serializedUrl,
        notify: Boolean($w('m-bkw-notify').checked)
      }
    });
    if (!res?.ok) throw new Error(res?.error || '儲存失敗');
    showWatchToast(existing ? '已更新追蹤項目' : '已加入價格追蹤');
    closeWatchModal(true);
    await loadWatchData();
  });

  updateModalNightsPreview();
}

async function deleteWatchBooking(id) {
  if (!watchState.password && !(await unlockWatchAuth())) return;
  if (!confirm('確定要移除這筆追蹤項目嗎？')) return;
  try {
    const res = await callWatchGasPost({ action: 'deleteBookingWatch', id });
    if (!res?.ok) return alert(res?.error || '刪除失敗');
    showWatchToast('已移除追蹤項目');
    await loadWatchData();
  } catch {
    alert('雲端連線失敗，請稍後再試');
  }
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
    <div class="form-field"><label>前往連結（選填）</label><input type="url" id="m-deal-url" placeholder="https://…"></div>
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
        url: normalizeHttpUrl($w('m-deal-url').value),
        sourceType: '手動精選',
        status: '有效'
      }
    });
    if (!res?.ok) throw new Error(res?.error || '儲存失敗');
    showWatchToast('已新增優惠情報');
    closeWatchModal(true);
    await loadWatchData();
  });
}

async function deleteWatchDeal(id) {
  if (!watchState.password && !(await unlockWatchAuth())) return;
  if (!confirm('確定要刪除這則優惠嗎？')) return;
  try {
    const res = await callWatchGasPost({ action: 'deleteDeal', id });
    if (!res?.ok) return alert(res?.error || '刪除失敗');
    showWatchToast('已刪除優惠');
    await loadWatchData();
  } catch {
    alert('雲端連線失敗，請稍後再試');
  }
}

/* --- 4E. 手動觸發立即巡邏 --- */
async function triggerWatchJobNow() {
  if (!watchState.password) return unlockWatchAuth();
  const btn = $w('btn-run-watch-now');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 巡邏中…'; }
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
  $w('btn-add-fx-lot')?.addEventListener('click', () => openFxLotModal(''));
  $w('btn-add-booking')?.addEventListener('click', () => openBookingWatchModal(''));
  $w('btn-add-deal')?.addEventListener('click', openDealModal);

  $w('watch-modal-close')?.addEventListener('click', () => closeWatchModal());
  $w('watch-modal-cancel')?.addEventListener('click', () => closeWatchModal());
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
