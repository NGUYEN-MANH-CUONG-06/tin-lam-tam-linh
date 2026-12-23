const test = require("node:test");
const assert = require("node:assert/strict");
const repository = require("../src/repositories/xin-xam.repository");
const { listXamCatalogForRequest } = require("../src/services/reflection.service");

test("configured original catalog draws from the exact full system pool, independent of topic", async (context) => {
  const originalList = repository.listCatalog;
  const originalUnified = repository.listUnifiedCatalog;
  const cards = Array.from({ length: 100 }, (_, index) => ({ stick_number: index + 1 }));
  const calls = [];
  repository.listCatalog = async (...args) => { calls.push(["exact", ...args]); return cards; };
  repository.listUnifiedCatalog = async (...args) => { calls.push(["unified", ...args]); return []; };
  context.after(() => {
    repository.listCatalog = originalList;
    repository.listUnifiedCatalog = originalUnified;
  });

  const first = await listXamCatalogForRequest({ region: "Toàn quốc", topic: "Gia đình" }, "NATIONWIDE", "TLTL_ORIGINAL_100_V1:1.0.1-draft");
  const second = await listXamCatalogForRequest({ region: "Toàn quốc", topic: "Công việc" }, "NATIONWIDE", "TLTL_ORIGINAL_100_V1:1.0.1-draft");
  assert.equal(first.length, 100);
  assert.equal(second.length, 100);
  assert.deepEqual(calls, [
    ["exact", "TLTL_ORIGINAL_100_V1:1.0.1-draft", "NATIONWIDE"],
    ["exact", "TLTL_ORIGINAL_100_V1:1.0.1-draft", "NATIONWIDE"],
  ]);
});

test("unset catalog routing preserves existing topic pools and regional behavior", async (context) => {
  const originalList = repository.listCatalog;
  const originalUnified = repository.listUnifiedCatalog;
  const calls = [];
  repository.listCatalog = async (...args) => { calls.push(["exact", ...args]); return []; };
  repository.listUnifiedCatalog = async (...args) => { calls.push(["unified", ...args]); return []; };
  context.after(() => {
    repository.listCatalog = originalList;
    repository.listUnifiedCatalog = originalUnified;
  });

  await listXamCatalogForRequest({ region: "Toàn quốc", topic: "Bình an" }, "NATIONWIDE", undefined);
  await listXamCatalogForRequest({ region: "Bắc Bộ", topic: "Công việc" }, "NORTH", "TLTL_ORIGINAL_100_V1:1.0.1-draft");
  assert.deepEqual(calls, [
    ["unified", "Bình an"],
    ["exact", "NORTH:Công việc", "NORTH"],
  ]);
});

test("original catalog stays unavailable until all 100 cards are published", async (context) => {
  const originalList = repository.listCatalog;
  repository.listCatalog = async () => Array.from({ length: 99 }, (_, index) => ({ stick_number: index + 1 }));
  context.after(() => { repository.listCatalog = originalList; });
  const cards = await listXamCatalogForRequest(
    { region: "Toàn quốc", topic: "Bình an" },
    "NATIONWIDE",
    "TLTL_ORIGINAL_100_V1:1.0.1-draft",
  );
  assert.deepEqual(cards, []);
});

const algorithm = require("../src/services/xin-xam-algorithm");
const catalog = require("../data/xin-xam/tltl-original-100-v1.json");
const originalType = catalog.systemId + ":" + catalog.datasetVersion;
const cards163 = catalog.records.map(r=>({
  id:String(r.id), stick_number:r.id, xam_type:originalType, region:"NATIONWIDE",
  category:catalog.systemId, fortune_level:r.grade, poem:r.poem,
  meaning:r.centralMeaning, advice:r.practicalAdvice[0], editorial_metadata:{topics:r.topics}
}));

// Load the real service with a controlled configuration and observe the exact
// array passed to the random selector. No database or provider calls.
function fixture163(t, type, rows) {
  const servicePath = require.resolve("../src/services/reflection.service");
  const envPath = require.resolve("../src/config/env");
  const oldService = require.cache[servicePath], oldEnv = require.cache[envPath];
  const pools = [];
  t.mock.method(repository,"listCatalog",async()=>rows);
  t.mock.method(repository,"listUnifiedCatalog",async()=>rows);
  t.mock.method(repository,"createDraw",async data=>({
    id:"test", created_at:new Date(),xin_xam:rows.find(row=>row.id===data.xin_xam_id)
  }));
  t.mock.method(algorithm,"selectUniformXamCard",pool=>{
    pools.push(pool.map(row=>row.stick_number));
    return pool[pool.length-1];
  });
  try {
    require.cache[envPath]={...oldEnv,exports:{...oldEnv.exports,XIN_XAM_CATALOG_TYPE:type}};
    delete require.cache[servicePath];
    return {service:require(servicePath),pools};
  } finally {
    require.cache[servicePath]=oldService;
    require.cache[envPath]=oldEnv;
  }
}
for(const topic of algorithm.XIN_XAM_TOPICS){
  test("availability and actual draw use all 100 original cards: "+topic,async t=>{
    const {service,pools}=fixture163(t,originalType,cards163);
    const input={topic,region:"Toàn quốc"};
    assert.equal((await service.getXamAvailability(input)).count,100);
    const result=await service.drawXam("fixture",input);
    assert.deepEqual(pools,[Array.from({length:100},(_,i)=>i+1)]);
    assert.equal(result.stickNumber,"100");
  });
}
for(const [name,rows] of [["missing",cards163.slice(1)],["duplicate",[cards163[1],...cards163.slice(1)]]]){
  test("no draw with "+name+" original number",async t=>{
    const {service,pools}=fixture163(t,originalType,rows);
    const input={topic:"Gia đình",region:"Toàn quốc"};
    assert.equal((await service.getXamAvailability(input)).available,false);
    await assert.rejects(service.drawXam("fixture",input),/Chưa có thẻ/);
    assert.equal(pools.length,0);
  });
}
for(const [type,region] of [[undefined,"Toàn quốc"],["OTHER:v1","Toàn quốc"],[originalType,"Bắc Bộ"]]){
  test("retain topic filter for "+region+" "+type,async t=>{
    const {service,pools}=fixture163(t,type,cards163);
    const input={region,topic:"Học tập"};
    const expected=algorithm.filterCardsByTopic(cards163,input.topic).map(c=>c.stick_number);
    assert.ok(expected.length>0 && expected.length<100);
    assert.equal((await service.getXamAvailability(input)).count,expected.length);
    await service.drawXam("fixture",input);
    assert.deepEqual(pools,[expected]);
  });
}
