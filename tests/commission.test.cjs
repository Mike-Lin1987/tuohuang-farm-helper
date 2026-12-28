const test = require('node:test');
const assert = require('node:assert/strict');
const commission = require('../chrome-extension/commission.js');
const merchant = require('../chrome-extension/merchant.js');

test('新版委託只接受明確模式，委託販售依上限決定是否鎖戒', () => {
  assert.equal(commission.commissionMode('camp-confirmed-v062'), commission.campMode);
  for (const value of [true, false, 'true', ['camp-confirmed-v062'], null, undefined]) {
    assert.equal(commission.commissionMode(value), 'off');
  }
  assert.equal(merchant.requiresRingAudit({ reboot: false, saleCeiling: 'blue' }, true), false);
  assert.equal(merchant.requiresRingAudit({ reboot: false, saleCeiling: 'purple' }, true), true);
  assert.equal(merchant.requiresRingAudit({ reboot: false, saleCeiling: 'gold' }, true), true);
});

function element({ classes = '', text = '', id, nodes = {}, src, attributes = {} } = {}) {
  const names = classes.split(' ').filter(Boolean);
  return {
    className: classes,
    classList: Object.assign(names, { contains: name => names.includes(name) }),
    textContent: text,
    dataset: { c: String(id) },
    getAttribute: name => name === 'src' ? src : attributes[name] ?? null,
    querySelector: selector => nodes[selector]?.[0] ?? null,
    querySelectorAll: selector => nodes[selector] ?? [],
  };
}

function card(id, { name = '測試委託', kind = 'item', lit, tier, hidden, count, ready = tier != null,
  selected, armed, locked, action = armed ? '再點一次' : '上交', src = '/item.png' } = {}) {
  const nodes = {};
  if (!hidden) nodes[':scope > b'] = [element({ text: name })];
  if (lit) nodes['.stp'] = [element({ text: '★' })];
  if (count) nodes[':scope > em.cn'] = [element({ text: count })];
  if (tier != null) {
    nodes[':scope > .art > span.u2q-own'] = [element({ classes: `u2q-own u2-tier u2-t${tier}`,
      nodes: { ':scope > img': [element({ src })], '.lk': locked ? [element()] : [] } })];
  }
  if (ready) nodes[':scope > .act.go'] = [element({ classes: armed ? 'act go arm' : 'act go', text: action })];
  return element({ id, nodes, classes: ['u2q-cell', hidden ? 'hid' : `k-${kind}`, lit ? 'lit' : '', ready ? 'rdy' : '',
    selected ? 'sel' : ''].join(' ') });
}

function choice(uid, index, tier, { on, src = '/item.png', affixed } = {}) {
  return element({ classes: `u2s-slot u2q-own u2-tier u2-t${tier}${on ? ' on' : ''}`,
    attributes: { 'data-pick': uid, 'data-tip': `pk:${index}` }, nodes: {
      ':scope > img': [element({ src })], ':scope > u': affixed ? [element()] : [],
    } });
}

function board(overrides = {}, count = 9, choices = []) {
  const cards = Array.from({ length: count }, (_, id) => overrides[id] ?? card(id, id < 5 ? { lit: true } : { hidden: true }));
  const view = element({ nodes: {
    '.u2q-board .u2q-cells': [element({ nodes: { ':scope > button.u2q-cell': cards } })],
    'button.u2s-x[data-act="x"][aria-label="關閉"]': [element()],
    '.u2q-board > header > .u2q-bar.pk': choices.length ? [element({ nodes: {
      ':scope > em': [element({ text: '交哪一件' })], ':scope > button': choices,
    } })] : [],
    'button[data-pick]': choices,
  } });
  return { type: 'commission', board: commission.readBoard(view) };
}

function settle(state, screen, firstAt) {
  assert.equal(commission.next(state, screen, firstAt).type, 'wait');
  return commission.next(state, screen, firstAt + 200);
}

function startBoard() {
  const state = commission.begin(0);
  const entry = { type: 'camp', commissionEntry: element() };
  assert.equal(settle(state, entry, 0).type, 'open');
  commission.move(state, 'board', 200);
  return state;
}

function observeEmptyBoard(state, screen) {
  assert.equal(settle(state, screen, 300).type, 'wait');
  return commission.next(state, screen, 8200);
}

function arm(state, screen, at) {
  const select = settle(state, screen, at);
  assert.equal(select.type, 'select');
  state.target = select.target;
  commission.move(state, select.stage, at + 200);
  return select;
}

