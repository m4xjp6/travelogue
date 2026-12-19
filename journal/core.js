/* =====================================================================
   °•* Flâneur *•° 電子旅行手帳核心引擎（journal/core.js）
   功能：資料縫合、互動地圖與滾動連動、行程＆遊記渲染、燈箱、情報站、靜態票券
   相依：Leaflet.js（須先載入）、./cloud.js（須於本檔之後載入）
   ===================================================================== */

/* =====================================================================
   【⚙️ 區塊 A｜核心設定區（未來常調整的開關與匯率都在這裡）】
   ===================================================================== */

/* Google 試算表雲端同步網址（部署新版 GAS 後貼上替換） */
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbyRbstjJeBCcJaO4hfQxovl46GEmA_l0YrY9UkhglvVA1zRG7RVazHrbHcIau8gl2c4/exec';

/* Cloudflare R2 媒體公開網址（結尾不加斜線） */
const R2_MEDIA_BASE = 'https://pub-180de6e9b96341e68b7fc31ef30c4a2f.r2.dev';

/* 社群與美食膠囊按鈕圖示（內建高解析圖示，免額外上傳圖檔；亦可直接改填 R2 圖片網址） */
const SOCIAL_ICON_IG = 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2024%2024%22%3E%3Cdefs%3E%3CradialGradient%20id=%22ig%22%20cx=%2224%25%22%20cy=%22105%25%22%20r=%22142%25%22%3E%3Cstop%20offset=%220%25%22%20stop-color=%22%23FFD600%22/%3E%3Cstop%20offset=%2228%25%22%20stop-color=%22%23FF7A00%22/%3E%3Cstop%20offset=%2256%25%22%20stop-color=%22%23FF0069%22/%3E%3Cstop%20offset=%2278%25%22%20stop-color=%22%23D300C5%22/%3E%3Cstop%20offset=%22100%25%22%20stop-color=%22%237638FA%22/%3E%3C/radialGradient%3E%3C/defs%3E%3Crect%20x=%222.2%22%20y=%222.2%22%20width=%2219.6%22%20height=%2219.6%22%20rx=%225.6%22%20fill=%22none%22%20stroke=%22url%28%23ig%29%22%20stroke-width=%222.2%22/%3E%3Ccircle%20cx=%2212%22%20cy=%2212%22%20r=%224.5%22%20fill=%22none%22%20stroke=%22url%28%23ig%29%22%20stroke-width=%222.2%22/%3E%3Ccircle%20cx=%2217.3%22%20cy=%226.7%22%20r=%221.35%22%20fill=%22url%28%23ig%29%22/%3E%3C/svg%3E';
const SOCIAL_ICON_FB = 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2024%2024%22%3E%3Cdefs%3E%3ClinearGradient%20id=%22fb%22%20x1=%220%25%22%20y1=%220%25%22%20x2=%220%25%22%20y2=%22100%25%22%3E%3Cstop%20offset=%220%25%22%20stop-color=%22%2318ACFE%22/%3E%3Cstop%20offset=%22100%25%22%20stop-color=%22%230165E1%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%2224%22%20height=%2224%22%20rx=%224%22%20fill=%22url%28%23fb%29%22/%3E%3Cpath%20fill=%22%23FFFFFF%22%20d=%22M16.1%2024v-9.2h3.1l.48-3.6h-3.58V8.9c0-1.04.29-1.75%201.79-1.75h1.9V3.93c-.33-.04-1.46-.14-2.77-.14-2.74%200-4.62%201.67-4.62%204.74v2.67H9.3v3.6h3.1V24h3.7z%22/%3E%3C/svg%3E';
const SOCIAL_ICON_TABELOG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAICklEQVR42u3Ye6zfdXkH8Nfz/f3OpVdamrW4JVTUiV1h0GVOyZyOrKjZNEMIR2s6h9vooecCNI6BUnJ6MqTUim3PtS1RdJ0oB0SzaIbgVHRkbnOzGSuOjBnYoLQFS4H2XH+/37M/zsWerqwHUnBkff773j7f5/Z+PxdOySk5JafklLwWJTsUmYrsULz2lB9QmnZNvDYUT5GXjSufXc7L230jt7kQJu+/VCm/kimCwnJpz7iHI1RQzR5tSjYJs5WtyG6/rs1TSUTIn5sBSRhQ2COjUw21ac+3WqJBrwaXGlQ1isIcaaHwlA4xfszMJU6mxyeUHr/uswLNyt5s2APCIwqbNDrTkDRXGPLXhrXEOo/lgJLL1F5qBOJk5XaETEK/ixWuwQWq7lX1b8quVY/hiT8W9qu6Olrd+WJnzfTfxUnxfMjc5lfs9IjC7dIjhr3BmD9W5yxp0LCaMsIBNXOVnJtdzoLscX7e5lvZ5ZYI+VKoNU4CUKHeEk8quyfWuAKy1yXKPqfkNImqIyo+YdgdZnu3siuMOVv4npoPmKVeFcPeEVd5MC9TirtUXzEDJrk7yOz3gFQY9GELXGLE29RbZRT1qPhbFS3R7qGp73tdrGSXsrkGVZWU1Bsy6oNafd2AIppeIQOSmGCMsiW+qvBLhnVqtEv6DxXLzVFSxZgN0aJzGrjDp9RZOZFWhVkYtNvzmuI6/55EzJCN4mWmTjk6VbLbn5jlNoe9WYM7Vf1dtGnNrc7UaA1WSzU196r6vPD7yq5VVqeKOgz5usJ31Vynzi/b6wUb5EyB/PJAvFzmgJKqB4x6VL1/0miFmgMQ1/jPuNJ6zzlXoVPhHPX+3mk+oaKYSIyHjflQtHl/tLhVes6Y9dGpZsPMq3K8LOB2yiCz20XKblNYqoSKw2oujxZfOZYSs99vott8KxzSFa2untYbHdAk7VRviWZDk/g6qRGYSJ2aDqXsc4t69wlL1YwatlHVE+p8Ibe7O3c4d0r5AfWx1oP2eadB2zVYlT0+lv2astsfRpOqp90lDBn10SB1zCwKMdNC5a5xVsgtztZop0bvNIpGPG+tZ3zOYo+rudtsbcYMS5836Ib4mIM5oD6ajE4w0AcVblb2C4bc7Cqbgswe63F5tHnTTAvaCQ3IAaVJOsteqxW2mm2RYYy6Sck5yuYaNUfZ21VUEUpKeBYhtUaLO7JD2XI5dd5mc+JaRybbkOyzWNUTwm952j9aLk5EpcUJU6ZJNTvMzT47NNhltkUG/VjVe6PdjYatl35HvQvUhAZls5RU3GqfxVKHOn+ZvT4ZnSpHzwPTlB9QihYHhAeltuhUs2ei9c4Xd3Txon37gFJ0qmSvtzrD982zRhVH9NnnV6PFN7PHKrN9WdWYqgr2G7HJiJ+qudvDMlp0OeJt6lyfvf70aI9mimkNICFs0GB1bnF+dBrNAaWjsFTKDuXsUJ40Kk6QMu0KnzJfo+c9qqY1Wt2XXd6izmZl79OA51Q0CEMuUvMjJbuV3KPeO1RsjLW+mlt9QNldWOBpg8fj+sn2IXt9Wr02VRfHle7NW5wW13vuhBiYKlCbLTZHt3nGYTdih+9onTj8zxXWmWeOI6jYhW+o2R7tFmaPK6TrpWaN7lczouZr0eJD2eOAtD7a7cwd6qLZ2Is5MPvdoHCDqsfULBCG8RM8pM4/CN+MKxwsjhqwIzpVsstKc/3A6Zoc9rhh74kWV7rQ72W/H5tvvQZzHPZdNe+OVh9R9kNhfnb7bXQouVHJmBH7DXmLcEn2uAqrFPpys8XRbOzY2RgmMFfEWp+c+PavsERNl5rdWKawy8h4HYnJviMJvW7UoFM9DttptzbLLVFvm0aXKOOwPdgYa31xMmqWS/t9QaNVKgo1vyENCPdHqzW51UUWuM8h56mzRtn77bUsOg0eOwhNRWIiQrnJPHM8acib4trxSp/d7hQORZvmyBR2eoOa7RZZ6af2qrg82t2f210ndVqgwSH7pE8r6Y9mg5O1QZNakJnCZ51p2E3mWu2wbxlysflGo9lYdrtOg40Oer2FehTOddiFsc5jx+P8qVZ9oTcq2Y0VnvGTCWd9BXujXUs5QmaPm/yilfbZ7gV/Zq5fy34PW2iZg0YdcqvCrdHsqak8DVWO4uggeDzTR+yyKdr86xSj7VWOdpuy31KL/Iv9llni42b55+x2jg325XgqTDMiOtVym0WoqTgwRcM95uGFnw31hQ2e9lnPesjpes3zB0Zx0B2qbo42e6bSpVP1eMUljE9SEWpMKG9q1Kxmh3Ks1ZL96pzhUaPeK/VHu70T75ZzQNojdUoU2YHCW/FMrHNoKt3SEuHJaUum3OLsvE3ml2T2+c4EIKfe+d+KybGzwvFGwjReWyYau4/nTiPZ7/vZ549ym/nHK6IT+f6j7NE1Fc3bNWaPg9ll5TiIJ392urPM8hkjvhTtvjxl3M9WJCd1e5FbvF6jdmG11CB9W7pH+oGq/4qrjWSfNQo7DFvqWU/YIPV4O76t4nWxzqGYSQ/0SqwWp4plh3qv8z7pw9IFOE3NoJKH1ZxvzKVxjb/J2zXGRw1nt7/A0mj3rhxQimM7zkkufjWWuygmgTl17wxvVPO76mxUFdis6s5osye3OsdsDxn1rmjzvWkG/Nz2pZPbvGMcl1ss0OhStAnLVP1QyXnG7Ip2LTPdWrzqxmSH4n9sr3danjv0ZJ/1U53D//WN9mRHfKIl12tiL3/0pvvVwOcpOSWn5JT8P5L/BosIs3dLNQdPAAAAAElFTkSuQmCC';
const SOCIAL_ICON_HOTPEPPER = 'data:image/png;base64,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';

/* 手帳介面行為開關（隨時可改 true / false） */
const JOURNAL_CONFIG = {
    defaultTripId: '2026-jp-tohoku',   // 網址未帶 ?trip= 時的預設旅程
    defaultExpandFirstSpot: false,     // 行程安排：每日第一張卡片是否預設展開（false = 全部預設收合）
    defaultExpandFoodCount: 0,         // 美食紀錄：預設展開前幾筆（0 = 全部預設收合）
    showItineraryToggleAllBar: true,   // 行程安排頂部是否顯示「全部展開／全部收合」快捷列
    fitMapBoundsOnInit: true,          // 卡片預設收合時，載入地圖先自動縮放全覽所有圖釘（點卡片後再飛向該點）
    scrollLockMs: 750                  // 點擊或切換天數後暫停滾動自動偵測的毫秒數
};

/* 預設外幣對台幣參考匯率（預估換算與離線備援；cloud.js 亦共用此表） */
const FALLBACK_TWD_RATES = {
    TWD: 1,
    JPY: 0.215,
    MYR: 8.5,    // 近一季銀行賣出均價參考
    SGD: 25.6,   // 近一季銀行賣出均價參考
    USD: 32.5,
    EUR: 35.0,
    KRW: 0.0235,
    HKD: 4.18
};

/* 地圖弧線曲率設定（不在表內之陸上交通會優先向 OSRM 查詢真實路網） */
const CURVE_MODES = { flight: 0.22, hsr: 0.12, boat: 0.12, train: 0.08, metro: 0.05, ropeway: 0.04 };

/* =====================================================================
   【🧩 區塊 B｜全域狀態與共用工具（供 core.js 與 cloud.js 共用）】
   ===================================================================== */
const $ = id => document.getElementById(id);
const urlParams = new URLSearchParams(location.search);
const tripId = urlParams.get('trip') || JOURNAL_CONFIG.defaultTripId;
const isPreviewMode = ['1', 'true'].includes(urlParams.get('preview'));

let rawJournalData = {}, rawItineraryData = {};
let isWholeJournalDraft = false, isWholeItineraryDraft = false;
let currentTripAvatar = '🦊', currentTripStartDate = null, currentTripEndDate = null, currentTripTimezone = 'Asia/Tokyo';
let currentCurrencyCode = 'JPY';
let baselineToTwdRate = 1;
let currentDayKey = 'ALL';

function toTwd(amount, currencyCode) {
    const val = Number(amount) || 0;
    if (!val) return 0;
    const code = String(currencyCode || currentCurrencyCode || 'TWD').toUpperCase();
    if (code === 'TWD') return Math.round(val);
    const rate = code === currentCurrencyCode ? baselineToTwdRate : (FALLBACK_TWD_RATES[code] || 1);
    return Math.round(val * rate);
}

// 地圖、監聽器與章節狀態
let map, baseRouteLayer, activeRouteLayer, markersLayer, exploreStampsLayer;
let foxMarker = null, foxAnimFrame = null;
let observer = null, itinObserver = null, videoObserver = null;
let normalizedDays = [], currentChaptersList = [], currentActiveIndex = -1;
let prevDayOriginChapter = null;

// 燈箱與快取
let lightboxItems = [], lightboxIndex = 0, touchStartX = 0, touchStartY = 0, justSwiped = false;
const segmentCoordsCache = {};
const chapterIndexMarkers = new Map(); // chIndex -> Leaflet marker
let isClickScrolling = false, scrollUnlockTimer = null;

// 情報站狀態
let liveWeatherByDay = {}, allInfoClippings = [], currentClipCategory = 'ALL';

// 供 cloud.js 與旅遊小冊共用的資料快取
let cachedMergedHotels = [];
let cachedTransits = [];
let baselineExpensesTWD = [];
let totalTripSpotCount = 0;

