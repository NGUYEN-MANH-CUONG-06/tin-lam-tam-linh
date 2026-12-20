const test=require("node:test"),assert=require("node:assert/strict");
const {schema,occurrence,upcoming}=require("../src/services/memorial-calendar");
const x=schema.parse({fullName:" An ",day:1,month:6,calendar:"LUNAR"});
for(const patch of [{fullName:" "},{month:13},{day:31},{day:0},{time:"24:00"},{user_id:"x"},
  {offsets:[1,1]},{offsets:[-1]},{calendar:"SOLAR",day:31},{calendar:"SOLAR",preferLeap:true}])
  test("reject "+JSON.stringify(patch),()=>assert.equal(schema.safeParse({...x,...patch}).success,false));
test("regular sixth month",()=>assert.equal(occurrence(x,2025),"2025-06-25"));
test("leap sixth month",()=>assert.equal(occurrence({...x,preferLeap:true},2025),"2025-07-25"));
test("fallback to regular",()=>assert.equal(occurrence({...x,preferLeap:true},2026),occurrence(x,2026)));
test("short lunar month",()=>assert.equal(occurrence({...x,month:2,day:30},2025),"2025-03-28"));
test("skip lunar month",()=>assert.equal(occurrence({...x,month:2,day:30,shortMonth:"SKIP"},2025),null));
const solar={...x,calendar:"SOLAR",day:29,month:2};
test("Feb 29",()=>assert.equal(occurrence(solar,2024),"2024-02-29"));
test("Feb fallback",()=>assert.equal(occurrence(solar,2025),"2025-02-28"));
test("Feb skip",()=>assert.equal(occurrence({...solar,shortMonth:"SKIP"},2025),null));
test("VN 8am",()=>assert.deepEqual(upcoming(x,new Date("2025-06-01")).reminders,
 [18,22,24,25].map(d=>"2025-06-"+d+"T01:00:00.000Z")));
test("disabled",()=>assert.deepEqual(upcoming({...x,offsets:[]}).reminders,[]));
test("previous lunar year",()=>assert.equal(upcoming({...x,month:12},new Date("2026-01-01")).date,"2026-01-19"));
test("custom offsets",()=>assert.deepEqual(schema.parse({...x,offsets:[3,0]}).offsets,[3,0]));
