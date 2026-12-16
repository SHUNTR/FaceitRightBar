const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, firefox } = require('playwright');

const fixture = `<!DOCTYPE html><html data-shell="shell" lang="ru">
<style>
  * { box-sizing:border-box }
  html { --f-space-xs:4px; --f-space-s:8px; --f-space-m:16px }
  body { margin:0 }
  .dyPe9a_frame { display:grid; height:100vh; padding:0 4px; gap:0 4px;
    grid-template-columns:224px minmax(0,1fr);
    grid-template-areas:"client client" "navbar hmessg" "navbar canvas" "bottom bottom";
    grid-template-rows:0 0 1fr 0 }
  [data-slot=controls] { grid-area:navbar }
  [data-slot=canvas] { grid-area:canvas }
  .nRsIbW_popup { position:fixed; left:8px; top:72px; width:224px; height:500px }
  @media(max-width:1079px) {
    .dyPe9a_frame { padding:0;grid-template-columns:1fr;grid-template-areas:"client" "hmessg" "navbar" "canvas" "bottom";grid-template-rows:0 0 64px 1fr 0 }
  }
  .menu_positioner { position:fixed;top:80px;width:200px;height:120px; background:#333 }
</style>
<div class="mqYcDW_wrapper dyPe9a_frame" data-navigation-shell-root>
  <div data-slot="controls"><aside><button id="friends">Друзья</button></aside></div>
  <main data-slot="canvas" class="mqYcDW_canvasHolder"><button id="game">CS2</button></main>
</div>
<script>
document.onclick = e => {
  if (!e.target.dataset.x) return;
  const popup = document.createElement('div');
  popup.className = 'menu_positioner';
  popup.style.left = e.target.dataset.x + 'px';
  popup.innerHTML = '<button role="menu" data-x="1400">Профиль</button>';
  document.body.append(popup);
};
</script>`;

for (const engine of [chromium, firefox]) {
  test(engine.name() + ' navigation and detached menus', async t => {
    const dir = path.resolve('extension');
    const context = engine === chromium
      ? await chromium.launchPersistentContext('', {
          channel: 'chromium', headless: true,
          args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir]
        })
      : await (await firefox.launch()).newContext();
    t.after(() => engine === firefox ? context.browser().close() : context.close());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', route => route.fulfill({ contentType:'text/html', body:fixture }));
    await page.goto('https://www.faceit.com/ru/players/test');
    if (engine === firefox) {
      await page.addStyleTag({ path:'extension/layout.css' });
      await page.addScriptTag({ path:'extension/menus.js' });
    }
    if (process.env.SITE_CSS) await page.addStyleTag({ path:process.env.SITE_CSS });
    const check = async (selector, x) => {
      await page.waitForFunction(([sel, expected]) =>
        Math.abs(document.querySelector(sel)?.getBoundingClientRect().left - expected) < 1,
        [selector, x], { timeout:2500 });
    };
    const open = async (selector, x) => {
      const button = page.locator(selector);
      await button.evaluate((b, value) => b.dataset.x = value, x);
      await button.click();
    };
    await check('[data-slot=controls]', 1052);
    await check('main', 4);
    // The chat trigger disappears when the chat column opens.
    await page.evaluate(() => {
      document.querySelector('main').insertAdjacentHTML('beforeend',
        '<div class="MainHeader__MatchroomActionsContainer"><div class="MatchroomActions__ButtonGroup">' +
        '<div class="Tooltip__Holder"><button id="chat"><svg></svg></button></div>' +
        '<div class="Tooltip__Holder"><button id="share"><svg></svg></button></div>' +
        '<button id="more"><svg></svg></button></div></div>');
    });
    const label = id => page.locator(id).evaluate(el => getComputedStyle(el, '::after').content);
    assert.equal(await label('#chat'), '"Открыть чат"');
    await page.locator('#chat').evaluate(el => el.parentElement.remove());
    assert.equal(await label('#share'), 'none');
    await open('#friends', 232);
    await check('.menu_positioner', 848);
    await page.locator('[role=menu]').click();
    await check('.menu_positioner:last-child', 644);
    await page.setViewportSize({width:1500,height:900});
    await check('.menu_positioner', 1068);
    await check('.menu_positioner:last-child', 864);
    await open('#friends', 1050);
    await check('.menu_positioner:last-child', 1050);
    await open('#game', 20);
    await check('.menu_positioner:last-child', 20);
    const reused = page.locator('.menu_positioner').last();
    await reused.evaluate(el => el.hidden = true);
    await page.locator('#friends').focus();
    await reused.evaluate(el => {
      el.hidden = false;
      el.querySelector('button').focus();
    });
    await check('.menu_positioner:last-child', 1068);
    await page.setViewportSize({width:900,height:800});
    await page.evaluate(() => {
      document.querySelectorAll('.menu_positioner').forEach(el => el.remove());
      document.body.insertAdjacentHTML('beforeend',
        '<aside class="nRsIbW_popup nRsIbW_panel"><nav class="nRsIbW_navigation"></nav></aside>');
    });
    await check('.nRsIbW_popup', 668);
    await check('[data-slot=controls]', 0);
    assert.deepEqual(errors, []);
  });
}
