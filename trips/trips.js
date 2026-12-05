/* === 【⚙️ 功能設定】0. Cloudflare R2 媒體公開網址（結尾不加斜線） === */
const R2_MEDIA_BASE = 'https://pub-180de6e9b96341e68b7fc31ef30c4a2f.r2.dev';
const $ = id => document.getElementById(id);

function hydrateR2CoverImages() {
    document.querySelectorAll('img[data-r2-src]').forEach(img => {
        const raw = (img.dataset.r2Src || '').trim();
        if (!raw) return;
        img.src = /^https?:\/\//i.test(raw) ? raw : `${R2_MEDIA_BASE}/${raw.replace(/^\/+/, '')}`;
    });
}

/* === 1. 頁內三分頁切換與網址參數同步 === */
function switchMainTab(targetId, shouldScroll = true, syncUrl = true) {
    document.querySelectorAll('.fl-nav-link[data-target]').forEach(b => b.classList.toggle('active', b.dataset.target === targetId));
    document.querySelectorAll('.tab-view-panel').forEach(p => p.classList.toggle('active', p.id === targetId));

    if (syncUrl && history.replaceState) {
        const url = new URL(location.href);
        targetId === 'tab-upcoming' ? url.searchParams.delete('tab') : url.searchParams.set('tab', targetId);
        history.replaceState(null, '', url);
    }
    if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    window.flSyncNavScroll?.(true);
}

document.querySelectorAll('.fl-nav-link[data-target]').forEach(b => {
    b.addEventListener('click', () => switchMainTab(b.dataset.target));
});

document.querySelectorAll('[data-switch-tab]').forEach(b => {
    b.addEventListener('click', () => switchMainTab(b.dataset.switchTab));
});

const initTab = new URLSearchParams(location.search).get('tab');
if (initTab && $(initTab)) switchMainTab(initTab, false, false);

/* === 2. 未來旅程倒數、自動掃描與即時天氣 === */
const DEFAULT_UPCOMING_META = {
    '2027-malaysia-singapore': {
        tripId: '2027-malaysia-singapore',
        tripTitle: '南洋雙星春季漫旅',
        routeTag: '吉隆坡・怡保・馬六甲・新加坡',
        memberTag: '春季漫旅・11天10夜',
        startDate: '2027-04-07',
        endDate: '2027-04-17',
        dateSubTitle: '2027.04.07 (三) — 2027.04.17 (六) ・ 怡保舊街場、又見馬六甲、星耀樟宜',
        timezone: 'Asia/Kuala_Lumpur',
        timezoneLabel: '星馬時間',
        weatherCity: '吉隆坡',
        lat: 3.1390,
        lng: 101.6869,
        vehicleTag: 'ETS 電動列車・跨國包車慢旅',
        memoHtml: '• <strong>入境必辦：</strong>馬來西亞 MDAC 與新加坡 SG Arrival Card（均須於抵達前 3 天內線上申報）。<br>• <strong>重點體驗：</strong>怡保舊街場白咖啡與壁畫、皇家雪蘭莪錫碗工坊、又見馬六甲劇場、濱海灣花園與星耀樟宜。'
    }
};

let activeUpcomingTrip = { ...DEFAULT_UPCOMING_META['2027-malaysia-singapore'] };
let upcomingTripsPool = [];
let weatherModeIdx = 0;
let liveWeather = { mode: 'sunny', temp: 29, desc: '晴時多雲' };

const WEATHER_MODES = [
    { key: 'LIVE', label: '即時天氣' },
    { key: 'rainy', label: '🌧️ 下雨預覽', temp: 26 },
    { key: 'sunny', label: '☀️ 晴朗預覽', temp: 30 },
    { key: 'snowy', label: '❄️ 飄雪預覽', temp: -3 },
    { key: 'night', label: '🌙 夜空預覽', temp: 25 }
];

