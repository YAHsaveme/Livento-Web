// One unbroken beginner journey in the real App (fixture API, NOT a backend): a seller with no
// product adds the first one with an approved fact, chooses it for the session, has the AI script
// "generated" (the fixture writes the text), edits it, saves the draft, reloads the page (reopen),
// approves it and sees the stage preview. Measured at 375, 390, 768 and 1440 px, keyboard-only on the
// smallest. It boots the App exactly like tools/test-script-first.cjs (that file's fixture is reused,
// so both stay in step) on its own port, with stateful products, facts and script drafts that survive
// a reload (localStorage of the fixture page). Tests live in tools/beginner-journey.tests.cjs.
// Nothing here proves the real API, a database, a real AI model or a live broadcast.
// Run: node tools/test-beginner-journey.cjs
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const source = fs.readFileSync(path.join(__dirname, "test-script-first.cjs"), "utf8");
let prefix = source.slice(0, source.indexOf('test("a draft with an approved script opens'));
const swap = (from, to) => {
  if (!prefix.includes(from)) throw new Error(`test-script-first.cjs changed; update: ${from}`);
  prefix = prefix.replace(from, () => to);
};
swap('LIVENTO_SCRIPT_FIRST_PORT || "46270"', 'LIVENTO_BEGINNER_JOURNEY_PORT || "46271"');
swap("tools/.script-first-app-preview.html", "tools/.beginner-journey-app-preview.html");

// Stateful fixture: products with their facts, the session's products and the script drafts are kept
// in localStorage so a reload shows what was saved, like a real reopen would.
swap(
  "api.checkGateway=async()=>{api.mode='connected';return 'connected'};",
  `const KEY='livento.fixture.journey';
let texts={}, pstate=null, ver=1, claimSeq=0;
try{const s=JSON.parse(localStorage.getItem(KEY)||'null'); if(s){products.splice(0,products.length,...s.products);sessionIDs=s.sessionIDs;texts=s.texts;pstate=s.pstate;ver=s.ver;claimSeq=s.claimSeq;}}catch{}
const persist=()=>localStorage.setItem(KEY,JSON.stringify({products,sessionIDs,texts,pstate,ver,claimSeq}));
const sync=(p)=>{p.approved_claims=p.claims.filter(c=>c.status==='approved').length;p.pending_claims=p.claims.filter(c=>c.status!=='approved').length;};
const prepNow=()=>pstate?{id:'set-1',product_ids:sessionIDs.slice(),items:Object.fromEntries(sessionIDs.map(id=>[id,{state:pstate,current_version_id:'v'+ver,approved_version_id:pstate==='APPROVED'?'v'+ver:undefined,current_version:{id:'v'+ver,display_text:texts[id]||'',spoken_text:texts[id]||''}}])),merchant_scope:{tenant_id:tenant,business_session_id:'s-1',fact_source:'fixture',product_facts_version:'f1',promotion_version:'x'}}:null;
api.setSessionProducts=async(_t,_s,ids)=>{calls.push('set-products');sessionIDs=ids.slice();persist();return {session_id:'s-1',product_ids:ids.slice(),locked:false}};
api.createProduct=async(_t,input)=>{calls.push('createProduct');window.sentProduct=input;const p={id:'np'+products.length,tenant_id:tenant,status:'active',stock:0,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:'',short_description:'',description:'',...input};products.push(p);persist();return p};
api.updateProduct=async(_t,id,input)=>{const i=products.findIndex(p=>p.id===id);products[i]={...products[i],...input};persist();return products[i]};
api.getProduct=async(_t,id)=>products.find(p=>p.id===id)||products[0];
api.createProductClaim=async(_t,id,body)=>{calls.push('claim');const p=products.find(x=>x.id===id);const c={id:'c'+(++claimSeq),product_id:id,claim_type:body.claim_type,claim_text:body.claim_text,status:'draft'};p.claims.push(c);sync(p);persist();return c};
api.updateProductClaim=async(_t,id,cid,body)=>{calls.push('approve-fact');const p=products.find(x=>x.id===id);const c=p.claims.find(x=>x.id===cid);Object.assign(c,body);sync(p);persist();return c};
api.getMerchantPreparation=async()=>{ if(!pstate) throw new ApiError('none','NOT_FOUND',404); return prepNow() };
api.createMerchantPreparation=async()=>{calls.push('create-script');pstate='DRAFT';persist();return prepNow()};
api.startMerchantScriptGeneration=async()=>{
  calls.push('generate');
  for(const id of sessionIDs){const p=products.find(x=>x.id===id);texts[id]='Xin chào cả nhà, hôm nay mình giới thiệu '+p.name+'. '+p.claims.filter(c=>c.status==='approved').map(c=>c.claim_text).join('. ')+'.';}
  ver++;persist();
  return {status:'succeeded',total:sessionIDs.length,done:sessionIDs.length,products:[]};
};
api.saveMerchantPreparationDrafts=async(_t,_s,drafts)=>{calls.push('save-script');window.savedDrafts=drafts;for(const d of drafts)texts[d.product_id]=d.display_text;ver++;persist();return prepNow()};
api.submitMerchantPreparation=async()=>{calls.push('review');pstate='REVIEWABLE';persist();return prepNow()};
api.approveMerchantPreparation=async()=>{calls.push('approve');pstate='APPROVED';persist();return prepNow()};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};`,
);

const tests = fs.readFileSync(path.join(__dirname, "beginner-journey.tests.cjs"), "utf8");
const filename = path.join(__dirname, "test-beginner-journey.generated.cjs");
const runner = new Module(filename, module);
runner.filename = filename;
runner.paths = Module._nodeModulePaths(__dirname);
runner._compile(`${prefix}\n${tests}`, filename);
