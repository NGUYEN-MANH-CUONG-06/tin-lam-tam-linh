import test from "node:test";
import assert from "node:assert/strict";
import {guestRequest,confirmGuestDraw,guestFailure} from "../src/lib/guestXam.ts";
const item={drawId:"guest:abc",resultToken:"fixture",category:"Original",stickNumber:"01"};
const saved={id:"abc",drawId:"abc",stickNumber:"01"};
test("preserve selected topic separately from catalog",()=>{
 const r=guestRequest(item,"Học tập");assert.equal(r.topic,"Học tập");assert.equal(r.category,"Original");
});
test("retry keeps receipt",()=>assert.equal(guestRequest(item,"Bình an").resultToken,item.resultToken));
for(const bad of [{drawId:"abc"},{drawId:"guest:"},{resultToken:" "}])
 test("reject invalid guest input "+JSON.stringify(bad),()=>assert.throws(()=>guestRequest({...item,...bad},"Bình an")));
test("confirm saved server identity",()=>assert.equal(confirmGuestDraw(item,saved),saved));
for(const bad of [{id:"wrong"},{drawId:"wrong"},{stickNumber:"02"}])
 test("reject mismatch "+JSON.stringify(bad),()=>assert.throws(()=>confirmGuestDraw(item,{...saved,...bad})));
for(const status of [404,422,503,undefined])
 test("retry decision "+status,()=>assert.equal(guestFailure(status).retry,status!==404&&status!==422));
