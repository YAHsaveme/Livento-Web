// Real-component browser check of the AI host step (StudioKolStep + AvatarPicker): a shop owner reads
// the NAME of a suggested voice, never its internal id, on the cards, in the voice-change question and
// under the voice selector; plus 375px layout and keyboard use of the avatar cards. The component is
// rendered with fixture props (no API): this proves the rendering, not any backend.
// Run: node tools/test-avatar-voice-names.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { test, after } = require("node:test");
const { chromium } = require("playwright");

const cwd = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_AVATAR_VOICE_PORT || "46262");
const origin = `http://127.0.0.1:${port}`;
const fixture = path.join(__dirname, ".avatar-voice-names.html");

fs.writeFileSync(
  fixture,
  `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body><main id="root"></main>
<script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {StudioKolStep} from '/src/components/studio/StudioKolStep.tsx';
// The same style sheets the real app loads (main.tsx, App.tsx), so sizes are the real ones.
await import('@livento/web-contract/tokens.scss');
await import('/src/styles.scss');
await import('/src/studio-experience.scss');
await import('/src/components/studio/guided-studio.scss');
await import('/src/styles/_ui-polish.scss');
await import('@livento/web-contract/brand.scss');
const query = new URLSearchParams(location.search);
const scenario = query.get('voices');
// state: unselected | noconfig | readonly | noavatar (the default is a complete choice)
const state = query.get('state') || 'complete';
// preview: ok | fail (the preview request is refused) | slow (it waits until window.releasePreview())
const preview = query.get('preview') || 'ok';
const hosts = [{id:'h1',tenant_id:'t',name:'Trúc Ly'}];
const configs = [{id:'c1',ai_host_id:'h1',tenant_id:'t',version:1,status:state === 'noconfig' ? 'draft' : 'active'}];
const catalog = [
  {id:'a1',slug:'a1',display_name:'Diện mạo Một',gender:'female',language:'vi',sample_line:'Xin chào.',tier:'standard',eligible:true,suggested_voice_id:'vo-1'},
  {id:'a2',slug:'a2',display_name:'Diện mạo Hai',gender:'male',language:'vi',sample_line:'Chào cả nhà.',tier:'standard',eligible:true,suggested_voice_id:'vo-2'},
  {id:'a3',slug:'a3',display_name:'Diện mạo Ba',gender:'female',language:'vi',sample_line:'Hello.',tier:'standard',eligible:true,suggested_voice_id:'vo-chua-biet'},
  {id:'a4',slug:'a4',display_name:'Diện mạo Bốn',gender:'male',language:'vi',sample_line:'Hi.',tier:'premium',eligible:false,locked_reason:'plan_required'},
];
const known = {available:true,voices:[{id:'vo-1',name:'Giọng Hà Nội nữ'},{id:'vo-2',name:'Giọng Sài Gòn nam'}]};
const ttsVoices = scenario.startsWith('none') ? {voices:[],available:false} : known;
// A voice the shop chose itself (not the avatar's suggestion): changing the look must ask.
const startVoice = (scenario === 'custom' || scenario === 'none-custom') ? 'vo-2' : 'vo-1';
function Fixture(){
  const [choices,setChoices]=React.useState(state === 'noavatar' ? {} : {h1:{avatar_catalog_id:'a1',voice_id:startVoice}});
  const [calls,setCalls]=React.useState([]);
  window.fixtureCalls = calls;
  return React.createElement(StudioKolStep,{
    hosts,configs,selectedIDs:state === 'unselected' || state === 'noconfig' ? [] : ['h1'],canOperate:state !== 'readonly',busy:false,creatingNew:false,
    avatarCatalog:catalog,avatarCatalogStatus:'ready',byokAllowed:true,avatarChoices:choices,ttsVoices,
    onPreviewVoice:async()=>{window.previewRequests=(window.previewRequests||0)+1;if(preview==='fail')throw Object.assign(new Error('x'),{status:500});if(preview==='slow')await new Promise((r)=>{window.releasePreview=r});return new Blob()},onChange:()=>{},
    onAvatarChange:(hostID,item,keep)=>{setCalls(c=>[...c,{avatar:item.id,keep}]);
      setChoices(c=>({...c,[hostID]:{avatar_catalog_id:item.id,voice_id:keep!==undefined?keep:(item.suggested_voice_id||'')}}));},
    onVoiceChange:(hostID,voice)=>setChoices(c=>({...c,[hostID]:{...c[hostID],voice_id:voice}})),
    onRetryCatalog:()=>{},onContinue:()=>{},onManageHosts:()=>{},
  });
}
createRoot(document.getElementById('root')).render(React.createElement(Fixture));
</script></body></html>`,
);

