/* =====================================================================
   °•* Flâneur *•° 行旅集冊 - 朱印巡禮核心引擎 (collection/pilgrimage.js)
   功能：跨國雙冊切換、47 都道府縣制霸、巡禮圖鑑點亮、OSM 全球搜尋、R2 圖床與 GAS 雲端同步
   ===================================================================== */

/* === 1. 雲端同步與圖床設定 === */
// 【⚙️ 必填】請貼上你現有的 Google Apps Script 網頁應用程式網址（結尾為 /exec）
const GAS_API_URL = window.GAS_API_URL || 'https://script.google.com/macros/s/AKfycbyRbstjJeBCcJaO4hfQxovl46GEmA_l0YrY9UkhglvVA1zRG7RVazHrbHcIau8gl2c4/exec';

// Cloudflare R2 圖床公開網址（比照 _stamps 結構，御朱印實拍放在 _pilgrimage/）
const R2_MEDIA_BASE = 'https://pub-180de6e9b96341e68b7fc31ef30c4a2f.r2.dev';
const R2_PILGRIMAGE_BASE = `${R2_MEDIA_BASE}/_pilgrimage`;

// 編輯密碼快取鍵（與 journal-cloud.js、護照頁共用，解鎖一次全站互通）
const AUTH_STORAGE_KEY = 'flaneur_gas_pwd';

/* === 2. 狀態管理 === */
let catalogData = null;
let allRecords = [];
let cloudEditPassword = '';
let cloudSyncState = 'loading'; // loading | ready | error | unconfigured

let activeBookId = 'jp_goshuin';
let activeView = 'gallery'; // gallery | regions | catalog
let activeCollectionId = 'pref47';

const filterState = {
  search: '',
  regionOrCountry: 'ALL',
  siteType: 'ALL',
  artifactType: 'ALL',
  sort: 'date_desc'
};

let lastOsmResults = [];
let detailRecordId = null;

/* === 3. 基礎工具函式 === */
function $(id) {
  return document.getElementById(id);
}

function escHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function normalizeNameKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[\s・·\-—–_\/／「」『』【】]/g, '')
    .trim();
}

function normalizeImagePath(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(https?:)?\/\//i.test(s) || s.startsWith('data:')) return s;

  const clean = s.replace(/^\/+/, '');
  if (/^(media\/passport\/goshuin\/|media\/pilgrimage\/|_pilgrimage\/|_goshuin\/)/i.test(clean)) {
    const fileName = clean.replace(/^(media\/passport\/goshuin\/|media\/pilgrimage\/|_pilgrimage\/|_goshuin\/)/i, '');
    return `${R2_PILGRIMAGE_BASE}/${fileName}`;
  }
  if (clean.includes('/')) {
    return `${R2_MEDIA_BASE}/${clean}`;
  }
  return `${R2_PILGRIMAGE_BASE}/${clean}`;
}

function showToast(msg, isError = false) {
  const el = $('plgToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('error', Boolean(isError));
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2800);
}

function isGasConfigured() {
  return /^https:\/\/script\.google\.com\/macros\/s\//i.test(GAS_API_URL);
}

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/* === 4. 圖鑑查詢輔助 === */
function getBookDef(bookId) {
  return (catalogData?.books || []).find(b => b.id === bookId) || catalogData?.books?.[0];
}

function getSiteTypeDef(key) {
  return (catalogData?.siteTypes || []).find(t => t.key === key) || {
    key: 'shrine', label: '⛩️ 神社', short: '神社', color: '#A84438'
  };
}

function getArtifactDef(key) {
  return (catalogData?.artifactTypes || []).find(t => t.key === key) || {
    key, label: key, short: key, color: '#6E5A4F'
  };
}

function getCountryDef(code) {
  const c = String(code || '').toUpperCase();
  return (catalogData?.countries || []).find(x => x.code === c) || {
    code: c || 'OTHER', name: c || '其他', flag: '🌐', en: c
  };
}

function getPrefDef(prefCode) {
  const code = /^\d{1,2}$/.test(String(prefCode || '')) ? String(prefCode).padStart(2, '0') : '';
  return (catalogData?.japan?.prefectures || []).find(p => p.code === code) || null;
}

function getBookRecords(bookId = activeBookId) {
  return allRecords.filter(r => (r.bookId || (r.country === 'JP' ? 'jp_goshuin' : 'world_pilgrimage')) === bookId);
}

// 比對某座圖鑑社寺是否已被使用者收藏（支援 catalogId 精準綁定與名稱 / 別名比對）
function findRecordsForCatalogItem(catItem, records = allRecords) {
  const candidateKeys = new Set();
  const addKey = v => {
    const raw = String(v || '').trim().toLowerCase();
    const norm = normalizeNameKey(v);
    if (raw) candidateKeys.add(raw);
    if (norm) candidateKeys.add(norm);
  };
  addKey(catItem.name);
  addKey(catItem.localName);
  (catItem.aliases || []).forEach(addKey);

  return records.filter(rec => {
    if (rec.catalogId && rec.catalogId === catItem.id) return true;
    if (catItem.country && rec.country && rec.country !== catItem.country) return false;
    const rNameRaw = String(rec.name || '').trim().toLowerCase();
    const rNameNorm = normalizeNameKey(rec.name);
    const rLocalNorm = normalizeNameKey(rec.localName);
    return (
      (rNameRaw && candidateKeys.has(rNameRaw)) ||
      (rNameNorm && candidateKeys.has(rNameNorm)) ||
      (rLocalNorm && candidateKeys.has(rLocalNorm))
    );
  });
}

// 自動由文字或地址辨識日本都道府縣
function detectJapanPrefecture(text) {
  const hay = String(text || '').toLowerCase();
  if (!hay || !catalogData?.japan?.prefectures) return null;
  for (const p of catalogData.japan.prefectures) {
    const baseJa = p.ja.replace(/[都府県]$/, '');
    const baseZh = p.name.replace(/[都府縣]$/, '');
    if (
      hay.includes(p.ja.toLowerCase()) ||
      hay.includes(p.name.toLowerCase()) ||
      hay.includes(p.en.toLowerCase()) ||
      (baseJa.length >= 2 && hay.includes(baseJa.toLowerCase())) ||
      (baseZh.length >= 2 && hay.includes(baseZh.toLowerCase()))
    ) {
      return p;
    }
  }
  return null;
}

/* === 5. 雲端 API 與權限驗證 === */
async function callGasPost(payload) {
  if (!isGasConfigured()) {
    return { ok: false, error: '尚未設定 GAS_API_URL 雲端同步網址' };
  }
  const res = await fetch(GAS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, password: cloudEditPassword })
  });
  return res.json();
}

async function loadCloudRecords(showFeedback = false) {
  if (!isGasConfigured()) {
    cloudSyncState = 'unconfigured';
    allRecords = [];
    renderAll();
    return;
  }

  cloudSyncState = 'loading';
  renderAll();
  try {
    const res = await fetch(`${GAS_API_URL}?action=getPilgrimage`).then(r => r.json());
    if (res?.ok && Array.isArray(res.items)) {
      allRecords = res.items.map(item => ({
        ...item,
        bookId: item.bookId || (item.country === 'JP' ? 'jp_goshuin' : 'world_pilgrimage'),
        country: String(item.country || 'JP').toUpperCase(),
        prefCode: /^\d{1,2}$/.test(String(item.prefCode || '')) ? String(item.prefCode).padStart(2, '0') : String(item.prefCode || ''),
        artifactTypes: Array.isArray(item.artifactTypes) ? item.artifactTypes : []
      }));
      cloudSyncState = 'ready';
      if (showFeedback) showToast(`已同步最新紀錄，共 ${allRecords.length} 筆`);
    } else {
      cloudSyncState = 'error';
      if (showFeedback) showToast(res?.error || '讀取雲端資料失敗', true);
    }
  } catch (err) {
    cloudSyncState = 'error';
    if (showFeedback) showToast('連線雲端失敗，請稍後重試', true);
  }
  renderAll();
}

