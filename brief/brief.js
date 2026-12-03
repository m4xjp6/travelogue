/* =====================================================================
   °•* Flâneur *•° 行前錦囊（Brief）前端引擎
   支援網址參數：?country=日本（自動切換並連動該國準備與相關網頁）
   ===================================================================== */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);

  const state = {
    alwaysRequired: [],
    countries: [],
    selectedCountry: 'ALL'
  };

  /* === 1. 共用工具（防 XSS、網址安全檢查與國名正規化） === */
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
    return /^(https?:\/\/|\.\.?\/|[a-zA-Z0-9_-]+\/|[a-zA-Z0-9_-]+\.html)/i.test(s) ? s : '';
  }

  function normalizeCountry(name) {
    return String(name || '').trim().replace(/^臺灣$/, '台灣');
  }

  function buildFlagImg(flagCode, altName) {
    const c = String(flagCode || '').trim().toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    return `<img class="country-flag-mini" src="https://flagcdn.com/${c}.svg" alt="${escHtml(altName)} 國旗" loading="lazy" onerror="this.style.display='none'">`;
  }

  /* === 2. 渲染「每次出國都要」常駐通用區（純展示無勾選） === */
  function renderAlwaysRequired() {
    const wrap = $('brief-universal-list');
    const sub = $('brief-universal-progress');
    if (!wrap) return;

    const list = state.alwaysRequired;
    if (sub) {
      sub.textContent = `全站常駐提醒・共 ${list.length} 項`;
    }

    if (!list.length) {
      wrap.innerHTML = '<div class="brief-empty">尚未設定通用必備項目。</div>';
      return;
    }

    wrap.innerHTML = list.map(item => `
      <div class="universal-card">
        <div class="universal-top">
          <h3 class="universal-title">${escHtml(item.title)}</h3>
          ${item.badge ? `<span class="universal-badge">${escHtml(item.badge)}</span>` : ''}
        </div>
        ${item.desc ? `<p class="universal-desc">${escHtml(item.desc)}</p>` : ''}
      </div>
    `).join('');
  }

  /* === 3. 渲染分國家切換按鈕與行前準備內容 === */
  function renderCountryPills() {
    const wrap = $('brief-country-pills');
    if (!wrap) return;

    const pills = [
      { key: 'ALL', label: '全部國家', flagCode: '' },
      ...state.countries.map(c => ({ key: c.country, label: c.country, flagCode: c.flagCode || '' }))
    ];

    wrap.innerHTML = pills.map(p => `
      <button type="button" class="country-pill ${state.selectedCountry === p.key ? 'active' : ''}" data-brief-country="${escHtml(p.key)}">
        ${p.flagCode ? buildFlagImg(p.flagCode, p.label) : '🌐'}
        <span>${escHtml(p.label)}</span>
      </button>
    `).join('');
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
          目前尚無「${escHtml(state.selectedCountry)}」的專屬行前須知，上方「每次出國都要」通用清單仍可參考。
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
            const url = safeUrl(lk.url);
            const isExt = lk.type === 'external' || /^https?:\/\//i.test(url);
            const extAttrs = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
            const cls = isExt ? 'brief-link-chip secondary' : 'brief-link-chip';
            return `<a href="${escHtml(url)}" class="${cls}"${extAttrs}>${escHtml(lk.label || '前往連結')}${isExt ? ' ↗' : ''}</a>`;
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

  /* === 4. 網址參數連動（?country=日本）與事件綁定 === */
  function applyQueryCountry() {
    const rawCountry = normalizeCountry(new URLSearchParams(location.search).get('country') || '');
    if (!rawCountry) return;

    const matched = state.countries.find(c => {
      const norm = normalizeCountry(c.country);
      return norm === rawCountry || norm.includes(rawCountry) || rawCountry.includes(norm);
    });
    if (matched) state.selectedCountry = matched.country;
  }

  function bindEvents() {
    document.addEventListener('click', e => {
      const countryBtn = e.target.closest('button[data-brief-country]');
      if (!countryBtn) return;
      state.selectedCountry = countryBtn.dataset.briefCountry || 'ALL';
      renderCountryPills();
      renderCountryBlocks();
    });
  }

  /* === 5. 啟動初始化 === */
  async function init() {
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
      const errHtml = `<div class="brief-empty">目前無法讀取行前錦囊資料（${escHtml(err.message)}），請稍後重新整理。</div>`;
      if ($('brief-universal-list')) $('brief-universal-list').innerHTML = errHtml;
      if ($('brief-country-blocks')) $('brief-country-blocks').innerHTML = errHtml;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
