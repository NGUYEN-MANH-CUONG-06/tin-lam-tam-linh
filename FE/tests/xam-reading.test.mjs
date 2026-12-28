import test from "node:test";
import assert from "node:assert/strict";
import { canReadDraw, isReadingAiEnabledInBuild, parseReading, readingError, watchReading } from "../src/lib/xamReading.ts";
const id = "00000000-0000-4000-8000-000000000001";
test("keo reading uses recorded sides and rejects a poem-only response", () => {
  const data = {status:"SUCCESS",summary:"A",symbolicAnalysis:"B",contextualInterpretation:"C",practicalAdvice:[],cautions:[]};
  assert.deepEqual(parseReading(data,"KEO")[1],["Ý nghĩa hai mặt keo","B"]);
  assert.throws(()=>parseReading({...data,symbolicAnalysis:null,overview:"A",poemAnalysis:"B",questionContext:"C"},"KEO"));
});
test("keo insufficient evidence hides generated text and poem prompts", () => {
  const sections=parseReading({status:"INSUFFICIENT_EVIDENCE",summary:"guess"},"KEO");
  assert.doesNotMatch(JSON.stringify(sections),/guess|thơ/);
});
test("restrict reading to development member draws", () => {
  assert(canReadDraw(false,true,id));
  assert(!canReadDraw(true,true,id));
  assert(!canReadDraw(false,false,id));
  assert(!canReadDraw(false,true,"guest:"+id));
});
const sample = {status:"SUCCESS",summary:"A",symbolicAnalysis:"B",contextualInterpretation:"C",practicalAdvice:["D"],cautions:[]};
test("context and advice remain separate",()=>assert.deepEqual(parseReading(sample).map(s=>s[1]),["A","B","C","• D"]));
test("malformed reading rejected",()=>assert.throws(()=>parseReading({...sample,cautions:[{}]})));
test("insufficient evidence hides generated guesses",()=>assert.equal(parseReading({...sample,status:"INSUFFICIENT_EVIDENCE"}).length,1));
test("retry only transient responses",()=>{
  for(const status of [401,403,404,409,503]) assert(!readingError(status).retry);
  for(const status of [0,429,502,504]) assert(readingError(status).retry);
});

test("limited reading offers reflection without guesses",()=>{
  const result=parseReading({...sample,status:"INSUFFICIENT_EVIDENCE",summary:"hidden guess"});
  assert.match(result[0][0],/tự suy ngẫm/);
  assert(!JSON.stringify(result).includes("hidden guess"));
});
test("timeout and network have distinct messages",()=>{
  assert.match(readingError(504).message,/thời gian/);
  assert.match(readingError(0).message,/mạng/);
});
test("slow request warns before aborting",async()=>{
  const c=new AbortController(), events=[];
  watchReading(c,()=>events.push("slow"),()=>events.push(c.signal.aborted),1,10);
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.deepEqual(events,["slow",true]);
});
for(const action of ["finish","unmount"])test(action+" clears both timers",async()=>{
  const c=new AbortController(), events=[];
  const stop=watchReading(c,()=>events.push("slow"),()=>events.push("late"),1,10);
  if(action==="finish")stop();else c.abort();
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.deepEqual(events,[]);
  assert.equal(c.signal.aborted,action==="unmount");
});

for(const [code,retry,match] of [
 ["READING_BUDGET_DISABLED",false,/tạm dừng/],
 ["READING_BUDGET_LIMIT",false,/0 giờ ngày mai/],
 ["READING_BUDGET_UNAVAILABLE",true,/gián đoạn/],
])test(code,()=>{
 const result=readingError(503,code);
 assert.equal(result.retry,retry);
 assert.match(result.message,match);
 assert.match(result.message,/không trừ lượt cá nhân/);
});
test("personal allowance stays distinct",()=>{
 assert.match(readingError(429,"READING_LIMIT").message,/đang xử lý/);
 assert.doesNotMatch(readingError(503).message,/không trừ/);
});

test("canReadDraw and build flag permit production readings only when explicitly enabled", () => {
  assert.equal(canReadDraw(true, true, id, true), true);
  assert.equal(canReadDraw(true, false, id, true), false);
  assert.equal(canReadDraw(true, true, "guest:" + id, true), false);
  assert.equal(canReadDraw(true, true, id, false), false);
  assert.equal(isReadingAiEnabledInBuild(false, undefined), true);
  assert.equal(isReadingAiEnabledInBuild(true, undefined), false);
  assert.equal(isReadingAiEnabledInBuild(true, "false"), false);
  assert.equal(isReadingAiEnabledInBuild(true, "true"), true);
});
