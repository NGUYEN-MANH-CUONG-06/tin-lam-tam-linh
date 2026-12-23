import { createTempleAudio } from './temple-audio.js';

if ('serviceWorker' in navigator && import.meta.env?.DEV) {
  void navigator.serviceWorker.getRegistrations().then((registrations) =>
    Promise.all(registrations.map((registration) => registration.unregister())),
  );
}

const loader = document.getElementById('templeLoader');
const loaderBar = document.getElementById('loaderBar');
const loaderStatus = document.getElementById('loaderStatus');
const loaderFallback = document.getElementById('loaderFallback');
const retryBootBtn = document.getElementById('retryBootBtn');

const hint = document.getElementById('hint');
const incenseBtn = document.getElementById('incense');
const xamLink = document.getElementById('xam');
const quickEnterHallBtn = document.getElementById('quickEnterHallBtn');

const soundToggleBtn = document.getElementById('soundToggleBtn');
const soundOnIcon = document.getElementById('soundOnIcon');
const soundOffIcon = document.getElementById('soundOffIcon');
const ambientToggleBtn = document.getElementById('ambientToggleBtn');
const ambientBadge = document.getElementById('ambientBadge');

const navMenu = document.getElementById('templeNavMenu');
const creditsDialog = document.getElementById('creditsDialog');
const openCreditsBtn = document.getElementById('openCreditsBtn');
const closeCreditsBtn = document.getElementById('closeCreditsBtn');

const audio = createTempleAudio();
let fortuneHideTimer = 0;

function syncAudioControls() {
  const muted = audio.isMuted();
  const ambientOn = audio.isAmbientEnabled();

  if (soundToggleBtn) {
    soundToggleBtn.setAttribute('aria-pressed', String(muted));
    soundToggleBtn.setAttribute(
      'aria-label',
      muted ? 'Bật âm thanh chánh điện' : 'Tắt âm thanh chánh điện'
    );
    soundToggleBtn.title = muted ? 'Bật âm thanh' : 'Tắt âm thanh';
  }
  if (soundOnIcon) soundOnIcon.hidden = muted;
  if (soundOffIcon) soundOffIcon.hidden = !muted;
  if (ambientBadge) {
    ambientBadge.textContent = ambientOn ? 'Đang bật' : 'Đang tắt';
  }
}

syncAudioControls();

function unlockAudioOnce() {
  audio.unlock();
}

// Bắt mọi thao tác tương tác hợp lệ (click/pointerup/touchend/keydown) ở pha capture để mở khóa nhạc thiền ngay lập tức trên Chrome/Safari
for (const evtName of ['click', 'pointerup', 'touchend', 'keydown']) {
  window.addEventListener(evtName, unlockAudioOnce, { capture: true, passive: true });
}

if (soundToggleBtn) {
  soundToggleBtn.addEventListener('click', () => {
    audio.unlock();
    audio.toggleMuted();
    syncAudioControls();
  });
}

if (ambientToggleBtn) {
  ambientToggleBtn.addEventListener('click', () => {
    audio.unlock();
    audio.setAmbientEnabled(!audio.isAmbientEnabled());
    syncAudioControls();
  });
}

// Đóng menu điều hướng khi chạm ra ngoài hoặc nhấn Escape
document.addEventListener('pointerdown', (event) => {
  if (navMenu?.open && !navMenu.contains(event.target)) {
    navMenu.open = false;
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && navMenu?.open) {
    navMenu.open = false;
  }
});

// Nút dịch chuyển nhanh vào Chính Điện / Cổng Tam Quan
function requestTeleport(target) {
  audio.unlock();
  if (navMenu) navMenu.open = false;
  window.dispatchEvent(new CustomEvent('temple:teleport', {
    detail: { target }
  }));
}

if (quickEnterHallBtn) {
  quickEnterHallBtn.addEventListener('click', () => requestTeleport('hall'));
}

document.querySelectorAll('[data-teleport]').forEach((btn) => {
  btn.addEventListener('click', () => {
    requestTeleport(btn.dataset.teleport || 'hall');
  });
});

// Hộp thoại ghi nhận nguồn mô hình 3D (CC-BY / CC0)
if (openCreditsBtn && creditsDialog) {
  openCreditsBtn.addEventListener('click', () => {
    if (navMenu) navMenu.open = false;
    if (typeof creditsDialog.showModal === 'function') {
      creditsDialog.showModal();
    } else {
      creditsDialog.setAttribute('open', '');
    }
  });
}

