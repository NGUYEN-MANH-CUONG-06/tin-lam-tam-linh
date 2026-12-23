import test from "node:test";
import assert from "node:assert/strict";
import {isPublishableXamCard as eligible} from "../../shared/xin-xam-publication.mjs";
const meta = {systemId:"TLTL_ORIGINAL_100_V1",contentType:"ORIGINAL",contentVersion:"v1",
  authoringMethod:"AI_ASSISTED_EDITORIAL_DRAFT", reviewStatus:"APPROVED",humanApproved:true};
const card = {xam_type:meta.systemId+":v1",active:true,verified:true,editorial_status:"PUBLISHED",
  source:"https://example.org/1",poem:"a\nb\nc\nd",interpretations:["meaning","advice"],editorial_metadata:meta};
test("matching original with no borrowed URL",()=>assert.ok(eligible({...card,source:null})));
test("legacy HTTPS catalog",()=>assert.ok(eligible({...card,xam_type:"NORTH:test",editorial_metadata:null})));
test("original missing metadata despite URL",()=>assert.equal(eligible({...card,editorial_metadata:null}),false));
test("original with unrelated type",()=>assert.equal(eligible({...card,xam_type:"other:v1"}),false));
test("original without version suffix",()=>assert.equal(eligible({...card,xam_type:meta.systemId}),false));
for(const change of [{systemId:"OTHER"},{contentVersion:"v2"},{datasetVersion:"v2"},{reviewStatus:"DRAFT"},
 {humanApproved:false},{contentType:"OTHER"},{authoringMethod:""}]){
 test("inconsistent "+JSON.stringify(change),()=>assert.equal(eligible({...card,editorial_metadata:{...meta,...change}}),false));
}
