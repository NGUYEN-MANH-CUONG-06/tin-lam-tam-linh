// Full and reduced index counts for each moss rock, keyed by vertex layout.
const layouts = [
  [33000, 6078, 14352], [32988, 6192, 12000], [15000, 2741, 9120],
  [31767, 5691, 14355], [49644, 8538, 16548], [26982, 4748, 8994],
];
const checksum = '25f1676a351582f0767fdd8de792905472f9053c01006227fb94faf464a047aa';

export function createRockLod(THREE, request = globalThis.fetch) {
  const controller = new AbortController();
  const pending = [];
  let closed = false;

  function attach(geometry) {
    const full = geometry.index?.count;
    const vertices = geometry.attributes.position.count;
    const layout = layouts.find(([n, v]) => n === full && v === vertices);
    if (closed || !layout || !globalThis.crypto?.subtle || !request) return null;
    const low = layout[2];
    // Reserve once before the first render. Only the original range is active until verified.
    const data = new Uint16Array(full + low);
    data.set(geometry.index.array);
    geometry.setIndex(new THREE.BufferAttribute(data, 1));
    geometry.setDrawRange(0, full);
    const state = { geometry, full, low, ready: false };
    pending.push(state);
    return state;
  }

  async function load() {
    if (closed || !pending.length) return false;
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await request('/assets/garden/rock_moss_set_01/lod-25f1676a.bin',
        { signal: controller.signal });
      if (!response.ok) return false;
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== 150738) return false;
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
      if (closed || controller.signal.aborted || hex !== checksum) return false;
      let offset = 0;
      for (const [full, , low] of layouts) {
        for (const state of pending) {
          if (state.full !== full) continue;
          const index = state.geometry.index;
          index.array.set(new Uint16Array(bytes, offset, low), full);
          index.needsUpdate = true;
          state.ready = true;
        }
        offset += low * 2;
      }
      return true;
    } catch {
      // Optional data can be unavailable offline. Keep the full index range.
      return false;
    } finally {
      clearTimeout(timer);
      pending.length = 0;
    }
  }

  function dispose() {
    closed = true;
    controller.abort();
    pending.length = 0;
  }
  return { attach, load, dispose };
}

export function selectRockRange(state, nearest, count) {
  if (!state?.ready) return 0;
  const { geometry, full, low } = state;
  // Different thresholds avoid flicker when the camera hovers at the boundary.
  const far = count > 0 && nearest > (geometry.drawRange.start === 0 ? 19 : 16);
  geometry.setDrawRange(far ? full : 0, far ? low : full);
  return far ? count * (full - low) / 3 : 0;
}