if (closeCreditsBtn && creditsDialog) {
  closeCreditsBtn.addEventListener('click', () => {
    if (typeof creditsDialog.close === 'function') {
      creditsDialog.close();
    } else {
      creditsDialog.removeAttribute('open');
    }
  });
}

if (creditsDialog) {
  creditsDialog.addEventListener('click', (event) => {
    if (event.target === creditsDialog) {
      creditsDialog.close?.();
    }
  });
}

// Tiến trình khởi tạo & trạng thái WebGL
let loaderHideTimer;
let bootFailed = false;
function showBootFailure(message) {
  bootFailed = true;
  clearTimeout(loaderHideTimer);
  if (loader) loader.hidden = false;
  if (incenseBtn) incenseBtn.disabled = true;
  if (loaderStatus) loaderStatus.textContent = message;
  if (loaderFallback) loaderFallback.hidden = false;
  if (loader) loader.classList.remove('is-ready');
  if (hint) hint.textContent = message;
}

if (retryBootBtn) {
  retryBootBtn.addEventListener('click', () => {
    window.location.reload();
  });
}

window.addEventListener('temple:boot-progress', (event) => {
  if (bootFailed) return;
  const percent = Math.max(8, Math.min(100, Number(event.detail?.percent) || 10));
  const stage = event.detail?.stage || 'Đang dựng không gian chánh điện…';
  if (loaderBar) loaderBar.style.width = `${percent}%`;
  if (loaderStatus) loaderStatus.textContent = `${stage} (${percent}%)`;
});

window.addEventListener('temple:3d-ready', () => {
  if (bootFailed) return;
  clearTimeout(loaderHideTimer);
  if (incenseBtn) incenseBtn.disabled = false;
  if (loaderBar) loaderBar.style.width = '100%';
  audio.unlock();
  if (loader) {
    loader.classList.add('is-ready');
    loaderHideTimer = setTimeout(() => {
      loader.hidden = true;
    }, 460);
  }
});

window.addEventListener('temple:3d-unavailable', () => {
  showBootFailure('Thiết bị hoặc trình duyệt hiện chưa mở được không gian 3D. Bạn có thể tải lại hoặc dùng giao diện Web nhanh.');
});

// Ẩn/hiện nút "Vào thẳng Chính Điện" tùy theo vùng đứng của khách
window.addEventListener('temple:zone-change', (event) => {
  const zone = event.detail?.zone;
  const isOutsideHall = zone === 'entrance' || zone === 'courtyard';
  if (quickEnterHallBtn) {
    quickEnterHallBtn.hidden = !isOutsideHall;
  }
  if (xamLink && isOutsideHall) {
    xamLink.hidden = true;
  }
});

// Âm thanh nghi thức đồng bộ chuẩn xác với khung hình 3D
window.addEventListener('temple:ritual', (event) => {
  const type = event.detail?.type;
  if (!type) return;

  audio.unlock();

  if (type === 'ringBell') {
    audio.playGreatBell();
  } else if (type === 'strikeWoodenFish') {
    // Dùi mõ chạm mặt mõ ở p = 0.41 của chu kỳ 720ms (~295ms)
    audio.playWoodenFish({ impactDelayMs: 295 });
  } else if (type === 'drawFortune') {
    clearTimeout(fortuneHideTimer);
    if (xamLink) xamLink.hidden = true;
    audio.playFortuneShake({
      onStickRevealed: () => {
        if (xamLink) xamLink.hidden = false;
        fortuneHideTimer = setTimeout(() => {
          if (xamLink) xamLink.hidden = true;
        }, 18000);
      }
    });
  }
});

window.addEventListener('temple:ritual-feedback', (event) => {
  const type = event.detail?.type;
  if (type === 'gateEntered') {
    audio.playEntranceBell();
  } else if (type === 'incensePlanted') {
    audio.playIncenseChime();
  }
});

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    clearTimeout(fortuneHideTimer);
    audio.dispose();
  }
});

import('./temple-3d.js').catch((error) => {
  console.error('[Sanh3D] Không thể tải mô-đun 3D:', error);
  showBootFailure('Chưa tải được không gian Chánh Điện 3D. Vui lòng kiểm tra kết nối rồi thử lại.');
});
