'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const panel = page => page.locator('#tuohuang-farm-controls');
const confirm = page => panel(page).getByRole('checkbox', { name: '確認單人副本', exact: true });
const mode = page => panel(page).locator('#farm-mode');
const status = page => panel(page).locator('#farm-run-status');
const seeStatus = (page, hasText) => status(page).filter({ hasText }).waitFor();
const raids = {
  horntail: { mode: 'dragon-battle', name: '闇黑龍王', job: '拳霸', hint: '打碎一座龍像選路',
    player: { x: -330, y: 1880 }, enemy: { x: -330, y: 1110, type: 'boss' } },
  pinkbean: { mode: 'pinkbean-battle', name: '皮卡啾', job: '英雄', hint: '祭司的儀式　第 1／3 波　剩 7 隻',
    player: { x: 0, y: 700 }, enemy: { x: 0, y: 70, type: 'enemy' } },
  zakum: { mode: 'zakum-battle', name: '殘暴炎魔', job: '英雄', hint: '第 1 關：剩 5 隻　增援還有 3 隻',
    player: { x: -440, y: 2430 }, enemy: { x: 440, y: 2430, type: 'elite' } },
};
let browser;

before(async () => {
  browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
});
after(async () => { await browser?.close(); });

async function replay(verify, height = 830, prepare) {
  const page = await browser.newPage({ viewport: { width: 1100, height } });
  const errors = [];
  page.setDefaultTimeout(2400);
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      window.assistantDirections = [];
      document.addEventListener('keydown', event => {
        if (!event.isTrusted && event.code.startsWith('Arrow')) window.assistantDirections.push(event.code);
      });
    });
    await page.goto((await prepare?.(page)) ?? fixture);
    await panel(page).waitFor();
    await verify(page);
    assert.deepEqual(errors, []);
  } catch (cause) {
    throw new Error(`${await status(page).textContent()}\n${await page.locator('#events').textContent()}`, { cause });
  } finally {
    await page.close();
  }
}

function enterBattle(page, kind, changes = {}) {
  return page.evaluate(({ kind, scene }) => challengeFixture.battle(kind, scene), battleScene(kind, changes));
}

function battleScene(kind, changes = {}) {
  const { name, job, hint, player, enemy } = raids[kind];
  return { kind, scene: { intro: name, job, hint, player, entities: [enemy], ...changes } };
}

const waitForDirection = page => page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 4200 });
const gameActions = async page => (await page.locator('#events').textContent()).trim().split('\n').filter(
  line => line && !/ key(?:down|up) /u.test(line));

async function noWalk(page) {
  const count = await page.evaluate(() => window.assistantDirections.length);
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => window.assistantDirections.length), count);
  assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
}

async function precheck(page, kind) {
  await selectMode(page, raids[kind].mode);
}

async function selectMode(page, value) {
  const details = panel(page).locator('details.config');
  const summary = details.locator(':scope > summary');
  if (await details.getAttribute('open') === null) await summary.click();
  await mode(page).selectOption(value);
  await summary.click();
}

for (const [kind, raid] of Object.entries(raids)) {
  test(`0.3.4 ${raid.name}出發鈕有額度行仍可按開始`, () => replay(async page => {
    await selectMode(page, raid.mode);
    const title = `${raid.name}・${kind === 'zakum' ? '困難 × 2' : '普通 × 1'}`;
    await onePlayerTeamRoom(page, '等待隊友', title);
    await page.evaluate(() => {
      const button = document.querySelector('button.cv-go');
      button.insertAdjacentHTML('beforebegin', '<span class="cv-gowrap"></span>');
      button.previousElementSibling.append(button);
      button.insertAdjacentHTML('beforeend', '<small class="rl">今天剩 5 場＋入場券 4</small>');
    });
    await panel(page).getByRole('button', { name: '開始', exact: true }).click();
    assert.deepEqual(await gameActions(page), ['自動 出發']);
    await page.evaluate(() => {
      document.getElementById('windows').innerHTML = '<div class="crm crm-loadroot"><div class="crm-st">' +
        '<div class="cv-load in" style="opacity:0"><div class="cv-lhead"><div class="cv-banner"><b></b></div></div>' +
        '<div class="cv-lcards"><div class="pc"><span class="pc-tab">其他職業</span></div></div></div></div></div>';
    });
    await page.waitForTimeout(180);
    await page.evaluate(({ title, job }) => {
      const load = document.querySelector('.cv-load');
      load.style.opacity = '';
      load.querySelector('.cv-banner > b').textContent = title;
      const own = document.createElement('div');
      own.className = 'pc';
      own.innerHTML = '<span class="pc-tab"></span><span class="pc-you">你</span>';
      own.querySelector('.pc-tab').textContent = job;
      load.querySelector('.cv-lcards').append(own);
    }, { title, job: teamEntranceJob });
    await page.waitForTimeout(180);
    await enterBattle(page, kind, { job: teamEntranceJob, intro: title });
    await seeStatus(page, '1/1 場');
    await waitForDirection(page);
  }));

  test(`0.3.4 ${raid.name}自行出發只接手本場，不需單人勾選且通訊隊員皆可見`, () => replay(async page => {
    await selectMode(page, raid.mode);
    const title = `${raid.name}・${kind === 'zakum' ? '困難 × 2' : '普通 × 1'}`;
    await onePlayerTeamRoom(page, '組隊房間', title);
    await page.evaluate(() => {
      const room = document.querySelector('.crm');
      room.dataset.phase = 'room';
      room.dataset.sologo = '0';
      room.querySelector('.cv-cards').insertAdjacentHTML('beforeend', '<button data-who="other">另一位玩家</button>');
      room.querySelector('button.cv-go small').textContent = '組隊挑戰';
    });
    await panel(page).getByRole('button', { name: '等待手動進場', exact: true }).click();
    assert.deepEqual(await gameActions(page), []);
    await page.locator('button.cv-go').click();
    await battleWithTeamControls(page, kind, { job: teamEntranceJob, intro: title });
    await page.locator('.ix-team').evaluate(team => { team.hidden = false; team.textContent = '另一位玩家'; });
    await waitForDirection(page);
    assert.equal(await confirm(page).count(), 0);
    await page.evaluate(() => raidFixture.reward());
    await noWalk(page);
    assert.deepEqual(await gameActions(page), ['手動 出發']);
  }));
}

