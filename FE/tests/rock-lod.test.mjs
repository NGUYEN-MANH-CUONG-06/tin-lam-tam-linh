import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createRockLod, selectRockRange } from '../src/prototypes/sanh-goc/rock-lod.js';

const data = readFileSync(new URL('../public/assets/garden/rock_moss_set_01/lod-25f1676a.bin', import.meta.url));
function setup(request) {
  const loader = createRockLod(THREE, request);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6078 * 3), 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(33000).fill(3), 1));
  return { loader, geo, state: loader.attach(geo) };
}
test('rocks keep original indices and switch ranges with hysteresis', async () => {
  const { loader, geo, state } = setup(async () => new Response(data));
  assert.equal(selectRockRange(state, 30, 2), 0);
  assert.equal(await loader.load(), true);
  assert(geo.index.array.slice(0, 33000).every(x => x === 3));
  for (const [distance, count, reduced] of [[18,2,false],[20,2,true],[17,2,true],[16,2,false],[30,0,false]]) {
    assert.equal(selectRockRange(state, distance, count), reduced ? 12432 : 0);
    assert.equal(geo.drawRange.count, reduced ? 14352 : 33000);
  }
});
for (const [name, fn] of [
  ['offline', () => { throw Error('offline'); }],
  ['404', () => new Response(null, {status:404})],
  ['short', () => new Response('missing')],
  ['corrupt', () => new Response(new Uint8Array(data.length))],
]) test('rock fallback ' + name, async () => {
  const { loader, geo, state } = setup(fn);
  assert.equal(await loader.load(), false);
  assert.equal(selectRockRange(state, 50, 4), 0);
  assert.deepEqual(geo.drawRange, {start:0,count:33000});
});
test('rock teardown aborts the fetch and ignores late data', async () => {
  let signal;
  const { loader, state } = setup((url, options) => {
    signal = options.signal;
    return new Response(data);
  });
  const done = loader.load();
  loader.dispose();
  assert(signal.aborted);
  assert.equal(await done, false);
  assert.equal(state.ready, false);
});
