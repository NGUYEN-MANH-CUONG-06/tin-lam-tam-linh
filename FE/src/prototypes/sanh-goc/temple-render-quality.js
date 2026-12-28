/**
 * Select a render-resolution budget for the portrait Three.js scene.
 *
 * The tier sets a pixel-ratio cap and derives one-time shadow-map and
 * static environment-detail budgets. The scene also scales its animated
 * dust/incense budgets and antialiasing across tiers.
 * Pixel cost (and render-target memory) grows approximately with ratio squared.
 */
export function getTempleRenderQuality({
  deviceMemory,
  hardwareConcurrency
} = {}) {
  const memory = Number.isFinite(deviceMemory) && deviceMemory > 0
    ? deviceMemory
    : null;
  const cores = Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0
    ? hardwareConcurrency
    : null;

  // Preserve 1x native CSS pixel resolution across tiers so high-DPI laptops
  // (125%–200% Windows scaling) sustain smooth 60 FPS through PBR & water shaders.
  if ((memory !== null && memory <= 4) || (cores !== null && cores <= 4)) {
    return { tier: 'low', maxPixelRatio: 1 };
  }

  if ((memory !== null && memory <= 6) || (cores !== null && cores <= 6)
    || (memory === null && cores === null)) {
    return { tier: 'medium', maxPixelRatio: 1 };
  }

  return { tier: 'high', maxPixelRatio: 1.05 };
}

/**
 * Preserve the existing public API used by temple-3d.js.
 * Invalid/missing DPR falls back to 1, and the output never upscales below 1.
 */
export function getTemplePixelRatio({
  devicePixelRatio = 1,
  deviceMemory,
  hardwareConcurrency
} = {}) {
  const quality = getTempleRenderQuality({ deviceMemory, hardwareConcurrency });
  const requested = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;

  return Math.min(Math.max(requested, 1), quality.maxPixelRatio);
}


/**
 * Resolve the complete device render profile used by the scene coordinator.
 * Supports an explicit 'saver' mode for older phones and integrated GPUs.
 */
export function getTempleRenderProfile({
  devicePixelRatio = 1,
  deviceMemory,
  hardwareConcurrency,
  performanceMode = 'auto'
} = {}) {
  const mode = performanceMode === 'saver' ? 'saver' : 'auto';
  if (mode === 'saver') {
    return {
      tier: 'low',
      maxPixelRatio: 0.85,
      pixelRatio: 0.85,
      shadowMapSize: 512,
      environmentDetail: 'low',
      antialias: false,
      dustCount: 70,
      dustUpdateStride: 2,
      performanceMode: 'saver'
    };
  }

  const quality = getTempleRenderQuality({ deviceMemory, hardwareConcurrency });
  const requested = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;
  const antialias = quality.tier !== 'low';
  const dustCount = quality.tier === 'low' ? 70 : quality.tier === 'medium' ? 140 : 220;
  const dustUpdateStride = quality.tier === 'low' ? 2 : 1;

  return {
    ...quality,
    pixelRatio: Math.min(Math.max(requested, 1), quality.maxPixelRatio),
    shadowMapSize: quality.tier === 'low' ? 512 : 1024,
    environmentDetail: quality.tier,
    antialias,
    dustCount,
    dustUpdateStride,
    performanceMode: 'auto'
  };
}

/**
 * Dynamically step down DPR if sustained frame rate drops below lowFpsThreshold.
 * Ignores large frame gaps (> 1500ms) caused by tab switches or device sleep.
 */
export function createAdaptiveQualityGovernor({
  initialPixelRatio = 1,
  minPixelRatio = 0.75,
  lowFpsThreshold = 24,
  windowMs = 3000
} = {}) {
  const floor = Math.max(0.5, Number(minPixelRatio) || 0.75);
  let pixelRatio = Math.max(floor, Number(initialPixelRatio) || 1);
  let windowStart = null;
  let lastFrameAt = null;
  let frameCount = 0;
  let degraded = false;

  function reset() {
    windowStart = null;
    lastFrameAt = null;
    frameCount = 0;
  }

  function recordFrame(now) {
    if (!Number.isFinite(now)) {
      return { changed: false, pixelRatio, fps: null, degraded };
    }

    if (lastFrameAt === null || now < lastFrameAt || now - lastFrameAt > 1500) {
      windowStart = now;
      lastFrameAt = now;
      frameCount = 0;
      return { changed: false, pixelRatio, fps: null, degraded };
    }

    lastFrameAt = now;
    frameCount += 1;
    const elapsed = now - windowStart;

    if (elapsed < windowMs) {
      return { changed: false, pixelRatio, fps: null, degraded };
    }

    const fps = (frameCount * 1000) / Math.max(1, elapsed);
    windowStart = now;
    frameCount = 0;

    if (fps < lowFpsThreshold && pixelRatio > floor + 0.001) {
      pixelRatio = Math.max(floor, Math.round((pixelRatio - 0.15) * 100) / 100);
      degraded = true;
      return { changed: true, pixelRatio, fps, degraded };
    }

    return { changed: false, pixelRatio, fps, degraded };
  }

  return {
    recordFrame,
    reset,
    getState: () => ({ pixelRatio, degraded, frameCount })
  };
}
