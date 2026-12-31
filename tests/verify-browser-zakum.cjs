'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'zakum-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events').textContent();
const storageKey = 'tuohuang-farm-settings';
const checkpointKey = 'tuohuang-battle-v1';

async function withRaidPage(browser, scenario, verify,
  { autoResume = true, movement = 'stationary-no-pickup', mode = 'challenge-battle', removeSkills } = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, enabled, movement, mode, removeSkills }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        mode, movement, job: '暗影神偷', autoResume: enabled,
        plans: { 暗影神偷: { opening: '迴旋斬', skills: ['瞬步連擊', '迴旋斬'], removeSkills }, 英雄: { opening: '究極突刺' } },
      }));
    }, { key: storageKey, enabled: autoResume, movement, mode, removeSkills });
    await page.goto(fixture + '?case=' + scenario);
    await verify(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function actions(page, expected) {
  const text = expected.join('\n') + '\n';
  try {
    await page.waitForFunction(value => document.getElementById('events').textContent === value, text, { timeout: 3200 });
  } catch (cause) {
    throw new Error(`預期事件：${text}實際事件：${await events(page)}狀態：${await status(page).textContent()}`, { cause });
  }
}

async function noMoreActions(page, expected = [], duration = 900) {
  await page.waitForTimeout(duration);
  assert.equal(await events(page), expected.length ? expected.join('\n') + '\n' : '');
}

async function verifyBossCards(browser) {
  const bosses = [
    { name: '闇黑龍王', early: '迷宮室 1／3　鑰匙龍還在　剩 7 隻　增援 5', late: '闇黑龍王 45%　部位 4／8',
      parts: ['闇黑龍王的頭 A　Lv.175', '闇黑龍王的尾巴　Lv.175'] },
    { name: '皮卡啾', early: '祭司的儀式　第 2／3 波　剩 14 隻', late: '第 3／5 階段　神像 74%　倒 1／3',
      parts: ['賢者所羅門　Lv.175', '輝沁　Lv.175'] },
  ];
  for (const { name, early, late, parts } of bosses) {
    await withRaidPage(browser, 'camp', async page => {
      await page.evaluate(name => {
        globalThis.raidFixture.loading(name + '・煉獄', '英雄');
        document.querySelector('.cv-lcards .pc:not(:has(.pc-you))').remove();
      }, name);
      await noMoreActions(page, [], 450);
      await page.evaluate(() => {
        globalThis.raidFixture.battle({ minimap: false });
        globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
      });
      const expected = ['自動 究極突刺'];
      await actions(page, expected);
      assert.ok((await status(page).textContent()).includes(name));
      await page.keyboard.down('ArrowRight');
      expected.push('手動 keydown ArrowRight');
      await page.evaluate(early => {
        globalThis.raidFixture.setHint(early);
        globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '究極突刺', level: 'Lv. 1 → 2' }]);
      }, early);
      expected.push('自動 究極突刺');
      await actions(page, expected);
      await page.evaluate(late => {
        globalThis.raidFixture.setHint(late);
        globalThis.raidFixture.storedBuff(1);
      }, late);
      expected.push('自動 選 BUFF 寶箱', '自動 冷卻藥丸');
      await actions(page, expected);
      await page.keyboard.up('ArrowRight');
      expected.push('手動 keyup ArrowRight');
      await page.keyboard.press('F8');
      await page.evaluate(() => {
        globalThis.raidFixture.setHint('');
        globalThis.raidFixture.cards('技能升級寶箱：選一招升級', [{ name: '究極突刺', tier: 2 }]);
      });
      await noMoreActions(page, expected, 640);
      await panel(page).locator('#start').click();
      expected.push('自動 究極突刺');
      await actions(page, expected);
      await page.evaluate(() => {
        globalThis.raidFixture.cards('選一個起手技能', [{ name: '究極突刺' }]);
        globalThis.raidFixture.reward();
      });
      await noMoreActions(page, expected, 600);
      await page.evaluate(name => {
        document.getElementById('modal').replaceChildren();
        document.getElementById('hud').replaceChildren();
        globalThis.raidFixture.result();
        document.querySelector('.ir2 .ttl i').textContent = name;
      }, name);
      await noMoreActions(page, expected);
    }, { mode: 'normal', movement: 'patrol' });
    console.log(name + ' 單人讀取職業、起手、升級、累積 BUFF、走位鍵、F8 接續及手動結算');

    for (const [index, clue] of [
      { intro: name }, { hint: early }, { hint: late }, { bossParts: parts },
      { boss: '最終 BOSS・' + name + '　Lv.180' }, { party: true, hint: late },
    ].entries()) {
      await withRaidPage(browser, 'camp', async page => {
        await page.evaluate(clue => {
          globalThis.raidFixture.battle({ ...clue, job: '英雄' });
          globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }], 'wait');
        }, clue);
        const manual = index % 2 === 1;
        if (manual) {
          await noMoreActions(page, [], 520);
          await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
        }
        const expected = ['自動 究極突刺'];
        await actions(page, expected);
        assert.ok((await status(page).textContent()).includes(name));
        await page.keyboard.press('w');
        expected.push('手動 keydown KeyW', '手動 keyup KeyW');
        await noMoreActions(page, expected, 470);
        await page.evaluate(() => {
          globalThis.raidFixture.setHint('');
          document.querySelector('.ix-team')?.remove();
          document.querySelector('.ix-ann').hidden = true;
          document.querySelector('.ih-boss')?.remove();
          document.querySelector('.ih-bossx')?.remove();
          globalThis.raidFixture.cards('戰鬥命令：選一招升級', [{ name: '究極突刺', tier: 1 }]);
        });
        expected.push('自動 究極突刺');
        await actions(page, expected);
        await page.evaluate(() => {
          document.querySelector('.ih').insertAdjacentHTML('beforeend', '<button class="ix-spec">觀戰</button>');
          globalThis.raidFixture.storedUpgrades(2);
        });
        await noMoreActions(page, expected, 580);
      }, { autoResume: index % 2 === 0, mode: index === 5 ? 'reboot' : 'challenge-battle', movement: 'patrol' });
    }
    console.log(name + ' 中途接續、單人和組隊只選卡、等待隊友、提示消失與觀戰保護');

    await withRaidPage(browser, 'camp', async page => {
      await page.evaluate(name => {
        globalThis.raidFixture.battle({ intro: name, minimap: false });
        globalThis.raidFixture.cards('本局等級提升！Lv. 2', [
          { name: '飛刀斬', tag: '紅色強化', level: 'Lv. 1 → 2' },
        ]);
      }, name);
      await noMoreActions(page, [], 900);
      await page.keyboard.press('F8');
      await page.evaluate(() => {
        document.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ix-team">隊伍</div>');
      });
      await noMoreActions(page, [], 900);
      await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
      const expected = ['自動 飛刀斬'];
      await actions(page, expected);
      await page.evaluate(() => {
        globalThis.raidFixture.cards('技能升級寶箱：選一招升級', [
          { name: '落葉斬', tag: '紅色強化', level: 'Lv. 2 → 3' },
        ]);
      });
      await noMoreActions(page, expected, 900);
      await page.keyboard.press('F8');
      await page.evaluate(() => {
        globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]);
      });
      await noMoreActions(page, expected, 900);
      await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
      await actions(page, [...expected, '自動 瞬步連擊']);
    }, { mode: 'normal', movement: 'patrol', removeSkills: ['落葉斬'] });
    console.log(name + ' 單人到組隊的 F8 停止、紅牌備援及禁選保護');
  }
  for (const [intro, party, expected] of [
    ['時間神殿', false, []],
    ['殘暴炎魔', false, ['自動 迴旋斬']],
    ['皮卡啾', true, ['自動 迴旋斬']],
  ]) {
    await withRaidPage(browser, 'camp', async page => {
      await page.evaluate(() => globalThis.raidFixture.loading('闇黑龍王・煉獄', '英雄'));
      await status(page).filter({ hasText: '特殊副本正在讀取' }).waitFor({ timeout: 2200 });
      await page.evaluate(({ intro, party }) => {
        globalThis.raidFixture.battle({ intro, party, minimap: false });
        globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
      }, { intro, party });
      if (expected.length) await actions(page, expected);
      await noMoreActions(page, expected);
      const text = await status(page).textContent();
      assert.doesNotMatch(text, /闇黑龍王|英雄/u);
      if (party) assert.match(text, /^組隊 · 皮卡啾 · 暗影神偷 · /u);
    });
  }
  console.log('明確片頭取代舊龍王載入，保留新關的有效隊伍標記');
  await withRaidPage(browser, 'camp', async page => {
    for (const clue of [
      { intro: '時間神殿', hint: '第 3 關：剩 3 隻' }, { boss: '最終 BOSS・皮卡啾幻影　Lv.180' },
      { bossParts: ['闇黑龍王的裝備　Lv.170'] }, { hint: '第 3／5 階段' }, { announcement: '討伐闇黑龍王' },
    ]) {
      await page.evaluate(clue => {
        globalThis.raidFixture.battle(clue);
        globalThis.raidFixture.cards();
      }, clue);
      await noMoreActions(page, [], 740);
    }
  });
  console.log('一般關卡、相似首領名及非專屬提示不接手');
}

