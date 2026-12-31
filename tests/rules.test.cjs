const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../chrome-extension/rules.js');
const merchant = require('../chrome-extension/merchant.js');

const card = (name, tag = '', text = '', tier = '') => ({ name, tag, text, tier });
const talent = (name, level = '啟用 Lv. 1') => ({ ...card(name, '天賦'), level });
const state = (changes = {}) => ({ opening: false, removing: false, canRemove: true, canReroll: true,
  remainingRemovals: 1, remainingRerolls: 1, ...changes });

test('箭神與夜使者推薦依序保留主攻、流派、進階及副招，排除指定技能', () => {
  for (const [job, openers, remove] of [
    ['箭神', ['暴風神射', '疾風流派', '極速風暴', '鳳凰'], ['炸彈箭', '四連箭']],
    ['夜使者', ['三飛閃', '追星流派', '鎖定', '影分身'], ['爆破鏢', '飛雷神']],
  ]) {
    assert.equal(rules.recommendations[job]?.length, 1, job);
    const [build] = rules.recommendations[job];
    const plan = rules.recommendedPlan(job, build);
    assert.equal(build.movement, 'stationary-pickup');
    assert.deepEqual(rules.openingSkills(plan), openers);
    assert.ok(openers.every(name => plan.skills.includes(name)));
    assert.deepEqual(plan.removeSkills, remove);
    assert.deepEqual([...rules.skippedSkills(job, plan)], remove);
    assert.deepEqual(rules.openingSkills(rules.skillPlan(job)), [], '未套用時不改預設');
    assert.equal(rules.matchesRecommendedPlan(job, plan, build), true);
  }
});

test('選卡副本的片頭只採正式王名或龍王洞穴別名', () => {
  for (const title of ['闇黑龍王', '　暗黑龍王洞穴　']) {
    assert.equal(rules.cardRaidTitle(title), '闇黑龍王', title);
    assert.equal(rules.identifyCardRaid(title, ''), '闇黑龍王', title);
  }
  assert.equal(rules.cardRaidTitle('皮卡啾'), '皮卡啾');
  assert.equal(rules.identifyCardRaid('皮卡啾', ''), '皮卡啾');
  for (const title of ['殘暴炎魔', '殘暴炎魔祭壇', '炎魔祭壇']) {
    assert.equal(rules.cardRaidTitle(title), '殘暴炎魔', title);
    assert.equal(rules.identifyCardRaid(title, ''), '殘暴炎魔', title);
  }
  for (const title of ['龍之谷', '時間神殿', '殘暴炎魔裝備', '皮卡丘', '皮卡啾幻影', '討伐闇黑龍王']) {
    assert.equal(rules.cardRaidTitle(title), '', title);
    assert.equal(rules.identifyCardRaid(title, ''), '', title);
  }
});

test('選卡副本的公告及進度接受 NFKC 等價字元', () => {
  for (const [announcement, hint, raid] of [
    ['第 １ 關 迷宮室（第二間）', '', '闇黑龍王'],
    ['第 ４ 關 試煉之穴Ⅱ', '', '闇黑龍王'],
    ['', '迷宮室 １／３　鑰匙龍還在　剩 ７ 隻　增援 ５', '闇黑龍王'],
    ['', '闇黑龍王 ４５％　部位 ４／８', '闇黑龍王'],
    ['', '三顆頭 ２／３　１５ 秒內打倒其他的', '闇黑龍王'],
    ['祭司的儀式', '', '皮卡啾'],
    ['五座神像都倒了', '', '皮卡啾'],
    ['', '祭司的儀式　第 ２／３ 波　剩 １４ 隻', '皮卡啾'],
    ['', '第 ３／５ 階段　神像 ７４％　倒 １／３', '皮卡啾'],
    ['', '皮卡啾 １００％', '皮卡啾'],
    ['', '第 １ 關：剩 ７ 隻　增援還有 １ 隻', ''],
    ['', '封印圖騰 １／４', '殘暴炎魔'],
    ['', '門開了：往北到炎魔祭壇', '殘暴炎魔'],
    ['', '門開了：往北到試煉洞窟', ''],
    ['', '第 ３／５ 階段　神像 ７４％　倒 １／３　封印 2、混亂 1', '皮卡啾'],
    ['', '第 ３／５ 階段　神像 ７４％　倒 １／２', ''],
    ['', '皮卡啾 88%　怒氣 3', '皮卡啾'],
    ['', '第 ３／５ 階段', ''],
    ['', '第 ３／５ 階段　神像 １０１％　倒 １／３', ''],
    ['', '皮卡啾幻影 ７５％', ''],
  ]) {
    assert.equal(rules.identifyCardRaid(announcement, hint), raid, announcement || hint);
  }
});

test('選卡副本的血條辨識正式龍王部位和五座神像', () => {
  for (const part of ['頭 Ａ', '頭 Ｂ', '頭 Ｃ', '左手', '右手', '翅膀', '腿', '尾巴']) {
    assert.equal(rules.identifyCardRaid('', '', [`暗黑龍王的${part}　Ｌｖ．１７５`]), '闇黑龍王', part);
  }
  for (const name of ['賢者所羅門', '賢者雷克斯', '輝沁', '穆寧', '艾莉爾', '皮卡啾']) {
    assert.equal(rules.identifyCardRaid('', '', [`最終 ＢＯＳＳ・${name}　Ｌｖ．１８０`]), '皮卡啾', name);
  }
  for (const label of ['最終 BOSS・殘暴炎魔　Lv.140', '炎魔的重擊手　Lv.140', '暴虐炎魔　Lv.170']) {
    assert.equal(rules.identifyCardRaid('', '', [label]), '殘暴炎魔');
  }
  const similarLabels = ['假炎魔的重擊手　Lv.140', '闇黑龍王的裝備　Lv.175',
    '闇黑龍王的頭 D　Lv.175', '賢者雷克斯的幻影　Lv.175', '最終 BOSS・皮卡丘　Lv.180'];
  assert.equal(rules.identifyCardRaid('', '', similarLabels), '');
  assert.equal(rules.identifyCardRaid('', '', [...similarLabels, '闇黑龍王的尾巴　Lv.175']), '闇黑龍王');
});

test('技能牌只有遊戲數字品階時，升級與技能寶箱仍辨識紅金', () => {
  const plan = rules.skillPlan('暗影神偷', { opening: '迴旋斬', skills: ['瞬步連擊'] });
  const spin = { ...card('迴旋斬', '強化', '', '4'), level: 'Lv. 8 → 9' };
  const step = { ...card('瞬步連擊', '藍色強化', '', '1'), level: 'Lv. 2 → 3' };
  assert.equal(rules.cardAction([step, spin], state({ plan, upgrade: true })).card, spin);
  assert.equal(rules.cardAction([step, spin], state({ plan, skillChest: true })).card, spin);
  assert.equal(rules.quality(card('未知品階', '', '', '5')), 0);
});

test('冰原中路可撿近物，北側雪地須經東西側繞回出生點', () => {
  const field = rules.iceFieldProjection({ width: 168, height: 132 }, 1, true);
  const center = rules.iceCenter;
  const north = { x: 0.5, y: 0.23 };
  assert.equal(field.central({ x: 0.62, y: 0.5 }), true);
  assert.equal(field.central({ x: 0.5, y: 0.41 }), false);
  assert.equal(field.central({ x: 0.75, y: 0.5 }), false);
  assert.equal(field.reachable(north, center), false);
  const junction = field.centerWaypoint(north, center);
  assert.equal(field.reachable(north, junction), true);
  const flank = field.centerWaypoint(junction, center);
  assert.equal(field.reachable(junction, flank), true);
  assert.deepEqual(field.centerWaypoint(flank, center), center);
});

test('露臺只在中央島拾取，確認橋上可返回且略過跳台旁及斜對岸', () => {
  const field = rules.terraceFieldProjection({ width: 297, height: 233 }, 1.25, true);
  const toPoint = (x, y) => ({ x: field.anchor.x + x / field.worldWidth, y: field.anchor.y + y / field.worldHeight });
  assert.ok(field.anchor.x > 0.5 && field.anchor.y > 0.5);
  assert.ok(field.central(toPoint(400, 120)));
  assert.equal(field.central(toPoint(1150, 0)), false);
  assert.equal(field.central(toPoint(730, 600)), false);
  assert.equal(field.reachable(toPoint(730, 600), field.anchor), false);
  assert.equal(field.reachable(toPoint(1680, 800), field.anchor), false);
  assert.ok(field.reachable(toPoint(1600, 50), field.anchor));
  assert.ok(field.reachable(toPoint(25, -1750), field.anchor));
  assert.deepEqual(field.centerWaypoint(), field.anchor);
});

test('冰原小地圖在 125% 縮放時辨識實心白點，排除白色外框', () => {
  const width = 165;
  const height = 130;
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [cx, cy, inner] of [[103, 58, 0], [71, 79, 2.1]]) {
    for (let y = cy - 4; y < cy + 4; y += 1) for (let x = cx - 4; x < cx + 4; x += 1) {
      const radius = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (radius >= inner && radius < 3.9) data.fill(255, 4 * (x + y * width), 4 * (x + y * width) + 4);
    }
  }
  const frame = { width, height, data };
  assert.deepEqual(rules.analyzeMinimap(frame, null, 1.25, false, undefined, {}, true).player,
    { x: 103 / width, y: 58 / height });
});

test('一般升級有紅色技能時直接選取，即使同手出現待抽天賦', () => {
  const plan = rules.skillPlan('英雄', { skills: ['反射之盾'], premiumSkills: ['反射之盾'] });
  const shield = { ...card('反射之盾', '紅色強化'), level: 'Lv. 8 → 9' };
  const combo = talent('鬥氣爆發', '啟用 Lv. 10');
  const options = state({ plan, upgrade: true, pendingOpeners: [], pendingTalents: [combo.name] });
  assert.deepEqual(rules.cardAction([shield, combo], options), { type: 'take', card: shield });
});

test('一般升級無六段命中才追待抽天賦，等重抽可用或次數歸零', () => {
  const plan = rules.skillPlan('英雄', { opening: '聲勢' });
  const shield = { ...card('反射之盾', '藍色強化'), level: 'Lv. 8 → 9' };
  const combo = talent('鬥氣爆發', '啟用 Lv. 10');
  const other = talent('其他天賦', '啟用 Lv. 3');
  const opener = { ...card('聲勢', '強化・新技能'), level: 'Lv. 1' };
  const options = state({ plan, upgrade: true, pendingOpeners: ['聲勢'], pendingTalents: [combo.name], hasReroll: true });
  assert.deepEqual(rules.cardAction([shield, other], options), { type: 'take', card: other });
  assert.deepEqual(rules.cardAction([shield], options), { type: 'reroll' });
  assert.deepEqual(rules.cardAction([shield], { ...options, removing: true }), { type: 'cancel-removal' });
  for (const controls of [{ canReroll: false }, { remainingRerolls: NaN }]) {
    const waiting = { ...options, ...controls };
    assert.equal(rules.cardAction([shield, other], waiting).card, other);
    assert.deepEqual(rules.cardAction([shield], waiting), { type: 'pause', awaitingTalentReroll: true });
    assert.equal(rules.cardAction([shield, combo], waiting).card, combo);
    assert.equal(rules.cardAction([shield, other, opener], waiting).card, opener);
  }
  assert.deepEqual(rules.cardAction([card('落葉斬')], { ...options, canReroll: false, removing: true }),
    { type: 'cancel-removal' });
  assert.equal(rules.cardAction([shield, combo, opener], options).card, opener);
  assert.equal(rules.cardAction([shield, combo, other], { ...options, pendingTalents: [other.name, combo.name] }).card, other);
  for (const controls of [{ remainingRerolls: 0 }, { remainingRerolls: NaN, hasReroll: false, canReroll: false }]) {
    assert.equal(rules.cardAction([shield, other], { ...options, ...controls }).card, other);
    assert.equal(rules.cardAction([shield], { ...options, ...controls }).card, shield);
  }
  assert.equal(rules.cardAction([shield, other], { ...options, pendingTalents: [] }).card, other);
  assert.equal(rules.cardAction([shield], { ...options, pendingTalents: [] }).card, shield);
});