for (const [name, change, hint] of [
  ['等候按鈕', { wait: true }, '請自行按遊戲'],
  ['不可用按鈕', { disabled: true }, '請核對'],
  ['隱藏副標', { hidden: true }, '請自行按遊戲'],
  ['不相符的額度行', { quota: '組隊挑戰' }, '請自行按遊戲'],
  ['直接掛在出發鈕的零額度', { quota: '今天剩 0 場＋入場券 4' }, '免費場次已用完'],
  ['使用入場券提示', { quota: '需要使用入場券' }, '要求使用或購買入場券'],
]) {
  test(`0.3.4 ${name}不可代為出發`, () => replay(async page => {
    await selectMode(page, raids.zakum.mode);
    await panel(page).getByRole('radio', { name: '困難', exact: true }).check();
    await onePlayerTeamRoom(page, '組隊房間', '殘暴炎魔・困難 × 2');
    await page.locator('.cv-go').evaluate((button, change) => {
      if (change.wait) button.classList.add('wait');
      if (change.disabled) button.disabled = true;
      if (change.hidden) button.querySelector('small').hidden = true;
      if (change.quota) {
        const quota = document.createElement('small');
        quota.className = 'rl';
        quota.textContent = change.quota;
        button.append(quota);
      }
    }, change);
    await seeStatus(page, hint);
    await panel(page).locator('#start').click();
    assert.deepEqual(await gameActions(page), []);
  }));
}

test('切換模式與重載不顯示舊單人勾選，仍保留自動接續偏好', () => replay(async page => {
  await page.evaluate(() => {
    const key = 'tuohuang-farm-settings';
    const prefs = JSON.parse(localStorage.getItem(key)) ?? {};
    localStorage.setItem(key, JSON.stringify({ ...prefs, soloConfirmByRaid: { horntail: true, pinkbean: false, zakum: true } }));
  });
  const autoResume = panel(page).locator('#farm-auto-resume');
  await autoResume.uncheck();
  await page.reload();
  for (const value of ['raid-cards', 'challenge-battle', 'reboot', 'normal', 'dragon-battle', 'pinkbean-battle', 'zakum-battle']) {
    await selectMode(page, value);
    assert.equal(await confirm(page).count(), 0, value);
    assert.equal(await autoResume.isChecked(), false, value);
  }
  assert.equal(await page.locator('#events').textContent(), '');
}));

for (const [kind, raid] of Object.entries(raids)) {
  test(`${raid.name}選定模式後，在有本人與真實關卡證據的戰鬥自動走位`, () => replay(async page => {
    await selectMode(page, raid.mode);
    await enterBattle(page, kind);
    await waitForDirection(page);
    assert.deepEqual(await gameActions(page), []);
  }));
}

test('從組隊龍王房轉入原生讀取，只核對本人資料後接手', () => replay(async page => {
  const raid = raids.horntail;
  await selectMode(page, raid.mode);
  await page.evaluate(({ name, job }) => {
    raidFixture.room(`${name}・普通 × 1`, job);
    const room = document.querySelector('.crm');
    room.dataset.sologo = '0';
    room.insertAdjacentHTML('afterbegin', '<div class="cv-top"><div class="cv-ttl"><b>等待隊友</b></div></div>');
    room.querySelector('.cv-go small').textContent = '組隊挑戰';
  }, raid);
  await seeStatus(page, '請自行按遊戲');
  await page.locator('.cv-go').click();
  await page.evaluate(({ name, job }) => {
    document.getElementById('windows').innerHTML = `<div class="crm crm-loadroot"><div class="crm-st">
      <div class="cv-load"><div class="cv-lhead"><div class="cv-banner"><b>${name}・普通 × 1</b></div></div>
      <div class="cv-lcards"><div class="pc"><span class="pc-tab">${job}</span><span class="pc-you">你</span></div></div>
      </div></div></div>`;
  }, raid);
  await seeStatus(page, '正在讀取');
  await enterBattle(page, 'horntail');
  await waitForDirection(page);
  assert.deepEqual(await gameActions(page), ['手動 出發']);
}));