async function ensureUnlocked() {
  if (cloudEditPassword) return true;
  if (!isGasConfigured()) {
    showToast('請先在 pilgrimage.js 填入 GAS_API_URL', true);
    return false;
  }
  const pwd = prompt('請輸入雲端編輯密碼（與記帳 / 景點印章共用同一組密碼）：');
  if (!pwd) return false;
  try {
    const res = await fetch(GAS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'verifyPassword', password: pwd })
    }).then(r => r.json());

    if (res?.ok) {
      cloudEditPassword = pwd;
      try { localStorage.setItem(AUTH_STORAGE_KEY, pwd); } catch {}
      updateAuthUI();
      showToast('已解鎖編輯模式');
      return true;
    }
    showToast(res?.error || '密碼錯誤，請再確認一次', true);
    return false;
  } catch {
    showToast('驗證密碼時連線失敗', true);
    return false;
  }
}

function handleAuthButtonClick() {
  if (cloudEditPassword) {
    if (confirm('要鎖定編輯權限並清除此裝置的記住密碼嗎？')) {
      cloudEditPassword = '';
      try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch {}
      updateAuthUI();
      showToast('已切回公開檢視模式');
    }
  } else {
    ensureUnlocked();
  }
}

function updateAuthUI() {
  const btn = $('plgAuthBtn');
  if (!btn) return;
  if (cloudEditPassword) {
    btn.classList.add('unlocked');
    btn.innerHTML = '🔓 編輯已解鎖';
  } else {
    btn.classList.remove('unlocked');
    btn.innerHTML = '🔒 編輯解鎖';
  }
}

/* === 6. 切換分冊與檢視模式 === */
function switchBook(bookId) {
  if (!catalogData?.books?.some(b => b.id === bookId)) return;
  activeBookId = bookId;
  document.body.dataset.book = bookId;

  // 重設篩選器並選取該分冊預設的第一組巡禮圖鑑
  filterState.search = '';
  filterState.regionOrCountry = 'ALL';
  filterState.siteType = 'ALL';
  filterState.artifactType = 'ALL';
  if ($('plgSearchInput')) $('plgSearchInput').value = '';

  const bookCols = (catalogData.collections || []).filter(c => c.bookId === bookId);
  activeCollectionId = bookCols[0]?.id || '';

  // 更新「分區制霸」頁籤文字
  const regTab = document.querySelector('.plg-view-tab[data-view="regions"]');
  if (regTab) {
    regTab.textContent = bookId === 'jp_goshuin' ? '🗾 47 縣制霸' : '🗺️ 世界版圖';
  }

  renderAll();
}

function switchView(viewKey) {
  activeView = viewKey;
  document.querySelectorAll('.plg-view-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewKey);
  });

  if ($('plgViewGallery')) $('plgViewGallery').style.display = viewKey === 'gallery' ? '' : 'none';
  if ($('plgViewRegions')) $('plgViewRegions').style.display = viewKey === 'regions' ? '' : 'none';
  if ($('plgViewCatalog')) $('plgViewCatalog').style.display = viewKey === 'catalog' ? '' : 'none';

  renderCurrentView();
}

/* === 7. 主渲染流程 === */
function renderAll() {
  if (!catalogData) return;
  updateAuthUI();
  renderHeroAndBookSwitcher();
  renderKpiStrip();
  renderFilterControls();
  renderCurrentView();
}

function renderCurrentView() {
  if (!catalogData) return;
  if (activeView === 'gallery') renderGallery();
  else if (activeView === 'regions') renderRegionsView();
  else if (activeView === 'catalog') renderCatalogView();
}

function renderHeroAndBookSwitcher() {
  const book = getBookDef(activeBookId);
  if (!book) return;

  if ($('plgHeroEyebrow')) {
    $('plgHeroEyebrow').textContent = activeBookId === 'jp_goshuin'
      ? 'JAPAN GOSHUIN BOOK'
      : 'WORLD PILGRIMAGE ARCHIVE';
  }
  if ($('plgHeroTitle')) $('plgHeroTitle').textContent = `${book.icon} ${book.name}`;
  if ($('plgHeroSubtitle')) $('plgHeroSubtitle').textContent = book.subtitle;

  const switcher = $('bookSwitcher');
  if (switcher) {
    switcher.innerHTML = catalogData.books.map(b => {
      const cnt = getBookRecords(b.id).length;
      const isAct = b.id === activeBookId;
      return `
        <button type="button" class="book-switch-btn${isAct ? ' active' : ''}" onclick="PlgApp.switchBook('${escHtml(b.id)}')">
          <span>${escHtml(b.icon)} ${escHtml(b.shortName)}</span>
          <span class="book-switch-count">${cnt}</span>
        </button>`;
    }).join('');
  }
}

function renderKpiStrip() {
  const strip = $('plgKpiStrip');
  if (!strip) return;

  const records = getBookRecords(activeBookId);
  const uniqueSpots = new Set(records.map(r => normalizeNameKey(r.name) || r.name)).size;

  if (activeBookId === 'jp_goshuin') {
    const unlockedPrefs = new Set(records.map(r => r.prefCode).filter(Boolean)).size;
    const shrineCount = records.filter(r => r.siteType === 'shrine').length;
    const templeCount = records.filter(r => r.siteType === 'temple').length;
    const jpCatalog = (catalogData.catalog || []).filter(c => c.bookId === 'jp_goshuin');
    const unlockedCatalog = jpCatalog.filter(c => findRecordsForCatalogItem(c, records).length > 0).length;

    strip.innerHTML = `
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">收錄御朱印</div>
        <div class="plg-kpi-value">${records.length} <span style="font-size:0.85rem;font-weight:500;">枚</span></div>
        <div class="plg-kpi-sub">跨 ${uniqueSpots} 座社寺</div>
      </div>
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">47 都道府縣制霸</div>
        <div class="plg-kpi-value">${unlockedPrefs} / 47</div>
        <div class="plg-kpi-sub">達成率 ${Math.round((unlockedPrefs / 47) * 100)}%</div>
      </div>
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">神社 / 寺院分布</div>
        <div class="plg-kpi-value">${shrineCount} / ${templeCount}</div>
        <div class="plg-kpi-sub">⛩️ 神社與 🪷 古剎兼收</div>
      </div>
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">精選圖鑑點亮</div>
        <div class="plg-kpi-value">${unlockedCatalog} / ${jpCatalog.length}</div>
        <div class="plg-kpi-sub">47 縣代表・十社・東北選</div>
      </div>`;
  } else {
    const unlockedCountries = new Set(records.map(r => r.country).filter(Boolean)).size;
    const siteTypesUsed = new Set(records.map(r => r.siteType).filter(Boolean)).size;
    const worldCatalog = (catalogData.catalog || []).filter(c => c.bookId === 'world_pilgrimage');
    const unlockedCatalog = worldCatalog.filter(c => findRecordsForCatalogItem(c, records).length > 0).length;

    strip.innerHTML = `
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">世界巡禮典藏</div>
        <div class="plg-kpi-value">${records.length} <span style="font-size:0.85rem;font-weight:500;">枚</span></div>
        <div class="plg-kpi-sub">跨 ${uniqueSpots} 處信仰地標</div>
      </div>
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">探索國家 / 地區</div>
        <div class="plg-kpi-value">${unlockedCountries}</div>
        <div class="plg-kpi-sub">海外神社・古剎・教堂</div>
      </div>
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">涵蓋場域類型</div>
        <div class="plg-kpi-value">${siteTypesUsed} / ${catalogData.siteTypes.length}</div>
        <div class="plg-kpi-sub">多元宗教與古道印記</div>
      </div>
      <div class="plg-kpi-card">
        <div class="plg-kpi-label">世界巡禮圖鑑</div>
        <div class="plg-kpi-value">${unlockedCatalog} / ${worldCatalog.length}</div>
        <div class="plg-kpi-sub">星馬・台灣・朝聖之路</div>
      </div>`;
  }
}

