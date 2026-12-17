const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { DAILY_PROVERB_SOURCE } = require("../src/constants/content");
const { cultureContentHash } = require("../src/services/culture-publication");

async function fixtures(db, tag) {
  const published = { active:true, verified:true, editorial_status:"PUBLISHED" };
  const provenance = {contentType:"GROUP_AUTHORED",contentRightsBasis:"Written by the team"};
  const reviewer = await db.users.create({data:{
    full_name:"Reviewer QA", email:tag+"@example.com", password_hash:"disabled", role:"ADMIN",
  }});
  const six = fn => Array.from({length:6}, (_,i)=>fn(i));
  await db.culture_articles.createMany({data:six(i=>{
    const content = {
      contentKind:"article", provenance,
      sections:[{heading:"QA",body:"A published article section with enough content to meet the structural requirement and explain the subject clearly for readers."}],
      review:{reviewerName:"Reviewer QA",reviewedOn:"2026-10-19",note:"Đã rà đúng phiên bản",rightsConfirmed:true,usageRights:"group-authored"},
    };
    content.review.versionHash = cultureContentHash({content,imageUrl:null});
    return {...published,slug:tag+"-article-"+i,title:"Article "+i,content,members_only:false};
  })});
  const rituals = six(i=>({...published,id:randomUUID(),slug:tag+"-ritual-"+i,
    title:"Ritual "+i, content_provenance:provenance,checklists:[{id:"item",label:"Prepare materials"}]}));
  await db.rituals.createMany({data:rituals});
  await db.admin_audit_logs.createMany({data:rituals.map(row=>({
    actor_id:reviewer.id,target_type:"rituals",target_id:row.id,action:"CONTENT_REVIEW_UPDATED",
    details:{after:{verified:true},rightsConfirmed:true,reviewNote:"Đã rà nội dung"},
  }))});
  await db.calendar_events.createMany({data:Array.from({length:5},(_,i)=>({
    ...published,title:tag+"-event-"+i,day:i+1,month:1,
  }))});
  await db.proverbs.createMany({data:Array.from({length:365},(_,i)=>({
    active:true,verified:true,content:tag+"-proverb-"+i,meaning:"QA "+i,
    source:DAILY_PROVERB_SOURCE,category:"Đức tính",
  }))});
}

test("culture, ritual, and calendar catalogs are publicly readable", async () => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  if (process.env.NODE_ENV !== "test" || process.env.DATABASE_URL !== url.href ||
      url.protocol !== "postgresql:" || url.host !== "127.0.0.1:55432" ||
      url.pathname !== "/tin_lam_test" || url.search || url.hash) throw Error("Local test DB required");
  const tag = "qa-"+randomUUID();
  const client = require("../src/config/create-prisma-client")(url.href);
  const filters = {
    culture_articles:{slug:{startsWith:tag}},rituals:{slug:{startsWith:tag}},
    calendar_events:{title:{startsWith:tag}},proverbs:{content:{startsWith:tag}},
  };
  const scoped = client.$extends({query:{$allModels:{$allOperations({model,operation,args,query}){
    if (filters[model] && ["count","findMany","findFirst"].includes(operation))
      args.where = {AND:[args.where || {},filters[model]]};
    return query(args);
  }}}});
  const rollback = new Error("Rollback QA");
  const key = "__tinLamTamLinhPrisma";
  assert.equal(globalThis[key],undefined);
  try {
    await scoped.$transaction(async tx=>{
      await fixtures(tx,tag);
      globalThis[key] = tx;
      const app = require("../src/app");
      assert.equal(require("../src/config/prisma"),tx);
      await check(app,tag);
      throw rollback;
    },{timeout:30000});
  } catch(error) {
    if(error!==rollback) throw error;
    assert.equal(await client.proverbs.count({where:filters.proverbs}),0);
  } finally {
    delete globalThis[key];
    await client.$disconnect();
  }
});

async function check(app,tag) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  async function read(response) {
    assert.equal(response.status,200,response.url);
    return response.json();
  }
  try {
    const culture = await fetch(`${baseUrl}/api/content/culture`).then(read);
    assert.ok(culture.data.items.length >= 6);
    const article = await fetch(`${baseUrl}/api/content/culture/${tag}-article-0`).then(read);
    assert.equal(article.data.id, tag+"-article-0");
    const rituals = await fetch(`${baseUrl}/api/content/rituals`).then(read);
    assert.ok(rituals.data.items.length >= 6);
    const calendar = await fetch(`${baseUrl}/api/content/calendar/events`).then(read);
    assert.ok(calendar.data.items.length >= 5);
    const daily = await fetch(`${baseUrl}/api/content/daily-proverb?date=2026-10-08`).then(read);
    assert.equal(daily.data.date, "2026-10-08");
    assert.equal(daily.data.cycleLength, 365);
    assert.equal(daily.data.verified, true);
    assert.ok(daily.data.content);
    assert.ok(daily.data.meaning);
    assert.match(daily.data.source.url, /ReML-AI\/VIVID/);
    const reflectionProverb = await fetch(`${baseUrl}/api/content/reflection-proverb?context=XAM`).then(read);
    assert.ok(reflectionProverb.data.content);
    assert.ok(reflectionProverb.data.meaning);
    assert.equal(reflectionProverb.data.verified, true);
  } finally {
    await new Promise(resolve=>server.close(resolve));
  }
}