test('龍王原生自動放大後單獨重建小圖，原 HUD 的本人與定位重新核對後可走位', () => replay(async page => {
  await precheck(page, 'horntail');
  await enterBattle(page, 'horntail', { speed: 0, zoomControls: { delay: 140 } });
  await page.locator('#events').filter({ hasText: '小地圖倍率 2.4' }).waitFor({ timeout: 4300 });
  await waitForDirection(page);
  const previous = await page.evaluate(() => {
    const canvas = document.querySelector('.ix-mini canvas');
    const replacement = canvas.cloneNode();
    replacement.getContext('2d').drawImage(canvas, 0, 0);
    canvas.replaceWith(replacement);
    return window.assistantDirections.length;
  });
  await page.waitForFunction(previous => window.assistantDirections.length > previous, previous, { timeout: 4300 });
}));

test('關閉自動接續後，短視窗中按一次接續即可接手本人單人皮卡啾', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await panel(page).locator('#farm-auto-resume').uncheck();
  await enterBattle(page, 'pinkbean');
  await noWalk(page);
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await waitForDirection(page);
}, 500));

test('F8 保留停止紀錄，重載相同炎魔 HUD 需手動按接續才可移動', () => replay(async page => {
  await precheck(page, 'zakum');
  const scene = battleScene('zakum');
  await page.addInitScript(({ kind, scene }) => {
    if (performance.getEntriesByType('navigation')[0]?.type === 'reload') {
      document.addEventListener('DOMContentLoaded', () => challengeFixture.battle(kind, scene), { once: true });
    }
  }, scene);
  await enterBattle(page, 'zakum');
  await waitForDirection(page);
  await page.keyboard.press('F8');
  await noWalk(page);
  await page.reload();
  assert.equal(await panel(page).locator('#farm-auto-resume').isChecked(), true);
  await noWalk(page);
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await waitForDirection(page);
}));

for (const [kind, raid] of Object.entries(raids)) {
  for (const target of ['', '煉獄']) {
    test(`${raid.name}${target || '舊版預設'}停止後重載經營地仍需手動接續或可信新出發`, () => replay(async page => {
      await precheck(page, kind);
      if (target) await panel(page).getByRole('radio', { name: target, exact: true }).check();
      const scene = target ? { intro: `${raid.name}・${target} × 6` } : {};
      await enterBattle(page, kind, scene);
      await waitForDirection(page);
      await page.keyboard.press('F8');
      await noWalk(page);

      await page.reload();
      await page.getByRole('button', { name: '出發拓荒', exact: true }).waitFor();
      await page.waitForTimeout(300);
      assert.equal(await panel(page).locator('#farm-auto-resume').isChecked(), true);
      if (target) assert.equal(await panel(page).getByRole('radio', { name: target, exact: true }).isChecked(), true);
      await enterBattle(page, kind, scene);
      await page.waitForTimeout(1500);
      assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
      assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
      assert.deepEqual(await gameActions(page), []);

      await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
      await waitForDirection(page);
      await panel(page).getByRole('button', { name: '停止 F8', exact: true }).click();
      await noWalk(page);
      const stoppedCount = await page.evaluate(() => window.assistantDirections.length);
      await page.evaluate(({ title, job }) => {
        raidFixture.room(title, job);
        document.querySelector('.crm').dataset.sologo = '1';
      }, { title: `${raid.name}・${target || '普通'} × ${target ? '6' : '1'}`, job: raid.job });
      await page.locator('.cv-go').click();
      await enterBattle(page, kind, scene);
      await page.waitForFunction(count => window.assistantDirections.length > count, stoppedCount, { timeout: 4200 });
      assert.deepEqual(await gameActions(page), ['手動 出發']);
    }));
  }
}

test('停止後從缺本人識別的房間出發，沒有可信新出發仍不得自動接手炎魔', () => replay(async page => {
  await precheck(page, 'zakum');
  const raid = raids.zakum;
  await panel(page).getByRole('radio', { name: '煉獄', exact: true }).check();
  const scene = { intro: `${raid.name}・煉獄 × 6` };
  await enterBattle(page, 'zakum', scene);
  await waitForDirection(page);
  await page.keyboard.press('F8');
  await noWalk(page);
  const stoppedCount = await page.evaluate(() => window.assistantDirections.length);
  await page.evaluate(({ name, job }) => {
    raidFixture.room(`${name}・煉獄 × 6`, job);
    document.querySelector('.crm').dataset.sologo = '1';
    document.querySelector('.cv-cards .me').removeAttribute('data-who');
  }, raid);
  await page.locator('.cv-go').click();
  await enterBattle(page, 'zakum', scene);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.assistantDirections.length), stoppedCount);
  assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
  assert.deepEqual(await gameActions(page), ['手動 出發']);
}));

