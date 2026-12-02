/* =====================================================================
   °•* Flâneur *•° 行前備忘（Brief）前端引擎
   支援網址參數：?country=日本（自動切換並連動該國準備與相關網頁）
   ===================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'flaneur_brief_checked_v1';
  const $ = id => document.getElementById(id);

  const state = {
    alwaysRequired: [],
    countries: [],
    selectedCountry: 'ALL',
    checkedIds: new Set()
  };

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^(https?:\/\/|\.\.?\/|[a-zA-Z0-9_-]+\/|[a-zA-Z0-9_-]+\.html)/i.test(s)) return s;
    return '';
  }

  function normalizeCountry(name) {
    return String(name || '').trim().replace(/^臺灣$/, '台灣');
  }

  function loadCheckedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) state.checkedIds = new Set(arr);
      }
    } catch (e) {}
  }

  function saveCheckedState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.checkedIds]));
    } catch (e) {}
  }

  function buildFlagImg(flagCode, altName) {
    const c = String(flagCode || '').trim().toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    return `<img class="country-flag-mini" src="https://flagcdn.com/${c}.svg" alt="${escHtml(altName)} 國旗" loading="lazy" onerror="this.style.display='none'">`;
  }

  function renderAlwaysRequired() {
    const wrap = $('brief-universal-list');
    const prog = $('brief-universal-progress');
    if (!wrap) return;

    const list = state.alwaysRequired;
    const doneCount = list.filter(item => state.checkedIds.has(item.id)).length;
    if (prog) {
      prog.textContent = `已核對 ${doneCount} / ${list.length} 項（本機自動記憶）`;
    }

    if (!list.length) {
      wrap.innerHTML = `<div class="brief-empty">尚未設定通用必備項目。</div>`;
      return;
    }

    wrap.innerHTML = list.map(item => {
      const checked = state.checkedIds.has(item.id);
      return `
        <div class="universal-card ${checked ? 'is-checked' : ''}" data-req-id="${escHtml(item.id)}">
          <div class="universal-top">
            <label class="universal-check-label">
              <input type="checkbox" ${checked ? 'checked' : ''} data-req-check="${escHtml(item.id)}">
              <span>${escHtml(item.title)}</span>
            </label>
            ${item.badge ? `<span class="universal-badge">${escHtml(item.badge)}</span>` : ''}
          </div>
          ${item.desc ? `<p class="universal-desc">${escHtml(item.desc)}</p>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderCountryPills() {
    const wrap = $('brief-country-pills');
    if (!wrap) return;

    const pills = [
      { key: 'ALL', label: '全部國家', flagCode: '' },
      ...state.countries.map(c => ({ key: c.country, label: c.country, flagCode: c.flagCode || '' }))
    ];

    wrap.innerHTML = pills.map(p => {
      const active = state.selectedCountry === p.key ? 'active' : '';
      return `
        <button type="button" class="country-pill ${active}" data-brief-country="${escHtml(p.key)}">
          ${p.flagCode ? buildFlagImg(p.flagCode, p.label) : '🌐'}
          <span>${escHtml(p.label)}</span>
        </button>
      `;
    }).join('');
  }

  function renderCountryBlocks() {
    const wrap = $('brief-country-blocks');
    if (!wrap) return;

    const targetList = state.selectedCountry === 'ALL'
      ? state.countries
      : state.countries.filter(c => normalizeCountry(c.country) === normalizeCountry(state.selectedCountry));

    if (!targetList.length) {
      wrap.innerHTML = `
        <div class="brief-empty">
          目前尚無「${escHtml(state.selectedCountry)}」的專屬行前須知，上方「每次出國都要」清單仍可完整核對。
        </div>
      `;
      return;
    }

    wrap.innerHTML = targetList.map(c => {
      const items = Array.isArray(c.checklist) ? c.checklist : [];
      const links = Array.isArray(c.relatedLinks) ? c.relatedLinks.filter(l => l && safeUrl(l.url)) : [];

      const itemsHtml = items.map(it => `
        <li class="country-item-row">
          ${it.category ? `<span class="country-item-cat">${escHtml(it.category)}</span>` : ''}
          <div>${escHtml(it.detail || '')}</div>
        </li>
      `).join('');

      const linksHtml = links.length ? `
        <div class="country-links-wrap">
          <span class="country-links-label">🔗 相關網頁：</span>
          ${links.map(lk => {
            const isExt = lk.type === 'external' || /^https?:\/\//i.test(lk.url);
            const extAttrs = isExt ? ` target="_blank" rel="noopener noreferrer"` : '';
            const cls = isExt ? 'brief-link-chip secondary' : 'brief-link-chip';
            return `<a href="${escHtml(safeUrl(lk.url))}" class="${cls}"${extAttrs}>${escHtml(lk.label || '前往連結')}${isExt ? ' ↗' : ''}</a>`;
          }).join('')}
        </div>
      ` : '';

      return `
        <article class="country-block" id="country-${encodeURIComponent(c.country)}">
          <div class="country-block-head">
            <h3 class="country-block-title">
              ${buildFlagImg(c.flagCode, c.country)}
              <span>${escHtml(c.country)}</span>
            </h3>
            ${c.tagline ? `<span class="country-block-tagline">${escHtml(c.tagline)}</span>` : ''}
          </div>
          <ul class="country-items-list">${itemsHtml}</ul>
          ${linksHtml}
        </article>
      `;
    }).join('');
  }

  function applyQueryCountry() {
    const params = new URLSearchParams(location.search);
    const rawCountry = normalizeCountry(params.get('country') || '');
    if (!rawCountry) return;

    const matched = state.countries.find(c =>
      normalizeCountry(c.country) === rawCountry ||
      normalizeCountry(c.country).includes(rawCountry) ||
      rawCountry.includes(normalizeCountry(c.country))
    );
    if (matched) {
      state.selectedCountry = matched.country;
    }
  }

  function bindEvents() {
    document.addEventListener('change', e => {
      const chk = e.target.closest('input[type="checkbox"][data-req-check]');
      if (!chk) return;
      const id = chk.dataset.reqCheck;
      if (chk.checked) state.checkedIds.add(id);
      else state.checkedIds.delete(id);
      saveCheckedState();
      renderAlwaysRequired();
    });

    document.addEventListener('click', e => {
      const countryBtn = e.target.closest('button[data-brief-country]');
      if (countryBtn) {
        state.selectedCountry = countryBtn.dataset.briefCountry || 'ALL';
        renderCountryPills();
        renderCountryBlocks();
        return;
      }

      if (e.target.closest('label, input, a, button')) return;

      const card = e.target.closest('.universal-card[data-req-id]');
      if (card) {
        const id = card.dataset.reqId;
        if (state.checkedIds.has(id)) state.checkedIds.delete(id);
        else state.checkedIds.add(id);
        saveCheckedState();
        renderAlwaysRequired();
      }
    });
  }

  async function init() {
    loadCheckedState();
    bindEvents();

    try {
      const res = await fetch(`./brief.json?v=${Date.now()}`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (data.pageSubtitle && $('brief-hero-desc')) {
        $('brief-hero-desc').textContent = data.pageSubtitle;
      }
      if (data.updatedAt && $('brief-updated-at')) {
        $('brief-updated-at').textContent = `最後更新：${data.updatedAt}`;
      }

      state.alwaysRequired = Array.isArray(data.alwaysRequired) ? data.alwaysRequired : [];
      state.countries = Array.isArray(data.countries) ? data.countries : [];

      if ($('brief-count-pill')) {
        $('brief-count-pill').textContent = `🌍 已收錄 ${state.countries.length} 國準備＋ ${state.alwaysRequired.length} 項每次必備`;
      }

      applyQueryCountry();
      renderAlwaysRequired();
      renderCountryPills();
      renderCountryBlocks();
    } catch (err) {
      console.error('載入 brief.json 失敗：', err);
      if ($('brief-count-pill')) $('brief-count-pill').textContent = '⚠️ 讀取清單失敗';
      if ($('brief-country-blocks')) {
        $('brief-country-blocks').innerHTML = `<div class="brief-empty">目前無法讀取行前備忘資料（${escHtml(err.message)}），請稍後重新整理。</div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
