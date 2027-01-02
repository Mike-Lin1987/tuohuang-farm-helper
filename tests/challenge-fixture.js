(() => {
  'use strict';

  const { raidFixture } = globalThis;
  const held = new Set();
  const gates = [[2130, 1830], [1310, 1000], [540, 230]];
  const dragonGround = [
    [-2875, 2900, -1925, 2900, 575], [-475, 2900, 475, 2900, 575], [1925, 2900, 2875, 2900, 575],
    [-325, 1350, 325, 1350, 575], [-2875, 1350, -1775, 1350, 575], [1775, 1350, 2875, 1350, 575],
    [-1350, -250, -950, -250, 650], [950, -250, 1350, -250, 650],
    [-1000, -1800, 1000, -1800, 545], [-915, -3170, -915, -1920, 520], [915, -3170, 915, -1920, 520],
    [-900, -3320, 900, -3320, 220],
  ];
  const drawAt = {
    shaolin: { width: 3020, height: 1870, centerY: 115 },
    zakum: { width: 1510, height: 4095, centerY: 912.5 },
    horntail: { width: 6900, height: 7165, centerY: -107.5 },
    pinkbean: { width: 2700, height: 1950, centerY: -125 },
  };
  let field;
  let previous = performance.now();

  function capsule(path, x, y, toX, toY, radius) {
    if (y === toY) {
      path.roundRect(Math.min(x, toX) - radius, y - radius, Math.abs(toX - x) + 2 * radius, 2 * radius, radius);
    } else {
      path.roundRect(x - radius, Math.min(y, toY) - radius, 2 * radius, Math.abs(toY - y) + 2 * radius, radius);
    }
  }

  function terrain(kind, opened) {
    const path = new Path2D();
    if (kind === 'shaolin') {
      path.roundRect(-760, -460, 1520, 1000, 120);
      path.roundRect(-1510, -370, 660, 820, 110);
      path.roundRect(850, -370, 660, 820, 110);
      path.roundRect(-470, -820, 940, 320, 90);
      capsule(path, -980, 40, -700, 40, 300);
      capsule(path, 700, 40, 980, 40, 300);
      capsule(path, 0, -520, 0, -420, 300);
      capsule(path, 0, 480, 0, 880, 170);
    } else if (kind === 'horntail') {
      for (const hall of dragonGround) capsule(path, ...hall);
    } else if (kind === 'pinkbean') {
      path.ellipse(0, -300, 1350, 800, 0, 0, Math.PI * 2);
      path.roundRect(-1350, -300, 2700, 1150, 60);
    } else {
      for (const [a, b, radius] of [[300, 2380, 260], [300, 2700, 260], [380, 1570, 280],
        [330, 770, 250], [560, -210, 190], [560, 60, 190], [420, -930, 160]]) {
        capsule(path, -a, b, a, b, radius);
      }
      for (const x of [-420, 420]) capsule(path, x, -800, x, -470, 335);
      for (const [from, to] of gates.slice(0, opened)) capsule(path, 0, from, 0, to, 95);
    }
    return path;
  }

  function drawTerrain(context, kind, opened) {
    const oval = (x, y, rx, ry) => {
      context.beginPath();
      context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      context.fill();
    };
    if (kind === 'shaolin') {
      oval(0, 40, 760, 500);
      oval(-1180, 40, 330, 410);
      oval(1180, 40, 330, 410);
      oval(0, -660, 470, 160);
      oval(-840, 40, 440, 300);
      oval(840, 40, 440, 300);
      oval(0, -470, 300, 350);
      oval(0, 680, 170, 370);
    } else if (kind === 'horntail') {
      for (const [x1, y1, x2, y2, radius] of dragonGround) {
        oval((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2 + radius, Math.abs(y2 - y1) / 2 + radius);
      }
    } else if (kind === 'pinkbean') {
      oval(0, -300, 1350, 800);
      oval(0, 275, 1350, 575);
    } else {
      for (const [a, b, radius] of [[300, 2380, 260], [300, 2700, 260], [380, 1570, 280],
        [330, 770, 250], [560, -210, 190], [560, 60, 190], [420, -930, 160]]) oval(0, b, a + radius, radius);
      for (const x of [-420, 420]) oval(x, -635, 335, 500);
      for (const [from, to] of gates.slice(0, opened)) oval(0, (from + to) / 2, 95, (from - to) / 2 + 95);
    }
  }

  function paint(time = performance.now()) {
    const { canvas, context, kind, ratio, player, entities, opened, warning } = field;
    const { width, height, centerY } = drawAt[kind];
    const worldScale = Math.min((canvas.width - 12 * ratio) / width, (canvas.height - 12 * ratio) / height);
    const projected = ({ x, y }) => ({ x: canvas.width / 2 + x * worldScale, y: canvas.height / 2 + (y - centerY) * worldScale });
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(worldScale, 0, 0, worldScale, canvas.width / 2, canvas.height / 2 - centerY * worldScale);
    context.fillStyle = 'rgba(255,255,255,.10)';
    if (!field.hideTerrain) drawTerrain(context, kind, opened);
    context.setTransform(1, 0, 0, 1, 0, 0);
    const dot = (point, radius, color, outline = null, ring = false, lineWidth = ring ? 1.6 : 1.2) => {
      const center = projected(point);
      context.beginPath();
      context.arc(center.x + (point.offsetX ?? 0) * ratio, center.y + (point.offsetY ?? 0) * ratio,
        radius * ratio, 0, Math.PI * 2);
      if (!ring) {
        context.fillStyle = color;
        context.fill();
      }
      if (outline || ring) {
        context.strokeStyle = outline ?? color;
        context.lineWidth = lineWidth * ratio;
        context.stroke();
      }
    };
    for (const entity of entities) {
      if (entity.type === 'boss') dot(entity, entity.radius ?? 3.2, '#ff3b3b', 'rgba(0,0,0,.75)');
      if (['台', '癒', '座'].includes(entity.type)) {
        const { x, y } = projected(entity);
        const color = { 台: '#6cc8ff', 癒: '#78ff96', 座: '#ff8ac4' }[entity.type];
        dot(entity, 6.6, 'rgba(12,16,24,.85)');
        dot(entity, 6.6, color, null, true);
        context.fillStyle = color;
        context.font = '900 ' + (ratio * 8) + 'px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(entity.type, x, y);
      }
      if (entity.type === 'enemy') dot(entity, 1.5, '#ff4a4a');
      if (entity.type === 'elite') dot(entity, 2.6, '#ff9a2e', 'rgba(0,0,0,.75)');
      if (entity.type === 'ring') dot(entity, 6, '#ff3b3b', null, true);
      if (entity.type === 'orange-ring') dot(entity, 6, '#ff9a2e', null, true);
      if (entity.type === 'ally') dot(entity, 3.2, '#5ff0d8', 'rgba(0,0,0,.75)');
      if (entity.type === 'down') dot(entity, 3.2, '#9aa4ae', 'rgba(0,0,0,.75)');
      if (entity.type === 'white') dot(entity, entity.radius ?? 3, entity.color ?? 'white', 'rgba(0,0,0,.75)');
      if (entity.type === 'potion') {
        const { offsetX = 0, offsetY = 0 } = entity;
        dot(entity, 4, 'rgba(12,16,24,.85)', 'rgba(255,255,255,.95)', false, 1.05);
        dot({ ...entity, offsetX: offsetX - 0.55, offsetY: offsetY - 1.25 }, 1.34, '#b1bdac');
        dot({ ...entity, offsetX: offsetX + 0.3, offsetY: offsetY + 0.6 }, 1.6, '#be2528');
      }
    }
    if (player) dot(player, field.playerRadius, 'white', 'rgba(0,0,0,.75)');
    if (warning && player) paintWarning(warning, player);
    field.lastPaint = time;
  }

  function paintWarning(warning, player) {
    const scene = document.getElementById('cv');
    const context = scene.getContext('2d');
    const x = scene.width * 0.5 + (warning.x - player.x) * scene.width / scene.clientWidth;
    const y = scene.height * 0.49 + (warning.y - player.y) * scene.height / scene.clientHeight;
    context.fillStyle = '#294b39';
    context.fillRect(0, 0, scene.width, scene.height);
    context.beginPath();
    if (warning.band) context.rect(x - 48, -10, 96, scene.height + 20);
    else context.ellipse(x, y, 100, 64, 0, 0, 2 * Math.PI);
    context.fillStyle = 'rgba(255,40,30,.27)';
    context.strokeStyle = '#f48458';
    context.lineWidth = 3;
    context.fill();
    context.stroke();
  }

  function dimensions(zoom, size) {
    const { canvas } = field;
    const css = size === 'small' ? [132, 104] : size === 'normal' ? [168, 132] : [236, 171];
    const dpr = Math.min(2, window.devicePixelRatio);
    const currentPaintScale = field.currentPaintScale || ['horntail', 'pinkbean'].includes(field.kind);
    field.ratio = dpr * (currentPaintScale ? Math.min(zoom, 1.3 * zoom ** 0.4) : zoom ** 0.4);
    for (const [index, axis] of ['width', 'height'].entries()) {
      canvas[axis] = Math.round(css[index] * dpr * zoom);
      canvas.style[axis] = css[index] + 'px';
    }
    const mini = canvas.closest('.ix-mini');
    mini.classList.toggle('big', zoom !== 1);
    mini.style.transform = zoom === 1 ? '' : 'scale(' + zoom + ')';
  }

  function addZoomControls(zoom, size, { delay = 350, max = 3.3 }) {
    const zooms = [1, 1.6, 2.4, 3.3];
    const { canvas } = field;
    const mini = canvas.closest('.ix-mini');
    const bar = mini.parentElement.querySelector('.ix-minibar');
    const events = document.getElementById('events');
    mini.style.width = 'max-content';
    Object.assign(bar.style, { position: 'fixed', top: '12px', right: '12px', zIndex: 1 });
    let index = zooms.indexOf(zoom);
    let changing = false;
    const [smaller, larger] = [-1, 1].map(step => {
      const button = document.createElement('button');
      button.dataset.mz = String(step);
      const label = step === 1 ? '小地圖放大' : '小地圖縮小';
      button.setAttribute('aria-label', label);
      button.textContent = label;
      button.addEventListener('click', () => {
        events.textContent += `小地圖按鈕 ${step}\n`;
        if (changing) {
          events.textContent += '前次小地圖倍率尚未更新\n';
          return;
        }
        changing = true;
        setTimeout(() => {
          if (!canvas.isConnected || canvas !== field.canvas) return;
          index += step;
          changing = false;
          refresh();
          events.textContent += `小地圖倍率 ${Math.min(zooms[index], max)}\n`;
          paint();
        }, delay);
      });
      return button;
    });
    function refresh() {
      smaller.disabled = index === 0;
      larger.disabled = index === zooms.length - 1;
      dimensions(Math.min(zooms[index], max), size);
    }
    bar.replaceChildren(smaller, larger);
    refresh();
  }

  function update(options) {
    const { wave, hint, zoom, size, ...rest } = options;
    Object.assign(field, rest);
    if (Object.hasOwn(options, 'opened')) field.walkable = terrain(field.kind, field.opened);
    if (wave !== undefined) document.querySelector('.ix-chal .m b').textContent = wave;
    if (hint !== undefined) raidFixture.setHint(hint);
    if (zoom !== undefined || size !== undefined) dimensions(zoom ?? 1, size ?? 'small');
    paint();
  }

  function battle(kind, options = {}) {
    const { wave = '準備', zoom = 1, size = 'small', player = { x: 0, y: 760 }, entities = [], opened = 0,
      warning = null, speed = 715, hideTerrain = false, zoomControls, playerRadius = 3, currentPaintScale = false, ...hud } = options;
    raidFixture.battle(hud);
    held.clear();
    if (kind === 'shaolin') {
      const counter = document.createElement('div');
      counter.className = 'ix-chal';
      counter.innerHTML = '<span class="m"><b></b><i>場上 6</i></span><span class="g"><b>+0</b></span>';
      counter.querySelector('b').textContent = wave;
      document.querySelector('.ih').append(counter);
    }
    const canvas = document.querySelector('.ix-mini canvas');
    field = { kind, canvas, player, entities, opened, warning, hideTerrain, context: canvas.getContext('2d'), walkable: terrain(kind, opened),
      blocked: 0, speed, playerRadius, currentPaintScale, lastPaint: 0, onMove: null, gate: null, warps: 0, postWarpPulses: 0 };
    dimensions(zoom, size);
    if (zoomControls) addZoomControls(zoom, size, zoomControls);
    paint();
  }

  for (const eventName of ['keydown', 'keyup']) {
    document.addEventListener(eventName, event => {
      if (event.isTrusted || !field?.canvas.isConnected || !event.code.startsWith('Arrow')) return;
      if (eventName === 'keydown') {
        held.add(event.code);
        if (field.warps) field.postWarpPulses += 1;
        field.onMove?.(event.code);
      } else held.delete(event.code);
    });
  }
  function simulate(time) {
    const elapsed = Math.min(35, time - previous);
    previous = time;
    if (field?.canvas.isConnected) {
      if (held.size && field.player) {
        const dx = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
        const dy = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'));
        const step = field.speed * elapsed / 1000 / (Math.hypot(dx, dy) || 1);
        const next = { x: field.player.x + dx * step, y: field.player.y + dy * step };
        if (field.context.isPointInPath(field.walkable, next.x, next.y)) {
          field.player = next;
          const gate = field.gate;
          if (gate && Math.hypot((next.x - gate.x) / 95, (next.y - gate.y) / 68.4) < 1) {
            field.gate = null;
            field.warps += 1;
            field.postWarpPulses = 0;
            update({ player: gate.destination, entities: gate.entities ?? [], hint: gate.hint });
          }
        } else {
          field.blocked += 1;
          field.lastCollision = next;
        }
      }
      if (time - field.lastPaint >= 200) paint(time);
    }
    requestAnimationFrame(simulate);
  }
  requestAnimationFrame(simulate);

  globalThis.challengeFixture = {
    battle, update,
    announcement: name => {
      const announce = document.querySelector('.ix-ann');
      announce.hidden = !name;
      const contents = announce.querySelector('.ix-ann-in');
      contents.className = 'ix-ann-in boss';
      contents.querySelector('span').textContent = name;
    },
    state: () => ({ player: field?.player, blocked: field?.blocked, lastCollision: field?.lastCollision, held: [...held], warps: field?.warps ?? 0,
      postWarpPulses: field?.postWarpPulses ?? 0 }),
    onMove: callback => { field.onMove = callback; },
  };
})();
