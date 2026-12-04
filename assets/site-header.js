/* =====================================================================
   °•* Flâneur *•° 全站共用頁首導覽列記憶腳本（assets/site-header.js）
   功能：記憶手機／平板版八大選單橫向滑動位置，並自動將目前亮燈分頁捲入視線
   ===================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'fl_nav_scroll_left';

  function syncNavScroll(smooth = false) {
    const nav = document.querySelector('.fl-nav-pills');
    if (!nav) return;

    const active = nav.querySelector('.fl-nav-link.active');
    if (!active) return;

    const navRect = nav.getBoundingClientRect();
    const actRect = active.getBoundingClientRect();
    const isClipped = actRect.left < navRect.left + 8 || actRect.right > navRect.right - 8;

    if (isClipped) {
      const targetLeft = active.offsetLeft - (nav.clientWidth - active.clientWidth) / 2;
      nav.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: smooth ? 'smooth' : 'auto'
      });
    }
  }

  window.flSyncNavScroll = syncNavScroll;

  document.addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('.fl-nav-pills');
    if (!nav) return;

    // 1. 先還原上一頁的橫向捲動位置，避免換頁時選單跳回最左邊
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved !== null) nav.scrollLeft = Number(saved) || 0;
    } catch {}

    // 2. 確保目前頁面的亮燈按鈕在可視範圍內
    requestAnimationFrame(() => syncNavScroll(false));

    // 3. 滑動或點擊選單時即時記下位置
    const savePos = () => {
      try {
        sessionStorage.setItem(STORAGE_KEY, String(Math.round(nav.scrollLeft)));
      } catch {}
    };

    nav.addEventListener('scroll', savePos, { passive: true });
    nav.addEventListener('click', savePos);
  });
})();