/* === 8. 檢視一：我的集冊（篩選列 ＋ 和紙卡片牆） === */
function renderFilterControls() {
  const regSelect = $('plgRegionFilter');
  const siteSelect = $('plgSiteTypeFilter');
  const chipRow = $('plgArtifactChips');

  if (regSelect) {
    if (activeBookId === 'jp_goshuin') {
      const opts = ['<option value="ALL">全部都道府縣</option>'];
      (catalogData.japan.regions || []).forEach(reg => {
        const prefs = catalogData.japan.prefectures.filter(p => p.region === reg.id);
        opts.push(`<optgroup label="${escHtml(reg.name)}">`);
        prefs.forEach(p => {
          opts.push(`<option value="${escHtml(p.code)}"${filterState.regionOrCountry === p.code ? ' selected' : ''}>${escHtml(p.name)}</option>`);
        });
        opts.push('</optgroup>');
      });
      regSelect.innerHTML = opts.join('');
    } else {
      const opts = ['<option value="ALL">全部國家 / 地區</option>'];
      (catalogData.countries || []).filter(c => c.code !== 'JP').forEach(c => {
        opts.push(`<option value="${escHtml(c.code)}"${filterState.regionOrCountry === c.code ? ' selected' : ''}>${escHtml(c.flag)} ${escHtml(c.name)}</option>`);
      });
      regSelect.innerHTML = opts.join('');
    }
  }

  if (siteSelect) {
    const opts = ['<option value="ALL">全部場域類型</option>'];
    (catalogData.siteTypes || []).forEach(st => {
      opts.push(`<option value="${escHtml(st.key)}"${filterState.siteType === st.key ? ' selected' : ''}>${escHtml(st.label)}</option>`);
    });
    siteSelect.innerHTML = opts.join('');
  }

  if (chipRow) {
    const scoped = (catalogData.artifactTypes || []).filter(a => !a.scope || a.scope.includes(activeBookId));
    const chips = [
      `<button type="button" class="plg-chip${filterState.artifactType === 'ALL' ? ' active' : ''}" onclick="PlgApp.setArtifactFilter('ALL')">全部形式</button>`
    ];
    scoped.forEach(a => {
      chips.push(
        `<button type="button" class="plg-chip${filterState.artifactType === a.key ? ' active' : ''}" onclick="PlgApp.setArtifactFilter('${escHtml(a.key)}')">${escHtml(a.label)}</button>`
      );
    });
    chipRow.innerHTML = chips.join('');
  }
}