test('已停止的炎魔重載後，即使顯示起手牌及結算也不代按', () => replay(async page => {
  const kind = 'zakum';
  await precheck(page, kind);
  await enterBattle(page, kind, { job: '箭神' });
  await waitForDirection(page);
  await page.keyboard.press('F8');
  await noWalk(page);
  await page.reload();
  await page.getByRole('button', { name: '出發拓荒', exact: true }).waitFor();
  await page.waitForTimeout(300);
  await enterBattle(page, kind, { job: '箭神' });
  await page.evaluate(() => {
    raidFixture.cards('選一個起手技能', [{ name: '暴風神射' }]);
  });
  await page.waitForTimeout(1350);
  assert.deepEqual(await gameActions(page), []);
  await page.evaluate(() => {
    document.getElementById('modal').replaceChildren();
    raidFixture.reward();
    raidFixture.result();
  });
  await page.waitForTimeout(650);
  assert.deepEqual(await gameActions(page), []);
  assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
}));

test('重載後先有同一炎魔畫面，再收到分頁識別仍保留 F8 停止', () => replay(async page => {
  await precheck(page, 'zakum');
  await enterBattle(page, 'zakum');
  await waitForDirection(page);
  await page.keyboard.press('F8');
  await noWalk(page);

  await page.reload();
  await panel(page).waitFor();
  await enterBattle(page, 'zakum');
  await page.waitForTimeout(380);
  assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
  await page.evaluate(() => window.sendRecoveredTabId());
  await page.waitForTimeout(1500);
  assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
  assert.deepEqual(await gameActions(page), []);

  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await waitForDirection(page);
}, 830, async page => {
  const origin = 'https://tuohuang.app';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || !/^\/game\/(?:tests|chrome-extension)\/[a-z-]+\.(?:html|js)$/u.test(url.pathname)) return route.abort();
    return route.fulfill({ path: join(__dirname, '..', url.pathname.slice('/game/'.length)) });
  });
  await page.addInitScript(() => {
    const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    Object.defineProperty(window.chrome, 'runtime', { value: {
      id: 'local-fixture',
      getManifest: () => ({ version: '0.3.2' }),
      sendMessage: () => reload ? new Promise(resolve => {
        window.sendRecoveredTabId = () => resolve({ tabId: 17 });
      }) : Promise.resolve({ tabId: 17 }),
    } });
  });
  return origin + '/game/tests/challenge-fixture.html?case=camp';
}));

test('等待本人資料時按 F8，即使戰鬥 HUD 和本人資料一起重建也不會自動走位', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await enterBattle(page, 'pinkbean', { job: '' });
  await seeStatus(page, '等待辨識本場職業');
  await page.keyboard.press('F8');
  await seeStatus(page, '已停止');
  await enterBattle(page, 'pinkbean');
  await noWalk(page);
  assert.equal(await panel(page).locator('#farm-auto-resume').isChecked(), true);
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await waitForDirection(page);
}));

test('只選擇皮卡啾模式時不會接手辨識清楚的龍王或一般戰鬥', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await enterBattle(page, 'horntail');
  await noWalk(page);
  await page.evaluate(() => challengeFixture.battle('shaolin', { intro: '水世界', job: '英雄', wave: '第一波 1 / 30' }));
  await noWalk(page);
}));

test('皮卡啾在原 HUD 加入隊員後持續走位，觀戰出現則停步', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await enterBattle(page, 'pinkbean', { speed: 100 });
  await waitForDirection(page);
  const y = await page.evaluate(() => challengeFixture.state().player.y);
  await page.evaluate(() => document.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ix-team">隊伍</div>'));
  await page.waitForFunction(previous => challengeFixture.state().player.y < previous, y);
  await page.evaluate(() => document.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ix-spec">觀戰中</div>'));
  await page.waitForFunction(() => challengeFixture.state().held.length === 0);
  await page.evaluate(() => document.querySelector('.ix-team').remove());
  await noWalk(page);
}));

test('關閉自動接續遇到儲存失敗仍會立即放開方向鍵', () => replay(async page => {
  await precheck(page, 'horntail');
  await enterBattle(page, 'horntail');
  await waitForDirection(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key === 'tuohuang-farm-settings') throw new DOMException('Storage full', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  const autoResume = panel(page).locator('#farm-auto-resume');
  await autoResume.uncheck();
  await noWalk(page);
  assert.equal(await autoResume.isChecked(), false);
}));

test('只有泛用第一關或面板職業時不接手炎魔；收到明確炎魔與本人證據才走位', () => replay(async page => {
  await precheck(page, 'zakum');
  await enterBattle(page, 'zakum', { intro: '', job: '' });
  await noWalk(page);
  await page.evaluate(() => {
    challengeFixture.announcement('殘暴炎魔・困難 × 2');
    document.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ix-dmg"><div class="ls"><div class="r"><span>無雙劍舞</span></div></div></div>');
  });
  await noWalk(page);
  await page.evaluate(() => {
    document.querySelector('#hud').insertAdjacentHTML('beforeend', '<div class="oh-status"><span class="jb">英雄</span></div>');
  });
  await waitForDirection(page);
}));

test('已看到房間的不同本人職業或已知相反難度時不走位', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await page.evaluate(() => {
    raidFixture.room('皮卡啾・普通 × 1', '拳霸');
    document.querySelector('.crm').dataset.sologo = '1';
  });
  await seeStatus(page, '將代按遊戲');
  await enterBattle(page, 'pinkbean');
  await noWalk(page);
  await raidCamp(page);
  await enterBattle(page, 'pinkbean', { intro: '皮卡啾・困難 × 2' });
  await noWalk(page);
}));

