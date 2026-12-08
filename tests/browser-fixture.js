(() => {
  const hud = document.getElementById('hud');
  const windows = document.getElementById('windows');
  const modal = document.getElementById('modal');
  const events = document.getElementById('events');
  const fixtureOptions = new URLSearchParams(location.search);
  const fixtureJob = fixtureOptions.get('job') || '暗影神偷';
  const missingOpening = fixtureOptions.get('opening-missing');
  const openingOrder = fixtureOptions.get('opening-order');
  const checkPickupRange = fixtureOptions.has('pickup-range');
  const rebootCase = fixtureOptions.get('reboot');
  const quickRounds = fixtureOptions.has('quick-rounds');
  const repeatedCards = fixtureOptions.get('same-cards');
  const hudOnly = fixtureOptions.get('hud-only');
  const merchantRetry = fixtureOptions.has('merchant-retry');
  const openingPair = fixtureOptions.get('opening-pair');
  const upgradeTrial = fixtureOptions.has('upgrade-trial');
  const standingTrial = fixtureOptions.has('standing-trial');
  const potionTrial = fixtureOptions.has('potion-trial');
  const nestTrial = fixtureOptions.get('nest-trial');
  const warningTrial = fixtureOptions.get('warning-trial');
  const pickupWarningTrial = potionTrial && warningTrial === 'pickup';
  const distantLoot = standingTrial || checkPickupRange || fixtureOptions.has('distant-loot');
  const distantMarker = { x: 0.84, y: 0.56 };
  const { maps, difficulties } = globalThis.TuohuangRules;
  let difficulty = '普通';
  let map = maps.find(stage => stage.name === fixtureOptions.get('start-map')) ?? maps[0];
  let round = 0;
  let position;
  let chest;
  let gear;
  let magnet;
  let potion;
  let nest;
  let nestHeldAt;
  let nestArrived;
  let warning;
  let warningShown;
  let pickupChaseAt;
  let pickupAvoided;
  let healthFill;
  let sawMagnet;
  let openingQuietAt;
  let spawned;
  let movedBeforeDrops;
  let crossedPatrol;
  let exceededPickupRange;
  let standingPickups;
  let lastStandingPickupAt;
  let battle;
  let campWalkAt = 0;
  let merchantAttempts = 0;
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
    merchantAttempts = 0;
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
          if (openingOrder && title === '選一個起手技能') {
            return cards(title, [['致命暗殺'], ['煙幕彈']], onTake, removals - 1, rerolls);
          }
          if (missingOpening && title === '選一個起手技能') {
            const next = missingOpening === 'reroll' ? [['瞬步連擊'], ['致命暗殺']] : [['迴旋斬'], ['瞬步連擊']];
            return cards(title, next, onTake, removals - 1, rerolls);
          }
          const next = name === '落葉斬' ? [['楓幣炸彈'], ['瞬步連擊']] : [['瞬步連擊'], ['致命暗殺']];
          return cards(title, next, onTake, removals - 1, rerolls);
        }
        modal.replaceChildren();
        onTake(name);
      }, tag === '天賦' || tag === '已啟用・升級' ? 'ic-card talent' : 'ic-card');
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
      if (openingOrder && title === '選一個起手技能') {
        const next = rerolls === 1 && openingOrder === 'first' ? [['迴旋斬'], ['致命暗殺']] : [['致命暗殺'], ['煙幕彈']];
        return cards(title, next, onTake, removals, rerolls - 1);
      }
      cards(title, title === '選一個起手技能' ? [['迴旋斬']] : [['快速舞斬']], onTake, removals, rerolls - 1);
    }, 'ic-btn reroll');
    reroll.disabled = rerolls === 0;
    box.append(node('h3', title, 'ic-title'), row, remove, reroll);
    const current = openingOrder && title === '選一個起手技能' && modal.querySelector('.ic-win');
    if (current) {
      // 遊戲會保留同一個起手選卡視窗，重抽後也可能出現相同牌面。
      current.replaceChildren(...box.children);
      return;
    }
    layer.append(box);
    modal.replaceChildren(layer);
  }

  function showRepeatedCards(mode, group = 1) {
    const layer = node('section', '', 'modal-layer ic-dim');
    const box = node('article', '', 'ic-win');
    const row = node('section', '', 'ic-row');
    const heading = node('h3', '本局等級提升！', 'ic-title');
    const name = mode === 'manual' ? '未設定技能' : '迴旋斬';
    let clicked = false;
    function renderCard(reveal = false) {
      const card = button('', event => {
        if (clicked) return record(`重複點擊第 ${group} 組相同牌`);
        if (reveal && animation.playState !== 'finished') return record('牌面尚未完整就選卡');
        if (mode === 'rejected' && group === 2 && !event.isTrusted) return record('誤自動點擊未確認的第二組牌');
        clicked = true;
        if (mode === 'rejected' && group === 1) {
          record('第一組自動選牌未被接受，整窗重建同一組牌');
          return setTimeout(() => showRepeatedCards(mode, 2), 160);
        }

        card.classList.add('chosen');
        record(`選擇第 ${group} 組相同牌${event.isTrusted ? '（手動）' : '（自動）'}`);
        if (group === 2) {
          return setTimeout(() => {
            modal.replaceChildren();
            setTimeout(end, 500);
          }, 160);
        }
        if (mode === 'manual') return setTimeout(() => showRepeatedCards(mode, 2), 160);

        const transition = node('section', '載入畫面');
        transition.setAttribute('role', 'dialog');
        setTimeout(() => modal.replaceChildren(transition), 160);
        setTimeout(() => {
          renderCard();
          modal.replaceChildren(layer);
          record('原牌窗重繪後顯示同一組牌');
        }, 630);
        setTimeout(() => showRepeatedCards(mode, 2), 1460);
      }, 'ic-card');
      card.append(node('div', name, 'ic-name'));
      const animation = reveal ? card.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 200, delay: 300, fill: 'backwards' }) : null;
      row.replaceChildren(card);
    }

    box.append(heading, row);
    layer.append(box);
    modal.replaceChildren(layer);
    renderCard(true);
    record(`顯示第 ${group} 組相同牌`);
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
    potion = null;
    nest = null;
    nestHeldAt = 0;
    nestArrived = false;
    warning = null;
    warningShown = false;
    pickupChaseAt = 0;
    pickupAvoided = false;
    sawMagnet = false;
    openingQuietAt = 0;
    spawned = false;
    movedBeforeDrops = false;
    crossedPatrol = false;
    exceededPickupRange = false;
    standingPickups = 0;
    lastStandingPickupAt = 0;
    keys.clear();
    if (nestTrial) {
      const begin = () => { openingQuietAt = performance.now(); };
      if (nestTrial === 'resume') begin();
      else cards('選一個起手技能', [['迴旋斬']], begin);
      draw();
      return;
    }
    if (['auto', 'manual', 'rejected'].includes(repeatedCards)) {
      showRepeatedCards(repeatedCards);
      draw();
      return;
    }
    if (repeatedCards === 'availability') {
      cards('本局等級提升！', [['迴旋斬'], ['未設定技能']], () => setTimeout(end, 500));
      const openingCard = modal.querySelector('button.ic-card');
      openingCard.disabled = true;
      setTimeout(() => {
        openingCard.disabled = false;
        record('同一牌窗的迴旋斬恢復可選');
      }, 1700);
      draw();
      return;
    }
    if (hudOnly !== null) {
      record('直接顯示戰鬥 HUD，沒有起手視窗');
      if (hudOnly === 'stored') {
        const queued = button('1', () => {
          record('起手視窗未出現，仍成功打開存卡');
          queued.remove();
          cards('本局等級提升！', [['迴旋斬']], () => {});
        }, 'ih-pause ih-lvup');
        queued.setAttribute('aria-label', '選升級卡');
        battle.prepend(queued);
      }
      if (hudOnly === 'chest') {
        const layer = node('section', '', 'modal-layer');
        layer.append(button('開啟寶箱', () => {
          record('起手視窗未出現，仍成功打開寶箱');
          cards('BUFF 寶箱：選一個（整局有效）', rewardPool[0], () => {});
        }));
        modal.replaceChildren(layer);
      }
      draw();
      setTimeout(end, 10200);
      return;
    }
    if (potionTrial) {
      const stats = node('div', '', 'ih-st');
      const healthRow = node('div', '', 'gr');
      const bar = node('div', '', 'g');
      healthFill = node('i', '', 'f');
      healthFill.style.transform = 'translateX(-29%)';
      bar.append(healthFill);
      healthRow.append(bar, node('div', '', 'num'));
      stats.append(healthRow);
      battle.append(stats);
      cards('選一個起手技能', [['迴旋斬']], () => {
        openingQuietAt = performance.now();
        potion = pickupWarningTrial ? { x: 0.447, y: 0.5 } : { x: 0.477, y: 0.51 };
        record('血量 71%，地上出現藥水');
      });
      draw();
      return;
    }
    if (openingOrder) {
      const levelThree = () => cards('本局等級提升！Lv. 3', [['落葉斬'], ['輪斬流派', '紅色強化']], end, 1, 1);
      const levelTwo = () => cards('本局等級提升！Lv. 2', [['落葉斬'], ['迴旋斬'], ['致命暗殺']], levelThree, 1, 1);
      cards('選一個起手技能', [['迴旋斬'], ['致命暗殺'], ['落葉斬', '', '', 450]], levelTwo, 2, 2);
      draw();
      return;
    }
    if (openingPair) {
      const skillBar = node('div', '', 'ih-skills');
      const pendingTalents = new Map([['楓幣炸彈', ['震盪爆']], ['致命暗殺', ['隱身強襲', '虛決流派', '血刃']]]);
      battle.append(skillBar);
      function addSkill(name, toggle) {
        const slot = node('div', '', toggle ? 'ih-slot tog' : 'ih-slot');
        const icon = node('img', '', 'ih-ico');
        icon.alt = name;
        icon.width = 20;
        icon.height = 20;
        slot.append(icon);
        if (toggle) slot.addEventListener('click', toggle);
        if (upgradeTrial) {
          slot.addEventListener('pointerenter', () => {
            const tip = node('div', '', 'ih-tip');
            const title = node('div', '', 'hd');
            title.append(node('b', name));
            tip.append(title);
            const waiting = pendingTalents.get(name);
            if (waiting?.length) {
              const pending = node('div', '', 'ln wait');
              pending.append(node('i', '待抽'), node('span', `${waiting.join('、')}（營地已學，這一局抽到天賦卡才生效）`));
              tip.append(pending);
            }
            battle.append(tip);
          });
          slot.addEventListener('pointerleave', () => battle.querySelector('.ih-tip')?.remove());
        }
        skillBar.append(slot);
        return slot;
      }
      let castMode = openingPair === 'off' ? 2 : openingPair === 'moving' ? 1 : 0;
      cards('選一個起手技能', [['致命暗殺'], ['楓幣炸彈'], ['迴旋斬']], () => {
        addSkill('楓幣炸彈');
        cards('本局等級提升！Lv. 2', [['楓幣炸彈'], ['輪斬流派', '紅色強化'], ['致命暗殺']], () => {
          addSkill('煙幕彈', () => record('切換了其他技能'));
          const slot = addSkill('致命暗殺', () => {
            castMode = (castMode + 1) % 3;
            drawCastMode();
            record(`致命暗殺 ${['站定才放', '移動中也放', '關閉'][castMode]}`);
          });
          function drawCastMode() {
            slot.classList.toggle('mv', castMode === 1);
            slot.classList.toggle('off', castMode === 2);
          }
          drawCastMode();
          if (upgradeTrial) {
            const other = ['輪斬流派', '紅色強化'];
            const offers = [
              [other, ['隱身強襲', '天賦'], ['震盪爆', '天賦']],
              [['震盪爆', '已啟用・升級'], other, ['隱身強襲', '天賦']],
              [['虛決流派', '天賦'], other],
              [other, ['血刃', '天賦']],
              [['震盪爆', '已啟用・升級'], other],
            ];
            const next = () => {
              if (!offers.length) {
                return cards('技能升級寶箱：選一招升級', [['致命暗殺', '綠色強化'], ['楓幣炸彈', '藍色強化', '', 380]],
                  () => setTimeout(end, 500));
              }
              const queued = button(String(offers.length), () => {
                queued.remove();
                record('打開存著的升級卡');
                cards('本局等級提升！', offers.shift(), name => {
                  for (const waiting of pendingTalents.values()) {
                    const index = waiting.indexOf(name);
                    if (index >= 0) waiting.splice(index, 1);
                  }
                  next();
                });
              }, 'ih-pause ih-lvup');
              queued.setAttribute('aria-label', '選升級卡');
              battle.append(queued);
            };
            next();
            return;
          }
          const queued = button('1', () => {
            record(`打開後續升級卡（${castMode === 1 ? '移動中也放' : '尚未切換'}）`);
            queued.remove();
            cards('本局等級提升！Lv. 3', [['輪斬流派', '紅色強化'], ['快速舞斬']], () => setTimeout(end, 500));
          }, 'ih-pause ih-lvup');
          queued.setAttribute('aria-label', '選升級卡');
          battle.append(queued);
        });
      });
      draw();
      return;
    }
    if (standingTrial) {
      cards('選一個起手技能', [['迴旋斬']], () => {
        cards('本局等級提升！Lv. 2', [['快速舞斬'], ['飛刀斬', '紫色強化', '', 380]], () => {
          openingQuietAt = performance.now();
        });
      });
      draw();
      return;
    }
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
    merchantAttempts += 1;
    if (merchantRetry && merchantAttempts === 1) return record('第一次與摩根交談未開啟店面');
    if (merchantRetry) record(`摩根第 ${merchantAttempts} 次收到有效交談`);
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
      const previewSlots = new Map();
      for (const item of listed) {
        const slot = node('button', '10', `u2b-slot u2-tier u2-t${item.tier}`);
        slot.setAttribute('data-ix', item.index);
        panel.append(slot);
        previewSlots.set(item, slot);
      }
      const cancel = button('取消', () => { record('取消空清單'); wrapper.remove(); });
      cancel.setAttribute('data-act', 'no');
      const safe = filters.tiers.size === 2 && filters.tiers.has('0') && filters.tiers.has('1') &&
        filters.job && filters.max && filters.min && !filters.keep && listed.length > 0;
      const commit = button(`賣出 ${listed.length} 件`, () => {
        if (rebootCase === 'swapped-preview') record('點擊置換預覽的販售確認');
        if (!safe) { record('販售範圍錯誤'); return; }
        if (listed.some(item => item.locked)) { record('試圖出售已上鎖裝備'); return; }
        record(`一鍵賣出綠藍 ${listed.length} 件`);
        pockets = pockets.filter(item => !listed.includes(item));
        inventory.textContent = `${pockets.length} / 240 格`;
        wrapper.remove();
      });
      commit.setAttribute('data-act', 'ok');
      panel.append(cancel, commit);
      if (rebootCase === 'swapped-preview' && safe) {
        const ring = pockets.find(item => item.locked && item.name === 'Reboot戰士之戒');
        const ordinary = listed.find(item => item.tier === ring?.tier);
        if (ordinary) {
          record(`先顯示合法綠藍預覽 ${listed.length} 件`);
          queueMicrotask(() => {
            previewSlots.get(ordinary).setAttribute('data-ix', ring.index);
            record(`置換預覽索引 ${ordinary.index} → 已上鎖戒指 ${ring.index}，維持 ${listed.length} 件與品階`);
          });
        }
      }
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
    if (nest) {
      const x = nest.x * canvas.width;
      const y = nest.y * canvas.height;
      ctx.strokeStyle = '#ffb43c';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, 9.5, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(12,16,24,.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 6.6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffb43c';
      ctx.font = '900 8px "Microsoft JhengHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('蛋', x, y + 0.5);
    }
    dot(ctx, position, '#fff', false);
    drawScene(battle.querySelector('#gl'));
  }

  function drawScene(scene) {
    const ctx = scene.getContext('2d');
    ctx.fillStyle = '#294b39';
    ctx.fillRect(0, 0, scene.width, scene.height);
    if (warning) {
      const x = scene.width * 0.5 + (warning.x - position.x) * 6000;
      const y = scene.height * 0.49 + (warning.y - position.y) * 4500;
      ctx.fillStyle = 'rgba(255,40,30,.2)';
      ctx.strokeStyle = 'rgba(255,132,90,.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (warning.line) ctx.roundRect(x - warning.rx, y - warning.ry, 2 * warning.rx, 2 * warning.ry, Math.min(warning.rx, warning.ry));
      else ctx.ellipse(x, y, warning.rx, warning.ry, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,70,40,.38)';
      ctx.beginPath();
      if (warning.line) {
        const rx = warning.vertical ? warning.rx * 0.55 : warning.rx;
        const ry = warning.vertical ? warning.ry : warning.ry * 0.55;
        ctx.roundRect(x - rx, y - ry, 2 * rx, 2 * ry, Math.min(rx, ry));
      } else ctx.ellipse(x, y, warning.rx * 0.55, warning.ry * 0.55, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (potion) {
      const x = scene.width * 0.5 + (potion.x - position.x) * 6000 - 13;
      const y = scene.height * 0.49 + (potion.y - position.y) * 4500 - 21;
      for (const [dx, dy, w, h, color] of [[-2, -2, 5, 5, '#887744'], [4, 0, 5, 5, '#99aabb'],
        [7, 3, 9, 5, '#fff'], [6, 9, 15, 7, '#b00000'], [11, 16, 8, 4, '#700000']]) {
        ctx.fillStyle = color;
        ctx.fillRect(x + dx, y + dy, w, h);
      }
    }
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
      if (nestTrial) {
        nest = { x: 0.75, y: 0.5 };
        record('龍蛋巢出現');
        if (warningTrial && warningTrial !== 'standing') {
          warning = { x: warningTrial === 'inside' ? 0.5 : 0.567, y: 0.5, rx: 100, ry: 61,
            until: performance.now() + 4000, wasInside: warningTrial === 'inside', crossed: false };
          record('地面出現紅色預警');
        }
      } else if (pickupWarningTrial) {
        healthFill.style.transform = 'translateX(-30%)';
        record('血量降到 70%');
      } else {
        chest = distantLoot ? { x: 0.705, y: 0.51 } : { x: 0.551, y: 0.5 };
        gear = standingTrial ? null : distantLoot ? { x: 0.64, y: 0.65 } : { x: 0.50, y: 0.542 };
        magnet = potionTrial ? { x: 0.522, y: 0.516 } : distantLoot ? { x: 0.553, y: 0.554 } : { x: 0.534, y: 0.518 };
        record('首次掉落');
        if (potionTrial) {
          healthFill.style.transform = 'translateX(-30%)';
          record('血量降到 70%');
        }
      }
    }
    const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    const step = pickupWarningTrial ? 0.00075 : 0.0021;
    position.x += step * dx;
    position.y += step * dy;
    if (pickupWarningTrial) {
      const now = performance.now();
      position.y = Math.max(0.47, Math.min(0.53, position.y));
      if (spawned && potion && dx < 0 && !pickupChaseAt) {
        pickupChaseAt = now;
        record('已出發追拾取：走向補血藥水');
      }
      if (!warningShown && pickupChaseAt && now - pickupChaseAt >= 100 && position.x <= 0.4955) {
        warningShown = true;
        warning = { x: 0.47, y: 0.5, rx: 45, ry: 3800, until: now + 2400, line: true, vertical: true };
        record('拾取途中，玩家和藥水之間出現紅帶');
      }
      if (warning) {
        if (Math.abs((position.x - warning.x) * 6000) <= warning.rx) {
          record('失敗：拾取時誤闖紅帶');
          battle.remove();
          return;
        }
        if (!pickupAvoided && (dx >= 0 || dy !== 0)) {
          pickupAvoided = true;
          record('紅帶仍在，已在安全側停步或改向');
        }
        if (now >= warning.until) {
          record('拾取路線的紅帶解除');
          warning = null;
        }
      }
    }
    if (nestTrial) {
      const now = performance.now();
      if (warning) {
        const dyPx = (position.y - warning.y) * 4500 / warning.ry;
        const inZone = warning.line ? Math.abs(dyPx) < 1 : Math.hypot((position.x - warning.x) * 6000 / warning.rx, dyPx) < 1;
        if (warning.wasInside && !inZone) {
          record('走出紅色預警');
          warning.wasInside = false;
        }
        if (inZone && !warning.wasInside && !warning.crossed) {
          warning.crossed = true;
          record('失敗：誤闖紅色預警');
          battle.remove();
          return;
        }
        if (now >= warning.until) {
          if (!warning.crossed && warningTrial === 'ahead') record('預警前方保持安全');
          record('地面預警解除');
          warning = null;
        }
      }
      if (nest && Math.hypot(nest.x - position.x, nest.y - position.y) < 0.011 && !dx && !dy) {
        nestHeldAt ||= now;
        if (!nestArrived && now - nestHeldAt >= 145) {
          record('抵達龍蛋巢並放開方向鍵');
          nestArrived = true;
        }
        if (warningTrial === 'standing' && !warningShown && now - nestHeldAt >= 300) {
          warningShown = true;
          warning = { x: nest.x, y: nest.y, rx: 850, ry: 52, until: now + 2700, wasInside: true, crossed: false, line: true };
          record('站在龍蛋巢時出現紅色長帶');
        }
        if (!warning && now - nestHeldAt >= 1200) {
          record('持續站在龍蛋巢，龍蛋標記解除');
          nest = null;
        }
      } else {
        if (nest && nestArrived && !warning) record('龍蛋巢解除前移動');
        nestHeldAt = 0;
        nestArrived = false;
      }
      if (spawned && !nest && (globalThis.TuohuangRules.inPatrolArea({ x: 0.5, y: 0.5 }, position, 0.009) || standingTrial)) {
        if (!standingTrial) record('回到中央待機範圍');
        end();
      }
      draw();
      return;
    }
    const sincePickup = performance.now() - lastStandingPickupAt;
    if (standingTrial && lastStandingPickupAt && sincePickup >= 330 && sincePickup <= 540 && (dx || dy)) {
      record('拾取後未停在原地');
    }
    if (standingTrial && standingPickups === 2 && sincePickup >= 330 && (dx || dy)) record('最後一件拾取後走動');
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
    if (potion && Math.hypot(potion.x - position.x, potion.y - position.y) < 0.011) {
      if (pickupWarningTrial && (!warningShown || warning || !pickupAvoided)) {
        record('失敗：未完成避險流程便撿到藥水');
        battle.remove();
        return;
      }
      potion = null;
      healthFill.style.transform = 'translateX(-10%)';
      record('撿到藥水，血量回到 90%');
      if (pickupWarningTrial) {
        end();
        return;
      }
    }
    if (status?.includes('優先走向磁鐵') && !sawMagnet) {
      sawMagnet = true;
      record('辨識磁鐵');
    }
    if (magnet && Math.hypot(magnet.x - position.x, magnet.y - position.y) < 0.011) {
      magnet = null;
      if (standingTrial) lastStandingPickupAt = performance.now();
      record('撿到磁鐵');
    }
    if (chest && Math.hypot(chest.x - position.x, chest.y - position.y) < 0.013) {
      chest = null;
      record('走到寶箱');
      const layer = node('div', '', 'modal-layer');
      layer.append(button('開啟寶箱', () => {
        record('開啟寶箱');
        cards('BUFF 寶箱：選一個（整局有效）', rewardPool[(round - 1) % rewardPool.length], () => {
          if (!standingTrial) return;
          lastStandingPickupAt = performance.now();
          standingPickups += 1;
          if (standingPickups === 1) chest = { x: 0.56, y: 0.63 };
        });
      }));
      modal.replaceChildren(layer);
    }
    if (gear && Math.hypot(gear.x - position.x, gear.y - position.y) < 0.013) {
      gear = null;
      record('走到裝備');
    }
    if (standingTrial) {
      if (standingPickups === 2 && !magnet && sincePickup > 1000) {
        record('拾取完成後原地等待');
        end();
      }
    } else if (!pickupWarningTrial && spawned && !chest && !gear && !magnet &&
        !modal.childElementCount && (!distantLoot || centerDistance < 0.064)) {
      if (distantLoot) record('拾取後回到中央');
      end();
    }
    draw();
  }, 24);
  if (nestTrial === 'resume') launch();
  else camp();
})();