function getFilteredRecords() {
  const list = getBookRecords(activeBookId).filter(item => {
    if (filterState.regionOrCountry !== 'ALL') {
      if (activeBookId === 'jp_goshuin') {
        if (item.prefCode !== filterState.regionOrCountry) return false;
      } else {
        if (item.country !== filterState.regionOrCountry) return false;
      }
    }
    if (filterState.siteType !== 'ALL' && item.siteType !== filterState.siteType) return false;
    if (filterState.artifactType !== 'ALL' && !(item.artifactTypes || []).includes(filterState.artifactType)) return false;

    if (filterState.search) {
      const q = filterState.search.toLowerCase();
      const hay = `${item.name} ${item.localName} ${item.region} ${item.city} ${item.note} ${item.tripId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filterState.sort === 'date_asc') {
    list.sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
  } else if (filterState.sort === 'name_asc') {
    list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant'));
  } else {
    list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }
  return list;
}

function buildPlaceholderVisual(item) {
  const pref = item.country === 'JP' ? getPrefDef(item.prefCode) : null;
  const cornerText = pref ? pref.name : (item.region || getCountryDef(item.country).name);
  const sealText = item.siteType === 'temple' ? '奉拜<br>佛寶' : (item.siteType === 'shrine' ? '奉拜<br>朱印' : '巡禮<br>印記');
  const dateVertical = item.date ? item.date.replace(/-/g, '・') : '旅途典藏';

  return `
    <div class="plg-card-placeholder">
      <div class="plg-placeholder-corner">${escHtml(cornerText)}</div>
      <div class="plg-placeholder-seal">${sealText}</div>
      <div class="plg-placeholder-title">${escHtml(item.name)}</div>
      <div class="plg-placeholder-date">${escHtml(dateVertical)}</div>
    </div>`;
}

function renderGallery() {
  const grid = $('plgGalleryGrid');
  const banner = $('plgActiveFilterBanner');
  if (!grid) return;

  // 顯示目前生效的篩選條件提示條
  if (banner) {
    const activeLabels = [];
    if (filterState.regionOrCountry !== 'ALL') {
      if (activeBookId === 'jp_goshuin') {
        const p = getPrefDef(filterState.regionOrCountry);
        if (p) activeLabels.push(`地區：${p.name}`);
      } else {
        const c = getCountryDef(filterState.regionOrCountry);
        activeLabels.push(`國家：${c.flag} ${c.name}`);
      }
    }
    if (filterState.siteType !== 'ALL') activeLabels.push(`場域：${getSiteTypeDef(filterState.siteType).short}`);
    if (filterState.artifactType !== 'ALL') activeLabels.push(`形式：${getArtifactDef(filterState.artifactType).short}`);
    if (filterState.search) activeLabels.push(`關鍵字：「${filterState.search}」`);

    if (activeLabels.length) {
      banner.style.display = 'flex';
      banner.innerHTML = `
        <span>目前篩選：<strong>${escHtml(activeLabels.join(' ｜ '))}</strong></span>
        <button type="button" class="plg-btn plg-btn-ghost plg-btn-sm" onclick="PlgApp.resetFilters()">清除篩選</button>`;
    } else {
      banner.style.display = 'none';
    }
  }

  if (cloudSyncState === 'loading') {
    grid.innerHTML = `
      <div class="plg-empty">
        <div class="plg-empty-icon">⏳</div>
        <h3>正在翻開雲端巡禮冊⋯</h3>
        <p>正在從 Google 試算表同步你的御朱印與朝聖紀錄</p>
      </div>`;
    return;
  }

  if (cloudSyncState === 'unconfigured') {
    grid.innerHTML = `
      <div class="plg-empty">
        <div class="plg-empty-icon">⚙️</div>
        <h3>尚未填入 GAS 同步網址</h3>
        <p>請開啟 <code>collection/pilgrimage.js</code>，在第 8 行貼上你現有的 Google Apps Script <code>/exec</code> 網址後重新整理即可啟用雲端集冊。</p>
      </div>`;
    return;
  }

  if (cloudSyncState === 'error') {
    grid.innerHTML = `
      <div class="plg-empty">
        <div class="plg-empty-icon">📡</div>
        <h3>暫時無法連線至雲端集冊</h3>
        <p>請確認網路狀態或 Apps Script 已發布為最新版部署，再點擊下方重試。</p>
        <button type="button" class="plg-btn plg-btn-primary" onclick="PlgApp.reload()">🔄 重新同步</button>
      </div>`;
    return;
  }

  const list = getFilteredRecords();
  if (!list.length) {
    const hasAnyInBook = getBookRecords(activeBookId).length > 0;
    grid.innerHTML = hasAnyInBook
      ? `
        <div class="plg-empty">
          <div class="plg-empty-icon">🔍</div>
          <h3>目前篩選條件下沒有符合的收藏</h3>
          <p>試著清除篩選條件，或切換其他都道府縣與授與形式看看。</p>
          <button type="button" class="plg-btn plg-btn-ghost" onclick="PlgApp.resetFilters()">清除所有篩選</button>
        </div>`
      : `
        <div class="plg-empty">
          <div class="plg-empty-icon">${activeBookId === 'jp_goshuin' ? '⛩️' : '🌍'}</div>
          <h3>這本巡禮冊還是全新的第一頁</h3>
          <p>點擊右上角「＋ 登錄新頁」，輸入社寺或朝聖地標即可透過地圖自動帶入資訊，或直接切換至「巡禮圖鑑」挑選想點亮的名所。</p>
          <button type="button" class="plg-btn plg-btn-primary" onclick="PlgApp.openAddModal()">＋ 寫下第一頁收藏</button>
        </div>`;
    return;
  }

  grid.innerHTML = list.map(item => {
    const siteDef = getSiteTypeDef(item.siteType);
    const imgUrl = normalizeImagePath(item.imageFile);
    const locParts = [];
    if (item.country === 'JP') {
      const pref = getPrefDef(item.prefCode);
      if (pref) locParts.push(pref.name);
      else if (item.region) locParts.push(item.region);
    } else {
      const c = getCountryDef(item.country);
      locParts.push(`${c.flag} ${c.name}`);
      if (item.region) locParts.push(item.region);
    }
    if (item.city) locParts.push(item.city);

    const tagsHtml = (item.artifactTypes || []).slice(0, 3).map(k => {
      const def = getArtifactDef(k);
      return `<span class="plg-tag" style="color:${escHtml(def.color)};">${escHtml(def.short)}</span>`;
    }).join('');

    const tripHtml = item.tripId
      ? `<a class="plg-trip-pill" href="../journal.html?trip=${encodeURIComponent(item.tripId)}" onclick="event.stopPropagation();" title="前往對應遊記">📖 ${escHtml(item.day || '遊記')}</a>`
      : `<span>${escHtml(item.offering || '')}</span>`;

    const mediaHtml = imgUrl
      ? `<img src="${escHtml(imgUrl)}" alt="${escHtml(item.name)}" loading="lazy"
              onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';">
         <div class="plg-card-placeholder" style="display:none;">
           <div class="plg-placeholder-title">${escHtml(item.name)}</div>
         </div>`
      : buildPlaceholderVisual(item);

    return `
      <article class="plg-card" onclick="PlgApp.openDetailModal('${escHtml(item.id)}')">
        <div class="plg-card-media">
          ${mediaHtml}
          <span class="plg-site-badge" style="background:${escHtml(siteDef.color)};">${escHtml(siteDef.short)}</span>
          ${item.date ? `<span class="plg-date-badge">${escHtml(item.date.replace(/-/g, '.'))}</span>` : ''}
        </div>
        <div class="plg-card-body">
          <h3 class="plg-card-title">${escHtml(item.name)}</h3>
          <div class="plg-card-meta">📍 ${escHtml(locParts.join(' ・ ') || '未填寫地點')}</div>
          ${tagsHtml ? `<div class="plg-tag-list">${tagsHtml}</div>` : ''}
          <div class="plg-card-footer">
            <span>${item.note ? escHtml(item.note.slice(0, 18) + (item.note.length > 18 ? '…' : '')) : '點擊檢視詳情'}</span>
            ${tripHtml}
          </div>
        </div>
      </article>`;
  }).join('');
}

/* === 9. 檢視二：47 都道府縣制霸 / 世界版圖 === */
function renderRegionsView() {
  const container = $('plgRegionsContainer');
  if (!container) return;

  const records = getBookRecords(activeBookId);

  if (activeBookId === 'jp_goshuin') {
    const prefCounts = {};
    records.forEach(r => {
      if (r.prefCode) prefCounts[r.prefCode] = (prefCounts[r.prefCode] || 0) + 1;
    });
    const unlockedTotal = Object.keys(prefCounts).length;
    const pct = Math.round((unlockedTotal / 47) * 100);

    const blocksHtml = catalogData.japan.regions.map(reg => {
      const prefs = catalogData.japan.prefectures.filter(p => p.region === reg.id);
      const regUnlocked = prefs.filter(p => prefCounts[p.code] > 0).length;

      const tilesHtml = prefs.map(p => {
        const cnt = prefCounts[p.code] || 0;
        const isDone = cnt > 0;
        return `
          <button type="button" class="pref-tile${isDone ? ' unlocked' : ''}"
                  onclick="PlgApp.handlePrefTileClick('${escHtml(p.code)}', ${isDone ? 'true' : 'false'})"
                  title="${isDone ? `檢視 ${escHtml(p.name)} 的 ${cnt} 筆御朱印` : `尚未收錄，點擊立即登錄 ${escHtml(p.name)} 御朱印`}">
            <span>${escHtml(p.name.replace(/[都府縣]$/, ''))}</span>
            <span class="pref-tile-count">${isDone ? `${cnt} 枚` : '未點亮'}</span>
          </button>`;
      }).join('');

      return `
        <section class="region-block">
          <div class="region-header">
            <div class="region-name-wrap">
              <span class="region-dot" style="background:${escHtml(reg.color)};"></span>
              <span class="region-name">${escHtml(reg.name)}</span>
              <span class="region-en">${escHtml(reg.en)}</span>
            </div>
            <span class="region-stat">${regUnlocked} / ${prefs.length}</span>
          </div>
          <div class="pref-tiles">${tilesHtml}</div>
        </section>`;
    }).join('');

    container.innerHTML = `
      <div class="pref-summary-card">
        <div class="pref-progress-header">
          <h2 class="pref-progress-title">🗾 日本 47 都道府縣御朱印制霸進度</h2>
          <strong style="color:var(--plg-primary);font-size:1.05rem;">${unlockedTotal} / 47（${pct}%）</strong>
        </div>
        <div class="pref-progress-track">
          <div class="pref-progress-fill" style="width:${pct}%;"></div>
        </div>
        <p style="margin:10px 0 0;font-size:0.82rem;color:var(--text-light);">
          點擊「已點亮」的都道府縣可直接篩選該縣御朱印；點擊「未點亮」可快速開啟登錄視窗。
        </p>
      </div>
      <div class="region-grid">${blocksHtml}</div>`;
  } else {
    const countryCounts = {};
    records.forEach(r => {
      const c = r.country || 'OTHER';
      countryCounts[c] = (countryCounts[c] || 0) + 1;
    });
    const worldCountries = (catalogData.countries || []).filter(c => c.code !== 'JP');
    const unlockedCount = Object.keys(countryCounts).length;

    const tilesHtml = worldCountries.map(c => {
      const cnt = countryCounts[c.code] || 0;
      const isDone = cnt > 0;
      return `
        <button type="button" class="world-country-tile${isDone ? ' unlocked' : ''}"
                onclick="PlgApp.handleWorldCountryClick('${escHtml(c.code)}', ${isDone ? 'true' : 'false'})">
          <span style="font-weight:700;color:var(--text-dark);">${escHtml(c.flag)} ${escHtml(c.name)}</span>
          <span class="pref-tile-count">${isDone ? `${cnt} 枚` : '未探索'}</span>
        </button>`;
    }).join('');

    container.innerHTML = `
      <div class="pref-summary-card">
        <div class="pref-progress-header">
          <h2 class="pref-progress-title">🌍 世界朝聖與信仰巡禮版圖</h2>
          <strong style="color:var(--plg-primary);font-size:1.05rem;">已探索 ${unlockedCount} 個國家 / 地區</strong>
        </div>
        <p style="margin:0;font-size:0.84rem;color:var(--text-light);">
          收錄世界各地的百年古廟、印度廟、教堂朝聖印章（Sello）、清真寺與海外日本分社。點擊國家即可篩選或新增紀錄。
        </p>
      </div>
      <div class="world-country-grid">${tilesHtml}</div>`;
  }
}

function handlePrefTileClick(prefCode, isUnlocked) {
  if (isUnlocked) {
    filterState.regionOrCountry = prefCode;
    renderFilterControls();
    switchView('gallery');
  } else {
    const pref = getPrefDef(prefCode);
    openAddModal({ bookId: 'jp_goshuin', country: 'JP', prefCode, region: pref?.name || '' });
  }
}

function handleWorldCountryClick(countryCode, isUnlocked) {
  if (isUnlocked) {
    filterState.regionOrCountry = countryCode;
    renderFilterControls();
    switchView('gallery');
  } else {
    openAddModal({ bookId: 'world_pilgrimage', country: countryCode });
  }
}

/* === 10. 檢視三：主題巡禮圖鑑（未解鎖灰底 / 已解鎖點亮） === */
function renderCatalogView() {
  const tabsEl = $('plgCatalogTabs');
  const bannerEl = $('plgCatalogBanner');
  const gridEl = $('plgCatalogGrid');
  if (!tabsEl || !bannerEl || !gridEl) return;

  const bookCols = (catalogData.collections || []).filter(c => c.bookId === activeBookId);
  if (!bookCols.some(c => c.id === activeCollectionId)) {
    activeCollectionId = bookCols[0]?.id || '';
  }

  const records = getBookRecords(activeBookId);

  tabsEl.innerHTML = bookCols.map(col => {
    const items = catalogData.catalog.filter(x => (x.collections || []).includes(col.id));
    const done = items.filter(x => findRecordsForCatalogItem(x, records).length > 0).length;
    return `
      <button type="button" class="catalog-tab-btn${col.id === activeCollectionId ? ' active' : ''}"
              onclick="PlgApp.selectCollection('${escHtml(col.id)}')">
        <span>${escHtml(col.icon)} ${escHtml(col.shortName)}</span>
        <span style="opacity:0.82;font-size:0.76rem;">(${done}/${items.length})</span>
      </button>`;
  }).join('');

  const curCol = bookCols.find(c => c.id === activeCollectionId);
  if (!curCol) {
    bannerEl.innerHTML = '';
    gridEl.innerHTML = '';
    return;
  }

  const items = catalogData.catalog.filter(x => (x.collections || []).includes(curCol.id));
  const doneCount = items.filter(x => findRecordsForCatalogItem(x, records).length > 0).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  bannerEl.innerHTML = `
    <div style="flex:1;min-width:220px;">
      <div style="font-family:'Noto Serif TC',serif;font-weight:700;font-size:1.05rem;color:var(--text-dark);margin-bottom:4px;">
        ${escHtml(curCol.icon)} ${escHtml(curCol.name)}
      </div>
      <div style="font-size:0.84rem;color:var(--text-light);">${escHtml(curCol.desc)}</div>
    </div>
    <div style="min-width:160px;text-align:right;">
      <div style="font-size:0.82rem;font-weight:700;color:var(--plg-primary);margin-bottom:6px;">
        已點亮 ${doneCount} / ${items.length}（${pct}%）
      </div>
      <div class="pref-progress-track" style="height:8px;">
        <div class="pref-progress-fill" style="width:${pct}%;"></div>
      </div>
    </div>`;

  gridEl.innerHTML = items.map(spot => {
    const matched = findRecordsForCatalogItem(spot, records);
    const isUnlocked = matched.length > 0;
    const latest = matched[0] || null;
    const siteDef = getSiteTypeDef(spot.siteType);
    const thumbImg = latest ? normalizeImagePath(latest.imageFile) : '';
    const mapUrl = spot.lat && spot.lng
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spot.localName || spot.name)}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spot.name)}`;

    const thumbHtml = thumbImg
      ? `<img src="${escHtml(thumbImg)}" alt="${escHtml(spot.name)}" loading="lazy" onerror="this.remove();">`
      : `<span>${escHtml(siteDef.label.split(' ')[0])}</span>`;

    const locText = spot.country === 'JP'
      ? `${spot.region} ${spot.city || ''}`.trim()
      : `${getCountryDef(spot.country).flag} ${spot.region || getCountryDef(spot.country).name}`;

    const actionBtn = isUnlocked
      ? `<button type="button" class="plg-btn plg-btn-ghost plg-btn-sm" onclick="PlgApp.openDetailModal('${escHtml(latest.id)}')">檢視典藏 (${matched.length})</button>`
      : `<button type="button" class="plg-btn plg-btn-primary plg-btn-sm" onclick="PlgApp.openAddFromCatalog('${escHtml(spot.id)}')">＋ 登錄點亮</button>`;

    return `
      <div class="catalog-card ${isUnlocked ? 'unlocked' : 'locked'}">
        <div class="catalog-card-top">
          <div style="flex:1;min-width:0;">
            <span class="catalog-status-badge ${isUnlocked ? 'done' : 'todo'}">
              ${isUnlocked ? `✓ 已參拜・${escHtml(latest.date || '已收錄')}` : '未造訪'}
            </span>
            <h4 style="margin:6px 0 2px;font-family:'Noto Serif TC',serif;font-size:0.98rem;color:var(--text-dark);">
              ${escHtml(spot.name)}
            </h4>
            <div style="font-size:0.76rem;color:var(--text-light);">📍 ${escHtml(locText)}</div>
          </div>
          <div class="catalog-thumb">${thumbHtml}</div>
        </div>
        <p class="catalog-highlight">${escHtml(spot.highlight || '')}</p>
        <div class="catalog-card-actions">
          <a href="${mapUrl}" target="_blank" rel="noopener" style="font-size:0.78rem;color:var(--text-light);font-weight:600;">🗺️ 地圖</a>
          ${actionBtn}
        </div>
      </div>`;
  }).join('');
}

function selectCollection(colId) {
  activeCollectionId = colId;
  renderCatalogView();
}

/* === 11. 詳情彈窗與全螢幕檢視燈箱 === */
function openDetailModal(id) {
  const item = allRecords.find(r => r.id === id);
  if (!item) return;
  detailRecordId = id;

  const modal = $('plgDetailModal');
  const titleEl = $('plgDetailTitle');
  const bodyEl = $('plgDetailBody');
  const footerEl = $('plgDetailFooter');
  if (!modal || !bodyEl) return;

  const siteDef = getSiteTypeDef(item.siteType);
  const countryDef = getCountryDef(item.country);
  const prefDef = item.country === 'JP' ? getPrefDef(item.prefCode) : null;
  const imgUrl = normalizeImagePath(item.imageFile);

  const locationStr = item.country === 'JP'
    ? [prefDef?.name || item.region, item.city].filter(Boolean).join(' ・ ')
    : [`${countryDef.flag} ${countryDef.name}`, item.region, item.city].filter(Boolean).join(' ・ ');

  const tagsHtml = (item.artifactTypes || []).length
    ? item.artifactTypes.map(k => {
        const def = getArtifactDef(k);
        return `<span class="plg-tag" style="color:${escHtml(def.color)};">${escHtml(def.label)}</span>`;
      }).join('')
    : '<span style="font-size:0.8rem;color:var(--text-light);">未標記授與形式</span>';

  // 外部情報連結（Google Maps / 官網 / 日本限定 Hotokami 與 Omairi）
  const searchKeyword = item.localName || item.name;
  const mapsUrl = (item.lat !== null && item.lng !== null)
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${searchKeyword} ${item.region || ''}`.trim())}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${searchKeyword} ${locationStr}`.trim())}`;

  const extLinks = [
    `<a class="ext-link-btn" href="${mapsUrl}" target="_blank" rel="noopener">🗺️ Google Maps</a>`
  ];
  if (item.website) {
    const safeUrl = /^https?:\/\//i.test(item.website) ? item.website : `https://${item.website}`;
    extLinks.push(`<a class="ext-link-btn" href="${escHtml(safeUrl)}" target="_blank" rel="noopener">🌐 官方網站</a>`);
  }
  if (item.country === 'JP') {
    extLinks.push(
      `<a class="ext-link-btn" href="https://hotokami.jp/search/?keyword=${encodeURIComponent(searchKeyword)}" target="_blank" rel="noopener">⛩️ ホトカミ情報</a>`,
      `<a class="ext-link-btn" href="https://omairi.club/search?q=${encodeURIComponent(searchKeyword)}" target="_blank" rel="noopener">📕 Omairi 朱印</a>`
    );
  }
  if (item.tripId) {
    const tripUrl = `../journal.html?trip=${encodeURIComponent(item.tripId)}`;
    extLinks.push(`<a class="ext-link-btn" href="${tripUrl}" style="border-color:var(--plg-primary);color:var(--plg-primary);">📖 前往對應遊記${item.day ? `（${escHtml(item.day)}）` : ''}</a>`);
  }

  const photoBlock = imgUrl
    ? `<div class="detail-photo-frame" onclick="PlgApp.openLightbox('${escHtml(imgUrl)}')" title="點擊放大全螢幕細看">
         <img src="${escHtml(imgUrl)}" alt="${escHtml(item.name)}">
       </div>`
    : `<div class="detail-photo-frame" style="cursor:default;">${buildPlaceholderVisual(item)}</div>`;

  if (titleEl) titleEl.textContent = item.name;

  bodyEl.innerHTML = `
    <div class="detail-layout">
      ${photoBlock}
      <div class="detail-info-list">
        <div>
          <span class="plg-tag" style="color:${escHtml(siteDef.color)};margin-bottom:6px;">${escHtml(siteDef.label)}</span>
          <h3 style="margin:6px 0 4px;font-family:'Noto Serif TC',serif;font-size:1.35rem;color:var(--text-dark);">${escHtml(item.name)}</h3>
          ${item.localName && item.localName !== item.name ? `<div class="detail-local-name">${escHtml(item.localName)}</div>` : ''}
        </div>

        <div class="detail-meta-grid">
          <div class="detail-meta-item">
            <label>參拜地點</label>
            <span>${escHtml(locationStr || '未填寫')}</span>
          </div>
          <div class="detail-meta-item">
            <label>參拜日期</label>
            <span>${escHtml(item.date || '未填寫')}</span>
          </div>
          <div class="detail-meta-item">
            <label>初穗料 / 奉納</label>
            <span>${escHtml(item.offering || '—')}</span>
          </div>
          <div class="detail-meta-item">
            <label>所屬分冊</label>
            <span>${escHtml(getBookDef(item.bookId)?.shortName || item.bookId)}</span>
          </div>
        </div>

        <div>
          <div style="font-size:0.76rem;color:var(--text-light);font-weight:700;margin-bottom:6px;">授與形式標籤</div>
          <div class="plg-tag-list">${tagsHtml}</div>
        </div>

        ${item.note ? `<div class="detail-note-box">${escHtml(item.note)}</div>` : ''}

        <div>
          <div style="font-size:0.76rem;color:var(--text-light);font-weight:700;margin-bottom:6px;">探索與情報捷徑</div>
          <div class="ext-links-group">${extLinks.join('')}</div>
        </div>
      </div>
    </div>`;

  if (footerEl) {
    footerEl.innerHTML = `
      <button type="button" class="plg-btn plg-btn-danger plg-btn-sm" onclick="PlgApp.deleteRecord('${escHtml(item.id)}')">🗑️ 刪除紀錄</button>
      <div style="display:flex;gap:8px;">
        <button type="button" class="plg-btn plg-btn-ghost" onclick="PlgApp.closeDetailModal()">關閉</button>
        <button type="button" class="plg-btn plg-btn-primary" onclick="PlgApp.openEditModal('${escHtml(item.id)}')">✏️ 編輯這頁</button>
      </div>`;
  }

  modal.classList.add('open');
}