async function raidCamp(page) {
  await page.evaluate(() => raidFixture.camp());
  await seeStatus(page, '進入單人');
}

test('從遊戲手動出發後只接本場，既不代開獎也不續打', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await page.evaluate(() => {
    raidFixture.room('皮卡啾・普通 × 1', '英雄');
    document.querySelector('.crm').dataset.sologo = '1';
    document.querySelector('.cv-cards').insertAdjacentHTML('beforeend', '<div class="pc empty">空位</div>');
  });
  await page.locator('button.cv-go').click();
  await enterBattle(page, 'pinkbean');
  await waitForDirection(page);
  await page.evaluate(() => {
    challengeFixture.announcement('討伐成功');
    document.getElementById('modal').innerHTML = '<div class="modal-layer ic-dim"><div class="rc-wrap"><div class="rc-win">' +
      '<div class="rc-plate">通關寶箱</div><button class="rc-seat" data-log="寶箱 1">選這個</button>' +
      '<button class="rc-ok" data-log="收下">收下</button></div></div></div>';
  });
  await seeStatus(page, '請手動處理獎勵');
  await noWalk(page);
  assert.deepEqual(await gameActions(page), ['手動 出發']);
}));

const teamEntranceJob = '暗影神偷';
const teamEntranceDragon = {
  hint: '樹門亮了：走進去到下一間', player: { x: -2400, y: 3260 },
  entities: [], intro: '', job: teamEntranceJob,
};
const teamEntranceZakum = {
  hint: '第 1 關：剩 55 隻　增援還有 84 隻', intro: '', job: teamEntranceJob,
};

async function onePlayerTeamRoom(page, heading, title) {
  await page.evaluate(({ heading, title, job }) => {
    raidFixture.room(title, job);
    const room = document.querySelector('.crm');
    room.dataset.sologo = '1';
    const display = document.createElement('div');
    display.className = 'cv-top';
    display.innerHTML = '<div class="cv-ttl"><b></b></div>';
    display.querySelector('b').textContent = heading;
    room.prepend(display);
    room.querySelector('.cv-cards').insertAdjacentHTML('beforeend', '<div class="pc empty" data-slot="1">空位</div>');
  }, { heading, title, job: teamEntranceJob });
}

async function battleWithTeamControls(page, kind, changes = {}) {
  const { scene } = battleScene(kind, changes);
  await page.evaluate(({ kind, scene }) => {
    challengeFixture.battle(kind, scene);
    const hud = document.querySelector('#hud .ih');
    hud.querySelector('.ix-mini').classList.add('tap');
    hud.insertAdjacentHTML('beforeend', '<div class="ix-team" hidden></div><div class="ix-comm" hidden></div>');
  }, { kind, scene });
}

for (const heading of ['等待隊友', '配對中']) {
  test(`一人入口 ${heading} 可按開始出發困難炎魔`, () => replay(async page => {
    await selectMode(page, raids.zakum.mode);
    await panel(page).getByRole('radio', { name: '困難', exact: true }).check();
    await onePlayerTeamRoom(page, heading, '殘暴炎魔・困難 × 2');
    await panel(page).getByRole('button', { name: '開始', exact: true }).click();
    assert.deepEqual(await gameActions(page), ['自動 出發']);
    await battleWithTeamControls(page, 'zakum', { ...teamEntranceZakum, intro: '殘暴炎魔・困難 × 2' });
    await waitForDirection(page);
  }));
}

test('龍王樹門接續時避開遊戲遮罩，畫面恢復後走位且 F8 即停', () => replay(async page => {
  await selectMode(page, raids.horntail.mode);
  await battleWithTeamControls(page, 'horntail', teamEntranceDragon);
  await page.evaluate(() => raidFixture.cards('等待隊友選好技能'));
  await noWalk(page);
  const toggle = panel(page).locator('#farm-panel-toggle');
  const compact = panel(page).locator('#farm-compact-status');
  await page.evaluate(() => document.getElementById('modal').replaceChildren());
  await toggle.click();
  await page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 6500 });
  assert.equal(await panel(page).locator('#start').textContent(), '自動戰鬥中');
  assert.match(await compact.textContent(), /^(?:戰鬥中|樹門指示)$/u);
  assert.match(await status(page).textContent(), /樹門|等待傳送/u);
  await toggle.click();
  await page.keyboard.press('F8');
  await noWalk(page);
  assert.deepEqual(await gameActions(page), []);
}));

