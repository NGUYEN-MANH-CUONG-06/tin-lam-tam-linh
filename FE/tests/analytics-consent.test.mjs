import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const script = new vm.Script(stripTypeScriptTypes(readFileSync(new URL("../src/data/productAnalytics.ts",import.meta.url),"utf8").replace(/^import .*$/m,"").replaceAll("export function","function")));
function fixture(){
  const data = new Map(), events = [];
  const ctx = vm.createContext({crypto,URLSearchParams,Event,window:Object.assign(new EventTarget(),{location:{search:""}}),
    localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    getSessionGeneration:()=>1, apiRequest:async(_,o)=>events.push(JSON.parse(o.body))});
  script.runInContext(ctx);
  return {ctx,data,events};
}
test("legacy opt in and guest cannot send",()=>{
 const {ctx,data,events}=fixture();
 data.set("tltl-analytics-consent","granted");
 ctx.bindAnalyticsAccount("a");ctx.trackProductEvent("app_open");
 ctx.bindAnalyticsAccount();assert.equal(ctx.setProductAnalyticsConsent(true),false);assert.equal(events.length,0);
});
test("independent consent and IDs",()=>{
 const {ctx,events}=fixture();
 for(const id of ["a","b"]){
   ctx.bindAnalyticsAccount(id);assert.equal(ctx.hasProductAnalyticsConsent(),false);
   ctx.setProductAnalyticsConsent(true);ctx.trackProductEvent("app_open");
 }
 assert.equal(events.length,2);assert.notEqual(events[0].anonymousId,events[1].anonymousId);
 ctx.setProductAnalyticsConsent(false);ctx.bindAnalyticsAccount("a");assert.equal(ctx.hasProductAnalyticsConsent(),true);
});
test("revoke clears identifiers",()=>{
 const {ctx,data}=fixture();ctx.bindAnalyticsAccount("a");ctx.setProductAnalyticsConsent(true);ctx.trackProductEvent("app_open");
 assert.equal(data.size,3);ctx.setProductAnalyticsConsent(false);assert.equal(data.size,0);
});
test("failed revoke stops this tab",()=>{
 const {ctx,events}=fixture();ctx.bindAnalyticsAccount("a");ctx.setProductAnalyticsConsent(true);
 ctx.localStorage.removeItem=()=>{throw Error()};assert.equal(ctx.setProductAnalyticsConsent(false),false);
 ctx.trackProductEvent("app_open");assert.equal(events.length,0);
});
test("session transition stops events",()=>{
 const {ctx,events}=fixture();ctx.bindAnalyticsAccount("a");ctx.setProductAnalyticsConsent(true);
 ctx.getSessionGeneration=()=>2;ctx.trackProductEvent("app_open");assert.equal(events.length,0);
});