// 雲端同步共用狀態（由 cloud.js 讀寫）
let cloudExpenses = [];
let cloudChecklist = [];
let cloudNotes = [];
let cloudStamps = [];
let cloudFxWatch = [];
let cloudFxHistory = [];
let cloudFxLots = [];
let cloudTripFxTargets = {};
let includeBaselineEstimates = true;
let currentExpenseFilter = 'ALL';
let editingExpenseId = null;
let cloudSyncState = 'loading'; // loading | ready | error
let cloudEditPassword = '';
try { cloudEditPassword = localStorage.getItem('flaneur_gas_pwd') || ''; } catch {}

const isItemDraft = obj => Boolean(obj && (obj.isDraft === true || obj.isDraft === 'true' || obj.hidden === true || obj.status === 'draft'));
const escHtml = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const safeHttpUrl = raw => {
    const s = String(raw || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
};
const extractPureSpotName = ch => (ch?.spotName?.trim() || (ch?.title || '').replace(/^\d+\.\s*/, '').replace(/^[^｜|]+[｜|]\s*/, '').trim());
const normalizeSpotKey = (day, spotName) => `${String(day || '').trim()}::${String(spotName || '').trim().toLowerCase()}`;
const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
function hashId(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
}

function lockScrollObserverBriefly(ms = JOURNAL_CONFIG.scrollLockMs) {
    isClickScrolling = true;
    clearTimeout(scrollUnlockTimer);
    scrollUnlockTimer = setTimeout(() => { isClickScrolling = false; }, ms);
}

function safeFetchJson(url) {
    return fetch(url, { cache: 'no-store' })
        .then(async r => {
            if (!r.ok) return null;
            try { return await r.json(); }
            catch (e) { console.error(`[JSON 語法錯誤] ${url}`, e); return null; }
        })
        .catch(() => null);
}

/* =====================================================================
   【🚀 區塊 C｜啟動流程：同步讀取 ../data/*.json 與 ../itinerary/*.json】
   ===================================================================== */
function bootJournalApp() {
    initCoreEventListeners();

    Promise.all([
        safeFetchJson(`../data/${tripId}.json?t=${Date.now()}`),
        safeFetchJson(`../itinerary/${tripId}.json?t=${Date.now()}`)
    ]).then(([journalJson, itinJson]) => {
        if (!journalJson && !itinJson) throw new Error(`找不到或無法解析 data/${tripId}.json 與 itinerary/${tripId}.json`);

        rawJournalData = journalJson || {};
        rawItineraryData = itinJson || {};

        const itinDaysList = Array.isArray(rawItineraryData.days) ? rawItineraryData.days : [];
        const journalDaysList = Array.isArray(rawJournalData.days) && rawJournalData.days.length
            ? rawJournalData.days
            : (Array.isArray(rawJournalData.chapters) && rawJournalData.chapters.length
                ? Object.values(rawJournalData.chapters.reduce((acc, ch) => {
                    const d = ch.day || 'Day 01';
                    (acc[d] ||= { day: d, dayTitle: ch.dayTitle || '', isFieldTest: !!ch.isFieldTest, chapters: [] }).chapters.push(ch);
                    return acc;
                }, {}))
                : []);

        const hasItinDays = itinDaysList.length > 0;
        const allItinDaysDraft = hasItinDays && itinDaysList.every(isItemDraft);
        isWholeItineraryDraft = !isPreviewMode && (!hasItinDays || isItemDraft(rawItineraryData) || allItinDaysDraft);

        const hasJournalDays = journalDaysList.length > 0;
        const allJournalDaysDraft = hasJournalDays && journalDaysList.every(isItemDraft);
        isWholeJournalDraft = !isPreviewMode && (!hasJournalDays || isItemDraft(rawJournalData) || allJournalDaysDraft);

        const isMY = tripId.includes('malaysia');
        const mainTitle = rawItineraryData.tripTitle || rawJournalData.tripTitle || '電子旅行手帳';
        document.title = mainTitle;
        if ($('trip-title')) $('trip-title').textContent = mainTitle;

        currentTripAvatar = rawItineraryData.avatar || rawJournalData.avatar || (isMY ? '🦁' : '🦊');
        currentTripStartDate = rawItineraryData.startDate || rawJournalData.startDate || null;
        currentTripEndDate = rawItineraryData.endDate || rawJournalData.endDate || null;
        currentTripTimezone = rawItineraryData.timezone || (isMY ? 'Asia/Kuala_Lumpur' : 'Asia/Tokyo');
        currentCurrencyCode = rawItineraryData.currency || rawJournalData.currency || (isMY ? 'TWD' : 'JPY');
        baselineToTwdRate = FALLBACK_TWD_RATES[currentCurrencyCode] || 1;

        const itinSpotById = new Map(), itinDayByName = new Map();
        itinDaysList.forEach(d => {
            if (d.day) itinDayByName.set(d.day, d);
            (d.spots || []).forEach(sp => sp.id && itinSpotById.set(sp.id, { ...sp, dayRegion: d.region || '' }));
        });

        // 建立遊記章節索引（兼作分潤連結備援）
        const journalDayByName = new Map(), journalChapById = new Map();
        journalDaysList.forEach(d => {
            if (d.day) journalDayByName.set(d.day, d);
            (d.chapters || []).forEach(ch => ch.id && journalChapById.set(ch.id, ch));
        });

        const fallbackCoord = isMY ? { lat: 3.1390, lng: 101.6869 } : { lat: 35.6895, lng: 139.6917 };
        const orderedDayNames = [];
        const pushDayName = name => { if (name && !orderedDayNames.includes(name)) orderedDayNames.push(name); };

        if (!isWholeItineraryDraft || isPreviewMode) itinDaysList.forEach(d => pushDayName(d.day));
        if (!isWholeJournalDraft || isPreviewMode) journalDaysList.forEach(d => pushDayName(d.day));

        const mergedDays = orderedDayNames.map((dayName, dIdx) => {
            const itinDay = itinDayByName.get(dayName) || null;
            const jDay = journalDayByName.get(dayName) || null;
            const itinSpots = Array.isArray(itinDay?.spots) ? itinDay.spots : [];
            const jChapters = Array.isArray(jDay?.chapters) ? jDay.chapters : [];

            const itinDayDraft = isWholeItineraryDraft || !itinDay || isItemDraft(rawItineraryData) || isItemDraft(itinDay);
            const journalDayDraft = isWholeJournalDraft || !jDay || isItemDraft(rawJournalData) || isItemDraft(jDay);

            const entries = [];
            const usedJournalIds = new Set();

            if ((!itinDayDraft || isPreviewMode) && itinSpots.length) {
                itinSpots.forEach((sp, cIdx) => {
                    const indexedJCh = jChapters[cIdx];
                    const jCh = (sp.id && journalChapById.get(sp.id))
                        || (indexedJCh && (!sp.id || !indexedJCh.id || indexedJCh.id === sp.id) ? indexedJCh : null);
                    if (jCh?.id) usedJournalIds.add(jCh.id);
                    entries.push({ sp, jCh });
                });
            }
            if ((!journalDayDraft || isPreviewMode) && jChapters.length) {
                jChapters.forEach((jCh, cIdx) => {
                    if ((jCh?.id && usedJournalIds.has(jCh.id)) || entries.some(e => e.jCh === jCh)) return;
                    const indexedSp = itinSpots[cIdx];
                    const sp = (jCh.id && itinSpotById.get(jCh.id))
                        || (indexedSp && (!jCh.id || !indexedSp.id || indexedSp.id === jCh.id) ? indexedSp : null);
                    entries.push({ sp, jCh });
                });
            }

            const iDayTitle = (itinDay?.dayTitle || itinDay?.region || '').trim();
            const jDayTitle = (jDay?.dayTitle || '').trim();
            const dayRegion = (itinDay?.region || jDay?.region || iDayTitle || jDayTitle || '主要旅遊地區').trim();

            const chapters = entries.map(({ sp, jCh }, cIdx) => {
                // 分潤連結優先取自行程規劃，未填時退回讀取遊記備援（方案 B：與上方官網／社群獨立分家）
                const itinAff = extractAffiliateList(sp);
                const resolvedAffLinks = itinAff.length ? itinAff : extractAffiliateList(jCh);

                const chItinDraft = itinDayDraft || !sp || isItemDraft(sp);
                const chJournalDraft = journalDayDraft || !jCh || isItemDraft(jCh);

                return {
                    ...(jCh || {}),
                    ...(sp || {}),
                    day: dayName,
                    id: sp?.id || jCh?.id || `d${dIdx + 1}-ch${cIdx + 1}`,
                    lat: (!itinDayDraft && sp?.lat != null) ? sp.lat : (jCh?.lat ?? sp?.lat ?? fallbackCoord.lat),
                    lng: (!itinDayDraft && sp?.lng != null) ? sp.lng : (jCh?.lng ?? sp?.lng ?? fallbackCoord.lng),
                    zoom: jCh?.zoom || sp?.zoom || 14,
                    title: jCh?.title || sp?.spotName || sp?.id || '',
                    content: jCh?.content || sp?.intro || '',
                    affiliateText: '',
                    affiliateUrl: '',
                    affiliateLinks: resolvedAffLinks,
                    country: sp?.country || jCh?.country || itinDay?.country || jDay?.country || rawItineraryData.country || '',
                    _spotCountry: sp?.country || jCh?.country || '',
                    dayRegion,
                    _itinDraft: chItinDraft,
                    _journalDraft: chJournalDraft,
                    _isDraft: chItinDraft && chJournalDraft
                };
            });

            return {
                day: dayName,
                dayTitle: jDayTitle || iDayTitle || dayName,
                itinDayTitle: iDayTitle || jDayTitle || dayName,
                daySub: (itinDay?.daySub || jDay?.daySub || '').trim(),
                isFieldTest: Boolean(jDay?.isFieldTest),
                region: dayRegion,
                country: itinDay?.country || jDay?.country || rawItineraryData.country || '',
                _itinDraft: itinDayDraft,
                _journalDraft: journalDayDraft,
                _isDraft: itinDayDraft && journalDayDraft,
                chapters: isPreviewMode ? chapters : chapters.filter(c => !c._isDraft)
            };
        });

        normalizedDays = isPreviewMode ? mergedDays : mergedDays.filter(d => !d._isDraft && d.chapters.length > 0);

        const reqDayRaw = (urlParams.get('day') || '').trim();
        const matchedDay = reqDayRaw ? normalizedDays.find(d => d.day.toLowerCase() === reqDayRaw.toLowerCase())?.day : null;
        const initialDayKey = matchedDay || 'ALL';
        const reqView = urlParams.get('view');
        const reqSpot = (urlParams.get('spot') || '').trim();
        let resolvedViewId = reqView ? (reqView.startsWith('view-') ? reqView : `view-${reqView}`) : 'view-itinerary';

        // 依草稿狀態控制分頁按鈕顯示與預設視角
        const itinTabBtn = document.querySelector('.view-mode-btn[data-view="view-itinerary"]');
        const journalTabBtn = document.querySelector('.view-mode-btn[data-view="view-journal"]');
        if (itinTabBtn) itinTabBtn.style.display = isWholeItineraryDraft ? 'none' : '';
        if (journalTabBtn) journalTabBtn.style.display = isWholeJournalDraft ? 'none' : '';

        if (resolvedViewId === 'view-itinerary' && isWholeItineraryDraft && !isWholeJournalDraft) resolvedViewId = 'view-journal';
        if (resolvedViewId === 'view-journal' && isWholeJournalDraft && !isWholeItineraryDraft) resolvedViewId = 'view-itinerary';

        // 先切換視角，再繪製地圖與天數，確保初始地圖模式判斷正確
        if ($(resolvedViewId)) switchRightView(resolvedViewId, false);

        initMap(normalizedDays, fallbackCoord);
        buildDayTabs();
        if (initialDayKey !== 'ALL') {
            document.querySelectorAll('.day-tab').forEach(b => {
                const isActive = b.dataset.dayKey === initialDayKey;
                b.classList.toggle('active', isActive);
                b.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
        }
        renderDay(initialDayKey, Boolean(reqSpot));
        renderPackStaticViews();
        if (typeof loadCloudData === 'function') loadCloudData();
        refreshInfoStation(false);

        if (reqSpot) focusSpotById(reqSpot, resolvedViewId);
    }).catch(err => {
        if ($('itinerary-content')) $('itinerary-content').innerHTML = `<h2>讀取失敗</h2><p>${escHtml(err.message)}</p>`;
    });
}

document.addEventListener('DOMContentLoaded', bootJournalApp);

/* =====================================================================
   【🔀 區塊 D｜視角切換與地圖顯示模式】
   ===================================================================== */
function switchRightView(viewId, shouldScrollTop = true) {
    document.querySelectorAll('.view-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewId));
    document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === viewId));
    const showTabs = (viewId === 'view-itinerary' && !isWholeItineraryDraft) || (viewId === 'view-journal' && !isWholeJournalDraft);
    if ($('day-tabs')) $('day-tabs').style.display = showTabs ? 'flex' : 'none';
    if (shouldScrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchPackSubTab(panelId, btnEl) {
    document.querySelectorAll('.pack-sub-btn').forEach(b => b.classList.remove('active'));
    const targetBtn = btnEl || document.querySelector(`.pack-sub-btn[data-panel="${panelId}"]`);
    if (targetBtn) targetBtn.classList.add('active');
    document.querySelectorAll('.pack-panel').forEach(p => p.classList.toggle('active', p.id === panelId));
}

function switchMapDisplayMode(mode) {
    if (!map) return;
    $('btn-map-route')?.classList.toggle('active', mode === 'route');
    $('btn-map-explore')?.classList.toggle('active', mode === 'explore');
    if (mode === 'explore') {
        map.removeLayer(baseRouteLayer); map.removeLayer(activeRouteLayer); map.removeLayer(markersLayer);
        if (foxMarker) foxMarker.setOpacity(0);
        exploreStampsLayer.addTo(map);
    } else {
        map.removeLayer(exploreStampsLayer);
        baseRouteLayer.addTo(map); activeRouteLayer.addTo(map); markersLayer.addTo(map);
        if (foxMarker) foxMarker.setOpacity(1);
    }
}

/* =====================================================================
   【🗺️ 區塊 E｜地圖初始化、交通判別與頭貼動畫】
   ===================================================================== */
function initMap(daysData, fallbackCoord) {
    const first = (daysData || []).flatMap(d => d.chapters || []).find(c => c.lat && c.lng);
    map = L.map('map', { zoomControl: false }).setView([first?.lat || fallbackCoord.lat, first?.lng || fallbackCoord.lng], first?.zoom || 7);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri', maxZoom: 16
    }).addTo(map);
    baseRouteLayer = L.layerGroup().addTo(map);
    activeRouteLayer = L.layerGroup().addTo(map);
    markersLayer = L.layerGroup().addTo(map);
    exploreStampsLayer = L.layerGroup();
}

const buildAvatarInnerHTML = val => isMediaFile(val) ? `<img src="${escHtml(normalizeMediaSrc(val))}" alt="旅人頭貼">` : (val || '🦊');

function ensureFoxMarkerAt(latLng) {
    if (!map || !latLng) return;
    if (!foxMarker) {
        foxMarker = L.marker(latLng, {
            icon: L.divIcon({
                className: 'fox-traveler-icon',
                html: `<div class="fox-wrapper" id="fox-avatar">${buildAvatarInnerHTML(currentTripAvatar)}</div>`,
                iconSize: [36, 36],
                iconAnchor: [18, 18]
            }),
            zIndexOffset: 2000
        }).addTo(map);
    } else {
        foxMarker.setLatLng(latLng);
    }
}

function getDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function resolveTransportMode(ch, distKm) {
    const raw = (ch.transport || '').toString().trim().toLowerCase();
    const aliases = {
        flight: ['flight', 'airplane', 'plane', '飛機', '航班'],
        hsr: ['hsr', 'shinkansen', 'ets', '高鐵', '新幹線'],
        train: ['train', 'jr', 'ktm', '火車', '台鐵', '鐵道', '電動列車'],
        metro: ['metro', 'mrt', 'subway', 'lrt', '捷運', '地鐵', '輕軌'],
        boat: ['boat', 'ferry', '遊船', '渡輪'],
        ropeway: ['ropeway', 'cable_car', '纜車'],
        walk: ['walk', 'foot', '步行', '散步'],
        drive: ['drive', 'car', 'taxi', 'grab', '自駕', '計程車', '專車', '包車'],
        bus: ['bus', '巴士', '公車', '客運']
    };
    for (const [k, list] of Object.entries(aliases)) if (list.includes(raw)) return k;

    const text = `${ch.title || ''} ${ch.spotName || ''} ${ch.routeFromTo || ''}`;
    if (distKm > 250 || /直飛|航班|班機|起飛|降落|AirAsia|亞航|中華航空|華航|長榮|星宇|虎航/i.test(text)) return 'flight';
    if (/遊船|觀光船|渡輪|乘船/.test(text)) return 'boat';
    if (/纜車|山頂站/.test(text)) return 'ropeway';
    if (/新幹線|高鐵|ETS/i.test(text)) return 'hsr';
    if (/JR|KTM|仙石線|奧羽本線|電鐵|Skyliner|火車|台鐵/i.test(text)) return 'train';
    if (/地鐵|捷運|Metro|MRT|LRT/i.test(text)) return 'metro';
    if (/包車|專車|Grab|計程車/i.test(text)) return 'drive';
    return distKm <= 3.5 ? 'walk' : 'bus';
}

function generateCurve(start, end, curvature = 0.15, segments = 32) {
    const [lat1, lng1] = start, [lat2, lng2] = end;
    const ctrlLat = (lat1 + lat2) / 2 - (lng2 - lng1) * curvature;
    const ctrlLng = (lng1 + lng2) / 2 + (lat2 - lat1) * curvature;
    return Array.from({ length: segments + 1 }, (_, i) => {
        const t = i / segments;
        return [
            Number(((1 - t) ** 2 * lat1 + 2 * (1 - t) * t * ctrlLat + t ** 2 * lat2).toFixed(5)),
            Number(((1 - t) ** 2 * lng1 + 2 * (1 - t) * t * ctrlLng + t ** 2 * lng2).toFixed(5))
        ];
    });
}

async function getDetailedPath(prevCh, currCh) {
    const cacheKey = `auto_v1_${prevCh.id}_to_${currCh.id}`;
    if (segmentCoordsCache[cacheKey]) return segmentCoordsCache[cacheKey];

    const start = [prevCh.lat, prevCh.lng], end = [currCh.lat, currCh.lng];
    const distKm = getDistanceKm(prevCh.lat, prevCh.lng, currCh.lat, currCh.lng);

    // 兩點幾乎重疊（< 5 公尺）時直接回傳，免打 OSRM 外部 API
    if (distKm < 0.005) return (segmentCoordsCache[cacheKey] = [start, end]);

    const mode = resolveTransportMode(currCh, distKm);
    if (CURVE_MODES[mode] !== undefined || distKm > 250) {
        return (segmentCoordsCache[cacheKey] = generateCurve(start, end, CURVE_MODES[mode] ?? 0.22, 36));
    }

    try {
        const saved = localStorage.getItem(cacheKey);
        if (saved) return (segmentCoordsCache[cacheKey] = JSON.parse(saved));
    } catch {}

    try {
        const profile = mode === 'walk' ? 'foot' : 'driving';
        const res = await fetch(`https://router.project-osrm.org/route/v1/${profile}/${prevCh.lng},${prevCh.lat};${currCh.lng},${currCh.lat}?overview=full&geometries=geojson`);
        const data = await res.json();
        if (data.code === 'Ok' && data.routes?.length) {
            const coords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
            segmentCoordsCache[cacheKey] = coords;
            try { localStorage.setItem(cacheKey, JSON.stringify(coords)); } catch {}
            return coords;
        }
    } catch {}
    return (segmentCoordsCache[cacheKey] = generateCurve(start, end, 0.05, 24));
}

function drawActiveArrowRoute(coords) {
    activeRouteLayer.clearLayers();
    if (!coords || coords.length < 2) return;
    L.polyline(coords, { color: '#a6897c', weight: 3.5, opacity: 0.9, dashArray: '6, 8' }).addTo(activeRouteLayer);

    const arrowCount = Math.min(7, Math.max(2, Math.floor(coords.length / 6)));
    for (let k = 1; k <= arrowCount; k++) {
        const idx = Math.min(coords.length - 1, Math.floor((k / (arrowCount + 1)) * coords.length));
        const p1 = coords[idx - 1], p2 = coords[idx];
        if (!p1 || !p2) continue;
        const deg = Math.atan2(p2[0] - p1[0], p2[1] - p1[1]) * (180 / Math.PI);
        L.marker([(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], {
            icon: L.divIcon({ className: 'route-arrow-icon', html: `<div class="route-arrow-inner" style="transform:rotate(${-deg}deg);">❯</div>`, iconSize: [14, 14], iconAnchor: [7, 7] }),
            interactive: false
        }).addTo(activeRouteLayer);
    }
}

function animateFoxAlongPath(coords, targetZoom = 14) {
    if (foxAnimFrame) cancelAnimationFrame(foxAnimFrame);
    if (!coords?.length) return;

    ensureFoxMarkerAt(coords[0]);

    if (coords.length === 1) { map.flyTo(coords[0], targetZoom, { animate: true, duration: 1.2 }); return; }

    const cumDist = [0];
    let totalDist = 0;
    for (let i = 1; i < coords.length; i++) {
        totalDist += Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
        cumDist.push(totalDist);
    }
    if (!totalDist) { foxMarker.setLatLng(coords.at(-1)); map.flyTo(coords.at(-1), targetZoom, { animate: true, duration: 1 }); return; }

    map.flyToBounds(L.latLngBounds(coords), { padding: [70, 70], maxZoom: Math.max(targetZoom, 15), animate: true, duration: 0.7 });
    $('fox-avatar')?.classList.add('walking');

    const startTime = performance.now(), duration = 1900;
    function step(now) {
        const p = Math.min(1, (now - startTime) / duration);
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const targetD = eased * totalDist;
        let idx = 0;
        while (idx < cumDist.length - 2 && cumDist[idx + 1] < targetD) idx++;
        const len = cumDist[idx + 1] - cumDist[idx], ratio = len > 0 ? (targetD - cumDist[idx]) / len : 0;
        const p1 = coords[idx], p2 = coords[idx + 1];

        foxMarker.setLatLng([p1[0] + (p2[0] - p1[0]) * ratio, p1[1] + (p2[1] - p1[1]) * ratio]);
        const av = $('fox-avatar');
        if (av && Math.abs(p2[1] - p1[1]) > 0.00001) av.style.transform = `scaleX(${(p2[1] - p1[1]) < 0 ? 1 : -1})`;

        if (p < 1) foxAnimFrame = requestAnimationFrame(step);
        else {
            av?.classList.remove('walking');
            map.flyTo(coords.at(-1), targetZoom, { animate: true, duration: 0.9 });
        }
    }
    foxAnimFrame = requestAnimationFrame(step);
}

async function transitionToChapter(newIndex, animateFromPrevOrigin = false) {
    const target = currentChaptersList[newIndex];
    if (!target?.lat || !target?.lng) return;

    if (animateFromPrevOrigin && newIndex === 0 && prevDayOriginChapter) {
        const path = await getDetailedPath(prevDayOriginChapter, target);
        drawActiveArrowRoute(path);
        animateFoxAlongPath(path, target.zoom || 14);
    } else if (currentActiveIndex >= 0 && newIndex !== currentActiveIndex && Math.abs(newIndex - currentActiveIndex) === 1) {
        const from = currentChaptersList[currentActiveIndex], fwd = newIndex > currentActiveIndex;
        const raw = await getDetailedPath(fwd ? from : target, fwd ? target : from);
        const path = fwd ? raw : [...raw].reverse();
        drawActiveArrowRoute(path);
        animateFoxAlongPath(path, target.zoom || 14);
    } else {
        activeRouteLayer.clearLayers();
        if (newIndex > 0) drawActiveArrowRoute(await getDetailedPath(currentChaptersList[newIndex - 1], target));
        else if (newIndex === 0 && prevDayOriginChapter) drawActiveArrowRoute(await getDetailedPath(prevDayOriginChapter, target));
        animateFoxAlongPath([[target.lat, target.lng]], target.zoom || 14);
    }
    currentActiveIndex = newIndex;
}

function buildDayTabs() {
    const tabs = [
        { key: 'ALL', label: '全部天數' },
        ...normalizedDays.map(d => {
            let label = d.day;
            if (isPreviewMode) {
                if (d._itinDraft && d._journalDraft) label = `${d.day} (草稿)`;
                else if (d._itinDraft) label = `${d.day} (行程草稿)`;
                else if (d._journalDraft) label = `${d.day} (遊記草稿)`;
            }
            return { key: d.day, label };
        })
    ];
    const box = $('day-tabs');
    if (!box) return;
    box.innerHTML = '';
    tabs.forEach((tab, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `day-tab ${idx === 0 ? 'active' : ''}`;
        btn.dataset.dayKey = tab.key;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
        btn.textContent = tab.label;
        btn.onclick = () => {
            document.querySelectorAll('.day-tab').forEach(b => {
                const isSel = b === btn;
                b.classList.toggle('active', isSel);
                b.setAttribute('aria-selected', isSel ? 'true' : 'false');
            });
            renderDay(tab.key);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };
        box.appendChild(btn);
    });
}

/* =====================================================================
   【🖼️ 區塊 F｜多媒體畫廊、情報按鈕、分潤按鈕與放大燈箱（串接 R2）】
   ===================================================================== */
const isMediaFile = s => typeof s === 'string' && /\.(jpeg|jpg|gif|png|webp|avif|svg|heic|mp4|mov|m4v|webm)(\?.*)?$/i.test(s.trim());
const isVideoFile = s => /\.(mp4|mov|m4v|webm)(\?.*)?$/i.test((s || '').trim());
function normalizeMediaSrc(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
    return `${R2_MEDIA_BASE}/${s.replace(/^\/+/, '')}`;
}

function buildMediaHTML(ch, chIndex) {
    const items = [];
    if (isMediaFile(ch.mediaPlaceholder)) items.push({ src: normalizeMediaSrc(ch.mediaPlaceholder), caption: '' });
    (ch.mediaList || []).forEach(it => {
        const src = typeof it === 'string' ? it : (it?.src || it?.file || it?.url || '');
        if (isMediaFile(src)) items.push({ src: normalizeMediaSrc(src), caption: (typeof it === 'object' && it?.caption) || '' });
    });
    ch._mediaItems = items;
    if (!items.length) return ch.mediaPlaceholder ? `<div class="photo-placeholder">${ch.mediaPlaceholder}</div>` : '';

    const layout = ch.mediaLayout || 'auto';
    const cls = layout !== 'auto' ? `layout-${layout}` : (items.length === 1 ? 'layout-single' : (items.length <= 4 ? `layout-auto-${items.length}` : 'layout-carousel'));
    return `<div class="media-gallery ${cls}">${items.map((it, i) => {
        const cap = it.caption ? `<div class="media-caption">${escHtml(it.caption)}</div>` : '';
        const safeSrc = escHtml(it.src);
        return isVideoFile(it.src)
            ? `<div class="media-item"><video class="auto-video" src="${safeSrc}" muted loop playsinline preload="metadata" onclick="openLightbox(${chIndex},${i})"></video><button type="button" class="replay-btn" onclick="event.stopPropagation();replayVideo(this)">↻ 重播</button>${cap}</div>`
            : `<div class="media-item"><img src="${safeSrc}" alt="${escHtml(it.caption || ch.title)}" loading="lazy" onclick="openLightbox(${chIndex},${i})">${cap}</div>`;
    }).join('')}</div>`;
}

function extractAffiliateList(obj) {
    if (!obj) return [];
    const list = [], seen = new Set();
    const pushLink = (url, text) => {
        const cleanUrl = String(url || '').trim();
        if (!cleanUrl || seen.has(cleanUrl)) return;
        seen.add(cleanUrl);
        list.push({ text: String(text || '').trim() || '🔗 查看同款行程與優惠', url: cleanUrl });
    };
    pushLink(obj.affiliateUrl, obj.affiliateText);
    if (Array.isArray(obj.affiliateLinks)) obj.affiliateLinks.forEach(it => it && pushLink(it.url, it.text));
    return list;
}

function buildAffiliateHTML(ch) {
    const links = extractAffiliateList(ch);
    if (!links.length) return '';
    return `<div class="affiliate-container">${links.map(l => `<a href="${escHtml(l.url)}" target="_blank" rel="noopener noreferrer sponsored" class="affiliate-btn"><span>${escHtml(l.text)}</span><span>↗</span></a>`).join('')}</div>`;
}

/* 判斷是否為真實時刻表／預約連結（自動排除 Google Maps 連結，避免與「🗺️ 地圖導航」重複） */
function getValidTimetableInfo(ch) {
    const url = safeHttpUrl(ch?.timetableUrl);
    if (!url) return null;
    const label = String(ch?.timetableLabel || '').trim();
    const isMapUrl = /google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(url);
    const isMapLabel = /查看.*地圖|餐廳地圖|飯店地圖|景點地圖/.test(label);
    if (isMapUrl || isMapLabel) return null;
    return { url, label: label || '時刻表查詢' };
}

/* 判斷站點是否位於日本（供日本美食自動產生 Tabelog / Hot Pepper 搜尋連結使用） */
function isJapanSpot(ch, pureName = '') {
    const lat = Number(ch?.lat), lng = Number(ch?.lng);
    // 排除台灣座標範圍（避免日本行程的台灣出發機場被誤判為日本站點）
    if (!isNaN(lat) && !isNaN(lng) && lat > 21.5 && lat < 25.5 && lng > 119.3 && lng < 122.2) return false;

    const spotCountry = String(ch?._spotCountry || '').trim();
    const nonJapanRe = /台灣|臺灣|馬來西亞|新加坡|韓國|香港|澳門|泰國|越南|印尼|菲律賓|中國|英國|法國|德國|義大利|西班牙|美國|澳洲|^(TW|MY|SG|KR|HK|MO|TH|VN|ID|PH|CN|GB|FR|DE|IT|ES|US|AU)$/i;
    if (spotCountry) {
        if (nonJapanRe.test(spotCountry)) return false;
        if (/日本|japan|^jp$/i.test(spotCountry)) return true;
    }

    const nameText = `${pureName || ''} ${ch?.spotName || ''} ${ch?.dayRegion || ''}`;
    if (/小港機場|桃園機場|松山機場|高雄|台北|臺北|台中|臺中|\b(KHH|TPE|TSA|RMQ)\b/i.test(nameText)) return false;

    const resolvedCountry = String(ch?.country || ch?._country || rawItineraryData?.country || '').trim();
    if (resolvedCountry) {
        if (nonJapanRe.test(resolvedCountry)) return false;
        if (/日本|japan|^jp$/i.test(resolvedCountry)) return true;
    }

    if (currentTripTimezone === 'Asia/Tokyo') return true;
    return !isNaN(lat) && !isNaN(lng) && lat >= 24.0 && lat <= 45.6 && lng >= 122.9 && lng <= 146.0;
}

/* 組合站點情報按鈕（時刻表、官方網站、Instagram、Facebook、限 isFood=true 的 Tabelog / Hot Pepper） */
function buildSpotInfoLinksHTML(ch, meta, options = {}) {
    const { includeTimetable = true } = options;
    const pills = [];

    if (includeTimetable) {
        const tt = getValidTimetableInfo(ch);
        if (tt) {
            pills.push(`<a href="${escHtml(tt.url)}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn timetable-btn">🕒 ${escHtml(tt.label)}</a>`);
        }
    }

    const officialUrl = safeHttpUrl(ch?.officialUrl);
    if (officialUrl) {
        pills.push(`<a href="${escHtml(officialUrl)}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn official-btn">🌐 官方網站</a>`);
    }

    const instagramUrl = safeHttpUrl(ch?.instagramUrl);
    if (instagramUrl) {
        pills.push(`<a href="${escHtml(instagramUrl)}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn ig-btn"><img src="${SOCIAL_ICON_IG}" class="spot-pill-icon" width="15" height="15" alt="" aria-hidden="true">Instagram</a>`);
    }

    const facebookUrl = safeHttpUrl(ch?.facebookUrl);
    if (facebookUrl) {
        pills.push(`<a href="${escHtml(facebookUrl)}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn fb-btn"><img src="${SOCIAL_ICON_FB}" class="spot-pill-icon" width="15" height="15" alt="" aria-hidden="true">Facebook</a>`);
    }

    // Tabelog 與 Hot Pepper 嚴格限制僅於 isFood === true 時顯示；日本美食未填專屬網址則自動產生搜尋連結
    const isStrictFood = ch?.isFood === true || ch?.isFood === 'true';
    if (isStrictFood) {
        const pureName = (meta?.pureName || extractPureSpotName(ch) || '').replace(/[🈯⭐★☆📍]/g, '').trim();
        const jpSpot = isJapanSpot(ch, pureName);

        let tabelogUrl = safeHttpUrl(ch?.tabelogUrl);
        if (!tabelogUrl && jpSpot && pureName) {
            tabelogUrl = `https://tabelog.com/rstLst/?sw=${encodeURIComponent(pureName)}`;
        }
        if (tabelogUrl) {
            pills.push(`<a href="${escHtml(tabelogUrl)}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn tabelog-btn"><img src="${SOCIAL_ICON_TABELOG}" class="spot-pill-icon" width="15" height="15" alt="" aria-hidden="true">Tabelog</a>`);
        }

        let hotpepperUrl = safeHttpUrl(ch?.hotpepperUrl);
        if (!hotpepperUrl && jpSpot && pureName) {
            hotpepperUrl = `https://www.google.com/search?q=${encodeURIComponent(`site:hotpepper.jp ${pureName}`)}`;
        }
        if (hotpepperUrl) {
            pills.push(`<a href="${escHtml(hotpepperUrl)}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn hotpepper-btn"><img src="${SOCIAL_ICON_HOTPEPPER}" class="spot-pill-icon" width="15" height="15" alt="" aria-hidden="true">Hot Pepper</a>`);
        }
    }

    return pills.join('');
}

function replayVideo(btn) { const v = btn.parentElement.querySelector('video'); if (v) { v.currentTime = 0; v.play(); } }
function initVideoAutoplay() {
    if (videoObserver) videoObserver.disconnect();
    videoObserver = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.currentTime = 0; e.target.play().catch(() => {}); }
        else e.target.pause();
    }), { threshold: 0.45 });
    document.querySelectorAll('.auto-video').forEach(v => videoObserver.observe(v));
}