test('三王自動戰鬥不因通訊或隊員套用組隊紅橙候補，純選卡沿用組隊規則', () => replay(async page => {
  await selectMode(page, raids.horntail.mode);
  await page.evaluate(() => {
    const key = 'tuohuang-farm-settings';
    const prefs = JSON.parse(localStorage.getItem(key));
    prefs.plans = { ...prefs.plans, 暗影神偷: { opening: '迴旋斬' } };
    localStorage.setItem(key, JSON.stringify(prefs));
  });
  await battleWithTeamControls(page, 'horntail', teamEntranceDragon);
  await waitForDirection(page);

  await page.evaluate(() => raidFixture.cards('本局等級提升！Lv. 2', [
    { name: '飛刀斬', tag: '紅色強化', level: 'Lv. 1 → 2' },
  ]));
  await seeStatus(page, '沒有符合設定的牌');
  assert.deepEqual(await gameActions(page), []);
  await page.evaluate(() => {
    const team = document.querySelector('.ix-team');
    team.textContent = '隊友';
    team.hidden = false;
    raidFixture.cards('本局等級提升！Lv. 3', [
      { name: '飛刀斬', tag: '紅色強化', level: 'Lv. 1 → 2' },
    ]);
  });
  await seeStatus(page, '沒有符合設定的牌');
  assert.deepEqual(await gameActions(page), []);
  await page.keyboard.press('F8');
  await selectMode(page, 'raid-cards');
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await page.locator('#events').filter({ hasText: '自動 飛刀斬' }).waitFor();
  await seeStatus(page, '組隊自動選卡中');
  await noWalk(page);
  assert.deepEqual(await gameActions(page), ['自動 飛刀斬']);
}));

test('一人入口 重整後困難炎魔無片頭，以完整首關進度和地形核對後走位', () => replay(async page => {
  await precheck(page, 'zakum');
  await panel(page).getByRole('radio', { name: '困難', exact: true }).check();
  await page.reload();
  assert.equal(await panel(page).getByRole('radio', { name: '困難', exact: true }).isChecked(), true);
  await battleWithTeamControls(page, 'zakum', teamEntranceZakum);
  await page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 6500 });
  assert.deepEqual(await gameActions(page), []);
}));

test('皮卡啾隊員晚到、重建 HUD 或分頁重整，仍可核對本人並接手', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await battleWithTeamControls(page, 'pinkbean');
  await waitForDirection(page);
  await page.locator('.ix-team').evaluate(team => {
    team.textContent = '隊友';
    team.hidden = false;
  });
  const before = await page.evaluate(() => window.assistantDirections.length);
  await battleWithTeamControls(page, 'pinkbean');
  await page.waitForFunction(previous => window.assistantDirections.length > previous, before, { timeout: 4300 });

  await page.reload();
  await battleWithTeamControls(page, 'pinkbean');
  await waitForDirection(page);
  const reloaded = await page.evaluate(() => window.assistantDirections.length);
  await onePlayerTeamRoom(page, '等待隊友', '皮卡啾・普通 × 1');
  await page.locator('.cv-go').click();
  await battleWithTeamControls(page, 'pinkbean', { job: teamEntranceJob });
  await page.waitForFunction(previous => window.assistantDirections.length > previous, reloaded, { timeout: 4200 });
  assert.deepEqual(await gameActions(page), ['手動 出發']);
}));

test('模糊房名和招募房的非一人挑戰按鈕不會自動出發', () => replay(async page => {
  await selectMode(page, raids.horntail.mode);
  for (const heading of ['其他房間等待隊友', '招募中']) {
    await onePlayerTeamRoom(page, heading, '闇黑龍王・普通 × 1');
    await page.locator('.cv-go > small').evaluate(node => { node.textContent = '組隊挑戰'; });
    await panel(page).getByRole('button', { name: '等待手動進場', exact: true }).waitFor();
    await seeStatus(page, '請自行按遊戲');
    assert.deepEqual(await gameActions(page), []);
  }
}));

test('王名辨識前出現過隊員，仍須等本人關卡辨識才走位', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await battleWithTeamControls(page, 'pinkbean', { intro: '', hint: '' });
  await page.locator('.ix-team').evaluate(team => {
    team.textContent = '隊友';
    team.hidden = false;
  });
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
  await page.locator('.ix-team').evaluate((team, hint) => {
    team.remove();
    raidFixture.setHint(hint);
  }, raids.pinkbean.hint);
  await waitForDirection(page);
}));

test('組隊讀取名單的其他人不影響同王重整後接手', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await page.evaluate(() => {
    raidFixture.loading('皮卡啾・普通', '英雄');
    document.querySelector('.cv-lcards .pc:not(:has(.pc-you))').hidden = true;
  });
  await seeStatus(page, '正在讀取');
  await page.reload();
  await battleWithTeamControls(page, 'pinkbean');
  await waitForDirection(page);
}));

