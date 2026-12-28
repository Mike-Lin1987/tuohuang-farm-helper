(() => {
  'use strict';
  const options = new URLSearchParams(location.search);
  const mini = document.querySelector('.ix-mini');
  const canvas = mini.querySelector('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const mapName = '黃昏的勇士之村';
  // 離線測試只畫與辨識相關的幾何，實際輸入仍須由角色步行穿越步道。
  const rooms = [
    [95, 385, 50, 32], [318, 238, 92, 68], [268, 205, 52, 40], [362, 272, 56, 42],
    [262, 78, 78, 36], [378, 356, 30, 24], [328, 398, 30, 24], [266, 424, 30, 24],
    [214, 436, 32, 24], [492, 286, 40, 28], [556, 168, 46, 32], [462, 64, 86, 40],
  ];
  const roads = [
    [128, 358, 165, 320, 20], [165, 320, 205, 282, 20], [205, 282, 245, 254, 20],
    [292, 174, 278, 114, 8], [352, 300, 372, 338, 16], [378, 356, 328, 398, 14],
    [328, 398, 266, 424, 14], [266, 424, 214, 436, 14], [404, 246, 440, 254, 17],
    [440, 254, 468, 268, 17], [404, 350, 462, 300, 8], [512, 264, 534, 226, 8],
    [534, 226, 550, 196, 18], [540, 142, 516, 116, 12], [516, 116, 498, 96, 12],
  ];
  const pillars = [[262, 196], [338, 198], [246, 236], [396, 262], [330, 292], [372, 290],
    [410, 50], [516, 54], [466, 94]];
  const targets = [
    [262, 78, '守關王：寒風蕭瑟的墓地'], [214, 436, '守關王：挖掘地區最底層'],
    [556, 168, '守關王：幽靈之地'], [462, 64, '最終決戰：戰士們的決戰之地'],
  ];
  const rides = [
    { id: 'a', from: [300, 300], to: [196, 438], speed: 75, both: true },
    { id: 'b', from: [330, 84], to: [392, 66], speed: 75, both: true },
    { id: 'c', from: [214, 92], to: [234, 426], speed: 130 },
    { id: 'd', from: [238, 444], to: [524, 178], speed: 130 },
  ];
  const steps = rides.flatMap(ride => ride.both ? [ride, { ...ride, from: ride.to, to: ride.from }] : [ride]);
  const avatar = {
    x: Number(options.get('x') ?? 318), y: Number(options.get('y') ?? 215),
    target: Number(options.get('target') ?? 0), zoom: Number(options.get('zoom') ?? 1),
    terrain: !options.has('wrongTerrain'), showRing: !options.has('pointerOnly'),
    showPointer: !options.has('ringOnly'), player: 'single', presses: 0, collisions: 0,
    directions: [], trace: [], rides: [], ready: options.get('ropes') ?? '', blocked: options.get('blocked') ?? '',
    keysOtherThanMovement: [], lastMotionAt: 0, cards: 0, groundBlocked: false, loot: [], taken: [],
  };
  const ellipse = (point, [cx, cy, rx, ry]) => ((point.x - cx) / rx) ** 2 + ((point.y - cy) / ry) ** 2 <= 1;
  const roadContains = (point, [ax, ay, bx, by, radius]) => {
    const dx = bx - ax;
    const dy = by - ay;
    const progress = Math.min(1, Math.max(0, ((point.x - ax) * dx + (point.y - ay) * dy) / (dx ** 2 + dy ** 2)));
    return Math.hypot(point.x - ax - dx * progress, point.y - ay - dy * progress) <= radius;
  };
  const walkable = point => (rooms.some(room => ellipse(point, room)) || roads.some(road => roadContains(point, road))) &&
    pillars.every(([x, y]) => Math.hypot(point.x - x, point.y - y) >= 4.2);
  const speed = Number(options.get('speed') ?? 46);
  const ready = (ride, time) => avatar.ready.includes(ride.id) && time >= (ride.cooldown ?? 0);
  let flight = null;
  let touching = null;

  avatar.openCard = () => {
    const modal = document.getElementById('modal');
    modal.innerHTML = '<div class="ic-win" role="dialog"><h2 class="ic-title">本局等級提升</h2>' +
      '<button class="ic-card" data-tier="2"><span class="ic-tag">強化</span><span class="ic-name">龍神咆哮</span>' +
      '<span class="ic-bar-t">Lv. 2 → 3</span></button></div>';
    modal.querySelector('button').onclick = () => { avatar.cards++; modal.replaceChildren(); };
  };
  avatar.showBoss = (phase, x, y) => {
    avatar.boss = { x, y };
    const bar = document.querySelector('.ih-boss');
    bar.hidden = false;
    bar.querySelector('.ih-boss-n').textContent = `${phase === 3 ? '最終 ' : ''}BOSS・回放首領　Lv.${[172, 178, 184, 190][phase]}`;
    bar.querySelector('.ih-boss-p').textContent = '100%';
  };
  avatar.setHealth = health => { document.querySelector('.ih-st .num').textContent = `${health}/100`; };

  avatar.resize = zoom => {
    avatar.zoom = zoom;
    const width = options.has('compact') ? 132 : 310;
    const height = options.has('compact') ? 104 : 250;
    const backing = Math.min(devicePixelRatio, 2) * zoom;
    mini.classList.toggle('big', zoom > 1);
    mini.style.transform = zoom > 1 ? `scale(${zoom})` : '';
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * backing);
    canvas.height = Math.round(height * backing);
    draw();
  };

  function draw() {
    const ratio = Math.min(devicePixelRatio, 2) * Math.min(avatar.zoom, 1.3 * avatar.zoom ** 0.4);
    const w = canvas.width / ratio;
    const h = canvas.height / ratio;
    const scale = Math.min((w - 12) / 557, (h - 12) / 436);
    const mx = x => w / 2 + (x - 323.5) * scale;
    const my = y => h / 2 + (y - 242) * scale;
    const paint = (x, y, rx, ry, fill, rim, strokeWidth) => {
      context.beginPath();
      context.ellipse(mx(x), my(y), rx, ry, 0, 0, Math.PI * 2);
      context.fillStyle = fill;
      context.fill();
      if (rim) {
        context.lineWidth = strokeWidth;
        context.strokeStyle = rim;
        context.stroke();
      }
    };
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, w, h);
    const ground = (x, y, rx, ry) => paint(x, y, rx * scale, ry * scale, 'rgba(255,255,255,.10)');
    if (avatar.terrain) {
      rooms.forEach(room => ground(...room));
      roads.forEach(([ax, ay, bx, by, r]) => ground((ax + bx) / 2, (ay + by) / 2,
        Math.abs(ax - bx) / 2 + r, Math.abs(ay - by) / 2 + r));
    } else ground(323, 242, 255, 180);
    const now = performance.now();
    for (const ride of rides) {
      const [x, y] = ride.from;
      const [endX, endY] = ride.to;
      const alpha = ready(ride, now) ? 0.95 : 0.32;
      context.globalAlpha = alpha;
      const color = ride.both ? '#8fe6ff' : '#ffe08a';
      context.beginPath();
      context.moveTo(mx(x), my(y));
      context.lineTo(mx(endX), my(endY));
      context.lineWidth = 1.4;
      context.strokeStyle = color;
      context.setLineDash([3.2, 2.6]);
      context.stroke();
      context.setLineDash([]);
      paint(x, y, 2, 2, color);
      if (ride.both) paint(endX, endY, 2, 2, color);
      context.globalAlpha = 1;
    }
    const target = targets[avatar.target];
    if (avatar.showRing && target) {
      const [x, y] = target;
      paint(x, y, 6.6, 6.6, 'rgba(12,16,24,.85)', '#ff6a5a', 1.6);
      context.fillStyle = '#ff6a5a';
      context.font = '900 8px "Microsoft JhengHei", sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('王', mx(x), my(y) + 0.5);
    }
    if (avatar.boss) paint(avatar.boss.x, avatar.boss.y, 4.4, 4.4, '#ff3b3b', '#101820', 1.35);
    for (const drop of avatar.loot) {
      const potion = drop.kind === 'potion';
      const color = potion ? '#eef5ff' : '#57e885';
      const radius = potion ? 4.2 : 5;
      paint(drop.x, drop.y, radius, radius, 'rgba(12,16,24,.85)', color, potion ? 1.3 : 2.1);
      paint(drop.x, drop.y, 1.8, 1.8, potion ? '#fa5757' : color);
    }
    if (avatar.player !== 'missing') paint(avatar.x, avatar.y, 3, 3, '#fff', 'rgba(0,0,0,.8)', 1.2);
    if (avatar.player === 'double') paint(avatar.x + 22, avatar.y + 4, 3, 3, '#fff', 'rgba(0,0,0,.8)', 1.2);
    const root = document.querySelector('#pointer');
    const distant = target && Math.hypot(avatar.x - target[0], avatar.y - target[1]) > 43;
    if (distant && avatar.showPointer) {
      if (!root.firstElementChild) root.innerHTML = '<div class="ix-cp ev"><i class="ic"><b>王</b></i></div>';
      root.firstElementChild.title = target[2];
    } else root.replaceChildren();
    const hint = document.querySelector('#rope-hint');
    const ropeHint = options.get('hint');
    if (ropeHint === 'c' || ropeHint === 'd') {
      if (!hint.firstElementChild) hint.innerHTML = '<div class="ix-cp ev"><i class="ic"><b>索</b></i></div>';
      hint.firstElementChild.title = `直達滑索（到${ropeHint === 'c' ? '挖掘地區最底層' : '幽靈之地'}）`;
      hint.firstElementChild.style.left = '220px';
    }
  }

  if (options.has('intro')) {
    const intro = document.querySelector('.ix-ann');
    intro.innerHTML = '<div class="ix-ann-in intro"><b><span></span></b></div>';
    intro.querySelector('span').textContent = options.get('intro') || mapName;
  }
  const keys = new Set();
  document.addEventListener('keydown', ({ code, isTrusted }) => {
    if (isTrusted) return;
    if (!/^Arrow/u.test(code)) {
      avatar.keysOtherThanMovement.push(code);
      return;
    }
    keys.add(code);
    avatar.presses++;
    avatar.directions = [...keys];
  });
  document.addEventListener('keyup', ({ code }) => {
    keys.delete(code);
    avatar.directions = [...keys];
  });
  let previous = performance.now();
  setInterval(() => {
    const now = performance.now();
    const elapsed = Math.min(now - previous, 32) / 1000;
    previous = now;
    if (flight) {
      const { ride, length } = flight;
      flight.progress = Math.min(length, flight.progress + ride.speed * elapsed);
      const fraction = flight.progress / length;
      avatar.x = ride.from[0] + fraction * (ride.to[0] - ride.from[0]);
      avatar.y = ride.from[1] + fraction * (ride.to[1] - ride.from[1]);
      avatar.trace.push([avatar.x, avatar.y]);
      avatar.lastMotionAt = now;
      if (fraction === 1) {
        rides.find(item => item.id === ride.id).cooldown = now + 8000;
        avatar.rides.push({ id: ride.id, type: 'arrive', x: avatar.x, y: avatar.y, at: now });
        flight = null;
      }
      return;
    }
    const entered = steps.find(ride => ready(rides.find(item => item.id === ride.id), now) &&
      !avatar.blocked.includes(ride.id) && ellipse(avatar, [...ride.from, 3.2, 2.56]));
    if (!entered) touching = null;
    else if (touching?.ride !== entered) touching = { ride: entered, at: now };
    else if (now - touching.at >= 105) {
      const length = Math.hypot(entered.to[0] - entered.from[0], entered.to[1] - entered.from[1]);
      flight = { ride: entered, length, progress: 0 };
      avatar.rides.push({ id: entered.id, type: 'start', x: avatar.x, y: avatar.y, at: now });
      touching = null;
      return;
    }
    const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    const length = Math.hypot(dx, dy);
    if (!length || avatar.groundBlocked) return;
    const next = { x: avatar.x + dx * speed * elapsed / length, y: avatar.y + dy * speed * elapsed / length };
    if (!walkable(next)) {
      avatar.collisions++;
      return;
    }
    Object.assign(avatar, next);
    avatar.lastMotionAt = now;
    avatar.trace.push([avatar.x, avatar.y]);
    avatar.loot = avatar.loot.filter(drop => {
      if (Math.hypot(drop.x - avatar.x, drop.y - avatar.y) > 3) return true;
      avatar.taken.push(drop);
      if (drop.kind === 'potion') avatar.setHealth(100);
      return false;
    });
  }, 16);
  avatar.resize(avatar.zoom);
  setInterval(draw, 200);
  window.villageReplay = avatar;
})();
