(() => {
  'use strict';

  const { clean } = globalThis.TuohuangRules;
  const map = Object.freeze({ name: '殘暴炎魔', battlefield: '殘暴炎魔祭壇', area: '團隊副本' });
  const rewardSelector = '#modal > .modal-layer.ic-dim .rc-win';
  const resultSelector = '.ir2';
  const text = element => clean(element?.innerText ?? '');
  const roomSelector = '.crm.crm-st[data-phase]';
  const approaches = [[],
    [[0, 2570], [-330, 2420], [330, 2420], [0, 2250]],
    [[-420, 1690], [420, 1690], [0, 1430]],
    [[-400, 890], [400, 890], [400, 650], [-400, 650]],
  ];
  const crossings = [0, 1790, 960, 200];

  const portalLabels = ['副本入口', '組隊副本', '籌備中'];
  const portalFont = '12px "PMingLiU","新細明體","Microsoft JhengHei",sans-serif';
  const inkThresholds = [160, 152];
  const maskHeight = 16;
  const maskGlyphWidth = 14;
  const midX = ({ left, right }) => (left + right) / 2;
  const midY = ({ top, bottom }) => (top + bottom) / 2;

  function yellowAt(data, i, threshold) {
    const level = Math.min(data[i], data[i + 1]);
    return data[i + 3] >= 180 && level >= threshold && level - data[i + 2] >= threshold * .69 &&
      Math.abs(data[i] - data[i + 1]) <= 55;
  }

  function portalLines({ data, width, height }, scale) {
    const lines = [];
    let active = [];
    const glyphGap = Math.max(4, Math.round(12 * scale));
    for (let y = 0; y < height; y += 1) {
      active = active.filter(line => line.bottom >= y - 1);
      const spans = [];
      for (let x = 0; x < width; x += 1) {
        if (!yellowAt(data, (x + y * width) * 4, 125)) continue;
        const last = spans[spans.length - 1];
        if (last && x - last.right <= glyphGap) last.right = x;
        else spans.push({ left: x, right: x });
      }
      for (const span of spans) {
        const neighbors = active.filter(line => line.right >= span.left - 1 && line.left <= span.right + 1);
        if (!neighbors.length) {
          const line = { ...span, top: y, bottom: y };
          lines.push(line);
          active.push(line);
          continue;
        }
        const line = neighbors[0];
        line.left = Math.min(span.left, ...neighbors.map(part => part.left));
        line.right = Math.max(span.right, ...neighbors.map(part => part.right));
        line.top = Math.min(...neighbors.map(part => part.top));
        line.bottom = y;
        for (const part of neighbors.slice(1)) part.merged = true;
        if (neighbors.length > 1) active = active.filter(part => !part.merged);
      }
    }
    return lines.filter(line => !line.merged && line.right - line.left >= 23 * scale && line.right - line.left <= 58 * scale &&
      line.bottom - line.top >= 4 * scale && line.bottom - line.top <= 15 * scale);
  }

  function textMask({ width, height, data }, glyphs, threshold) {
    const ink = [];
    let firstX = width;
    let lastX = -1;
    let firstY = height;
    let lastY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!yellowAt(data, (x + y * width) * 4, threshold)) continue;
        firstX = Math.min(firstX, x);
        lastX = Math.max(lastX, x);
        firstY = Math.min(firstY, y);
        lastY = Math.max(lastY, y);
        ink.push(x + y * width);
      }
    }
    if (lastX <= firstX || lastY <= firstY) return null;
    const maskWidth = glyphs * maskGlyphWidth;
    const columnScale = maskWidth / (lastX - firstX + 1);
    const rowScale = maskHeight / (lastY - firstY + 1);
    const mask = new Uint8Array(maskWidth * maskHeight);
    for (const at of ink) {
      const left = (at % width - firstX) * columnScale;
      const top = (Math.floor(at / width) - firstY) * rowScale;
      for (let y = Math.round(top); y < Math.round(top + rowScale); y += 1) {
        for (let x = Math.round(left); x < Math.round(left + columnScale); x += 1) mask[x + y * maskWidth] = 1;
      }
    }
    return { mask, x: (firstX + lastX + 1) / 2, y: (firstY + lastY + 1) / 2 };
  }

  function compareLabel(actual, expected) {
    if (!actual || !expected) return false;
    const width = expected.length / maskHeight;
    const glyphs = width / maskGlyphWidth;
    const min = new Float32Array(glyphs).fill(1);
    for (const [target, source] of [[actual, expected], [expected, actual]]) {
      const total = new Uint16Array(glyphs);
      const matched = new Uint16Array(glyphs);
      for (let y = 0; y < maskHeight; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = x + y * width;
          if (!target[i]) continue;
          const glyph = Math.floor(x / maskGlyphWidth);
          total[glyph] += 1;
          if (source[i] || (x % maskGlyphWidth > 0 && source[i - 1]) ||
              (x % maskGlyphWidth < maskGlyphWidth - 1 && source[i + 1]) || source[i - width] || source[i + width]) matched[glyph] += 1;
        }
      }
      for (let glyph = 0; glyph < glyphs; glyph += 1) min[glyph] = Math.min(min[glyph], matched[glyph] / Math.max(1, total[glyph]));
    }
    return min.every(score => score >= .8) && min.reduce((sum, score) => sum + score, 0) / glyphs >= .9;
  }

  function labelTemplate(ctx, phrase, scaleX, scaleY, threshold) {
    ctx.canvas.width = Math.ceil(60 * scaleX) + 4;
    ctx.canvas.height = Math.ceil(22 * scaleY) + 4;
    ctx.setTransform(scaleX, 0, 0, scaleY, 1, 1);
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, 60, 22);
    ctx.font = portalFont;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffff00';
    ctx.fillText(phrase, 30, 11);
    return textMask(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height), phrase.length, threshold)?.mask;
  }

  function nativeLabel(canvas, ctx, line, ratioX, ratioY) {
    const left = Math.max(0, Math.floor((line.left - 2) * ratioX));
    const top = Math.max(0, Math.floor((line.top - 1) * ratioY));
    const right = Math.min(canvas.width, Math.ceil((line.right + 3) * ratioX));
    const bottom = Math.min(canvas.height, Math.ceil((line.bottom + 2) * ratioY));
    ctx.canvas.width = right - left;
    ctx.canvas.height = bottom - top;
    ctx.drawImage(canvas, left, top, right - left, bottom - top, 0, 0, right - left, bottom - top);
    return { left, top, image: ctx.getImageData(0, 0, right - left, bottom - top) };
  }

  function locatePortal(canvas, cache) {
    const { clientWidth: cssWidth, clientHeight: cssHeight } = canvas;
    if (cssWidth <= 0 || cssHeight <= 0 || !canvas.width || !canvas.height) return null;
    const scanScale = Math.min(1, 900 / cssWidth);
    const width = Math.round(cssWidth * scanScale);
    const height = Math.round(cssHeight * scanScale);
    if (!width || !height) return null;
    const base = Math.max(.5, cssWidth / 1400,
      Math.min(cssHeight / Math.min(600, Math.max(420, cssHeight)), cssWidth / 420));
    const key = `${cssWidth}:${cssHeight}:${canvas.width}:${canvas.height}`;
    if (cache.key !== key) {
      cache.key = key;
      const context = () => document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      cache.scan = context();
      cache.scan.canvas.width = width;
      cache.scan.canvas.height = height;
      cache.patch = context();
      const template = context();
      const sx = base * canvas.width / cssWidth;
      const sy = base * canvas.height / cssHeight;
      cache.labels = inkThresholds.map(threshold => ({ threshold,
        masks: portalLabels.map(phrase => labelTemplate(template, phrase, sx, sy, threshold)) }));
    }
    // 低解析取樣只找雙行的位置，文字本身保留遊戲畫布的原生像素。
    cache.scan.globalCompositeOperation = 'copy';
    cache.scan.drawImage(canvas, 0, 0, width, height);
    const lineScale = base * width / cssWidth;
    const lines = portalLines(cache.scan.getImageData(0, 0, width, height), lineScale);
    const pairs = [];
    for (const upper of lines) {
      for (const lower of lines) {
        const gap = midY(lower) - midY(upper);
        if (gap < 13 * lineScale || gap > 22 * lineScale || Math.abs(midX(lower) - midX(upper)) > 12 * lineScale) continue;
        pairs.push([upper, lower]);
      }
    }
    if (pairs.length > 32) return null;
    const matches = [];
    for (const [upper, lower] of pairs) {
      // 縮圖若丟掉一側細筆畫，利用同門第二行估出完整的原圖剪裁範圍。
      const center = (midX(upper) + midX(lower)) / 2;
      const horizontal = { left: Math.min(upper.left, lower.left, center - 30 * lineScale),
        right: Math.max(upper.right, lower.right, center + 30 * lineScale) };
      const top = nativeLabel(canvas, cache.patch, { ...upper, ...horizontal }, canvas.width / width, canvas.height / height);
      // 保留高 DPI 抗鋸齒的淡筆畫，上下兩行仍須以同一強度通過原有逐字比對。
      const titles = cache.labels.map(({ threshold, masks }) => ({ threshold, masks, title: textMask(top.image, 4, threshold) }))
        .filter(({ title, masks }) => compareLabel(title?.mask, masks[0]));
      if (!titles.length) continue;
      const bottom = nativeLabel(canvas, cache.patch, { ...lower, ...horizontal }, canvas.width / width, canvas.height / height);
      const match = titles.find(({ masks, threshold }) => compareLabel(textMask(bottom.image, 4, threshold)?.mask, masks[1]) ||
        compareLabel(textMask(bottom.image, 3, threshold)?.mask, masks[2]));
      if (!match) continue;
      const { title } = match;
      matches.push({ x: (top.left + title.x) * cssWidth / canvas.width,
        y: (top.top + title.y) * cssHeight / canvas.height - 10 * base });
    }
    return matches.length === 1 ? matches[0] : null;
  }

  function readRoom(visible, enabled) {
    const rooms = [...document.querySelectorAll(roomSelector)].filter(visible);
    if (!rooms.length) return null;
    const [room] = rooms;
    if (rooms.length !== 1) return { error: '偵測到多個副本房間。' };
    const find = (selector, match = () => true, scope = room) => {
      const matches = [...scope.querySelectorAll(selector)].filter(node => enabled(node) && match(node));
      return matches.length === 1 ? matches[0] : null;
    };
    const phase = room.dataset.phase;
    const title = text(room.querySelector('.cv-ttl'));
    const reason = [...room.querySelectorAll('.cv-text.cv-err,.cv-lobby .lb-tx.msg,.cv-snack,.cv-toast')]
      .filter(visible).map(text).find(message => /(?:今天的.*打完|未解鎖|要先轉職|先到背包換上武器|連不到|不允許|已滿|連線失敗)/u.test(message));
    if (reason) return { error: reason };
    if (phase === 'room' || /組隊房間|公開房間|快速配對中/u.test(title)) {
      return { error: '副本有其他成員或正在公開組隊，已停止。' };
    }
    const sheet = room.querySelector('aside.cv-sheet');
    const sheetTitle = visible(sheet) ? text(sheet.querySelector('h2')) : '';
    if (phase === 'idle' && sheetTitle === '密碼房') {
      const input = find('input[data-code][maxlength="8"]', () => true, sheet);
      const button = find('button[data-act="codego"]', node => text(node) === '進入密碼房', sheet);
      return { phase, input, button };
    }
    if (phase === 'idle' && !sheetTitle) {
      return { phase, button: find('button[data-act="codeopen"]', node => text(node) === '密碼房') };
    }
    if (phase !== 'search') return { phase };
    if (!/密碼房|單人房間/u.test(title)) return { error: '無法核對為未公開的單人密碼房。' };
    const where = text(room.querySelector('.cv-where .cv-banner > b'));
    const [stage, listedDifficulty] = where.split('・').map(clean);
    const difficulty = listedDifficulty?.replace(/\s+×\s*\d+(?:\.\d+)?$/u, '');
    if (sheetTitle === '換關卡') {
      return { phase, stage, difficulty, choosing: true,
        stages: [...sheet.querySelectorAll('button.cv-stg[data-stg]')].filter(enabled),
        difficulties: [...sheet.querySelectorAll('button[data-df]')].filter(enabled),
        button: find('button[data-act="close"]', () => true, sheet) };
    }
    if (sheetTitle) return { error: '請關閉副本房間內額外開啟的視窗。' };
    const players = [...room.querySelectorAll('.cv-cards button[data-who]')].filter(visible);
    const self = players.length === 1 && players[0].classList.contains('me') && players[0];
    if (players.length > 1) return { error: '副本內已出現其他成員，已停止。' };
    const start = self && room.dataset.sologo === '1' && find('button.u2p-go.cv-go[data-act="start"]',
      node => text(node.querySelector('small')) === '一個人挑戰');
    return { phase, stage, difficulty, start, job: text(self ? self.querySelector('.pc-tab') : null),
      button: find('button.cv-stgbtn[data-act="stage"]', node => text(node.querySelector('s')) === '換關卡') };
  }

  function projection(width, height, dpr) {
    const k = Math.min((width - 12 * dpr) / 1510, (height - 12 * dpr) / 4095);
    if (k <= 0) return null;
    return {
      toWorld: (x, y) => ({ x: (x - width / 2) / k, y: (y - height / 2) / k + 912.5 }),
    };
  }

  function nearestEnemy({ data, width, height }, chart, player, stage, dpr) {
    const ranges = [[], [2000, 2960], [1190, 1950], [470, 1070], [-1135, 200]];
    const [north, south] = ranges[stage];
    const centerStep = Math.max(1, Math.floor(dpr));
    const redBoss = at => data[at] === 255 && data[at + 1] === 59 && data[at + 2] === 59 && data[at + 3] === 255;
    let best = null;
    let distance = Infinity;
    for (let y = centerStep; y < height - centerStep; y += 1) {
      const row = chart.toWorld(width / 2, y + 0.5).y;
      if (row < north || row > south) continue;
      for (let x = centerStep; x < width - centerStep; x += 1) {
        const at = 4 * (x + y * width);
        if (data[at] !== 255 || data[at + 3] !== 255) continue;
        const boss = redBoss(at) && redBoss(at - centerStep * 4) && redBoss(at + centerStep * 4) &&
          redBoss(at - centerStep * width * 4) && redBoss(at + centerStep * width * 4);
        const mob = stage < 3 && (data[at + 1] === 74 && data[at + 2] === 74 || data[at + 1] === 154 && data[at + 2] === 46);
        if (!boss && !mob) continue;
        let centerX = x + 0.5;
        let centerY = y + 0.5;
        if (boss) {
          let left = x;
          let right = x;
          let top = y;
          let bottom = y;
          while (left > 0 && redBoss((left - 1 + y * width) * 4)) left -= 1;
          while (right + 1 < width && redBoss((right + 1 + y * width) * 4)) right += 1;
          const mid = Math.floor((left + right) / 2);
          while (top > 0 && redBoss((mid + (top - 1) * width) * 4)) top -= 1;
          while (bottom + 1 < height && redBoss((mid + (bottom + 1) * width) * 4)) bottom += 1;
          centerX = (left + right + 1) / 2;
          centerY = (top + bottom + 1) / 2;
        }
        const point = chart.toWorld(centerX, centerY);
        const weighted = Math.hypot(point.x - player.x, point.y - player.y) - (boss ? 100 : 0);
        if (weighted < distance) {
          best = point;
          distance = weighted;
        }
      }
    }
    return best;
  }

  function route(raid, image, chart, position, dpr, hud, now) {
    const hint = text(hud.querySelector('.ih-next'));
    const announcement = text(hud.querySelector('.ix-ann-in > b > span'));
    if (announcement === '討伐成功') raid.victory = true;
    if (raid.victory) return { target: null, message: '討伐成功，等待通關寶箱。' };
    const observed = Number(hint.match(/^第 ([12]) 關/u)?.[1] ?? 0) || (/^封印圖騰/u.test(hint) ? 3 : 0);
    if (observed > (raid.stage ?? 0)) {
      raid.stage = observed;
      raid.waypoint = 0;
    }
    if (announcement === '炎魔甦醒了' || (raid.gate === 3 && position.y < 200) ||
        (raid.stage === 3 && /炎魔/u.test(text(hud.querySelector('.ih-boss:not([hidden]) .ih-boss-n'))))) raid.stage = 4;
    const stage = raid.stage;
    if (!stage) return { target: null, message: '等待殘暴炎魔第一關開始。' };
    if (stage < 4 && /^門開了/u.test(hint)) {
      raid.gate = stage;
      raid.approachAt = null;
      const gate = crossings[stage];
      const target = Math.abs(position.x) > 50 ? { x: 0, y: position.y } : { x: 0, y: gate - 120 };
      return { target, tolerance: 33, message: `第 ${stage} 關已開門，對準門中央向北。` };
    }
    if (stage === 4) {
      const target = nearestEnemy(image, chart, position, stage, dpr) ?? { x: 0, y: -200 };
      return { target, tolerance: 48, message: '在炎魔祭壇接近存活目標。' };
    }
    const points = approaches[stage];
    const [x, y] = points[raid.waypoint % points.length];
    const reached = Math.hypot(position.x - x, position.y - y) <= 80;
    if (reached) raid.approachAt ??= now;
    if (stage === 3 && raid.approachAt !== null && raid.approachAt !== undefined && now - raid.approachAt < 2400) {
      return { target: { x, y }, tolerance: 40, message: '接近固定位置的封印圖騰。' };
    }
    const enemy = reached && nearestEnemy(image, chart, position, stage, dpr);
    if (stage < 3 && enemy && now - raid.approachAt < 5400 && Math.hypot(enemy.x - x, enemy.y - y) <= 260) {
      return { target: enemy, tolerance: 48, message: `第 ${stage} 關，接近守關目標。` };
    }
    if (reached) {
      raid.waypoint += 1;
      raid.approachAt = null;
    }
    return { target: { x, y }, tolerance: 45, message: `第 ${stage} 關，前往怪群與封印位置。` };
  }

  function readReward(visible, enabled) {
    const panels = [...document.querySelectorAll(rewardSelector)].filter(visible);
    if (!panels.length) return null;
    const [panel] = panels;
    if (panels.length !== 1 || text(panel.querySelector('.rc-plate')) !== '通關寶箱') {
      return { panel, status: 'unknown' };
    }
    const seats = [...panel.querySelectorAll('.rc-row button.rc-seat')];
    const info = panel.querySelector('.rc-info')?.innerText.trim() ?? '';
    const controls = [...panel.querySelectorAll('button.rc-ok')].filter(enabled);
    const take = controls.find(button => text(button) === '收下');
    const leave = controls.find(button => text(button) === '離開');
    const retry = controls.find(button => text(button) === '再試一次');
    const mine = seats.filter(seat => seat.classList.contains('mine'));
    const [seat] = mine;
    if (seats.length !== 4 || mine.length > 1) return { panel, status: 'unknown' };
    if (leave && retry && seat?.classList.contains('taken') && info === '網路連不上，寶箱還沒開成。') {
      return { panel, status: 'retryable', info, retry, seat };
    }
    if (leave) return { panel, status: 'failed', info, seat };
    if (take && /^你開到:\s*\S/u.test(clean(info)) && seat?.classList.contains('open') &&
        text(seat.querySelector('.rc-item'))) return { panel, status: 'ready', info, take, seat };
    if (take) return { panel, status: 'failed', info, seat };
    if (mine.length || seats.some(seat => seat.matches('.flip,.open')) || !/^剩 \d+ 秒$/u.test(text(panel.querySelector('.rc-clock')))) {
      return { panel, status: 'waiting', seat };
    }
    const choices = seats.filter(seat => enabled(seat) && !seat.matches('.taken,.idle,.empty') &&
      text(seat.querySelector('.rc-who')) === '選這個');
    return { panel, status: choices.length ? 'choose' : 'waiting', choices };
  }

  function readResult(element) {
    const field = text(element?.querySelector('.ttl > i'));
    if (!element?.matches(resultSelector) || ![map.battlefield, map.name].includes(field)) return null;
    const title = text(element.querySelector('.ttl > b > span'));
    return { won: element.classList.contains('win') && title === '討伐成功' && !element.querySelector('.tmr') };
  }

  globalThis.TuohuangZakum = Object.freeze({ map, readRoom, locatePortal, projection, route, readReward, readResult });
})();
