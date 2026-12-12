(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const variant = params.get('case') || 'success';
  const [app, hud, modal, log] = ['app', 'hud', 'modal', 'events'].map(id => document.getElementById(id));
  const write = message => { log.textContent += `${message}\n`; };
  const keys = new Set();
  const roomCodes = new Set();
  const inventory = [{ id: '存量藍裝', tier: 1 }];
  const operations = { openCommission: 0, deliver: 0, openMerchant: 0, listSale: 0, confirmSale: 0 };
  const campInventory = [];
  const inventoryIds = () => inventory.map(item => item.id);
  const eligibleForSale = item => item.tier <= 1;
  globalThis.zakumFixtureLedger = () => ({ inventory: inventoryIds(), saleEligible: inventory.filter(eligibleForSale).map(item => item.id),
    operations: { ...operations }, campInventory });
  requestAnimationFrame(function observeStatus() {
    const status = document.getElementById('tuohuang-farm-controls')?.shadowRoot?.querySelector('[role=status]');
    if (!status) return requestAnimationFrame(observeStatus);
    const counts = new Set();
    new MutationObserver(() => {
      const count = status.textContent.match(/已領取通關寶箱，完成 (\d+) 場單人炎魔並返回獵人營地。/u)?.[1];
      if (count && !counts.has(count)) {
        counts.add(count);
        write(`完成計數 ${count}`);
      }
    }).observe(status, { childList: true });
  });
  let fighting = false;
  let encounter;
  let round = 0;
  const openRoomKey = 'zakum-fixture-choose';
  const roomPoints = [[], [[0, 2570], [-330, 2420], [330, 2420], [0, 2250]],
    [[-420, 1690], [420, 1690], [0, 1430]], [[-400, 890], [400, 890], [400, 650], [-400, 650]], [[125, -220]]];
  const gateY = [0, 1790, 960, 200];

  window.addEventListener('keydown', event => {
    if (/^Arrow/u.test(event.code)) keys.add(event.code);
    if (event.code === 'KeyF' && hud.querySelector('#cv') && !modal.childElementCount) openMerchant();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));

  function camp() {
    modal.replaceChildren();
    hud.innerHTML = `<div class="oh-status"><span class="jb">暗影神偷</span></div>
      <button type="button">出發拓荒</button><button type="button" class="u2h-bingo" aria-label="拓荒委託">拓荒委託</button><button type="button">角色</button>
      <canvas id="cv" width="780" height="600"></canvas>`;
    const canvas = hud.querySelector('canvas');
    const wide = variant === 'high-dpi-entry';
    const width = wide ? 1280 : 780;
    const height = wide ? 720 : 600;
    const dpr = wide ? devicePixelRatio : 1;
    const scale = wide ? 1.2 : 1;
    const door = wide ? { x: width * .67 + .35, y: height * .59 + .63 } : { x: 215, y: 310 };
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#453620';
    ctx.fillRect(0, 0, width, height);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '12px "PMingLiU","新細明體","Microsoft JhengHei",sans-serif';
    for (const [x, y, name, type] of [[door.x / scale, door.y / scale + 2, '副本入口', '組隊副本'], [540 / scale, 262 / scale, '摩根', '裝備商人']]) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(x - 26, y, 52, 15);
      ctx.fillRect(x - 26, y + 17, 52, 15);
      ctx.fillStyle = '#ffff00';
      ctx.fillText(name, x, y + 8);
      ctx.fillText(type, x, y + 25);
    }
    canvas.addEventListener('pointerdown', event => {
      const rect = canvas.getBoundingClientRect();
      const canvasX = event.clientX - rect.left;
      const canvasY = event.clientY - rect.top;
      if (Math.abs(canvasX - door.x) < 44 * scale && canvasY > door.y - 170 * scale && canvasY < door.y + 10 * scale) {
        write('副本入口');
        room();
      } else if (Math.abs(canvasX - 540) < 44) openMerchant();
      else write('誤點營地');
    });
    hud.querySelectorAll('button').forEach(button => button.addEventListener('click', () => write(`營地按鈕 ${button.textContent}`)));
    hud.querySelector('.u2h-bingo').addEventListener('click', () => {
      operations.openCommission += 1;
      modal.innerHTML = '<div class="u2-scr-bingo"><button>交付裝備</button></div>';
      modal.querySelector('button').addEventListener('click', () => { operations.deliver += 1; inventory.pop(); });
    });
    if (round) {
      const returnedRound = round;
      campInventory.push({ round: returnedRound, time: '回營', ids: inventoryIds() });
      setTimeout(() => campInventory.push({ round: returnedRound, time: '回營後', ids: inventoryIds() }), 300);
    }
  }

  function openMerchant() {
    operations.openMerchant += 1;
    modal.innerHTML = '<section class="u2-scr-shop" aria-label="摩根 的商店"><button>一鍵賣裝備</button></section>';
    modal.querySelector('button').addEventListener('click', () => {
      operations.listSale += 1;
      modal.insertAdjacentHTML('beforeend', '<section class="u2-scr-bulk"><button>確認販售</button></section>');
      modal.querySelector('.u2-scr-bulk button').addEventListener('click', () => {
        operations.confirmSale += 1;
        for (let i = inventory.length - 1; i >= 0; i -= 1) if (eligibleForSale(inventory[i])) inventory.splice(i, 1);
      });
    });
  }

  function room() {
    const state = { phase: 'idle', stage: '其他關卡', difficulty: '普通', sheet: '' };
    const panel = document.createElement('section');
    panel.className = 'crm crm-st';
    modal.append(panel);
    const show = () => {
      panel.dataset.phase = state.phase;
      panel.dataset.sologo = state.stage === '殘暴炎魔' && state.phase === 'search' ? '1' : '';
      const inRoom = state.phase !== 'idle';
      const title = state.phase === 'room' ? '組隊房間' : inRoom ? '等待隊友　密碼房' : '組隊大廳';
      panel.innerHTML = `<div class="cv-ttl">${title}</div>
        <div class="cv-where">${inRoom ? `<button class="cv-banner cv-stgbtn" data-act="stage"><b>${state.stage}・${state.difficulty} ×${state.difficulty === '普通' ? 1 : 3}</b><s>換關卡</s></button>` : ''}</div>
        <div class="cv-cards">${inRoom ? '<button class="pc me" data-who="self"><b class="pc-tab">暗影神偷</b></button>' : ''}
          ${state.phase === 'room' ? '<button class="pc" data-who="else">陌生人</button>' : ''}</div>
        <div class="cv-lobby">${state.error ? `<div class="lb-tx msg">${state.error}</div>` : ''}
          ${inRoom ? '' : '<button data-act="codeopen">密碼房</button><button data-act="create">建立房間</button><button data-act="random">隨機匹配</button>'}</div>
        ${inRoom ? '<button class="u2p-go cv-go" data-act="start">出發<small>一個人挑戰</small></button>' : ''}
        <aside class="cv-sheet" ${state.sheet ? '' : 'hidden'}><h2>${state.sheet}</h2>
          ${state.sheet === '密碼房' ? '<input data-code maxlength="8"><button data-act="codego">進入密碼房</button>' : ''}
          ${state.sheet === '換關卡' ? `<button class="cv-stg ${state.stage === '殘暴炎魔' ? 'on' : ''}" data-stg="raid-z"><span class="tx">殘暴炎魔<small>建議 Lv.120～150</small></span></button>
            <button data-df="1" class="${state.difficulty === '普通' ? 'on' : ''}">普通</button>
            <button data-df="4" class="${state.difficulty === '煉獄' ? 'on' : ''}">煉獄</button>
            <button data-act="close">關閉</button>` : ''}</aside>`;
    };
    panel.addEventListener('click', event => {
      const action = event.target.closest('[data-act]')?.dataset.act;
      const stage = event.target.closest('[data-stg]');
      const difficulty = event.target.closest('[data-df]');
      if (stage) { state.stage = '殘暴炎魔'; write('選殘暴炎魔'); }
      if (difficulty) { state.difficulty = difficulty.innerText; write(`選難度 ${state.difficulty}`); }
      if (action === 'codeopen') { state.sheet = '密碼房'; write('密碼房'); }
      if (action === 'codego') {
        const input = panel.querySelector('[data-code]');
        if (!/^[a-z\d]{8}$/u.test(input.value)) { state.error = '密碼格式錯誤'; return show(); }
        if (roomCodes.has(input.value)) write('不允許的房間操作 重用密碼');
        roomCodes.add(input.value);
        state.sheet = '';
        state.phase = variant === 'party' ? 'room' : 'search';
        write('私房就緒');
      }
      if (action === 'stage') state.sheet = '換關卡';
      if (action === 'close') state.sheet = '';
      if (action === 'start') {
        write('單人出發');
        if (variant === 'daily') { state.error = '今天的 10 場已經打完了，明天再來'; return show(); }
        return battle();
      }
      if (['create', 'random'].includes(action)) write(`不允許的房間操作 ${action}`);
      show();
    });
    show();
  }

  function battle(startAtReward = false, party = false) {
    modal.replaceChildren();
    hud.innerHTML = `<section class="ih"><div class="ih-next"></div>
      <div class="ix-ann"></div>
      <div class="ix-team" ${party ? '' : 'hidden'}>隊伍</div><div class="ix-mini"><canvas width="132" height="104"></canvas></div></section>`;
    const canvas = hud.querySelector('canvas');
    encounter = { x: 0, y: 2860, stage: 1, seen: new Set(), next: hud.querySelector('.ih-next'),
      announce: hud.querySelector('.ix-ann'), ctx: canvas.getContext('2d'), missingUntil: 0, modalUntil: 0 };
    fighting = false;
    if (startAtReward) reward(true);
    else {
      modal.innerHTML = `<div class="modal-layer ic-dim"><section class="ic-win"><h2 class="ic-title">選一個起手技能</h2>
        <button class="ic-card"><span class="ic-name">瞬步連擊</span></button>
        <button class="ic-card"><span class="ic-name">迴旋斬</span></button></section></div>`;
      modal.querySelectorAll('.ic-card').forEach(button => button.addEventListener('click', () => {
        button.classList.add('chosen');
        write(`起手選卡 ${button.innerText}`);
        modal.replaceChildren();
        encounter.announce.innerHTML = '<div class="ix-ann-in intro"><b><span>殘暴炎魔祭壇</span></b></div>';
        fighting = true;
      }));
    }
    paint();
  }

  function paint() {
    const e = encounter;
    const { ctx } = e;
    const k = (104 - 12) / 4095;
    const dot = (x, y, r, fill) => {
      ctx.beginPath();
      ctx.arc(66 + x * k, 52 + (y - 912.5) * k, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    ctx.fillStyle = '#363638';
    ctx.fillRect(0, 0, 132, 104);
    for (const [index, [x, y]] of roomPoints[e.stage].entries()) {
      if (!e.seen.has(index)) dot(x, y, e.stage >= 3 ? 4 : 1.5, e.stage >= 3 ? '#ff3b3b' : '#ff4a4a');
    }
    if (performance.now() > e.missingUntil) dot(e.x, e.y, 3, '#ffffff');
  }

  setInterval(() => {
    if (!fighting) return;
    const e = encounter;
    const now = performance.now();
    if (e.modalUntil && now >= e.modalUntil) {
      e.modalUntil = 0;
      modal.replaceChildren();
    }
    if ((e.modalUntil || now < e.missingUntil) && keys.size && now > Math.max(e.modalUntil, e.missingUntil) - 520) {
      write('遮擋期間仍走位');
    }
    const [oldX, oldY] = [e.x, e.y];
    if (!e.modalUntil && now >= e.missingUntil) {
      e.x += (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * 20;
      e.y += (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))) * 20;
    }
    const gateOpen = e.seen.size === roomPoints[e.stage].length;
    if (e.stage < 4 && e.y < gateY[e.stage] && (!gateOpen || Math.abs(e.x) > 60)) { e.x = oldX; e.y = oldY; }
    for (const [i, [x, y]] of roomPoints[e.stage].entries()) {
      if (!e.seen.has(i) && Math.hypot(e.x - x, e.y - y) < 95) { e.seen.add(i); write(`第 ${e.stage} 關目標 ${i + 1}`); }
    }
    if (e.stage < 4 && e.seen.size === roomPoints[e.stage].length) {
      e.next.innerText = `門開了：往北到下一區`;
      if (e.y < gateY[e.stage]) {
        write(`穿門 ${e.stage}`);
        e.stage += 1;
        e.seen.clear();
        e.next.innerText = '';
        if (e.stage === 2) { write('白點暫時消失'); e.missingUntil = now + 780; }
        if (e.stage === 4) {
          write('經過第三門時有對話');
          e.modalUntil = now + 780;
          modal.innerHTML = '<div class="modal-layer">請等一下</div>';
          e.announce.innerHTML = '';
        }
      }
    } else if (e.stage === 3) e.next.innerText = `封印圖騰 ${e.seen.size}／4`;
    else if (e.stage < 3) e.next.innerText = `第 ${e.stage} 關：剩 ${roomPoints[e.stage].length - e.seen.size} 隻`;
    if (e.stage === 4 && e.seen.size) {
      fighting = false;
      e.announce.innerHTML = '<div class="ix-ann-in good"><b><span>討伐成功</span></b></div>';
      if (variant === 'defeat') result(false);
      else setTimeout(() => reward(), 400);
    }
    paint();
  }, 25);

  function reward(syntheticExisting = false) {
    const alreadyPicked = variant === 'reload' && sessionStorage.getItem(openRoomKey);
    modal.innerHTML = `<div class="modal-layer ic-dim"><div class="rc-wrap"><div class="rc-win">
      <div class="rc-plate">通關寶箱</div><div class="rc-clock">${alreadyPicked ? '' : '剩 15 秒'}</div>
      <div class="rc-row">${[0, 1, 2, 3].map(i => `<button class="rc-seat${alreadyPicked && i === 1 ? ' mine taken' : i === 0 ? ' taken' : ''}"><span class="rc-who">選這個</span><span class="rc-item"></span></button>`).join('')}</div>
      <div class="rc-info">${alreadyPicked ? '開箱中…' : '金、銀、銅、木寶箱各一個，翻開前看不出來。選一個，時間到一起翻開。'}</div>
      <button class="rc-ok" hidden>再試一次</button><button class="rc-ok" hidden>收下</button></div></div></div>`;
    const root = modal.querySelector('.rc-win');
    const seats = [...root.querySelectorAll('.rc-seat')];
    const info = root.querySelector('.rc-info');
    const [retry, take] = root.querySelectorAll('.rc-ok');
    let chosen = Boolean(alreadyPicked);
    let selected = null;
    let retried = false;
    const reveal = () => {
      setTimeout(() => {
        if (variant === 'network' || variant === 'network-recovery' && !retried) {
          retry.hidden = false;
          take.hidden = false;
          take.innerText = '離開';
          info.innerText = '網路連不上，寶箱還沒開成。';
          return;
        }
        selected.classList.add('open');
        selected.querySelector('.rc-item').innerText = '獎勵裝備';
        info.innerText = '你開到：獎勵裝備';
        write(`自己開到 寶箱綠裝-${round + 1}`);
        take.innerText = '收下';
        take.hidden = false;
      }, 720);
    };
    seats.forEach((seat, i) => seat.addEventListener('click', () => {
      write(`選箱 ${i + 1}`);
      if (chosen || i === 0) return;
      chosen = true;
      selected = seat;
      if (variant === 'reload') sessionStorage.setItem(openRoomKey, '1');
      seat.classList.add('mine', 'taken');
      root.querySelector('.rc-clock').innerText = '';
      info.innerText = '開箱中…';
      if (['reload', 'stop-reward'].includes(variant) || syntheticExisting) return;
      reveal();
    }));
    retry.addEventListener('click', () => {
      write('重試');
      retried = true;
      retry.hidden = take.hidden = true;
      info.innerText = '開箱中…';
      reveal();
    });
    take.addEventListener('click', () => {
      write(take.innerText);
      result(true);
    });
  }

  function result(won) {
    modal.replaceChildren();
    if (won) {
      inventory.push({ id: `寶箱綠裝-${round + 1}`, tier: 0 });
      write(`單人結算 ${round + 1}`);
    }
    const panel = document.createElement('div');
    panel.className = 'u2-scr-result';
    panel.innerHTML = `<div class="ir2 ${won ? 'win' : 'lose'}"><div class="ttl">
      <b><span>${won ? '討伐成功' : '倒下了'}</span></b><i>殘暴炎魔祭壇</i></div>
      <button data-act="back">回到獵人營地</button><button>一鍵賣裝備</button></div>`;
    app.append(panel);
    panel.querySelector('[data-act="back"]').addEventListener('click', () => {
      write(`回營 ${++round}`);
      panel.remove();
      camp();
    });
    panel.querySelector('button:last-child').addEventListener('click', () => write('販售'));
  }

  if (variant === 'existing-party') battle(true, true);
  else if (variant === 'reload' && sessionStorage.getItem(openRoomKey)) battle(true);
  else camp();
})();
