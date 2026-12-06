const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../chrome-extension/rules.js');
const merchant = require('../chrome-extension/merchant.js');

const card = (name, tag = '', text = '', tier = '') => ({ name, tag, text, tier });
const state = (changes = {}) => ({ opening: false, removing: false, canRemove: true, canReroll: true,
  remainingRemovals: 1, remainingRerolls: 1, ...changes });

test('起手選迴旋斬，紅金優先只適用於指定三項', () => {
  const candidates = [card('迴旋斬', '紅色強化'), card('輪斬流派', '金色強化'), card('快速舞斬', '紅色強化')];
  assert.equal(rules.chooseCard(candidates, true).name, '迴旋斬');
  assert.equal(rules.chooseCard(candidates).name, '迴旋斬');
  assert.equal(rules.chooseCard(candidates.slice(1)).name, '輪斬流派');
  assert.equal(rules.chooseCard([card('快速舞斬'), card('爆斬流派', '', '', 'orange')]).name, '爆斬流派');
  assert.equal(rules.chooseCard([card('快速舞斬'), card('爆斬流派', '橙色強化')]).name, '爆斬流派');
  assert.equal(rules.chooseCard([card('迴旋斬', '綠色強化'), card('快速舞斬'), card('落葉斬', '紅色強化')]).name, '快速舞斬');
  assert.equal(rules.chooseCard([card('瞬步連擊', '強化・新技能')]), null);
});

test('道具只選明確增加掉寶率者，且取效果最大者', () => {
  assert.equal(rules.dropBonus('裝備 掉落率 +8%'), 8);
  assert.equal(rules.dropBonus('掉寶率 +5% → +3%'), 0);
  assert.equal(rules.dropBonus('掉寶率 +5% → +10%'), 5);
  assert.equal(rules.dropBonus('降低 掉寶率 8%'), 0);
  assert.equal(rules.dropBonus('拾取範圍 +80%'), 0);
  assert.equal(rules.dropBonus('掉寶 ×1.25'), 25);
  const items = [card('防禦', '', '防禦 +15%'), card('打寶符', '', '掉寶率 +9%'), card('幸運符', '', '掉寶率 +5%')];
  assert.equal(rules.chooseCard(items).name, '打寶符');
  assert.equal(rules.chooseCard([...items, card('迴旋斬', '紅色強化')], false, true).name, '打寶符');
});

test('不同職業使用各自的起手、紅橙、優先與備選技能', () => {
  const plan = rules.skillPlan('英雄', { opening: ' 究極突刺 ', skills: ['究極突刺', ' 反射之盾 ', '究極突刺', '保留技能'],
    premiumSkills: ['反射之盾', '保留技能'], fallback: '保留技能' });
  assert.deepEqual(plan.skills, ['究極突刺', '反射之盾']);
  assert.deepEqual(rules.skillPlan('神射手').skills, []);
  assert.equal(rules.skillPlan('暗影神偷').fallback, '瞬步連擊');
  const candidates = [card('迴旋斬', '紅色強化'), card('究極突刺'), card('反射之盾', '橙色強化')];
  assert.equal(rules.chooseCard(candidates, true, false, false, plan).name, '究極突刺');
  assert.equal(rules.chooseCard(candidates, false, false, false, plan).name, '反射之盾');
  assert.equal(rules.chooseRemoval(candidates, plan).name, '迴旋斬');
  const exhausted = state({ job: '英雄', plan, remainingRemovals: 0, remainingRerolls: 0 });
  assert.equal(rules.cardAction([card('保留技能'), card('瞬步連擊')], exhausted).card.name, '保留技能');
  assert.equal(rules.cardAction([card('保留技能')], { ...exhausted, remainingRerolls: 1 }).type, 'reroll');
  assert.equal(rules.cardAction([card('反射之盾')], state({ opening: true, job: '英雄', plan })).type, 'pause');
  assert.equal(rules.cardAction([card('反射之盾')], state({ job: '英雄', plan: rules.skillPlan('英雄') })).type, 'pause');
});

