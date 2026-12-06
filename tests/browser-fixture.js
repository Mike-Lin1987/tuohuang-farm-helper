(() => {
  const hud = document.getElementById('hud');
  const windows = document.getElementById('windows');
  const modal = document.getElementById('modal');
  const events = document.getElementById('events');
  const fixtureOptions = new URLSearchParams(location.search);
  const fixtureJob = fixtureOptions.get('job') || '暗影神偷';
  const missingOpening = fixtureOptions.get('opening-missing');
  const checkPickupRange = fixtureOptions.has('pickup-range');
  const rebootCase = fixtureOptions.get('reboot');
  const quickRounds = fixtureOptions.has('quick-rounds');
  const distantLoot = checkPickupRange || fixtureOptions.has('distant-loot');
  const distantMarker = { x: 0.84, y: 0.56 };
  const { maps, difficulties } = globalThis.TuohuangRules;
  let difficulty = '普通';
  let map = maps.find(stage => stage.name === fixtureOptions.get('start-map')) ?? maps[0];
  let round = 0;
  let position;
  let chest;
  let gear;
  let magnet;
  let sawMagnet;
  let openingQuietAt;
  let spawned;
  let movedBeforeDrops;
  let crossedPatrol;
  let exceededPickupRange;
  let battle;
  let campWalkAt = 0;
  let pockets = [];
  let nextSlot = 0;
  function addItem(tier, name = `測試裝備 ${nextSlot}`, locked = false) {
    pockets.push({ index: String(nextSlot++), tier, name, locked });
  }
  for (const tier of ['0', '1', '2', '3', '4']) addItem(tier);
  if (rebootCase && rebootCase !== 'empty') {
    addItem('3', 'Reboot海賊之戒', true);
    addItem('0', 'Reboot戰士之戒');
    addItem('1', 'Reboot披風');
    addItem('0', '已收藏的綠裝', true);
  }
  const keys = new Set();
  const rewardPool = [
    [['護身符', '', '攻擊力加成 +10%'], ['掉寶護符', '', '裝備掉寶率 +8%'], ['汽水', '', '冷卻時間 −6%（整局有效）']],
    [['炒泡麵', '', '撿取範圍 +30%（整局有效）'], ['攻擊藥丸', '', '攻擊力加成 +10%（整局有效）'], ['汽水', '', '冷卻時間 −6%（整局有效）']],
    [['炒泡麵', '', '撿取範圍 +30%'], ['攻擊藥丸', '', '攻擊加成 +10%']],
    [['炒泡麵', '', '撿取範圍 +30%'], ['加長', '', '冷卻時間 +6%']],
  ];
  const record = line => { events.textContent += `${line}\n`; };
  const node = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls ?? '' });
  const button = (label, action, cls = '') => {
    const control = node('button', label, cls);
    control.addEventListener('click', action);
    return control;
  };

  function camp() {
    document.querySelector('.u2-scr-result')?.remove();
    document.querySelector('.u2-scr-shop')?.remove();
    windows.replaceChildren();
    modal.replaceChildren();
    campWalkAt = 0;
    hud.replaceChildren(node('span', fixtureJob), button('出發拓荒', () => chooseMap()), button('天賦', showTalent), button('角色', showCharacter));
  }

  function showCharacter() {
    record('檢查角色背包');
    const panel = node('div', '', 'u2-root u2-scr-char');
    panel.setAttribute('aria-label', '角色');
    panel.setAttribute('role', 'dialog');
    let page = 'stats';
    let sub = 'consumable';
    let all = false;
    let selected;
    function drawCharacter() {
      const header = node('header', '', 'u2-top');
      const close = button('返回', () => panel.remove());
      close.setAttribute('data-act', 'close');
      close.setAttribute('aria-label', '返回');
      const tabs = node('div', '', 'u2c-tabs');
      tabs.append(button('背包', () => { page = 'bag'; drawCharacter(); }));
      header.append(close, tabs);
      panel.replaceChildren(header);
      if (page !== 'bag') return;
      const tabsGear = node('div', '', 'u2c-sub');
      const gearTab = button('裝備', () => { sub = 'equip'; drawCharacter(); }, sub === 'equip' ? 'on' : '');
      gearTab.setAttribute('data-sub', 'equip');
      tabsGear.append(gearTab);
      panel.append(tabsGear);
      if (sub !== 'equip') return;
      const filter = button('全部', () => { all = true; drawCharacter(); });
      const grid = node('div', '', 'u2c-bag');
      grid.setAttribute('data-keep', 'bag');
      const items = new Map(pockets.map(item => [item.index, item]));
      for (let index = 0; index < (all ? 240 : 1); index += 1) {
        const item = items.get(String(index));
        const classes = ['u2c-cell'];
        if (item) classes.push('u2-tier', `u2-t${item.tier}`);
        if (item === selected && item) classes.push('sel');
        const slot = button('', () => { selected = item; drawCharacter(); }, classes.join(' '));
        slot.setAttribute('data-index', String(index));
        if (item) slot.setAttribute('aria-label', item.name);
        if (item?.locked) {
          const lockIcon = node('span', '', 'lk');
          lockIcon.title = '已上鎖';
          slot.append(lockIcon);
        }
        grid.append(slot);
      }
      panel.append(filter, grid, node('p', `已使用 ${pockets.length} / 240 格`));
      if (!selected) return;
      const detail = node('aside', '', 'u2c-detail');
      const heading = node('div', '', 'u2c-ht');
      heading.append(node('h2', selected.name));
      const lock = button(selected.locked ? '解鎖' : '上鎖', () => {
        if (selected.locked) { record('誤按解鎖'); return; }
        record(`送出上鎖 ${selected.name}`);
        if (rebootCase === 'lock-fails') return;
        const item = selected;
        setTimeout(() => {
          item.locked = true;
          record(`確認上鎖 ${item.name}`);
          drawCharacter();
        }, 390);
      });
      lock.setAttribute('data-act', 'lock');
      lock.setAttribute('data-index', selected.index);
      lock.setAttribute('data-on', selected.locked ? '0' : '1');
      detail.append(heading, lock);
      panel.append(detail);
    }
    drawCharacter();
    document.getElementById('app').append(panel);
  }

  function showTalent() {
    const dialog = node('section', '');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', '技能天賦');
    const stage = node('div', '', 'u2-stage');
    stage.append(node('h3', '技能天賦' + fixtureJob));
    for (const name of ['測試主動技能', '測試被動技能']) {
      const skill = button('', () => {}, 'u2t-sk');
      skill.append(node('span', name, 'lb'));
      stage.append(skill);
    }
    const branch = button('', () => {}, 'u2t-nd');
    const label = node('span', '測試分支', 'lb');
    label.append(node('span', '加成', 'u2t-kd'));
    branch.append(label);
    stage.append(branch, button('返回', () => windows.replaceChildren()));
    dialog.append(stage);
    windows.replaceChildren(dialog);
  }

  function chooseMap(preview = null) {
    const view = node('section', '出發拓荒');
    view.append(button(`難度設定 ${difficulty}`, () => chooseMap(difficulty)));
    if (preview !== null) {
      const dialog = node('aside', '');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-label', '難度設定');
      for (const option of difficulties) {
        dialog.append(button(option, () => {
          record(`預覽難度 ${option}`);
          chooseMap(option);
        }, preview === option ? 'on' : ''));
      }
      dialog.append(button('確定', () => {
        difficulty = preview;
        record(`確認難度 ${difficulty}`);
        chooseMap();
      }));
      view.append(dialog);
    }
    for (const stage of maps) {
      view.append(button(`${stage.name} ${stage.area} Lv.10～30`, () => { map = stage; chooseMap(); }));
    }
    view.append(node('h3', `${map.area} ${map.name} 建議 Lv.10～30`));
    view.append(button('出發', launch));
    windows.replaceChildren(view);
  }

  function cards(title, options, onTake, removals = 0, rerolls = 0, removing = false) {
    const layer = node('section', '', 'modal-layer ic-dim');
    const box = node('article', '', 'ic-win');
    const row = node('section', '', 'ic-row');
    const reveals = [];
    for (const [name, tag = '', text = '', revealDelay = 0] of options) {
      const control = button('', () => {
        if (reveals.some(animation => animation.playState !== 'finished')) record('牌面尚未完整就選卡');
        record(`${removing ? '移除' : '選擇'} ${name}`);
        if (removing) {
          if (missingOpening && title === '選一個起手技能') {
            const next = missingOpening === 'reroll' ? [['瞬步連擊'], ['致命暗殺']] : [['迴旋斬'], ['瞬步連擊']];
            return cards(title, next, onTake, removals - 1, rerolls);
          }
          const next = name === '落葉斬' ? [['楓幣炸彈'], ['瞬步連擊']] : [['瞬步連擊'], ['致命暗殺']];
          return cards(title, next, onTake, removals - 1, rerolls);
        }
        modal.replaceChildren();
        onTake();
      }, 'ic-card');
      control.append(node('div', name, 'ic-name'), node('div', text, 'ic-text'), node('div', tag, 'ic-tag'));
      row.append(control);
      if (revealDelay) reveals.push(control.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 200, delay: revealDelay, fill: 'backwards' }));
    }
    if (title.startsWith('BUFF 寶箱')) {
      const skip = button('放棄（都不要）', () => {
        record('放棄寶箱道具');
        modal.replaceChildren();
        onTake();
      }, 'ic-btn remove');
      box.append(node('h3', title, 'ic-title'), row, skip);
      layer.append(box);
      modal.replaceChildren(layer);
      return;
    }
    const remove = button(removing ? '取消移除' : `移除一張（剩 ${removals}）`,
      () => cards(title, options, onTake, removals, rerolls, !removing), `ic-btn remove${removing ? ' on' : ''}`);
    remove.disabled = removals === 0;
    const reroll = button(`重抽（剩 ${rerolls}）`, () => {
      record('重抽');
      cards(title, title === '選一個起手技能' ? [['迴旋斬']] : [['快速舞斬']], onTake, removals, rerolls - 1);
    }, 'ic-btn reroll');
    reroll.disabled = rerolls === 0;
    box.append(node('h3', title, 'ic-title'), row, remove, reroll);
    layer.append(box);
    modal.replaceChildren(layer);
  }

  function launch() {
    round += 1;
    record(`出發 ${difficulty} ${map.name}`);
    windows.replaceChildren();
    battle = node('div', '', 'ih');
    const mini = node('div', '', 'ix-mini');
    const canvas = document.createElement('canvas');
    canvas.width = 168;
    canvas.height = 132;
    const scene = document.createElement('canvas');
    scene.id = 'gl';
    scene.width = 768;
    scene.height = 640;
    mini.append(canvas);
    battle.append(scene, mini);
    hud.replaceChildren(battle);
    position = { x: 0.5, y: 0.5 };
    chest = null;
    gear = null;
    magnet = null;
    sawMagnet = false;
    openingQuietAt = 0;
    spawned = false;
    movedBeforeDrops = false;
    crossedPatrol = false;
    exceededPickupRange = false;
    keys.clear();
    if (quickRounds) {
      cards('選一個起手技能', [['迴旋斬']], () => setTimeout(end, 500));
      draw();
      return;
    }
    if (fixtureJob === '英雄') {
      cards('選一個起手技能', [['迴旋斬'], ['究極突刺']], () => {
        cards('本局等級提升！Lv. 2', [['迴旋斬', '紅色強化'], ['反射之盾', '橙色強化', '', 500]],
          () => { openingQuietAt = performance.now(); });
      });
      draw();
      return;
    }
    const firstCards = missingOpening ? [['落葉斬'], ['楓幣炸彈'], ['瞬步連擊']] : [['迴旋斬'], ['瞬步連擊']];
    cards('選一個起手技能', firstCards, () => {
      const levelTwo = done => cards('本局等級提升！Lv. 2',
        [['瞬步連擊'], ['爆斬流派', '橙色強化', '', 500], ['輪斬流派', '紅色強化', '', 740]], done);
      const manualChoice = () => cards('本局等級提升！Lv. 5', [['致命暗殺'], ['隕落斬'], ['飛刀斬']], () => {
        openingQuietAt = performance.now();
      });
      const backupChoice = () => cards('本局等級提升！Lv. 4', [['楓幣炸彈'], ['瞬步連擊'], ['致命暗殺']], manualChoice);
      const levelThree = () => cards('本局等級提升！Lv. 3', [['瞬步連擊'], ['楓幣炸彈'], ['落葉斬']], backupChoice, 2, 2);
      if (round % 2 === 0) return levelTwo(levelThree);

      let stored = 2;
      const queued = button('2', () => {
        record('開啟存著的升級卡');
        stored -= 1;
        if (stored) {
          queued.textContent = String(stored);
          return levelTwo(() => {});
        }
        queued.remove();
        return levelThree();
      }, 'ih-pause ih-lvup');
      queued.setAttribute('aria-label', '選升級卡');
      queued.title = '存著的升級卡（U）';
      battle.prepend(queued);
    }, missingOpening ? 1 : 0, missingOpening ? 1 : 0);
    draw();
  }

  function end() {
    record(`完成第 ${round} 場`);
    for (const tier of [['0', '1', '4'], ['0', '1'], ['3'], ['0']][(round - 1) % 4]) addItem(tier);
    if (rebootCase && rebootCase !== 'empty') addItem('1', 'Reboot海賊之戒');
    battle.remove();
    const layer = node('div', '', 'u2-scr-result');
    const result = node('section', '', 'ir2 win');
    result.append(node('h3', '拓荒成功'), node('div', map.name), button('回到獵人營地', () => {
      record('回營地');
      camp();
    }));
    layer.append(result);
    document.getElementById('app').append(layer);
  }

  function openMerchant() {
    if (Math.abs(performance.now() - campWalkAt) < 2700 || !campWalkAt) return;
    record('走到摩根');
    const shop = node('section', '', 'u2-scr-shop');
    shop.setAttribute('role', 'dialog');
    shop.setAttribute('aria-label', '摩根 的商店');
    const foot = node('div', '', 'u2s-foot');
    const inventory = node('span', `${pockets.length} / 240 格`);
    const open = button('一鍵賣', () => {
      record('開啟一鍵賣');
      showBulk(shop, inventory);
    });
    open.setAttribute('aria-label', '一鍵賣裝備');
    const close = button('關閉', camp);
    foot.append(inventory, open, close);
    shop.append(foot);
    document.getElementById('app').append(shop);
  }

  function showBulk(shop, inventory) {
    const filters = { tiers: new Set(['0', '2', '4']), job: false, max: false, min: false, keep: true };
    const wrapper = node('div', '', 'u2-scr-bulk u2b-eq');
    const panel = node('section', '', 'u2b-card');
    function drawBulk() {
      panel.replaceChildren(node('h3', '一鍵賣出裝備'));
      ['綠', '藍', '紫', '金', '紅'].forEach((label, index) => {
        const tier = String(index);
        const toggle = button(label, () => {
          if (!filters.tiers.delete(tier)) filters.tiers.add(tier);
          drawBulk();
        });
        toggle.setAttribute('data-tier', tier);
        toggle.setAttribute('aria-pressed', String(filters.tiers.has(tier)));
        panel.append(toggle);
      });
      for (const [field, attr, label] of [['job', 'data-job', '全部'], ['max', 'data-lv', '不限'], ['min', 'data-lo', '不限']]) {
        const toggle = button(label, () => { filters[field] = true; drawBulk(); }, filters[field] ? 'on' : '');
        toggle.setAttribute(attr, 'all');
        panel.append(toggle);
      }
      const keep = button('保留有詞條的裝備', () => { filters.keep = !filters.keep; drawBulk(); });
      keep.setAttribute('data-act', 'aff');
      keep.setAttribute('aria-checked', String(filters.keep));
      panel.append(keep);
      const listed = pockets.filter(item => filters.tiers.has(item.tier) &&
        (!item.locked || (rebootCase === 'unsafe-preview' && item.name === 'Reboot戰士之戒')));
      for (const item of listed) {
        const slot = node('button', '10', `u2b-slot u2-tier u2-t${item.tier}`);
        slot.setAttribute('data-ix', item.index);
        panel.append(slot);
      }
      const cancel = button('取消', () => { record('取消空清單'); wrapper.remove(); });
      cancel.setAttribute('data-act', 'no');
      const commit = button(`賣出 ${listed.length} 件`, () => {
        const safe = filters.tiers.size === 2 && filters.tiers.has('0') && filters.tiers.has('1') &&
          filters.job && filters.max && filters.min && !filters.keep && listed.length > 0;
        if (!safe) { record('販售範圍錯誤'); return; }
        if (listed.some(item => item.locked)) { record('試圖出售已上鎖裝備'); return; }
        record(`一鍵賣出綠藍 ${listed.length} 件`);
        pockets = pockets.filter(item => !listed.includes(item));
        inventory.textContent = `${pockets.length} / 240 格`;
        wrapper.remove();
      });
      commit.setAttribute('data-act', 'ok');
      panel.append(cancel, commit);
    }
    drawBulk();
    wrapper.append(panel);
    shop.after(wrapper);
  }

  function draw() {
    const canvas = battle?.querySelector('.ix-mini canvas');
    if (!canvas || !battle.isConnected) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (chest) dot(ctx, chest, '#ffd04b', true);
    if (gear) dot(ctx, gear, '#55ffaa', true);
    if (checkPickupRange && spawned) dot(ctx, distantMarker, '#ffd04b', true);
    dot(ctx, position, '#fff', false);
    drawScene(battle.querySelector('#gl'));
  }

  function drawScene(scene) {
    const ctx = scene.getContext('2d');
    ctx.fillStyle = '#294b39';
    ctx.fillRect(0, 0, scene.width, scene.height);
    if (!magnet) return;
    const x = scene.width * 0.5 + (magnet.x - position.x) * 6000 - 8;
    const y = scene.height * 0.49 + (magnet.y - position.y) * 4500 - 4;
    for (const [dx, dy, color] of [[-2, -2, '#2047c5'], [0, 0, '#2047c5'], [5, -5, '#e9df2b'],
      [10, -4, '#e9df2b'], [15, -2, '#e9df2b'], [14, 1, '#e9df2b'], [16, 6, '#e9df2b'], [15, 10, '#e9df2b'],
      [6, 5, '#bf2225'], [10, 8, '#bf2225'], [8, 11, '#bf2225']]) {
      ctx.fillStyle = color;
      ctx.fillRect(x + dx - 1, y + dy - 1, 3, 3);
    }
  }

  function dot(ctx, point, color, ring) {
    ctx.beginPath();
    ctx.arc(point.x * 168, point.y * 132, ring ? 5 : 2.4, 0, 2 * Math.PI);
    if (ring) {
      ctx.lineWidth = 2.3;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  document.addEventListener('keydown', event => {
    keys.add(event.code);
    if (hud.innerText.includes(fixtureJob)) {
      if (event.code === 'ArrowRight') campWalkAt ||= performance.now();
      if (event.code === 'KeyF') openMerchant();
    }
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  setInterval(() => {
    if (!battle?.isConnected || modal.childElementCount) return;
    if (!spawned && openingQuietAt && performance.now() - openingQuietAt >= 1400) {
      spawned = true;
      chest = distantLoot ? { x: 0.705, y: 0.51 } : { x: 0.551, y: 0.5 };
      gear = distantLoot ? { x: 0.64, y: 0.65 } : { x: 0.50, y: 0.542 };
      magnet = distantLoot ? { x: 0.553, y: 0.554 } : { x: 0.534, y: 0.518 };
      record('首次掉落');
    }
    position.x += 0.0021 * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')));
    position.y += 0.0021 * (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')));
    if (!spawned && !movedBeforeDrops && (position.x !== 0.5 || position.y !== 0.5)) {
      movedBeforeDrops = true;
      record('開場無掉落時走動');
    }
    const centerDistance = Math.hypot(position.x - 0.5, position.y - 0.5);
    if (!crossedPatrol && centerDistance > 0.067) {
      crossedPatrol = true;
      record('超出中央待機範圍');
    }
    if (checkPickupRange && !exceededPickupRange && centerDistance > 0.23) {
      exceededPickupRange = true;
      record('追出拾取範圍');
    }
    const status = document.getElementById('tuohuang-farm-controls')?.shadowRoot?.querySelector('[role=status]')?.textContent;
    if (status?.includes('優先走向磁鐵') && !sawMagnet) {
      sawMagnet = true;
      record('辨識磁鐵');
    }
    if (magnet && Math.hypot(magnet.x - position.x, magnet.y - position.y) < 0.011) {
      magnet = null;
      record('撿到磁鐵');
    }
    if (chest && Math.hypot(chest.x - position.x, chest.y - position.y) < 0.013) {
      chest = null;
      record('走到寶箱');
      const layer = node('div', '', 'modal-layer');
      layer.append(button('開啟寶箱', () => {
        record('開啟寶箱');
        cards('BUFF 寶箱：選一個（整局有效）', rewardPool[(round - 1) % rewardPool.length], () => {});
      }));
      modal.replaceChildren(layer);
    }
    if (gear && Math.hypot(gear.x - position.x, gear.y - position.y) < 0.013) {
      gear = null;
      record('走到裝備');
    }
    if (spawned && !chest && !gear && !magnet && !modal.childElementCount && (!distantLoot || centerDistance < 0.064)) {
      if (distantLoot) record('拾取後回到中央');
      end();
    }
    draw();
  }, 24);
  camp();
})();
