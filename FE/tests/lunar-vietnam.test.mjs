import test from 'node:test';
import assert from 'node:assert/strict';
import {getUpcomingReminders} from '../src/data/reminderData.ts';
for (const zone of ['Asia/Ho_Chi_Minh','America/Los_Angeles','Pacific/Auckland']) {
  test('Vietnam midnight '+zone,()=>{
    const old=process.env.TZ, original=Date.now;
    try {
      process.env.TZ=zone;
      const read=()=>getUpcomingReminders({firstDay:true,fullMoon:true})[0];
      Date.now=()=>Date.parse('2026-02-16T16:59:59Z');
      assert.equal(read().daysAway,1);
      Date.now=()=>Date.parse('2026-02-16T17:00:00Z');
      assert.equal(read().daysAway,0);
      assert.equal(read().date.getDate(),17);
      assert.equal(read().id,'first:2026-2-17');
    } finally {Date.now=original;if(old===undefined) delete process.env.TZ; else process.env.TZ=old;}
  });
}