const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));

let browser;
const ready = (async () => {
  for (let i = 0; i < 150; i++) {
    if (server.exitCode !== null) throw Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
  });
})();

after(async () => {
  await browser?.close();
  server.kill();
  try {
    fs.unlinkSync(fixture);
  } catch {}
});

// The Studio base button is 42px high; anything under 40px would be a regression of that.
const MIN_TOUCH = 40;
const VIEWPORTS = { phone: { width: 375, height: 812 }, desktop: { width: 1280, height: 900 } };

async function withStep(voices, viewport, fn, state = "complete", preview = "ok") {
  await ready;
  const page = await browser.newPage({ viewport: VIEWPORTS[viewport] });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(
      `${origin}/tools/.avatar-voice-names.html?voices=${voices}&state=${state}&preview=${preview}`,
    );
    await page.locator(".studio-step-footer").waitFor();
    const result = await fn(page);
    assert.deepEqual(errors, [], `page errors: ${errors}`);
    return result;
  } finally {
    await page.close();
  }
}

const openPicker = (page) => page.getByRole("button", { name: "Đổi", exact: true }).click();
const cardText = (page, name) =>
  page
    .getByRole("radio", { name: new RegExp(name) })
    .first()
    .innerText();

for (const viewport of ["phone", "desktop"]) {
  test(`${viewport}: a card names the suggested voice and never shows its id`, async () => {
    const [one, two] = await withStep("known", viewport, async (page) => {
      await openPicker(page);
      return [await cardText(page, "Diện mạo Một"), await cardText(page, "Diện mạo Hai")];
    });
    assert.match(one, /Giọng gợi ý: Giọng Hà Nội nữ/);
    assert.match(two, /Giọng gợi ý: Giọng Sài Gòn nam/);
    assert.doesNotMatch(one + two, /vo-1|vo-2/);
  });
}

test("a card whose suggested voice the list does not know shows no voice at all", async () => {
  const text = await withStep("known", "desktop", async (page) => {
    await openPicker(page);
    return cardText(page, "Diện mạo Ba");
  });
  assert.doesNotMatch(text, /Giọng gợi ý/);
  assert.doesNotMatch(text, /vo-chua-biet/);
});

test("without a voice list no card shows a voice id", async () => {
  const text = await withStep("none", "desktop", async (page) => {
    await openPicker(page);
    return page.locator(".avatar-picker").innerText();
  });
  assert.doesNotMatch(text, /vo-\d|Giọng gợi ý/);
});

test("the line under the voice selector names the suggested voice", async () => {
  const text = await withStep("known", "desktop", (page) =>
    page.locator(".studio-voice-choice").innerText(),
  );
  assert.match(text, /Giọng gợi ý: Giọng Hà Nội nữ/);
  assert.doesNotMatch(text, /vo-1\b/);
});

test("changing the look of a host with its own voice asks in voice names", async () => {
  const result = await withStep("custom", "desktop", async (page) => {
    await openPicker(page);
    // The shop chose Giọng Sài Gòn nam on purpose; Diện mạo Một would suggest Giọng Hà Nội nữ.
    await page.getByRole("radio", { name: /Diện mạo Một/ }).click();
    const ask = page.getByRole("group", { name: "Giọng nói khi đổi diện mạo" });
    await ask.waitFor();
    return {
      question: await ask.innerText(),
      calls: await page.evaluate(() => window.fixtureCalls),
    };
  });
  assert.match(result.question, /Diện mạo Một gợi ý giọng Giọng Hà Nội nữ/);
  assert.doesNotMatch(result.question, /vo-1/);
  assert.deepEqual(result.calls, []); // nothing changed before the shop answers
});

