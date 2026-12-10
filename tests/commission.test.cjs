const test = require('node:test');
const assert = require('node:assert/strict');
const commission = require('../chrome-extension/commission.js');

function element({ classes = '', text = '', id, nodes = {}, src } = {}) {
  const names = classes.split(' ').filter(Boolean);
  return {
    className: classes,
    classList: Object.assign(names, { contains: name => names.includes(name) }),
    textContent: text,
    dataset: { c: String(id) },
    getAttribute: name => name === 'src' ? src : null,
    querySelector: selector => nodes[selector]?.[0] ?? null,
    querySelectorAll: selector => nodes[selector] ?? [],
  };
}

function card(id, { name = '測試委託', kind = 'item', lit, tier, hidden, count, ready = tier != null,
  selected, armed, action = armed ? '再點一次' : '上交', src = '/item.png' } = {}) {
  const nodes = {};
  if (!hidden) nodes[':scope > b'] = [element({ text: name })];
  if (lit) nodes['.stp'] = [element({ text: '★' })];
  if (count) nodes[':scope > em.cn'] = [element({ text: count })];
  if (tier != null) {
    nodes[':scope > .art > span.u2q-own'] = [element({ classes: `u2q-own u2-tier u2-t${tier}`,
      nodes: { ':scope > img': [element({ src })] } })];
  }
  if (ready) nodes[':scope > .act.go'] = [element({ classes: armed ? 'act go arm' : 'act go', text: action })];
  return element({ id, nodes, classes: ['u2q-cell', hidden ? 'hid' : `k-${kind}`, lit ? 'lit' : '', ready ? 'rdy' : '',
    selected ? 'sel' : ''].join(' ') });
}

function board(overrides = {}, count = 9) {
  const cards = Array.from({ length: count }, (_, id) => overrides[id] ?? card(id, id < 5 ? { lit: true } : { hidden: true }));
  const view = element({ nodes: {
    '.u2q-board .u2q-cells': [element({ nodes: { ':scope > button.u2q-cell[data-c]': cards } })],
    'button.u2s-x[data-act="x"][aria-label="關閉"]': [element()],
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

function arm(state, screen, at) {
  const select = settle(state, screen, at);
  assert.equal(select.type, 'select');
  state.target = select.target;
  commission.move(state, select.stage, at + 200);
  return select;
}

test('委託板必須完整識別九格，合法隱藏格與已蓋章格可一起讀取', () => {
  assert.equal(board({}, 8).board, null);
  assert.equal(board({ 6: card(5) }).board, null);
  assert.equal(board({ 5: card(5, { tier: 1, action: '未知' }) }).board, null);
  assert.equal(board().board.completed.length, 5);
  assert.deepEqual(settle(startBoard(), board(), 300).progress, { completed: 5, delivered: 0 });
});

test('只選單件綠藍紫裝，保留金紅裝、卷軸、活動資金、多件格與 Reboot 戒指', () => {
  const excluded = {
    0: card(0, { tier: 3 }), 1: card(1, { name: '活動資金', kind: 'gold', ready: true }),
    2: card(2, { name: '卷軸', ready: true }), 3: card(3, { tier: 1, name: 'Reboot海賊之戒' }),
    4: card(4, { tier: 0, count: '2/2' }), 5: card(5, { name: '已鎖裝備' }), 8: card(8, { tier: 4 }),
  };
  assert.equal(settle(startBoard(), board(excluded), 300).type, 'close');
  const eligible = { ...excluded, 6: card(6, { tier: 2, name: '月靈戟' }), 7: card(7, { tier: 1 }) };
  assert.equal(settle(startBoard(), board(eligible), 300).target.id, '6');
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
  assert.deepEqual(commission.next(lateConfirmation, armed, 8501), {
    type: 'stop', message: '未收到委託格的「再點一次」確認，已停止販售。',
  });

  const awaiting = startBoard();
  arm(awaiting, original, 300);
  assert.equal(settle(awaiting, armed, 900).type, 'submit');
  commission.move(awaiting, 'verify', 1100);
  assert.equal(settle(awaiting, original, 1350).type, 'wait');
  const unverified = { type: 'stop', message: '送出委託後無法確認該格已蓋章，已停止販售。' };
  assert.deepEqual(commission.next(awaiting, original, 9101), unverified);
  assert.deepEqual(commission.next(awaiting, { type: 'camp' }, 9101), unverified);
  assert.deepEqual(commission.next(awaiting, board({ 5: card(5, { lit: true }) }), 9300), unverified);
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
  const close = settle(closing, board(), 300);
  assert.equal(close.type, 'close');
  commission.move(closing, close.stage, 500);
  assert.equal(settle(closing, camp, 600).type, 'done');
  assert.equal(commission.next(closing, board(), 8501).type, 'stop');
});
