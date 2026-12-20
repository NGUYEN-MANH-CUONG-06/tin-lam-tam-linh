import test from "node:test";
import assert from "node:assert/strict";
import {historyAnchor,historyWindow,historyCounts} from "../src/lib/moodHistory.ts";
const summary={total:5,byMood:[{mood:"An yên",count:3},{mood:"Vui vẻ",count:2}],
 byDay:[{day:"2026-12-01",count:5},{day:"2026-12-02",count:0}]};
test("same month resumes today",()=>assert.equal(historyAnchor("2026-12-07","2026-12-20","month"),null));
test("older week retained",()=>assert.equal(historyAnchor("2026-12-07","2026-12-20","week"),"2026-12-07"));
test("year boundary",()=>assert.equal(historyAnchor("2026-12-31","2027-01-01","week"),null));
test("empty",()=>assert.deepEqual(historyWindow(1,20,0),{target:1,first:0,end:0}));
test("partial last page",()=>assert.deepEqual(historyWindow(2,20,23),{target:2,first:21,end:23}));
test("removed last page",()=>assert.deepEqual(historyWindow(3,20,40),{target:2,first:21,end:40}));
test("invalid totals",()=>assert.throws(()=>historyWindow(1,20,-1)));
test("active days only",()=>assert.equal(historyCounts(summary,"",5),1));
test("filter keeps period days",()=>assert.equal(historyCounts(summary,"An yên",3),1));
test("empty filter result",()=>assert.equal(historyCounts(summary,"Cô đơn",0),1));
test("incorrect filtered total",()=>assert.throws(()=>historyCounts(summary,"An yên",5)));
test("inconsistent daily total",()=>assert.throws(()=>historyCounts({...summary,byDay:[]},"",5)));