test('F8 後重建皮卡啾戰鬥畫面仍要手動接續，實際遊戲遮罩會放開方向鍵', () => replay(async page => {
  await selectMode(page, raids.pinkbean.mode);
  await battleWithTeamControls(page, 'pinkbean');
  await waitForDirection(page);
  await page.keyboard.press('F8');
  const stopped = await page.evaluate(() => window.assistantDirections.length);
  await battleWithTeamControls(page, 'pinkbean');
  await page.waitForTimeout(4300);
  assert.equal(await page.evaluate(() => window.assistantDirections.length), stopped);
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await page.waitForFunction(previous => window.assistantDirections.length > previous, stopped, { timeout: 6500 });
  await page.evaluate(() => raidFixture.cards('等待隊友選好技能'));
  await page.waitForFunction(() => challengeFixture.state().held.length === 0);
  await noWalk(page);
}));

for (const transition of ['重建 HUD', '同分頁重整']) {
  test(`王名出現前曾看到隊員，${transition}不影響核對本人後接續`, () => replay(async page => {
    await precheck(page, 'pinkbean');
    await battleWithTeamControls(page, 'pinkbean', { intro: '', hint: '' });
    await page.locator('.ix-team').evaluate(team => {
      team.textContent = '隊友';
      team.hidden = false;
    });
    await page.waitForTimeout(520);
    await page.locator('.ix-team').evaluate(team => team.remove());
    await page.waitForTimeout(180);
    if (transition === '同分頁重整') {
      await page.reload();
      await seeStatus(page, '進入單人普通皮卡啾房後');
      await page.waitForTimeout(400);
    }
    await battleWithTeamControls(page, 'pinkbean');
    await page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 4850 });

    await page.keyboard.press('F8');
    await noWalk(page);
    const stopped = await page.evaluate(() => window.assistantDirections.length);
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await page.waitForFunction(previous => window.assistantDirections.length > previous, stopped, { timeout: 4200 });
    if (transition === '同分頁重整') {
      await onePlayerTeamRoom(page, '等待隊友', '皮卡啾・普通 × 1');
      await page.locator('.cv-go').click();
      await battleWithTeamControls(page, 'pinkbean', { job: teamEntranceJob });
      await waitForDirection(page);
      assert.deepEqual(await gameActions(page), ['手動 出發']);
    } else {
      await page.evaluate(() => {
        raidFixture.result();
        document.querySelector('.ir2 .ttl > i').textContent = '皮卡啾';
      });
      await seeStatus(page, '戰鬥已結束');
      await raidCamp(page);
      await battleWithTeamControls(page, 'pinkbean');
      await page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 6500 });
      assert.deepEqual(await gameActions(page), []);
    }
  }));
}

test('尚無王名的讀取頁有第二位玩家，重整後仍可接續正確的王', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await page.evaluate(() => raidFixture.loading('', '英雄'));
  await seeStatus(page, '副本讀取中');
  await page.reload();
  await battleWithTeamControls(page, 'pinkbean');
  await waitForDirection(page);
}));

test('泛用樹門提示不能把場景判成皮卡啾，重整看清楚後接續', () => replay(async page => {
  await precheck(page, 'pinkbean');
  await battleWithTeamControls(page, 'pinkbean', { intro: '', hint: '樹門亮了：走進去到下一間' });
  await page.locator('.ix-team').evaluate(team => {
    team.textContent = '隊友';
    team.hidden = false;
  });
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
  await page.reload();
  await battleWithTeamControls(page, 'pinkbean');
  await waitForDirection(page);
}));

for (const fault of ['停止儲存拒讀', '無分頁識別', '負值分頁識別']) {
  test(`同場反證 ${fault}時第一次可自動走，F8 重整後須手動接續`, () => replay(async page => {
    await precheck(page, 'zakum');
    await enterBattle(page, 'zakum');
    await waitForDirection(page);
    await page.keyboard.press('F8');
    await noWalk(page);

    await page.reload();
    if (fault === '無分頁識別') await battleWithTeamControls(page, 'zakum');
    else await enterBattle(page, 'zakum');
    await seeStatus(page, /無法核對本分頁的停止紀錄.*接續本場/u);
    await noWalk(page);
    assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 6500 });
  }, 830, async page => {
    await page.addInitScript(fault => {
      if (fault === '停止儲存拒讀') {
        const get = Storage.prototype.getItem;
        Storage.prototype.getItem = function (key) {
          if (this === sessionStorage && key === 'tuohuang-battle-v1') throw new DOMException('拒讀停止紀錄', 'SecurityError');
          return get.call(this, key);
        };
      } else {
        Object.defineProperty(window.chrome, 'runtime', { value: {
          id: 'local-fixture',
          getManifest: () => ({ version: '0.3.3' }),
          sendMessage: () => Promise.resolve(fault === '負值分頁識別' ? { tabId: -1 } : {}),
        } });
      }
    }, fault);
    if (fault === '停止儲存拒讀') return fixture;
    const origin = 'https://tuohuang.app';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || !/^\/game\/(?:tests|chrome-extension)\/[a-z-]+\.(?:html|js)$/u.test(url.pathname)) return route.abort();
      return route.fulfill({ path: join(__dirname, '..', url.pathname.slice('/game/'.length)) });
    });
    return origin + '/game/tests/challenge-fixture.html?case=camp';
  }));
}