async function discoverAllItineraryTrips() {
    const tripIds = new Set(Object.keys(DEFAULT_UPCOMING_META));
    document.querySelectorAll('.trip-card[data-trip-id]').forEach(el => tripIds.add(el.dataset.tripId));

    if (location.hostname.endsWith('github.io')) {
        try {
            const owner = location.hostname.split('.')[0];
            const firstSeg = location.pathname.split('/').filter(Boolean)[0];
            const repo = (firstSeg && firstSeg !== 'trips') ? firstSeg : `${owner}.github.io`;
            const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/itinerary`);
            if (res.ok) (await res.json()).forEach(f => f.name?.endsWith('.json') && tripIds.add(f.name.replace('.json', '')));
        } catch {}
    }

    const now = new Date();
    const list = [];

    for (const id of tripIds) {
        let itin = null;
        try {
            const res = await fetch(`../itinerary/${id}.json?t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) itin = await res.json();
        } catch {}

        if (itin?.isDraft === true || itin?.hidden === true) continue;

        const card = document.querySelector(`.trip-card[data-trip-id="${id}"]`);
        const fb = DEFAULT_UPCOMING_META[id] || {};
        const startDate = itin?.startDate || card?.dataset.start || fb.startDate;
        const endDate = itin?.endDate || card?.dataset.end || fb.endDate || startDate;
        if (!startDate || now > new Date(`${endDate}T23:59:59+08:00`)) continue;

        const allSpots = (itin?.days || []).flatMap(d => d.spots || []).filter(s => s.lat && s.lng);
        const isTaiwan = s => s.lat >= 21.5 && s.lat <= 25.5 && s.lng >= 119.5 && s.lng <= 122.5;
        const destSpot = allSpots.find(s => !isTaiwan(s) && s.transport !== 'flight') || allSpots.find(s => !isTaiwan(s)) || allSpots[0];
        const regions = itin?.days ? [...new Set(itin.days.map(d => (d.region || '').replace('地區', '')).filter(Boolean))] : [];
        const daysCount = itin?.days?.length || 11;

        list.push({
            tripId: id,
            tripTitle: (itin?.tripTitle || fb.tripTitle || id).split('｜').pop().trim(),
            routeTag: itin?.routeTag || (regions.length ? regions.join('・') : fb.routeTag || '精彩慢旅'),
            memberTag: itin?.memberTag || fb.memberTag || `${daysCount}天${Math.max(1, daysCount - 1)}夜`,
            startDate,
            endDate,
            dateSubTitle: itin?.dateSubTitle || fb.dateSubTitle || `${startDate.replace(/-/g, '.')} — ${endDate.replace(/-/g, '.')}`,
            timezone: itin?.timezone || fb.timezone || 'Asia/Tokyo',
            timezoneLabel: itin?.timezoneLabel || fb.timezoneLabel || '當地時間',
            weatherCity: itin?.weatherCity || regions[0] || fb.weatherCity || '目的地',
            lat: itin?.weatherLat || destSpot?.lat || fb.lat || 3.1390,
            lng: itin?.weatherLng || destSpot?.lng || fb.lng || 101.6869,
            vehicleTag: itin?.vehicleTag || fb.vehicleTag || '專屬行程規劃',
            memoHtml: itin?.memoHtml || fb.memoHtml || '• 點擊下方按鈕進入「行程安排」查看路線、憑證與花費。'
        });
    }

    upcomingTripsPool = list.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
    if (upcomingTripsPool.length) activeUpcomingTrip = upcomingTripsPool[0];

    const switcher = $('upcoming-trip-switcher');
    if (upcomingTripsPool.length > 1) {
        switcher.style.display = 'inline-block';
        switcher.innerHTML = upcomingTripsPool.map((t, i) => `<option value="${i}">切換：${t.tripTitle}</option>`).join('');
        switcher.onchange = () => { activeUpcomingTrip = upcomingTripsPool[Number(switcher.value)]; renderActiveUpcomingTrip(); };
    } else {
        switcher.style.display = 'none';
    }
    renderActiveUpcomingTrip();
}