async function verifySolo(browser) {
  await withRaidPage(browser, 'raid', async page => {
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.keyboard.press('w');
    await page.keyboard.press('ArrowRight');
    expected.push('手動 keydown KeyW', '手動 keyup KeyW', '手動 keydown ArrowRight', '手動 keyup ArrowRight');
    await panel(page).locator('#start').click();
    await page.evaluate(() => globalThis.raidFixture.storedUpgrades(0));
    await noMoreActions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.storedUpgrades(2));
    expected.push('自動 選升級卡', '自動 迴旋斬');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.cards('技能升級寶箱：選一招升級', [
      { name: '迴旋斬', tag: '綠色強化' }, { name: '瞬步連擊', tag: '紅色強化' },
    ]));
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.cards('戰鬥命令：選一招升級', [
      { name: '迴旋斬', tier: 0 }, { name: '瞬步連擊', tier: 0 },
    ]));
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await page.keyboard.press('F8');
    await page.evaluate(() => globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]));
    await noMoreActions(page, expected);
    await panel(page).locator('#start').click();
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 4', [{ name: '迴旋斬', level: 'Lv. 3 → 4' }]);
      globalThis.raidFixture.reward();
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      document.querySelector('#modal .rc-win').parentElement.remove();
      globalThis.raidFixture.setHint('');
      globalThis.raidFixture.result();
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => document.getElementById('windows').replaceChildren());
    await noMoreActions(page, expected);
  });
  console.log('單人炎魔選技能、累積卡、手動走位暫停、F8 與結算');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room());
    await noMoreActions(page);
    await page.locator('.cv-go[data-act=start]').click();
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      globalThis.raidFixture.openingWithControls();
    });
    const expected = ['手動 出發', '自動 移除', '自動 落葉斬', '自動 重抽', '自動 迴旋斬'];
    await actions(page, expected);
    await noMoreActions(page, expected);
  });
  console.log('手動出發後片頭前可移除、重抽及選起手');

  await withRaidPage(browser, 'raid', async page => {
    await noMoreActions(page);
    await panel(page).locator('#start').click();
    await actions(page, ['自動 迴旋斬']);
    await panel(page).locator('#stop').click();
    await panel(page).locator('#farm-auto-resume').check();
    await page.evaluate(() => globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }]));
    await noMoreActions(page, ['自動 迴旋斬']);
    await page.evaluate(() => globalThis.raidFixture.camp());
    await page.waitForTimeout(450);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ intro: '殘暴炎魔', hint: '第 1 關：剩 7 隻　增援還有 1 隻' });
      globalThis.raidFixture.cards();
    });
    await actions(page, ['自動 迴旋斬', '自動 迴旋斬']);
  }, { autoResume: false });
  console.log('停用自動接續時手動可用，停止鎖單場');
}