test('委託板必須完整識別九格，合法隱藏格與已蓋章格可一起讀取', () => {
  assert.equal(board({}, 8).board, null);
  assert.equal(board({}, 10).board, null);
  assert.equal(board({ 6: card(5) }).board, null);
  assert.equal(board({ 5: card(5, { tier: 1, action: '未知' }) }).board, null);
  assert.equal(board().board.completed.length, 5);
  assert.deepEqual(settle(startBoard(), board(), 300).progress, { completed: 5, delivered: 0 });
});

test('只選單件綠藍紫裝，保留金紅裝、卷軸、活動資金、多件格與 Reboot 戒指', () => {
  const excluded = {
    0: card(0, { name: '已上鎖的金裝' }), 1: card(1, { name: '活動資金', kind: 'gold', ready: true }),
    2: card(2, { name: '卷軸', ready: true }), 3: card(3, { tier: 1, name: 'Reboot海賊之戒' }),
    4: card(4, { tier: 0, count: '2/2' }), 5: card(5, { name: '已鎖裝備' }), 8: card(8, { tier: 4 }),
  };
  assert.equal(observeEmptyBoard(startBoard(), board(excluded)).type, 'close');
  const eligible = { ...excluded, 6: card(6, { tier: 2, name: '月靈戟' }), 7: card(7, { tier: 1 }) };
  assert.equal(settle(startBoard(), board(eligible), 300).target.id, '6');
  const unlocked = board({ 5: card(5, { tier: 1 }) });
  const locked = board({ 5: card(5, { tier: 1, locked: true }) });
  assert.notEqual(locked.board.key, unlocked.board.key);
  assert.equal(observeEmptyBoard(startBoard(), locked).type, 'close');
});

test('同名款式按最低品階選擇，明確釘住 UID，重新排序與同名換圖不會誤判', () => {
  const state = startBoard();
  arm(state, board({ 5: card(5, { tier: 3, src: '/gold.png' }) }), 300);
  const gold = choice('gold', 256, 3, { on: true, src: '/gold.png' });
  const affixed = choice('affixed', 7, 0, { affixed: true });
  const green = choice('green', 299, 0, { src: '/variant.png' });
  const blue = choice('blue', 8, 1);
  const selected = board({ 5: card(5, { tier: 3, src: '/gold.png', selected: true, armed: true }) }, 9,
    [gold, blue, affixed, green]);
  const pick = settle(state, selected, 600);
  assert.equal(pick.type, 'pick');
  assert.equal(pick.button, green);
  state.target = pick.target;
  commission.move(state, pick.stage, 800);

  const after = board({ 5: card(5, { tier: 0, src: '/variant.png', selected: true, armed: true }) }, 9, [
    choice('green', 299, 0, { on: true, src: '/variant.png' }),
    choice('gold', 256, 3, { src: '/gold.png' }), blue, affixed,
  ]);
  assert.equal(commission.next(state, after, 840).type, 'wait');
  assert.equal(commission.next(state, after, 1150).type, 'wait');
  assert.equal(commission.next(state, after, 1151).type, 'submit');

  for (const options of [
    [choice('replaced', 299, 0, { on: true, src: '/variant.png' }), choice('gold', 256, 3, { src: '/gold.png' }), blue, affixed],
    [choice('green', 299, 0, { src: '/variant.png' }), choice('gold', 256, 3, { src: '/gold.png' }),
      blue, choice('affixed', 7, 0, { on: true, affixed: true, src: '/variant.png' })],
  ]) {
    const changed = board({ 5: card(5, { tier: 0, src: '/variant.png', selected: true, armed: true }) }, 9, options);
    assert.equal(settle(state, changed, 1160).type, 'stop');
  }
});

test('首點金裝只用來查候選，沒有可交裝備時安全略過；最低階只有詞條時停在委託', () => {
  const state = startBoard();
  arm(state, board({ 5: card(5, { tier: 3 }) }), 300);
  const inspected = card(5, { tier: 3, selected: true, armed: true });
  assert.equal(settle(state, board({ 5: inspected }), 600).type, 'wait');
  const following = settle(state, board({ 5: inspected, 6: card(6, { tier: 2 }) }), 6600);
  assert.equal(following.type, 'select');
  assert.equal(following.target.id, '6');

  const affixed = startBoard();
  arm(affixed, board({ 5: card(5, { tier: 2 }) }), 300);
  const list = board({ 5: card(5, { tier: 2, selected: true, armed: true }) }, 9,
    [choice('purple', 4, 2, { on: true }), choice('green', 5, 0, { affixed: true })]);
  assert.match(settle(affixed, list, 600).message, /有詞條/u);
});

