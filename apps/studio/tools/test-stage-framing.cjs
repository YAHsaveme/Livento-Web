// Real-App browser check of background/overlay framing in "Bố cục khung hình": pan and zoom of the
// background, picking up a full-frame overlay, crop, picture presets, guides, undo/redo, pinch on a
// phone, 9:16 and 16:9, and pixel-level WYSIWYG against the real egress page (studio-layout.html).
// It boots the App exactly like tools/test-stage-editor.cjs (that file's fixture is reused, so both
// stay in step), on its own port, with three extra fixture options: urls (picture per library id),
// background ({ fit? }) and a crop on stickers. Tests live in tools/stage-framing.tests.cjs.
// Screenshots go to ../../_artifacts/stage-editor (outside the repository).
// Run: node tools/test-stage-framing.cjs
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const source = fs.readFileSync(path.join(__dirname, "test-stage-editor.cjs"), "utf8");
let prefix = source.slice(0, source.indexOf("// Sticker: drag"));
const swap = (from, to) => {
  if (!prefix.includes(from)) throw new Error(`test-stage-editor.cjs changed; update: ${from}`);
  prefix = prefix.replace(from, to);
};
swap('LIVENTO_STAGE_EDITOR_PORT || "46260"', 'LIVENTO_STAGE_FRAMING_PORT || "46261"');
swap("tools/.stage-editor-app-preview.html", "tools/.stage-framing-app-preview.html");
swap("type:'image',url:wide,", "type:'image',url:(fx.urls||{})[id]||wide,");
swap("z:s.z??40}}", "z:s.z??40,...(s.crop?{crop:s.crop}:{})}}");
// A request can be held on a gate the test opens later: fixtureStarts counts requests that have
// left the editor, fixtureGate (a promise) keeps them unanswered, fixtureFail then fails them.
swap(
  "api.updateSessionAsset=async(_t,_s,att,playback)=>{if(window.fixtureFail)",
  "api.updateSessionAsset=async(_t,_s,att,playback)=>{window.fixtureStarts=(window.fixtureStarts||0)+1;if(window.fixtureGate)await window.fixtureGate;if(window.fixtureFail)",
);
// A refused update can carry the API's error code, status and (English) message, as the real API does.
swap(
  "if(window.fixtureFail)throw new Error('Máy chủ từ chối');window.fixtureCalls.push({op:'update'",
  "if(window.fixtureFail)throw Object.assign(new Error(window.fixtureFailMessage||'Máy chủ từ chối'),window.fixtureFailCode?{code:window.fixtureFailCode,status:window.fixtureFailStatus||400}:{});window.fixtureCalls.push({op:'update'",
);
// The same for the session update that saves the host and the order card.
swap(
  "if(window.fixtureFail)throw new Error('Máy chủ từ chối');window.fixtureCalls.push({op:'stream'",
  "if(window.fixtureFail)throw Object.assign(new Error(window.fixtureFailMessage||'Máy chủ từ chối'),window.fixtureFailCode?{code:window.fixtureFailCode,status:window.fixtureFailStatus||400}:{});window.fixtureCalls.push({op:'stream'",
);
// A real host (not the built-in demo one, which carries its own portrait): realHost renames it, and
// hostThumb gives the look chosen for it (cast.avatar_catalog_id = av-1) a thumbnail.
const HOST = "host-real-1";
swap(
  "listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs",
  `listAIHosts:(fx.realHost?data.aiHosts.map(h=>h.id===data.aiHosts[0].id?{...h,id:'${HOST}'}:h):data.aiHosts),listAIConfigs:(fx.realHost?data.aiConfigs.map(c=>c.ai_host_id===data.aiHosts[0].id?{...c,ai_host_id:'${HOST}'}:c):data.aiConfigs)`,
);
swap(
  "metadata:{ai_host_ids:[data.aiHosts[0].id]",
  `metadata:{ai_host_ids:[(fx.realHost?'${HOST}':data.aiHosts[0].id)]`,
);
swap(
  "cast:[{ai_host_id:data.aiHosts[0].id,",
  `cast:[{ai_host_id:(fx.realHost?'${HOST}':data.aiHosts[0].id),`,
);
swap(
  "eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress",
  "eligible:true,suggested_voice_id:'vo-1',...(fx.hostThumb?{thumbnail_url:fx.hostThumb}:{})}],listLiveKitEgress",
);
swap(
  "if(fx.flatOverlay) window.fixtureAssets.push(",
  "if(fx.background) window.fixtureAssets.push(attachment('att-bg','m1','background',{autoplay:true,...(fx.background.fit?{fit:fx.background.fit}:{})}));\nif(fx.flatOverlay) window.fixtureAssets.push(",
);

const tests = fs.readFileSync(
  process.env.LIVENTO_FRAMING_TESTS || path.join(__dirname, "stage-framing.tests.cjs"),
  "utf8",
);
const filename = path.join(__dirname, "test-stage-framing.generated.cjs");
const runner = new Module(filename, module);
runner.filename = filename;
runner.paths = Module._nodeModulePaths(__dirname);
runner._compile(`${prefix}\n${tests}`, filename);