test('天賦等級尾碼與瞬步別字會還原成可在局內比對的技能名', () => {
  const plan = rules.skillPlan('暗影神偷', {
    opening: '舜步連擊', fallback: '迴旋斬 Lv. 2',
    skills: ['瞬步激流Lv 5 / 5', '影舞流派Lv 10 / 10', '影舞流派'],
    premiumSkills: ['影舞流派Ｌｖ．１０／１０'],
    removeSkills: ['落葉斬 Lv.1', '迴旋斬'],
  });
  assert.equal(plan.opening, '瞬步連擊');
  assert.equal(plan.fallback, '迴旋斬');
  assert.deepEqual(plan.skills, ['瞬步激流', '影舞流派']);
  assert.deepEqual(plan.premiumSkills, ['影舞流派']);
  assert.deepEqual(plan.removeSkills, ['落葉斬']);
  assert.equal(rules.chooseCard([card('瞬步連擊')], true, false, false, plan)?.name, '瞬步連擊');
  assert.equal(rules.chooseCard([card('瞬步激流'), card('落葉斬')], false, false, false, plan)?.name, '瞬步激流');
  assert.equal(rules.cardAction([card('迴旋斬')], state({ plan, remainingRemovals: 0, remainingRerolls: 0 })).card?.name, '迴旋斬');
});

test('四個關卡以名稱與區域核對選關，辨識全形標記與羅馬數字', () => {
  assert.equal(rules.jobs.length, 12);
  assert.equal(rules.maps.length, 4);
  for (const stage of rules.maps) {
    assert.equal(rules.isMapButton(`${stage.name} ${stage.area} Lv.1～10`, stage), true);
    assert.equal(rules.isSelectedMap(`${stage.area}\n${stage.name}\n建議 Lv.1～10`, stage), true);
    assert.equal(rules.isSelectedMap(`${stage.name} ${stage.area} Lv.1～10`, stage), false);
  }
  assert.equal(rules.isMapButton('結冰的平原Ⅱ 冰原雪域  Lv.30～70', rules.maps[2]), true);
  assert.equal(rules.isResultMap('拓荒成功\n雲彩露台<4>', rules.maps[3]), true);
  assert.equal(rules.isMapButton('冒險者修練場30 楓之島', rules.maps[0]), false);
});

test('BUFF 寶箱依掉寶率、冷卻縮減、攻擊加成選取，皆無時可放棄', () => {
  const chest = state({ chest: true, itemsOnly: true, canSkip: true });
  const range = card('炒泡麵', '', '撿取範圍 +30%（整局有效）');
  const attack = card('攻擊藥丸', '', '攻擊力加成 +10%（整局有效）');
  const cooldown = card('汽水', '', '冷卻時間 −6%（整局有效）');
  const drop = card('掉寶護符', '', '裝備掉寶率 +8%');
  assert.equal(rules.cardAction([range, attack, cooldown, drop], chest).card?.name, '掉寶護符');
  assert.equal(rules.cardAction([range, attack, cooldown], chest).card?.name, '汽水');
  assert.equal(rules.cardAction([range, card('加長', '', '冷卻時間 +12%'), attack], chest).card?.name, '攻擊藥丸');
  assert.equal(rules.cardAction([range, card('速度', '', '攻擊速度 +12%')], chest).type, 'skip-chest');
  assert.equal(rules.cardAction([range], { ...chest, canSkip: false }).type, 'pause');
  assert.equal(rules.chooseCard([attack, cooldown], false, true), null);
});

test('沒有指定牌時先移除落葉斬、楓幣炸彈，移除耗盡才重抽', () => {
  const candidates = [card('瞬步連擊'), card('楓幣炸彈'), card('落葉斬')];
  assert.equal(rules.cardAction(candidates, state()).type, 'open-removal');
  assert.equal(rules.cardAction(candidates, state({ removing: true })).card.name, '落葉斬');
  assert.equal(rules.cardAction(candidates.slice(0, 2), state({ removing: true })).card.name, '楓幣炸彈');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, remainingRemovals: 0 })).type, 'reroll');
  assert.equal(rules.cardAction([card('迴旋斬')], state({ removing: true })).type, 'cancel-removal');
  assert.equal(rules.chooseRemoval([card('紅色掉寶符', '', '掉寶率 +10%'), card('快速舞斬')]), null);
});

