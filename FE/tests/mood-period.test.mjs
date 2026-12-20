import test from "node:test";
import assert from "node:assert/strict";
import {startOfPeriod,shiftPeriod,rangeLabel} from "../src/lib/moodPeriod.ts";
const today="2026-12-20";
test("Sunday belongs to Monday's week",()=>assert.equal(startOfPeriod(today,"week"),"2026-12-14"));
test("Monday boundary",()=>assert.equal(startOfPeriod("2026-12-21","week"),"2026-12-21"));
test("leap day",()=>assert.equal(rangeLabel("2024-02-14","month"),"01/02/2024 – 29/02/2024"));
test("new year",()=>assert.equal(rangeLabel("2027-01-01","week"),"28/12/2026 – 03/01/2027"));
test("previous December",()=>assert.equal(shiftPeriod("2026-01-31","month",-1,today),"2025-12-01"));
test("skip no short months",()=>assert.equal(shiftPeriod("2026-03-31","month",-1,today),"2026-02-01"));
for(const period of ["week","month"]){
 test(period+" back then forward returns today",()=>assert.equal(shiftPeriod(shiftPeriod(today,period,-1,today),period,1,today),today));
 test(period+" never moves beyond current period",()=>assert.equal(shiftPeriod(startOfPeriod(today,period),period,1,today),today));
}