function closeDetailModal() {
  $('plgDetailModal')?.classList.remove('open');
  detailRecordId = null;
}

function openLightbox(url) {
  const lb = $('plgLightbox');
  const img = $('plgLightboxImg');
  if (!lb || !img) return;
  img.src = url;
  lb.classList.add('open');
}

function closeLightbox() {
  $('plgLightbox')?.classList.remove('open');
}

/* === 12. 新增 / 編輯彈窗 ＋ 表單聯動 === */
function populateFormSelects() {
  if (!catalogData) return;

  const bookSel = $('fBookId');
  if (bookSel) {
    bookSel.innerHTML = catalogData.books.map(b =>
      `<option value="${escHtml(b.id)}">${escHtml(b.icon)} ${escHtml(b.name)}</option>`
    ).join('');
  }

  const countrySel = $('fCountry');
  if (countrySel) {
    countrySel.innerHTML = catalogData.countries.map(c =>
      `<option value="${escHtml(c.code)}">${escHtml(c.flag)} ${escHtml(c.name)}</option>`
    ).join('');
  }

  const prefSel = $('fPrefCode');
  if (prefSel) {
    const opts = ['<option value="">請選擇都道府縣</option>'];
    catalogData.japan.regions.forEach(reg => {
      opts.push(`<optgroup label="${escHtml(reg.name)}">`);
      catalogData.japan.prefectures.filter(p => p.region === reg.id).forEach(p => {
        opts.push(`<option value="${escHtml(p.code)}">${escHtml(p.name)}（${escHtml(p.ja)}）</option>`);
      });
      opts.push('</optgroup>');
    });
    prefSel.innerHTML = opts.join('');
  }

  const siteSel = $('fSiteType');
  if (siteSel) {
    siteSel.innerHTML = catalogData.siteTypes.map(t =>
      `<option value="${escHtml(t.key)}">${escHtml(t.label)}</option>`
    ).join('');
  }
}