async function verifyParty(browser) {
  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.loading();
      document.querySelector('.cv-load').style.opacity = '0';
    });
    await noMoreActions(page);
    await page.evaluate(() => { document.querySelector('.cv-load').style.opacity = '1'; });
    await noMoreActions(page);
    await page.evaluate(() => document.querySelector('.cv-load').remove());
    await page.waitForTimeout(340);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }], 'wait');
    });
    const expected = ['自動 究極突刺'];
    await actions(page, expected);
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '究極突刺', tag: '藍色強化', level: 'Lv. 2 → 3' }], 'wait');
    });
    expected.push('自動 究極突刺');
    await actions(page, expected);
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '究極突刺', tag: '藍色強化', level: 'Lv. 2 → 3' }]);
    });
    expected.push('自動 究極突刺');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.cards('選一個道具', [{ name: '補給品' }]));
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 4', [{ name: '究極突刺', tag: '道具', level: 'Lv. 3 → 4' }]);
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 4', [{ name: '究極突刺', level: 'Lv. 3 → 4' }]);
      document.getElementById('modal').insertAdjacentHTML('beforeend', '<div class="modal-layer" role="alertdialog" style="opacity:0"><button>確認費用</button></div>');
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => document.querySelector('[role=alertdialog]').remove());
    expected.push('自動 究極突刺');
    await actions(page, expected);
    await page.locator('#tuohuang-farm-controls').locator('#farm-auto-resume').uncheck();
    await page.locator('#tuohuang-farm-controls').locator('#farm-auto-resume').check();
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 5', [{ name: '究極突刺', level: 'Lv. 4 → 5' }]);
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards();
    });
    await actions(page, [...expected, '自動 迴旋斬']);
  });
  console.log('組隊讀取本人職業、同名牌接續、等待隊友與遮罩保護');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room());
    await noMoreActions(page);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ hint: '第 1 關：剩 7 隻' });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.setHint('第 2 關：守關王　剩 1 隻'));
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.setHint('封印圖騰 1／4'));
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }], 'unconfirmed');
    });
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await noMoreActions(page, expected, 6100);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }]);
    });
    await noMoreActions(page, expected);
    await page.locator('button.ic-card').click();
    expected.push('手動 迴旋斬');
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]);
    });
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, spectator: true, hint: '封印圖騰 1／4' });
      globalThis.raidFixture.cards();
    });
    await panel(page).locator('#start').click();
    await noMoreActions(page, expected);
  });
  console.log('普通房間、晚到的炎魔證據、同款未確認選卡與觀戰');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room('殘暴炎魔・困難 × 2', '英雄'));
    await page.locator('.cv-go[data-act=start]').click();
    await page.evaluate(() => globalThis.raidFixture.loading('其他副本・困難', '暗影神偷'));
    await noMoreActions(page, ['手動 出發']);
    await page.evaluate(() => document.querySelector('.cv-load').remove());
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    });
    await actions(page, ['手動 出發', '自動 迴旋斬']);
  });
  console.log('其他副本讀取及殘留房間不沿用上一場炎魔線索與職業');

  await withRaidPage(browser, 'raid', async page => {
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.reward();
      document.getElementById('windows').innerHTML = '<div class="crm crm-st" data-phase="room"><div class="cv-where"><div class="cv-banner"><b>其他副本・困難</b></div></div></div>';
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      document.getElementById('windows').replaceChildren();
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]);
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, intro: '水世界' });
      globalThis.raidFixture.cards();
    });
    await actions(page, [...expected, '自動 迴旋斬']);
  });
  console.log('領獎轉房間不繼承殘留的炎魔 HUD');
}

