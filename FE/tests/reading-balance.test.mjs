import test from "node:test";
import assert from "node:assert/strict";
import {parseBalance} from "../src/lib/readingBalance.ts";
const free={tier:"FREE",limit:1,remaining:1,pending:0,resetInMs:500};
test("free and member",()=>{
 assert.equal(parseBalance(free).remaining,1);
 assert.equal(parseBalance({...free,tier:"TAM_AN",limit:10}).limit,10);
});
for(const patch of [{remaining:-1},{limit:10},{pending:1},{remaining:0.5},{tier:"admin"},{resetInMs:0}])
 test("invalid balance "+JSON.stringify(patch),()=>assert.throws(()=>parseBalance({...free,...patch})));