function openLightbox(chIndex, itemIdx = 0) {
    const ch = currentChaptersList[chIndex];
    if (!ch?._mediaItems?.length) return;
    lightboxItems = ch._mediaItems; lightboxIndex = itemIdx;
    updateLightboxContent();
    $('lightbox-overlay').style.display = 'flex';
}
function updateLightboxContent() {
    const item = lightboxItems[lightboxIndex]; if (!item) return;
    const multi = lightboxItems.length > 1;
    $('lightbox-prev').style.display = $('lightbox-next').style.display = multi ? 'flex' : 'none';
    $('lightbox-info').textContent = item.caption ? `${lightboxIndex + 1} / ${lightboxItems.length} ｜ ${item.caption}` : `${lightboxIndex + 1} / ${lightboxItems.length}`;
    $('lightbox-info').style.display = (multi || item.caption) ? 'block' : 'none';

    const img = $('lightbox-img'), vid = $('lightbox-video');
    if (isVideoFile(item.src)) {
        img.style.display = 'none'; img.src = '';
        vid.style.display = 'block'; vid.src = item.src; vid.currentTime = 0; vid.play().catch(() => {});
    } else {
        vid.pause(); vid.style.display = 'none'; vid.src = '';
        img.style.display = 'block'; img.src = item.src;
    }
}
function stepLightbox(dir) { if (lightboxItems.length > 1) { lightboxIndex = (lightboxIndex + dir + lightboxItems.length) % lightboxItems.length; updateLightboxContent(); } }
function handleOverlayClick() { if (!justSwiped) closeLightbox(); }
function closeLightbox() { $('lightbox-video').pause(); $('lightbox-video').src = ''; $('lightbox-overlay').style.display = 'none'; }