async function verifyRaidBossResume(browser) {
  await withRaidPage(browser, 'party', async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, boss: '最終 BOSS・殘暴炎魔　Lv.140' });
      globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }]);
    });
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await actions(page, ['自動 迴旋斬']);
  }, { autoResume: false });
  console.log('組隊片頭結束後，可依正式首領名稱按接續本場');

  const positives = [
    { boss: 'BOSS・炎魔　Lv.140' },
    { bossParts: ['守關王　Lv.140', '炎魔的重擊手　Lv.140'] },
    { announcement: '炎魔本體' },
    { boss: '最終 BOSS・暴虐炎魔　Lv.130' },
    { intro: '殘暴炎魔', hint: '第 2 關：守關王　增援還有 3 隻' },
    { hint: '門開了：往北到通往殘暴炎魔之門' },
  ];
  for (const evidence of positives) {
    await withRaidPage(browser, 'camp', async page => {
      await page.evaluate(options => {
        globalThis.raidFixture.battle(options);
        globalThis.raidFixture.cards();
      }, evidence);
      await actions(page, ['自動 迴旋斬']);
    });
  }
  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ boss: '最終 BOSS・殘暴炎魔幻影　Lv.140',
        hint: '門開了：往北到試煉洞窟' });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page);
    await panel(page).locator('#start').click();
    await noMoreActions(page);
  });
  console.log('主血條、手臂、階段提示及相似首領與共用路標反例');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.loading('殘暴炎魔', '英雄'));
    await status(page).filter({ hasText: '特殊副本正在讀取' }).waitFor();
    await noMoreActions(page, [], 400);
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    });
    await actions(page, ['自動 究極突刺']);
  });
  console.log('沒有難度的組隊載入頁仍可辨識炎魔與本人職業');
}