function applyIllustrationWeather(mode, city, temp, desc, isPreview = false) {
    $('up-weather-stage').className = `upcoming-illustration weather-${mode}`;
    $('svg-sun-group').style.display = (mode === 'sunny' || mode === 'cloudy') ? 'block' : 'none';
    $('svg-moon-group').style.display = mode === 'night' ? 'block' : 'none';
    $('svg-rain-extras').style.display = mode === 'rainy' ? 'block' : 'none';
    $('svg-snow-extras').style.display = mode === 'snowy' ? 'block' : 'none';

    $('cloud-path-1').setAttribute('fill', mode === 'rainy' ? '#98A6B3' : '#FFFFFF');
    $('cloud-path-2').setAttribute('fill', mode === 'rainy' ? '#8796A5' : '#FFFFFF');
    $('svg-clouds-group').setAttribute('opacity', mode === 'night' ? '0.2' : (mode === 'sunny' ? '0.55' : '0.92'));
    $('svg-hill').setAttribute('fill', mode === 'snowy' ? '#FFFFFF' : '#D8E2D5');
    $('svg-tower-lights').setAttribute('opacity', (mode === 'night' || mode === 'rainy') ? '0.95' : '0.35');
    $('svg-headlight').setAttribute('opacity', (mode === 'night' || mode === 'rainy') ? '0.7' : '0');

    const particles = $('weather-particles');
    particles.innerHTML = '';
    const count = { rainy: 24, snowy: 22, night: 16 }[mode] || 0;
    for (let i = 0; i < count; i++) {
        const el = document.createElement('div');
        el.style.left = `${Math.random() * 96}%`;
        if (mode === 'rainy') {
            el.className = 'raindrop';
            el.style.animationDuration = `${0.65 + Math.random() * 0.4}s`;
            el.style.animationDelay = `${Math.random() * 1.2}s`;
        } else if (mode === 'snowy') {
            el.className = 'snowflake';
            el.style.width = el.style.height = `${4 + Math.random() * 4}px`;
            el.style.animationDuration = `${2.2 + Math.random() * 1.5}s`;
            el.style.animationDelay = `${Math.random() * 2}s`;
        } else {
            el.className = 'star-dot';
            el.style.width = el.style.height = `${2 + Math.random() * 2.5}px`;
            el.style.top = `${8 + Math.random() * 55}%`;
            el.style.animationDuration = `${1.2 + Math.random() * 1.4}s`;
        }
        particles.appendChild(el);
    }

    const icons = { sunny: '☀️', cloudy: '⛅', rainy: '🌧️', snowy: '❄️', night: '🌙' };
    $('live-weather-pill').textContent = isPreview ? `${desc}（點擊切換）` : `${icons[mode] || '☀️'} ${city}：${temp}°C ${desc}`;
}