test('一般升級的完整 Lv 卡依未補起手及使用者長清單順序選擇', () => {
  const plan = rules.skillPlan('英雄', { opening: '聲勢', skills: [...Array.from({ length: 128 }, (_, i) => `自訂技能${i}`),
    '反射之盾', '究極突刺'], removeSkills: ['落葉斬'] });
  const preferred = { ...card('反射之盾'), level: 'Ｌｖ． ２ → ３（滿級）' };
  const other = { ...card('究極突刺'), level: 'Lv. 4 → 5' };
  const opener = { ...card('聲勢', '強化 · 新技能'), level: 'Lv. 10' };
  const openerWithActivation = { ...opener, level: '　啟用Ｌｖ．１２（滿級）　' };
  const openerWithoutLevel = card('聲勢', '強化・新技能');
  const openerUpgrade = { ...card('聲勢', '紫色強化'), level: 'Lv. 1 → 2' };
  const noLevel = { ...card('聲勢', '', '敘述寫有 Lv. 9'), level: '道具' };
  const options = state({ plan, upgrade: true, pendingOpeners: ['聲勢'] });
  assert.equal(rules.cardAction([other, noLevel, preferred], options).card, preferred);
  assert.equal(rules.cardAction([other, preferred, opener], options).card, opener);
  assert.equal(rules.cardAction([other, preferred, openerWithActivation], options).card, openerWithActivation);
  assert.equal(rules.cardAction([other, preferred, openerWithoutLevel], options).card, openerWithoutLevel);
  assert.deepEqual(rules.cardAction([openerUpgrade, preferred], options), { type: 'take', card: openerUpgrade });
  assert.equal(rules.cardAction([opener, preferred], { ...options, pendingOpeners: [] }).card, preferred);
  assert.equal(rules.cardAction([preferred], { ...options, removing: true }).type, 'cancel-removal');
});

test('一般升級無已設定 Lv 技能時從可點 Lv 卡均勻抽取，保留其他階段', t => {
  const plan = rules.skillPlan('英雄', {});
  const first = { ...card('戰技甲'), level: 'Lv. 1' };
  const second = { ...card('戰技乙'), level: 'Lv. 13' };
  const disabled = { ...card('無法選擇'), level: 'Lv. 3', enabled: false };
  const item = { ...card('補血', '', '不是 Lv. 1 技能'), level: '道具' };
  const random = t.mock.method(Math, 'random', () => 0);
  const candidates = [disabled, first, item, second];
  const options = state({ plan, upgrade: true, pendingOpeners: ['未抽到'], remainingRerolls: 0 });
  assert.equal(rules.cardAction(candidates, options).card, first);
  random.mock.mockImplementation(() => 0.999);
  assert.equal(rules.cardAction(candidates, options).card, second);
  assert.equal(rules.cardAction([item], { ...options, pendingOpeners: [] }).type, 'pause');
  assert.equal(rules.cardAction([first], { ...options, upgrade: false, opening: true }).type, 'pause');
});

test('一般升級先補任意正整數等級的首次啟用，並維持起手順序', () => {
  const plan = rules.skillPlan('英雄', { opening: '戰意喪失', secondOpening: '振奮', skills: ['反射之盾'] });
  const first = talent('戰意喪失', '啟用Lv. 10');
  const second = { ...card('振奮', '強化 · 新技能'), level: 'Lv. 15' };
  const preferred = { ...card('反射之盾', '紅色強化'), level: 'Lv. 2 → 3' };
  const options = state({ plan, upgrade: true, pendingOpeners: ['戰意喪失', '振奮'] });
  const choose = (cards, changes) => rules.cardAction(cards, { ...options, ...changes }).card;
  assert.equal(choose([preferred, second, first]), first);
  assert.equal(choose([first, second, preferred], { pendingOpeners: ['振奮'] }), second);
  for (const level of ['啟用 Lv. 2', '　啟用Ｌｖ．１０（已滿級）　']) {
    const activation = talent('戰意喪失', level);
    assert.equal(choose([preferred, activation]), activation);
  }
  const passive = { ...first, tag: '被動' };
  assert.equal(choose([preferred, passive]), passive);
  for (const impostor of [{ ...first, enabled: false }, { ...first, tag: '已啟用・升級' },
    { ...first, tag: '道具' }, talent('戰意喪失', 'Lv. 9 → 10'), talent('戰意喪失', '啟用 Lv. 9 → 10'),
    talent('戰意喪失', '啟用 Lv. 0'), { ...first, level: '', text: first.level }]) {
    assert.equal(choose([preferred, impostor]), preferred);
  }
  assert.equal(choose([preferred, first], { pendingOpeners: [] }), preferred);
  const upgrade = { ...first, tag: '已啟用・升級', level: 'Lv. 9 → 10' };
  assert.deepEqual(rules.cardAction([upgrade], options), { type: 'take', card: upgrade });
  assert.deepEqual(rules.cardAction([first], options), { type: 'take', card: first, pickedOpening: first.name });
});

test('站定施放只使用已知地形內的附近活怪色點，排除同色不實心裝備環', () => {
  for (const dpr of [1, 2]) {
    const width = 132 * dpr;
    const height = 104 * dpr;
    const image = { width, height, data: new Uint8ClampedArray(width * height * 4) };
    const player = { x: 0.5, y: 0.5 };
    const read = (map = '冒險者修練場3', range = 340) => rules.minimapEnemyDistance(image, player, map, dpr, range);
    const paint = (dx, dy, rgb) => image.data.set([...rgb, 255], 4 * ((height / 2 + dy) * width + width / 2 + dx));
    paint(5 * dpr, 0, [255, 59, 59]);
    paint(16 * dpr, 0, [255, 74, 74]);
    assert.equal(read(), Infinity);
    paint(8 * dpr, 0, [255, 74, 74]);
    assert.ok(read() > 250 && read() < 340);
    assert.equal(read('雲彩露臺＜4＞'), Infinity);
    assert.equal(read('未知地圖'), Infinity);
    const withoutMap = allowUnknown => rules.minimapEnemyDistance(image, player, undefined, dpr, 650, allowUnknown);
    assert.equal(withoutMap(true), Infinity);
    paint(6 * dpr, 0, [255, 74, 74]);
    assert.equal(withoutMap(false), Infinity);
    assert.ok(withoutMap(true) < 650);
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) paint((5 + dx) * dpr, dy * dpr, [255, 59, 59]);
    assert.ok(read() < 200);
  }
});

test('未來之門依完整地形的寬高等比例換算小地圖及近身怪物距離', () => {
  for (const dpr of [1, 2]) {
    const width = 132 * dpr;
    const height = 104 * dpr;
    assert.equal(rules.minimapWorldScale(width, height, '未來之門', dpr), 92 * dpr / 4732);
    assert.equal(rules.minimapWorldScale(width, 164 * dpr, '未來之門', dpr), 120 * dpr / 4998);

    const data = new Uint8ClampedArray(width * height * 4);
    const paint = dx => data.set([255, 74, 74, 255], 4 * (height / 2 * width + width / 2 + dx * dpr));
    const distance = () => rules.minimapEnemyDistance({ width, height, data }, { x: 0.5, y: 0.5 }, '未來之門', dpr, 340);
    paint(7);
    assert.equal(distance(), Infinity);
    paint(5);
    assert.ok(distance() > 250 && distance() < 340);
  }
});

test('未來之門從縮放後的玩家白點定位，走過中庭窄口與尾王長廊', () => {
  const { toChart } = rules.futureProjection(168, 132, 1);
  const start = toChart({ x: 49.0295858 / 168, y: 16.6508876 / 132 });
  assert.ok(rules.distance(start, { x: 250, y: 128 }) < 1);
  const west = { x: 198, y: 338 };
  const east = { x: 345, y: 334 };
  const fromWesternVault = rules.futureWaypoint(west, east);
  assert.ok(fromWesternVault && fromWesternVault.x > west.x &&
    (fromWesternVault.x < 270 || 338 + (fromWesternVault.y - 338) * 75 / (fromWesternVault.x - 198) >= 346),
    '東行先經中庭，不橫穿中央建築');
  const fromSouthernVault = rules.futureWaypoint({ x: 258, y: 413 }, { x: 490, y: 250 });
  assert.ok(fromSouthernVault && fromSouthernVault.x < 280 && fromSouthernVault.y < 400,
    '庭院先北返窄口，再轉向殿堂');
  const fromCorridor = rules.futureWaypoint({ x: 353, y: 402 }, { x: 490, y: 250 });
  assert.ok(fromCorridor && fromCorridor.x > 380 && fromCorridor.y >= 289, '走廊先朝殿堂外的折點前進');
  assert.equal(rules.futureWaypoint({ x: 480, y: 415 }, east), null, '場外座標不指定移動');
  for (const step of [2, 3, 5]) {
    for (const goal of [west, east, { x: 258, y: 413 }, { x: 490, y: 250 }]) {
      let position = { x: 250, y: 128 };
      let waypoint;
      for (let i = 0; i < 365 && rules.distance(position, goal) > 6; i += 1) {
        waypoint = rules.futureWaypoint(position, goal, waypoint);
        const keys = rules.futureMovement(position, waypoint);
        if (!keys.length) break;
        const dx = Number(keys.includes('ArrowRight')) - Number(keys.includes('ArrowLeft'));
        const dy = Number(keys.includes('ArrowDown')) - Number(keys.includes('ArrowUp'));
        position = { x: position.x + step * dx / keys.length ** 0.5, y: position.y + step * dy / keys.length ** 0.5 };
      }
      assert.ok(rules.distance(position, goal) <= 6, `步幅 ${step} 從出生到 ${goal.x},${goal.y}，實際 ${position.x},${position.y}`);
    }
  }
});

test('未來之門續場辨識需要獨特的入口、中庭與殿堂地形圖案', () => {
  const width = 311, height = 247;
  const data = new Uint8ClampedArray(width * height * 4);
  const paint = (cx, cy, rx, ry) => {
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) data.set([255, 255, 255, 26], (y * width + x) * 4);
    }
  };
  const frame = () => rules.futureMinimapMatches({ width, height, data }, 1);
  assert.equal(frame(), false);
  // 按 311×247 的公開投影記錄六個區域及兩串小地圖地形片段。
  for (const ellipse of [[87, 27, 42, 21], [73, 53, 22, 29], [59, 81, 22, 28], [45, 103, 17, 22],
    [59, 120, 27, 30], [104, 164, 43, 50], [51, 173, 16, 16], [153, 170, 16, 16], [93, 225, 16, 16],
    [144, 210, 29, 21], [173, 211, 31, 20], [199, 196, 25, 26], [216, 173, 23, 28],
    [227, 151, 23, 26], [240, 130, 23, 26], [254, 112, 26, 20]]) paint(...ellipse);
  assert.equal(frame(), true);
  paint(155, 123, 154, 120);
  assert.equal(frame(), false, '一整塊灰色地形無法通過外部缺口的核對');
});

