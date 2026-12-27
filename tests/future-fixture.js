(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const options = new URLSearchParams(location.search);
  const map = $('#map');
  const mini = $('.ix-mini');
  const feed = $('.ix-feed');
  const announcement = $('.ix-ann');
  const modal = $('#modal');
  const [mapWidth, mapHeight] = options.has('compact') ? [132, 104] : [311, 247];
  const fixture = {
    x: Number(options.get('x') || 250), y: Number(options.get('y') || 128),
    speed: Number(options.get('speed') || 39), directions: [], trace: [], collisions: 0, presses: 0, cards: 0,
    vaults: [
      { name: '精靈基地', x: 198, y: 338, guard: '上級騎士B', gx: 222, gy: 335, edge: '左下' },
      { name: '武器庫', x: 345, y: 334, guard: '上級騎士A', gx: 321, gy: 332, edge: '右' },
      { name: '秘密庭院', x: 258, y: 413, guard: '上級騎士D', gx: 262, gy: 389, edge: '下' },
    ],
    zoom: 1, position: 'single', terrain: !options.has('other-terrain'), boss: false, decoy: false,
  };
  const entry = [[246, 154], [224, 192], [200, 228], [190, 250], [228, 276]];
  const hall = [[312, 384], [352, 400], [397, 385], [424, 356], [443, 320], [460, 289], [480, 262]];
  const rooms = [[250, 128, 60, 30], [275, 325, 62, 72], [490, 250, 37, 29],
    [198, 338, 23, 23], [345, 334, 23, 23], [258, 413, 23, 23]];
  const channels = [entry, hall].flatMap((path, index) => path.slice(1).map(([x, y], i) =>
    [path[i][0], path[i][1], x, y, index === 0 ? 20 : 22]));
  const obstacles = [
    [232, 126, 86], [276, 116, 70], [273, 322, 150], [273, 306.64, 105], [273, 337.71, 100],
    [352.14, 390.71, 46], [402.36, 392.57, 46], [416.86, 350.64, 46], [451.14, 324.36, 46], [452.36, 283.64, 46],
  ];
  const ellipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const walkable = (x, y) => obstacles.every(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) > radius / 14) &&
    (rooms.some(room => ellipse(x, y, ...room)) || channels.some(([ax, ay, bx, by, radius]) => {
      const dx = bx - ax;
      const dy = by - ay;
      const nearest = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx ** 2 + dy ** 2)));
      return Math.hypot(x - (ax + dx * nearest), y - (ay + dy * nearest)) <= radius;
    }));

  let canvas;
  let ctx;
  function sizeMap(replacement = false) {
    if (replacement) mini.replaceChildren(document.createElement('canvas'));
    canvas = mini.querySelector('canvas');
    canvas.style.width = mini.style.width = `${mapWidth}px`;
    canvas.style.height = mini.style.height = `${mapHeight}px`;
    mini.classList.toggle('big', fixture.zoom > 1);
    mini.style.transform = fixture.zoom > 1 ? `scale(${fixture.zoom})` : '';
    const device = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(mapWidth * device * fixture.zoom);
    canvas.height = Math.round(mapHeight * device * fixture.zoom);
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    draw();
  }

  function draw() {
    if (!canvas.isConnected) return;
    const pixelRatio = Math.min(devicePixelRatio, 2) * Math.min(fixture.zoom, 1.3 * fixture.zoom ** 0.4);
    const w = canvas.width / pixelRatio;
    const h = canvas.height / pixelRatio;
    const scale = Math.min((w - 12) / 357, (h - 12) / 338);
    const mx = x => w / 2 + (x - 348.5) * scale;
    const my = y => h / 2 + (y - 267) * scale;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const paint = (x, y, rx, ry, color) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    const terrain = (x, y, rx, ry) => paint(mx(x), my(y), rx * scale, ry * scale, 'rgba(255,255,255,.10)');
    if (fixture.terrain) {
      rooms.forEach(room => terrain(...room));
      for (const [ax, ay, bx, by, r] of channels) {
        terrain((ax + bx) / 2, (ay + by) / 2, Math.abs(ax - bx) / 2 + r, Math.abs(ay - by) / 2 + r);
      }
    } else terrain(348, 267, 151, 119);
    const marker = (x, y, radius, stroke, fill, width = 1.6) => {
      paint(mx(x), my(y), radius, radius, fill);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    for (const vault of fixture.vaults) {
      if (vault.stage === 'guard') marker(vault.gx, vault.gy, 3.6, '#1f1720', '#ff3b3b', 1);
      if (vault.stage !== 'ready') continue;
      marker(vault.x, vault.y, 6.6, '#ffd23c', 'rgba(12,16,24,.85)');
      ctx.font = '900 8px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23c';
      ctx.fillText('庫', mx(vault.x), my(vault.y) + 0.5);
    }
    if (fixture.decoy) {
      marker(fixture.x + 38, fixture.y - 34, 5, '#43caff', '#0c1018');
      marker(345, 334, 6.6, '#ffd23c', '#0c1018');
      marker(258, 413, 6.6, '#ffc83c', '#0c1018');
    }
    if (fixture.loot) {
      const { x, y } = fixture.loot;
      marker(x, y, 5, '#55ffaa', 'rgba(12,16,24,.85)');
      paint(mx(x), my(y), 2.2, 2.2, '#55ffaa');
    }
    if (fixture.boss) {
      marker(490, 250, 4.5, '#1f1720', '#ff3b3b', 1);
      marker(468, 262, 3.4, '#1f1720', '#ff3b3b', 1);
    }
    if (fixture.position === 'overlap') {
      const halfPixel = value => (Math.floor(value * pixelRatio) + 0.5) / pixelRatio;
      const x = halfPixel(mx(fixture.x));
      const y = halfPixel(my(fixture.y));
      paint(x - 4, y, 5, 5, 'rgba(12,16,24,.82)');
      ctx.strokeStyle = '#55ffaa';
      ctx.lineWidth = 2.3;
      ctx.stroke();
      paint(x, y, 3, 3, '#fff');
      ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (fixture.position !== 'missing') marker(fixture.x, fixture.y, 3, '#181820', '#fff', 1.2);
    if (fixture.position === 'double') marker(fixture.x + 19, fixture.y - 21, 3, '#181820', '#fff', 1.2);
    $('#pointers').replaceChildren(...fixture.vaults.filter(vault => vault.pointer &&
      vault.stage === 'ready' && Math.hypot(vault.x - fixture.x, vault.y - fixture.y) > 52).map(vault => {
      const marker = document.createElement('div');
      marker.className = 'ix-cp ev';
      marker.title = `${vault.name}寶物庫`;
      marker.innerHTML = '<i class="ic"><b>庫</b></i>';
      return marker;
    }));
  }

  function line(text, kind = 'good') {
    const row = document.createElement('div');
    row.className = `ix-row ${kind}`;
    const span = document.createElement('span');
    span.className = 'tx';
    span.textContent = text;
    row.append(span);
    feed.append(row);
    return row;
  }

  fixture.intro = (text, kind = 'intro', subtitle = '') => {
    announcement.innerHTML = '<div class="ix-ann-in"><b><span></span><small></small></b></div>';
    const banner = announcement.firstElementChild;
    banner.classList.add(kind);
    banner.querySelector('span').textContent = text;
    banner.querySelector('small').textContent = subtitle;
  };
  fixture.clearHints = () => { announcement.replaceChildren(); feed.replaceChildren(); };
  fixture.guard = (index, visible = true) => {
    const vault = fixture.vaults[index];
    vault.stage = 'guard';
    if (visible) line(`${vault.guard}守在${vault.edge}邊的${vault.name}：打倒牠才能開寶物庫`, 'warn');
  };
  fixture.ready = (index, hint = 'feed') => {
    const vault = fixture.vaults[index];
    vault.stage = 'ready';
    vault.pointer = hint === 'pointer';
    if (hint === 'feed') line(`${vault.name}的寶物庫沒人守了：站進藍圈守住 12 秒就打得開（飾品卷軸）`);
  };
  fixture.charge = seconds => line(seconds === 12 ? '開庫中：守住 12 秒' : `開庫中：還要 ${seconds} 秒`);
  fixture.open = index => {
    const vault = fixture.vaults[index];
    vault.stage = 'opened';
    fixture.intro(`${vault.name}的寶物庫打開了`, 'good');
  };
  fixture.startBoss = (hint = 'announcement') => {
    fixture.boss = true;
    if (hint === 'announcement') fixture.intro('最終決戰', 'boss', '前往榮譽殿堂，迎戰最終 BOSS');
    else {
      $('.ih-boss-n').textContent = '最終 BOSS・上級騎士E　Lv.170';
      $('.ih-boss').hidden = false;
    }
  };
  fixture.finishBoss = () => {
    fixture.boss = false;
    $('.ih-boss').hidden = true;
    fixture.intro('最終 BOSS 擊破', 'good');
  };
  fixture.wave = text => { $('.ih-next').textContent = text; };
  fixture.showTeam = () => $('.ih')?.append(Object.assign(document.createElement('p'), {
    innerText: '隊伍', className: 'ix-team',
  }));
  fixture.hideTeam = () => $('.ix-team')?.remove();
  fixture.clearCrewSignal = () => {
    $('.ix-comm')?.remove();
    mini.classList.remove('tap');
  };
  fixture.resize = (zoom, replace = false) => { fixture.zoom = zoom; sizeMap(replace); };
  fixture.openCard = () => {
    modal.innerHTML = '<div class="ic-win" role="dialog"><h2 class="ic-title">本局等級提升</h2>' +
      '<button class="ic-card" data-tier="2"><span class="ic-tag">強化</span><span class="ic-name">龍神咆哮</span>' +
      '<span class="ic-bar-t">Lv. 2 → 3</span></button></div>';
    modal.querySelector('button').onclick = () => { fixture.cards += 1; modal.replaceChildren(); };
  };
  fixture.pause = () => {
    $('#windows').innerHTML = '<section class="u2-scr-pause"><div class="ip2"><button class="go" data-r="resume">繼續拓荒</button></div></section>';
    $('#windows button').onclick = () => $('#windows').replaceChildren();
  };
  fixture.result = () => {
    $('#hud').replaceChildren(Object.assign(document.createElement('div'), { className: 'oh-status',
      innerHTML: '<span class="jb">龍魔導</span>' }));
    map.remove();
    const result = document.createElement('div');
    result.className = 'u2-scr-result';
    result.innerHTML = '<section class="ir2"><div class="ttl"><i>未來之門</i></div><button data-act="back">回營地</button></section>';
    $('#app').append(result);
    result.querySelector('button').onclick = () => {
      result.remove();
      const camp = document.createElement('button');
      camp.textContent = '出發拓荒';
      $('#hud').append(camp);
    };
  };
  if (options.has('two-vaults')) {
    fixture.ready(0, 'hidden');
    fixture.ready(1, 'hidden');
  }

  const keys = new Set();
  document.addEventListener('keydown', ({ code, isTrusted }) => {
    if (!/^Arrow/u.test(code) || isTrusted) return;
    fixture.presses += 1;
    keys.add(code);
    fixture.directions = [...keys];
  });
  document.addEventListener('keyup', ({ code }) => { keys.delete(code); fixture.directions = [...keys]; });
  let previous = performance.now();
  setInterval(() => {
    const now = performance.now();
    const step = fixture.speed * Math.min(now - previous, 35) / 1000;
    previous = now;
    if (fixture.blocked || !keys.size) return;
    const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    const size = Math.hypot(dx, dy);
    if (!size) return;
    const next = { x: fixture.x + dx * step / size, y: fixture.y + dy * step / size };
    if (!walkable(next.x, next.y)) { fixture.collisions += 1; return; }
    Object.assign(fixture, next);
    fixture.trace.push([fixture.x, fixture.y]);
  }, 16);
  if (options.has('intro')) fixture.intro(options.get('intro'));
  if (options.has('team')) fixture.showTeam();
  if (options.has('crew-signal')) {
    const addCrewSignal = () => {
      if (options.get('crew-signal') === 'tap') mini.classList.add('tap');
      else {
        const comm = document.createElement('div');
        comm.className = 'ix-comm';
        comm.hidden = true;
        comm.innerHTML = '<button data-sig="here">標記</button>';
        $('.ih')?.append(comm);
      }
    };
    const delay = Number(options.get('crew-delay') || 0);
    if (delay) setTimeout(addCrewSignal, delay);
    else addCrewSignal();
    setTimeout(() => fixture.startBoss('bar'), 240);
    setTimeout(() => fixture.showTeam(), 3000);
  }
  if (options.has('decoy')) fixture.decoy = true;
  sizeMap();
  setInterval(draw, 200);
  window.futureReplay = fixture;
})();