test("on a phone the step does not scroll sideways and the buttons stay tappable", async () => {
  const result = await withStep("known", "phone", async (page) => {
    await openPicker(page);
    return page.evaluate((min) => {
      const controls = [...document.querySelectorAll(".avatar-card, .studio-secondary-button")];
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        small: controls
          .map((el) => ({ el, rect: el.getBoundingClientRect() }))
          .filter(({ rect }) => rect.width > 0 && (rect.height < min || rect.width < min))
          .map(
            ({ el, rect }) =>
              `${el.textContent.trim().slice(0, 24)} ${Math.round(rect.width)}x${Math.round(rect.height)}`,
          ),
      };
    }, MIN_TOUCH);
  });
  assert.ok(result.overflow <= 1, `horizontal overflow ${result.overflow}px`);
  assert.deepEqual(result.small, [], "controls under " + MIN_TOUCH + "px");
});

test("arrow keys move the avatar choice between usable cards and skip the locked one", async () => {
  const result = await withStep("known", "desktop", async (page) => {
    await openPicker(page);
    await page.getByRole("radio", { name: /Diện mạo Một/ }).focus();
    await page.keyboard.press("ArrowRight");
    const second = await page
      .getByRole("radio", { name: /Diện mạo Hai/ })
      .getAttribute("aria-checked");
    await page.keyboard.press("End");
    const last = await page
      .getByRole("radio", { name: /Diện mạo Ba/ })
      .getAttribute("aria-checked");
    const locked = await page
      .getByRole("radio", { name: /Diện mạo Bốn/ })
      .getAttribute("aria-checked");
    return { second, last, locked };
  });
  assert.deepEqual(result, { second: "true", last: "true", locked: "false" });
});

test("when the voice list cannot be loaded the voice in use is described without its id", async () => {
  const text = await withStep("none", "desktop", (page) =>
    page.locator(".studio-voice-choice").innerText(),
  );
  assert.match(text, /Giọng sẽ dùng: giọng gợi ý của diện mạo/);
  assert.match(text, /Danh sách giọng chưa tải được/);
  assert.doesNotMatch(text, /vo-1/);
});

test("a voice the shop chose itself is described as theirs when the list is missing", async () => {
  const text = await withStep("none-custom", "desktop", (page) =>
    page.locator(".studio-voice-choice").innerText(),
  );
  assert.match(text, /Giọng sẽ dùng: giọng bạn đã chọn trước đó/);
  assert.doesNotMatch(text, /vo-2/);
});

// The continue button says why it is off ---------------------------------------------------------

const footer = (page) =>
  page.evaluate(() => {
    const button = document.querySelector(".studio-step-footer .studio-primary-button");
    const reasonId = button.getAttribute("aria-describedby");
    const reason = reasonId ? document.getElementById(reasonId) : null;
    const box = reason?.getBoundingClientRect();
    return {
      disabled: button.disabled,
      reason: reason?.textContent?.trim() ?? null,
      inside: box ? box.left >= 0 && box.right <= window.innerWidth : null,
      live: reason?.getAttribute("role") ?? null,
    };
  });

const REASONS = {
  unselected: /Chọn một người dẫn ở trên để tiếp tục\./,
  noconfig: /Chưa có người dẫn nào sẵn sàng.*Người dẫn AI/,
  readonly: /chưa lưu được ở bước này/,
  noavatar: /Chọn diện mạo cho người dẫn để tiếp tục\./,
};

for (const viewport of ["phone", "desktop"]) {
  for (const [state, pattern] of Object.entries(REASONS)) {
    test(`${viewport}: the continue button explains "${state}"`, async () => {
      const result = await withStep("known", viewport, footer, state);
      assert.equal(result.disabled, true);
      assert.match(result.reason ?? "", pattern);
      assert.equal(result.inside, true, "the reason fits inside the screen width");
    });
  }
}

test("a complete choice has an enabled button and no reason", async () => {
  const result = await withStep("known", "phone", footer);
  assert.equal(result.disabled, false);
  assert.equal(result.reason, null);
});

test("the reason is announced politely to a screen reader", async () => {
  const result = await withStep("known", "desktop", footer, "unselected");
  assert.equal(result.live, "status");
});

// Voice preview feedback belongs to the voice it was asked for ------------------------------------