function renderFormArtifactPills(bookId, selectedKeys = []) {
  const wrap = $('fArtifactGroup');
  if (!wrap || !catalogData) return;
  const set = new Set(selectedKeys);
  const scoped = catalogData.artifactTypes.filter(a => !a.scope || a.scope.includes(bookId));

  wrap.innerHTML = scoped.map(a => {
    const isChecked = set.has(a.key);
    return `
      <label class="artifact-check-pill${isChecked ? ' checked' : ''}">
        <input type="checkbox" name="artifactTypes" value="${escHtml(a.key)}"${isChecked ? ' checked' : ''}
               onchange="this.parentElement.classList.toggle('checked', this.checked)">
        <span>${escHtml(a.label)}</span>
      </label>`;
  }).join('');
}

function syncFormBookAndCountryUI(preserveArtifacts = true) {
  const bookId = $('fBookId')?.value || 'jp_goshuin';
  const country = $('fCountry')?.value || 'JP';
  const isJapan = country === 'JP';

  if ($('fPrefWrap')) $('fPrefWrap').style.display = isJapan ? '' : 'none';
  if ($('fRegionWrap')) $('fRegionWrap').style.display = isJapan ? 'none' : '';
  if ($('plgOsmHint')) {
    $('plgOsmHint').textContent = bookId === 'jp_goshuin'
      ? '優先比對內建圖鑑 ＋ 即時查詢全日本社寺（OpenStreetMap）'
      : '優先比對世界圖鑑 ＋ 即時查詢全球廟宇 / 教堂 / 朝聖地標';
  }

  const currentSelected = preserveArtifacts
    ? Array.from(document.querySelectorAll('#fArtifactGroup input:checked')).map(el => el.value)
    : [];
  renderFormArtifactPills(bookId, currentSelected);
}

function updatePhotoPreview() {
  const thumb = $('fPhotoPreview');
  const raw = $('fImageFile')?.value || '';
  if (!thumb) return;
  const url = normalizeImagePath(raw);
  if (!url) {
    thumb.innerHTML = '無圖';
    return;
  }
  thumb.innerHTML = `<img src="${escHtml(url)}" alt="預覽" onerror="this.parentElement.textContent='載入失敗'">`;
}

function openAddModal(preset = {}) {
  const form = $('plgForm');
  if (!form) return;
  form.reset();

  const bookId = preset.bookId || activeBookId;
  const country = preset.country || (bookId === 'jp_goshuin' ? 'JP' : 'MY');

  $('plgFormModalTitle').textContent = '✨ 登錄新的一頁收藏';
  $('fId').value = '';
  $('fCatalogId').value = preset.catalogId || '';
  $('fBookId').value = bookId;
  $('fCountry').value = country;
  $('fPrefCode').value = preset.prefCode || '';
  $('fRegion').value = preset.region || '';
  $('fCity').value = preset.city || '';
  $('fName').value = preset.name || '';
  $('fLocalName').value = preset.localName || '';
  $('fSiteType').value = preset.siteType || (bookId === 'jp_goshuin' ? 'shrine' : 'temple');
  $('fDate').value = preset.date || getTodayStr();
  $('fOffering').value = preset.offering || (bookId === 'jp_goshuin' ? '初穗料 ¥500' : '');
  $('fImageFile').value = preset.imageFile || '';
  $('fLat').value = preset.lat ?? '';
  $('fLng').value = preset.lng ?? '';
  $('fWebsite').value = preset.website || '';
  $('fTripId').value = preset.tripId || '';
  $('fDay').value = preset.day || '';
  $('fSpotId').value = preset.spotId || '';
  $('fNote').value = preset.note || '';

  if ($('fDeleteBtn')) $('fDeleteBtn').style.display = 'none';
  if ($('plgOsmInput')) $('plgOsmInput').value = '';
  if ($('plgOsmResults')) $('plgOsmResults').innerHTML = '';

  syncFormBookAndCountryUI(false);
  renderFormArtifactPills(bookId, preset.artifactTypes || (bookId === 'jp_goshuin' ? ['direct'] : ['sello']));
  updatePhotoPreview();
  $('plgFormModal').classList.add('open');
}

function openAddFromCatalog(catalogId) {
  const spot = (catalogData?.catalog || []).find(c => c.id === catalogId);
  if (!spot) return;
  openAddModal({
    bookId: spot.bookId,
    catalogId: spot.id,
    name: spot.name,
    localName: spot.localName,
    country: spot.country,
    prefCode: spot.prefCode || '',
    region: spot.region || '',
    city: spot.city || '',
    siteType: spot.siteType,
    lat: spot.lat,
    lng: spot.lng
  });
}