test('缺指定起手時依職業設定移除，再自動選新出現的牌', () => {
  const candidates = [card('楓葉斬'), card('楓葉炸彈'), card('瞬步連擊')];
  const previous = { opening: '迴旋斬', skills: ['快速舞斬'], premiumSkills: [], fallback: '瞬步連擊' };
  assert.deepEqual(rules.skillPlan('暗影神偷', previous).removeSkills, ['落葉斬', '楓幣炸彈']);
  const plan = rules.skillPlan('暗影神偷', {
    ...previous, removeSkills: ['瞬步連擊', '楓葉炸彈', '迴旋斬', '落葉斬'],
  });
  assert.deepEqual(plan.removeSkills, ['楓幣炸彈', '落葉斬']);
  const opening = state({ opening: true, plan });
  assert.equal(rules.cardAction(candidates, opening).type, 'open-removal');
  assert.equal(rules.cardAction(candidates, { ...opening, removing: true }).card?.name, '楓葉炸彈');
  assert.equal(rules.cardAction([card('迴旋斬'), ...candidates], opening).card?.name, '迴旋斬');
  assert.equal(rules.cardAction(candidates, { ...opening, remainingRemovals: 0 }).type, 'reroll');
  const exhausted = { ...opening, remainingRemovals: 0, remainingRerolls: 0 };
  assert.equal(rules.cardAction([card('快速舞斬'), ...candidates], exhausted).card?.name, '快速舞斬');
  assert.equal(rules.cardAction(candidates, exhausted).card?.name, '瞬步連擊');
  assert.equal(rules.cardAction(candidates, { ...exhausted, remainingRerolls: 1, canReroll: false }).type, 'pause');
});

test('指定技能與換牌都用不到時才選瞬步連擊', () => {
  const candidates = [card('楓幣炸彈'), card('瞬步連擊'), card('致命暗殺')];
  const exhausted = state({ canRemove: false, canReroll: false, remainingRemovals: 0, remainingRerolls: 0 });
  assert.equal(rules.cardAction(candidates, state()).type, 'open-removal');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, remainingRemovals: 0 })).type, 'reroll');
  assert.equal(rules.cardAction(candidates, exhausted).card?.name, '瞬步連擊');
  assert.equal(rules.cardAction([...candidates, card('輪斬流派')], exhausted).card?.name, '輪斬流派');
  assert.equal(rules.chooseRemoval([card('瞬步連擊'), card('致命暗殺')])?.name, '致命暗殺');
  assert.equal(rules.cardAction([card('致命暗殺')], exhausted).type, 'pause');
  assert.equal(rules.cardAction([card('瞬步連擊')], { ...exhausted, itemsOnly: true }).type, 'pause');
});

test('換牌次數仍有剩餘或讀不到時，不選瞬步連擊', () => {
  const candidates = [card('瞬步連擊'), card('落葉斬')];
  assert.equal(rules.cardAction(candidates, state({ canRemove: false })).type, 'pause');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, canReroll: false })).type, 'pause');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, canReroll: false, remainingRemovals: 0 })).type, 'pause');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, canReroll: false, remainingRemovals: 0, remainingRerolls: null })).type, 'pause');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, canReroll: false, remainingRemovals: null, remainingRerolls: 0 })).type, 'pause');
});

test('合成小地圖找得到玩家與兩種掉落環，忽略怪物小點和暗淡地形', () => {
  const image = { width: 168, height: 132, data: new Uint8ClampedArray(168 * 132 * 4) };
  const point = (x, y, rgb) => image.data.set([...rgb, 255], (y * image.width + x) * 4);
  const shape = (x0, y0, rgb, inside) => {
    for (let y = -8; y <= 8; y += 1) {
      for (let x = -8; x <= 8; x += 1) if (inside(Math.hypot(x, y))) point(x0 + x, y0 + y, rgb);
    }
  };
  shape(84, 66, [255, 253, 249], radius => radius <= 2);
  shape(104, 57, [255, 204, 80], radius => radius >= 4 && radius <= 6);
  shape(71, 88, [92, 243, 174], radius => radius >= 4 && radius <= 6);
  shape(60, 68, [250, 49, 49], radius => radius <= 1);
  shape(37, 28, [90, 85, 48], radius => radius >= 4 && radius <= 7);
  const result = rules.analyzeMinimap(image);
  assert.ok(rules.distance(result.player, { x: 0.5, y: 0.5 }) < 0.01);
  assert.equal(result.loot.length, 2);
  assert.deepEqual(rules.movement(result.player, result.loot[0]), ['ArrowRight', 'ArrowUp']);
  assert.deepEqual(rules.movement(result.player, result.loot[1]), ['ArrowLeft', 'ArrowDown']);
  assert.deepEqual(rules.movement(result.loot[0], result.loot[0]), []);
});