async function verifyPartyControls(browser) {
  await withRaidPage(browser, 'camp', async page => {
    const expected = [];
    const start = panel(page).getByRole('button', { name: '接續本場', exact: true });
    await page.evaluate(() => globalThis.raidFixture.loading('時間神殿・困難', '英雄'));
    await noMoreActions(page, expected, 420);
    await page.evaluate(() => {
      const raid = globalThis.raidFixture;
      raid.battle({ intro: '時間神殿', minimap: false });
      raid.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    });
    await noMoreActions(page, expected, 650);
    await start.click();
    expected.push('自動 究極突刺');
    await actions(page, expected);
    assert.match(await status(page).textContent(), /^組隊 · 英雄 · /u);

    await page.keyboard.down('ArrowUp');
    await page.keyboard.press('w');
    expected.push('手動 keydown ArrowUp', '手動 keydown KeyW', '手動 keyup KeyW');
    await page.evaluate(() => {
      const raid = globalThis.raidFixture;
      raid.storedUpgrades(1);
      raid.storedBuff(2);
    });
    expected.push('自動 選升級卡', '自動 迴旋斬', '自動 選 BUFF 寶箱', '自動 掉寶護符', '自動 選 BUFF 寶箱', '自動 冷卻藥丸');
    await actions(page, expected);
    await page.keyboard.up('ArrowUp');
    expected.push('手動 keyup ArrowUp');

    await page.evaluate(() => globalThis.raidFixture.buffs([['防禦藥丸', '防禦力 +20%'], ['加攻藥丸', '攻擊加成 +10%']]));
    expected.push('自動 加攻藥丸');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.buffs([['防禦藥丸', '防禦力 +20%']]));
    expected.push('自動 放棄 BUFF');
    await actions(page, expected);

    await page.keyboard.press('F8');
    await page.evaluate(() => {
      const hud = document.querySelector('.ih');
      hud.insertAdjacentHTML('afterend', '<div class="oh-status"><span class="jb">暗影神偷</span></div>');
      globalThis.raidFixture.cards('本局等級提升！Lv. 5', [
        { name: '究極突刺', tag: '紅色強化', level: 'Lv. 4 → 5' },
        { name: '迴旋斬', tag: '藍色強化', level: 'Lv. 4 → 5' },
      ]);
    });
    await noMoreActions(page, expected, 620);
    await start.click();
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    assert.match(await status(page).textContent(), /^組隊 · 暗影神偷 · /u);

    await panel(page).locator('#stop').click();
    await page.evaluate(() => {
      document.querySelector('.ih').insertAdjacentHTML('beforeend',
        '<button class="ix-spec" hidden>觀戰前一位</button><button class="ix-spec">觀戰下一位</button>');
      globalThis.raidFixture.buffs([['掉寶護符', '掉寶率 +8%']]);
    });
    await status(page).filter({ hasText: '觀戰中' }).waitFor();
    await start.click();
    await noMoreActions(page, expected, 580);
    await page.evaluate(() => {
      document.getElementById('hud').replaceChildren();
      globalThis.raidFixture.result();
    });
    await noMoreActions(page, expected, 650);
  }, { autoResume: false, movement: 'patrol', mode: 'normal' });
  console.log('組隊實鍵、本人職業、兩種累積按鈕、BUFF 順序與放棄、F8、停止、雙觀戰及手動結算');
}