test('手動預選、同時選中兩格和不完整的選擇列都無法進入提交', () => {
  const active = card(5, { tier: 0, selected: true, armed: true });
  assert.equal(settle(startBoard(), board({ 5: card(5, { selected: true }) }), 300).type, 'stop');
  assert.equal(board({ 5: active, 6: card(6, { tier: 3, selected: true, armed: true }) }).board, null);
  assert.equal(board({ 5: active }, 9, [choice('green', 5, 0, { on: true })]).board, null);
  assert.equal(board({ 5: active }, 9, [choice('same', 5, 0, { on: true }), choice('same', 6, 1)]).board, null);
  assert.equal(board({ 5: active }, 9, [choice('green', 5, 0), choice('blue', 6, 1)]).board, null);
  assert.equal(board({ 5: active }, 9, [choice('green', 299, 0, { on: true }), choice('blue', 300, 1)]).board, null);
  const nine = Array.from({ length: 9 }, (_, index) => choice(`gear-${index}`, index, index === 0 ? 0 : 1, { on: index === 0 }));
  assert.equal(board({ 5: active }, 9, nine).board.choices.length, 9);
  assert.equal(board({ 5: active }, 9, [...nine, choice('gear-9', 9, 2)]).board, null);
});

test('已見選擇列即不可退回單件，點選 UID 後要收到重新渲染才可提交', () => {
  const state = startBoard();
  const initial = board({ 5: card(5, { tier: 0 }) });
  const active = card(5, { tier: 0, selected: true, armed: true });
  const green = choice('green', 299, 0, { on: true });
  const blue = choice('blue', 256, 1);
  const candidates = board({ 5: active }, 9, [green, blue]);
  arm(state, initial, 300);
  assert.equal(commission.next(state, candidates, 550).type, 'wait');
  assert.equal(settle(state, board({ 5: active }), 700).type, 'stop');

  const malformed = startBoard();
  arm(malformed, initial, 300);
  assert.equal(commission.next(malformed, { type: 'commission', choiceListPresent: true, board: null }, 550).type, 'wait');
  assert.equal(settle(malformed, board({ 5: active }), 700).type, 'stop');

  const reselect = startBoard();
  arm(reselect, initial, 300);
  const pick = settle(reselect, candidates, 600);
  assert.equal(pick.type, 'pick');
  reselect.target = pick.target;
  commission.move(reselect, pick.stage, 800);
  assert.equal(commission.next(reselect, candidates, 850).type, 'wait');
  assert.equal(commission.next(reselect, candidates, 1200).type, 'wait');
  const redrawn = board({ 5: active }, 9, [choice('green', 299, 0, { on: true }), blue]);
  assert.equal(commission.next(reselect, redrawn, 1201).type, 'submit');
});

test('相同品階與圖示的兩件裝備仍以 UID 確認切換，可接受原按鈕更新選中狀態', () => {
  const state = startBoard();
  const active = card(5, { tier: 0, selected: true, armed: true });
  arm(state, board({ 5: card(5, { tier: 0 }) }), 300);
  const chosen = choice('target', 299, 0);
  const previous = choice('previous', 256, 0, { on: true });
  const pick = settle(state, board({ 5: active }, 9, [chosen, previous]), 600);
  assert.equal(pick.type, 'pick');
  assert.equal(pick.button, chosen);
  state.target = pick.target;
  commission.move(state, pick.stage, 800);

  previous.classList.pop();
  chosen.classList.push('on');
  const switched = board({ 5: active }, 9, [chosen, previous]);
  assert.equal(commission.next(state, switched, 850).type, 'wait');
  assert.equal(commission.next(state, switched, 1150).type, 'wait');
  assert.equal(commission.next(state, switched, 1151).type, 'submit');
});

