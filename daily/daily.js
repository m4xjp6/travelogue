/* === 【⚙️ 功能設定】0. 全域常數與 R2 媒體網址 === */
const R2_MEDIA_BASE = 'https://pub-180de6e9b96341e68b7fc31ef30c4a2f.r2.dev';
const TAIWAN_COORDS = [120.9605, 23.6978]; // 起飛點：台灣
const WORLD_ATLAS_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';

const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const LUNAR_DAYS_ZH = [
    '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];

const $ = id => document.getElementById(id);

/* === 1. 狀態管理 === */
let spotsPool = [];
let unlockedCountries = new Set();
let worldLandGeo = null;
const wikiImageCache = new Map();

let todayInfo = null;   // { year, doy, totalDays }
let currentDoy = 1;
let viewMode = 'today'; // 'today' | 'history' | 'random'
let toastTimer = null;

/* === 2. 日期、農曆與經緯度格式化工具 === */
function isLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
}

function getTodayTaipeiInfo() {
    let y, m, d;
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date());
        y = Number(parts.find(p => p.type === 'year')?.value);
        m = Number(parts.find(p => p.type === 'month')?.value);
        d = Number(parts.find(p => p.type === 'day')?.value);
    } catch {
        const now = new Date();
        y = now.getFullYear();
        m = now.getMonth() + 1;
        d = now.getDate();
    }
    const utcStart = Date.UTC(y, 0, 1);
    const utcNow = Date.UTC(y, m - 1, d);
    const doy = Math.floor((utcNow - utcStart) / 86400000) + 1;
    return { year: y, month: m, day: d, doy, totalDays: isLeapYear(y) ? 366 : 365 };
}

function getDateFromDoy(year, doy) {
    return new Date(year, 0, doy, 12, 0, 0);
}

function formatLunarZh(date) {
    try {
        const parts = new Intl.DateTimeFormat('zh-TW-u-ca-chinese', {
            month: 'long', day: 'numeric'
        }).formatToParts(date);
        const monthPart = parts.find(p => p.type === 'month')?.value || '';
        const dayNum = Number(parts.find(p => p.type === 'day')?.value || 0);
        const dayText = LUNAR_DAYS_ZH[dayNum] || (dayNum ? `${dayNum}日` : '');
        if (monthPart && dayText) return `${monthPart}${dayText}`;
    } catch {}
    return `${date.getFullYear()} 年`;
}

