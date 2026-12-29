const APPEARANCE_BASE_KEY = 'tltl-avatar-v1';

const ITEM_LABELS = {
  ROYAL_LANTERN: 'Đèn hoa đăng',
  JADE_LOTUS: 'Bình sen ngọc',
  GOLDEN_LOTUS: 'Bình sen vàng',
  INCENSE_BURNER: 'Lư trầm trang trí',
  BOILED_CHICKEN: 'Gà luộc mâm lễ',
};

/**
 * Scope saved 3D avatar appearance by signed-in email so multiple accounts
 * on the same browser never overwrite one another.
 */
export function getScopedAppearanceKey(email) {
  const normalized = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return normalized ? `${APPEARANCE_BASE_KEY}:${normalized}` : APPEARANCE_BASE_KEY;
}

/**
 * Format server-owned inventory items from GET /inventory into compact
 * display badges for the 3D temple menu.
 */
export function formatSanhInventorySummary(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { totalCount: 0, badges: [] };
  }

  const badges = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const code = typeof item.code === 'string' ? item.code : '';
    const quantity = Number(item.quantity || 0);
    const kind = item.kind === 'CONSUMABLE' ? 'CONSUMABLE' : 'PERMANENT';
    if (!code) continue;
    if (kind === 'CONSUMABLE' && quantity <= 0) continue;

    const baseName =
      typeof item.name === 'string' && item.name.trim()
        ? item.name.trim()
        : ITEM_LABELS[code] || code;

    badges.push({
      code,
      kind,
      label: kind === 'CONSUMABLE' ? `${baseName} (${quantity} lượt)` : baseName,
    });
  }

  return {
    totalCount: badges.length,
    badges,
  };
}

/**
 * Non-blocking post-boot sync of session profile and server-owned inventory.
 * Never throws or blocks the 3D temple experience for guests or offline devices.
 */
export async function syncSanhAccount() {
  try {
    const [{ restoreSession }, { apiRequest }] = await Promise.all([
      import('../../data/authService'),
      import('../../lib/api'),
    ]);

    const session = await restoreSession();
    if (session?.status !== 'authenticated' || !session.user) {
      return {
        authenticated: false,
        user: null,
        inventory: { totalCount: 0, badges: [] },
      };
    }

    let inventory = { totalCount: 0, badges: [] };
    try {
      const response = await apiRequest('/inventory');
      inventory = formatSanhInventorySummary(response?.items);
    } catch {
      // Keep authenticated state even when inventory fetch temporarily fails.
    }

    return {
      authenticated: true,
      user: session.user,
      inventory,
    };
  } catch {
    return {
      authenticated: false,
      user: null,
      inventory: { totalCount: 0, badges: [] },
    };
  }
}