function openEditModal(id) {
  const item = allRecords.find(r => r.id === id);
  if (!item) return;
  closeDetailModal();

  $('plgFormModalTitle').textContent = `✏️ 編輯：${item.name}`;
  $('fId').value = item.id;
  $('fCatalogId').value = item.catalogId || '';
  $('fBookId').value = item.bookId || 'jp_goshuin';
  $('fCountry').value = item.country || 'JP';
  $('fPrefCode').value = item.prefCode || '';
  $('fRegion').value = item.region || '';
  $('fCity').value = item.city || '';
  $('fName').value = item.name || '';
  $('fLocalName').value = item.localName || '';
  $('fSiteType').value = item.siteType || 'shrine';
  $('fDate').value = item.date || '';
  $('fOffering').value = item.offering || '';
  $('fImageFile').value = item.imageFile || '';
  $('fLat').value = item.lat ?? '';
  $('fLng').value = item.lng ?? '';
  $('fWebsite').value = item.website || '';
  $('fTripId').value = item.tripId || '';
  $('fDay').value = item.day || '';
  $('fSpotId').value = item.spotId || '';
  $('fNote').value = item.note || '';

  if ($('fDeleteBtn')) $('fDeleteBtn').style.display = 'inline-flex';
  if ($('plgOsmInput')) $('plgOsmInput').value = '';
  if ($('plgOsmResults')) $('plgOsmResults').innerHTML = '';

  syncFormBookAndCountryUI(false);
  renderFormArtifactPills(item.bookId || 'jp_goshuin', item.artifactTypes || []);
  updatePhotoPreview();
  $('plgFormModal').classList.add('open');
}

function closeFormModal() {
  $('plgFormModal')?.classList.remove('open');
}

/* === 13. 本地圖鑑 ＋ OpenStreetMap 全球即時社寺搜尋 === */
function inferSiteTypeFromOsm(osm) {
  const tags = osm.extratags || {};
  const religion = String(tags.religion || '').toLowerCase();
  const hay = `${osm.name || ''} ${osm.display_name || ''} ${osm.type || ''}`.toLowerCase();

  if (religion === 'shinto' || /神社|神宮|大社|八幡宮|天満宮|天滿宮|稲荷|稻荷|shrine/i.test(hay)) return 'shrine';
  if (religion === 'buddhist' || /寺|院|堂|大佛|temple|pagoda/i.test(hay)) return 'temple';
  if (religion === 'christian' || /教堂|修道院|church|cathedral|basilica|chapel|abbey/i.test(hay)) return 'church';
  if (religion === 'muslim' || /清真寺|mosque|masjid/i.test(hay)) return 'mosque';
  if (religion === 'hindu' || religion === 'taoist' || /宮|廟|亭|興都|kuil|tokong/i.test(hay)) return 'folk_temple';
  return $('fBookId')?.value === 'jp_goshuin' ? 'shrine' : 'temple';
}

async function searchPlacesOnline() {
  const input = $('plgOsmInput');
  const resultsEl = $('plgOsmResults');
  const btn = $('plgOsmBtn');
  if (!input || !resultsEl) return;

  const query = input.value.trim();
  if (!query) {
    showToast('請輸入社寺、教堂或地標名稱再搜尋', true);
    return;
  }

  const bookId = $('fBookId')?.value || activeBookId;
  const qLower = query.toLowerCase();

  // 1. 先比對內建精選圖鑑（毫秒級回應）
  const localMatches = (catalogData?.catalog || [])
    .filter(c => {
      const hay = `${c.name} ${c.localName || ''} ${(c.aliases || []).join(' ')} ${c.region || ''} ${c.city || ''}`.toLowerCase();
      return hay.includes(qLower);
    })
    .slice(0, 4)
    .map(c => ({
      source: 'catalog',
      catalogId: c.id,
      bookId: c.bookId,
      name: c.name,
      localName: c.localName || c.name,
      country: c.country,
      prefCode: c.prefCode || '',
      region: c.region || '',
      city: c.city || '',
      siteType: c.siteType,
      lat: c.lat,
      lng: c.lng,
      website: '',
      subtitle: `⭐ 內建圖鑑・${c.region || ''} ${c.city || ''}`.trim()
    }));

  resultsEl.innerHTML = '<div style="font-size:0.82rem;color:var(--text-light);padding:6px;">🔎 正在查詢 OpenStreetMap 地圖資料庫⋯</div>';
  if (btn) btn.disabled = true;

  let osmMatches = [];
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      addressdetails: '1',
      extratags: '1',
      namedetails: '1',
      'accept-language': 'zh-TW,ja,en',
      limit: '7',
      q: query
    });
    if (bookId === 'jp_goshuin') {
      params.set('countrycodes', 'jp');
    }

    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { Accept: 'application/json' }
    });
    if (res.ok) {
      const data = await res.json();
      osmMatches = (Array.isArray(data) ? data : []).map(item => {
        const addr = item.address || {};
        const nd = item.namedetails || {};
        const cc = String(addr.country_code || (bookId === 'jp_goshuin' ? 'jp' : '')).toUpperCase();
        const pref = cc === 'JP'
          ? detectJapanPrefecture(`${addr.province || ''} ${addr.state || ''} ${addr.region || ''} ${item.display_name || ''}`)
          : null;
        const city = addr.city || addr.town || addr.village || addr.city_district || addr.suburb || addr.county || '';
        const region = pref ? pref.name : (addr.state || addr.province || addr.region || city || '');
        const bestName = nd['name:zh-Hant'] || nd['name:zh'] || item.name || query;
        const localName = nd['name:ja'] || nd.name || item.name || bestName;
        const website = item.extratags?.website || item.extratags?.['contact:website'] || '';

        return {
          source: 'osm',
          catalogId: '',
          bookId: cc === 'JP' ? 'jp_goshuin' : 'world_pilgrimage',
          name: bestName,
          localName,
          country: (catalogData.countries.some(c => c.code === cc) ? cc : 'OTHER'),
          prefCode: pref ? pref.code : '',
          region,
          city,
          siteType: inferSiteTypeFromOsm(item),
          lat: item.lat ? Number(Number(item.lat).toFixed(5)) : '',
          lng: item.lon ? Number(Number(item.lon).toFixed(5)) : '',
          website,
          subtitle: `🗺️ OSM・${item.display_name || ''}`
        };
      });
    }
  } catch {
    // OSM 暫時無回應時仍保留本地圖鑑結果
  } finally {
    if (btn) btn.disabled = false;
  }

  lastOsmResults = [...localMatches, ...osmMatches];
  if (!lastOsmResults.length) {
    resultsEl.innerHTML = '<div style="font-size:0.82rem;color:var(--text-light);padding:6px;">找不到相符地標，請嘗試輸入日文 / 英文原名，或直接於下方手動填寫。</div>';
    return;
  }

  resultsEl.innerHTML = lastOsmResults.map((r, idx) => `
    <button type="button" class="osm-result-item" onclick="PlgApp.applySearchResult(${idx})">
      <div style="min-width:0;flex:1;">
        <div class="osm-result-name">${escHtml(r.name)}${r.localName && r.localName !== r.name ? ` <span style="font-weight:400;color:var(--text-light);">(${escHtml(r.localName)})</span>` : ''}</div>
        <div class="osm-result-sub">${escHtml(r.subtitle.slice(0, 68))}${r.subtitle.length > 68 ? '…' : ''}</div>
      </div>
      <span style="font-size:0.75rem;font-weight:700;color:var(--plg-primary);white-space:nowrap;">套用 ➔</span>
    </button>`).join('');
}

