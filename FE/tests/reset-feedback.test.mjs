import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/lib/sessionApiClient.ts";
import { validPassword, resetError } from "../src/lib/resetFeedback.ts";
test("password requirements",()=>{
  for(const value of ["Short1","lowercase1","UPPERCASE1","MissingDigit"]) assert.equal(validPassword(value),false);
  assert.equal(validPassword("Example1"),true);
});
for(const [status,step,pattern] of [[400,"save",/hết hạn/],[409,"save",/phải khác/],[0,"verify",/kết nối/],[503,"save",/đăng nhập/],[429,"send",/quá nhiều/]]){
  test(step+" "+status,()=>{
    const result=resetError(status?new ApiError(status,"fixture"):new TypeError(),step);
    assert.match(result.message,pattern);
    assert.equal(result.invalidCode,status===400);
  });
}