function initCoreEventListeners() {
    document.addEventListener('keydown', e => {
        if ($('lightbox-overlay')?.style.display === 'flex') {
            if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
            else if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
        } else if (e.key === 'Escape' && $('stamp-modal-overlay')?.classList.contains('open')) {
            if (typeof closeStampModal === 'function') closeStampModal();
        } else if (e.key === 'Escape' && $('booklet-modal-overlay')?.classList.contains('open')) {
            if (typeof closeBookletModal === 'function') closeBookletModal();
        }
    });

    const overlay = $('lightbox-overlay');
    if (overlay) {
        overlay.addEventListener('touchstart', e => { if (e.touches.length === 1) { touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; } }, { passive: true });
        overlay.addEventListener('touchend', e => {
            if (lightboxItems.length <= 1 || !e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - touchStartX, dy = e.changedTouches[0].clientY - touchStartY;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                justSwiped = true; setTimeout(() => { justSwiped = false; }, 300);
                stepLightbox(dx < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    document.querySelectorAll('#clip-cat-pills .clip-pill').forEach(btn => btn.addEventListener('click', () => {
        document.querySelectorAll('#clip-cat-pills .clip-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); currentClipCategory = btn.dataset.cat; filterInfoClippings();
    }));
}

/* =====================================================================
   【🏷️ 區塊 G｜章節與交通分類解析器】
   ===================================================================== */
function alignClock(raw, fb = '09:30') {
    const m = (raw || '').match(/(\d{1,2}):(\d{2})/);
    return m ? `${String(+m[1]).padStart(2, '0')}:${m[2]}` : (raw || fb);
}

function classifyChapterMeta(ch, idxInDay, prevCh) {
    const pureName = extractPureSpotName(ch);
    const defaultHours = ['08:30', '10:30', '12:30', '14:30', '16:30', '18:30', '20:30'];
    const timeStr = ch.time || defaultHours[Math.min(idxInDay, defaultHours.length - 1)];
    const categoryLabel = ch.categoryLabel || '經典必訪';

    // 排除名稱含有「酒店／飯店」但實際為郵筒、博物館、交通接送或餐廳等非住宿景點
    const isNonHotelPlace = /郵筒|郵局|明信片|遊船|博物館|美術館|包車|專車|巴士|火車|列車|機場|五十番|能登屋/i.test(pureName);

    let stampChar = '景', stampClass = 'spot';
    if (categoryLabel.includes('交通')) {
        stampChar = '驛'; stampClass = 'transit';
    } else if (categoryLabel.includes('住宿') || (!ch.isFood && !isNonHotelPlace && /飯店|酒店|旅館|住宿|御宿野乃|Hotel|Stay|Méridien|Aloft|Holiday Inn|Village|APA/i.test(pureName))) {
        stampChar = '住'; stampClass = 'hotel';
    } else if (ch.isFood || categoryLabel.includes('美饌') || /餐廳|料理|茶室|茶餐室|白咖啡|肉骨茶|雞飯|娘惹|牛たん|牛舌|燒肉|真都|平田牧場|五十番|伊豆の華|音茶屋|山頭火|民福|謝朋殿|肉の|カフェ|咖啡|Cafe|Coffee/i.test(pureName)) {
        stampChar = '食'; stampClass = 'food';
    } else if (/機場|新幹線|車站|轉乘|Skyliner|ETS|KTM|KLIA|包車|專車/i.test(pureName)) {
        stampChar = '驛'; stampClass = 'transit';
    }

    const introText = ch.intro?.trim() || `【${pureName}】本段行程參訪據點（座標：${Number(ch.lat).toFixed(4)}, ${Number(ch.lng).toFixed(4)}）。`;
    const noteText = ch.note?.trim() || `• 出發前建議確認【${pureName}】最新營業時間與公休日。\n• 若需門票、車票或熱門時段入場，建議提前預訂。`;

    let transitInfo = null;
    if ((prevCh?.lat && ch.lat) || ch.routeFromTo || ch.transitMins !== undefined || ch.transitCost !== undefined) {
        const distKm = (prevCh?.lat && ch.lat) ? getDistanceKm(prevCh.lat, prevCh.lng, ch.lat, ch.lng) : 10;
        const mode = resolveTransportMode(ch, distKm);
        const modeMap = {
            flight:  { icon: '✈️', name: '國際航班', mins: 210, cost: 8500 },
            hsr:     { icon: '🚄', name: '高速鐵路 / ETS', mins: Math.max(45, Math.round(distKm * 0.45)), cost: Math.round(distKm * 32) },
            train:   { icon: '🚃', name: '鐵道列車', mins: Math.max(20, Math.round(distKm * 1.1)), cost: Math.max(240, Math.round(distKm * 22)) },
            metro:   { icon: '🚇', name: '地鐵 / 捷運', mins: 18, cost: 210 },
            ropeway: { icon: '🚡', name: '山岳纜車', mins: 20, cost: 3800 },
            boat:    { icon: '⛴️', name: '觀光遊船', mins: 50, cost: 1500 },
            bus:     { icon: '🚌', name: '路線 / 高速巴士', mins: Math.max(20, Math.round(distKm * 1.6)), cost: Math.max(500, Math.round(distKm * 45)) },
            drive:   { icon: '🚕', name: '專車 / 包車 / Grab', mins: Math.max(15, Math.round(distKm * 1.3)), cost: Math.max(1200, Math.round(distKm * 300)) },
            walk:    { icon: '🚶', name: '漫步前往', mins: Math.max(5, Math.round(distKm * 12)), cost: 0 }
        };
        const picked = modeMap[mode] || modeMap.bus;
        const prevPure = prevCh ? extractPureSpotName(prevCh) : '起始站';
        const alignedClock = alignClock(timeStr);

        transitInfo = {
            mode, icon: picked.icon, modeName: picked.name,
            routeText: ch.routeFromTo?.trim() || `${prevPure} → ${pureName}`,
            alignedClock,
            timeRange: ch.scheduleTime || `${alignedClock} 發車`,
            seatType: ch.seatType || ((mode === 'hsr' || mode === 'flight') ? '💺 對號指定席' : '🚌 依班次運行'),
            mins: ch.transitMins !== undefined ? Number(ch.transitMins) : picked.mins,
            cost: ch.transitCost !== undefined ? Number(ch.transitCost) : picked.cost,
            timetableUrl: ch.timetableUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pureName)}`,
            timetableLabel: ch.timetableLabel || '查看時刻表與路線'
        };
    }

    return {
        stampChar, stampClass, pureName, categoryLabel, timeStr, transitInfo, introText, noteText,
        isFoodSpot: Boolean(ch.isFood || stampChar === '食'),
        foodReview: ch.foodReview?.trim() || `🤖 【AI 美味預覽】「${pureName}」為當地風味餐點，用餐後可於後台更新實測心得。`,
        foodPolicy: ch.foodPolicy?.trim() || '• 建議留意熱門時段預約、低消與現場支付方式。'
    };
}

/* =====================================================================
   【📅 區塊 H｜行程安排與圖文遊記渲染（含預設收合與滾動連動地圖）】
   ===================================================================== */
function setActiveSpotFocus(chIndex, activeMarker) {
    document.querySelectorAll('.chapter').forEach(c => c.classList.toggle('active', Number(c.dataset.index) === chIndex));
    document.querySelectorAll('.spot-intro-card').forEach(c => c.classList.toggle('map-focused', Number(c.dataset.index) === chIndex));
    document.querySelectorAll('.custom-marker').forEach(el => el.classList.remove('active'));
    (activeMarker || chapterIndexMarkers.get(chIndex))?.getElement()?.classList.add('active');
}

/* 點擊行程卡片標頭：展開時才觸發地圖定位飛行，收合時安靜關閉不干擾視角 */
function handleSpotCardHeaderClick(headerEl, chIndex) {
    const card = headerEl.parentElement;
    const willOpen = !card.classList.contains('open');
    card.classList.toggle('open', willOpen);
    if (willOpen) {
        lockScrollObserverBriefly(900);
        setActiveSpotFocus(chIndex);
        focusSpotOnMap(chIndex);
    }
}

/* 行程安排「全部展開／全部收合」一鍵切換 */
function toggleAllItineraryCards(expand) {
    document.querySelectorAll('#itinerary-content .spot-intro-card').forEach(c => c.classList.toggle('open', expand));
}

function jumpToJournalChapter(chIndex, sectionId) {
    switchRightView('view-journal');
    setTimeout(() => {
        const sec = $(sectionId);
        if (!sec) return;
        lockScrollObserverBriefly(1000);
        setActiveSpotFocus(chIndex);
        transitionToChapter(chIndex);
        const navBottom = document.querySelector('.top-nav')?.getBoundingClientRect().bottom || 0;
        window.scrollTo({ top: Math.max(0, window.pageYOffset + sec.getBoundingClientRect().top - navBottom - 20), behavior: 'smooth' });
    }, 80);
}
const focusSpotOnMap = chIndex => transitionToChapter(chIndex);

function focusSpotById(spotId, preferViewId = 'view-itinerary') {
    if (!spotId) return;
    let chIndex = currentChaptersList.findIndex(c => c.id === spotId);
    if (chIndex < 0 && currentDayKey !== 'ALL') {
        document.querySelectorAll('.day-tab').forEach(b => {
            const isAll = b.dataset.dayKey === 'ALL';
            b.classList.toggle('active', isAll);
            b.setAttribute('aria-selected', isAll ? 'true' : 'false');
        });
        renderDay('ALL', true);
        chIndex = currentChaptersList.findIndex(c => c.id === spotId);
    }
    if (chIndex < 0) {
        if (currentChaptersList.length) transitionToChapter(0, Boolean(prevDayOriginChapter));
        return;
    }

    const targetCh = currentChaptersList[chIndex];
    const canJournal = !isWholeJournalDraft && (isPreviewMode || !targetCh?._journalDraft);
    const canItin = !isWholeItineraryDraft && (isPreviewMode || !targetCh?._itinDraft);
    const useJournal = (preferViewId === 'view-journal' && canJournal) || (!canItin && canJournal);
    switchRightView(useJournal ? 'view-journal' : 'view-itinerary', false);

    setTimeout(() => {
        lockScrollObserverBriefly(1100);
        setActiveSpotFocus(chIndex);
        transitionToChapter(chIndex);

        const navBottom = document.querySelector('.top-nav')?.getBoundingClientRect().bottom || 0;
        if (useJournal) {
            const sec = $(`section-${spotId}`);
            if (sec) window.scrollTo({ top: Math.max(0, window.pageYOffset + sec.getBoundingClientRect().top - navBottom - 20), behavior: 'smooth' });
        } else {
            document.querySelectorAll('.spot-intro-card.open').forEach(c => c.classList.remove('open'));
            const card = $(`itin-card-${spotId}`);
            if (card) {
                card.classList.add('open');
                window.scrollTo({ top: Math.max(0, window.pageYOffset + card.getBoundingClientRect().top - navBottom - 16), behavior: 'smooth' });
            }
        }
    }, 120);
}

function renderDay(dayKey, skipInitialFocus = false) {
    currentDayKey = dayKey;
    const contentDiv = $('content'), itinDiv = $('itinerary-content');
    contentDiv.innerHTML = ''; itinDiv.innerHTML = '';
    if (observer) observer.disconnect();
    if (itinObserver) itinObserver.disconnect();
    markersLayer.clearLayers(); baseRouteLayer.clearLayers(); activeRouteLayer.clearLayers(); exploreStampsLayer.clearLayers();
    chapterIndexMarkers.clear();

    const dotIcon = L.divIcon({ className: 'custom-marker', html: '<div class="marker-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });
    currentChaptersList = []; currentActiveIndex = -1; prevDayOriginChapter = null;
    const simpleLatLngs = [];
    let spotCount = 0;
    const uniqueHotels = new Set();

    const daysToRender = dayKey === 'ALL' ? normalizedDays : normalizedDays.filter(d => d.day === dayKey);

    if (isWholeItineraryDraft) {
        itinDiv.innerHTML = `<div class="draft-empty-box"><div style="font-size:2rem;margin-bottom:8px;">📅</div><div style="font-weight:700;color:var(--accent-brown-dark);font-size:1.05rem;margin-bottom:6px;">行程安排目前設為隱藏</div><p style="margin:0;font-size:0.9rem;">網址加 <code>&preview=1</code> 可預覽，或將 <code>itinerary/${escHtml(tripId)}.json</code> 的 <code>isDraft</code> 改為 <code>false</code> 公開。</p></div>`;
    }
    if (isWholeJournalDraft) {
        contentDiv.innerHTML = '<div class="draft-empty-box"><div style="font-size:2rem;margin-bottom:8px;">✍️</div><div style="font-weight:700;color:var(--accent-brown-dark);font-size:1.05rem;margin-bottom:6px;">圖文遊記尚在整理中</div><p style="margin:0;font-size:0.9rem;">可先閱覽「📅 行程安排」、「📡 資訊情報」與「🎫 票券蒐集」。</p></div>';
    }
    if (!daysToRender.length) {
        if (!isWholeItineraryDraft) itinDiv.innerHTML = '<div class="draft-empty-box">✨ 尚無公開的行程天數（網址加 <code>&preview=1</code> 可預覽草稿）。</div>';
        $('map-stats-pill').textContent = '0 日行跡';
        return;
    }

    // 行程頂部預留解鎖狀態條（由 cloud.js 填入）＋ 全部展開／收合快捷列
    if (!isWholeItineraryDraft) {
        const unlockSlot = document.createElement('div');
        unlockSlot.id = 'itin-unlock-bar';
        itinDiv.appendChild(unlockSlot);

        if (JOURNAL_CONFIG.showItineraryToggleAllBar) {
            const toolbar = document.createElement('div');
            toolbar.className = 'pack-toolbar';
            toolbar.style.marginTop = '8px';
            toolbar.innerHTML = `
                <span>💡 點擊卡片展開詳細攻略與地圖定位：</span>
                <div>
                    <button type="button" class="pack-toggle-all-btn" onclick="toggleAllItineraryCards(true)">全部展開</button>
                    <button type="button" class="pack-toggle-all-btn" onclick="toggleAllItineraryCards(false)">全部收合</button>
                </div>`;
            itinDiv.appendChild(toolbar);
        }
    }

    // 單日視角自動抓取前日末站作為出發起點（相距 < 20 公尺則略過）
    if (dayKey !== 'ALL') {
        const curDayIdx = normalizedDays.findIndex(d => d.day === dayKey);
        const firstTodayCh = daysToRender[0]?.chapters?.find(c => c.lat && c.lng);
        if (curDayIdx > 0 && firstTodayCh) {
            for (let i = curDayIdx - 1; i >= 0; i--) {
                const prevValid = [...(normalizedDays[i].chapters || [])].reverse().find(c => c.lat && c.lng);
                if (prevValid) {
                    if (getDistanceKm(prevValid.lat, prevValid.lng, firstTodayCh.lat, firstTodayCh.lng) >= 0.02) {
                        prevDayOriginChapter = { ...prevValid, _fromDay: normalizedDays[i].day };
                        simpleLatLngs.push([prevValid.lat, prevValid.lng]);
                        const originIcon = L.divIcon({ className: 'prev-origin-marker', html: '<div class="prev-origin-dot"></div>', iconSize: [14, 14], iconAnchor: [7, 7] });
                        L.marker([prevValid.lat, prevValid.lng], { icon: originIcon })
                            .bindTooltip(`前日出發 (${normalizedDays[i].day})｜${extractPureSpotName(prevValid)}`, { direction: 'top', offset: [0, -8], className: 'marker-tooltip' })
                            .addTo(markersLayer);
                    }
                    break;
                }
            }
        }
    }

    let renderedItinDayCount = 0, renderedJournalDayCount = 0;

    daysToRender.forEach(dayObj => {
        const showDayInItin = !isWholeItineraryDraft && (isPreviewMode || !dayObj._itinDraft);
        const showDayInJournal = !isWholeJournalDraft && (isPreviewMode || !dayObj._journalDraft);
        if (!showDayInItin && !showDayInJournal) return;

        let journalBannerAdded = false;
        const ensureJournalBanner = () => {
            if (journalBannerAdded) return;
            journalBannerAdded = true;
            renderedJournalDayCount++;
            const banner = document.createElement('div');
            banner.className = 'day-banner';
            banner.innerHTML = `
                <div class="day-banner-header">
                    <div class="day-badge">${escHtml(dayObj.day)}</div>
                    ${dayObj.isFieldTest ? '<span class="field-test-badge">行程實測</span>' : ''}
                    ${(isPreviewMode && dayObj._journalDraft) ? '<span class="draft-preview-badge">📝 遊記草稿</span>' : ''}
                </div>
                <h1>${escHtml(dayObj.dayTitle || dayObj.day)}</h1>`;
            contentDiv.appendChild(banner);
        };

        let dayMins = 0, dayCost = 0;
        const dayCardsHTML = [], spotNames = [];
        let prevVisibleItinCh = null, itinIdxInDay = 0;

        (dayObj.chapters || []).forEach((ch, idxInDay) => {
            const showChInItin = showDayInItin && (isPreviewMode || !ch._itinDraft);
            const showChInJournal = showDayInJournal && (isPreviewMode || !ch._journalDraft);
            if (!showChInItin && !showChInJournal) return;

            const chIndex = currentChaptersList.length;
            const meta = classifyChapterMeta(ch, idxInDay, prevVisibleItinCh || (idxInDay > 0 ? dayObj.chapters[idxInDay - 1] : null));
            ch._pureName = meta.pureName;
            ch._dayKey = dayObj.day;
            ch._categoryLabel = meta.categoryLabel;
            ch._isFoodSpot = meta.isFoodSpot;
            ch._region = ch.dayRegion || dayObj.region || '';
            ch._country = ch.country || dayObj.country || rawItineraryData.country || '';
            currentChaptersList.push(ch);

            if (meta.stampChar === '住') {
                const hotelKey = (ch.lat && ch.lng)
                    ? `${Number(ch.lat).toFixed(4)},${Number(ch.lng).toFixed(4)}`
                    : meta.pureName.replace(/\bcheck-?(in|out)\b/gi, '').trim().toLowerCase();
                uniqueHotels.add(hotelKey);
            } else {
                spotCount++;
            }

            let section = null;
            if (showChInJournal) {
                ensureJournalBanner();
                section = document.createElement('section');
                section.className = `chapter ${chIndex === 0 ? 'active' : ''}`;
                section.id = `section-${ch.id}`;
                section.dataset.index = chIndex;
                section.innerHTML = `
                    <h2>${ch.title}${(isPreviewMode && ch._journalDraft) ? '<span style="font-size:0.75rem;background:#B84A39;color:#fff;padding:2px 8px;border-radius:8px;margin-left:8px;">📝 草稿</span>' : ''}</h2>
                    ${buildMediaHTML(ch, chIndex)}
                    <div class="chapter-body">${ch.content || ''}</div>
                    ${buildAffiliateHTML(ch)}`;
                contentDiv.appendChild(section);
            }

            if (showChInItin) {
                spotNames.push(meta.pureName);
                if (meta.transitInfo && itinIdxInDay > 0 && meta.transitInfo.mode !== 'flight') {
                    const segCostTwd = toTwd(meta.transitInfo.cost, ch.transitCurrency);
                    dayMins += meta.transitInfo.mins; dayCost += segCostTwd;
                    dayCardsHTML.push(`
                        <div class="itin-transit-row">
                            <div class="itin-transit-left"><span class="itin-transit-icon">${meta.transitInfo.icon}</span><span>${escHtml(meta.transitInfo.modeName)}｜${escHtml(meta.transitInfo.routeText)}</span></div>
                            <div class="itin-transit-right">${meta.transitInfo.mins} 分 &nbsp; NT$${segCostTwd.toLocaleString()}</div>
                        </div>`);
                }

                const gmapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meta.pureName)}`;
                const infoLinksHTML = buildSpotInfoLinksHTML(ch, meta, { includeTimetable: true });
                const openClass = (JOURNAL_CONFIG.defaultExpandFirstSpot && itinIdxInDay === 0) ? 'open' : '';
                const focusClass = (!JOURNAL_CONFIG.fitMapBoundsOnInit && chIndex === 0) ? 'map-focused' : '';

                dayCardsHTML.push(`
                    <div class="spot-intro-card ${openClass} ${focusClass}"
                         id="itin-card-${escHtml(ch.id)}"
                         data-index="${chIndex}"
                         data-lat="${ch.lat ?? ''}"
                         data-lng="${ch.lng ?? ''}"
                         data-zoom="${ch.zoom || 14}"
                         data-spot-key="${escHtml(normalizeSpotKey(dayObj.day, meta.pureName))}">
                        <div class="spot-card-header" onclick="handleSpotCardHeaderClick(this, ${chIndex});">
                            <div class="spot-header-left">
                                <span class="spot-time-box">${escHtml(meta.timeStr)}</span>
                                <span class="spot-cat-pill">${escHtml(meta.categoryLabel)}</span>
                                <span class="spot-title-text">${escHtml(meta.pureName)}</span>
                                <span class="spot-star-slot" id="spot-star-slot-${chIndex}"></span>
                                <span class="spot-stamp-slot" id="spot-stamp-slot-${chIndex}"></span>
                            </div>
                            <span class="spot-toggle-arrow">▶</span>
                        </div>
                        <div class="spot-card-body">
                            <div class="spot-sub-block intro-block"><div class="spot-sub-title">📘 景點介紹</div><p class="spot-sub-text">${escHtml(meta.introText)}</p></div>
                            <div class="spot-sub-block note-block"><div class="spot-sub-title">⚠️ 注意事項＆攻略</div><p class="spot-sub-text">${escHtml(meta.noteText)}</p></div>
                            <div class="spot-action-pills">
                                <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="spot-pill-btn">🗺️ 地圖導航</a>
                                ${infoLinksHTML}
                                <button type="button" class="spot-pill-btn note-btn" onclick="openSpotNoteEditorByIndex(${chIndex})">📝 隨手記 / ⭐ 評分</button>
                                <button type="button" class="spot-pill-btn stamp-btn" id="spot-stamp-btn-${chIndex}" onclick="openSpotStampModal(${chIndex})">💮 收集景點章</button>
                                ${showChInJournal ? `<button type="button" class="spot-pill-btn loc" onclick="jumpToJournalChapter(${chIndex},'section-${escHtml(ch.id)}')">📖 實拍遊記</button>` : ''}
                            </div>
                            <div class="spot-notes-mount" id="spot-notes-mount-${chIndex}"></div>
                            ${buildAffiliateHTML(ch)}
                        </div>
                    </div>`);
                prevVisibleItinCh = ch;
                itinIdxInDay++;
            }

            if (ch.lat && ch.lng) {
                simpleLatLngs.push([ch.lat, ch.lng]);
                const marker = L.marker([ch.lat, ch.lng], { icon: dotIcon }).addTo(markersLayer);
                marker.bindTooltip(`${dayObj.day}｜${meta.pureName}`, { direction: 'top', offset: [0, -10], className: 'marker-tooltip' });

                marker.on('click', () => {
                    lockScrollObserverBriefly(950);
                    setActiveSpotFocus(chIndex, marker);
                    transitionToChapter(chIndex);
                    if ($('view-journal').classList.contains('active') && section) {
                        const navBottom = document.querySelector('.top-nav')?.getBoundingClientRect().bottom || 0;
                        window.scrollTo({ top: Math.max(0, window.pageYOffset + section.getBoundingClientRect().top - navBottom - 20), behavior: 'smooth' });
                    } else {
                        const card = $(`itin-card-${ch.id}`);
                        if (card) { card.classList.add('open'); card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
                    }
                });

                chapterIndexMarkers.set(chIndex, marker);

                const stamp = L.marker([ch.lat, ch.lng], {
                    icon: L.divIcon({ className: 'stamp-marker', html: `<div class="stamp-box ${meta.stampClass}">${meta.stampChar}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] })
                }).addTo(exploreStampsLayer);
                stamp.bindTooltip(`[${meta.stampChar}] ${meta.pureName}`, { direction: 'top', offset: [0, -12], className: 'marker-tooltip' });
                stamp.on('click', () => marker.fire('click'));
            }
        });

        if (showDayInItin && dayCardsHTML.length) {
            renderedItinDayCount++;
            const hrs = Math.floor(dayMins / 60), mins = dayMins % 60;
            const block = document.createElement('div');
            block.className = 'itinerary-day-block';
            block.innerHTML = `
                <div class="itin-day-header">
                    <h3 class="itin-day-title">${escHtml(dayObj.day)}｜${escHtml(dayObj.itinDayTitle || dayObj.dayTitle || '')}${(isPreviewMode && dayObj._itinDraft) ? ' <span class="draft-preview-badge">📝 行程草稿</span>' : ''}</h3>
                    <div class="itin-day-sub">📅 ${escHtml(dayObj.daySub || spotNames.join(' · '))}</div>
                </div>
                <div class="itin-summary-box">
                    <div class="itin-sum-col"><div class="itin-sum-label">當日區域移動時間</div><div class="itin-sum-val">${hrs > 0 ? `${hrs} 時 ${mins} 分` : `${mins} 分`}</div></div>
                    <div class="itin-sum-col"><div class="itin-sum-label">預估區域交通花費</div><div class="itin-sum-val cost">NT$${dayCost.toLocaleString()}</div></div>
                </div>
                ${dayCardsHTML.join('')}`;
            itinDiv.appendChild(block);
        }
    });

    if (!isWholeItineraryDraft && renderedItinDayCount === 0) {
        const emptyItin = document.createElement('div');
        emptyItin.className = 'draft-empty-box';
        emptyItin.innerHTML = `📅 ${dayKey === 'ALL' ? '尚無公開行程' : `${escHtml(dayKey)} 行程目前隱藏`}（網址加 <code>&preview=1</code> 可預覽）。`;
        itinDiv.appendChild(emptyItin);
    }
    if (!isWholeJournalDraft && renderedJournalDayCount === 0) {
        contentDiv.innerHTML = `<div class="draft-empty-box"><div style="font-size:2rem;margin-bottom:8px;">✍️</div><div style="font-weight:700;color:var(--accent-brown-dark);font-size:1.05rem;margin-bottom:6px;">${dayKey === 'ALL' ? '尚無公開圖文遊記' : `${escHtml(dayKey)} 遊記整理中`}</div><p style="margin:0;font-size:0.9rem;">可先查看「📅 行程安排」，或加 <code>&preview=1</code> 預覽草稿。</p></div>`;
    }

    const visibleDayCount = Math.max(renderedItinDayCount, renderedJournalDayCount);
    $('map-stats-pill').textContent = `${visibleDayCount} 日行跡・${spotCount} 處尋訪・${uniqueHotels.size} 處住宿點`;
    if (simpleLatLngs.length > 1) L.polyline(simpleLatLngs, { color: '#C4A99E', weight: 2, opacity: 0.45, dashArray: '5, 10' }).addTo(baseRouteLayer);

    // 初始地圖視角：若啟用全覽且在行程模式，先縮放至當日／全趟範圍；避免進頁就被觀察器強制飛向第 1 站
    if (currentChaptersList.length) {
        const firstCoord = currentChaptersList.find(c => c.lat && c.lng);
        if (firstCoord) ensureFoxMarkerAt([firstCoord.lat, firstCoord.lng]);

        if (!skipInitialFocus) {
            const isInItinView = !$('view-journal')?.classList.contains('active');
            if (JOURNAL_CONFIG.fitMapBoundsOnInit && isInItinView && simpleLatLngs.length > 1) {
                lockScrollObserverBriefly(700);
                map.fitBounds(L.latLngBounds(simpleLatLngs), { padding: [55, 55], maxZoom: 14, animate: true });
            } else {
                setActiveSpotFocus(0);
                transitionToChapter(0, Boolean(prevDayOriginChapter));
            }
        }
    }

    // 行程安排滾動連動地圖
    if (!isWholeItineraryDraft) {
        itinObserver = new IntersectionObserver(entries => {
            if (isClickScrolling || !$('view-itinerary')?.classList.contains('active')) return;
            for (const e of entries) {
                if (e.isIntersecting) {
                    const idx = parseInt(e.target.dataset.index, 10);
                    if (!isNaN(idx) && idx !== currentActiveIndex) {
                        setActiveSpotFocus(idx);
                        transitionToChapter(idx);
                    }
                    break;
                }
            }
        }, { rootMargin: '-32% 0px -56% 0px', threshold: 0 });
        document.querySelectorAll('.spot-intro-card').forEach(c => itinObserver.observe(c));
    }

    // 圖文遊記滾動連動地圖
    if (!isWholeJournalDraft) {
        observer = new IntersectionObserver(entries => {
            if (isClickScrolling || !$('view-journal')?.classList.contains('active')) return;
            entries.forEach(e => {
                if (e.isIntersecting) {
                    const idx = parseInt(e.target.dataset.index, 10);
                    setActiveSpotFocus(idx);
                    if (!isNaN(idx) && idx !== currentActiveIndex) transitionToChapter(idx);
                }
            });
        }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
        document.querySelectorAll('.chapter').forEach(c => observer.observe(c));
        initVideoAutoplay();
    }

    // 同步渲染站點隨手記與印章
    if (typeof refreshItinerarySpotNotes === 'function') refreshItinerarySpotNotes();
    if (typeof refreshItinerarySpotStamps === 'function') refreshItinerarySpotStamps();
}

/* =====================================================================
   【📡 區塊 I｜資訊情報引擎（出發前 3 天～旅程結束日啟動即時抓取）】
   ===================================================================== */
function getInfoWindowState() {
    const now = new Date();
    if (currentTripEndDate) {
        const endWindow = new Date(`${currentTripEndDate}T23:59:59`);
        if (!isNaN(endWindow) && now > endWindow) return { status: 'ended', openDateStr: '', startWindow: null, endWindow };
    }
    if (currentTripStartDate) {
        const startDay = new Date(`${currentTripStartDate}T00:00:00`);
        if (!isNaN(startDay)) {
            const startWindow = new Date(startDay.getTime() - 3 * 86400000);
            const openDateStr = `${startWindow.getFullYear()}-${String(startWindow.getMonth() + 1).padStart(2, '0')}-${String(startWindow.getDate()).padStart(2, '0')}`;
            const endWindow = currentTripEndDate ? new Date(`${currentTripEndDate}T23:59:59`) : null;
            if (!isPreviewMode && now < startWindow) return { status: 'upcoming', openDateStr, startWindow, endWindow };
            return { status: 'active', openDateStr, startWindow, endWindow };
        }
    }
    return { status: 'active', openDateStr: '', startWindow: null, endWindow: null };
}

function buildRadarGridHTML(dayCoords, getStatus) {
    return dayCoords.map(item => {
        const { text, warn = false } = getStatus(item);
        const wcUrl = `https://weather.com/zh-TW/weather/today/l/${item.lat},${item.lng}`;
        const windyUrl = `https://www.windy.com/${item.lat}/${item.lng}?wind,${item.lat},${item.lng},11`;
        return `
            <div class="radar-cell ${warn ? 'warn' : ''}">
                <a href="${wcUrl}" target="_blank" rel="noopener noreferrer" class="radar-main-link">
                    <div class="radar-day-num">${item.dayCode}・${escHtml(item.locName)}</div>
                    <div class="radar-day-status">${text}</div>
                </a>
                <div class="radar-ext-links">
                    <a href="${wcUrl}" target="_blank" rel="noopener noreferrer" class="radar-ext-a">🌤️ Weather</a>
                    <a href="${windyUrl}" target="_blank" rel="noopener noreferrer" class="radar-ext-a">🌬️ Windy</a>
                </div>
            </div>`;
    }).join('');
}

async function fetchLiveTravelNews(dayCoords, winState) {
    const customKw = Array.isArray(rawItineraryData.newsKeywords) ? rawItineraryData.newsKeywords.filter(Boolean) : [];
    const regionNames = [...new Set(dayCoords.map(d => d.locName).filter(r => r && r !== '主要旅遊'))];
    const cleanTitle = (rawItineraryData.tripTitle || rawJournalData.tripTitle || '').split('｜').pop().trim();
    const queryRaw = customKw.length
        ? customKw.slice(0, 3).join(' OR ')
        : (regionNames.length ? `(${regionNames.slice(0, 3).join(' OR ')}) (旅遊 OR 交通 OR 天氣 OR 入境)` : `${cleanTitle || '旅遊'} 交通 天氣`);

    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(queryRaw)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;
    try {
        const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`);
        const data = await res.json();
        if (data?.status === 'ok' && Array.isArray(data.items)) {
            return data.items
                .filter(item => {
                    if (isPreviewMode || !winState.startWindow || !item.pubDate) return true;
                    const pubTime = new Date(item.pubDate.replace(' ', 'T') + 'Z');
                    return isNaN(pubTime) || (pubTime >= winState.startWindow && (!winState.endWindow || pubTime <= winState.endWindow));
                })
                .slice(0, 8)
                .map(item => {
                    const title = (item.title || '').replace(/\s*-\s*[^-]+$/, '').trim();
                    const matchedRegion = dayCoords.find(d => title.includes(d.locName))?.stdRegion || dayCoords[0]?.stdRegion || '當地快訊';
                    let category = '快訊', urgent = false;
                    if (/雨|颱風|氣象|氣溫|雷暴|熱浪|淹水|大雪/.test(title)) { category = '天氣'; urgent = /警報|暴雨|淹水|停飛|暴雪/.test(title); }
                    else if (/捷運|地鐵|火車|列車|航班|機場|塞車|新幹線|MRT|KTM|ETS|Grab/i.test(title)) { category = '交通'; urgent = /停駛|延誤|故障|中斷|取消/.test(title); }
                    else if (/地震|災害|警告|治安|詐騙|入境|簽證|MDAC/i.test(title)) { category = '防災'; urgent = true; }
                    return {
                        id: `rss-${hashId(title)}`,
                        category, region: matchedRegion, urgent,
                        tag: item.author || '即時快訊', title,
                        desc: `發布：${(item.pubDate || '').slice(0, 16)}（點擊查看全文）`,
                        link: item.link || ''
                    };
                });
        }
    } catch {}
    return [];
}

async function refreshInfoStation(isManualClick = false) {
    const winState = getInfoWindowState();
    const refreshBtn = $('btn-refresh-info'), liveDot = $('info-live-dot');
    const mainTitle = rawItineraryData.tripTitle || rawJournalData.tripTitle || '旅途';
    $('info-trip-code').textContent = `${tripId.toUpperCase()} ・ 旅の速報`;
    $('info-station-title').textContent = `${mainTitle.split('｜').pop().trim()}情報手帳`;

    const dayCoords = normalizedDays.map((d, idx) => {
        const valid = (d.chapters || []).filter(c => c.lat && c.lng && !(c.lat < 25.5 && c.lat > 21.5 && c.lng > 119.5 && c.lng < 122.5));
        const picked = valid[Math.floor(valid.length / 2)] || d.chapters?.[0] || { lat: 3.1390, lng: 101.6869 };
        const stdRegion = d.region || d.dayTitle || d.day;
        const locName = stdRegion.replace(/地區/g, '').split(/[・｜|]/).pop().trim() || d.day;
        return { dayKey: d.day, dayCode: `D${String(idx + 1).padStart(2, '0')}`, stdRegion, locName, lat: Number(picked.lat).toFixed(3), lng: Number(picked.lng).toFixed(3) };
    });

    const staticNews = Array.isArray(rawItineraryData.urgentNews) ? rawItineraryData.urgentNews : [];

    if (winState.status === 'upcoming' || winState.status === 'ended') {
        const isUp = winState.status === 'upcoming';
        liveDot.classList.add('ended');
        liveDot.style.background = isUp ? '#D69E2E' : '';
        $('info-conn-label').textContent = isUp ? '行前待命' : '歷史封存';
        $('info-update-time').textContent = isUp ? `出發前 3 天（${winState.openDateStr}）自動開啟` : `已於 ${currentTripEndDate} 結束封存`;
        refreshBtn.textContent = isUp ? '⏳ 尚未開放' : '🏁 已封存';
        refreshBtn.disabled = true;
        $('clip-archive-badge').textContent = isUp ? `⏳ 預計 ${winState.openDateStr} 啟用` : `🔒 已於 ${currentTripEndDate} 封存`;

        const lead = isUp
            ? `<li><span>⏳</span><div><strong>【行前待命中】</strong>即時氣象與快訊將於出發前 3 天（<strong>${winState.openDateStr}</strong>）自動連線。</div></li>`
            : `<li><span>🏁</span><div><strong>【旅程已封存】</strong>即時連線已於 ${currentTripEndDate} 停止，下方保留當時累積剪報。</div></li>`;
        $('info-quick-five').innerHTML = [
            lead,
            ...staticNews.slice(0, 4).map(n => `<li><span>📌</span><div><strong>${escHtml(n.title)}：</strong>${escHtml(n.desc)}</div></li>`)
        ].join('');

        $('info-radar-grid').innerHTML = buildRadarGridHTML(dayCoords, () => ({
            text: isUp ? `⏳ ${winState.openDateStr} 開放` : '🏁 歷史封存'
        }));
        updateAndRenderCumulativeClippings(dayCoords, [], winState);
        return;
    }

    liveDot.classList.remove('ended'); liveDot.style.background = '';
    $('info-conn-label').textContent = isPreviewMode ? '預覽連線' : '即時連線';
    if (isManualClick) {
        refreshBtn.disabled = true;
        refreshBtn.textContent = '↻ 更新中…';
    } else {
        refreshBtn.disabled = false;
    }

    let timeStr = '';
    try { timeStr = new Intl.DateTimeFormat('zh-TW', { timeZone: currentTripTimezone, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); }
    catch { timeStr = new Date().toTimeString().slice(0, 5); }
    $('info-update-time').textContent = `更新：當地時間 ${timeStr}`;
    $('clip-archive-badge').textContent = '🟢 即時累積中';

    try {
        const [, liveNews] = await Promise.all([
            Promise.all(dayCoords.map(async item => {
                try {
                    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${item.lat}&longitude=${item.lng}&current=temperature_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`);
                    const w = await res.json();
                    if (w?.current) {
                        liveWeatherByDay[item.dayCode] = {
                            ...item,
                            maxT: Math.round(w.daily?.temperature_2m_max?.[0] ?? w.current.temperature_2m),
                            minT: Math.round(w.daily?.temperature_2m_min?.[0] ?? w.current.temperature_2m - 4),
                            rainProb: w.daily?.precipitation_probability_max?.[0] ?? 10,
                            wind: Math.round(w.current.wind_speed_10m || 8)
                        };
                        return;
                    }
                } catch {}
                liveWeatherByDay[item.dayCode] = { ...item, maxT: 26, minT: 20, rainProb: 20, wind: 10 };
            })),
            fetchLiveTravelNews(dayCoords, winState)
        ]);

        const d1W = liveWeatherByDay['D01'] || { locName: '首站', maxT: 26, minT: 20, rainProb: 20, wind: 10 };
        const d2W = liveWeatherByDay['D02'] || d1W;
        const quickList = [
            `<li><span>☀️</span><div><strong>【${escHtml(d1W.locName)} D01 氣象】</strong>${d1W.maxT}~${d1W.minT}°C，降雨 ${d1W.rainProb}%，風速 ${d1W.wind} km/h。</div></li>`,
            `<li><span>🌬️</span><div><strong>【${escHtml(d2W.locName)} D02 氣象】</strong>${d2W.maxT}~${d2W.minT}°C，風速 ${d2W.wind} km/h。</div></li>`
        ];
        [...staticNews, ...liveNews].slice(0, 3).forEach(n => {
            const tHtml = n.link ? `<a href="${escHtml(n.link)}" target="_blank" rel="noopener noreferrer" style="color:inherit;">${escHtml(n.title)} ↗</a>` : escHtml(n.title);
            quickList.push(`<li><span>🚨</span><div><strong>${tHtml}：</strong>${escHtml(n.desc)}</div></li>`);
        });
        $('info-quick-five').innerHTML = quickList.join('');

        $('info-radar-grid').innerHTML = buildRadarGridHTML(dayCoords, item => {
            const w = liveWeatherByDay[item.dayCode] || { maxT: 26, minT: 20, rainProb: 20, wind: 10 };
            const warn = w.wind >= 20 || w.rainProb >= 60 || w.minT <= 0;
            return { text: `${warn ? '⚠️' : '☀️'} ${w.maxT}~${w.minT}°C｜風速 ${w.wind}km/h`, warn };
        });

        updateAndRenderCumulativeClippings(dayCoords, liveNews, winState);
        if (isManualClick) {
            refreshBtn.textContent = '✔ 已更新';
            setTimeout(() => { refreshBtn.textContent = '↻ 重新整理'; }, 1800);
        }
    } finally {
        refreshBtn.disabled = false;
    }
}

function updateAndRenderCumulativeClippings(dayCoords, liveNews, winState) {
    const storageKey = `flaneur_clippings_archive_v5_${tripId}`;
    const staticNews = Array.isArray(rawItineraryData.urgentNews) ? rawItineraryData.urgentNews : [];
    let archive = [];

    if (winState.status === 'upcoming') {
        archive = [...staticNews];
    } else {
        try { archive = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch {}
        const existingIds = new Set(archive.map(i => i.id));
        const addUnique = (items, toFront = false) => items.forEach(it => {
            if (it?.id && !existingIds.has(it.id)) { toFront ? archive.unshift(it) : archive.push(it); existingIds.add(it.id); }
        });
        addUnique(staticNews, false);
        if (winState.status === 'active') {
            addUnique(liveNews || [], true);
            addUnique(dayCoords.map(item => {
                const w = liveWeatherByDay[item.dayCode]; if (!w) return null;
                const isSevere = w.wind >= 18 || w.rainProb >= 60 || w.minT <= 0;
                return {
                    id: `weather-${item.stdRegion}-${w.maxT}-${w.minT}`,
                    category: '天氣', region: item.stdRegion, urgent: isSevere, tag: `${item.dayCode} 即時氣象`,
                    title: `【${item.stdRegion}氣象】${w.maxT}~${w.minT}°C・降雨 ${w.rainProb}%・風速 ${w.wind} km/h`,
                    desc: isSevere ? '⚠️ 陣風、高降雨或低溫，請留意戶外與交通變動。' : `${item.stdRegion} 氣候穩定，適合按計畫漫遊。`
                };
            }).filter(Boolean), false);
            if (!isPreviewMode) try { localStorage.setItem(storageKey, JSON.stringify(archive.slice(0, 40))); } catch {}
        }
    }

    allInfoClippings = archive;
    const regions = new Set([...normalizedDays.map(d => d.region), ...archive.map(i => i.region)].filter(Boolean));
    $('clip-region-select').innerHTML = '<option value="ALL">全部地區</option>' + [...regions].map(r => `<option value="${escHtml(r)}">${escHtml(r)}</option>`).join('');
    filterInfoClippings();
}

function filterInfoClippings() {
    const reg = $('clip-region-select').value;
    const kw = ($('clip-search-input').value || '').trim().toLowerCase();
    const filtered = allInfoClippings.filter(i =>
        (currentClipCategory === 'ALL' || i.category === currentClipCategory) &&
        (reg === 'ALL' || i.region === reg) &&
        (!kw || i.title.toLowerCase().includes(kw) || i.desc.toLowerCase().includes(kw))
    );
    $('info-clippings-list').innerHTML = filtered.length
        ? filtered.map(i => `
            <div class="clip-item ${i.urgent ? 'urgent' : ''}">
                <div class="clip-item-top">
                    <span>${i.urgent ? '<span class="clip-urgent-badge">🚨 緊急注意</span> ' : ''}📌 ${escHtml(i.category)} ｜ <strong>${escHtml(i.region)}</strong></span>
                    <span>${escHtml(i.tag || '')}</span>
                </div>
                <div class="clip-item-title">${i.link ? `<a href="${escHtml(i.link)}" target="_blank" rel="noopener noreferrer">${escHtml(i.title)} ↗</a>` : escHtml(i.title)}</div>
                <div class="clip-item-desc">${escHtml(i.desc)}</div>
            </div>`).join('')
        : '<div style="text-align:center;padding:24px;color:#718096;font-size:0.88rem;">尚無符合條件的快訊剪報</div>';
}

/* =====================================================================
   【🎫 區塊 J｜票券蒐集：住宿憑證、交通時刻、美食紀錄（靜態渲染）】
   ===================================================================== */
const toggleAllTicketsInPanel = (panelId, expand) => $(panelId)?.querySelectorAll('.collapsible-ticket-card').forEach(c => c.classList.toggle('open', expand));

function renderPackStaticViews() {
    const transportTickets = [], rawHotels = [], transits = [], foods = [], autoExpenses = [];
    totalTripSpotCount = 0;

    (rawItineraryData.hotelVouchers || []).forEach((hv, idx) => {
        const name = (hv.hotelName || '').trim();
        rawHotels.push({
            key: name.split('(')[0].trim(), officialName: name,
            dayStart: hv.checkIn || `Day 0${idx + 1}`, dayEnd: hv.checkOut || '',
            nights: Number(hv.nights) || 1, bookingId: hv.bookingId || `HTL-0${idx + 1}`,
            roomType: hv.roomType || '標準雙人房', mealPlan: hv.mealPlan || '依訂單方案', address: hv.address || '',
            affHtml: buildAffiliateHTML(hv)
        });
    });

    normalizedDays.forEach(dayObj => (dayObj.chapters || []).forEach((ch, cIdx) => {
        totalTripSpotCount++;
        const meta = classifyChapterMeta(ch, cIdx, cIdx > 0 ? dayObj.chapters[cIdx - 1] : null);

        if (meta.stampChar === '驛' || /機場|Skyliner|新幹線|ETS|纜車|遊船|劇場|敘宴|狐狸村|動物園|鐵塔|旋轉塔|特展|鴨子船/i.test(meta.pureName)) {
            // 優先以交通模式判定航班，避免機場接送專車被誤標為「飛」
            const isFlight = meta.transitInfo?.mode === 'flight'
                || /航班|班機|航空|AirAsia|亞航|中華航空|長榮|星宇|CI\d+|AK\d+/i.test(`${meta.pureName} ${meta.transitInfo?.seatType || ''}`);
            transportTickets.push({
                day: dayObj.day,
                type: isFlight ? 'flight' : (meta.stampChar === '驛' ? 'transit' : 'spot'),
                leftLabel: isFlight ? '飛' : (meta.stampChar === '驛' ? '座' : '券'),
                title: meta.transitInfo ? meta.transitInfo.routeText : meta.pureName,
                seatType: meta.transitInfo ? meta.transitInfo.seatType : meta.categoryLabel,
                alignedClock: meta.timeStr,
                timeRange: meta.transitInfo ? meta.transitInfo.timeRange : meta.timeStr,
                timetableUrl: meta.transitInfo?.timetableUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meta.pureName)}`,
                timetableLabel: meta.transitInfo?.timetableLabel || '時刻表與官網',
                note: meta.noteText,
                affHtml: buildAffiliateHTML(ch)
            });
        }

        if (meta.transitInfo && (meta.transitInfo.cost > 0 || meta.transitInfo.mode !== 'walk')) {
            transits.push({ day: dayObj.day, currency: ch.transitCurrency || currentCurrencyCode, ...meta.transitInfo });
            if (meta.transitInfo.cost > 0) autoExpenses.push({ category: '交通', day: dayObj.day, title: `車資｜${meta.transitInfo.routeText}`, amount: meta.transitInfo.cost, currency: ch.transitCurrency || currentCurrencyCode });
        }

        if (meta.isFoodSpot) {
            foods.push({
                day: dayObj.day, time: meta.timeStr, name: meta.pureName,
                review: meta.foodReview, isCustom: Boolean(ch.foodReview && !ch.foodReview.includes('【AI 美味預覽')),
                policy: meta.foodPolicy,
                infoPillsHtml: buildSpotInfoLinksHTML(ch, meta, { includeTimetable: false }),
                affHtml: buildAffiliateHTML(ch)
            });
        }
    }));

    const srcBaseline = rawItineraryData.expenseItems?.length ? rawItineraryData.expenseItems : autoExpenses;
    baselineExpensesTWD = srcBaseline.map((i, idx) => {
        const itemCur = String(i.currency || currentCurrencyCode || 'TWD').toUpperCase();
        const origAmt = Number(i.amount) || 0;
        const rate = itemCur === 'TWD' ? 1 : (itemCur === currentCurrencyCode ? baselineToTwdRate : (FALLBACK_TWD_RATES[itemCur] || 1));
        return {
            id: `base_${idx}`, isBaseline: true,
            category: i.category || '交通', day: i.day || '', date: '',
            title: i.title || '', payMethod: '行程預估',
            currency: itemCur, originalAmount: origAmt,
            exchangeRate: rate, hasFee: false, twdAmount: Math.round(origAmt * rate), note: ''
        };
    });

    const mergedHotels = [];
    rawHotels.forEach(e => {
        const last = mergedHotels.at(-1);
        if (last && last.key === e.key && (!last.dayEnd || last.dayEnd === e.dayStart)) {
            last.totalNights += e.nights; last.dayEnd = e.dayEnd;
            if (e.bookingId && !last.bookingIds.includes(e.bookingId)) last.bookingIds.push(e.bookingId);
            if (!last.affHtml && e.affHtml) last.affHtml = e.affHtml;
        } else mergedHotels.push({ ...e, totalNights: e.nights, bookingIds: [e.bookingId] });
    });

    // 快取供旅遊小冊使用
    cachedMergedHotels = mergedHotels;
    cachedTransits = transits;

    const findHotelAffHtml = hotelName => {
        const cleanKey = (hotelName || '').split(/[（(〈]/)[0].replace(/飯店|酒店|旅館|溫泉|天然温泉|杜都の湯/g, '').trim();
        if (!cleanKey) return '';
        for (const d of normalizedDays) {
            for (const ch of (d.chapters || [])) {
                const hay = `${ch.title || ''} ${ch.spotName || ''}`;
                if (hay.includes(cleanKey) || (cleanKey.includes('御宿野乃') && hay.includes('御宿野乃')) || (cleanKey.includes('APA') && hay.includes('APA'))) {
                    const html = buildAffiliateHTML(ch);
                    if (html) return html;
                }
            }
        }
        return '';
    };

    // 1. 票券住宿
    $('pack-vouchers').innerHTML = `
        <div class="pack-toolbar">
            <span>💡 點擊展開憑證（連住已合併）：</span>
            <div><button type="button" class="pack-toggle-all-btn" onclick="toggleAllTicketsInPanel('pack-vouchers',true)">全部展開</button> <button type="button" class="pack-toggle-all-btn" onclick="toggleAllTicketsInPanel('pack-vouchers',false)">全部收合</button></div>
        </div>
        <h4 style="margin:12px 0 8px;color:var(--accent-brown-dark);font-size:0.92rem;">🏨 住宿憑證（${mergedHotels.length} 間）</h4>
        ${mergedHotels.map(h => `
            <div class="collapsible-ticket-card">
                <div class="ticket-summary-head" onclick="this.parentElement.classList.toggle('open')">
                    <div class="ticket-left-strip hotel"><span style="font-size:0.7rem;opacity:0.85;">${escHtml(h.dayStart)}</span><strong style="font-size:1rem;">宿</strong></div>
                    <div class="ticket-head-main">
                        <div><div class="ticket-head-title">🏨 ${escHtml(h.officialName)}</div><div class="ticket-head-sub">${escHtml(h.dayStart)} ➔ ${escHtml(h.dayEnd)}</div></div>
                        <div class="ticket-head-right"><span class="ticket-time-pill reserved">🌙 ${h.totalNights} 晚</span><span class="ticket-arrow">▶</span></div>
                    </div>
                </div>
                <div class="ticket-detail-body">
                    <div class="hotel-voucher-paper">
                        <div class="hv-top-banner"><span>HOTEL CONFIRMATION VOUCHER</span><span class="hv-stamp-confirmed">✔ CONFIRMED</span></div>
                        <div class="hv-check-grid">
                            <div><div class="hv-check-label">CHECK-IN</div><div class="hv-check-val">${escHtml(h.dayStart)} · 15:00 後</div></div>
                            <div class="hv-nights-pill">共 ${h.totalNights} 晚</div>
                            <div><div class="hv-check-label">CHECK-OUT</div><div class="hv-check-val">${escHtml(h.dayEnd)} · 11:00 前</div></div>
                        </div>
                        <table class="hv-info-table">
                            <tr><th>飯店名稱</th><td><strong>${escHtml(h.officialName)}</strong></td></tr>
                            <tr><th>訂單編號</th><td>${escHtml(h.bookingIds.join(' / '))}</td></tr>
                            <tr><th>預訂房型</th><td>${escHtml(h.roomType)}</td></tr>
                            <tr><th>專案設施</th><td>${escHtml(h.mealPlan)}</td></tr>
                            <tr><th>地址交通</th><td>${escHtml(h.address)}</td></tr>
                        </table>
                        <div class="hv-barcode-bar">
                            <div class="css-barcode"></div>
                            <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.officialName)}" target="_blank" rel="noopener noreferrer" class="timetable-link-btn">🗺️ 開啟地圖 ↗</a>
                        </div>
                    </div>
                    ${h.affHtml || findHotelAffHtml(h.officialName)}
                </div>
            </div>`).join('')}
        <h4 style="margin:20px 0 8px;color:var(--accent-brown-dark);font-size:0.92rem;">✈️ 航班・列車・重要票券（${transportTickets.length} 項）</h4>
        ${transportTickets.map(t => `
            <div class="collapsible-ticket-card">
                <div class="ticket-summary-head" onclick="this.parentElement.classList.toggle('open')">
                    <div class="ticket-left-strip ${t.type}"><span style="font-size:0.7rem;opacity:0.85;">${escHtml(t.day)}</span><strong style="font-size:1rem;">${t.leftLabel}</strong></div>
                    <div class="ticket-head-main">
                        <div><div class="ticket-head-title">${escHtml(t.title)}</div><div class="ticket-head-sub">${escHtml(t.seatType)}</div></div>
                        <div class="ticket-head-right"><span class="ticket-time-pill">${escHtml(t.alignedClock)}</span><span class="ticket-arrow">▶</span></div>
                    </div>
                </div>
                <div class="ticket-detail-body">
                    <div style="font-size:0.86rem;line-height:1.65;margin-bottom:10px;">
                        <div><strong>🕒 班次時刻：</strong>${escHtml(t.timeRange)}</div>
                        <div><strong>💺 席次票種：</strong>${escHtml(t.seatType)}</div>
                        ${t.note ? `<div style="margin-top:6px;padding:8px 12px;background:#FFF9F2;border-left:3px solid #D97724;border-radius:6px;white-space:pre-line;"><strong>⚠️ 注意事項：</strong>\n${escHtml(t.note)}</div>` : ''}
                    </div>
                    <div style="display:flex;justify-content:flex-end;"><a href="${escHtml(t.timetableUrl)}" target="_blank" rel="noopener noreferrer" class="timetable-link-btn">🕒 ${escHtml(t.timetableLabel)} ↗</a></div>
                    ${t.affHtml || ''}
                </div>
            </div>`).join('')}`;

    // 2. 交通時刻
    $('pack-transit').innerHTML = `
        <div class="pack-toolbar">
            <span>點擊展開動線與時刻表：</span>
            <div><button type="button" class="pack-toggle-all-btn" onclick="toggleAllTicketsInPanel('pack-transit',true)">全部展開</button> <button type="button" class="pack-toggle-all-btn" onclick="toggleAllTicketsInPanel('pack-transit',false)">全部收合</button></div>
        </div>
        ${transits.map(t => `
            <div class="collapsible-ticket-card">
                <div class="ticket-summary-head" onclick="this.parentElement.classList.toggle('open')">
                    <div class="ticket-left-strip transit"><span style="font-size:0.7rem;">${escHtml(t.day)}</span><strong style="font-size:1.1rem;">${t.icon}</strong></div>
                    <div class="ticket-head-main">
                        <div><div class="ticket-head-title">${escHtml(t.routeText)}</div><div class="ticket-head-sub">${escHtml(t.modeName)} ・ ${escHtml(t.seatType)}</div></div>
                        <div class="ticket-head-right"><span class="ticket-time-pill">${escHtml(t.alignedClock)}（約 ${t.mins}分）</span><span class="ticket-arrow">▶</span></div>
                    </div>
                </div>
                <div class="ticket-detail-body">
                    <div style="font-size:0.86rem;line-height:1.65;margin-bottom:10px;">
                        <div><strong>📍 動線：</strong>${escHtml(t.routeText)}</div>
                        <div><strong>🕒 時刻：</strong>${escHtml(t.timeRange)}</div>
                        <div><strong>💰 預估車資：</strong>NT$${toTwd(t.cost, t.currency).toLocaleString()}</div>
                    </div>
                    <div style="display:flex;justify-content:flex-end;"><a href="${escHtml(t.timetableUrl)}" target="_blank" rel="noopener noreferrer" class="timetable-link-btn">🕒 ${escHtml(t.timetableLabel)} ↗</a></div>
                </div>
            </div>`).join('')}`;

    // 3. 美食紀錄（依 JOURNAL_CONFIG.defaultExpandFoodCount 控制預設展開筆數，並同步情報按鈕）
    $('pack-food').innerHTML = `
        <div class="pack-toolbar">
            <span>旅途美食清單（${foods.length} 家）：</span>
            <div><button type="button" class="pack-toggle-all-btn" onclick="toggleAllTicketsInPanel('pack-food',true)">全部展開</button> <button type="button" class="pack-toggle-all-btn" onclick="toggleAllTicketsInPanel('pack-food',false)">全部收合</button></div>
        </div>
        ${foods.map((f, i) => `
            <div class="collapsible-ticket-card ${i < JOURNAL_CONFIG.defaultExpandFoodCount ? 'open' : ''}">
                <div class="ticket-summary-head" onclick="this.parentElement.classList.toggle('open')">
                    <div class="ticket-left-strip spot"><span style="font-size:0.7rem;">${escHtml(f.day)}</span><strong style="font-size:0.95rem;">#${i + 1}</strong></div>
                    <div class="ticket-head-main">
                        <div><div class="ticket-head-title">🍱 ${escHtml(f.name)}</div><div class="ticket-head-sub">預計時段：${escHtml(f.time)}</div></div>
                        <div class="ticket-head-right"><span class="ticket-time-pill">${f.isCustom ? '✨ 實測更新' : '🤖 AI 預覽'}</span><span class="ticket-arrow">▶</span></div>
                    </div>
                </div>
                <div class="ticket-detail-body">
                    <div class="food-review-box"><div style="font-weight:700;margin-bottom:4px;color:#1E40AF;">📘 美味紀錄</div><div style="white-space:pre-line;">${escHtml(f.review)}</div></div>
                    <div class="food-policy-box"><div style="font-weight:700;margin-bottom:4px;color:#22543D;">⚠️ 用餐 / 預約注意</div><div style="white-space:pre-line;">${escHtml(f.policy)}</div></div>
                    ${f.infoPillsHtml ? `<div class="spot-action-pills food-info-pills">${f.infoPillsHtml}</div>` : ''}
                    ${f.affHtml || ''}
                </div>
            </div>`).join('')}`;

    if (typeof renderBudgetPanel === 'function') renderBudgetPanel();
    if (typeof renderChecklistPanel === 'function') renderChecklistPanel();
    if (typeof renderNotesPanel === 'function') renderNotesPanel();
}