test('關閉檢查時從營地直接繼續，只會關閉可辨識且無待確認操作的委託板', () => {
  const camp = { type: 'camp', commissionEntry: element() };
  assert.equal(settle(commission.begin(0, false), camp, 0).type, 'done');
  const ready = board({ 5: card(5, { tier: 0 }) });
  const closing = commission.begin(0, false);
  const close = settle(closing, ready, 0);
  assert.equal(close.type, 'close');
  assert.equal(close.button, ready.board.close);
  commission.move(closing, close.stage, 200);
  assert.equal(settle(closing, camp, 250).type, 'done');
  const armed = board({ 5: card(5, { tier: 0, selected: true, armed: true }) });
  assert.equal(commission.next(commission.begin(0, false), armed, 0).type, 'stop');
  const processing = board({ 5: card(5, { tier: 0, action: '處理中' }) });
  assert.equal(commission.next(commission.begin(0, false), processing, 0).type, 'stop');
  assert.equal(commission.next(commission.begin(0, false), { type: 'commission-confirmation' }, 0).type, 'stop');
  const unreadable = board({}, 8);
  const skipping = commission.begin(0, false);
  assert.equal(commission.next(skipping, unreadable, 0).type, 'wait');
  assert.equal(commission.next(skipping, unreadable, 8001).type, 'stop');
});

test('結算後可接續已開啟的完整委託板，已由手動預備的委託不得代送', () => {
  const purple = board({ 5: card(5, { tier: 2, name: '月靈戟', count: '1/1' }) });
  const state = commission.begin(0);
  const select = settle(state, purple, 200);
  assert.equal(select.type, 'select');
  assert.equal(select.target.name, '月靈戟');

  const armed = board({ 5: card(5, { tier: 2, name: '月靈戟', selected: true, armed: true }) });
  assert.equal(settle(commission.begin(0), armed, 200).type, 'stop');
  const malformed = board({}, 8);
  const invalid = commission.begin(0);
  assert.equal(commission.next(invalid, malformed, 200).type, 'wait');
  assert.equal(commission.next(invalid, malformed, 8001).type, 'stop');
});

test('紫裝須以相同品階、圖示與名稱二次確認，蓋章後才計入交付', () => {
  const name = '月靈戟';
  const original = board({ 5: card(5, { tier: 2, name }) });
  const changed = startBoard();
  arm(changed, original, 300);
  const changedTier = board({ 5: card(5, { tier: 1, name, selected: true, armed: true }) });
  assert.equal(settle(changed, changedTier, 900).type, 'stop');

  const state = startBoard();
  arm(state, original, 300);
  const armed = board({ 5: card(5, { tier: 2, name, selected: true, armed: true }) });
  assert.equal(settle(state, armed, 900).type, 'submit');
  commission.move(state, 'verify', 1100);
  assert.deepEqual(settle(state, board({ 5: card(5, { lit: true, name }) }), 1350).progress, {
    completed: 6, delivered: 1,
  });
});

test('超過 350ms 才提交同一個已確認候選，驗收準確蓋章後讀取下一格', () => {
  const state = startBoard();
  const green = card(5, { tier: 0 });
  const blue = card(6, { tier: 1 });
  assert.equal(arm(state, board({ 5: green, 6: blue }), 300).target.id, '5');
  const armed = board({ 5: card(5, { tier: 0, selected: true, armed: true }), 6: blue });
  assert.equal(commission.next(state, armed, 550).type, 'wait');
  assert.equal(commission.next(state, armed, 850).type, 'wait');
  const submit = commission.next(state, armed, 851);
  assert.equal(submit.type, 'submit');
  commission.move(state, submit.stage, 851);
  const acknowledged = board({ 5: card(5, { lit: true }), 6: blue });
  assert.deepEqual(settle(state, acknowledged, 900).progress, { completed: 6, delivered: 1 });
  assert.equal(settle(state, acknowledged, 1150).target.id, '6');
});

test('交付或略過金裝後仍以首次開板滿八秒才准關板', () => {
  const state = startBoard();
  arm(state, board({ 5: card(5, { tier: 0 }) }), 300);
  const armed = board({ 5: card(5, { tier: 0, selected: true, armed: true }) });
  assert.equal(settle(state, armed, 900).type, 'submit');
  commission.move(state, 'verify', 1100);
  const stamped = board({ 5: card(5, { lit: true }) });
  assert.deepEqual(settle(state, stamped, 1200).progress, { completed: 6, delivered: 1 });
  assert.equal(settle(state, stamped, 1500).type, 'wait');
  assert.equal(commission.next(state, stamped, 8200).type, 'close');

  const goldOnly = startBoard();
  arm(goldOnly, board({ 5: card(5, { tier: 3 }) }), 300);
  const untouched = board({ 5: card(5, { tier: 3, selected: true, armed: true }) });
  assert.equal(settle(goldOnly, untouched, 900).type, 'wait');
  assert.equal(commission.next(goldOnly, untouched, 8200).type, 'close');
});

