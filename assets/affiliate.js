/* =================================================================
   【⚙️ 功能設定】全站共用聯盟行銷分潤腳本
   包含：Travelpayouts（依網域自動切換）＋ Converly (Adotone)
   ================================================================= */
(function () {
    // 防止重複載入
    if (window.__AFFILIATE_LOADED__) return;
    window.__AFFILIATE_LOADED__ = true;

    // 1. Travelpayouts 分潤腳本（依網域自動切換）
    var isCloudflare =
        location.hostname.indexOf('workers.dev') !== -1 ||
        location.hostname.indexOf('pages.dev') !== -1;

    var tpScript = document.createElement('script');
    tpScript.async = true;
    tpScript.setAttribute('data-cmp-ab', '2');
    tpScript.src = isCloudflare
        ? 'https://emrld.ltd/NjA1OTc5.js?t=605979'
        : 'https://emrld.ltd/NTk5Njg0.js?t=599684';
    document.head.appendChild(tpScript);

    // 2. Converly (Adotone) 自動分潤腳本
    window.ConverlyCustomData = { channelId: null };

    var converlyScript = document.createElement('script');
    converlyScript.async = true;
    converlyScript.defer = true;
    converlyScript.src =
        'https://cdn.adotone.com/production/adlinks/c4a8fa7fac0b5f37eccb389f56da2aa4ee7412bd7582a931f5c534f27c68d43d.js';
    document.head.appendChild(converlyScript);
})();

<script>var ConverlyCustomData = {channelId: null};</script>
<script async defer src="https://cdn.adotone.com/production/adlinks/c4a8fa7fac0b5f37eccb389f56da2aa4ee7412bd7582a931f5c534f27c68d43d.js"></script>