function applySearchResult(idx) {
  const r = lastOsmResults[idx];
  if (!r) return;

  $('fCatalogId').value = r.catalogId || '';
  $('fBookId').value = r.bookId || activeBookId;
  $('fCountry').value = r.country || 'JP';
  syncFormBookAndCountryUI(true);

  if (r.country === 'JP') {
    $('fPrefCode').value = r.prefCode || '';
  }
  $('fRegion').value = r.region || '';
  $('fCity').value = r.city || '';
  $('fName').value = r.name || '';
  $('fLocalName').value = r.localName || '';
  $('fSiteType').value = r.siteType || 'shrine';
  $('fLat').value = r.lat ?? '';
  $('fLng').value = r.lng ?? '';
  if (r.website) $('fWebsite').value = r.website;

  $('plgOsmResults').innerHTML = '';
  showToast(`已帶入「${r.name}」地點資料`);
}

/* === 14. 儲存與刪除（雲端同步） === */
async function handleFormSubmit(ev) {
  ev.preventDefault();
  const ok = await ensureUnlocked();
  if (!ok) return;

  const bookId = $('fBookId').value || 'jp_goshuin';
  const country = $('fCountry').value || 'JP';
  const prefCode = country === 'JP' ? ($('fPrefCode').value || '') : '';
  const prefDef = country === 'JP' ? getPrefDef(prefCode) : null;
  const region = country === 'JP'
    ? (prefDef ? prefDef.name : $('fRegion').value.trim())
    : $('fRegion').value.trim();

  const artifactTypes = Array.from(document.querySelectorAll('#fArtifactGroup input:checked')).map(el => el.value);

  const payloadData = {
    id: $('fId').value.trim() || '',
    bookId,
    catalogId: $('fCatalogId').value.trim(),
    name: $('fName').value.trim(),
    localName: $('fLocalName').value.trim(),
    country,
    prefCode,
    region,
    city: $('fCity').value.trim(),
    siteType: $('fSiteType').value || 'shrine',
    artifactTypes,
    date: $('fDate').value.trim(),
    offering: $('fOffering').value.trim(),
    imageFile: $('fImageFile').value.trim(),
    lat: $('fLat').value.trim(),
    lng: $('fLng').value.trim(),
    website: $('fWebsite').value.trim(),
    tripId: $('fTripId').value.trim(),
    day: $('fDay').value.trim(),
    spotId: $('fSpotId').value.trim(),
    note: $('fNote').value.trim()
  };

  if (!payloadData.name) {
    showToast('請輸入社寺或朝聖地標名稱', true);
    return;
  }

  const submitBtn = $('fSubmitBtn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '儲存同步中⋯';
  }

  try {
    const res = await callGasPost({ action: 'savePilgrimage', data: payloadData });
    if (res?.ok) {
      closeFormModal();
      showToast(`已收藏「${payloadData.name}」至雲端巡禮冊`);
      if (bookId !== activeBookId) activeBookId = bookId;
      document.body.dataset.book = activeBookId;
      await loadCloudRecords(false);
    } else {
      showToast(res?.error || '儲存失敗，請稍後重試', true);
    }
  } catch {
    showToast('儲存時連線異常，請重試', true);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '💾 儲存至巡禮冊';
    }
  }
}

async function deleteRecord(id) {
  const targetId = id || $('fId')?.value;
  if (!targetId) return;
  const item = allRecords.find(r => r.id === targetId);
  if (!confirm(`確定要刪除「${item?.name || '這筆紀錄'}」嗎？刪除後無法復原。`)) return;

  const ok = await ensureUnlocked();
  if (!ok) return;

  try {
    const res = await callGasPost({ action: 'deletePilgrimage', id: targetId });
    if (res?.ok) {
      closeDetailModal();
      closeFormModal();
      showToast('已從雲端刪除該筆紀錄');
      await loadCloudRecords(false);
    } else {
      showToast(res?.error || '刪除失敗', true);
    }
  } catch {
    showToast('刪除時連線異常，請稍後重試', true);
  }
}

/* === 15. 篩選器事件綁定與初始化 === */
function setArtifactFilter(key) {
  filterState.artifactType = key;
  renderFilterControls();
  renderGallery();
}

function resetFilters() {
  filterState.search = '';
  filterState.regionOrCountry = 'ALL';
  filterState.siteType = 'ALL';
  filterState.artifactType = 'ALL';
  filterState.sort = 'date_desc';
  if ($('plgSearchInput')) $('plgSearchInput').value = '';
  if ($('plgSortSelect')) $('plgSortSelect').value = 'date_desc';
  renderFilterControls();
  renderGallery();
}

function bindEvents() {
  $('plgAuthBtn')?.addEventListener('click', handleAuthButtonClick);
  $('plgAddBtn')?.addEventListener('click', () => openAddModal());
  $('plgRefreshBtn')?.addEventListener('click', () => loadCloudRecords(true));

  document.querySelectorAll('.plg-view-tab').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  $('plgSearchInput')?.addEventListener('input', e => {
    filterState.search = e.target.value.trim();
    renderGallery();
  });

  $('plgRegionFilter')?.addEventListener('change', e => {
    filterState.regionOrCountry = e.target.value;
    renderGallery();
  });

  $('plgSiteTypeFilter')?.addEventListener('change', e => {
    filterState.siteType = e.target.value;
    renderGallery();
  });

  $('plgSortSelect')?.addEventListener('change', e => {
    filterState.sort = e.target.value;
    renderGallery();
  });

  $('fBookId')?.addEventListener('change', () => {
    const book = getBookDef($('fBookId').value);
    if (book?.defaultCountry) $('fCountry').value = book.defaultCountry;
    else if ($('fCountry').value === 'JP') $('fCountry').value = 'MY';
    syncFormBookAndCountryUI(false);
  });

  $('fCountry')?.addEventListener('change', () => syncFormBookAndCountryUI(true));
  $('fImageFile')?.addEventListener('input', updatePhotoPreview);
  $('plgOsmBtn')?.addEventListener('click', searchPlacesOnline);
  $('plgOsmInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchPlacesOnline();
    }
  });
  $('plgForm')?.addEventListener('submit', handleFormSubmit);
  $('fDeleteBtn')?.addEventListener('click', () => deleteRecord($('fId').value));

  // 點擊遮罩或按 ESC 關閉彈窗與燈箱
  ['plgDetailModal', 'plgFormModal'].forEach(id => {
    $(id)?.addEventListener('click', e => {
      if (e.target.id === id) {
        if (id === 'plgDetailModal') closeDetailModal();
        else closeFormModal();
      }
    });
  });

  $('plgLightbox')?.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeLightbox();
      closeDetailModal();
      closeFormModal();
    }
  });
}

async function initPilgrimageApp() {
  try {
    cloudEditPassword = localStorage.getItem(AUTH_STORAGE_KEY) || '';
  } catch {
    cloudEditPassword = '';
  }

  // 讀取網址參數（支援 ?book=world_pilgrimage&view=regions&pref=13）
  const params = new URLSearchParams(window.location.search);
  const qBook = params.get('book');
  const qView = params.get('view');
  const qPref = params.get('pref');

  try {
    catalogData = await fetch('./pilgrimage-catalog.json?v=20261129').then(r => r.json());
  } catch {
    showToast('載入巡禮圖鑑檔（pilgrimage-catalog.json）失敗', true);
    return;
  }

  if (qBook && catalogData.books.some(b => b.id === qBook)) {
    activeBookId = qBook;
  }
  document.body.dataset.book = activeBookId;

  const bookCols = (catalogData.collections || []).filter(c => c.bookId === activeBookId);
  activeCollectionId = bookCols[0]?.id || '';

  if (qPref) {
    filterState.regionOrCountry = qPref.padStart(2, '0');
  }

  populateFormSelects();
  bindEvents();

  if (qView && ['gallery', 'regions', 'catalog'].includes(qView)) {
    switchView(qView);
  } else {
    switchView('gallery');
  }

  await loadCloudRecords(false);
}

// 匯出給 HTML onclick 呼叫的公開介面
window.PlgApp = {
  switchBook,
  switchView,
  selectCollection,
  setArtifactFilter,
  resetFilters,
  handlePrefTileClick,
  handleWorldCountryClick,
  openDetailModal,
  closeDetailModal,
  openLightbox,
  closeLightbox,
  openAddModal,
  openAddFromCatalog,
  openEditModal,
  closeFormModal,
  applySearchResult,
  deleteRecord,
  reload: () => loadCloudRecords(true)
};

document.addEventListener('DOMContentLoaded', initPilgrimageApp);