test('重選須重新等超過 350ms，首擊的原始截止仍生效', () => {
  const ready = board({ 5: card(5, { tier: 1 }) });
  const confirmation = board({ 5: card(5, { tier: 1, selected: true, armed: true }) });
  const selected = startBoard();
  arm(selected, ready, 300);
  selected.confirmAt = 800;
  assert.equal(commission.next(selected, confirmation, 860).type, 'wait');
  assert.equal(commission.next(selected, confirmation, 1150).type, 'wait');
  assert.equal(commission.next(selected, confirmation, 1151).type, 'submit');

  const late = startBoard();
  arm(late, ready, 300);
  late.confirmAt = 8180;
  assert.equal(commission.next(late, confirmation, 8230).type, 'wait');
  assert.equal(commission.next(late, confirmation, 8500).type, 'wait');
  assert.equal(commission.next(late, confirmation, 8531).type, 'stop');
});

test('候選發生變化或交付後沒有蓋章時停止，既有星章亦不得回退', () => {
  const original = board({ 5: card(5, { tier: 1 }) });
  const changed = startBoard();
  arm(changed, original, 300);
  const replacement = board({ 5: card(5, { tier: 1, selected: true, armed: true, src: '/changed.png' }) });
  assert.equal(settle(changed, replacement, 900).type, 'stop');

  const lateConfirmation = startBoard();
  arm(lateConfirmation, original, 300);
  const armed = board({ 5: card(5, { tier: 1, selected: true, armed: true }) });
  assert.equal(commission.next(lateConfirmation, armed, 8300).type, 'wait');
  const late = commission.next(lateConfirmation, armed, 8501);
  assert.equal(late.type, 'stop');
  assert.match(late.message, /第 6 格「測試委託」未出現「再點一次」確認/u);

  const awaiting = startBoard();
  arm(awaiting, original, 300);
  assert.equal(settle(awaiting, armed, 900).type, 'submit');
  commission.move(awaiting, 'verify', 1100);
  assert.equal(settle(awaiting, original, 1350).type, 'wait');
  for (const screen of [original, { type: 'camp' }, board({ 5: card(5, { lit: true }) })]) {
    const unverified = commission.next(awaiting, screen, 9300);
    assert.equal(unverified.type, 'stop');
    assert.match(unverified.message, /送出第 6 格「測試委託」後無法確認蓋章/u);
  }
  assert.equal(awaiting.delivered, 0);

  const regressed = startBoard();
  arm(regressed, original, 300);
  const missingStamp = board({ 0: card(0), 5: card(5, { tier: 1, selected: true, armed: true }) });
  assert.equal(settle(regressed, missingStamp, 900).type, 'stop');
});

test('入口、板面或關板驗收逾時會停止，關板後營地穩定才可繼續', () => {
  const camp = { type: 'camp' };
  assert.equal(commission.next(commission.begin(0), camp, 8001).type, 'stop');
  assert.equal(commission.next(startBoard(), camp, 8201).type, 'stop');
  const late = startBoard();
  assert.equal(commission.next(late, board(), 8100).type, 'wait');
  assert.equal(commission.next(late, board(), 8350).type, 'stop');
  const closing = startBoard();
  const close = observeEmptyBoard(closing, board());
  assert.equal(close.type, 'close');
  commission.move(closing, close.stage, 8200);
  assert.equal(settle(closing, camp, 8300).type, 'done');
  assert.equal(commission.next(closing, board(), 16201).type, 'stop');
});

test('初次沒有可交裝備時觀察滿八秒，舊九格可在首點前更新', () => {
  const full = board(Object.fromEntries([5, 6, 7, 8].map(id => [id, card(id, { lit: true })])));
  const empty = startBoard();
  assert.equal(settle(empty, full, 300).type, 'wait');
  assert.equal(commission.next(empty, full, 8199).type, 'wait');
  assert.equal(commission.next(empty, full, 8250).type, 'close');

  const refreshing = startBoard();
  assert.equal(settle(refreshing, full, 300).type, 'wait');
  const ready = board({ 5: card(5, { tier: 1 }) });
  const choice = settle(refreshing, ready, 6800);
  assert.equal(choice.type, 'select');
  assert.deepEqual(choice.progress, { completed: 5, delivered: 0 });
});
