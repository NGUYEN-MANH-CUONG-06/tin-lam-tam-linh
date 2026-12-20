import test from "node:test";
import assert from "node:assert/strict";
import {reminderStatus} from "../src/lib/reminderStatus.ts";
for(const kind of ["lunar","memorial"]){
  test(kind+" loading",()=>assert.match(reminderStatus(undefined,kind),/Đang kiểm tra/));
  test(kind+" unknown",()=>assert.match(reminderStatus(null,kind),/Chưa xác định/));
  test(kind+" disabled independently",()=>assert.match(reminderStatus({lunar:true,memorial:true,push:true,[kind]:false},kind),/Nhắc tự động đang tắt/));
  test(kind+" inbox only",()=>assert.match(reminderStatus({lunar:true,memorial:true,push:false},kind),/thiết bị đang tắt/));
  test(kind+" registration required",()=>assert.match(reminderStatus({lunar:true,memorial:true,push:true},kind),/đăng ký/));
}
