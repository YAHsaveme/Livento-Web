// P0-FB-021 Web: truthful merchant outcomes. Renders the real RescueControls (with the real hook,
// adapters and fencing), UsagePanel LiveCreditBlock and CommandCenter against an isolated Vite
// dev server (or explicit LIVENTO_VISUAL_BASE_URL) at 1440 and 390 px. The
// only mock is window.fetch, which serves the API's golden fixtures
// (tests/fixtures/merchantOutcomes, exact bodies of the real handlers). Screenshots go to the
// git-ignored output/ directory.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { withFixtureServer } = require("./merchant-outcomes-server.cjs");
const output = path.resolve(__dirname, "../../../output/playwright/021-merchant-outcomes");
const fixtureDir = path.resolve(__dirname, "../tests/fixtures/merchantOutcomes");
const fixture = (name) => fs.readFileSync(path.join(fixtureDir, name + ".json"), "utf8");
const fixtures = Object.fromEntries(
  fs
    .readdirSync(fixtureDir)
    .map((f) => [f.replace(/\.json$/, ""), JSON.parse(fixture(f.slice(0, -5)))]),
);

const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="livento-fixture" content="merchant-outcomes-021"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main>
<script type="module">
window.__fixtureState={status:'loading'};
const fail=(error)=>{window.__fixtureState={status:'error',error:String(error?.stack||error?.message||error)};};
window.addEventListener('error',event=>fail(event.error||event.message));
window.addEventListener('unhandledrejection',event=>fail(event.reason));
try {
const {default:React}=await import('react');
const {createRoot}=await import('react-dom/client');
await import('/src/styles.scss'); await import('/src/studio-experience.scss');
const {RescueControls}=await import('/src/components/RescueControls.tsx');
const {LiveCreditBlock}=await import('/src/components/budget/LiveCreditBlock.tsx');
const {CommandCenter}=await import('/src/components/CommandCenter.tsx');
const {api}=await import('/src/api.ts');
const {addPending}=await import('/src/features/merchant-outcomes/pendingCommands.ts');
const {metrics,aiHosts,aiConfigs,streams}=await import('/src/mockData.ts');
const params=new URL(location.href).searchParams;
const caseName=params.get('case');
const cfg=JSON.parse(window.name||'{}'); // {routes:{...}, pending:[...], flag:bool}
const exp=Math.floor(Date.now()/1000)+3600;
const jwt='h.'+btoa(JSON.stringify({sub:'user-visual',exp})).replace(/=+$/,'')+'.s';
api.setTokens({access_token:jwt,refresh_token:'x',expires_in:3600});
const TENANT='11111111-1111-4111-8111-111111111111', SESSION='22222222-2222-4222-8222-222222222222';
window.__requests=[]; window.__seq={};
const realFetch=window.fetch.bind(window);
window.fetch=async(input,init)=>{
  const url=String(input);
  if(!url.includes('/api/v1/')) return realFetch(input,init);
  const method=(init&&init.method)||'GET';
  window.__requests.push(method+' '+url);
  const hit=Object.entries(cfg.routes||{}).filter(([k])=>k.startsWith('POST ')?(method==='POST'&&url.includes(k.slice(5))):(method==='GET'&&url.includes(k))).sort((x,y)=>y[0].length-x[0].length)[0];
  if(!hit) return new Response(JSON.stringify({success:false,error:{code:'NOT_MOCKED',message:'x'}}),{status:500,headers:{'content-type':'application/json'}});
  const v=hit[1];
  let status,body,dl=0;
  if(Array.isArray(v)){[status,body]=v;dl=v[2]||0;}
  else { const n=(window.__seq[hit[0]]=(window.__seq[hit[0]]||0)); const item=v.seq[Math.min(n,v.seq.length-1)]; window.__seq[hit[0]]=n+1; [status,body]=item; dl=item[2]||0; }
  if(dl) await new Promise(r=>setTimeout(r,dl));
  if(method==='POST'&&init&&typeof init.body==='string'){try{const rq=JSON.parse(init.body);if(rq.command_id&&body&&body.data&&body.data.outcome){body={...body,data:{...body.data,outcome:{...body.data.outcome,command_id:rq.command_id,command:rq.command}}};}}catch(e){}}
  return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
};
for(const p of cfg.pending||[]) addPending(window.sessionStorage,{userID:'user-visual',tenantID:TENANT,sessionID:SESSION,generation:'3'},p);
const noop=()=>{};
const stream={...streams[0],id:SESSION,status:'live',platform:'facebook'};
const {saveBinding}=await import('/src/features/merchant-outcomes/pendingCommands.ts');
const {createRunAction}=await import('/src/features/studio-actions/runAction.ts');
const {createRuntimeActions}=await import('/src/features/studio-actions/runtime.ts');
const {sendExecutionCommand}=await import('/src/features/studio-actions/runtime.ts');
window.__toasts=[]; window.__acts=[];
window.__send=(command)=>sendExecutionCommand(TENANT,SESSION,command,'3',{flag:true}).then(()=>'ok',(e)=>e.name+':'+e.message);
const realActions=createRuntimeActions({outcomesFlag:true,
  runAction:createRunAction({setBusyAction:()=>{},setToast:(m)=>window.__toasts.push(m),addActivity:(t,d,s,tone)=>window.__acts.push(tone),setConnection:()=>{}}),
  upsertStream:()=>{},refreshProfessionalStudio:async()=>{},activeTenantID:TENANT,selectedStream:{id:SESSION,status:'live',platform:'facebook'},selectedAvatarID:'',
  setRuntimeSession:()=>{},setRuntimeCatalog:()=>{},setMerchantPreparation:()=>{},setMerchantPreparationBinding:()=>{},setRuntimeMediaSources:()=>{},liveAvatarHealth:null,setLiveAvatarSession:()=>{},setLiveAvatarMediaToken:()=>{}});
if(cfg.binding) saveBinding(window.sessionStorage,{userID:'user-visual',tenantID:TENANT,sessionID:SESSION},{generation:cfg.bindingGeneration||'3'});
const lateResponse=(command)=>({replayed:false,outcome:{tenant_id:TENANT,business_session_id:SESSION,runtime_session_id:'rt-0001',generation:'3',command_id:'cmd-late',command,actor_id:'a',requested_at:'2026-10-05T10:00:00Z',status:'applied',result_at:'2026-10-05T10:00:01Z',effect:'closing_started'}});
const delayedCommand=(command,gen,onOutcome,onIssued)=>{onIssued('cmd-late');return new Promise((res)=>{window.__finishCmd=()=>{onOutcome(lateResponse(command));res(undefined);};});};
function Wrapper(){
  const [sid,setSid]=React.useState(SESSION); const [rk,setRk]=React.useState('rt-0001');
  window.__setStream=setSid; window.__setRk=setRk;
  const st={...streams[0],id:sid,status:'live',platform:'facebook'};
  return React.createElement(RescueControls,{tenantID:TENANT,stream:st,runtimeKey:rk,canOperate:true,busyAction:null,
    onCommand:cfg.delayCmd?delayedCommand:cfg.realCommands?realActions.runRescueCommand:async(c,g)=>{window.__cmdGen=g;},onForceEmergencyStop:noop,merchantOutcomes:cfg.flag});
}
const rescue=()=>React.createElement(Wrapper);
const summary={balance_ms:5400500,granted_ms:100*3600000,used_ms:1800000,outstanding_lease_ms:60000,
 sessions:[{business_session_id:'0123456789abcdef',generation:'g1',billed_ms:1800000,settled_through:'2026-10-03T01:00:00Z',stop_reason:'entitlement_exhausted',finalized:true},
 {business_session_id:'fedcba9876543210',generation:'g1',billed_ms:5,settled_through:null,stop_reason:null,finalized:false}],
 last_adjustment:{reason_code:'support_credit',direction:'credit',amount_ms:600000,created_at:'2026-10-02T10:00:00Z'}};
const command=(flag,viewers=0)=>React.createElement(CommandCenter,{metrics,selectedStream:streams[0],activeHost:aiHosts[0],activeConfig:aiConfigs[0],readiness:50,viewerCount:viewers,activity:[],connection:'connected',busyAction:null,scriptText:'',onScriptChange:noop,onCreateStream:noop,onMediaJob:noop,onRoutePlatform:noop,onEvaluate:noop,entitlementExhausted:true,merchantOutcomes:flag});
const lc=(state,flag)=>React.createElement(LiveCreditBlock,{state,merchantOutcomes:flag});
const el={
  rescue:()=>rescue(),'cmd-viewers-unknown':()=>command(true,null),'cmd-viewers-zero-flagoff':()=>command(false,0),
  'lc-ready':()=>lc({kind:'ready',summary},true),
  'lc-disabled':()=>lc({kind:'off'},true),
  'lc-outage':()=>lc({kind:'unavailable'},true),
  'lc-ready-flagoff':()=>lc({kind:'ready',summary},false),
  'cmd-banner':()=>command(true),
  'cmd-banner-flagoff':()=>command(false),
}[cfg.component||'rescue']();
function Mounted(){
  React.useLayoutEffect(()=>{if(window.__fixtureState.status!=='error') window.__fixtureState={status:'ready'};},[]);
  return el;
}
createRoot(document.getElementById('fixture'),{onUncaughtError:fail}).render(React.createElement(Mounted));
} catch(error) { fail(error); }
</script></body></html>`;

const ok = (body) => [200, body];
const exec = (hold, sequence = 30, generation = "3") => ({
  success: true,
  data: {
    state: {
      tenant_id: "11111111-1111-4111-8111-111111111111",
      business_session_id: "22222222-2222-4222-8222-222222222222",
      runtime_session_id: "rt-0001",
      generation,
      sequence,
      phase: "selling",
      runtime_ready: true,
      first_ai_broadcast: true,
      ...(hold == null ? {} : { hold }),
    },
    capabilities: {
      version: "p0.execution.v1",
      available: [
        "command.hold",
        "command.resume",
        "command.interrupt",
        "command.end",
        "command.emergency_end",
        "merchant.outcomes.v1",
      ],
    },
  },
});
const OUT = "/ai-runtime/sessions/22222222-2222-4222-8222-222222222222/outcomes";
const CMD = "/ai-runtime/sessions/22222222-2222-4222-8222-222222222222/execution/commands/";
const EXEC = "/ai-runtime/sessions/22222222-2222-4222-8222-222222222222/execution";
const B = "33333333-3333-4333-8333-333333333333";
const SID = "22222222-2222-4222-8222-222222222222";
const forB = (obj) => JSON.parse(JSON.stringify(obj).split(SID).join(B));
const OUTB = OUT.replace(SID, B);
const EXECB = EXEC.replace(SID, B);
const waitText = (page, re, timeout = 8000) =>
  page.waitForFunction(
    ([src, flags]) => new RegExp(src, flags).test(document.querySelector("#fixture").innerText),
    [re.source, re.flags],
    { timeout },
  );
const withRoutes = (outcomesRes, extra = {}, hold = { held: false }) => ({
  flag: true,
  routes: {
    [OUT]: outcomesRes,
    [CMD + "cmd-0001"]: ok(fixtures.command_pending),
    [EXEC]: ok(exec(hold)),
    ...extra,
  },
});
const err = (name, status) => [status, fixtures[name]];
const ENDED = "terminal_ended";

// name -> { config, checks(body, page) }
const cases = {
  "ended-lag": {
    config: withRoutes(ok(fixtures[ENDED])),
    check: (body) => {
      assert.match(body, /Kết thúc bình thường theo yêu cầu của bạn/);
      assert.match(body, /Đang đồng bộ trạng thái phiên/);
      assert.match(body, /Trạng thái phiên \(kinh doanh\): live/);
      assert.match(body, /Dọn dẹp: Đã dọn dẹp xong/);
      assert.match(body, /Chưa đọc được trạng thái thực thi|Phiên AI đã có bản ghi kết thúc/);
      assert.match(body, /chưa có số liệu \(không phải 0\)/);
      assert.doesNotMatch(body, /Đã đồng bộ/);
      assert.doesNotMatch(body, /\b0 người xem|doanh thu: 0|đơn hàng: 0/i);
    },
  },
  "failed-cleanup": {
    config: withRoutes(ok(fixtures.terminal_failed)),
    check: (body) => {
      assert.match(body, /Thất bại/);
      assert.match(body, /Mất kết nối với bộ điều khiển AI/);
      assert.match(body, /Đang thử dọn dẹp lại/);
      assert.match(body, /Đã đồng bộ lúc/);
      assert.doesNotMatch(body, /Đã kết thúc\b/);
    },
  },
  canceled: {
    config: withRoutes(ok(fixtures.terminal_canceled)),
    check: (body) => {
      assert.match(body, /Đã hủy/);
      assert.match(body, /Đã hủy trước khi phát cho người xem/);
    },
  },
  "hold-known": {
    config: withRoutes(ok(fixtures.execution_available_hold), {}, { held: true }),
    check: (body) => {
      assert.match(body, /AI đang tạm giữ/);
      assert.match(body, /Chưa xác nhận người xem trên Facebook/);
      assert.match(body, /Chưa có bản ghi kết thúc/);
      assert.doesNotMatch(body, /Đã đồng bộ|Đã kết thúc/);
    },
  },
  "hold-unknown": {
    config: (() => {
      const f = JSON.parse(JSON.stringify(fixtures.execution_available_hold));
      delete f.data.execution.data.hold;
      return withRoutes(ok(f), {}, null);
    })(),
    check: async (body, page) => {
      assert.match(body, /Chưa rõ trạng thái tạm giữ AI/);
      assert.doesNotMatch(body, /AI không tạm giữ/);
      assert.equal(
        await page.getByRole("button", { name: /Tạm giữ AI|Tiếp tục AI/ }).isDisabled(),
        true,
      );
    },
  },
  outage: {
    config: withRoutes(err("error_unavailable", 503)),
    check: async (body, page) => {
      assert.match(body, /Chưa cập nhật được/);
      assert.doesNotMatch(body, /chưa được bật/);
      assert.doesNotMatch(body, /Đã kết thúc|Kết thúc bình thường/);
      await page.getByRole("button", { name: "Thử lại" }).waitFor();
    },
  },
  disabled: {
    config: withRoutes(err("error_disabled", 503)),
    check: (body) => {
      assert.match(body, /chưa được bật/);
      assert.doesNotMatch(body, /Chưa cập nhật được/);
    },
  },
  "cmd-pending": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {}, { held: false }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    check: (body) => {
      assert.match(body, /Kết thúc: chưa xác nhận kết quả \(đang chờ\)/);
      assert.doesNotMatch(body, /đã áp dụng/);
      assert.doesNotMatch(body, /bị từ chối/);
    },
    after: (requests) => {
      assert.equal(requests.filter((r) => r.startsWith("POST")).length, 0, "never auto-resubmits");
      assert.ok(requests.some((r) => r.includes(CMD + "cmd-0001?expected_generation=3")));
    },
  },
  "cmd-applied": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: ok(fixtures.command_applied),
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    check: (body) => {
      assert.match(body, /Kết thúc: đã áp dụng · Đang kết thúc \(chưa hoàn tất\)/);
      assert.doesNotMatch(body, /Đã kết thúc\b/);
    },
  },
  "cmd-rejected": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: ok(fixtures.command_rejected),
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    check: (body) => {
      assert.match(body, /Kết thúc: bị từ chối \(stale_generation\)/);
      assert.doesNotMatch(body, /đã áp dụng/);
    },
  },
  "cmd-unavailable": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: ok(fixtures.command_unavailable),
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    check: (body) => assert.match(body, /chưa đọc được kết quả lệnh/),
  },
  "flag-off": {
    config: { ...withRoutes(ok(fixtures[ENDED])), flag: false },
    check: async (body, page) => {
      assert.equal(await page.getByTestId("merchant-outcomes").count(), 0);
      assert.match(body, /Điều khiển cứu hộ người dẫn AI/);
    },
    after: (requests) =>
      assert.equal(
        requests.filter((r) => /\/outcomes|\/execution\/commands\//.test(r)).length,
        0,
        "flag off makes no new request",
      ),
  },
  "no-capability": {
    // flag ON but the backend does not advertise merchant.outcomes.v1: pre-021 behavior.
    config: (() => {
      const c = withRoutes(ok(fixtures[ENDED]), { [EXEC]: ok(exec(null)) });
      c.routes[EXEC][1].data.capabilities.available = ["command.hold"];
      return c;
    })(),
    check: async (body, page) => {
      assert.equal(await page.getByTestId("merchant-outcomes").count(), 0);
      assert.match(body, /AI không tạm giữ/, "old display: Hold omitted reads as not held");
      assert.equal(
        await page.getByRole("button", { name: "Tạm giữ AI" }).isDisabled(),
        false,
        "old behavior: Hold usable when command.hold is advertised",
      );
      assert.doesNotMatch(body, /Chưa rõ trạng thái tạm giữ AI/);
    },
    after: (requests) =>
      assert.equal(
        requests.filter((r) => /\/outcomes/.test(r)).length,
        0,
        "no capability, no read",
      ),
  },

  // ---- Codex review round 1 (fee8d9f) regression scenarios ----------------------------
  "runtime-loss-reload": {
    // Reload while the Runtime is down: the durable facade is still read.
    config: {
      flag: true,
      binding: true,
      routes: {
        [OUT]: ok(fixtures[ENDED]),
        [EXEC]: [500, { success: false, error: { code: "RUNTIME_DOWN", message: "x" } }],
      },
    },
    check: (body) => {
      assert.match(body, /Kết thúc bình thường theo yêu cầu của bạn/);
      assert.match(body, /Không đọc được trạng thái AI/);
    },
    after: (requests) =>
      assert.ok(requests.some((r) => r.includes("/outcomes?expected_generation=3"))),
  },
  "runtime-loss-after-confirm": {
    config: {
      flag: true,
      routes: {
        [OUT]: ok(fixtures[ENDED]),
        [EXEC]: {
          seq: [
            ok(exec({ held: false })),
            [500, { success: false, error: { code: "X", message: "x" } }],
          ],
        },
      },
    },
    steps: async (page) => {
      await waitText(page, /Kết thúc bình thường theo yêu cầu của bạn/);
      await page.evaluate(() => window.__setRk("rt-2")); // refresh the hot state: it now fails
      await waitText(page, /Không đọc được trạng thái AI/);
      await page.waitForTimeout(500);
    },
    check: (body) => {
      assert.match(
        body,
        /Kết thúc bình thường theo yêu cầu của bạn/,
        "terminal survives hot-state loss",
      );
      assert.doesNotMatch(body, /Đang tải kết quả phiên/);
    },
  },
  "delayed-command-context-switch": {
    config: {
      flag: true,
      delayCmd: true,
      routes: {
        [OUT]: ok(fixtures.terminal_not_recorded),
        [EXEC]: ok(exec({ held: false })),
        [OUTB]: ok(forB(fixtures[ENDED])),
        [EXECB]: ok(forB(exec({ held: false }))),
      },
    },
    steps: async (page) => {
      await page.getByRole("button", { name: "Kết thúc" }).click();
      await waitText(page, /Kết thúc: đang gửi/);
      await page.evaluate((id) => window.__setStream(id), B); // operator switches to session B
      await waitText(page, /Kết thúc bình thường theo yêu cầu của bạn/);
      const count = () =>
        page.evaluate(
          (sid) => window.__requests.filter((r) => r.includes("/sessions/" + sid + "/")).length,
          SID,
        );
      const before = await count();
      await page.evaluate(() => window.__finishCmd()); // session A command finishes late
      await page.waitForTimeout(700);
      assert.equal(await count(), before, "A completion starts no read of its own session");
    },
    check: (body) => {
      assert.match(body, /Kết thúc bình thường theo yêu cầu của bạn/, "B keeps its own facts");
      assert.doesNotMatch(body, /đã áp dụng|đang gửi/, "A command never paints in B");
      assert.doesNotMatch(body, /Đang tải kết quả phiên/);
    },
  },
  "two-pending-ids": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: ok(fixtures.command_applied),
      [CMD + "cmd-0002"]: ok(
        JSON.parse(
          JSON.stringify(fixtures.command_rejected)
            .split("cmd-0001")
            .join("cmd-0002")
            .split('"command":"end"')
            .join('"command":"hold"'),
        ),
      ),
    }),
    pending: [
      { command_id: "cmd-0001", command: "end" },
      { command_id: "cmd-0002", command: "hold" },
    ],
    check: (body) => {
      assert.match(body, /Kết thúc: đã áp dụng/);
      assert.match(body, /Tạm giữ AI: bị từ chối \(stale_generation\)/);
    },
    after: (requests) => {
      assert.ok(requests.some((r) => r.includes("cmd-0001?")));
      assert.ok(requests.some((r) => r.includes("cmd-0002?")));
      assert.equal(requests.filter((r) => r.startsWith("POST")).length, 0);
    },
  },
  "outage-after-terminal": {
    config: withRoutes({ seq: [ok(fixtures[ENDED]), err("error_unavailable", 503)] }),
    steps: async (page) => {
      await waitText(page, /Kết thúc bình thường theo yêu cầu của bạn/);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await waitText(page, /Chưa cập nhật được/);
    },
    check: (body) => {
      assert.match(body, /Kết thúc bình thường theo yêu cầu của bạn/);
      assert.match(body, /dữ liệu cũ lúc/);
      assert.doesNotMatch(body, /chưa được bật|Đang tải kết quả phiên/);
    },
  },
  "terminal-unreadable-envelope": {
    config: withRoutes({
      seq: [
        ok(fixtures[ENDED]),
        ok({
          ...fixtures.terminal_unavailable,
          data: { ...fixtures.terminal_unavailable.data, read_at: "2026-10-05T11:30:00Z" },
        }),
      ],
    }),
    steps: async (page) => {
      await waitText(page, /Kết thúc bình thường theo yêu cầu của bạn/);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await waitText(page, /Chưa cập nhật được/);
    },
    check: (body) => {
      assert.match(body, /Kết thúc bình thường theo yêu cầu của bạn/);
      assert.match(body, /dữ liệu cũ lúc [^\n]*:01:00/, "original observation time");
      assert.doesNotMatch(body, /dữ liệu cũ lúc [^\n]*:30:00/, "not the later envelope time");
    },
  },
  "pending-recheck-on-focus": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: { seq: [ok(fixtures.command_pending), ok(fixtures.command_applied)] },
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    steps: async (page) => {
      await waitText(page, /Kết thúc: chưa xác nhận kết quả \(đang chờ\)/);
      await page.getByRole("button", { name: "Kiểm tra lại" }).waitFor();
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await waitText(page, /Kết thúc: đã áp dụng/);
    },
    check: (body) => assert.doesNotMatch(body, /đang chờ/),
  },
  "pending-manual-check": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: { seq: [ok(fixtures.command_pending), ok(fixtures.command_applied)] },
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    steps: async (page) => {
      await waitText(page, /đang chờ/);
      await page.getByRole("button", { name: "Kiểm tra lại" }).click();
      await waitText(page, /Kết thúc: đã áp dụng/);
    },
    check: () => undefined,
  },
  "hold-newest-outcomes": {
    // the legacy read is OLDER (seq 29, not held) than the outcomes fact (seq 30, held)
    config: withRoutes(ok(fixtures.execution_available_hold), {
      [EXEC]: ok(exec({ held: false }, 29)),
    }),
    check: (body) => assert.match(body, /AI đang tạm giữ/),
  },
  "hold-newest-legacy": {
    config: withRoutes(ok(fixtures.execution_available_hold), {
      [EXEC]: ok(exec({ held: false }, 31)),
    }),
    check: (body) => {
      assert.match(body, /AI không tạm giữ/);
      assert.doesNotMatch(body, /AI đang tạm giữ/);
    },
  },
  "viewers-unknown": {
    component: "cmd-viewers-unknown",
    config: { routes: {} },
    check: (body) => {
      assert.match(body, /Chưa có số liệu người xem/);
      assert.doesNotMatch(body, /\b0 người xem/);
    },
  },
  "viewers-zero-flagoff": {
    component: "cmd-viewers-zero-flagoff",
    config: { routes: {} },
    check: (body) => assert.match(body, /0 người xem/),
  },

  // ---- Codex review round 2 (8837bf1) regression scenarios ----------------------------
  "runtime-loss-durable-read-fails": {
    // Runtime disappears (reloadKey change) AND the durable read then fails: the confirmed
    // terminal stays, stale, instead of becoming empty.
    config: {
      flag: true,
      routes: {
        [OUT]: { seq: [ok(fixtures[ENDED]), err("error_unavailable", 503)] },
        [EXEC]: {
          seq: [
            ok(exec({ held: false })),
            [500, { success: false, error: { code: "X", message: "x" } }],
          ],
        },
      },
    },
    steps: async (page) => {
      await waitText(page, /Kết thúc bình thường theo yêu cầu của bạn/);
      await page.evaluate(() => window.__setRk("rt-2"));
      await waitText(page, /Không đọc được trạng thái AI/);
      await waitText(page, /Chưa cập nhật được/);
      await page.waitForTimeout(400);
    },
    check: (body) => {
      assert.match(body, /Kết thúc bình thường theo yêu cầu của bạn/, "terminal kept");
      assert.match(body, /dữ liệu cũ lúc/);
      assert.doesNotMatch(body, /Đang tải kết quả phiên|chưa được bật/);
    },
  },
  "generation-transition": {
    // stale_generation adopts generation 4: the cached generation-3 execution (seq 50) must not
    // win the Hold comparison nor pin a command.
    config: {
      flag: true,
      routes: {
        [EXEC]: {
          seq: [ok(exec({ held: false }, 50, "3")), [200, exec({ held: true }, 1, "4"), 2500]],
        },
        [OUT]: {
          seq: [
            [
              409,
              {
                success: false,
                data: { current_generation: "4" },
                error: { code: "stale_generation", message: "x" },
              },
            ],
            ok(
              JSON.parse(
                JSON.stringify(fixtures.execution_available_hold)
                  .replace('"generation":"3"', '"generation":"4"')
                  .replace('"sequence":30', '"sequence":1'),
              ),
            ),
          ],
        },
      },
    },
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/); // from the newer outcomes fact, gen 4 seq 1
      // the cached generation-3 execution (seq 50) must neither win Hold nor offer commands
      assert.equal(await page.evaluate(() => window.__cmdGen), undefined);
      assert.equal(
        await page.getByRole("button", { name: /Tiếp tục AI|Tạm giữ AI/ }).isDisabled(),
        true,
      );
      await page.waitForFunction(
        () => !document.querySelector("#fixture button[disabled]") || false,
        null,
        { timeout: 8000 },
      );
      await page.getByRole("button", { name: "Tiếp tục AI" }).click();
      await page.waitForFunction(() => window.__cmdGen !== undefined);
      assert.equal(
        await page.evaluate(() => window.__cmdGen),
        "4",
        "command pinned to generation 4",
      );
    },
    check: (body) => {
      assert.doesNotMatch(body, /AI không tạm giữ/);
    },
  },

  // ---- Codex review round 3 (64292cc) regression scenarios ----------------------------
  "switch-with-delayed-b-execution": {
    // A -> B while B execution read is delayed: B must not show A hold/controls.
    config: {
      flag: true,
      routes: {
        [OUT]: ok(fixtures.terminal_not_recorded),
        [EXEC]: ok(exec({ held: true }, 30, "3")),
        [OUTB]: ok(forB(fixtures.terminal_not_recorded)),
        [EXECB]: [200, forB(exec({ held: false }, 5, "3")), 2500],
      },
    },
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/); // A is held
      await page.evaluate((id) => window.__setStream(id), B);
      await page.waitForTimeout(500); // B hot read still pending
      const body = await page.locator("#fixture").innerText();
      assert.doesNotMatch(body, /AI đang tạm giữ/, "A hold never shown as B");
      assert.equal(
        await page.getByRole("button", { name: /Tạm giữ AI|Tiếp tục AI/ }).isDisabled(),
        true,
        "A controls are not B controls",
      );
      assert.equal(await page.getByRole("button", { name: "Kết thúc" }).isDisabled(), true);
      // B own hot state arrives: controls become usable
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("#fixture button")].some(
            (b) => b.textContent.trim() === "Kết thúc" && !b.disabled,
          ),
        null,
        { timeout: 8000 },
      );
    },
    check: () => undefined,
  },
  "hot-sequence-regression": {
    // a hot read at sequence 29 after 31 must not revert Hold
    config: (() => {
      const notExec = JSON.parse(JSON.stringify(fixtures.terminal_not_recorded));
      notExec.data.execution = { availability: "unavailable", reason: "runtime_unreachable" };
      return {
        flag: true,
        routes: {
          [OUT]: ok(notExec),
          [EXEC]: { seq: [ok(exec({ held: true }, 31)), ok(exec({ held: false }, 29))] },
        },
      };
    })(),
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/);
      await page.evaluate(() => window.__setRk("rt-2")); // second hot read: older (seq 29)
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.endsWith("/execution")).length >= 2,
      );
      await page.waitForTimeout(500);
    },
    check: (body) => {
      assert.match(body, /AI đang tạm giữ/);
      assert.doesNotMatch(body, /AI không tạm giữ/);
    },
  },
  "not-recorded-recheck": {
    // right after an unknown POST the audit may not have the row yet: still recoverable
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: {
        seq: [ok(fixtures.command_not_recorded), ok(fixtures.command_applied)],
      },
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    steps: async (page) => {
      await waitText(page, /Kết thúc: hệ thống chưa ghi nhận lệnh này/);
      await page.getByRole("button", { name: "Kiểm tra lại" }).waitFor();
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await waitText(page, /Kết thúc: đã áp dụng/);
    },
    check: (body) => assert.doesNotMatch(body, /chưa ghi nhận lệnh này/),
    after: (requests) => assert.equal(requests.filter((r) => r.startsWith("POST")).length, 0),
  },
  "not-recorded-manual": {
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: {
        seq: [ok(fixtures.command_not_recorded), ok(fixtures.command_applied)],
      },
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    steps: async (page) => {
      await waitText(page, /hệ thống chưa ghi nhận lệnh này/);
      await page.getByRole("button", { name: "Kiểm tra lại" }).click();
      await waitText(page, /Kết thúc: đã áp dụng/);
    },
    check: () => undefined,
  },

  // ---- Codex review round 4 (973a591) regression scenarios ----------------------------
  "accepted-end-real-wiring": {
    // real RescueControls -> real runRescueCommand -> real sender + shared handler; the page's
    // execution read is the one source of the capability
    config: {
      flag: true,
      realCommands: true,
      routes: {
        [OUT]: ok(fixtures.terminal_not_recorded),
        [EXEC]: ok(exec({ held: false })),
        ["POST " + CMD.slice(0, -1)]: ok({
          success: true,
          data: {
            replayed: false,
            outcome: {
              tenant_id: "11111111-1111-4111-8111-111111111111",
              business_session_id: SID,
              runtime_session_id: "rt-0001",
              generation: "3",
              command_id: "x",
              command: "end",
              actor_id: "a",
              requested_at: "2026-10-05T10:00:00Z",
              status: "accepted",
              result_at: "2026-10-05T10:00:01Z",
            },
          },
        }),
      },
    },
    steps: async (page) => {
      await page.getByRole("button", { name: "Kết thúc" }).waitFor();
      await page.waitForFunction(() =>
        [...document.querySelectorAll("#fixture button")].some(
          (b) => b.textContent.trim() === "Kết thúc" && !b.disabled,
        ),
      );
      await page.getByRole("button", { name: "Kết thúc" }).click();
      await page.waitForFunction(() => window.__toasts.length >= 2);
      const toasts = await page.evaluate(() => window.__toasts.join(" | "));
      const acts = await page.evaluate(() => window.__acts.join(","));
      assert.match(toasts, /chờ xác nhận/);
      assert.doesNotMatch(toasts, /hoàn tất/);
      assert.doesNotMatch(acts, /good/);
    },
    check: (body) =>
      assert.match(body, /Kết thúc: (đã nhận, chưa có kết quả áp dụng|chưa xác nhận kết quả)/),
  },
  "other-entry-point-recovery": {
    // a command issued from ANOTHER entry point after mount is found on focus, no second POST
    config: {
      flag: true,
      routes: {
        [OUT]: ok(fixtures.terminal_not_recorded),
        [EXEC]: ok(exec({ held: false })),
        [CMD]: ok(fixtures.command_pending),
        ["POST " + CMD.slice(0, -1)]: [
          200,
          {
            success: true,
            data: {
              replayed: false,
              outcome: {
                tenant_id: "11111111-1111-4111-8111-111111111111",
                business_session_id: SID,
                runtime_session_id: "rt-0001",
                generation: "3",
                command_id: "x",
                command: "end",
                actor_id: "a",
                requested_at: "2026-10-05T10:00:00Z",
                status: "accepted",
                result_at: "2026-10-05T10:00:01Z",
              },
            },
          },
        ],
      },
    },
    steps: async (page) => {
      await waitText(page, /Chưa có bản ghi kết thúc/);
      await page.waitForFunction(() => window.__send);
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => window.__send("end")); // e.g. the Studio Stop button
      assert.match(r, /CommandUnconfirmed|command_accepted_pending|Error/);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await waitText(page, /Kết thúc: chưa xác nhận kết quả/);
      await page.getByRole("button", { name: "Kiểm tra lại" }).waitFor();
    },
    check: () => undefined,
    after: (requests) => {
      assert.equal(requests.filter((r) => r.startsWith("POST")).length, 1, "no second POST");
      assert.ok(
        requests.some((r) => /GET .*\/execution\/commands\/[0-9a-f-]{36}\?/.test(r)),
        "audit lookup by the original id",
      );
    },
  },
  "outcomes-watermark-after-outage": {
    config: (() => {
      const mk = (mutate) => {
        const f = JSON.parse(JSON.stringify(fixtures.execution_available_hold));
        mutate(f.data);
        return f;
      };
      const held31 = mk((d) => (d.execution.data.sequence = 31));
      const down = mk(
        (d) => (d.execution = { availability: "unavailable", reason: "runtime_unreachable" }),
      );
      const old29 = mk((d) => {
        d.execution.data.sequence = 29;
        d.execution.data.hold = { held: false, held_at: null, resumed_at: null };
      });
      return {
        flag: true,
        binding: true,
        routes: {
          [EXEC]: [500, { success: false, error: { code: "X", message: "x" } }],
          [OUT]: { seq: [ok(held31), ok(down), ok(old29)] },
        },
      };
    })(),
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/);
      await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // Runtime read unavailable
      await waitText(page, /Chưa rõ trạng thái tạm giữ AI|Chưa đọc được trạng thái thực thi/);
      await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // an OLDER fact (seq 29)
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.includes("/outcomes")).length >= 3,
      );
      await page.waitForTimeout(500);
    },
    check: (body) => {
      assert.doesNotMatch(body, /AI không tạm giữ/, "seq 29 never revives Hold=false");
      assert.doesNotMatch(body, /AI đang tạm giữ/);
    },
  },
  "hot-watermark-after-error": {
    config: {
      flag: true,
      routes: {
        [OUT]: (() => {
          const f = JSON.parse(JSON.stringify(fixtures.terminal_not_recorded));
          f.data.execution = { availability: "unavailable", reason: "runtime_unreachable" };
          return ok(f);
        })(),
        [EXEC]: {
          seq: [
            ok(exec({ held: true }, 31)),
            [500, { success: false, error: { code: "X", message: "x" } }],
            ok(exec({ held: false }, 29)),
          ],
        },
      },
    },
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/);
      await page.evaluate(() => window.__setRk("rt-2")); // hot read fails
      await waitText(page, /Không đọc được trạng thái AI/);
      await page.evaluate(() => window.__setRk("rt-3")); // an OLDER hot fact (seq 29)
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.endsWith("/execution")).length >= 3,
      );
      await page.waitForTimeout(500);
    },
    check: (body) => {
      assert.doesNotMatch(body, /AI không tạm giữ/, "seq 29 after an outage is rejected");
    },
  },
  "hold-newest-unknown": {
    // legacy seq 29 knows held=false; the NEWER outcomes fact (seq 30) does not know Hold
    config: (() => {
      const f = JSON.parse(JSON.stringify(fixtures.execution_available_hold));
      delete f.data.execution.data.hold;
      return withRoutes(ok(f), { [EXEC]: ok(exec({ held: false }, 29)) });
    })(),
    check: async (body, page) => {
      assert.match(body, /Chưa rõ trạng thái tạm giữ AI/);
      assert.doesNotMatch(body, /AI không tạm giữ/);
      assert.equal(
        await page.getByRole("button", { name: /Tạm giữ AI|Tiếp tục AI/ }).isDisabled(),
        true,
      );
    },
  },

  // ---- Codex review round 5 (79aa710) regression scenarios ----------------------------
  "hold-newer-unknown-goes-stale": {
    // legacy seq 29 knows held=false; the newer outcomes fact (seq 30) does not know Hold; the
    // next outcomes refresh FAILS (stale): the stale newer unknown still blocks the older known.
    config: (() => {
      const f = JSON.parse(JSON.stringify(fixtures.execution_available_hold));
      delete f.data.execution.data.hold;
      return withRoutes(
        { seq: [ok(f), err("error_unavailable", 503)] },
        { [EXEC]: ok(exec({ held: false }, 29)) },
      );
    })(),
    steps: async (page) => {
      await waitText(page, /Chưa rõ trạng thái tạm giữ AI/);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await waitText(page, /Chưa cập nhật được/);
      await page.waitForTimeout(300);
    },
    check: async (body, page) => {
      assert.match(body, /Chưa rõ trạng thái tạm giữ AI/);
      assert.doesNotMatch(body, /AI không tạm giữ/, "29 must not re-enable Hold");
      assert.equal(
        await page.getByRole("button", { name: /Tạm giữ AI|Tiếp tục AI/ }).isDisabled(),
        true,
      );
    },
  },
  "accepted-no-capability-real-wiring": {
    // flag on, the execution read advertises NO merchant.outcomes.v1 and no capability reached
    // the sender store as the slice: an accepted End is still never shown as completed
    config: (() => {
      const c = {
        flag: true,
        realCommands: true,
        routes: {
          [OUT]: ok(fixtures.terminal_not_recorded),
          [EXEC]: ok(exec({ held: false })),
          ["POST " + CMD.slice(0, -1)]: ok({
            success: true,
            data: {
              replayed: false,
              outcome: {
                tenant_id: "11111111-1111-4111-8111-111111111111",
                business_session_id: SID,
                runtime_session_id: "rt-0001",
                generation: "3",
                command_id: "x",
                command: "end",
                actor_id: "a",
                requested_at: "2026-10-05T10:00:00Z",
                status: "accepted",
                result_at: "2026-10-05T10:00:01Z",
              },
            },
          }),
        },
      };
      c.routes[EXEC][1].data.capabilities.available = ["command.end"];
      return c;
    })(),
    steps: async (page) => {
      await page.waitForFunction(() =>
        [...document.querySelectorAll("#fixture button")].some(
          (b) => b.textContent.trim() === "Kết thúc" && !b.disabled,
        ),
      );
      await page.getByRole("button", { name: "Kết thúc" }).click();
      await page.waitForFunction(() => window.__toasts.length >= 2);
      const toasts = await page.evaluate(() => window.__toasts.join(" | "));
      const acts = await page.evaluate(() => window.__acts.join(","));
      assert.match(toasts, /chờ xác nhận/);
      assert.doesNotMatch(toasts, /hoàn tất/);
      assert.doesNotMatch(acts, /good/);
    },
    check: () => undefined,
  },

  "applied-uncorrelated-real-wiring": {
    // an applied response that is NOT the answer to this request (other workspace) is never success
    config: {
      flag: true,
      realCommands: true,
      routes: {
        [OUT]: ok(fixtures.terminal_not_recorded),
        [EXEC]: ok(exec({ held: false })),
        ["POST " + CMD.slice(0, -1)]: ok({
          success: true,
          data: {
            replayed: false,
            outcome: {
              tenant_id: "44444444-4444-4444-8444-444444444444",
              business_session_id: SID,
              runtime_session_id: "rt-0001",
              generation: "3",
              command_id: "x",
              command: "end",
              actor_id: "a",
              requested_at: "2026-10-05T10:00:00Z",
              status: "applied",
              result_at: "2026-10-05T10:00:01Z",
            },
          },
        }),
      },
    },
    steps: async (page) => {
      await page.waitForFunction(() =>
        [...document.querySelectorAll("#fixture button")].some(
          (b) => b.textContent.trim() === "Kết thúc" && !b.disabled,
        ),
      );
      await page.getByRole("button", { name: "Kết thúc" }).click();
      await page.waitForFunction(() => window.__toasts.length >= 2);
      const toasts = await page.evaluate(() => window.__toasts.join(" | "));
      const acts = await page.evaluate(() => window.__acts.join(","));
      assert.match(toasts, /không khớp/);
      assert.doesNotMatch(toasts, /hoàn tất/);
      assert.doesNotMatch(acts, /good/);
    },
    check: (body) => assert.doesNotMatch(body, /đã áp dụng/),
  },

  "audit-row-for-another-command": {
    // the audit row for this id names another command: never shown as this command's result
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: ok(fixtures.command_applied),
    }),
    pending: [{ command_id: "cmd-0001", command: "hold" }],
    check: (body) => {
      assert.match(body, /Tạm giữ AI: chưa xác nhận kết quả/);
      assert.doesNotMatch(body, /đã áp dụng/);
    },
  },

  "audit-nested-outcome-mismatch": {
    // outer record says cmd-0001/end, the nested outcome is another command's applied result
    config: withRoutes(ok(fixtures.terminal_not_recorded), {
      [CMD + "cmd-0001"]: ok(
        (() => {
          const f = JSON.parse(JSON.stringify(fixtures.command_applied));
          f.data.outcome.command_id = "another-command";
          f.data.outcome.command = "interrupt";
          return f;
        })(),
      ),
    }),
    pending: [{ command_id: "cmd-0001", command: "end" }],
    check: (body) => {
      assert.match(body, /Kết thúc: chưa xác nhận kết quả/);
      assert.doesNotMatch(body, /đã áp dụng/);
    },
  },

  "older-generation-after-newer": {
    // generation 4 confirmed; a late generation-3 execution (seq 50, not held) must change NO local
    // state, binding or Hold
    config: {
      flag: true,
      routes: {
        [EXEC]: { seq: [ok(exec({ held: true }, 1, "4")), ok(exec({ held: false }, 50, "3"))] },
        [OUT]: ok(
          JSON.parse(
            JSON.stringify(fixtures.execution_available_hold)
              .replace('"generation":"3"', '"generation":"4"')
              .replace('"sequence":30', '"sequence":1'),
          ),
        ),
      },
    },
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/);
      await page.evaluate(() => window.__setRk("rt-2")); // second hot read answers generation 3
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.endsWith("/execution")).length >= 2,
      );
      await page.waitForTimeout(400);
      await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // outcomes re-read
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.includes("/outcomes")).length >= 3,
      );
    },
    check: (body) => {
      assert.match(body, /AI đang tạm giữ/);
      assert.doesNotMatch(body, /AI không tạm giữ/);
    },
    after: (requests) =>
      assert.ok(
        requests
          .filter((r) => r.includes("/outcomes"))
          .every((r) => r.includes("expected_generation=4")),
        "the binding never went back to generation 3",
      ),
  },

  "adopt-409-advances-watermark": {
    // a durable 409 stale_generation adopts generation 4; a later hot read for generation 3 must NOT
    // pull the binding back (single shared watermark)
    config: {
      flag: true,
      routes: {
        [EXEC]: { seq: [ok(exec({ held: true }, 1, "3")), ok(exec({ held: false }, 50, "3"))] },
        [OUT]: {
          seq: [
            [
              409,
              {
                success: false,
                data: { current_generation: "4" },
                error: { code: "stale_generation", message: "x" },
              },
            ],
            ok(
              JSON.parse(
                JSON.stringify(fixtures.execution_available_hold)
                  .replace('"generation":"3"', '"generation":"4"')
                  .replace('"sequence":30', '"sequence":1'),
              ),
            ),
          ],
        },
      },
    },
    steps: async (page) => {
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.includes("/outcomes")).length >= 2,
      );
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.endsWith("/execution")).length >= 2,
      );
      await page.waitForTimeout(400);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.includes("/outcomes")).length >= 3,
      );
      await page.waitForTimeout(300);
    },
    check: (body) => assert.doesNotMatch(body, /AI không tạm giữ/),
    after: (requests) => {
      const outcomes = requests.filter((r) => r.includes("/outcomes"));
      assert.ok(outcomes[0].includes("expected_generation=3"));
      assert.ok(
        outcomes.slice(1).every((r) => r.includes("expected_generation=4")),
        "the binding stayed at generation 4",
      );
    },
  },

  "restored-binding-advances-watermark": {
    // reload with a persisted generation-4 binding; a delayed generation-3 hot response must be
    // rejected and must not persist generation 3
    config: {
      flag: true,
      binding: true,
      bindingGeneration: "4",
      routes: {
        [EXEC]: [200, exec({ held: false }, 50, "3"), 700],
        [OUT]: ok(
          JSON.parse(
            JSON.stringify(fixtures.execution_available_hold)
              .replace('"generation":"3"', '"generation":"4"')
              .replace('"sequence":30', '"sequence":1'),
          ),
        ),
      },
    },
    steps: async (page) => {
      await waitText(page, /AI đang tạm giữ/); // from the generation-4 outcomes read
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.endsWith("/execution")).length >= 1,
      );
      await page.waitForTimeout(1200); // the delayed generation-3 answer has landed
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page.waitForFunction(
        () => window.__requests.filter((r) => r.includes("/outcomes")).length >= 2,
      );
      await page.waitForTimeout(300);
    },
    check: (body) => assert.doesNotMatch(body, /AI không tạm giữ/),
    after: (requests) =>
      assert.ok(
        requests
          .filter((r) => r.includes("/outcomes"))
          .every((r) => r.includes("expected_generation=4")),
        "generation 3 never became the binding",
      ),
  },
  "lc-ready": {
    component: "lc-ready",
    config: { routes: {} },
    check: (body) => {
      // The adjustment is workspace-wide: the new credit panel no longer says so inline, it sits under "Dùng chung trong <workspace>".
      assert.match(body, /Dùng chung trong [\s\S]*Điều chỉnh credit gần nhất/);
      // Provisional (unfinalized) usage stays distinguishable from settled; balance 5 400 500 ms now shows as 90 phút (1 credit = 1 phút).
      assert.match(body, /Tạm tính/);
      assert.match(body, /Đã chốt/);
      assert.match(body, /90 phút/);
    },
  },
  "lc-disabled": {
    component: "lc-disabled",
    config: { routes: {} },
    check: (body) => assert.match(body, /Credit chưa được bật cho workspace này/),
  },
  "lc-outage": {
    component: "lc-outage",
    config: { routes: {} },
    check: (body) => {
      assert.match(body, /Chưa tải được số dư/);
      assert.doesNotMatch(body, /chưa được bật|chưa bật/);
    },
  },
  "lc-ready-flagoff": {
    component: "lc-ready-flagoff",
    config: { routes: {} },
    check: (body) => {
      assert.match(body, /Điều chỉnh credit gần nhất/);
      assert.doesNotMatch(body, /của cả không gian làm việc/);
    },
  },
  "cmd-banner": {
    component: "cmd-banner",
    config: { routes: {} },
    check: (body) => {
      assert.match(body, /Quyết định dừng/);
      assert.match(body, /lý do dừng: hết\s+credit/);
    },
  },
  "cmd-banner-flagoff": {
    component: "cmd-banner-flagoff",
    config: { routes: {} },
    check: (body) => assert.match(body, /Phiên live đã dừng vì hết credit/),
  },
};

withFixtureServer(html, async (base) => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
  });
  const results = [];
  try {
    for (const width of [1440, 390]) {
      for (const [name, spec] of Object.entries(cases)) {
        const page = await browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 900 },
        });
        const errors = [];
        const diagnostics = {
          name,
          width,
          url: null,
          status: null,
          console: [],
          failedRequests: [],
          httpErrors: [],
        };
        page.on("console", (message) => {
          if (message.type() === "error") diagnostics.console.push(message.text());
        });
        page.on("requestfailed", (request) =>
          diagnostics.failedRequests.push({
            url: request.url(),
            error: request.failure()?.errorText,
          }),
        );
        page.on("response", (response) => {
          if (response.status() >= 400)
            diagnostics.httpErrors.push({ url: response.url(), status: response.status() });
        });
        try {
          page.on("pageerror", (error) => errors.push(error.message));
          await page.addInitScript(
            (cfg) => {
              window.name = JSON.stringify(cfg);
            },
            { ...spec.config, component: spec.component, pending: spec.pending },
          );
          page.on("dialog", (d) => d.accept());
          const response = await page.goto(base + "/tools/.021-preview.html?case=" + name, {
            timeout: 10000,
            waitUntil: "domcontentloaded",
          });
          diagnostics.url = page.url();
          diagnostics.status = response?.status();
          assert.equal(response?.ok(), true, "fixture HTML response must succeed");
          assert.equal(
            await page.locator('meta[name="livento-fixture"]').count(),
            1,
            "Expected Merchant Outcomes fixture HTML; check the Vite base URL and source worktree",
          );
          assert.equal(
            await page.locator('meta[name="livento-fixture"]').getAttribute("content"),
            "merchant-outcomes-021",
            "Vite must serve the fixture, not the application fallback",
          );
          await page.waitForFunction(
            () =>
              window.__fixtureState?.status === "ready" ||
              window.__fixtureState?.status === "error",
            null,
            { timeout: 8000 },
          );
          const mounted = await page.evaluate(() => window.__fixtureState);
          assert.equal(mounted.status, "ready", mounted.error);
          await page.locator("#fixture > *").first().waitFor();
          if (!spec.component) {
            // wait until the first outcomes/commands read has settled
            await page.waitForFunction(
              () =>
                !document.querySelector("#fixture").innerText.includes("Đang tải kết quả phiên"),
              null,
              { timeout: 8000 },
            );
          }
          if (spec.steps) await spec.steps(page);
          await page.waitForTimeout(300);
          const body = await page.locator("#fixture").innerText();
          await spec.check(body, page);
          if (spec.after) spec.after(await page.evaluate(() => window.__requests));
          await page.screenshot({
            path: path.join(output, "merchant-outcomes-" + name + "-" + width + ".png"),
            fullPage: true,
          });
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          );
          assert.equal(overflow, false, "overflow at " + width + " in " + name);
          assert.deepEqual(errors, []);
          results.push({ width, name, overflow });
        } catch (error) {
          diagnostics.url = page.url();
          diagnostics.html = (await page.content().catch(() => "unavailable")).slice(0, 4000);
          diagnostics.pageErrors = errors;
          diagnostics.fixture = await page
            .evaluate(() => ({
              state: window.__fixtureState,
              text: document.querySelector("#fixture")?.innerText,
              requests: window.__requests,
            }))
            .catch(() => null);
          fs.writeFileSync(
            path.join(output, name + "-" + width + "-failure.json"),
            JSON.stringify(diagnostics, null, 2),
          );
          throw new Error(
            "Merchant Outcomes fixture " +
              name +
              " at " +
              width +
              "px: " +
              error.message +
              "\n" +
              JSON.stringify(diagnostics, null, 2),
            { cause: error },
          );
        } finally {
          await page.close();
        }
      }
    }
    console.log(JSON.stringify(results));
  } finally {
    await browser.close();
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