function formatCoords(lat, lng) {
    const latDir = lat >= 0 ? 'N' : 'S';
    const lngDir = lng >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

function showToast(msg) {
    const el = $('daily-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

/* === 3. 讀取護照已解鎖國家（有去過自動蓋「✨ 已踏足」郵戳） === */
async function loadUnlockedCountries() {
    const paths = ['collection/passport.json', 'passport/passport.json'];
    for (const p of paths) {
        try {
            const res = await fetch(`${p}?t=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) continue;
            const data = await res.json();
            (data?.countries || []).forEach(c => {
                if (c && c.unlocked !== false && c.name) {
                    unlockedCountries.add(String(c.name).trim().replace(/^臺灣$/, '台灣'));
                }
            });
            break;
        } catch {}
    }
}

/* === 4. 景點照片載入（優先自訂 R2 實拍，其次 Wikipedia 公開高畫質原圖） === */
async function resolveSpotPhoto(spot) {
    const custom = (spot.r2Image || '').trim();
    if (custom) {
        const src = /^https?:\/\//i.test(custom) ? custom : `${R2_MEDIA_BASE}/${custom.replace(/^\/+/, '')}`;
        return { src, credit: 'Flâneur 實拍珍藏' };
    }

    const title = (spot.wikiTitle || '').trim();
    if (!title) return { src: '', credit: '' };
    if (wikiImageCache.has(title)) return wikiImageCache.get(title);

    try {
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
        if (res.ok) {
            const data = await res.json();
            const src = data?.thumbnail?.source?.replace(/\/\d+px-/, '/960px-') || data?.originalimage?.source || '';
            if (src) {
                const result = { src, credit: 'Photo · Wikimedia Commons' };
                wikiImageCache.set(title, result);
                return result;
            }
        }
    } catch {}

    return { src: '', credit: '' };
}

/* === 5. D3 迷你世界地圖 ＋ 台灣起飛虛線航線 === */
async function ensureWorldMapData() {
    if (worldLandGeo || !window.d3 || !window.topojson) return worldLandGeo;
    try {
        const res = await fetch(WORLD_ATLAS_URL);
        if (!res.ok) return null;
        const world = await res.json();
        worldLandGeo = window.topojson.feature(world, world.objects.countries);
    } catch {}
    return worldLandGeo;
}

async function renderWorldMap(spot) {
    const svgEl = $('bp-world-map');
    if (!svgEl || !window.d3) return;
    const land = await ensureWorldMapData();
    const d3 = window.d3;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const width = 360, height = 180;
    const projection = d3.geoNaturalEarth1()
        .scale(63)
        .translate([width / 2, height / 2 + 12]);
    const path = d3.geoPath(projection);

    if (land) {
        svg.append('g')
            .selectAll('path')
            .data(land.features)
            .join('path')
            .attr('class', 'map-land')
            .attr('d', path);
    }

    const dest = [spot.lng, spot.lat];
    const isNearTaiwan = Math.abs(spot.lat - TAIWAN_COORDS[1]) < 3 && Math.abs(spot.lng - TAIWAN_COORDS[0]) < 3;

    if (!isNearTaiwan) {
        const routeGeo = { type: 'LineString', coordinates: [TAIWAN_COORDS, dest] };
        svg.append('path')
            .datum(routeGeo)
            .attr('class', 'map-flight-arc')
            .attr('d', path);

        const originPt = projection(TAIWAN_COORDS);
        if (originPt) {
            svg.append('circle')
                .attr('class', 'map-origin-dot')
                .attr('cx', originPt[0])
                .attr('cy', originPt[1])
                .attr('r', 3);
        }
    }

    const destPt = projection(dest);
    if (destPt) {
        svg.append('circle')
            .attr('class', 'map-dest-halo')
            .attr('cx', destPt[0])
            .attr('cy', destPt[1])
            .attr('r', 6);
        svg.append('circle')
            .attr('class', 'map-dest-dot')
            .attr('cx', destPt[0])
            .attr('cy', destPt[1])
            .attr('r', 4.2);
    }

    $('bp-map-legend').textContent = isNearTaiwan ? `HOME · ${spot.city}` : `TPE ✈ ${spot.city}`;
}

/* === 6. 依日期產生復古條碼紋理 === */
function renderBarcode(seedNum, year) {
    const wrap = $('bp-barcode');
    if (!wrap) return;
    let h = (seedNum * 2654435761 + year) >>> 0;
    const bars = [];
    for (let i = 0; i < 28; i++) {
        h = (h * 1664525 + 1013904223) >>> 0;
        const w = (h % 3 === 0) ? 3 : ((h % 2 === 0) ? 2 : 1);
        bars.push(`<span style="width:${w}px"></span>`);
    }
    wrap.innerHTML = bars.join('');
    $('bp-ticket-code').textContent = `TW-${year}-D${String(seedNum).padStart(3, '0')}`;
}

/* === 7. 主畫面渲染 === */
function getSpotByDoy(doy) {
    if (!spotsPool.length) return null;
    const idx = ((doy - 1) % spotsPool.length + spotsPool.length) % spotsPool.length;
    return spotsPool[idx];
}

async function renderBoardingPass(doy, mode = 'today', withAnim = false) {
    const spot = getSpotByDoy(doy);
    if (!spot) return;

    currentDoy = doy;
    viewMode = mode;

    const card = $('boarding-pass-card');
    if (withAnim && card) {
        card.classList.add('is-flipping');
        await new Promise(r => setTimeout(r, 150));
    }

    const dateObj = getDateFromDoy(todayInfo.year, doy);
    const dayStr = String(doy).padStart(3, '0');

    // 頂部狀態膠囊
    const pill = $('day-counter-pill');
    pill.className = 'day-counter-pill';
    if (mode === 'random') {
        pill.textContent = `DAY ${dayStr} · 隨機航點`;
        pill.classList.add('is-random');
        $('bp-class-label').textContent = 'RANDOM DISCOVERY';
    } else if (mode === 'history') {
        pill.textContent = `DAY ${dayStr} · 歷史回顧`;
        pill.classList.add('is-history');
        $('bp-class-label').textContent = 'ARCHIVE PASS';
    } else {
        pill.textContent = `DAY ${dayStr}`;
        $('bp-class-label').textContent = 'FIRST CLASS';
    }

    $('unlock-progress-note').textContent = `今年已解鎖 ${todayInfo.doy} / ${todayInfo.totalDays} 張登機證`;

    // 日期與農曆
    $('bp-month-en').textContent = MONTHS_EN[dateObj.getMonth()];
    $('bp-day-num').textContent = String(dateObj.getDate()).padStart(2, '0');
    $('bp-lunar-text').textContent = formatLunarZh(dateObj);
    $('bp-weekday-text').textContent = WEEKDAYS_ZH[dateObj.getDay()];

    // 景點文字資訊
    $('bp-spot-strip').textContent = `${spot.country}｜${spot.name}`;
    $('bp-story-text').textContent = spot.story;
    $('bp-full-title').textContent = `${spot.country}${spot.city}・${spot.name}`;
    $('bp-coords').textContent = formatCoords(spot.lat, spot.lng);
    $('bp-meta-row').textContent = `${spot.utc} ｜ 海拔 ${spot.elevation} ｜ ${spot.climate}`;
    $('bp-trivia-text').textContent = spot.trivia;
    $('bp-continent-tag').textContent = `🌍 ${spot.continent}・${spot.country}`;
    $('bp-gmap-link').href = `https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lng}`;

    // 已踏足國家郵戳連動
    const stdCountry = String(spot.country || '').trim().replace(/^臺灣$/, '台灣');
    $('bp-visited-stamp').style.display = unlockedCountries.has(stdCountry) ? 'inline-block' : 'none';

    // 條碼與互動按鈕狀態
    renderBarcode(doy, todayInfo.year);
    updateControlButtons();

    // 世界航線地圖
    renderWorldMap(spot);

    // 載入景點主圖（避免快速連點覆蓋錯圖）
    const photoEl = $('bp-photo');
    const fallbackEl = $('bp-photo-fallback');
    const creditEl = $('bp-photo-credit');
    photoEl.classList.remove('is-loaded');
    fallbackEl.classList.remove('is-hidden');
    $('bp-fallback-text').textContent = `${spot.country}・${spot.name}`;
    creditEl.style.display = 'none';

    const reqDoy = doy;
    resolveSpotPhoto(spot).then(({ src, credit }) => {
        if (currentDoy !== reqDoy || !src) return;
        photoEl.alt = `${spot.country}${spot.city}・${spot.name}`;
        photoEl.onload = () => {
            if (currentDoy !== reqDoy) return;
            photoEl.classList.add('is-loaded');
            fallbackEl.classList.add('is-hidden');
            if (credit) {
                creditEl.textContent = credit;
                creditEl.style.display = 'inline-block';
            }
        };
        photoEl.onerror = () => {
            photoEl.classList.remove('is-loaded');
            fallbackEl.classList.remove('is-hidden');
        };
        photoEl.src = src;
    });

    if (withAnim && card) {
        requestAnimationFrame(() => card.classList.remove('is-flipping'));
    }
}

function updateControlButtons() {
    const isToday = currentDoy === todayInfo.doy;
    $('btn-prev-day').disabled = currentDoy <= 1;
    $('btn-next-day').disabled = isToday;
    $('btn-next-day').title = isToday ? '明天以後的登機證尚未解鎖' : '查看後一天';
    $('btn-back-today').style.display = isToday ? 'none' : 'inline-flex';
}

/* === 8. 互動按鈕與快捷鍵事件 === */
function goToPrevDay() {
    if (currentDoy <= 1) return;
    const next = currentDoy - 1;
    renderBoardingPass(next, next === todayInfo.doy ? 'today' : 'history', true);
}

function goToNextDay() {
    if (currentDoy >= todayInfo.doy) return;
    const next = currentDoy + 1;
    renderBoardingPass(next, next === todayInfo.doy ? 'today' : 'history', true);
}

/* 選項 B：僅從今年已解鎖日期（1 ～ 今日）盲抽，零劇透且不原地連抽 */
function drawRandomUnlockedDay() {
    if (todayInfo.doy <= 1) {
        showToast('✨ 今年才剛啟程！明天解鎖第 2 張後就能開始盲抽航點囉。');
        return;
    }
    let picked = currentDoy;
    for (let i = 0; i < 12 && picked === currentDoy; i++) {
        picked = Math.floor(Math.random() * todayInfo.doy) + 1;
    }
    renderBoardingPass(picked, picked === todayInfo.doy ? 'today' : 'random', true);
}

function returnToToday(scrollTop = false) {
    if (currentDoy !== todayInfo.doy || viewMode !== 'today') {
        renderBoardingPass(todayInfo.doy, 'today', true);
    }
    if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('btn-prev-day')?.addEventListener('click', goToPrevDay);
$('btn-next-day')?.addEventListener('click', goToNextDay);
$('btn-random-day')?.addEventListener('click', drawRandomUnlockedDay);
$('btn-back-today')?.addEventListener('click', () => returnToToday(false));

/* 在首頁點擊 ✈ 首頁或品牌標題：直接切回今日登機證並滑回頂端 */
['home-back-btn', 'home-brand-link'].forEach(id => {
    $(id)?.addEventListener('click', e => {
        e.preventDefault();
        returnToToday(true);
    });
});

document.addEventListener('keydown', e => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') goToPrevDay();
    else if (e.key === 'ArrowRight') goToNextDay();
});

/* === 9. Netlify Identity 登入自動導向後台 === */
if (window.netlifyIdentity) {
    window.netlifyIdentity.on('init', user => {
        if (!user) window.netlifyIdentity.on('login', () => { location.href = 'admin/'; });
    });
    window.netlifyIdentity.on('invite', () => {
        window.netlifyIdentity.open();
        window.netlifyIdentity.on('signup', () => { location.href = 'admin/'; });
    });
}

/* === 10. 初始化啟動 === */
async function initDailyPage() {
    todayInfo = getTodayTaipeiInfo();

    let spotsRes = null;
    let loadErr = '';
    try {
        const [res] = await Promise.all([
            fetch(`./daily/daily-spots.json?t=${Date.now()}`, { cache: 'no-store' }),
            loadUnlockedCountries()
        ]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        spotsRes = await res.json();
    } catch (err) {
        loadErr = err?.message || '網路或 JSON 格式異常';
        console.error('[紙上環遊題庫載入失敗]', err);
    }

    spotsPool = Array.isArray(spotsRes) ? spotsRes : (Array.isArray(spotsRes?.spots) ? spotsRes.spots : []);
    if (!spotsPool.length) {
        $('bp-spot-strip').textContent = '題庫載入失敗';
        $('bp-story-text').textContent = loadErr
            ? `無法讀取 daily/daily-spots.json（${loadErr}），請檢查檔案位置或 JSON 括號格式。`
            : '題庫為空或格式不符，請確認 daily/daily-spots.json 內含 spots 陣列。';
        return;
    }

    renderBoardingPass(todayInfo.doy, 'today', false);
}

initDailyPage();
