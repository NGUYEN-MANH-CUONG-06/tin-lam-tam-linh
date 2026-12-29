import { createTempleAudio } from './temple-audio.js';
import { syncSanhAccount } from './sanh-account-sync.js';

if ('serviceWorker' in navigator && import.meta.env?.DEV) {
  void navigator.serviceWorker.getRegistrations().then((registrations) =>
    Promise.all(registrations.map((registration) => registration.unregister())),
  );
}

const PERF_MODE_STORAGE_KEY = 'tltl-sanh-perf-mode-v1';

const loader = document.getElementById('templeLoader');
const loaderBar = document.getElementById('loaderBar');
const loaderStatus = document.getElementById('loaderStatus');
const loaderFallback = document.getElementById('loaderFallback');
const retryBootBtn = document.getElementById('retryBootBtn');
const saverBootBtn = document.getElementById('saverBootBtn');

const hint = document.getElementById('hint');
const incenseBtn = document.getElementById('incense');
const xamLink = document.getElementById('xam');
const quickEnterHallBtn = document.getElementById('quickEnterHallBtn');

const soundToggleBtn = document.getElementById('soundToggleBtn');
const soundOnIcon = document.getElementById('soundOnIcon');
const soundOffIcon = document.getElementById('soundOffIcon');
const ambientToggleBtn = document.getElementById('ambientToggleBtn');
const ambientBadge = document.getElementById('ambientBadge');
const perfModeToggleBtn = document.getElementById('perfModeToggleBtn');
const perfModeBadge = document.getElementById('perfModeBadge');
const accountBox = document.getElementById('sanhAccountBox');

const navMenu = document.getElementById('templeNavMenu');
const creditsDialog = document.getElementById('creditsDialog');
const openCreditsBtn = document.getElementById('openCreditsBtn');
const closeCreditsBtn = document.getElementById('closeCreditsBtn');
const controlsDialog = document.getElementById('controlsDialog');
const openControlsBtn = document.getElementById('openControlsBtn');
const closeControlsBtn = document.getElementById('closeControlsBtn');

const audio = createTempleAudio();
let fortuneHideTimer = 0;

function readPerfMode() {
  try {
    return localStorage.getItem(PERF_MODE_STORAGE_KEY) === 'saver' ? 'saver' : 'auto';
  } catch {
    return 'auto';
  }
}

function syncPerfModeControl() {
  const mode = readPerfMode();
  if (perfModeBadge) {
    perfModeBadge.textContent = mode === 'saver' ? 'Mượt máy yếu' : 'Tiêu chuẩn';
  }
  if (perfModeToggleBtn) {
    perfModeToggleBtn.setAttribute('aria-pressed', String(mode === 'saver'));
  }
}

syncPerfModeControl();

if (perfModeToggleBtn) {
  perfModeToggleBtn.addEventListener('click', () => {
    const next = readPerfMode() === 'saver' ? 'auto' : 'saver';
    try {
      localStorage.setItem(PERF_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in restricted browsing modes.
    }
    syncPerfModeControl();
    window.location.reload();
  });
}

function renderAccountBox(result) {
  if (!accountBox) return;
  accountBox.replaceChildren();

  if (!result?.authenticated || !result.user) {
    const link = document.createElement('a');
    link.href = '/login';
    link.textContent = 'Đăng nhập để đồng bộ vật phẩm';
    accountBox.appendChild(link);
    return;
  }

  const nameEl = document.createElement('strong');
  nameEl.textContent = result.user.name || result.user.email || 'Thành viên';
  accountBox.appendChild(nameEl);

  const badges = result.inventory?.badges || [];
  if (badges.length > 0) {
    const list = document.createElement('div');
    list.className = 'menu-inventory-list';
    for (const badge of badges.slice(0, 5)) {
      const pill = document.createElement('span');
      pill.className = 'menu-inventory-pill';
      pill.textContent = badge.label;
      list.appendChild(pill);
    }
    accountBox.appendChild(list);
  } else {
    const emptyEl = document.createElement('span');
    emptyEl.textContent = 'Chưa có vật phẩm trong kho.';
    accountBox.appendChild(emptyEl);
  }

  const shopLink = document.createElement('a');
  shopLink.href = '/membership';
  shopLink.textContent = 'Kho vật phẩm & Hội viên →';
  accountBox.appendChild(shopLink);
}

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

const UNLOCK_EVENTS = ['click', 'pointerup', 'touchend', 'keydown'];
let audioUnlockListenersRemoved = false;

function removeUnlockListeners() {
  if (audioUnlockListenersRemoved) return;
  audioUnlockListenersRemoved = true;
  for (const evtName of UNLOCK_EVENTS) {
    window.removeEventListener(evtName, unlockAudioOnce, { capture: true });
  }
}

function unlockAudioOnce(event) {
  if (event?.target instanceof Element && event.target.closest('#soundToggleBtn')) {
    return;
  }
  audio.unlock();
  removeUnlockListeners();
}

// Bắt thao tác tương tác hợp lệ đầu tiên để mở khóa âm thanh trên Chrome/Safari rồi gỡ listener
for (const evtName of UNLOCK_EVENTS) {
  window.addEventListener(evtName, unlockAudioOnce, { capture: true, passive: true });
}

if (soundToggleBtn) {
  soundToggleBtn.addEventListener('click', () => {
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

function wireModalDialog(openBtn, closeBtn, dialog) {
  if (openBtn && dialog) {
    openBtn.addEventListener('click', () => {
      if (navMenu) navMenu.open = false;
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    });
  }

  if (closeBtn && dialog) {
    closeBtn.addEventListener('click', () => {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    });
  }

  if (dialog) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    });
  }
}

wireModalDialog(openCreditsBtn, closeCreditsBtn, creditsDialog);
wireModalDialog(openControlsBtn, closeControlsBtn, controlsDialog);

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

if (saverBootBtn) {
  saverBootBtn.addEventListener('click', () => {
    try {
      localStorage.setItem(PERF_MODE_STORAGE_KEY, 'saver');
    } catch {
      // Ignore storage failures in restricted browsing modes.
    }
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
  audio.markSceneReady?.();
  audio.unlock();
  if (loader) {
    loader.classList.add('is-ready');
    loaderHideTimer = setTimeout(() => {
      loader.hidden = true;
    }, 460);
  }
  void syncSanhAccount().then((result) => {
    renderAccountBox(result);
    if (result?.authenticated && result.user) {
      window.__SANH_SYNCED_ACCOUNT__ = {
        email: result.user.email,
        name: result.user.name,
      };
      window.dispatchEvent(new CustomEvent('temple:account-synced', {
        detail: window.__SANH_SYNCED_ACCOUNT__
      }));
    }
  });
});

window.addEventListener('temple:3d-unavailable', (event) => {
  const isContextLost = event?.detail?.reason === 'context-lost';
  showBootFailure(
    isContextLost
      ? 'Trình duyệt tạm thu hồi bộ nhớ đồ họa 3D. Nhấn “Thử tải lại 3D” hoặc bấm “Bật chế độ mượt máy yếu & tải lại” bên dưới.'
      : 'Thiết bị hoặc trình duyệt hiện chưa mở được không gian 3D. Bạn có thể tải lại hoặc dùng giao diện Web nhanh.'
  );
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