async function fetchDestinationLiveWeather() {
    const { lat, lng, weatherCity } = activeUpcomingTrip;
    try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,is_day&timezone=auto`);
        const { current } = await res.json();
        if (!current) throw new Error();
        const temp = Math.round(current.temperature_2m);
        const code = current.weather_code;
        let mode = 'sunny', desc = '晴時多雲';
        if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code)) { mode = 'rainy'; desc = code >= 95 ? '雷陣雨' : '降雨中'; }
        else if ([71, 73, 75, 77, 85, 86].includes(code)) { mode = 'snowy'; desc = '降雪中'; }
        else if (current.is_day !== 1) { mode = 'night'; desc = '星夜微風'; }
        else if ([2, 3, 45, 48].includes(code)) { mode = 'cloudy'; desc = '多雲微風'; }
        liveWeather = { mode, temp, desc };
        applyIllustrationWeather(mode, weatherCity, temp, desc);
    } catch {
        applyIllustrationWeather('sunny', weatherCity, 29, '晴時多雲');
    }
}

function renderActiveUpcomingTrip() {
    const t = activeUpcomingTrip;
    weatherModeIdx = 0;
    $('up-title').textContent = t.tripTitle;
    $('up-route-tag').textContent = t.routeTag;
    $('up-member-tag').textContent = t.memberTag;
    $('up-date-text').textContent = t.dateSubTitle;
    $('up-vehicle-tag').textContent = t.vehicleTag;
    $('up-memo-list').innerHTML = t.memoHtml;
    $('up-link-btn').href = `../journal/?trip=${t.tripId}&view=itinerary`;
    if ($('ongoing-next-name')) $('ongoing-next-name').textContent = t.tripTitle;
    if ($('ongoing-next-date')) $('ongoing-next-date').textContent = t.startDate.replace(/-/g, '/');
    fetchDestinationLiveWeather();
    updateClockAndCountdown();
}

function updateClockAndCountdown() {
    const now = new Date();
    const t = activeUpcomingTrip;
    try {
        const timeStr = new Intl.DateTimeFormat('zh-TW', {
            timeZone: t.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
        }).format(now);
        $('dest-clock').textContent = `🕒 ${t.timezoneLabel} ${timeStr}`;
    } catch {}

    const depTime = new Date(`${t.startDate}T08:00:00+08:00`);
    const retTime = new Date(`${t.endDate}T23:59:59+08:00`);
    const diffMs = depTime - now;

    if (diffMs > 0) {
        const s = Math.floor(diffMs / 1000), d = Math.floor(s / 86400);
        $('cd-days').textContent = String(d).padStart(2, '0');
        $('cd-hours').textContent = String(Math.floor((s % 86400) / 3600)).padStart(2, '0');
        $('cd-mins').textContent = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
        $('cd-secs').textContent = String(s % 60).padStart(2, '0');
        $('up-status-badge').textContent = `距離出發還有 ${d} 天`;
        $('up-note-text').textContent = `距離展開 ${t.tripTitle}（${t.startDate.replace(/-/g, '/')} 出發）倒數中`;
    } else if (now <= retTime) {
        const curDay = Math.floor((now - depTime) / 86400000) + 1;
        const dayStr = String(curDay).padStart(2, '0');
        $('cd-days').textContent = `D${curDay}`;
        $('cd-hours').textContent = '旅';
        $('cd-mins').textContent = '途';
        $('cd-secs').textContent = '中';
        $('up-status-badge').textContent = `🚃 旅途連載・Day ${dayStr}`;
        $('up-note-text').textContent = `正在享受 ${t.tripTitle}！`;

        if ($('ongoing-empty')) {
            $('ongoing-container').innerHTML = `
                <div class="upcoming-container">
                    <div class="upcoming-main-card">
                        <div class="upcoming-body">
                            <div class="upcoming-tags">
                                <span class="up-tag">🚃 旅途進行中・Day ${dayStr}</span>
                                <span class="up-tag members">${t.routeTag}</span>
                            </div>
                            <h3 class="upcoming-title">${t.tripTitle}</h3>
                            <p class="upcoming-subtitle">${t.dateSubTitle}</p>
                            <div class="empty-actions is-left">
                                <a href="../journal/?trip=${t.tripId}&view=itinerary" class="upcoming-action-btn">📅 開啟今日行程</a>
                                <a href="../journal/?trip=${t.tripId}&view=info" class="upcoming-action-btn">📡 查看即時情報</a>
                            </div>
                        </div>
                    </div>
                </div>`;
        }
    }
}

$('live-weather-pill').addEventListener('click', () => {
    weatherModeIdx = (weatherModeIdx + 1) % WEATHER_MODES.length;
    const picked = WEATHER_MODES[weatherModeIdx];
    picked.key === 'LIVE'
        ? applyIllustrationWeather(liveWeather.mode, activeUpcomingTrip.weatherCity, liveWeather.temp, liveWeather.desc)
        : applyIllustrationWeather(picked.key, activeUpcomingTrip.weatherCity, picked.temp, picked.label, true);
});

/* === 3. 歸檔書櫃篩選與 ../data/*.json 的 isDraft 連動 === */
const continentBtns = document.querySelectorAll('#continent-filters .filter-btn');
const countryBtns = document.querySelectorAll('#country-filters .country-btn');
const allCards = Array.from(document.querySelectorAll('.trip-card'));
let currentContinent = 'ALL', currentCountry = null;

const today = new Date();
allCards.forEach(c => {
    if (c.dataset.start && new Date(`${c.dataset.start}T00:00:00`) > today) c.dataset.status = 'draft';
});

function rebuildPublishedState() {
    const activeCountries = new Set();
    allCards.filter(c => c.dataset.status !== 'draft').forEach(c => {
        (c.dataset.country || '').split(',').map(s => s.trim()).filter(Boolean).forEach(x => activeCountries.add(x));
    });

    if (currentCountry && !activeCountries.has(currentCountry)) currentCountry = null;

    countryBtns.forEach(b => {
        b.classList.toggle('active', b.dataset.country === currentCountry);
        b.style.display = (currentContinent !== 'ALL' && b.dataset.continent === currentContinent && activeCountries.has(b.dataset.country))
            ? 'inline-block' : 'none';
    });
    $('country-filters').style.display = currentContinent === 'ALL' ? 'none' : 'flex';
    applyFilter();
}

function applyFilter() {
    let count = 0;
    allCards.forEach(card => {
        if (card.dataset.status === 'draft') { card.style.display = 'none'; return; }
        const matchCont = currentContinent === 'ALL' || card.dataset.continent === currentContinent;
        const matchCtry = !currentCountry || (card.dataset.country || '').split(',').map(s => s.trim()).includes(currentCountry);
        const show = matchCont && matchCtry;
        card.style.display = show ? 'block' : 'none';
        if (show) count++;
    });
    $('cards-grid').classList.toggle('single-card', count === 1);
    $('empty-state').style.display = count === 0 ? 'block' : 'none';
}

async function syncCardsWithDataJson() {
    const now = new Date();
    await Promise.all(allCards.map(async card => {
        const id = card.dataset.tripId;
        if (!id) return;
        let dataJson = null;
        try {
            const res = await fetch(`../data/${id}.json?t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) dataJson = await res.json();
        } catch {}

        let isDraft = true;
        if (dataJson) {
            if (typeof dataJson.isDraft === 'boolean') isDraft = dataJson.isDraft;
            else if (dataJson.hidden === true || dataJson.status === 'draft') isDraft = true;
            else {
                const visibleDays = (dataJson.days || []).filter(d => !d.isDraft);
                const isFuture = card.dataset.start && new Date(`${card.dataset.start}T00:00:00`) > now;
                isDraft = visibleDays.length === 0 || isFuture;
            }
        }
        isDraft ? (card.dataset.status = 'draft') : delete card.dataset.status;
    }));
    rebuildPublishedState();
}

continentBtns.forEach(btn => btn.addEventListener('click', () => {
    const sel = btn.dataset.continent;
    currentContinent = (currentContinent === sel && !currentCountry && sel !== 'ALL') ? 'ALL' : sel;
    currentCountry = null;
    continentBtns.forEach(b => b.classList.toggle('active', b.dataset.continent === currentContinent));
    rebuildPublishedState();
}));

countryBtns.forEach(btn => btn.addEventListener('click', () => {
    currentCountry = currentCountry === btn.dataset.country ? null : btn.dataset.country;
    countryBtns.forEach(b => b.classList.toggle('active', b.dataset.country === currentCountry));
    applyFilter();
}));

/* === 4. 初始化啟動 === */
hydrateR2CoverImages();
rebuildPublishedState();
syncCardsWithDataJson();
discoverAllItineraryTrips();
setInterval(updateClockAndCountdown, 1000);
