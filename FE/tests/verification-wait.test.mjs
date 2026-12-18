import {test} from "node:test";
import assert from "node:assert/strict";
import {secondsUntil} from "../src/hooks/useVerificationWait.ts";
for(const [delta,expected] of [[60000,60],[59001,60],[59000,59],[1,1],[0,0],[-2000,0],[70000,60]]){
 test("resend timer "+delta,()=>assert.equal(secondsUntil(100000,100000-delta),expected));
}
