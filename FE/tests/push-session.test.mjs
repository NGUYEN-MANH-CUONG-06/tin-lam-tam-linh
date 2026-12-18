import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const src = readFileSync(new URL("../src/data/pushService.ts", import.meta.url),"utf8")
  .replace(/^import .*$/m,"").replaceAll("export async function","async function");
const script = new vm.Script(stripTypeScriptTypes(src));
function fixture() {
  const calls=[];
  let session=1;
  const change=()=>{session++};
  const subscription={endpoint:"fixture",toJSON:()=>({}),unsubscribe:async()=>{calls.push("unsubscribe");return true}};
  const manager={getSubscription:async()=>subscription};
  const reg={pushManager:manager};
  const ctx=vm.createContext({atob,window:{Notification:{},PushManager:{}},
    Notification:{requestPermission:async()=>{calls.push("permission");return "granted"}},
    navigator:{serviceWorker:{register:async()=>{},ready:Promise.resolve(reg),getRegistration:async()=>reg}},
    getSessionGeneration:()=>session,isSessionCurrent:n=>n===session,
    apiRequest:async(path,o)=>{calls.push(o.method)}
  });
  script.runInContext(ctx);
  return {ctx,calls,change,manager,enable:()=>ctx.enableDevicePush({publicKey:"AQ",generation:1})};
}
test("missing key never asks for permission",async()=>{
 const f=fixture(); await assert.rejects(f.ctx.enableDevicePush({publicKey:null,generation:1}),/cấu hình/);assert.deepEqual(f.calls,[]);
});
test("old settings cannot prompt",async()=>{
 const f=fixture(); f.change();await assert.rejects(f.enable(),/Phiên/);assert.deepEqual(f.calls,[]);
});
test("session changes during permission prompt",async()=>{
 const f=fixture();const pending=f.enable();f.change();await assert.rejects(pending,/Phiên/);assert.deepEqual(f.calls,["permission"]);
});
test("session changes before subscription delete",async()=>{
 const f=fixture();const pending=f.ctx.disableDevicePush();f.change();await assert.rejects(pending,/Phiên/);assert.deepEqual(f.calls,[]);
});
test("registration and unsubscribe with current session",async()=>{
 const f=fixture();await f.enable();await f.ctx.disableDevicePush();assert.deepEqual(f.calls,["permission","POST","DELETE","unsubscribe"]);
});
