(() => {
  const params = new URLSearchParams(location.search);
  const scenario = params.get('case');
  const hud = document.getElementById('hud');
  const windows = document.getElementById('windows');
  const modal = document.getElementById('modal');
  const events = document.getElementById('events');
  const record = message => { events.textContent += message + '\n'; };

  function camp() {
    hud.innerHTML = '<span>暗影神偷</span><button>出發拓荒</button><button>一鍵賣裝備</button>';
    windows.replaceChildren();
    modal.replaceChildren();
  }
  function battle({ hint = '', intro = '', announcement = '', boss = '', bossParts = [], job = '',
    party = false, spectator = false, minimap = true } = {}) {
    windows.replaceChildren();
    modal.replaceChildren();
    hud.innerHTML = '<div class="ih"><div class="ix-mini"><canvas width="132" height="104"></canvas></div></div>';
    const canvas = hud.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#203040';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(66, 52, 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (!minimap) canvas.parentElement.remove();
    const frame = hud.querySelector('.ih');
    frame.insertAdjacentHTML('beforeend', '<div class="ix-ann"><div class="ix-ann-in intro"><b><span></span></b></div></div>' +
      '<div class="ih-next"></div><button aria-label="開啟寶箱" data-log="開啟寶箱">開啟寶箱</button>' +
      '<div class="ix-minibar"><button data-mz="xl" data-log="更改地圖">更改地圖</button></div>' +
      '<div class="ih-skills"></div>');
    if (job === '暗影神偷') frame.querySelector('.ih-skills').innerHTML =
      '<button class="ih-slot tog off" data-log="更改施放"><img class="ih-ico" alt="瞬步連擊"></button>';
    setHint(hint);
    frame.querySelector('.ix-ann').hidden = !(intro || announcement);
    frame.querySelector('.ix-ann-in').classList.toggle('intro', Boolean(intro));
    frame.querySelector('.ix-ann-in').classList.toggle('boss', Boolean(announcement));
    frame.querySelector('.ix-ann span').textContent = intro || announcement;
    if (boss) {
      frame.insertAdjacentHTML('beforeend', '<div class="ih-boss"><span class="ih-boss-n"></span></div>');
      frame.querySelector('.ih-boss-n').textContent = boss;
    }
    if (bossParts.length) {
      const list = frame.appendChild(document.createElement('div'));
      list.className = 'ih-bossx';
      for (const title of bossParts) {
        const name = list.appendChild(document.createElement('span'));
        name.className = 'ih-bx-n';
        name.textContent = title;
      }
    }
    if (job) {
      hud.insertAdjacentHTML('beforeend', '<div class="oh-status"><span class="jb"></span></div>');
      hud.querySelector('.jb').textContent = job;
    }
    if (party) frame.insertAdjacentHTML('beforeend', '<div class="ix-team">隊伍</div>');
    if (spectator) frame.insertAdjacentHTML('beforeend', '<button class="ix-spec">觀戰中：玩家</button>');
  }
  function setHint(hint) {
    hud.querySelector('.ih-next').textContent = hint;
  }
  function room(stage = '殘暴炎魔・困難 × 2', job = '暗影神偷') {
    camp();
    windows.innerHTML = '<div class="crm crm-st" data-phase="search"><div class="cv-where"><div class="cv-banner"><b></b></div></div>' +
      '<div class="cv-cards"><button class="me" data-who="self"><span class="pc-tab"></span></button></div>' +
      '<button class="cv-go" data-act="start" data-log="出發">出發<small>一個人挑戰</small></button></div>';
    windows.querySelector('.cv-banner > b').textContent = stage;
    windows.querySelector('.pc-tab').textContent = job;
  }
  function loading(stage = '殘暴炎魔・困難', job = '英雄', keepRoom = false) {
    if (!keepRoom) room();
    windows.querySelector('.crm').insertAdjacentHTML('beforeend', '<div class="cv-load"><div class="cv-lhead">' +
      '<div class="cv-banner"><b></b></div></div><div class="cv-lcards">' +
      '<div class="pc"><span class="pc-tab">暗影神偷</span></div><div class="pc"><span class="pc-tab"></span>' +
      '<span class="pc-you">你</span></div></div></div>');
    windows.querySelector('.cv-lhead .cv-banner > b').textContent = stage;
    windows.querySelector('.cv-lcards .pc:has(.pc-you) .pc-tab').textContent = job;
  }
  function cards(title = '選一個起手技能', options = [{ name: '迴旋斬' }], accepted = 'close') {
    modal.innerHTML = '<div class="modal-layer ic-dim"><section class="ic-win"><div class="ic-title"></div></section></div>';
    const chooser = modal.querySelector('.ic-win');
    chooser.querySelector('.ic-title').textContent = title;
    for (const { name, tag, level, tier, disabled, text } of options) {
      const button = document.createElement('button');
      button.className = 'ic-card active';
      button.dataset.log = name;
      button.disabled = Boolean(disabled);
      if (tier !== undefined) button.dataset.tier = tier;
      for (const [cls, value] of [['ic-name', name], ['ic-tag', tag], ['ic-bar-t', level], ['ic-detail', text]]) {
        if (!value) continue;
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = value;
        button.append(span);
      }
      button.addEventListener('click', () => {
        if (typeof accepted === 'function') return accepted(button);
        if (accepted === 'close') modal.replaceChildren();
        if (accepted === 'wait') {
          button.classList.add('chosen');
          for (const card of chooser.querySelectorAll('.ic-card')) card.disabled = true;
          if (!chooser.querySelector('.waiting')) chooser.insertAdjacentHTML('beforeend', '<div class="waiting">等待隊友選好技能…</div>');
        }
      });
      chooser.append(button);
    }
  }
  function openingWithControls() {
    let name = '落葉斬';
    let removing = false;
    let removals = 1;
    let rerolls = 1;
    function showHand() {
      cards('選一個起手技能', [{ name }], () => {
        if (!removing) return modal.replaceChildren();
        removing = false;
        removals = 0;
        name = '飛刀斬';
        showHand();
      });
      const chooser = modal.querySelector('.ic-win');
      chooser.insertAdjacentHTML('beforeend', '<button class="ic-btn remove" data-log="移除"></button>' +
        '<button class="ic-btn reroll" data-log="重抽"></button>');
      const remove = chooser.querySelector('.remove');
      remove.disabled = !removals;
      remove.classList.toggle('on', removing);
      remove.textContent = removing ? '取消移除' : `移除一張 (剩 ${removals})`;
      remove.onclick = () => { removing = !removing; showHand(); };
      const reroll = chooser.querySelector('.reroll');
      reroll.disabled = !rerolls;
      reroll.textContent = `重抽 (剩 ${rerolls})`;
      reroll.onclick = () => { rerolls = 0; name = '迴旋斬'; showHand(); };
    }
    showHand();
  }
  function reward() {
    modal.insertAdjacentHTML('beforeend', '<div class="modal-layer ic-dim"><div class="rc-win"><h2 class="rc-plate">通關寶箱</h2>' +
      '<button class="rc-seat">選這個</button><button class="rc-ok">收下</button></div></div>');
  }
  function result() {
    windows.innerHTML = '<div class="u2-scr-result"><div class="ir2 win"><div class="ttl"><b><span>討伐成功</span></b>' +
      '<i>殘暴炎魔祭壇</i></div><button data-act="back">回到獵人營地</button></div></div>';
  }
  function storedUpgrades(count) {
    hud.querySelector('[aria-label="選升級卡"]')?.remove();
    const button = document.createElement('button');
    button.className = 'ih-pause ih-lvup';
    button.setAttribute('aria-label', '選升級卡');
    button.dataset.log = '選升級卡';
    const counter = document.createElement('i');
    counter.className = 'ih-bag-n ih-lvup-n';
    counter.textContent = count;
    button.append(counter);
    button.addEventListener('click', () => {
      button.remove();
      cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', tag: '藍色強化', level: 'Lv. 1 → 2' }]);
    });
    hud.querySelector('.ih').append(button);
  }

  function buffs(options) {
    cards('BUFF 寶箱：選一個（整局有效）', options.map(([name, text]) => ({ name, text, tag: '道具' })));
    const skip = document.createElement('button');
    skip.className = 'ic-btn remove';
    skip.textContent = '放棄（都不要）';
    skip.dataset.log = '放棄 BUFF';
    skip.onclick = () => modal.replaceChildren();
    modal.querySelector('.ic-win').append(skip);
  }

  function storedBuff(count) {
    hud.querySelector('[aria-label="選 BUFF 寶箱"]')?.remove();
    const button = document.createElement('button');
    button.className = 'ih-pause ih-lvup ih-lvdock ih-bfup';
    button.setAttribute('aria-label', '選 BUFF 寶箱');
    button.dataset.log = '選 BUFF 寶箱';
    const counter = document.createElement('i');
    counter.className = 'ih-bag-n ih-lvup-n';
    counter.textContent = count;
    button.append(counter);
    button.onclick = () => {
      count -= 1;
      if (count === 0) button.remove();
      else counter.textContent = count;
      buffs([['防禦藥丸', '防禦 +20%'], ['加攻藥丸', '攻擊力加成 +10%'],
        ['冷卻藥丸', '冷卻時間 -5%'], ...(count ? [['掉寶護符', '掉寶率 +8%']] : [])]);
    };
    hud.querySelector('.ih').append(button);
  }

  if (scenario === 'room') {
    camp();
    windows.innerHTML = '<div class="crm crm-st" data-phase="idle"><button data-act="codeopen">密碼房</button></div>';
  } else if (scenario === 'result') {
    result();
  } else if (scenario === 'raid-reload' || scenario === 'party-reload') {
    const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    battle({ hint: !reload && scenario === 'raid-reload' ? '封印圖騰 1／4' : '', party: !reload && scenario === 'party-reload' });
    if (!reload && scenario === 'raid-reload') cards();
  } else if (scenario !== 'camp') {
    battle();
    if (scenario === 'reward') reward();
    else {
      if (scenario === 'raid') setHint('封印圖騰 1／4');
      if (scenario === 'party') hud.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ix-team">隊伍</div>');
      cards();
    }
  } else camp();

  document.getElementById('app').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) record(button.dataset.log ? `${event.isTrusted ? '手動' : '自動'} ${button.dataset.log}` : button.innerText);
  }, { capture: true });
  for (const type of ['keydown', 'keyup']) document.addEventListener(type, event => {
    if (event.isTrusted && /^(?:Arrow|Key[WASD])/.test(event.code)) record(`手動 ${type} ${event.code}`);
    if (!event.isTrusted && /^(?:Arrow|Key[WASDF])/.test(event.code)) record(`自動 ${type} ${event.code}`);
  });
  globalThis.returnToFixtureCamp = camp;
  globalThis.raidFixture = { camp, battle, setHint, cards, openingWithControls, room, loading, reward, result, storedUpgrades,
    buffs, storedBuff };
})();