const previewButton = (page) => page.locator(".studio-voice-choice .voice-preview__button");
const previewMessage = (page) => page.locator(".studio-voice-choice .voice-preview__message");
const chooseVoice = (page, label) =>
  page.locator(".studio-voice-choice select").selectOption({ label });

test("a failed preview is reported politely, in words, for the voice that failed", async () => {
  const result = await withStep(
    "known",
    "desktop",
    async (page) => {
      await previewButton(page).click();
      await previewMessage(page).waitFor();
      return {
        text: await previewMessage(page).innerText(),
        role: await previewMessage(page).getAttribute("role"),
      };
    },
    "complete",
    "fail",
  );
  assert.match(result.text, /Không nghe thử được/);
  assert.equal(result.role, "status");
});

test("choosing another voice clears the old preview error", async () => {
  const left = await withStep(
    "known",
    "desktop",
    async (page) => {
      await previewButton(page).click();
      await previewMessage(page).waitFor();
      await chooseVoice(page, "Giọng Sài Gòn nam");
      await page.waitForTimeout(300);
      return previewMessage(page).count();
    },
    "complete",
    "fail",
  );
  assert.equal(left, 0, "the error of the previous voice is still shown");
});

test("a preview that fails for the new voice is reported again after the old one was cleared", async () => {
  const result = await withStep(
    "known",
    "desktop",
    async (page) => {
      await previewButton(page).click();
      await previewMessage(page).waitFor();
      await chooseVoice(page, "Giọng Sài Gòn nam");
      await page.waitForTimeout(200);
      await previewButton(page).click();
      await previewMessage(page).waitFor();
      return {
        text: await previewMessage(page).innerText(),
        requests: await page.evaluate(() => window.previewRequests),
      };
    },
    "complete",
    "fail",
  );
  assert.match(result.text, /Không nghe thử được/);
  assert.equal(result.requests, 2);
});

test("an answer that arrives after the voice was changed is ignored", async () => {
  const result = await withStep(
    "known",
    "desktop",
    async (page) => {
      await previewButton(page).click();
      await page.waitForFunction(() => window.previewRequests === 1);
      assert.equal((await previewButton(page).innerText()).trim(), "Đang tạo...");
      await chooseVoice(page, "Giọng Sài Gòn nam");
      await page.evaluate(() => window.releasePreview());
      await page.waitForTimeout(400);
      return {
        label: (await previewButton(page).innerText()).trim(),
        messages: await previewMessage(page).count(),
      };
    },
    "complete",
    "slow",
  );
  assert.equal(result.label, "Nghe thử");
  assert.equal(result.messages, 0);
});

// The summary line, the voice-change question and the suggestion line never carry a voice id --------

test("without a voice list the host summary line has no voice id", async () => {
  const summary = await withStep("none", "phone", (page) =>
    page.locator(".studio-host-oneline").innerText(),
  );
  assert.doesNotMatch(summary, /vo-\d/);
  assert.match(summary, /Giọng gợi ý của diện mạo/);
});

test("a voice the shop chose that the list is missing is described as theirs in the summary", async () => {
  const summary = await withStep("none-custom", "desktop", (page) =>
    page.locator(".studio-host-oneline").innerText(),
  );
  assert.doesNotMatch(summary, /vo-\d/);
  assert.match(summary, /Giọng bạn đã chọn trước đó/);
});

test("with a voice list the summary names the voice", async () => {
  const summary = await withStep("known", "desktop", (page) =>
    page.locator(".studio-host-oneline").innerText(),
  );
  assert.match(summary, /Giọng Hà Nội nữ/);
  assert.doesNotMatch(summary, /vo-\d/);
});

test("the voice-change question does not show the id of a suggested voice the list does not know", async () => {
  const question = await withStep("custom", "desktop", async (page) => {
    await openPicker(page);
    await page.getByRole("radio", { name: /Diện mạo Ba/ }).click();
    const ask = page.getByRole("group", { name: "Giọng nói khi đổi diện mạo" });
    await ask.waitFor();
    return ask.innerText();
  });
  assert.doesNotMatch(question, /vo-chua-biet|vo-\d/);
  assert.match(question, /Diện mạo Ba/);
});