test('未來之門只承認配對守衛、寶庫完成及實際的尾王主血條', () => {
  assert.deepEqual(rules.futureBattleNotice('上級騎士B守在左下邊的精靈基地：打倒牠才能開寶物庫'),
    { name: '精靈基地', stage: 'guard' });
  assert.equal(rules.futureBattleNotice('上級騎士A守在左下邊的精靈基地：打倒牠才能開寶物庫'), null);
  assert.equal(rules.futureBattleNotice('BOSS 擊破'), null);
  assert.equal(rules.futureBattleNotice('最終 BOSS：再打倒 8 隻'), null);
  assert.deepEqual(rules.futureBattleNotice('秘密庭院的寶物庫打開了'), { name: '秘密庭院', stage: 'opened' });
  assert.deepEqual(rules.futureBossLabel('最終 BOSS・上級騎士E　Lv.170'), { stage: 'finale' });
  assert.equal(rules.futureBossLabel('BOSS・上級騎士E　Lv.170'), null);
});

test('未來之門只以白色圓心和深色輪廓補認抗鋸齒玩家白點', () => {
  const width = 44, height = 44;
  const data = new Uint8ClampedArray(width * height * 4);
  const frame = (future = true) => rules.analyzeMinimap({ width, height, data }, null, 1, false, undefined,
    {}, true, true, future).player;
  const draw = dark => {
    for (let y = -4; y <= 4; y += 1) for (let x = -4; x <= 4; x += 1) {
      const radius = Math.hypot(x, y);
      const color = radius <= 2 ? [255, 255, 255, 255] :
        dark && radius <= 3.5 ? [12, 12, 12, 190] : [255, 255, 255, 25];
      data.set(color, ((16 + y) * width + 16 + x) * 4);
    }
  };
  draw(true);
  assert.deepEqual(frame(), { x: 16.5 / 44, y: 16.5 / 44 });
  assert.equal(frame(false), null);
  draw(false);
  assert.equal(frame(), null, '看不到深色圓輪廓就不補認低密度白色');
});

test('讀取血量時先用數字，圖示血量使用紅色血條百分比', () => {
  assert.equal(rules.healthPercent('[7,000/10,000+600]', 'translateX(-39%)'), 70);
  assert.equal(rules.healthPercent('[7,000/10,000]+600'), 70);
  assert.equal(rules.healthPercent('[701/1000] + 60', 'translateX(-30.0%)'), 70.1);
  assert.equal(rules.healthPercent('[0/1000]+60'), 0);
  assert.equal(rules.healthPercent('701/1000'), 70.1);
  assert.equal(rules.healthPercent('', 'translateX(-30%)'), 70);
  assert.equal(rules.healthPercent('', 'translateX(-100%)'), 0);
  assert.equal(rules.healthPercent('42/0'), null);
  assert.equal(rules.healthPercent('', 'none'), null);
});

test('原生小地圖區分本人、帶圖示的掉落環及兩瓶藥，藥環部分在視口外仍可定位', () => {
  for (const ratio of [1, 1.25, 2, 1.25 * 2.4 ** 0.4]) {
    const width = Math.round(132 * ratio);
    const height = Math.round(104 * ratio);
    const data = new Uint8ClampedArray(width * height * 4);
    const draw = (cx, cy, radius, color, inner = 0) => {
      for (let y = Math.max(0, Math.floor((cy - radius) * ratio)); y < (cy + radius) * ratio; y += 1) {
        for (let x = Math.max(0, Math.floor((cx - radius) * ratio)); x < (cx + radius) * ratio; x += 1) {
          const d = Math.hypot((x + 0.5) / ratio - cx, (y + 0.5) / ratio - cy);
          if (d <= radius && d >= inner) data.set(color, 4 * (y * width + x));
        }
      }
    };
    const dark = [12, 16, 24, 209];
    const white = [255, 255, 255, 255];
    const yellow = [255, 208, 75, 255];
    draw(66, 52, 3.6, [0, 0, 0, 191]);
    draw(66, 52, 2.4, white);
    draw(85.25, 52.24, 6.4, dark);
    draw(85.25, 52.24, 7.2, yellow, 5.6);
    draw(85.25, 52.24, 2.88, yellow);
    draw(85.45, 50.84, 1.984, [244, 244, 244, 255]);
    for (const x of [2.8, 95]) {
      draw(x, 28, 4, dark);
      draw(x, 28, 4.7, white, 3.3);
      draw(x, 28, 2, [255, 90, 110, 255]);
    }
    draw(103, 74, 4, dark);
    draw(103, 74, 4.7, white, 3.3);
    draw(40, 45, 3.3, [255, 59, 59, 255]);

    const marks = rules.analyzeMinimap({ width, height, data }, null, ratio, false, undefined, {}, true, true);
    assert.ok(marks.player && Math.abs(marks.player.x * width / ratio - 66) <= 0.6, `本人白點 / ${ratio}`);
    assert.equal(marks.loot.length, 1, `真正掉落數 / ${ratio}`);
    assert.equal(marks.potions?.length, 2, `藥水數 / ${ratio}`);
    const [edge, center] = marks.potions.toSorted((a, b) => a.x - b.x);
    assert.ok(Math.abs(edge.x * width / ratio - 2.8) < 1.2, `邊緣藥水 / ${ratio}`);
    assert.ok(Math.abs(center.x * width / ratio - 95) < 0.7, `完整藥水 / ${ratio}`);
    draw(66, 52, 4, [0, 0, 0, 0]);
    assert.equal(rules.analyzeMinimap({ width, height, data }, null, ratio, false, undefined, {}, true, true).player,
      null, `沒有人時不採用箱子亮心 / ${ratio}`);
  }
});

test('前兩個起手欄位先找尚未取得的技能，缺席時走六段排序', () => {
  const original = rules.skillPlan('暗影神偷', { ...rules.profile, skills: [...rules.profile.skills, '致命暗殺'] });
  const plan = rules.skillPlan('暗影神偷', { ...original, opening: '楓幣炸彈', secondOpening: '致命暗殺' });
  assert.deepEqual(rules.openingSkills(original), ['迴旋斬']);
  assert.deepEqual(rules.openingSkills(plan), ['楓幣炸彈', '致命暗殺']);
  assert.equal(rules.skillPlan('暗影神偷', { ...plan, secondOpening: plan.opening }).secondOpening, '');
  assert.deepEqual(plan.skills, original.skills);
  assert.equal(Object.hasOwn(plan, 'premiumSkills'), false);
  const high = card('輪斬流派', '紅色強化');
  const candidates = [high, card('致命暗殺'), card('楓幣炸彈')];
  const both = state({ plan, opening: true, pendingOpeners: rules.openingSkills(plan) });
  assert.equal(rules.cardAction(candidates, both).card.name, '楓幣炸彈');
  assert.equal(rules.cardAction(candidates.slice(0, 2), both).type, 'reroll');
  const second = state({ plan, pendingOpeners: ['致命暗殺'] });
  assert.equal(rules.cardAction(candidates, second).card.name, '致命暗殺');
  assert.equal(rules.cardAction([high, card('落葉斬')], { ...second, remainingRemovals: 0 }).card, high);
  const other = card('其他技能');
  assert.equal(rules.cardAction([other, card('落葉斬')], second).type, 'open-removal');
  assert.equal(rules.cardAction([other], { ...second, remainingRemovals: 0 }).type, 'reroll');
  assert.deepEqual(rules.cardAction([other], { ...second, remainingRemovals: 0, remainingRerolls: 0 }),
    { type: 'pause', awaitingOpeners: true });
  assert.equal(rules.cardAction(candidates, { ...second, pendingOpeners: [] }).card.name, '輪斬流派');
});

test('開場以迴旋斬為先，一般升級優先選符合設定的紅橙', () => {
  const candidates = [card('迴旋斬', '紅色強化'), card('輪斬流派', '金色強化'), card('快速舞斬', '紅色強化')];
  assert.equal(rules.chooseCard(candidates, true).name, '迴旋斬');
  assert.equal(rules.chooseCard(candidates).name, '快速舞斬');
  assert.equal(rules.chooseCard(candidates.slice(1)).name, '快速舞斬');
  assert.equal(rules.chooseCard([card('快速舞斬'), card('爆斬流派', '', '', 'orange')]).name, '爆斬流派');
  assert.equal(rules.chooseCard([card('快速舞斬'), card('爆斬流派', '橙色強化')]).name, '爆斬流派');
  assert.equal(rules.chooseCard([card('迴旋斬', '綠色強化'), card('快速舞斬'), card('飛刀斬', '紅色強化')]).name, '快速舞斬');
  assert.equal(rules.chooseCard([card('瞬步連擊', '強化・新技能')]), null);
});

test('高順位紅橙和起手之後，紫色技能優先於一般技能與換牌', () => {
  const purple = card('飛刀斬', '紫色強化');
  const usual = card('快速舞斬');
  const candidates = [usual, purple];
  assert.equal(rules.cardAction(candidates, state()).card.name, '飛刀斬');
  assert.equal(rules.cardAction([purple, card('落葉斬')], state({ remainingRemovals: 0 })).card, purple);
  assert.equal(rules.chooseCard([...candidates, card('爆斬流派', '橙色強化')]).name, '爆斬流派');
  assert.equal(rules.chooseCard([purple, card('迴旋斬')], true).name, '迴旋斬');
  assert.equal(rules.chooseCard([purple, card('快速舞斬', '', '', 'purple')]).name, '快速舞斬');
  assert.equal(rules.chooseCard([card('瞬步連擊', '紫色強化'), usual]).name, '瞬步連擊');
  assert.equal(rules.chooseRemoval([purple, card('致命暗殺')]), null);
});

