import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {disposeThreeSceneResources, disposeThreeObjectTree} from '../src/prototypes/sanh-goc/three-resource-utils.js';

function track(resource) {
  let calls = 0;
  resource.addEventListener('dispose', () => calls++);
  return () => calls;
}

test('shared scene textures, shader arrays, background and environment release once', () => {
  const s = new T.Scene();
  const [a,b,c,d] = Array.from({length:4}, () => new T.Texture());
  const counts = [a,b,c,d].map(track);
  s.background = a;
  s.environment = b;
  const mat = new T.ShaderMaterial({uniforms:{sky:{value:a},maps:{value:[c,c]},other:{value:d}}});
  const geo = new T.BoxGeometry();
  const std = new T.MeshBasicMaterial({map:a});
  const geometry = track(geo), material = track(mat);
  s.add(new T.Mesh(geo,[mat,std]),new T.Mesh(geo,mat));
  assert.deepEqual(disposeThreeSceneResources(s),{geometries:1,materials:2,textures:4});
  assert.deepEqual(counts.map(f=>f()),[1,1,1,1]);
  assert.equal(geometry(),1);
  assert.equal(material(),1);
});

test('release instance buffers and shadow targets on scene teardown', () => {
  const s = new T.Scene(), light = new T.DirectionalLight();
  const mesh = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),3);
  light.shadow.map = new T.WebGLRenderTarget(4,4);
  const instance = track(mesh), shadow = track(light.shadow.map);
  s.add(mesh,light);
  disposeThreeSceneResources(s);
  assert.equal(instance(),1);
  assert.equal(shadow(),1);
});

test('leave external render targets to their owner', () => {
  const rt = new T.WebGLRenderTarget(4,4), s = new T.Scene();
  const count = track(rt.texture);
  s.background = rt.texture;
  s.add(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({map:rt.texture})));
  disposeThreeSceneResources(s);
  assert.equal(count(),0);
  rt.dispose();
});

test('temporary effects leave shared texture alive', () => {
  const map = new T.Texture(), count = track(map);
  disposeThreeObjectTree(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({map})));
  assert.equal(count(),0);
  map.dispose();
});