async function seedTeamGuard(page, { unnamed = false, alone = false } = {}) {
  await page.evaluate(({ unnamed, alone }) => {
    sessionStorage.setItem('tuohuang-manual-battle-v1', JSON.stringify({
      tab: 'fixture', path: location.pathname, otherBattle: true, challengeEnded: false,
      raidWithKnownTeammates: unnamed || alone ? '' : '皮卡啾',
      unidentifiedRaidTeammates: unnamed,
    }));
  }, { unnamed, alone });
}

async function refuseGuardWhileReloading(page) {
  await page.addInitScript(() => {
    window.fixtureGuardDenied = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (this === sessionStorage && key === 'tuohuang-manual-battle-v1' && window.fixtureGuardDenied) {
        throw new DOMException('測試中暫時讀不到舊的戰鬥紀錄', 'SecurityError');
      }
      return read.call(this, key);
    };
  });
  return fixture;
}

for (const scenario of [
  { name: '具名隊伍' },
  { name: '未定名隊伍', unnamed: true, late: true },
  { name: '舊隊伍紀錄及關閉自動接續', manual: true },
]) {
  test(`讀回舊的隊伍紀錄時 ${scenario.name} 仍可手動接續走位`, () => replay(async page => {
    await precheck(page, 'pinkbean');
    if (scenario.manual) await panel(page).locator('#farm-auto-resume').uncheck();
    await seedTeamGuard(page, scenario);
    await page.reload();
    await battleWithTeamControls(page, 'pinkbean');
    await seeStatus(page, '無法核對本分頁的停止紀錄');
    if (scenario.late) await page.waitForTimeout(4350);
    assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
    await page.evaluate(() => { window.fixtureGuardDenied = false; });
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await waitForDirection(page);
    assert.equal(await panel(page).getByRole('button', { name: '確認本場職業', exact: true }).isVisible(), false);
  }, 830, refuseGuardWhileReloading));
}

for (const scenario of [
  { name: '具名隊伍' },
  { name: '未定名隊伍', unnamed: true },
  { name: '無隊員的對照', alone: true },
  { name: '走位後紀錄才恢復可讀', alreadyWalking: true },
]) {
  test(`接續期間舊紀錄恢復可讀 ${scenario.name} 不影響本人走位`, () => replay(async page => {
    await precheck(page, 'pinkbean');
    await seedTeamGuard(page, scenario);
    await page.reload();
    const distant = { player: { x: 0, y: 700 }, entities: [{ x: 0, y: 70, type: 'enemy' }], speed: 100 };
    await battleWithTeamControls(page, 'pinkbean', distant);
    await seeStatus(page, '無法核對本分頁的停止紀錄');
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    if (scenario.alreadyWalking) {
      await page.waitForFunction(() => challengeFixture.state().held.length > 0, null, { timeout: 6500 });
    }
    const count = await page.evaluate(() => {
      window.fixtureGuardDenied = false;
      return window.assistantDirections.length;
    });
    await page.waitForFunction(previous => window.assistantDirections.length > previous, count, { timeout: 6500 });
    assert.doesNotMatch(await status(page).textContent(), /組隊.*請自行走位/u);
  }, 830, refuseGuardWhileReloading));
}

for (const teammate of [false, true]) {
  test(`首次 HUD 判讀前手動接手${teammate ? '含隊員介面' : '僅本人介面'}的龍王`, () => replay(async page => {
    await selectMode(page, raids.horntail.mode);
    await panel(page).locator('#farm-auto-resume').uncheck();
    await battleWithTeamControls(page, 'horntail', teamEntranceDragon);
    if (teammate) await page.locator('.ix-team').evaluate(team => {
      team.textContent = '隊友';
      team.hidden = false;
    });
    await panel(page).locator('#start').click();
    assert.deepEqual(await page.evaluate(() => window.assistantDirections), []);
    await page.evaluate(() => { window.fixturePauseAssistantTick = false; });
    await page.waitForFunction(() => window.assistantDirections.length > 0, null, { timeout: 6500 });
  }, 830, async page => {
    await page.addInitScript(() => {
      const schedule = window.setInterval;
      window.fixturePauseAssistantTick = true;
      window.setInterval = (callback, delay, ...args) => schedule(delay === 130 && typeof callback === 'function' ?
        (...parameters) => { if (!window.fixturePauseAssistantTick) callback(...parameters); } : callback, delay, ...args);
    });
    return fixture;
  }));
}

test('同一個組隊 HUD 從純選卡切到對應的自動戰鬥即可走位', () => replay(async page => {
  await selectMode(page, 'raid-cards');
  await seedTeamGuard(page);
  await battleWithTeamControls(page, 'pinkbean');
  await page.locator('.ix-team').evaluate(team => { team.hidden = false; team.textContent = '另一位玩家'; });
  await seeStatus(page, '組隊自動選卡中');
  await noWalk(page);
  await page.keyboard.press('F8');
  await selectMode(page, raids.pinkbean.mode);
  await noWalk(page);
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await waitForDirection(page);
  assert.equal(await panel(page).getByRole('button', { name: '確認本場職業', exact: true }).isVisible(), false);
}));