test('紫色品質不會改變道具或寶箱加成的選擇', () => {
  const purpleItem = card('紫色護符', '道具', '防禦 +15%', 'purple');
  const drop = card('掉寶護符', '', '掉寶率 +8%');
  assert.equal(rules.chooseCard([purpleItem, card('快速舞斬')]).name, '快速舞斬');
  assert.equal(rules.chooseCard([purpleItem, drop], false, true).name, '掉寶護符');
  assert.equal(rules.chooseCard([purpleItem, drop], false, true, true).name, '掉寶護符');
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

test('舊備選轉為第三順位且保留同名的一般技能，舊紅橙設定不再參與', () => {
  const plan = rules.skillPlan('英雄', { opening: ' 究極突刺 ', skills: ['究極突刺', ' 反射之盾 ', '究極突刺', '保留技能'],
    premiumSkills: ['迴旋斬', '反射之盾', '保留技能'], fallback: '保留技能' });
  assert.deepEqual(plan.skills, ['究極突刺', '反射之盾', '保留技能']);
  assert.equal(Object.hasOwn(plan, 'premiumSkills'), false);
  assert.equal(plan.thirdOpening, '保留技能');
  assert.equal(plan.fourthOpening, '');
  assert.equal(Object.hasOwn(plan, 'fallback'), false);
  assert.deepEqual(rules.skillPlan('神射手').skills, []);
  assert.deepEqual(rules.openingSkills(rules.skillPlan('暗影神偷')), ['迴旋斬']);
  const candidates = [card('迴旋斬', '紅色強化'), card('究極突刺'), card('反射之盾', '橙色強化')];
  assert.equal(rules.chooseCard(candidates, true, false, false, plan).name, '究極突刺');
  assert.equal(rules.chooseCard(candidates, false, false, false, plan).name, '反射之盾');
  assert.equal(rules.chooseRemoval(candidates, plan), null);
  const exhausted = state({ job: '英雄', plan, remainingRemovals: 0, remainingRerolls: 0 });
  assert.equal(rules.cardAction([card('保留技能'), card('瞬步連擊')], exhausted).card.name, '保留技能');
  assert.equal(rules.cardAction([card('保留技能')], { ...exhausted, remainingRerolls: 1 }).card.name, '保留技能');
  assert.equal(rules.cardAction([card('反射之盾')], state({ opening: true, job: '英雄', plan })).type, 'reroll');
  assert.equal(rules.cardAction([card('反射之盾')], state({ job: '英雄', plan: rules.skillPlan('英雄') })).type, 'pause');
});

test('四個起手欄保存原槽位，空值不回填，別名只保留最早順位', () => {
  const selected = rules.skillPlan('暗影神偷', {
    opening: '舜步連擊', secondOpening: '', thirdOpening: '瞬步連擊 Lv. 2', fourthOpening: '楓葉炸彈',
    fallback: '迴旋斬', removeSkills: ['舜步連擊', '楓幣炸彈', '落葉斬'],
  });
  assert.deepEqual(rules.openingKeys.map(key => selected[key]), ['瞬步連擊', '', '', '楓幣炸彈']);
  assert.deepEqual(rules.openingSkills(selected), ['瞬步連擊', '楓幣炸彈']);
  assert.deepEqual(selected.removeSkills, ['落葉斬']);
  assert.equal(rules.skillPlan('暗影神偷', { fallback: '' }).thirdOpening, '');
  assert.equal(rules.skillPlan('暗影神偷', { thirdOpening: '', fallback: '瞬步連擊' }).thirdOpening, '');
  assert.equal(rules.skillPlan('暗影神偷', { thirdOpening: null, fallback: '瞬步連擊' }).thirdOpening, '');
  assert.equal(rules.skillPlan('暗影神偷', { opening: '舜步連擊', fallback: '瞬步連擊' }).thirdOpening, '');
  assert.equal(rules.legacyThirdOpening({ fallback: '舜步連擊 Lv. 2' }), '瞬步連擊');
  assert.equal(rules.legacyThirdOpening({ fallback: '' }), '');
  assert.equal(rules.legacyThirdOpening({ thirdOpening: '', fallback: '瞬步連擊' }), '');
  assert.equal(rules.chooseRemoval([card('楓葉炸彈'), card('舜步連擊'), card('落葉斬')], selected).name, '落葉斬');
});

test('天賦等級尾碼與瞬步別字會還原成可在局內比對的技能名', () => {
  const plan = rules.skillPlan('暗影神偷', {
    opening: '舜步連擊', fallback: '迴旋斬 Lv. 2',
    skills: ['瞬步激流Lv 5 / 5', '影舞流派Lv 10 / 10', '影舞流派'],
    premiumSkills: ['影舞流派Ｌｖ．１０／１０'],
    removeSkills: ['落葉斬 Lv.1', '迴旋斬'],
  });
  assert.equal(plan.opening, '瞬步連擊');
  assert.equal(plan.thirdOpening, '迴旋斬');
  assert.deepEqual(plan.skills, ['瞬步激流', '影舞流派']);
  assert.equal(Object.hasOwn(plan, 'premiumSkills'), false);
  assert.deepEqual(plan.removeSkills, ['落葉斬']);
  assert.equal(rules.chooseCard([card('瞬步連擊')], true, false, false, plan)?.name, '瞬步連擊');
  assert.equal(rules.chooseCard([card('瞬步激流'), card('落葉斬')], false, false, false, plan)?.name, '瞬步激流');
  assert.equal(rules.cardAction([card('迴旋斬')], state({ plan, pendingOpeners: ['迴旋斬'],
    remainingRemovals: 0, remainingRerolls: 0 })).card?.name, '迴旋斬');
});

test('新增職業列出各自的正式卡名，起手、優先與移除依職業設定', () => {
  const jobsWithSuggestions = {
    龍魔導: ['火輪舞', '閃電球', '龍神之怒', '四連殺', '烈焰爆擊'],
    影武者: ['狂刃風暴', '翔空落葉斬', '短刀護佑', '幻影箭', '怪物大爆炸'],
    機甲戰神: ['加格林射擊', '火箭衝擊', '磁場', '巨人錘', '追蹤飛彈'],
    精靈遊俠: ['昇龍刺擊', '落葉旋風射擊', '獨角獸射擊', '光速雙擊', '閃電之鋒'],
    煉獄巫師: ['神聖黑色鎖鏈', '三重之矛', '黑暗閃電', '颶風', '黑暗世紀'],
  };
  assert.equal(rules.jobs.length, 17);
  for (const [job, skills] of Object.entries(jobsWithSuggestions)) {
    assert.ok(rules.jobs.includes(job));
    assert.deepEqual(rules.skillSuggestions[job], skills);
    assert.deepEqual(rules.raidSkillJobs(skills), [job]);
    assert.deepEqual(rules.skillPlan(job), {
      opening: '', secondOpening: '', thirdOpening: '', fourthOpening: '', skills: [], removeSkills: [],
    });
    const plan = rules.skillPlan(job, { opening: skills[1], skills: [skills[2]], removeSkills: [skills[3]] });
    assert.equal(rules.chooseCard([card(skills[0]), card(skills[1])], true, false, false, plan)?.name, skills[1]);
    assert.equal(rules.chooseCard([card(skills[0]), card(skills[2])], false, false, false, plan)?.name, skills[2]);
    const removable = card(skills[3]);
    const opening = state({ job, plan, opening: true });
    const cards = [card(skills[0]), removable];
    assert.deepEqual(rules.cardAction(cards, opening), { type: 'open-removal' });
    assert.deepEqual(rules.cardAction(cards, { ...opening, removing: true }), { type: 'remove-card', card: removable });
  }
});

test('關卡以名稱與區域核對選關，辨識全形標記與羅馬數字', () => {
  assert.deepEqual(rules.maps.map(stage => stage.name), [
    '冒險者修練場3', '巨大的樹木', '結冰的平原II', '雲彩露臺＜4＞', '龍之谷', '水世界', '時間神殿', '未來之門',
    '黃昏的勇士之村',
  ]);
  for (const stage of rules.maps) {
    assert.equal(rules.isMapButton(`${stage.name} ${stage.area} Lv.1～10`, stage), true);
    assert.equal(rules.isSelectedMap(`${stage.area}\n${stage.name}\n建議 Lv.1～10`, stage), true);
    assert.equal(rules.isSelectedMap(`${stage.name} ${stage.area} Lv.1～10`, stage), false);
  }
  assert.equal(rules.isMapButton('結冰的平原Ⅱ 冰原雪域  Lv.30～70', rules.maps[2]), true);
  assert.equal(rules.isResultMap('拓荒成功\n雲彩露台<4>', rules.maps[3]), true);
  assert.equal(rules.isMapButton('冒險者修練場30 楓之島', rules.maps[0]), false);
});

test('黃昏的勇士之村核對同名區域、鎖定選單與各自的結算', () => {
  const name = '黃昏的勇士之村';
  const dusk = rules.maps.find(stage => stage.name === name);
  assert.ok(dusk);
  assert.equal(dusk.area, name);
  const menu = `${name}\n${name}\n🔒 通關解鎖`;
  assert.equal(rules.isMapButton(menu, dusk), true);
  assert.equal(rules.isSelectedMap(menu, dusk), false);
  assert.equal(rules.isSelectedMap(`${name} ${name} 建議 Lv.170～190`, dusk), true);
  assert.equal(rules.isResultMap(`拓荒成功\n${name}`, dusk), true);
  assert.equal(rules.isResultMap('拓荒成功\n未來之門', dusk), false);
  assert.equal(rules.minimapWorldScale(132, 104, name, 1), Math.min(120 / 11140, 92 / 8720));
});

test('黃昏只接受四個對應王標記，倒數及錯誤關卡名稱不視為預告', () => {
  assert.equal(rules.villagePointerPhase('守關王：寒風蕭瑟的墓地'), 0);
  assert.equal(rules.villagePointerPhase('守關王 : 挖掘地區最底層'), 1);
  assert.equal(rules.villagePointerPhase('守關王：幽靈之地'), 2);
  assert.equal(rules.villagePointerPhase('最終決戰：戰士們的決戰之地'), 3);
  assert.equal(rules.villagePointerPhase('守關王：戰士們的決戰之地'), -1);
  assert.equal(rules.villagePointerPhase('最終決戰：榮譽殿堂'), -1);
  assert.equal(rules.villageBossPhase('BOSS・再打倒 293 隻'), -1);
  assert.equal(rules.villageBossPhase('最終 BOSS・回放首領　Lv.190'), 3);
  assert.equal(rules.villageBossPhase('回放首領　Lv.184', true), 2);
});

test('黃昏從墓地走礦底，已開的金索有利但不能逆向，無索時可走狹橋', () => {
  const grave = { x: 252, y: 78 };
  const mine = { x: 214, y: 436 };
  assert.equal(rules.villageWalkingPassage(grave, mine), false);
  const ground = rules.villageRoute(grave, mine);
  assert.ok(ground && !ground.ride);
  assert.equal(rules.villageWalkingPassage(grave, ground.waypoint), true);
  const shortcut = rules.villageRoute(grave, mine, ['c']);
  assert.equal(shortcut.ride.id, 'c');
  assert.deepEqual(shortcut.ride.from, { x: 214, y: 92 });
  assert.deepEqual(shortcut.ride.to, { x: 234, y: 426 });
  assert.ok(shortcut.cost < ground.cost);
  assert.equal(rules.villageRoute(mine, grave, ['c']).ride, undefined);
  assert.equal(rules.villageInsideRope({ x: 215, y: 94 }, shortcut.ride.from), true);
  assert.equal(rules.villageInsideRope({ x: 214, y: 95 }, shortcut.ride.from), false);
});

test('龍之谷、水世界與時間神殿只認目前選定的預覽及自己的結算', () => {
  const dragon = rules.maps.find(stage => stage.name === '龍之谷');
  const aqua = rules.maps.find(stage => stage.name === '水世界');
  const temple = rules.maps.find(stage => stage.name === '時間神殿');
  assert.deepEqual(temple, { name: '時間神殿', area: '時間神殿' });
  const templeButton = '時間神殿\n時間神殿\nLv.130～150';
  const templePreview = '時間神殿 時間神殿 建議 Lv.130～150';
  assert.equal(rules.isMapButton(templeButton, temple), true);
  assert.equal(rules.isMapButton(templeButton, aqua), false);
  assert.equal(rules.isSelectedMap(templeButton, temple), false);
  assert.equal(rules.isSelectedMap(templePreview, temple), true);
  assert.equal(rules.isSelectedMap(templePreview, aqua), false);
  assert.equal(rules.isResultMap('拓荒成功\n時間神殿', temple), true);
  assert.equal(rules.isResultMap('拓荒成功\n水世界', temple), false);
  assert.ok(dragon && aqua);
  const dragonButton = '龍之谷\n神木村\nLv.85～110';
  const aquaButton = '水世界\n水世界\nLv.110～130';
  const menu = `${dragonButton}\n${aquaButton}\n`;
  const dragonPreview = menu + '神木村 龍之谷 建議 Lv.85～110';
  const aquaPreview = menu + '水世界 水世界 建議 Lv.110～130';
  for (const [stage, other, button, preview] of [
    [dragon, aqua, dragonButton, dragonPreview], [aqua, dragon, aquaButton, aquaPreview],
  ]) {
    assert.equal(rules.isMapButton(button, stage), true);
    assert.equal(rules.isMapButton(button, other), false);
    assert.equal(rules.isSelectedMap(preview, stage), true);
    assert.equal(rules.isSelectedMap(preview, other), false);
    assert.equal(rules.isResultMap(`拓荒成功\n${stage.name}`, stage), true);
    assert.equal(rules.isResultMap(`拓荒成功\n${stage.name}`, other), false);
  }
});

test('未來之門核對選關卡、建議等級預覽及自己的結算', () => {
  const future = rules.maps.find(stage => stage.name === '未來之門');
  const temple = rules.maps.find(stage => stage.name === '時間神殿');
  const futureButton = '未來之門\n未來之門\nLv.150～170';
  const templeButton = '時間神殿\n時間神殿\nLv.130～150';
  const menu = `${templeButton}\n${futureButton}\n`;
  assert.deepEqual(future, { name: '未來之門', area: '未來之門' });
  assert.equal(rules.isMapButton(futureButton, future), true);
  assert.equal(rules.isMapButton('未來之門\n未來之門\n🔒 通關解鎖', future), true);
  assert.equal(rules.isMapButton(templeButton, future), false);
  assert.equal(rules.isSelectedMap(menu + '未來之門 未來之門 建議 Lv.150～170', future), true);
  assert.equal(rules.isSelectedMap(menu + '時間神殿 時間神殿 建議 Lv.130～150', future), false);
  assert.equal(rules.isResultMap('拓荒成功\n未來之門', future), true);
  assert.equal(rules.isResultMap('拓荒成功\n未來之門', temple), false);
  assert.equal(rules.isResultMap('拓荒成功\n時間神殿', future), false);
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

test('技能升級寶箱取最高強化品質，依綠、藍、紫、金、紅遞增', () => {
  const plan = rules.skillPlan('暗影神偷', { opening: '煙幕彈', skills: ['飛刀斬', '隱身術'] });
  const chest = state({ plan, skillChest: true, chest: true, pendingOpeners: ['致命暗殺'] });
  const candidates = [card('致命暗殺', '綠色強化'), card('瞬步連擊', '藍色強化'),
    card('輪斬流派', '', '', 'purple'), card('煙幕彈', '金色強化'), card('飛刀斬', '紅色強化')];
  candidates.forEach((candidate, index) =>
    assert.equal(rules.cardAction(candidates.slice(0, index + 1), chest).card?.name, candidate.name));
  assert.equal(rules.cardAction([...candidates, card('隱身術', '紅色強化')], chest).card?.name, '飛刀斬');
  assert.deepEqual(rules.cardAction([candidates[1], card('輪斬流派')], chest), { type: 'pause', awaitingQuality: true });
});

test('技能寶箱及戰鬥命令只比較合法技能的品質，整手列名時等待手選', () => {
  const plan = rules.skillPlan('暗影神偷', { ...rules.profile, removeSkills: ['楓葉炸彈', '落葉斬'] });
  const banned = [card('楓幣炸彈', '紅色強化'), card('　楓葉斬 Ｌｖ．１　')];
  const legal = card('飛刀斬', '綠色強化');
  for (const chest of [true, false]) {
    const options = state({ plan, skillChest: true, chest, canSkip: true });
    assert.deepEqual(rules.cardAction([...banned, legal], options), { type: 'take', card: legal });
    assert.deepEqual(rules.cardAction(banned, options), { type: 'pause', excludedHand: true });
    assert.deepEqual(rules.cardAction([...banned, card(legal.name)], options), { type: 'pause', awaitingQuality: true });
  }
  const buff = card('楓幣炸彈', '道具', '掉寶率 +8%');
  assert.equal(rules.cardAction([buff], state({ plan, chest: true, itemsOnly: true })).card?.name, buff.name);
});

test('英雄升級的啟用 Lv 高於紫與清單，仍低於符合設定的紅橙', () => {
  const plan = rules.skillPlan('英雄', { skills: ['究極突刺', '進階鬥氣', '反射之盾'] });
  const newSkill = { ...card('究極突刺', '強化・新技能', '技能說明：天賦 啟用 Lv. 1'), level: 'Lv. 1' };
  const blue = { ...card('進階鬥氣', '藍色強化'), level: 'Lv. 6 → 7' };
  const red = card('反射之盾', '紅色強化');
  const purple = card('其他技能', '紫色強化');
  const activated = { ...talent('戰意喪失'), tag: '已啟用・升級', level: 'Lv. 1 → 2' };
  const options = state({ plan });

  assert.equal(rules.cardAction([blue, newSkill, talent('戰意喪失')], options).card.name, '戰意喪失');
  assert.equal(rules.cardAction([red, purple, { ...talent('戰意喪失', '　啟用Ｌｖ．１　'), tag: '　天賦　' }], options).card.name,
    '反射之盾');
  assert.equal(rules.cardAction([talent('戰意喪失')], state({ plan: rules.skillPlan('英雄') })).card.name, '戰意喪失');
  assert.equal(rules.cardAction([purple, talent('戰意喪失', '啟用 Lv. 10')], options).card.name, '戰意喪失');
  for (const impostor of [activated, talent('戰意喪失', 'Lv. 1 → 2'), talent('戰意喪失', '啟用 Lv. 0'),
    talent('戰意喪失', '啟用 Lv. 1 → 2'),
    { ...talent('戰意喪失', ''), text: '啟用 Lv. 1' }]) {
    assert.equal(rules.cardAction([purple, impostor], options).card.name, purple.name);
  }
  assert.equal(rules.cardAction([activated, blue, newSkill], options).card.name, '究極突刺');
});

test('一般升級先補同手的指定起手，缺席時照常啟用天賦，移除模式依清單判斷', () => {
  const plan = rules.skillPlan('英雄', { opening: '究極突刺', secondOpening: '反射之盾', removeSkills: ['其他技能'] });
  const first = card(plan.opening, '強化・新技能');
  const second = card(plan.secondOpening, '強化・新技能');
  const activation = talent('戰意喪失', '啟用 Lv.1');
  const unwanted = card('其他技能');
  const options = state({ plan, pendingOpeners: rules.openingSkills(plan) });

  assert.equal(rules.cardAction([activation, second, first], options).card.name, first.name);
  assert.equal(rules.cardAction([activation, second], options).card.name, second.name);
  assert.equal(rules.cardAction([unwanted, activation], { ...options, remainingRemovals: 0 }).card.name, activation.name);
  assert.deepEqual(rules.cardAction([activation, first], { ...options, removing: true }), { type: 'cancel-removal' });
  assert.deepEqual(rules.cardAction([unwanted, activation], { ...options, removing: true }),
    { type: 'remove-card', card: unwanted });
  assert.deepEqual(rules.cardAction([unwanted, activation, first], { ...options, removing: true }),
    { type: 'remove-card', card: unwanted });
  assert.deepEqual(rules.cardAction([unwanted, activation, first], { ...options, opening: true, removing: true }),
    { type: 'remove-card', card: unwanted });
  assert.deepEqual(rules.cardAction([activation], state({ plan, itemsOnly: true, chest: true, canSkip: true })),
    { type: 'skip-chest' });
});

test('同級啟用卡依待抽、一般清單與牌面，紅牌與未學起手各依其順位', () => {
  const regular = card('輪斬流派', '紅色強化');
  const shock = talent('震盪爆');
  const strike = talent('隱身強襲');
  const acquired = card('震盪爆', '已啟用・升級');
  const options = state({ pendingOpeners: [], pendingTalents: [shock.name, strike.name] });
  assert.equal(rules.cardAction([strike, regular, shock], options).card.name, '輪斬流派');
  assert.equal(rules.cardAction([strike, shock], options).card.name, '震盪爆');
  assert.equal(rules.cardAction([acquired, strike], options).card.name, '隱身強襲');
  assert.equal(rules.cardAction([regular], options).card.name, '輪斬流派');
  assert.equal(rules.cardAction([shock, strike], { ...options, pendingTalents: [] }).card.name, shock.name);
  const plan = rules.skillPlan('暗影神偷', { ...rules.profile, skills: [strike.name] });
  assert.equal(rules.cardAction([shock, strike], { ...options, pendingTalents: [], plan }).card.name, strike.name);
  assert.equal(rules.cardAction([shock, strike], { ...options, plan }).card.name, shock.name);
  assert.equal(rules.cardAction([regular, shock, card('致命暗殺', '新技能')], { ...options, pendingOpeners: ['致命暗殺'] }).card.name, '致命暗殺');
});

test('一般技能六段排序套用有等級及無等級牌，命中即選且不追待抽', () => {
  const plan = rules.skillPlan('英雄', { skills: ['一般首選', '第二紅牌', '第一紅牌', '橙牌', '合法橙牌'],
    premiumSkills: ['舊專屬'],
    removeSkills: ['舊專屬'] });
  const options = state({ plan, pendingTalents: ['待抽天賦'], hasReroll: true, remainingRerolls: 3 });
  const regular = card('一般首選', '藍色強化');
  const cooldownCard = card('冷卻減少', '綠色強化', '冷卻 5秒 → 4.6 秒');
  const purple = card('紫牌', '紫色強化');
  const passive = { ...card('新被動', '被動'), level: '啟用 Lv. 15' };
  const orange = card('橙牌', '', '', '3');
  const red = card('第一紅牌', '', '', '4');
  const selections = [regular, cooldownCard, purple, passive, orange, red];
  for (const [index, selected] of selections.entries()) {
    const hand = selections.slice(0, index + 1);
    assert.deepEqual(rules.cardAction(hand, options), { type: 'take', card: selected });
    assert.deepEqual(rules.cardAction(hand, { ...options, removing: true }), { type: 'cancel-removal' });
  }
  const priorityRed = card('第二紅牌', '紅色強化');
  assert.equal(rules.cardAction([red, priorityRed], options).card, priorityRed);
  assert.equal(rules.cardAction([red, { ...priorityRed, enabled: false }], options).card, red);
  for (const tag of ['金色強化', '橘色強化', '橙色強化']) {
    const candidate = card('合法橙牌', tag);
    assert.equal(rules.cardAction([passive, candidate], options).card, candidate);
  }
  assert.deepEqual(rules.cardAction([card('舊專屬'), card('另一張綠牌', '綠色強化')], options), { type: 'open-removal' });
  assert.equal(rules.chooseRemoval([card('舊專屬')], plan).name, '舊專屬');
  assert.equal(rules.cardAction([regular, { ...red, tag: '物品' }], options).card, regular);
});

test('冷卻減少接受實際前後差及明確減幅，跳過原始冷卻、增加、新增及零減幅', () => {
  const plan = rules.skillPlan('英雄', { skills: ['普通優先'] });
  const base = card('普通優先', '藍色強化');
  const action = text => rules.cardAction([base, card('帶冷卻欄', '綠色強化', text)], state({ plan })).card.name;
  for (const text of ['冷卻 5秒 → 4.6 秒', '冷卻時間　５ → ４．６秒', '冷卻時間 −8%', '降低冷卻時間 8%',
    '冷卻時間縮短 0.3 秒', '冷卻縮減 5% → 8%', '冷卻時間 12% → 9%']) assert.equal(action(text), '帶冷卻欄', text);
  for (const text of ['冷卻 5秒', '冷卻 新增 5秒', '冷卻增加 8%', '冷卻時間 4秒 → 5秒', '冷卻 4秒 → 4秒',
    '冷卻縮減 8% → 5%', '冷卻時間 −0%', '冷卻 8% → 4秒', '攻擊 5 → 4', '說明提到啟用 Lv. 10']) {
    assert.equal(action(text), '普通優先', text);
  }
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
  assert.equal(rules.cardAction([card('迴旋斬'), ...candidates], opening).type, 'open-removal');
  assert.equal(rules.cardAction(candidates, { ...opening, remainingRemovals: 0 }).type, 'reroll');
  const exhausted = { ...opening, remainingRemovals: 0, remainingRerolls: 0 };
  assert.equal(rules.cardAction([card('快速舞斬'), ...candidates], exhausted).card?.name, '瞬步連擊');
  assert.equal(rules.cardAction([card('快速舞斬'), ...candidates.slice(0, 2)],
    { ...exhausted, openingFallback: true }).card?.name, '快速舞斬');
  assert.equal(rules.cardAction(candidates, exhausted).card?.name, '瞬步連擊');
  assert.equal(rules.cardAction(candidates, { ...exhausted, remainingRerolls: 1, canReroll: false }).type, 'pause');
});

test('開場先依移除清單順序刪牌，即使同手出現第一起手技能', () => {
  const plan = rules.skillPlan('暗影神偷', { ...rules.profile, secondOpening: '致命暗殺', removeSkills: ['楓葉炸彈', '落葉斬'] });
  const first = card('迴旋斬');
  const second = card('致命暗殺');
  const listed = card('楓幣炸彈', '紫色強化');
  const hand = [first, card('楓葉斬'), listed, second];
  const start = state({ opening: true, plan, pendingOpeners: rules.openingSkills(plan) });
  assert.deepEqual(rules.cardAction(hand, start), { type: 'open-removal' });
  assert.deepEqual(rules.cardAction(hand, { ...start, removing: true, remainingRemovals: NaN }), { type: 'remove-card', card: listed });
  assert.equal(rules.cardAction(hand, { ...start, remainingRemovals: 0 }).card.name, first.name);
  assert.equal(rules.cardAction([second, first], start).card.name, first.name);
  assert.deepEqual(rules.cardAction([second, first], { ...start, removing: true }), { type: 'cancel-removal' });
  assert.deepEqual(rules.cardAction(hand, { ...start, opening: false }), { type: 'open-removal' });
});

test('開場整手都是移除清單內的技能時，用完次數後等手選', () => {
  const plan = rules.skillPlan('拳霸', { opening: '閃．連殺', secondOpening: '元氣彈',
    skills: ['巨彈碾壓'], removeSkills: ['衝擊拳', '魔龍降臨'] });
  const opening = state({ opening: true, openingFallback: true, hasRemove: true, hasReroll: true, plan,
    remainingRemovals: 0, remainingRerolls: 0, canRemove: false, canReroll: false });
  const hand = [card('衝擊拳', '紅色強化'), card('　魔龍降臨 Ｌｖ．２　', '橙色強化')];
  assert.equal(rules.cardAction(hand, opening).type, 'pause');
  assert.equal(rules.cardAction([...hand, card('合法候補', '綠色強化')], opening).card?.name, '合法候補');
});

test('一般升級及直接選卡排除移除清單內的技能，仍依原順位選合法技能', () => {
  const plan = rules.skillPlan('暗影神偷', { skills: [], removeSkills: ['楓幣炸彈'] });
  const legal = { ...card('煙幕彈'), level: 'Lv. 2 → 3' };
  const alias = '　楓葉炸彈 Ｌｖ．２　';
  const options = state({ plan, pendingOpeners: [], pendingTalents: ['楓葉炸彈'], remainingRemovals: 0 });
  const forbidden = [card(alias, '紅色強化'), talent(alias), card(alias, '紫色強化'),
    card(alias, '', '冷卻時間 −8%'), { ...card(alias), level: 'Lv. 2 → 3' }];
  for (const skill of forbidden) {
    assert.equal(rules.cardAction([skill, legal], options).card, legal, skill.tag || skill.text);
    assert.equal(rules.chooseCard([skill, card(legal.name, '綠色強化')], false, false, false, plan), null);
  }
  assert.equal(rules.chooseCard([card(alias, '', '掉寶率 +10%')], false, false, false, plan), null);
  assert.equal(rules.chooseCard([card(alias)], true, false, false, plan, ['楓幣炸彈']), null);
});

test('整手列名的開場及一般升級先安全移除，再用可確認的重抽', () => {
  const first = card('楓葉炸彈', '紫色強化');
  const second = card('落葉斬', '紅色強化');
  const plan = rules.skillPlan('暗影神偷', { ...rules.profile, removeSkills: ['楓幣炸彈', '落葉斬'] });
  const hand = [second, first, card('掉寶護符', '道具', '掉寶率 +10%')];
  for (const opening of [true, false]) {
    const options = state({ opening, plan, hasRemove: true, hasReroll: true, openingFallback: true });
    assert.deepEqual(rules.cardAction(hand, options), { type: 'open-removal' });
    assert.deepEqual(rules.cardAction(hand, { ...options, removing: true }), { type: 'remove-card', card: first });
    assert.deepEqual(rules.cardAction(hand, { ...options, canRemove: false }), { type: 'pause', awaitingRemoval: true });
    assert.deepEqual(rules.cardAction(hand, { ...options, remainingRemovals: NaN }), { type: 'pause', awaitingRemoval: true });
    const removed = { ...options, remainingRemovals: 0, canRemove: false };
    assert.deepEqual(rules.cardAction(hand, removed), { type: 'reroll' });
    assert.deepEqual(rules.cardAction(hand, { ...options, hasRemove: false, remainingRemovals: NaN, canRemove: false }),
      { type: 'reroll' });
    assert.deepEqual(rules.cardAction(hand, { ...removed, remainingRerolls: NaN }), { type: 'pause', awaitingReroll: true });
    assert.deepEqual(rules.cardAction(hand, { ...removed, canReroll: false }), { type: 'pause', awaitingReroll: true });
    assert.deepEqual(rules.cardAction(hand, { ...removed, remainingRerolls: 0, canReroll: false }),
      { type: 'pause', excludedHand: true });
    assert.deepEqual(rules.cardAction(hand, { ...removed, hasReroll: false, remainingRerolls: NaN, canReroll: false }),
      { type: 'pause', excludedHand: true });
  }
  const opener = card(plan.opening);
  assert.deepEqual(rules.cardAction([opener, first], state({ opening: true, plan, hasRemove: true, canRemove: false })),
    { type: 'pause', awaitingRemoval: true });
});

const savedStepBombPlan = {
  opening: '舜步連擊', secondOpening: '楓葉炸彈', thirdOpening: '神偷流派', fourthOpening: '震盪爆',
  skills: ['楓幣炸彈', '神偷流派', '震盪爆', '千閃流派', '瞬步連擊'], removeSkills: ['楓葉斬', '迴旋斬'],
};

test('組隊清單外紅橙候補只在無符合卡及可靠的換牌機會時啟用', () => {
  const plan = rules.skillPlan('暗影神偷', savedStepBombPlan);
  const options = state({ job: '暗影神偷', plan, pendingOpeners: [], allowUnlistedPremium: true,
    hasRemove: false, hasReroll: false, remainingRemovals: 0, remainingRerolls: 0 });
  const red = { ...card('候補紅牌', '紅色強化'), level: 'Lv. 4 → 5' };
  const orange = { ...red, name: '候補橙牌', tag: '橙色強化' };
  const ready = { ...red, name: '瞬步連擊', tag: '藍色強化' };
  const removal = { ...red, name: '楓葉斬' };
  const forbidden = { ...red, name: '致命暗殺' };
  const hand = [removal, forbidden, orange, red];
  assert.equal(rules.cardAction(hand, options).card, red);
  assert.equal(rules.cardAction(hand.slice(0, -1), options).card, orange);
  assert.equal(rules.cardAction([...hand, ready], options).card, ready);
  assert.equal(rules.cardAction(hand, { ...options, allowUnlistedPremium: false }).type, 'pause');
  assert.equal(rules.cardAction(hand, { ...options, hasRemove: true, remainingRemovals: 1 }).type, 'open-removal');
  assert.equal(rules.cardAction(hand, { ...options, hasRemove: true, remainingRemovals: NaN }).awaitingRemoval, true);
  assert.equal(rules.cardAction(hand, { ...options, hasReroll: true, remainingRerolls: 1 }).type, 'reroll');
  assert.equal(rules.cardAction(hand, { ...options, hasReroll: true, remainingRerolls: NaN }).awaitingReroll, true);
  assert.equal(rules.cardAction(hand.slice(0, 2), options).type, 'pause');
  assert.equal(rules.cardAction([{ ...red, hiddenTag: true }], options).type, 'pause');
  assert.equal(rules.cardAction(hand, { ...options, opening: true, openingFallback: true }).card, red);
  assert.equal(rules.cardAction(hand, { ...options, skillChest: true }).card, red);
  assert.equal(rules.cardAction([...hand, ready], { ...options, skillChest: true }).card, ready);
});

test('一般升級可用的列名移除勝過同手保留技能，依清單先後處理', () => {
  const job = '暗影神偷';
  const plan = rules.skillPlan(job, savedStepBombPlan);
  const first = card('楓葉斬', '紫色強化', '掉寶率 +10%');
  const second = card('迴旋斬', '新技能');
  const options = state({ job, plan, hasRemove: true, hasReroll: true, pendingOpeners: [] });
  assert.deepEqual(plan.removeSkills, ['落葉斬', '迴旋斬']);
  for (const choice of [card('楓幣炸彈', '紅色強化'), talent('震盪爆'),
    { ...card('楓幣炸彈', '藍色強化'), level: 'Lv. 2 → 3' }]) {
    const hand = [second, choice, first];
    assert.deepEqual(rules.cardAction(hand, options), { type: 'open-removal' });
    assert.deepEqual(rules.cardAction(hand, { ...options, removing: true, remainingRemovals: NaN }),
      { type: 'remove-card', card: first });
    assert.deepEqual(rules.cardAction([{ ...first, enabled: false }, choice, second], { ...options, removing: true }),
      { type: 'remove-card', card: second });
    assert.deepEqual(rules.cardAction(hand, { ...options, remainingRemovals: NaN }), { type: 'pause', awaitingRemoval: true });
    assert.deepEqual(rules.cardAction(hand, { ...options, canRemove: false }), { type: 'pause', awaitingRemoval: true });
    for (const control of [{ remainingRemovals: 0 }, { hasRemove: false }]) {
      assert.deepEqual(rules.cardAction(hand, { ...options, ...control }), { type: 'take', card: choice });
    }
  }
  const newOpener = { ...card('瞬步連擊', '新技能'), level: 'Lv. 1' };
  assert.deepEqual(rules.cardAction([newOpener, first], { ...options, pendingOpeners: [newOpener.name] }),
    { type: 'open-removal' });
  assert.deepEqual(rules.cardAction([card('異常紅牌', '紅色強化'), first], { ...options, pendingTalents: ['待抽天賦'] }),
    { type: 'open-removal' });
});

test('任一職業有起手或優先設定時，清單外紅橙整張排除，技能寶箱與命令再比品質', () => {
  const ordinary = { ...card('一般加點', '藍色強化'), level: 'Lv. 2 → 3' };
  const premium = [
    { ...card('未列紅牌', '紅色強化', '冷卻時間 -8%'), level: 'Lv. 9 → 10' },
    { ...talent('未列橙牌'), tier: 3 },
    { ...card('未列橘牌', '橘色強化'), level: 'Lv. 1' },
    { ...card('未列金牌', '金色強化'), level: 'Lv. 12 → 13' },
    { ...card('未列新品階', '新技能', '', 4), level: 'Lv. 1' },
  ];
  for (const job of rules.jobs) {
    for (const saved of [{ fourthOpening: '保留技能' }, { skills: ['保留技能'] }]) {
      const plan = rules.skillPlan(job, saved);
      const options = state({ job, plan, pendingOpeners: ['未列新品階'], hasReroll: true });
      assert.equal(rules.cardAction([...premium, ordinary], options).card, ordinary, job);
      for (const chest of [true, false]) {
        assert.equal(rules.cardAction([...premium, ordinary], { ...options, skillChest: true, chest }).card, ordinary, job);
      }
      const allowed = { ...card('保留技能', '', '', 'amber'), level: 'Lv. 3 → 4' };
      assert.equal(rules.cardAction([...premium, ordinary, allowed], options).card, allowed, job);
      const exhausted = { ...options, opening: true, openingFallback: true, remainingRerolls: 0 };
      assert.equal(rules.cardAction([...premium, ordinary], exhausted).card, ordinary, job);
      assert.deepEqual(rules.cardAction(premium, options), { type: 'reroll' });
      assert.deepEqual(rules.cardAction(premium, { ...options, removing: true }), { type: 'cancel-removal' });
      assert.deepEqual(rules.cardAction(premium, { ...options, remainingRerolls: 0 }), { type: 'pause', noEligibleCards: true });
      assert.deepEqual(rules.cardAction(premium, { ...options, skillChest: true }), { type: 'pause', noEligibleCards: true });
      assert.equal(rules.chooseCard(premium, true, false, false, plan, ['未列新品階']), null);
      const unrevealed = { ...premium[0], tag: '', hiddenTag: true };
      assert.equal(rules.cardAction([unrevealed, ordinary], options).card, ordinary, job);
    }
    const unrestricted = state({ job, plan: rules.skillPlan(job, { skills: [], removeSkills: [] }) });
    assert.equal(rules.cardAction([ordinary, premium[0]], unrestricted).card, premium[0], job);
    assert.equal(rules.cardAction([ordinary, premium[0]], { ...unrestricted, skillChest: true }).card, premium[0], job);
  }
});

test('既有瞬步炸彈略過各品階的致命暗殺與待抽，自訂配法仍可選取', () => {
  const job = '暗影神偷';
  const plan = rules.skillPlan(job, savedStepBombPlan);
  const bomb = card('楓幣炸彈', '藍色強化');
  const options = state({ job, plan, pendingOpeners: [], pendingTalents: ['致命暗殺'], hasReroll: true });
  const assassination = tag => ({ ...card('致命暗殺', tag, '冷卻時間 -8%'), level: 'Lv. 4 → 5' });
  for (const tag of ['綠色強化', '藍色強化', '紫色強化', '金色強化', '紅色強化']) {
    const forbidden = assassination(tag);
    assert.equal(rules.cardAction([forbidden, bomb], options).card, bomb, tag);
    assert.equal(rules.cardAction([forbidden, bomb], { ...options, skillChest: true }).card, bomb, tag);
  }
  assert.equal(rules.cardAction([talent('致命暗殺'), bomb], options).card, bomb);
  assert.deepEqual(rules.cardAction([assassination('綠色強化')], options), { type: 'reroll' });
  assert.deepEqual(rules.cardAction([assassination('綠色強化')], { ...options, removing: true }), { type: 'cancel-removal' });
  const randomFallback = { ...card('合法加點', '綠色強化'), level: 'Lv. 3 → 4' };
  assert.equal(rules.cardAction([randomFallback], options).card, randomFallback);
  assert.equal(rules.cardAction([assassination('紫色強化'), bomb], {
    ...options, opening: true, openingFallback: true, remainingRerolls: 0,
  }).card, bomb);

  const custom = rules.skillPlan(job, { ...plan, skills: [...plan.skills, '致命暗殺'] });
  assert.equal(rules.cardAction([assassination('紅色強化'), bomb], { ...options, plan: custom }).card.name, '致命暗殺');
  assert.equal(rules.cardAction([assassination('綠色強化'), bomb], { ...options, job: '影武者' }).card.name, '致命暗殺');
});

test('開場缺技能 1 時只移除列名的技能，仍有移除次數也能重抽', () => {
  const plan = rules.skillPlan('火毒', { opening: '火流星', secondOpening: '火焰之箭', removeSkills: ['毒霧'] });
  const start = state({ opening: true, plan, remainingRemovals: 2, remainingRerolls: 2 });
  const hand = [card('火焰之箭'), card('其他技能')];
  assert.deepEqual(rules.cardAction(hand, start), { type: 'reroll' });
  assert.deepEqual(rules.cardAction([card('其他技能')], start), { type: 'reroll' });
  assert.deepEqual(rules.cardAction([...hand, card('毒霧')], start), { type: 'open-removal' });
  assert.deepEqual(rules.cardAction(hand, { ...start, removing: true }), { type: 'cancel-removal' });
  for (const remainingRerolls of [null, NaN, 2]) {
    assert.equal(rules.cardAction(hand, { ...start, remainingRerolls, canReroll: false }).type, 'pause');
  }
});

test('開場僅移除可點擊的指定技能，紅橙及非清單牌不會搶過移除或觸發隨機移除', () => {
  const plan = rules.skillPlan('暗影神偷', { opening: '迴旋斬', secondOpening: '致命暗殺',
    skills: ['優先技能'], removeSkills: ['楓葉炸彈', '落葉斬', '致命暗殺', '優先技能'] });
  const open = state({ opening: true, openingFallback: true, hasRemove: true, hasReroll: true, plan });
  const listed = card('楓幣炸彈', '紅色強化');
  const next = card('落葉斬', '橙色強化');
  const red = card('其他技能', '紅色強化');
  const first = card('迴旋斬');
  const protectedSkill = card('致命暗殺');
  const unavailable = { ...listed, enabled: false };
  const item = { ...listed, tag: '道具' };
  assert.deepEqual(rules.cardAction([first, red, next, listed], open), { type: 'open-removal' });
  assert.equal(rules.cardAction([first, red, next, listed], { ...open, removing: true }).card, listed);
  assert.equal(rules.cardAction([red, unavailable, next], { ...open, removing: true }).card, next);
  assert.equal(rules.cardAction([first, red, unavailable, item, protectedSkill], open).card.name, first.name);
  assert.deepEqual(rules.cardAction([red, unavailable, item, protectedSkill], open), { type: 'reroll' });
  assert.deepEqual(rules.cardAction([red, unavailable, item, protectedSkill], { ...open, removing: true }), { type: 'cancel-removal' });
  assert.deepEqual(rules.cardAction([red], { ...open, removing: true, plan: rules.skillPlan('英雄') }), { type: 'cancel-removal' });
});

test('確認重抽為零才改拿起手技能 2，升級繼續找 1，再恢復原順位', () => {
  const plan = rules.skillPlan('暗影神偷', { ...rules.profile, secondOpening: '致命暗殺' });
  const first = card('迴旋斬');
  const second = card('致命暗殺');
  const normal = card('輪斬流派', '紅色強化');
  const exhausted = state({ opening: true, plan, pendingOpeners: rules.openingSkills(plan), remainingRerolls: 0, canReroll: false });
  assert.equal(rules.cardAction([second, normal], exhausted).card.name, second.name);
  assert.equal(rules.cardAction([second, normal, first], exhausted).card.name, first.name);
  assert.deepEqual(rules.cardAction([normal], exhausted), { type: 'pause', awaitingOpeners: true });
  const levelUp = state({ plan, pendingOpeners: [first.name], remainingRemovals: 0 });
  assert.equal(rules.cardAction([normal, second, first, card('落葉斬')], levelUp).card.name, first.name);
  assert.equal(rules.cardAction([normal, second, first], { ...levelUp, pendingOpeners: [] }).card.name, normal.name);
  const onlySecond = rules.skillPlan('暗影神偷', { ...plan, opening: '' });
  assert.equal(rules.cardAction([second], state({ opening: true, plan: onlySecond })).card.name, second.name);
});

test('原生開場依一至四順位補位，一般升級只補尚未學習且本手可選的技能', () => {
  const plan = rules.skillPlan('暗影神偷', { opening: '迴旋斬', secondOpening: '致命暗殺',
    thirdOpening: '瞬步連擊', fourthOpening: '楓幣炸彈', skills: ['正常加點'] });
  const open = state({ opening: true, openingFallback: true, plan, hasReroll: true, remainingRemovals: 0 });
  const first = card('迴旋斬');
  const second = card('致命暗殺');
  const third = card('舜步連擊');
  const fourth = card('楓葉炸彈');
  const priority = card('正常加點', '', '', 4);
  const hand = [priority, fourth, third, second, first];
  assert.equal(rules.cardAction(hand, open).card.name, first.name);
  assert.equal(rules.cardAction(hand.slice(0, 4), open).type, 'reroll');
  const exhausted = { ...open, remainingRerolls: 0 };
  for (const opener of [second, third, fourth]) {
    const available = hand.slice(0, hand.indexOf(opener) + 1);
    assert.equal(rules.cardAction(available, exhausted).card.name, rules.skillName(opener.name));
  }
  assert.equal(rules.cardAction([priority], exhausted).card.name, priority.name);
  assert.equal(rules.cardAction([priority, { ...fourth, tag: '道具' }], exhausted).card.name, priority.name);
  assert.equal(rules.cardAction([priority, { ...third, enabled: false }, fourth], exhausted).card.name, fourth.name);
  assert.equal(rules.cardAction([priority, fourth, third], { ...open, hasReroll: false, remainingRerolls: NaN }).card.name, '瞬步連擊');

  const level = state({ plan, upgrade: true, pendingOpeners: ['瞬步連擊', '楓幣炸彈'] });
  const normalUpgrade = { ...priority, level: 'Lv. 3 → 4' };
  const newThird = { ...third, tag: '新技能', level: 'Lv. 1' };
  const newFourth = { ...fourth, tag: '新技能', level: 'Lv. 1' };
  const oldThird = { ...newThird, tag: '已啟用・升級', level: 'Lv. 1 → 2' };
  assert.equal(rules.cardAction([normalUpgrade, newFourth, newThird], level).card, newThird);
  assert.equal(rules.cardAction([normalUpgrade, newFourth, oldThird], level).card, newFourth);
  assert.equal(rules.cardAction([normalUpgrade, newFourth, newThird], { ...level, pendingOpeners: ['楓幣炸彈'] }).card, newFourth);
  assert.equal(rules.cardAction([normalUpgrade, newFourth, newThird], { ...level, pendingOpeners: [] }).card, normalUpgrade);
  assert.equal(rules.cardAction([{ ...newThird, tier: 1 }, normalUpgrade], { ...level, skillChest: true }).card, normalUpgrade);
});

test('沒有設定舊備選時，未列入清單的低階技能按既有換牌與等待規則處理', () => {
  const candidates = [card('楓幣炸彈'), card('瞬步連擊'), card('致命暗殺')];
  const exhausted = state({ canRemove: false, canReroll: false, remainingRemovals: 0, remainingRerolls: 0 });
  assert.equal(rules.cardAction(candidates, state()).type, 'open-removal');
  assert.equal(rules.cardAction(candidates, state({ canRemove: false, remainingRemovals: 0 })).type, 'reroll');
  assert.equal(rules.cardAction(candidates, exhausted).type, 'pause');
  assert.equal(rules.cardAction([...candidates, card('輪斬流派')], exhausted).card?.name, '輪斬流派');
  assert.equal(rules.chooseRemoval([card('瞬步連擊'), card('致命暗殺')]), null);
  assert.equal(rules.cardAction([card('致命暗殺')], exhausted).type, 'pause');
  assert.equal(rules.cardAction([card('瞬步連擊')], { ...exhausted, itemsOnly: true }).type, 'pause');
});

test('換牌次數仍有剩餘或讀不到時，維持等待且不搶低階技能', () => {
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

test('水世界辨識普通與最終海怒斯，倒數、擊殺和其他首領不算血條名稱', () => {
  const final = '最終 BOSS・海怒斯　Lv.145';
  const regular = 'BOSS・海怒斯　Lv.135';
  assert.equal(rules.aquaBossPhase(final), 'final');
  assert.equal(rules.aquaBossPhase(regular), 'prerequisite');
  assert.equal(rules.aquaBossPhase(''), null);
  assert.equal(rules.aquaBossPhase('BOSS・其他首領　Lv.135'), null);
  assert.equal(rules.aquaBossPhase('最終 BOSS：海怒斯 0:05 後出現'), null);
  assert.equal(rules.aquaBossPhase('最終 BOSS・海怒斯　Lv.145 已被擊倒'), null);
});

test('水世界按不同像素比辨認固定首領點，略過分身、普通怪與紅環', () => {
  const work = {};
  for (const ratio of [1, 1.25, 2]) {
    const width = 132 * ratio;
    const height = 104 * ratio;
    const data = new Uint8ClampedArray(width * height * 4);
    const image = { width, height, data };
    // 132×104 CSS px 的公開畫面座標，獨立於產品的小地圖投影。
    const final = [20.8, 86.9];
    const east = [94.7, 67.0];
    const player = [64.7, 39.1];
    const loot = [69.2, 63.4];
    const disk = ([cx, cy], radius, rgb, inner = 0) => {
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const r = Math.hypot((x + 0.5) / ratio - cx, (y + 0.5) / ratio - cy);
          if (r <= radius && r >= inner) data.set([...rgb, 255], (y * width + x) * 4);
        }
      }
    };
    const drawBoss = (point, radius = 4) => {
      disk(point, radius + 0.6, [15, 15, 15]);
      disk(point, radius - 0.6, [255, 59, 59]);
    };
    disk(player, 2.4, [255, 255, 255]);
    disk(loot, 7, [255, 59, 59], 5.4);
    disk(final, 4.5, [255, 59, 59], 3.3);
    for (const [x, y] of [[20, 86], [21, 87], [19, 87], [20, 88]]) disk([x, y], 1.5, [255, 74, 74]);
    drawBoss([37.8, 85.9]);
    drawBoss(east, 4.7);
    const read = phase => rules.analyzeMinimap(image, null, ratio, false, phase, work);
    assert.equal(read('final').boss, null);
    assert.equal(read(null).boss, null);
    assert.ok(read(null).loot.some(point => Math.hypot(point.x * 132 - loot[0], point.y * 104 - loot[1]) < 1));
    assert.ok(read('prerequisite').boss);
    assert.equal(read('prerequisite').finalBoss, null);
    disk(final, 6, [0, 0, 0, 0]);
    drawBoss(final, 3.2);
    const result = read('final');
    assert.ok(result.boss, `DPR ${ratio}`);
    assert.ok(result.player);
    assert.ok(Math.abs(result.boss.x * 132 - final[0]) < 0.75);
    assert.ok(Math.abs(result.boss.y * 104 - final[1]) < 0.75);
    assert.ok(result.loot.every(point => rules.distance(point, result.boss) > 0.025));
    const both = read('prerequisite');
    assert.ok(both.boss);
    assert.deepEqual(both.finalBoss, result.boss);
  }
});

test('水世界不能從水之都直穿海岸，並可由三個方向通過狹道抵達兩個王位', () => {
  const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  for (const [x, y, phase] of [[320, 186, 'final'], [520, 234, 'final'], [124, 252, 'final'],
    [128, 88, 'final'], [505, 84, 'final'], [320, 186, 'prerequisite'], [462, 318, 'final']]) {
    let position = { x, y };
    const goal = rules.aquaBossPositions[phase];
    if (x === 320 && phase === 'final') assert.equal(rules.aquaPassage(position, goal), false);
    for (let tick = 0; tick < 450 && rules.distance(position, goal) > rules.aquaAttackRadius; tick += 1) {
      const waypoint = rules.aquaBossWaypoint(position, phase);
      const keys = rules.aquaBossMovement(position, waypoint);
      assert.ok(keys.length, `無走位 ${x}, ${y} 到 ${JSON.stringify(position)}`);
      const [dx, dy] = keys.map(key => directions[key]).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      const step = 2.6 / Math.hypot(dx, dy);
      const next = { x: position.x + dx * step, y: position.y + dy * step };
      assert.ok(rules.aquaPassage(position, next, 0));
      position = next;
    }
    assert.ok(rules.distance(position, goal) <= rules.aquaAttackRadius, `未抵達 ${x}, ${y} ${phase}`);
  }
});

test('多個龍蛋巢在不同像素比都不算掉落，旁邊的真寶箱仍保留', () => {
  const work = {};
  for (const pixelRatio of [1, 1.5, 2]) {
    const width = 168 * pixelRatio;
    const height = 132 * pixelRatio;
    const data = new Uint8ClampedArray(width * height * 4);
    const y0 = 66 * pixelRatio;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const radiusAt = center => Math.hypot(x + 0.5 - center * pixelRatio, y + 0.5 - y0) / pixelRatio;
        const radius = Math.min(radiusAt(44), radiusAt(101));
        const goldRadius = radiusAt(118);
        const color = radiusAt(101) < 3 ? [255, 255, 255, 255]
          : radius >= 5.8 && radius <= 7.4 ? [255, 180, 60, 255] : radius < 6.6 ? [12, 16, 24, 217]
            : radius >= 8.7 && radius <= 10.1 ? [255, 180, 60, 140]
              : goldRadius >= 3.85 && goldRadius <= 6.15 ? [255, 208, 75, 255] : null;
        if (color) data.set(color, (y * width + x) * 4);
      }
    }
    const read = excludeNest => rules.analyzeMinimap({ width, height, data }, null, pixelRatio, excludeNest, undefined, work);
    const { player, loot } = read(true);
    assert.ok(Math.abs(player.x * 168 - 101) < 1);
    assert.equal(loot.length, 1, `DPR ${pixelRatio}`);
    assert.ok(Math.abs(loot[0].x * 168 - 118) < 1);
    if (pixelRatio === 2) assert.equal(read(false).loot.length, 3);
  }
});

test('避險方向會出圈、避開正前方預警、尊重場地邊界並保持選過的安全側', () => {
  const inside = (x, y) => x >= -38 && x <= 12 && Math.abs(y) < 27;
  assert.deepEqual(rules.avoidWarning(inside, () => true, []), ['ArrowRight']);
  assert.deepEqual(rules.avoidWarning(inside, x => x <= 0, []), ['ArrowUp']);
  const ahead = (x, y) => x >= 12 && x <= 80 && Math.abs(y) < 16;
  assert.deepEqual(rules.avoidWarning(ahead, () => true, ['ArrowRight'], ['ArrowDown']), ['ArrowDown']);
  assert.equal(rules.avoidWarning(ahead, () => true, ['ArrowDown']), null);
  const furtherAhead = (x, y) => x >= 62 && x <= 112 && Math.abs(y) < 25;
  assert.equal(rules.avoidWarning(furtherAhead, () => true, ['ArrowRight']), null);
  assert.deepEqual(rules.avoidWarning(furtherAhead, () => true, ['ArrowRight'], [], '', 96), ['ArrowRight', 'ArrowUp']);
  assert.deepEqual(rules.avoidWarning(() => true, () => true, []), []);
});

test('大片紅區會搜尋到可視邊界，只有連續安全的出口才移動', () => {
  const visible = (x, y) => Math.abs(x) < 330 && Math.abs(y) < 275;
  assert.deepEqual(rules.avoidWarning(x => x < 265, visible, []), ['ArrowRight']);
  assert.deepEqual(rules.avoidWarning(x => x < 265 || x >= 271, visible, []), []);
  assert.deepEqual(rules.avoidWarning(() => true, visible, []), []);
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

test('時間神殿世界點對應官方小地圖留白並隨畫布縮放', () => {
  const projection = rules.templeProjection(132, 104, 1);
  const start = projection.toMinimap({ x: 0, y: 0 });
  const corner = projection.toMinimap({ x: 600, y: -1496 });
  assert.ok(Math.abs(start.x * 132 - 48.293) < 0.01);
  assert.ok(Math.abs(start.y * 104 - 93.016) < 0.01);
  assert.ok(Math.abs(corner.x * 132 - 57.354) < 0.01);
  assert.ok(Math.abs(corner.y * 104 - 70.424) < 0.01);
  const scaled = rules.templeProjection(368, 288, 2);
  const point = scaled.toWorld(scaled.toMinimap({ x: 600, y: -1496 }));
  assert.ok(rules.distance(point, { x: 600, y: -1496 }) < 1e-6);
  assert.equal(rules.templeProjection(12, 12, 1), null);
});

test('回憶之路起步向北並逐步向東修正，超出北行走廊時可判別', () => {
  assert.deepEqual(rules.templeOpeningMovement({ x: 0, y: 0 }, 1), ['ArrowUp']);
  assert.deepEqual(rules.templeOpeningMovement({ x: 140, y: -550 }, 1), ['ArrowRight', 'ArrowUp']);
  assert.deepEqual(rules.templeOpeningMovement({ x: 420, y: -1060 }, 2), ['ArrowUp']);
  assert.deepEqual(rules.templeOpeningMovement({ x: 600, y: -1496 }, 2), []);
  assert.equal(rules.templeOpeningPassage({ x: 0, y: -1300 }), false);
  assert.equal(rules.templeOpeningPassage({ x: 570, y: -1420 }), true);
});

function bulkPreview(ids, indexes = [], options = {}) {
  const element = (text, attributes = {}, classes = []) => ({
    innerText: text,
    disabled: false,
    classList: Object.assign([...classes], { contains: name => classes.includes(name) }),
    getAttribute: name => attributes[name] ?? null,
  });
  const filters = ['綠', '藍', '紫', '金', '紅'].map((name, i) =>
    element(name, { 'data-tier': String(i), 'aria-pressed': String(i <= (options.ceiling ?? 1)) }));
  const scopes = new Map([
    ['button[data-job="all"]', element('全部', {}, ['on'])],
    ['button[data-lv="all"]', element('不限', {}, ['on'])],
    ['button[data-lo="all"]', element('不限', {}, ['on'])],
    ['button[data-act="aff"]', element('保留有詞條的裝備', { 'aria-checked': 'false' })],
    ['button.ok[data-act="ok"]', element(options.armed ? '再按一次確定' : '賣出 2 件', {}, options.armed ? ['arm'] : [])],
    ['.u2b-sum .c b', element('2')],
  ]);
  return {
    querySelector: selector => scopes.get(selector),
    querySelectorAll: selector => selector === 'button[data-tier]' ? filters
      : selector === 'button.u2b-slot' ? ids.map((id, i) => element('',
        { 'data-ix': indexes[i] ?? String(i), 'data-uid': options.uids?.[i] ?? `uid-${i}` },
        [`u2-t${id}`, ...(options.flags?.[i] ?? [])])) : [],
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
  for (const indexes of [['7', '9'], ['7', '10'], ['7', '7'], ['7', '99'], ['7', 'bad']]) {
    assert.equal(merchant.planBulk(bulkPreview([0, 1], indexes), checked).type, 'stop');
  }
  assert.equal(merchant.planBulk(bulkPreview([1, 1], ['7', '8']), checked).type, 'stop');
});

test('高品階兩段確認讀獨立摘要與逐件 UID，已保留和不明索引會停止', () => {
  const checked = new Map([['7', { tier: '1' }], ['8', { tier: '3' }]]);
  const plan = options => merchant.planBulk(bulkPreview([1, 3], ['7', '8'], { ceiling: 3, ...options }), checked, 'gold');
  const initial = plan();
  assert.equal(initial.type, 'arm');
  assert.equal(plan({ armed: true }).signature, initial.signature);
  assert.notEqual(plan({ armed: true, uids: ['new', 'uid-1'] }).signature, initial.signature);
  assert.equal(plan({ flags: [['kept'], ['out']] }).type, 'stop');
  assert.equal(plan({ uids: ['same', 'same'] }).type, 'stop');
});

test('未知或非字串的出售品階不會擴大販售範圍', () => {
  for (const value of [undefined, null, 3, 'red', ['gold'], { ceiling: 'gold' }]) {
    assert.equal(merchant.saleCeiling(value), 'blue');
    assert.equal(merchant.requiresRingAudit({ saleCeiling: value, reboot: false }), false);
  }
  assert.equal(merchant.requiresRingAudit({ saleCeiling: 'blue', reboot: true }), true);
});