test('中央待機仍維持小範圍', () => {
  const center = { x: 0.50, y: 0.50 };
  assert.equal(rules.inPatrolArea(center, { x: 0.535, y: 0.54 }), true);
  assert.equal(rules.inPatrolArea(center, { x: 0.54, y: 0.55 }), false);
  assert.equal(rules.inPatrolArea(center, { x: 0.62, y: 0.50 }), false);
});

test('中途接續能從整張小地圖定位，白點不唯一時等待辨識', () => {
  const image = { width: 168, height: 132, data: new Uint8ClampedArray(168 * 132 * 4) };
  const marker = (x, y) => {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      image.data.set([255, 255, 255, 255], ((y + dy) * image.width + x + dx) * 4);
    }
  };
  marker(134, 98);
  assert.equal(rules.analyzeMinimap(image).player, null);
  const player = rules.analyzeMinimap(image, null).player;
  assert.ok(player && rules.distance(player, { x: 134 / 168, y: 98 / 132 }) < 0.01);
  marker(24, 23);
  assert.equal(rules.analyzeMinimap(image, null).player, null);
  assert.deepEqual(rules.analyzeMinimap(image, player).player, player);
});

function bulkPreview(ids, indexes = []) {
  const element = (text, attributes = {}, classes = []) => ({
    innerText: text,
    disabled: false,
    classList: Object.assign([...classes], { contains: name => classes.includes(name) }),
    getAttribute: name => attributes[name] ?? null,
  });
  const filters = ['綠', '藍', '紫', '金', '紅'].map((name, i) =>
    element(name, { 'data-tier': String(i), 'aria-pressed': String(i < 2) }));
  const scopes = new Map([
    ['button[data-job="all"]', element('全部', {}, ['on'])],
    ['button[data-lv="all"]', element('不限', {}, ['on'])],
    ['button[data-lo="all"]', element('不限', {}, ['on'])],
    ['button[data-act="aff"]', element('保留有詞條的裝備', { 'aria-checked': 'false' })],
    ['button[data-act="ok"]', element('賣出 2 件')],
  ]);
  return {
    querySelector: selector => scopes.get(selector),
    querySelectorAll: selector => selector === 'button[data-tier]' ? filters
      : ids.map((id, i) => element('', { 'data-ix': indexes[i] }, [`u2-t${id}`])),
  };
}

test('一鍵賣要求預覽全部是綠藍，且件數與按鈕一致', () => {
  assert.equal(merchant.planBulk(bulkPreview([0, 1])).type, 'sell');
  assert.equal(merchant.planBulk(bulkPreview([0, 2])).type, 'stop');
  assert.equal(merchant.planBulk(bulkPreview([0])).type, 'stop');
});

test('刷 Reboot 戒指時，一鍵賣只接受背包已核對的未鎖綠藍裝備', () => {
  const checked = new Map([
    ['7', { tier: '0', locked: false, ring: false }],
    ['8', { tier: '1', locked: false, ring: false }],
    ['9', { tier: '1', locked: true, ring: false }],
    ['10', { tier: '1', locked: false, ring: true }],
  ]);
  assert.equal(merchant.planBulk(bulkPreview([0, 1], ['7', '8']), checked).type, 'sell');
  for (const indexes of [['7', '9'], ['7', '10'], ['7', '7'], ['7', '99'], ['7']]) {
    assert.equal(merchant.planBulk(bulkPreview([0, 1], indexes), checked).type, 'stop');
  }
  assert.equal(merchant.planBulk(bulkPreview([1, 1], ['7', '8']), checked).type, 'stop');
});
