/* =====================================================================
   °•* Flâneur *•° 隨行選物（Packing Picks）前端引擎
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
    partners: [],
    category: 'ALL',
    climate: 'ALL',
    keyword: '',
    sortBy: 'featured',
    previewDrafts: false
  };

  let carouselTimer = null;
  let toastTimer = null;

  const $ = id => document.getElementById(id);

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
    if (/^https?:\/\//i.test(s)) return s;
    return '';
  }

  function resolvePickImage(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
    const clean = s.replace(/^\/+/, '');
    if (clean.startsWith('media/')) return `../${clean}`;
    return `${R2_MEDIA_BASE}/${clean}`;
  }

  function getTodayStrTW() {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  }

  function showToast(msg) {
    const el = $('picks-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function getCategoryMeta(catName) {
    return CATEGORIES.find(c => c.key === catName) || { key: catName, label: catName || '旅途選物', icon: '🎒', cls: '' };
  }

  function renderStars(rating) {
    const n = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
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
    state.previewDrafts = params.get('preview') === '1';
  }

  /* === 合作夥伴卡片輪播 === */
  function getActivePartners() {
    const today = getTodayStrTW();
    return state.partners.filter(p => {
      if (!p || !p.name) return false;
      if (!state.previewDrafts && p.isDraft) return false;
      const end = String(p.endDate || '').trim();
      if (!state.previewDrafts && /^\d{4}-\d{2}-\d{2}$/.test(end) && end < today) return false;
      return true;
    });
  }

  function renderPartnersCarousel() {
    const section = $('picks-partners-section');
    const track = $('partners-track');
    const dotsWrap = $('partners-dots');
    const controls = section ? section.querySelector('.partners-controls') : null;
    if (!section || !track) return;

    const list = getActivePartners();
    if (!list.length) {
      section.style.display = 'none';
      return;
    }

    section.style.display = 'block';
    const allowedThemes = new Set(['clay', 'sage', 'slate', 'amber', 'rose']);

    track.innerHTML = list.map(p => {
      const theme = allowedThemes.has(p.theme) ? p.theme : 'clay';
      const imgUrl = resolvePickImage(p.image);
      const linkUrl = safeUrl(p.url);
      const code = String(p.promoCode || '').trim();
      const end = String(p.endDate || '').trim();

      const bannerHtml = imgUrl
        ? `<div class="partner-banner">
             <img src="${escHtml(imgUrl)}" alt="${escHtml(p.name)}" loading="lazy" onerror="this.parentElement.style.display='none'">
           </div>`
        : '';

      const metaHtml = (p.badge || end || p.isDraft)
        ? `<div class="partner-top-meta">
             <div style="display:flex;gap:5px;align-items:center;">
               ${p.badge ? `<span class="partner-badge">${escHtml(p.badge)}</span>` : ''}
               ${p.isDraft ? `<span class="pick-draft-badge">草稿</span>` : ''}
             </div>
             ${end ? `<span class="partner-deadline">至 ${escHtml(end)}</span>` : ''}
           </div>`
        : '';

      const codeBtnHtml = code
        ? `<button type="button" class="partner-code-btn" data-copy-code="${escHtml(code)}" title="點擊複製折扣碼">📋 ${escHtml(code)}</button>`
        : '';

      const ctaHtml = linkUrl
        ? `<a href="${escHtml(linkUrl)}" target="_blank" rel="noopener noreferrer sponsored" class="partner-cta-btn">${escHtml(p.btnLabel || '前往查看優惠')} ↗</a>`
        : '';

      return `
        <article class="partner-card theme-${theme}">
          ${bannerHtml}
          ${metaHtml}
          <h3 class="partner-name">${escHtml(p.name)}</h3>
          ${p.highlight ? `<p class="partner-highlight">${escHtml(p.highlight)}</p>` : ''}
          ${(codeBtnHtml || ctaHtml) ? `<div class="partner-foot">${codeBtnHtml}${ctaHtml}</div>` : ''}
        </article>
      `;
    }).join('');

    if (dotsWrap) {
      dotsWrap.innerHTML = list.map((_, idx) =>
        `<button type="button" class="partners-dot ${idx === 0 ? 'active' : ''}" data-partner-idx="${idx}" aria-label="切換至第 ${idx + 1} 張"></button>`
      ).join('');
    }

    const updateControlsVisibility = () => {
      const scrollable = track.scrollWidth - track.clientWidth > 12;
      if (controls) controls.style.display = scrollable ? 'flex' : 'none';
      if (dotsWrap) dotsWrap.style.display = scrollable ? 'flex' : 'none';
      updateActiveDot();
    };

    const getStepWidth = () => {
      const firstCard = track.querySelector('.partner-card');
      return firstCard ? firstCard.getBoundingClientRect().width + 14 : 320;
    };

    const updateActiveDot = () => {
      if (!dotsWrap) return;
      const step = getStepWidth();
      const idx = Math.max(0, Math.min(list.length - 1, Math.round(track.scrollLeft / step)));
      dotsWrap.querySelectorAll('.partners-dot').forEach((d, i) => d.classList.toggle('active', i === idx));
    };

    const scrollStep = dir => {
      const maxScroll = track.scrollWidth - track.clientWidth;
      if (maxScroll <= 8) return;
      const step = getStepWidth();
      if (dir > 0 && track.scrollLeft >= maxScroll - 10) {
        track.scrollTo({ left: 0, behavior: 'smooth' });
      } else if (dir < 0 && track.scrollLeft <= 10) {
        track.scrollTo({ left: maxScroll, behavior: 'smooth' });
      } else {
        track.scrollBy({ left: dir * step, behavior: 'smooth' });
      }
    };

    const startAutoPlay = () => {
      stopAutoPlay();
      if (track.scrollWidth - track.clientWidth <= 12) return;
      carouselTimer = setInterval(() => scrollStep(1), 5000);
    };

    const stopAutoPlay = () => {
      if (carouselTimer) {
        clearInterval(carouselTimer);
        carouselTimer = null;
      }
    };

    const prevBtn = $('partners-prev');
    const nextBtn = $('partners-next');
    if (prevBtn) prevBtn.onclick = () => { scrollStep(-1); startAutoPlay(); };
    if (nextBtn) nextBtn.onclick = () => { scrollStep(1); startAutoPlay(); };

    if (dotsWrap) {
      dotsWrap.onclick = e => {
        const dot = e.target.closest('.partners-dot');
        if (!dot) return;
        const idx = Number(dot.dataset.partnerIdx) || 0;
        track.scrollTo({ left: idx * getStepWidth(), behavior: 'smooth' });
        startAutoPlay();
      };
    }

    track.addEventListener('scroll', updateActiveDot, { passive: true });
    section.addEventListener('mouseenter', stopAutoPlay);
    section.addEventListener('mouseleave', startAutoPlay);
    section.addEventListener('touchstart', stopAutoPlay, { passive: true });
    window.addEventListener('resize', updateControlsVisibility);

    requestAnimationFrame(() => {
      updateControlsVisibility();
      startAutoPlay();
    });
  }

  /* === 好物清單篩選與渲染 === */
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
        const activeCls = state.category === c.key ? 'active' : '';
        return `<button type="button" class="filter-pill ${activeCls}" data-cat="${escHtml(c.key)}">${c.icon} ${escHtml(c.label)} <span class="pill-count">${count}</span></button>`;
      }).join('');
    }

    const climateWrap = $('picks-climate-pills');
    if (climateWrap) {
      climateWrap.innerHTML = CLIMATES.map(cl => {
        const activeCls = state.climate === cl.key ? 'active' : '';
        return `<button type="button" class="filter-pill climate ${activeCls}" data-climate="${escHtml(cl.key)}">${escHtml(cl.label)}</button>`;
      }).join('');
    }
  }

  function getFilteredItems() {
    const kw = state.keyword.toLowerCase();
    let list = getVisibleBaseItems().filter(item => {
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

    list = list.slice();
    if (state.sortBy === 'rating') {
      list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    } else if (state.sortBy === 'name') {
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant'));
    } else {
      list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }
    return list;
  }

  function buildCardHtml(item) {
    const catMeta = getCategoryMeta(item.category);
    const imgUrl = resolvePickImage(item.image);
    const climates = Array.isArray(item.climates) ? item.climates.filter(Boolean) : [];
    const links = Array.isArray(item.links)
      ? item.links.filter(l => l && safeUrl(l.url))
      : [];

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
          ? `<a class="pick-tag trip" href="../journal/index.html?trip=${encodeURIComponent(item.testedTripId)}" title="查看對應旅程手帳">📍 ${escHtml(item.testedTrip)} ↗</a>`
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
             return `<a href="${escHtml(safeUrl(lk.url))}" target="_blank" rel="noopener noreferrer sponsored" class="${cls}">${escHtml(lk.label || '查看商品')} ↗</a>`;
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
            <div class="pick-stars" title="推薦星等 ${Number(item.rating) || 5} / 5">${renderStars(item.rating)}</div>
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
      grid.innerHTML = `
        <div class="picks-empty">
          找不到符合條件的隨行選物，試著切換分類或清除關鍵字看看 ✨
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(buildCardHtml).join('');
  }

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
    if (box) box.classList.remove('open');
  }

  async function copyPromoCode(code) {
    try {
      await navigator.clipboard.writeText(code);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(`✔ 已複製折扣碼：${code}`);
  }

  function bindEvents() {
    document.addEventListener('click', e => {
      const copyBtn = e.target.closest('button[data-copy-code]');
      if (copyBtn) {
        copyPromoCode(copyBtn.dataset.copyCode);
        return;
      }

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
      if (e.key === 'Escape') closeLightbox();
    });
  }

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

      state.partners = Array.isArray(data.partners) ? data.partners : [];
      state.allItems = Array.isArray(data.items) ? data.items : [];

      const visibleCount = getVisibleBaseItems().length;
      if ($('picks-count-pill')) {
        $('picks-count-pill').textContent = `🧳 已收錄 ${visibleCount} 件實測好物`;
      }

      renderPartnersCarousel();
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