async function verifyExplicitRaidMode(browser) {
  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ hint: '第 1 關：剩 7 隻' });
      globalThis.raidFixture.cards();
    });
    const start = panel(page).locator('#start');
    await start.click();
    await noMoreActions(page);
    await panel(page).locator('.config > summary').click();
    const mode = panel(page).getByLabel('刷圖模式');
    await mode.selectOption({ label: '少林寺／炎魔自動戰鬥' }, { timeout: 2200 });
    assert.equal(await start.isEnabled(), true);
    assert.equal(await start.textContent(), '接續本場');
    await start.click();
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.setHint('封印圖騰 1／4'));
    await start.click();
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    assert.equal(await start.isEnabled(), true);
    assert.equal(await start.textContent(), '自動戰鬥中');
    assert.equal(await mode.isDisabled(), true);
    await page.keyboard.press('w');
    await page.keyboard.press('F8');
    expected.push('手動 keydown KeyW', '手動 keyup KeyW');
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '瞬步連擊', level: 'Lv. 1 → 2' }]);
    });
    await noMoreActions(page, expected);
    assert.match(await status(page).textContent(), /自動戰鬥已停止|停止本場自動戰鬥/u);
    assert.equal(await mode.isEnabled(), true);
    await start.click();
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.storedUpgrades(2);
      globalThis.raidFixture.reward();
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      document.getElementById('modal').replaceChildren();
      globalThis.raidFixture.result();
    });
    await start.click();
    await noMoreActions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.camp());
    await start.click();
    await noMoreActions(page, expected);
  }, { autoResume: false, movement: 'patrol', mode: 'normal' });
  console.log('指定模式後仍要求副本證據，明確辨識後可接續、停止、再次接續，離場零操作');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ minimap: false });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page);
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.setHint('封印圖騰 1／4'));
    await actions(page, ['自動 迴旋斬']);
  });
  console.log('缺小地圖仍須辨識副本才能選技能');
}

async function verifyExplicitRaidBoundaries(browser) {
  await withRaidPage(browser, 'camp', async page => {
    const ui = panel(page);
    const start = ui.locator('#start');
    await ui.locator('.config > summary').click();
    const mode = ui.getByLabel('刷圖模式');
    await ui.locator('#farm-map').selectOption('未來之門');
    await ui.locator('#farm-difficulty').selectOption('困難');
    await ui.locator('#farm-sale-ceiling').selectOption('blue');
    await mode.selectOption('reboot');
    assert.equal(await ui.locator('#farm-map').inputValue(), '冒險者修練場3');
    await mode.selectOption('challenge-battle');
    for (const id of ['farm-preset', 'round-limit', 'farm-map', 'farm-difficulty', 'farm-sale-ceiling',
      'farm-sale-help', 'farm-movement']) assert.equal(await ui.locator(`#${id}`).isHidden(), true, id);
    for (const id of ['farm-job', 'farm-opening', 'farm-unfocused']) assert.equal(await ui.locator(`#${id}`).isVisible(), true, id);
    await start.click();
    await noMoreActions(page);
    await page.reload();
    assert.equal(await mode.inputValue(), 'challenge-battle');
    await start.click();
    await noMoreActions(page);

    await page.evaluate(() => globalThis.raidFixture.room());
    await status(page).filter({ hasText: '在遊戲手動出發' }).waitFor();
    await start.click();
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.loading('其他副本・困難'));
    await status(page).filter({ hasText: '副本讀取中' }).waitFor();
    await start.click();
    await noMoreActions(page);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards();
    });
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);

    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, intro: '未來之門' });
      globalThis.raidFixture.cards();
    });
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await page.evaluate(() => { document.querySelector('.ix-ann').hidden = true; });
    await start.click();
    await noMoreActions(page, expected);

    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, spectator: true, hint: '封印圖騰 1／4' });
      globalThis.raidFixture.cards();
    });
    await status(page).filter({ hasText: '觀戰中' }).waitFor();
    await start.click();
    await noMoreActions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.camp());
    await status(page).filter({ hasText: '請手動進入少林寺或炎魔' }).waitFor();

    await ui.locator('.config > summary').click();
    await mode.selectOption('reboot');
    assert.equal(await ui.locator('#farm-map').inputValue(), '冒險者修練場3');
    await mode.selectOption('normal');
    assert.equal(await ui.locator('#farm-map').inputValue(), '未來之門');
    assert.equal(await ui.locator('#farm-difficulty').inputValue(), '困難');
    assert.equal(await ui.locator('#farm-sale-ceiling').inputValue(), 'blue');
    assert.equal(await ui.locator('#farm-movement').inputValue(), 'patrol');
    await noMoreActions(page, expected);
  }, { movement: 'patrol', mode: 'normal' });
  console.log('指定模式保留原刷圖選項，組隊只選卡，營地、房間、讀取及觀戰均無遊戲操作');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.loading('副本・困難'));
    await status(page).filter({ hasText: '副本讀取中' }).waitFor();
    await noMoreActions(page);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, minimap: false });
      globalThis.raidFixture.cards();
      document.getElementById('modal').insertAdjacentHTML('beforeend',
        '<div class="modal-layer" role="alertdialog" style="opacity:0"><button data-log="確認費用">確認</button></div>');
    });
    await panel(page).locator('#start').click();
    await noMoreActions(page);
    await page.evaluate(() => document.querySelector('[role=alertdialog]').remove());
    await actions(page, ['自動 迴旋斬']);
    await noMoreActions(page, ['自動 迴旋斬']);
    assert.equal(await panel(page).locator('#start').textContent(), '自動選卡中');
  }, { movement: 'patrol' });
  console.log('通用載入名稱、無副本證據與確認視窗都不能接手');
}

