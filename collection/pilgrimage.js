<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <!-- 【✏️ 文字修改】瀏覽器分頁標題 -->
  <title>朱印巡禮 ｜ °•* 𝐅𝐥â𝐧𝐞𝐮𝐫 *•° 行旅集冊</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⛩️</text></svg>">

  <!-- 【⚙️ 功能設定】全站共用聯盟行銷分潤腳本 -->
  <script src="../assets/affiliate.js"></script>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&family=Noto+Serif+TC:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../assets/site-header.css?v=20261202">
  <link rel="stylesheet" href="./pilgrimage.css?v=20261202">
</head>
<body data-book="jp_goshuin">

  <!-- === 1. 全站共用頂部導覽列 === -->
  <header class="fl-site-header">
    <div class="fl-header-inner">
      <div class="fl-brand-group">
        <a href="../index.html" class="fl-back-btn">&lt; 首頁</a>
        <div class="fl-brand-text">
          <h1 class="fl-site-title">°•* 𝐅𝐥â𝐧𝐞𝐮𝐫 *•° 行旅集冊</h1>
          <div class="fl-site-sub">日本御朱印・世界朝聖・巡禮圖鑑</div>
        </div>
      </div>

      <nav class="fl-nav-pills" aria-label="全站主選單">
        <a href="../planner.html" class="fl-nav-link">漫遊提案</a>
        <a href="../brief/" class="fl-nav-link">行前備忘</a>
        <a href="../index.html?tab=tab-upcoming" class="fl-nav-link">未來旅程</a>
        <a href="../index.html?tab=tab-ongoing" class="fl-nav-link">旅途連載</a>
        <a href="../index.html?tab=tab-completed" class="fl-nav-link">歸檔風景</a>
        <a href="./index.html" class="fl-nav-link active">行旅集冊</a>
        <a href="../picks/" class="fl-nav-link">隨行選物</a>
        <a href="../watch/" class="fl-nav-link">旅價尋蹤</a>
      </nav>
    </div>
  </header>

  <!-- === 2. 行旅集冊三分頁列 === -->
  <div class="collection-subbar">
    <div class="collection-subbar-inner">
      <nav class="collection-tabs" aria-label="行旅集冊分頁">
        <a class="collection-tab" href="./index.html?tab=border">🛂 國境足跡</a>
        <a class="collection-tab" href="./index.html?tab=stamps">📍 景點印記</a>
        <a class="collection-tab active" href="./pilgrimage.html">⛩️ 朱印巡禮</a>
      </nav>
      <div class="collection-subbar-tools">
        <button type="button" id="plgAuthBtn" class="auth-pill" title="解鎖編輯權限">🔒 編輯解鎖</button>
        <button type="button" id="plgRefreshBtn" class="plg-btn plg-btn-ghost plg-btn-sm" title="重新同步雲端資料">🔄 同步</button>
      </div>
    </div>
  </div>

  <!-- === 3. 主內容區 === -->
  <main class="plg-main">
    <!-- 冊頁橫幅與雙冊切換 -->
    <section class="plg-hero">
      <div class="plg-hero-top">
        <div class="plg-title-group">
          <div id="plgHeroEyebrow" class="plg-eyebrow">JAPAN GOSHUIN BOOK</div>
          <h2 id="plgHeroTitle" class="plg-hero-title">⛩️ 日本・御朱印帳</h2>
          <p id="plgHeroSubtitle" class="plg-hero-subtitle">47 都道府縣社寺墨寶與主題巡禮</p>
          <div id="bookSwitcher" class="book-switcher" role="tablist" aria-label="巡禮分冊切換"></div>
        </div>
        <div class="plg-hero-actions">
          <div class="plg-action-row">
            <button type="button" id="plgAddBtn" class="plg-btn plg-btn-primary">＋ 登錄新頁</button>
          </div>
        </div>
      </div>
      <!-- KPI 統計條 -->
      <div id="plgKpiStrip" class="plg-kpi-strip"></div>
    </section>

    <!-- 冊內檢視切換 -->
    <div class="plg-view-bar">
      <div class="plg-view-tabs" role="tablist" aria-label="冊內檢視模式">
        <button type="button" class="plg-view-tab active" role="tab" data-view="gallery">📖 我的集冊</button>
        <button type="button" class="plg-view-tab" role="tab" data-view="regions">🗾 47 縣制霸</button>
        <button type="button" class="plg-view-tab" role="tab" data-view="catalog">✨ 巡禮圖鑑</button>
      </div>
    </div>

    <!-- 檢視一：我的集冊 -->
    <section id="plgViewGallery">
      <div class="plg-filter-bar">
        <div class="plg-filter-row">
          <div class="plg-search-box">
            <span class="plg-search-icon">🔍</span>
            <input type="text" id="plgSearchInput" class="plg-search-input" autocomplete="off" placeholder="搜尋名稱、地點、心得或旅程 ID…">
          </div>
          <select id="plgRegionFilter" class="plg-select" aria-label="地區篩選"></select>
          <select id="plgSiteTypeFilter" class="plg-select" aria-label="場域類型篩選"></select>
          <select id="plgSortSelect" class="plg-select" aria-label="排序方式">
            <option value="date_desc">日期：新 ➔ 舊</option>
            <option value="date_asc">日期：舊 ➔ 新</option>
            <option value="name_asc">名稱排序</option>
          </select>
        </div>
        <div id="plgArtifactChips" class="plg-chip-row"></div>
      </div>
      <div id="plgActiveFilterBanner" class="plg-active-filter-banner" style="display:none;"></div>
      <div id="plgGalleryGrid" class="plg-gallery"></div>
    </section>

    <!-- 檢視二：47 縣制霸 / 世界版圖 -->
    <section id="plgViewRegions" style="display:none;">
      <div id="plgRegionsContainer"></div>
    </section>

    <!-- 檢視三：主題巡禮圖鑑 -->
    <section id="plgViewCatalog" style="display:none;">
      <div id="plgCatalogTabs" class="catalog-tabs"></div>
      <div id="plgCatalogBanner" class="catalog-banner"></div>
      <div id="plgCatalogGrid" class="catalog-grid"></div>
    </section>
  </main>

  <!-- === 4. 詳情彈窗 === -->
  <div id="plgDetailModal" class="plg-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="plgDetailTitle">
    <div class="plg-modal plg-modal-wide">
      <div class="plg-modal-header">
        <h2 id="plgDetailTitle" class="plg-modal-title">巡禮詳情</h2>
        <button type="button" class="plg-modal-close" onclick="PlgApp.closeDetailModal()" aria-label="關閉">×</button>
      </div>
      <div id="plgDetailBody" class="plg-modal-body"></div>
      <div id="plgDetailFooter" class="plg-modal-footer"></div>
    </div>
  </div>

  <!-- === 5. 新增 / 編輯表單彈窗 === -->
  <div id="plgFormModal" class="plg-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="plgFormModalTitle">
    <div class="plg-modal">
      <div class="plg-modal-header">
        <h2 id="plgFormModalTitle" class="plg-modal-title">✨ 登錄新頁</h2>
        <button type="button" class="plg-modal-close" onclick="PlgApp.closeFormModal()" aria-label="關閉">×</button>
      </div>

      <form id="plgForm" style="display:flex;flex-direction:column;overflow:hidden;flex:1;">
        <div class="plg-modal-body">
          <input type="hidden" id="fId">
          <input type="hidden" id="fCatalogId">

          <!-- 智慧搜尋：內建圖鑑 ＋ OpenStreetMap -->
          <div class="osm-search-panel">
            <div class="osm-search-label"><span>🔎 智慧搜尋地標</span></div>
            <div id="plgOsmHint" class="plg-field-hint" style="margin-bottom:8px;">比對內建圖鑑與 OpenStreetMap</div>
            <div class="osm-search-row">
              <input type="text" id="plgOsmInput" class="plg-input" autocomplete="off" placeholder="輸入社寺、古廟或教堂名稱…">
              <button type="button" id="plgOsmBtn" class="plg-btn plg-btn-primary plg-btn-sm">搜尋帶入</button>
            </div>
            <div id="plgOsmResults" class="osm-results"></div>
          </div>

          <div class="plg-form-grid">
            <div class="plg-field">
              <label for="fBookId">收錄分冊</label>
              <select id="fBookId" class="plg-input"></select>
            </div>

            <div class="plg-field">
              <label for="fCountry">國家 / 地區</label>
              <select id="fCountry" class="plg-input"></select>
            </div>

            <div class="plg-field" id="fPrefWrap">
              <label for="fPrefCode">都道府縣</label>
              <select id="fPrefCode" class="plg-input"></select>
            </div>

            <div class="plg-field" id="fRegionWrap" style="display:none;">
              <label for="fRegion">州省 / 地區</label>
              <input type="text" id="fRegion" class="plg-input" placeholder="如：檳城、台北市、加利西亞">
            </div>

            <div class="plg-field">
              <label for="fCity">城市 / 區域</label>
              <input type="text" id="fCity" class="plg-input" placeholder="如：仙台市、文京區">
            </div>

            <div class="plg-field">
              <label for="fName">地標名稱 *</label>
              <input type="text" id="fName" class="plg-input" required placeholder="如：根津神社">
            </div>

            <div class="plg-field">
              <label for="fLocalName">當地原名</label>
              <input type="text" id="fLocalName" class="plg-input" placeholder="如：根津神社 / Kek Lok Si">
            </div>

            <div class="plg-field">
              <label for="fSiteType">場域類型</label>
              <select id="fSiteType" class="plg-input"></select>
            </div>

            <div class="plg-field">
              <label for="fDate">參拜日期</label>
              <input type="date" id="fDate" class="plg-input">
            </div>

            <div class="plg-field full">
              <label>授與形式（可多選）</label>
              <div id="fArtifactGroup" class="artifact-check-group"></div>
            </div>

            <div class="plg-field">
              <label for="fOffering">初穗料 / 奉納</label>
              <input type="text" id="fOffering" class="plg-input" placeholder="如：初穗料 ¥500">
            </div>

            <div class="plg-field">
              <label for="fWebsite">官方網站</label>
              <input type="text" id="fWebsite" class="plg-input" placeholder="https://…">
            </div>

            <div class="plg-field full">
              <label for="fImageFile">實拍照片（檔名或網址）</label>
              <input type="text" id="fImageFile" class="plg-input" placeholder="如：jp_tokyo_nezu.jpg">
              <div class="photo-preview-row">
                <div id="fPhotoPreview" class="photo-preview-thumb">無圖</div>
                <div class="plg-field-hint">圖檔傳至 R2 <code>_pilgrimage/</code> 後填檔名，留空自動生成和紙卡面。</div>
              </div>
            </div>

            <div class="plg-field">
              <label for="fLat">緯度 (Lat)</label>
              <input type="text" id="fLat" class="plg-input" inputmode="decimal" placeholder="35.7202">
            </div>

            <div class="plg-field">
              <label for="fLng">經度 (Lng)</label>
              <input type="text" id="fLng" class="plg-input" inputmode="decimal" placeholder="139.7607">
            </div>

            <div class="plg-field">
              <label for="fTripId">連動旅程 ID</label>
              <input type="text" id="fTripId" class="plg-input" placeholder="如：tohoku_2026">
            </div>

            <div class="plg-field">
              <label for="fDay">天數 / 站點 ID</label>
              <div style="display:flex;gap:8px;">
                <input type="text" id="fDay" class="plg-input" placeholder="如：Day 03" style="flex:1;">
                <input type="text" id="fSpotId" class="plg-input" aria-label="站點 ID" placeholder="站點 ID" style="flex:1;">
              </div>
            </div>

            <div class="plg-field full">
              <label for="fNote">參拜心得</label>
              <textarea id="fNote" class="plg-textarea" placeholder="記錄季節景色、筆跡特色或參拜小故事…"></textarea>
            </div>
          </div>
        </div>

        <div class="plg-modal-footer">
          <button type="button" id="fDeleteBtn" class="plg-btn plg-btn-danger plg-btn-sm" style="display:none;">🗑️ 刪除</button>
          <div style="display:flex;gap:8px;margin-left:auto;">
            <button type="button" class="plg-btn plg-btn-ghost" onclick="PlgApp.closeFormModal()">取消</button>
            <button type="submit" id="fSubmitBtn" class="plg-btn plg-btn-primary">💾 儲存至巡禮冊</button>
          </div>
        </div>
      </form>
    </div>
  </div>

  <!-- === 6. 全螢幕實拍燈箱 === -->
  <div id="plgLightbox" class="plg-lightbox" title="點擊任意處關閉">
    <img id="plgLightboxImg" alt="實拍大圖">
  </div>

  <!-- === 7. 浮動提示 Toast === -->
  <div id="plgToast" class="plg-toast" role="status" aria-live="polite"></div>

  <!-- 【⚙️ 功能設定】載入巡禮冊核心腳本 -->
  <script src="./pilgrimage.js?v=20261202"></script>
</body>
</html>
