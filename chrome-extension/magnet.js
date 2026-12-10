(() => {
  'use strict';

  const scales = [0.65, 0.78, 0.92, 1, 1.15, 1.32, 1.54, 1.8, 2.1];
  const yellow = [[5, -5], [10, -4], [15, -2], [14, 1], [16, 6], [15, 10]];
  const red = [[6, 5], [10, 8], [8, 11]];

  const tileSize = 16;
  const maxScale = scales[scales.length - 1];
  const sampleTolerance = scale => scale >= 1.45 ? 2 : 1;
  const maxTolerance = sampleTolerance(maxScale);
  const magnetOutline = (1 << 2) | (1 << 3);
  const magnetColors = (1 << 1) | magnetOutline;

  // 將各錨點區塊可觸及的顏色合併，包含跨區塊的比對位置與容差。
  function expandTileColors(colors, expanded, columns, rows, maxX, minY, maxY) {
    const right = Math.floor((tileSize - 1 + maxX) / tileSize);
    const above = Math.floor(minY / tileSize);
    const below = Math.floor((tileSize - 1 + maxY) / tileSize);

    for (let y = 0; y < rows; y += 1) {
      const topRow = Math.max(0, y + above);
      const bottomRow = Math.min(rows - 1, y + below);
      for (let x = 0; x < columns; x += 1) {
        const rightColumn = Math.min(columns - 1, x + right);
        let mask = 0;
        for (let row = topRow; row <= bottomRow; row += 1) {
          const offset = row * columns;
          for (let col = x; col <= rightColumn; col += 1) mask |= colors[offset + col];
        }
        expanded[y * columns + x] = mask;
      }
    }
    return expanded;
  }

  function tileColors(work, size) {
    if (work.colors?.length !== size) {
      work.colors = new Uint8Array(size);
      work.nearby = null;
    } else work.colors.fill(0);
    return work.colors;
  }

  function color(red, green, blue, alpha) {
    if (alpha < 135) return 0;
    if (blue >= 103 && blue - red >= 40 && blue - green >= 22) return 1;
    if (red >= 144 && green >= 108 && green >= red * 0.65 && Math.min(red, green) - blue >= 54) return 2;
    if (red >= 108 && red - green >= 56 && red - blue >= 44) return 3;
    return 0;
  }

  function findMagnet({ width, height, data }, work = {}) {
    if (work.pixels?.length !== width * height) work.pixels = new Uint8Array(width * height);
    const { pixels } = work;
    const tileColumns = Math.ceil(width / tileSize);
    const tileRows = Math.ceil(height / tileSize);
    const colors = tileColors(work, tileColumns * tileRows);
    let frameColors = 0;
    for (let y = 0; y < height; y += 1) {
      const tileRow = Math.floor(y / tileSize) * tileColumns;
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        const k = i * 4;
        const kind = color(data[k], data[k + 1], data[k + 2], data[k + 3]);
        pixels[i] = kind;
        if (kind) {
          const bit = 1 << kind;
          frameColors |= bit;
          if (kind >= 2) colors[tileRow + Math.floor(x / tileSize)] |= bit;
        }
      }
    }
    // 紅色 [7, 6] 和黃色 [12, -3] 都是精驗必需的錨點。
    if ((frameColors & magnetColors) !== magnetColors) return null;
    work.nearby ??= new Uint8Array(colors.length);
    const nearby = expandTileColors(colors, work.nearby, tileColumns, tileRows, Math.ceil(12 * maxScale) + maxTolerance,
      -Math.ceil(3 * maxScale) - maxTolerance, Math.ceil(6 * maxScale) + maxTolerance);

    const hits = (x, y, kind, tolerance) => {
      const px = Math.round(x);
      const py = Math.round(y);
      const left = Math.max(0, px - tolerance);
      const right = Math.min(width - 1, px + tolerance);
      const top = Math.max(0, py - tolerance);
      const bottom = Math.min(height - 1, py + tolerance);
      for (let row = top; row <= bottom; row += 1) {
        const start = row * width;
        for (let i = start + left; i <= start + right; i += 1) {
          if (pixels[i] === kind) return true;
        }
      }
      return false;
    };

    let best = null;
    for (let y = 0; y < height; y += 1) {
      const row = y * width;
      const tileRow = Math.floor(y / tileSize) * tileColumns;
      for (let column = 0; column < tileColumns; column += 1) {
        if ((nearby[tileRow + column] & magnetOutline) !== magnetOutline) continue;
        const end = Math.min(width, (column + 1) * tileSize);
        for (let x = column * tileSize; x < end; x += 1) {
          if (pixels[row + x] !== 1) continue;
          for (const scale of scales) {
            if (y < scale * 4 || x + scale * 16 >= width || y + scale * 10 >= height) continue;
            const slack = sampleTolerance(scale);
            if (!hits(x - 2 * scale, y - 2 * scale, 1, slack)) continue;
            if (!hits(x + 7 * scale, y + 6 * scale, 3, slack)) continue;
            if (!hits(x + 12 * scale, y - 3 * scale, 2, slack)) continue;

            let redHits = 0;
            for (const [dx, dy] of red) if (hits(x + dx * scale, y + dy * scale, 3, slack)) redHits += 1;
            if (redHits < 2) continue;
            let yellowHits = 0;
            for (const [dx, dy] of yellow) if (hits(x + dx * scale, y + dy * scale, 2, slack)) yellowHits += 1;
            if (yellowHits < 5) continue;
            // 用兩個以上的紅色錨點與上、右黃色輪廓排除單色藥水和傷害數字。
            const target = { x: (x + 8 * scale) / width, y: (y + 4 * scale) / height };
            const score = redHits * 2 + yellowHits - Math.hypot(target.x - 0.5, target.y - 0.5);
            if (!best || score > best.score) best = { ...target, score };
          }
        }
      }
    }
    return best;
  }

  // 三種藥水都有左上木塞，搭配瓶頸、反光和右下液體的相對位置辨識。
  const potionShapes = [
    { collar: 'glass', neck: [6, 2], shine: [[8, 4], [12, 4]], liquid: 'red',
      body: [[8, 10], [14, 12], [19, 14], [16, 18]], foot: [13, 21] },
    { collar: 'green', neck: [8, 5], shine: [[16, 11], [18, 11]], liquid: 'pink',
      body: [[14, 14], [21, 16], [24, 18], [21, 21]], foot: [19, 25] },
    { collar: 'blue', neck: [8, 5], shine: [[16, 11], [18, 11]], liquid: 'purple',
      body: [[14, 14], [21, 16], [24, 18], [21, 21]], foot: [19, 25] },
  ];
  const potionColors = {
    cork: (r, g, b) => r >= 95 && r <= 195 && g >= 65 && r - g >= 9 && r - g <= 46 && g - b >= 28,
    glass: (r, g, b) => r >= 130 && g >= r && b >= g && b - r <= 70,
    white: (r, g, b) => Math.min(r, g, b) >= 175 && Math.max(r, g, b) - Math.min(r, g, b) <= 65,
    green: (r, g, b) => g >= 130 && g - r >= 42 && g - b >= 75,
    blue: (r, g, b) => b >= 112 && b - g >= 43 && g - r >= 19,
    red: (r, g, b) => r >= 93 && r - g >= 60 && r - b >= 54,
    pink: (r, g, b) => r >= 96 && r - g >= 57 && b - g >= 44 && r - b >= 23,
    purple: (r, g, b) => b >= 78 && b - r >= 34 && r - g >= 24,
  };
  const potionScales = [0.55, ...scales];
  const liquidBits = { red: 1, pink: 2, purple: 4 };
  const anyLiquid = liquidBits.red | liquidBits.pink | liquidBits.purple;
  const whiteBit = 8;

  function findPotion({ width, height, data }, work = {}) {
    const matches = (k, test) => {
      return data[k + 3] >= 135 && test(data[k], data[k + 1], data[k + 2]);
    };
    function near(x, y, test, tolerance) {
      const px = Math.round(x);
      const py = Math.round(y);
      const left = px - tolerance;
      const right = px + tolerance;
      const bottom = py + tolerance;
      for (let row = py - tolerance; row <= bottom; row += 1) {
        const start = row * width;
        const end = 4 * (start + right);
        for (let i = 4 * (start + left); i <= end; i += 4) {
          if (matches(i, test)) return true;
        }
      }
      return false;
    }
    // 第一個反光點及第一個瓶身液體點都是精驗必需的。
    // 第一個反光點連同容差至多向右 36、向下 25 像素，落在原本的 41 × 27 反光視窗內。
    const tileColumns = Math.ceil(width / tileSize);
    const tileRows = Math.ceil(height / tileSize);
    const colors = tileColors(work, tileColumns * tileRows);
    let frameColors = 0;
    for (let y = 0; y < height; y += 1) {
      const tileRow = Math.floor(y / tileSize) * tileColumns;
      for (let x = 0; x < width; x += 1) {
        const index = 4 * (y * width + x);
        if (data[index + 3] >= 135) {
          const r = data[index];
          const g = data[index + 1];
          const b = data[index + 2];
          let mask = potionColors.white(r, g, b) ? whiteBit : 0;
          if (potionColors.red(r, g, b)) mask |= liquidBits.red;
          if (potionColors.pink(r, g, b)) mask |= liquidBits.pink;
          if (potionColors.purple(r, g, b)) mask |= liquidBits.purple;
          if (mask) {
            frameColors |= mask;
            colors[tileRow + Math.floor(x / tileSize)] |= mask;
          }
        }
      }
    }
    // 第一個反光點為 [8, 4] 或 [16, 11]，第一個液體點為 [8, 10] 或 [14, 14]。
    if (!(frameColors & whiteBit) || !(frameColors & anyLiquid)) return null;
    work.nearby ??= new Uint8Array(colors.length);
    const nearby = expandTileColors(colors, work.nearby, tileColumns, tileRows,
      Math.ceil(16 * maxScale) + maxTolerance, 0, Math.ceil(14 * maxScale) + maxTolerance);

    let best = null;
    let closest = Infinity;
    for (let y = 2; y < height - 16; y += 1) {
      const tileRow = Math.floor(y / tileSize) * tileColumns;
      for (let x = 2; x < width - 16; x += 1) {
        const column = Math.floor(x / tileSize);
        const mask = nearby[tileRow + column];
        if (!(mask & anyLiquid) || !(mask & whiteBit)) {
          x = (column + 1) * tileSize - 1;
          continue;
        }
        if (!matches(4 * (y * width + x), potionColors.cork)) continue;
        for (const scale of potionScales) {
          if (x + 25 * scale + 2 >= width || y + 25 * scale + 2 >= height) break;
          const tolerance = sampleTolerance(scale);
          const at = ([dx, dy], kind) => near(x + dx * scale, y + dy * scale, potionColors[kind], tolerance);
          for (const shape of potionShapes) {
            if (!(mask & liquidBits[shape.liquid])) continue;
            if (!at(shape.neck, shape.collar) || !shape.shine.every(point => at(point, 'white')) ||
                !shape.body.every(point => at(point, shape.liquid))) continue;
            const point = { x: (x + shape.foot[0] * scale) / width, y: (y + shape.foot[1] * scale) / height };
            const distance = Math.hypot(point.x - 0.5, point.y - 0.5);
            if (distance < closest) {
              closest = distance;
              best = point;
            }
          }
        }
      }
    }
    return best;
  }

  const warningStep = 4;

  function findHazards({ width, height, data }) {
    const columns = Math.floor(width / warningStep);
    const rows = Math.floor(height / warningStep);
    if (!columns || !rows) return () => false;
    let cells;

    const edge = at => {
      const r = data[at];
      const g = data[at + 1];
      const b = data[at + 2];
      if (r >= 166 && g >= 38 && g <= 175 && r - g >= 40 && g - b >= 8 && r - b >= 76) return 1;
      if (b >= 175 && g >= 113 && b - r >= 70 && g - r >= 38) return 2;
      return 0;
    };
    const tint = (at, kind) => kind === 1 ? data[at] - Math.max(data[at + 1], data[at + 2])
      : data[at + 2] - data[at];

    // 警告有描邊及同色半透明填色。沿水平和垂直掃描描邊，
    // 只接受連續多條掃描線都看見的同一條邊及相符的內外色差。
    function scan(sideways) {
      const count = sideways ? rows : columns;
      const length = sideways ? width : height;
      const stride = sideways ? 4 : 4 * width;
      const all = Array.from({ length: count }, () => []);
      for (let line = 0; line < count; line += 1) {
        const start = (line * warningStep + 2) * (sideways ? 4 * width : 4);
        const sample = (along, kind) => tint(start + along * stride, kind);
        const average = (along, direction, kind) => (
          sample(along + direction * 6, kind) + sample(along + direction * 9, kind) +
          sample(along + direction * 12, kind)) / 3;
        const outline = along => {
          const at = start + along * stride;
          const kind = edge(at);
          if (!kind) return 0;
          const channel = kind === 1 ? 0 : 2;
          const brightness = data[at + channel];
          // Fill pixels may also be orange. Require a narrow, brighter ridge.
          return brightness >= Math.max(data[at - 5 * stride + channel], data[at + 5 * stride + channel]) + 12 ? kind : 0;
        };
        const edges = [];
        for (let along = 13; along < length - 13; along += 1) {
          const kind = outline(along);
          if (!kind) continue;
          let end = along;
          while (end < length - 13 && outline(end + 1) === kind) end += 1;
          const center = Math.round((along + end) / 2);
          along = end;
          const before = average(center, -1, kind);
          const after = average(center, 1, kind);
          if (Math.abs(after - before) < 15) continue;
          edges.push({ center, kind, inside: after > before ? 1 : -1, outside: Math.min(before, after) });
        }
        for (const entry of edges) {
          if (entry.inside !== 1) continue;
          const exit = edges.find(other => other.center - entry.center >= 24 && other.kind === entry.kind && other.inside === -1);
          const to = exit?.center ?? length - 1;
          if (to - entry.center < 24) continue;
          if (sample(Math.round((entry.center + to) / 2), entry.kind) < entry.outside + 10) continue;
          if (!exit && entry.kind === 2) continue;
          all[line].push({ left: entry.center, right: to, kind: entry.kind, clipped: !exit });
        }
        for (const exit of edges) {
          if (exit.kind !== 1 || exit.inside !== -1 || exit.center < 24) continue;
          if (all[line].some(span => !span.clipped && span.kind === 1 && span.right === exit.center)) continue;
          if (sample(Math.round(exit.center / 2), 1) >= exit.outside + 10) {
            all[line].push({ left: 0, right: exit.center, kind: 1, clipped: true });
          }
        }
      }
      for (let line = 0; line < count; line += 1) {
        for (const span of all[line]) {
          let neighbors = 0;
          const limit = span.clipped ? 4 : 2;
          for (let offset = -limit; offset <= limit; offset += 1) {
            if (all[line + offset]?.some(other => other.kind === span.kind &&
              Math.abs(other.left - span.left) <= 12 + 3 * Math.abs(offset) &&
              Math.abs(other.right - span.right) <= 12 + 3 * Math.abs(offset))) neighbors += 1;
          }
          if (neighbors < (span.clipped ? 7 : 4)) continue;
          const mark = span.kind === 1 ? 1 : sideways ? 2 : 4;
          const last = Math.min(sideways ? columns : rows, Math.ceil(span.right / warningStep));
          cells ??= new Uint8Array(columns * rows);
          for (let along = Math.floor(span.left / warningStep); along < last; along += 1) {
            cells[sideways ? line * columns + along : along * columns + line] |= mark;
          }
        }
      }
    }

    scan(true);
    scan(false);
    // 每張場景畫格使用自己的格網，舊的預警查詢閉包仍指向原本的畫格。
    if (!cells) return () => false;
    return (x, y) => {
      const col = Math.floor(x * width / warningStep);
      const row = Math.floor(y * height / warningStep);
      if (col < 0 || col >= columns || row < 0 || row >= rows) return false;
      const cell = cells[row * columns + col];
      return Boolean(cell & 1) && (cell & 6) !== 6;
    };
  }

  function track(canvas) {
    let video = null;
    let stopped = false;
    try {
      if (canvas.id === 'gl') {
        video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.style.cssText = 'position:fixed;left:-4px;top:-4px;width:1px;height:1px;opacity:0;pointer-events:none';
        video.srcObject = canvas.captureStream(8);
        document.body.append(video);
        video.play().catch(() => close());
      }
    } catch {
      close();
    }

    const buffer = document.createElement('canvas');
    const ctx = buffer.getContext('2d', { willReadFrequently: true });
    let scannedAt = -Infinity;
    let hazardsAt = -Infinity;
    let hazards = null;
    let frame;
    const markers = { magnet: { detect: findMagnet, work: {} }, potion: { detect: findPotion, work: {} } };

    function close() {
      stopped = true;
      if (video) {
        for (const track of video.srcObject?.getTracks() ?? []) track.stop();
        video.srcObject = null;
        video.remove();
      }
    }

    function capture() {
      const width = video ? video.videoWidth : canvas.width;
      const height = video ? video.videoHeight : canvas.height;
      if (!width || !height) return null;

      const w = Math.floor(Math.min(width * 0.96, width * 950 / Math.max(1, canvas.clientWidth)));
      const h = Math.floor(Math.min(height * 0.94, height * 730 / Math.max(1, canvas.clientHeight)));
      const x = Math.floor((width - w) / 2);
      const y = Math.floor(height * 0.49 - h / 2);
      const ratio = Math.min(1, 690 / w, 600 / h);
      const sampleWidth = Math.floor(w * ratio);
      const sampleHeight = Math.floor(h * ratio);
      if (sampleWidth < 24 || sampleHeight < 24) return null;
      if (buffer.width !== sampleWidth || buffer.height !== sampleHeight) {
        buffer.width = sampleWidth;
        buffer.height = sampleHeight;
      }

      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(video ?? canvas, x, y, w, h, 0, 0, sampleWidth, sampleHeight);
      return { pixels: ctx.getImageData(0, 0, sampleWidth, sampleHeight), x, y, w, h, width, height };
    }

    function recentFrame(now) {
      if (stopped || !ctx || (video && video.readyState < 2)) return null;
      if (now - scannedAt >= 210) {
        frame = capture();
        scannedAt = now;
      }
      return frame;
    }

    function read(now, kind) {
      try {
        const current = recentFrame(now);
        if (!current) return null;
        const state = markers[kind];
        if (state.scannedAt === scannedAt) return state.confirmed;
        const { pixels, x, y, w, h, width, height } = frame;
        const marker = state.detect(pixels, state.work);
        const point = marker ? { x: (x + marker.x * w) / width, y: (y + marker.y * h) / height } : null;
        const previous = state.previous;
        const stable = point && previous && scannedAt - state.scannedAt <= 750 &&
          Math.hypot(point.x - previous.x, point.y - previous.y) < 0.11;
        Object.assign(state, { scannedAt, previous: point, confirmed: stable ? point : null });
        return state.confirmed;
      } catch {
        close();
        return null;
      }
    }

    function readHazards(now) {
      try {
        const current = recentFrame(now);
        if (!current) return null;
        if (hazardsAt !== scannedAt) {
          const { pixels, x, y, w, h, width, height } = current;
          const marked = findHazards(pixels);
          hazards = (nx, ny) => marked((nx * width - x) / w, (ny * height - y) / h);
          hazardsAt = scannedAt;
        }
        return hazards;
      } catch {
        close();
        return null;
      }
    }

    return { read, readHazards, close };
  }

  const magnet = Object.freeze({ findMagnet, findPotion, findHazards, track });
  if (typeof module === 'object') module.exports = magnet;
  else globalThis.TuohuangMagnet = magnet;
})();