async function verifyBattleGuard(browser) {
  const options = { movement: 'patrol' };
  await withRaidPage(browser, 'raid-reload', async page => {
    await actions(page, ['自動 迴旋斬']);
    await page.reload();
    await noMoreActions(page, [], 1600);
    await panel(page).locator('#start').click();
    await noMoreActions(page);
    await page.evaluate(() => {
      globalThis.raidFixture.setHint('封印圖騰 1／4');
      globalThis.raidFixture.cards();
    });
    await actions(page, ['自動 迴旋斬']);
    await page.keyboard.press('F8');
    await page.reload();
    await noMoreActions(page, [], 1600);
    await page.evaluate(() => {
      globalThis.raidFixture.setHint('封印圖騰 1／4');
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page);
    await panel(page).locator('#start').click();
    await actions(page, ['自動 迴旋斬']);
  }, options);
  console.log('重載後保護炎魔、恢復可見證據後接續、F8 跨重載');

  await withRaidPage(browser, 'raid', async page => {
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      document.getElementById('tuohuang-farm-controls').dataset.version = 'fixture-previous';
      const script = document.createElement('script');
      script.src = '../chrome-extension/game.js';
      return new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
        document.body.append(script);
      });
    });
    await noMoreActions(page, expected, 1600);
    await panel(page).locator('#start').click();
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ intro: '水世界' });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page, expected);
    await page.locator('#tuohuang-farm-controls').locator('.config > summary').click();
    await panel(page).getByLabel('刷圖模式').selectOption('normal');
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await page.keyboard.press('F8');
  }, options);
  console.log('同頁換版保護炎魔，明確普通戰鬥可接續');

  await withRaidPage(browser, 'party-reload', async page => {
    await status(page).filter({ hasText: '組隊自動選卡中' }).waitFor();
    await page.reload();
    await noMoreActions(page, [], 1600);
    await panel(page).locator('#start').click();
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.camp());
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      globalThis.raidFixture.cards();
    });
    await actions(page, ['自動 迴旋斬']);
    await page.keyboard.press('F8');
  }, { ...options, mode: 'normal' });
  console.log('普通組隊重載維持保護，返回營地可解除');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room('殘暴炎魔・困難 × 2', '英雄'));
    await page.locator('.cv-go[data-act=start]').click();
    await page.evaluate(() => globalThis.raidFixture.camp());
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    });
    await actions(page, ['手動 出發', '自動 迴旋斬']);
  }, options);
  console.log('出發後取消回營，下一個隊伍不沿用前場線索或職業');
}

