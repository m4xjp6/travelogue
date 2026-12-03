/* =====================================================================
   °•* Flâneur *•° 隨行選物（Packing Picks）前端引擎
   支援網址參數：?cat=分類&climate=情境&q=關鍵字&preview=1
   ===================================================================== */
(function () {
  'use strict';

  // Cloudflare R2 公開圖床根網址（與全站一致）
  const R2_MEDIA_BASE = 'https://pub-180de6e9b96341e68b7fc31ef30c4a2f.r2.dev';

  const CATEGORIES = [
    { key: 'ALL', label: '全部', icon: '✨', cls: '' },
    { key: '網路通訊', label: '網路通訊', icon: '📶', cls: 'cat-net' },
    { key: '穿搭保暖', label: '穿搭保暖', icon: '🧥', cls: 'cat-wear' },
    { key: '保養防護', label: '保養防護', icon: '🧴', cls: 'cat-care' },
    { key: '行李收納', label: '行李收納', icon: '🧳', cls: 'cat-pack' },
    { key: '旅途小物', label: '旅途小物', icon: '🔌', cls: 'cat-gear' },
    { key: '生活好物', label: '生活好物', icon: '🏡', cls: 'cat-life' }
  ];

  const CLIMATES = [
    { key: 'ALL', label: '不限情境' },
    { key: '四季通用', label: '🌿 四季通用' },
    { key: '寒冬雪國', label: '❄️ 寒冬雪國' },
    { key: '熱帶南洋', label: '☀️ 熱帶南洋' },
    { key: '長途飛行', label: '✈️ 長途飛行' },
    { key: '日常生活', label: '🏡 日常生活' }
  ];

  const state = {
    allItems: [],
    category: 'ALL',
    climate: 'ALL',
    keyword: '',
    sortBy: 'featured',
    previewDrafts: false
  };

  const $ = id => document.getElementById(id);

  /* === 1. 共用工具（防 XSS、網址驗證、圖床路徑與星等） === */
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
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function resolvePickImage(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
    const clean = s.replace(/^\/+/, '');
    if (clean.startsWith('media/')) return `../${clean}`;
    return `${R2_MEDIA_BASE}/${clean}`;
  }

  function getCategoryMeta(catName) {
    return CATEGORIES.find(c => c.key === catName) || { key: catName, label: catName || '旅途選物', icon: '🎒', cls: '' };
  }

  function clampRating(rating) {
    return Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  }

  function renderStars(n) {
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  function parseInitialQuery() {
    const params = new URLSearchParams(location.search);
    const cat = params.get('cat');
    const climate = params.get('climate');
    const q = params.get('q');
    if (cat && CATEGORIES.some(c => c.key === cat)) state.category = cat;
    if (climate && CLIMATES.some(c => c.key === climate)) state.climate = climate;
    if (q) {
      state.keyword = q.trim();
      const input = $('picks-search-input');
      if (input) input.value = state.keyword;
    }
    state.previewDrafts = ['1', 'true'].includes(params.get('preview'));
  }

  /* === 2. 篩選按鈕與選物清單篩選排序 === */
  function getVisibleBaseItems() {
    return state.allItems.filter(item => state.previewDrafts || !item.isDraft);
  }

  function renderFilterPills() {
    const baseItems = getVisibleBaseItems();

    const catWrap = $('picks-cat-pills');
    if (catWrap) {
      catWrap.innerHTML = CATEGORIES.map(c => {
        const count = c.key === 'ALL'
          ? baseItems.length
          : baseItems.filter(it => it.category === c.key).length;
        const isActive = state.category === c.key;
        return `<button type="button" class="filter-pill ${isActive ? 'active' : ''}" aria-pressed="${isActive}" data-cat="${escHtml(c.key)}">${c.icon} ${escHtml(c.label)} <span class="pill-count">${count}</span></button>`;
      }).join('');
    }

    const climateWrap = $('picks-climate-pills');
    if (climateWrap) {
      climateWrap.innerHTML = CLIMATES.map(cl => {
        const isActive = state.climate === cl.key;
        return `<button type="button" class="filter-pill climate ${isActive ? 'active' : ''}" aria-pressed="${isActive}" data-climate="${escHtml(cl.key)}">${escHtml(cl.label)}</button>`;
      }).join('');
    }
  }

  function getFilteredItems() {
    const kw = state.keyword.toLowerCase();
    const list = getVisibleBaseItems().filter(item => {
      if (state.category !== 'ALL' && item.category !== state.category) return false;
      if (state.climate !== 'ALL') {
        const climates = Array.isArray(item.climates) ? item.climates : [];
        if (!climates.includes(state.climate)) return false;
      }
      if (kw) {
        const haystack = [
          item.name, item.brand, item.category,
          item.testedTrip, item.summary, item.tips,
          ...(Array.isArray(item.climates) ? item.climates : [])
        ].join(' ').toLowerCase();
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });

    if (state.sortBy === 'rating') {
      list.sort((a, b) => clampRating(b.rating) - clampRating(a.rating) || (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    } else if (state.sortBy === 'name') {
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant'));
    } else {
      list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }
    return list;
  }

  /* === 3. 選物卡片與卡片牆渲染 === */
  function buildCardHtml(item) {
    const catMeta = getCategoryMeta(item.category);
    const imgUrl = resolvePickImage(item.image);
    const climates = Array.isArray(item.climates) ? item.climates.filter(Boolean) : [];
    const links = Array.isArray(item.links)
      ? item.links.map(l => (l ? { label: l.label, url: safeUrl(l.url) } : null)).filter(l => l && l.url)
      : [];
    const starNum = clampRating(item.rating);

    const mediaInner = imgUrl
      ? `<img src="${escHtml(imgUrl)}" alt="${escHtml(item.name)}" loading="lazy" data-lightbox-src="${escHtml(imgUrl)}" data-lightbox-title="${escHtml(item.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
         <div class="pick-media-placeholder ${catMeta.cls}" style="display:none;">
           <span class="pick-placeholder-icon">${catMeta.icon}</span>
           <span class="pick-placeholder-text">${escHtml(catMeta.label)}</span>
         </div>`
      : `<div class="pick-media-placeholder ${catMeta.cls}">
           <span class="pick-placeholder-icon">${catMeta.icon}</span>
           <span class="pick-placeholder-text">${escHtml(item.brand || catMeta.label)}</span>
         </div>`;

    const tripTagHtml = item.testedTrip
      ? (item.testedTripId
          ? `<a class="pick-tag trip" href="../journal/?trip=${encodeURIComponent(item.testedTripId)}" title="查看對應旅程手帳">📍 ${escHtml(item.testedTrip)} ↗</a>`
          : `<span class="pick-tag trip">📍 ${escHtml(item.testedTrip)}</span>`)
      : '';

    const climateTagsHtml = climates
      .map(cl => `<span class="pick-tag climate">${escHtml(cl)}</span>`)
      .join('');

    const tipsHtml = item.tips
      ? `<div class="pick-tips-box">
           <div class="pick-tips-title">💡 使用小撇步 / 避雷提醒</div>
           <div>${escHtml(item.tips)}</div>
         </div>`
      : '';

    const linksHtml = links.length
      ? `<div class="pick-links">
           ${links.map((lk, idx) => {
             const cls = idx === 0 ? 'pick-link-btn' : 'pick-link-btn secondary';
             return `<a href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer sponsored" class="${cls}">${escHtml(lk.label || '查看商品')} ↗</a>`;
           }).join('')}
         </div>`
      : '';

    return `
      <article class="pick-card ${item.featured ? 'is-featured' : ''}">
        <div class="pick-media">
          ${mediaInner}
          <div class="pick-badges-overlay">
            <div style="display:flex;gap:6px;align-items:center;">
              ${item.featured ? '<span class="pick-featured-badge">⭐ 必帶精選</span>' : ''}
              ${item.isDraft ? '<span class="pick-draft-badge">草稿預覽</span>' : ''}
            </div>
            ${item.priceRange ? `<span class="pick-price-pill">${escHtml(item.priceRange)}</span>` : ''}
          </div>
        </div>

        <div class="pick-body">
          <div class="pick-tags-row">
            <span class="pick-tag cat">${catMeta.icon} ${escHtml(catMeta.label)}</span>
            ${tripTagHtml}
            ${climateTagsHtml}
          </div>

          <div class="pick-title-row">
            <div>
              <h3 class="pick-name">${escHtml(item.name)}</h3>
              ${item.brand ? `<div class="pick-brand">${escHtml(item.brand)}</div>` : ''}
            </div>
            <div class="pick-stars" title="推薦星等 ${starNum} / 5">${renderStars(starNum)}</div>
          </div>

          ${item.summary ? `<p class="pick-summary">${escHtml(item.summary)}</p>` : ''}
          ${tipsHtml}
          ${linksHtml}
        </div>
      </article>
    `;
  }

  function renderGrid() {
    const grid = $('picks-grid');
    const summaryBar = $('picks-active-summary');
    const clearBtn = $('picks-search-clear');
    if (clearBtn) clearBtn.style.display = state.keyword ? 'inline-block' : 'none';

    const list = getFilteredItems();
    const totalVisible = getVisibleBaseItems().length;
    const isFiltering = state.category !== 'ALL' || state.climate !== 'ALL' || Boolean(state.keyword);

    if (summaryBar) {
      if (isFiltering) {
        const parts = [];
        if (state.category !== 'ALL') parts.push(`分類：${state.category}`);
        if (state.climate !== 'ALL') parts.push(`情境：${state.climate}`);
        if (state.keyword) parts.push(`關鍵字：「${state.keyword}」`);
        summaryBar.style.display = 'flex';
        summaryBar.innerHTML = `
          <span>目前顯示 <strong>${list.length}</strong> / ${totalVisible} 件選物（${escHtml(parts.join('・'))}）</span>
          <button type="button" id="picks-reset-btn" class="picks-reset-link">重設全部篩選</button>
        `;
      } else {
        summaryBar.style.display = 'none';
      }
    }

    if (!grid) return;
    if (!list.length) {
      grid.innerHTML = '<div class="picks-empty">找不到符合條件的隨行選物，試著切換分類或清除關鍵字看看 ✨</div>';
      return;
    }

    grid.innerHTML = list.map(buildCardHtml).join('');
  }

  /* === 4. 大圖燈箱與互動事件 === */
  function openLightbox(src, title) {
    const box = $('picks-lightbox');
    const img = $('picks-lightbox-img');
    const cap = $('picks-lightbox-caption');
    if (!box || !img) return;
    img.src = src;
    img.alt = title || '選物實拍大圖';
    if (cap) cap.textContent = title || '';
    box.classList.add('open');
  }

  function closeLightbox() {
    const box = $('picks-lightbox');
    const img = $('picks-lightbox-img');
    if (box) box.classList.remove('open');
    if (img) img.removeAttribute('src');
  }

  function bindEvents() {
    document.addEventListener('click', e => {
      const catBtn = e.target.closest('#picks-cat-pills .filter-pill');
      if (catBtn) {
        state.category = catBtn.dataset.cat || 'ALL';
        renderFilterPills();
        renderGrid();
        return;
      }

      const climateBtn = e.target.closest('#picks-climate-pills .filter-pill');
      if (climateBtn) {
        state.climate = climateBtn.dataset.climate || 'ALL';
        renderFilterPills();
        renderGrid();
        return;
      }

      if (e.target.id === 'picks-reset-btn') {
        state.category = 'ALL';
        state.climate = 'ALL';
        state.keyword = '';
        const input = $('picks-search-input');
        if (input) input.value = '';
        renderFilterPills();
        renderGrid();
        return;
      }

      const zoomImg = e.target.closest('img[data-lightbox-src]');
      if (zoomImg) {
        openLightbox(zoomImg.dataset.lightboxSrc, zoomImg.dataset.lightboxTitle);
        return;
      }

      if (e.target.id === 'picks-lightbox' || e.target.id === 'picks-lightbox-close') {
        closeLightbox();
      }
    });

    const searchInput = $('picks-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        state.keyword = e.target.value.trim();
        renderGrid();
      });
    }

    const searchClear = $('picks-search-clear');
    if (searchClear) {
      searchClear.addEventListener('click', () => {
        state.keyword = '';
        if (searchInput) searchInput.value = '';
        renderGrid();
      });
    }

    const sortSelect = $('picks-sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', e => {
        state.sortBy = e.target.value || 'featured';
        renderGrid();
      });
    }

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('picks-lightbox')?.classList.contains('open')) closeLightbox();
    });
  }

  /* === 5. 啟動初始化 === */
  async function init() {
    parseInitialQuery();
    bindEvents();

    try {
      const res = await fetch(`./picks.json?v=${Date.now()}`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (data.pageSubtitle && $('picks-hero-desc')) {
        $('picks-hero-desc').textContent = data.pageSubtitle;
      }
      if (data.updatedAt && $('picks-updated-at')) {
        $('picks-updated-at').textContent = `最後更新：${data.updatedAt}`;
      }

      state.allItems = Array.isArray(data.items) ? data.items : [];
      const visibleCount = getVisibleBaseItems().length;
      if ($('picks-count-pill')) {
        $('picks-count-pill').textContent = `🧳 已收錄 ${visibleCount} 件實測好物`;
      }

      renderFilterPills();
      renderGrid();
    } catch (err) {
      console.error('載入 picks.json 失敗：', err);
      if ($('picks-count-pill')) $('picks-count-pill').textContent = '⚠️ 讀取清單失敗';
      if ($('picks-grid')) {
        $('picks-grid').innerHTML = `<div class="picks-empty">目前無法讀取隨行選物清單（${escHtml(err.message)}），請稍後重新整理。</div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