async function verifyManualBoundary(browser, scenario, { mode = 'normal', progress } = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const prefs = { mode, job: '暗影神偷', map: '水世界', difficulty: '困難', saleCeiling: 'blue',
    plans: { 暗影神偷: { opening: '輪斬流派' } }, autoResume: !progress };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, settings }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(settings));
    }, { key: storageKey, settings: prefs });
    await page.goto(fixture + '?case=' + scenario);
    if (progress) {
      await page.evaluate(({ key, prefKey, stored }) => {
        localStorage.setItem(prefKey, JSON.stringify({ ...JSON.parse(localStorage.getItem(prefKey)), autoResume: true }));
        sessionStorage.setItem(key, JSON.stringify({
          tab: 'fixture', path: location.pathname, blocked: false, progress: stored,
        }));
      }, { key: checkpointKey, prefKey: storageKey, stored: progress });
      await page.reload();
    }
    const expectedStatus = ['reward', 'result'].includes(scenario) ? '請手動處理獎勵與結算' : '回到獵人營地重新開始';
    try {
      await status(page).filter({ hasText: expectedStatus }).waitFor({ timeout: 2200 });
    } catch (cause) {
      throw new Error(`${scenario} 未阻擋接手：${await status(page).textContent()}\n${await events(page)}`, { cause });
    }
    await panel(page).locator('#start').click();
    assert.ok((await status(page).textContent()).includes(expectedStatus));
    assert.equal(await events(page), '');
    assert.deepEqual(await panel(page).locator('#farm-mode option').evaluateAll(options => options.map(option => option.value)),
      ['normal', 'reboot', 'challenge-battle', 'zakum-battle', 'raid-cards', 'pinkbean-battle', 'dragon-battle']);
    assert.ok(!(await panel(page).locator('#farm-map').textContent()).includes('炎魔'));
    assert.equal(await panel(page).locator('#farm-map').inputValue(), prefs.map);
    assert.equal(await panel(page).locator('#farm-opening').inputValue(), prefs.plans.暗影神偷.opening);
    if (mode === 'zakum') {
      await page.reload();
      await status(page).filter({ hasText: '回到獵人營地重新開始' }).waitFor({ timeout: 2200 });
      assert.equal(await events(page), '');
      await page.evaluate(() => globalThis.returnToFixtureCamp());
      await panel(page).locator('#start').click();
      await page.locator('#events').filter({ hasText: '出發拓荒' }).waitFor({ timeout: 2200 });
      assert.equal(await events(page), '出發拓荒\n');
    }
    assert.deepEqual(errors, []);
    console.log(`停止自動接手 ${scenario}／${mode}`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined, args: ['--disable-background-networking'] });
  try {
    if (process.argv[2] === 'solo') return await verifySolo(browser);
    if (process.argv[2] === 'boss-cards') return await verifyBossCards(browser);
    if (process.argv[2] === 'party') return await verifyParty(browser);
    if (process.argv[2] === 'party-controls') return await verifyPartyControls(browser);
    if (process.argv[2] === 'guard') return await verifyBattleGuard(browser);
    if (process.argv[2] === 'boss') return await verifyRaidBossResume(browser);
    if (process.argv[2] === 'mode') return await verifyExplicitRaidMode(browser);
    if (process.argv[2] === 'boundaries') return await verifyExplicitRaidBoundaries(browser);
    await verifySolo(browser);
    await verifyBossCards(browser);
    await verifyParty(browser);
    await verifyPartyControls(browser);
    await verifyRaidBossResume(browser);
    await verifyExplicitRaidMode(browser);
    await verifyExplicitRaidBoundaries(browser);
    await verifyBattleGuard(browser);
    const progress = { config: { job: '暗影神偷', map: { name: '水世界' } },
      battleMap: '水世界', limit: 1, done: 0, sold: 0, ringsLocked: 0 };
    await verifyManualBoundary(browser, 'checkpoint', { progress: {
      ...progress, config: { ...progress.config, zakum: true, map: { name: '殘暴炎魔' } }, battleMap: '殘暴炎魔',
    } });
    await verifyManualBoundary(browser, 'checkpoint', { progress: { ...progress, battleMap: '未知地圖' } });
    await verifyManualBoundary(browser, 'raid', { progress: { ...progress, battleMap: '未知地圖' } });
    await verifyManualBoundary(browser, 'raid', { mode: 'raid-skills', progress: { ...progress, battleMap: '未知地圖' } });
    await verifyManualBoundary(browser, 'battle', { mode: 'zakum' });
    for (const scenario of ['reward', 'result', 'room']) await verifyManualBoundary(browser, scenario);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
