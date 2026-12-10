const test = require('node:test');
const assert = require('node:assert/strict');
const { findMagnet, findPotion, findHazards, track } = require('../chrome-extension/magnet.js');

const colors = {
  magnetBlue: [35, 52, 172],
  yellow: [255, 220, 30],
  red: [203, 44, 48],
  cork: [141, 113, 40],
  glass: [144, 169, 195],
  white: [237, 237, 237],
  green: [54, 167, 33],
  blue: [36, 89, 157],
  pink: [161, 57, 128],
  purple: [104, 58, 160],
};
const magnetSample = [
  [0, 0, 'magnetBlue'], [-2, -2, 'magnetBlue'],
  [7, 6, 'red'], [6, 5, 'red'], [10, 8, 'red'], [8, 11, 'red'],
  [12, -3, 'yellow'], [5, -5, 'yellow'], [10, -4, 'yellow'], [15, -2, 'yellow'],
  [14, 1, 'yellow'], [16, 6, 'yellow'], [15, 10, 'yellow'],
];
const potionSamples = [
  [[0, 0, 'cork'], [6, 2, 'glass'], [8, 4, 'white'], [12, 4, 'white'],
    [8, 10, 'red'], [14, 12, 'red'], [19, 14, 'red'], [16, 18, 'red']],
  ...[['green', 'pink'], ['blue', 'purple']].map(([collar, liquid]) => [
    [0, 0, 'cork'], [8, 5, collar], [16, 11, 'white'], [18, 11, 'white'],
    [14, 14, liquid], [21, 16, liquid], [24, 18, liquid], [21, 21, liquid],
  ]),
];
const scales = [0.65, 0.78, 0.92, 1, 1.15, 1.32, 1.54, 1.8, 2.1];

function makeFrame(width = 141, height = 113) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function paint(frame, x, y, sample, scale = 1, alpha = 255) {
  for (const [dx, dy, color] of sample) {
    const col = Math.round(x + dx * scale);
    const row = Math.round(y + dy * scale);
    frame.data.set([...colors[color], alpha], 4 * (row * frame.width + col));
  }
}

function paintGround(frame, kind) {
  let seed = 1693;
  for (let i = 0; i < frame.data.length; i += 4) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    const bucket = seed >>> 29;
    const color = kind === 'magnet' ? (bucket < 2 && colors.magnetBlue) :
      (bucket === 0 ? colors.cork : (bucket === 1 && colors.white));
    frame.data.set([...(color || [48, 48, 48]), 255], i);
  }
}

function assertNear(frame, target, x, y) {
  assert.ok(target);
  assert.ok(Math.abs(target.x * frame.width - x) < 4, 'x near drop');
  assert.ok(Math.abs(target.y * frame.height - y) < 4, 'y near drop');
}

test('辨識橢圓紅色預警圈及畫面只出現單邊的紅色長帶', () => {
  const frame = makeFrame(320, 260);
  const fill = pixel => {
    for (let y = 0; y < frame.height; y += 1) {
      for (let x = 0; x < frame.width; x += 1) {
        frame.data.set([...pixel(x, y), 255], (y * frame.width + x) * 4);
      }
    }
  };
  const ground = [41, 75, 57];
  const tint = [84, 68, 52];
  fill((x, y) => {
    const r = Math.hypot((x - 160) / 60, (y - 130) / 38);
    return Math.abs(r - 1) < 0.03 ? [244, 132, 88] : r < 1 ? tint : ground;
  });
  const circle = findHazards(frame);
  assert.equal(circle(0.5, 0.5), true);
  assert.equal(circle(0.5, 0.24), false);
  assert.equal(circle(0.18, 0.5), false);
  fill((x, y) => {
    if (x >= 143 && x <= 182 && y >= 49 && y <= 52) return [232, 55, 45];
    if (x >= 154 && x <= 164 && y >= 72 && y <= 85) return [250, 78, 46];
    if (x >= 162 && x <= 174 && y >= 123 && y <= 132) return colors.red;
    return Math.abs(y - 172) <= 1 ? [233, 123, 84] : y < 172 ? tint : ground;
  });
  const band = findHazards(frame);
  assert.equal(band(0.5, 0.51), true);
  assert.equal(band(0.5, 0.75), false);
});

test('紅色數字、藥水、單純紅色背景和沒有填色的光圈不觸發躲避', () => {
  const frame = makeFrame(240, 160);
  for (let y = 0; y < frame.height; y += 1) {
    for (let x = 0; x < frame.width; x += 1) {
      const radius = Math.hypot((x - 120) / 52, (y - 80) / 38);
      const glow = Math.abs(radius - 1) < 0.036;
      const wall = x < 59;
      const digit = x > 60 && x < 72 && y > 12 && y < 26;
      frame.data.set([...(glow || digit ? [247, 120, 87] : wall ? [150, 42, 38] : [44, 64, 62]), 255],
        (y * frame.width + x) * 4);
    }
  }
  paint(frame, 166, 91, potionSamples[0]);
  const hazards = findHazards(frame);
  for (let x = 0.05; x < 1; x += 0.05) for (let y = 0.05; y < 1; y += 0.05) {
    assert.equal(hazards(x, y), false);
  }
});

test('磁鐵各尺度跨區塊辨識，並優先選中心附近的同圖示', () => {
  for (const scale of scales) {
    const frame = makeFrame();
    paint(frame, 15, 20, magnetSample, scale);
    assertNear(frame, findMagnet(frame), 15 + 8 * scale, 20 + 4 * scale);
  }
  const frame = makeFrame();
  paint(frame, 15, 20, magnetSample);
  paint(frame, 61, 53, magnetSample);
  assertNear(frame, findMagnet(frame), 69, 57);
});

test('三種藥水各尺度跨區塊辨識，並優先選離中心最近者', () => {
  for (const [index, sample] of potionSamples.entries()) {
    const [dx, dy] = index === 0 ? [13, 21] : [19, 25];
    for (const scale of [0.55, ...scales]) {
      const frame = makeFrame();
      paint(frame, 15, 31, sample, scale);
      assertNear(frame, findPotion(frame), 15 + dx * scale, 31 + dy * scale);
    }
  }
  const frame = makeFrame();
  paint(frame, 15, 20, potionSamples[0]);
  paint(frame, 52, 31, potionSamples[2]);
  assertNear(frame, findPotion(frame), 71, 56);
});

test('大面積藍色與棕白地面不誤判，地面仍能辨識孤立的掉落物', () => {
  const magnetFrame = makeFrame(660, 500);
  paintGround(magnetFrame, 'magnet');
  assert.equal(findMagnet(magnetFrame), null);
  paint(magnetFrame, 303, 231, magnetSample);
  assertNear(magnetFrame, findMagnet(magnetFrame), 311, 235);

  const potionFrame = makeFrame(660, 500);
  paintGround(potionFrame, 'potion');
  assert.equal(findPotion(potionFrame), null);
  paint(potionFrame, 303, 231, potionSamples[0]);
  assertNear(potionFrame, findPotion(potionFrame), 316, 252);
});

test('沒有必要顏色時維持無結果，透明顏色不計入', () => {
  const frame = makeFrame();
  paint(frame, 15, 31, magnetSample.filter(([, , color]) => color !== 'red'));
  paint(frame, 15, 31, magnetSample.filter(([, , color]) => color === 'red'), 1, 134);
  assert.equal(findMagnet(frame), null);

  const potionFrame = makeFrame();
  paint(potionFrame, 15, 31, potionSamples[2].filter(([, , color]) => color !== 'white'));
  paint(potionFrame, 15, 31, potionSamples[2].filter(([, , color]) => color === 'white'), 1, 134);
  assert.equal(findPotion(potionFrame), null);
});

test('部分區塊與最大容差內的必要顏色仍可命中', () => {
  const magnetFrame = makeFrame(69, 73);
  paint(magnetFrame, 33, 16, magnetSample, 2.1);
  // 右邊緣的黃色錨點向右移一個像素，並跨到最後一塊。
  paint(magnetFrame, 67, 29, [[0, 0, 'magnetBlue']]);
  paint(magnetFrame, 68, 29, [[0, 0, 'yellow']]);
  assertNear(magnetFrame, findMagnet(magnetFrame), 33 + 8 * 2.1, 16 + 4 * 2.1);

  const potionFrame = makeFrame(107, 107);
  paint(potionFrame, 51, 51, potionSamples[2], 2.1);
  // 最右瓶身液體移到比對盒右下角，接近畫面邊界。
  paint(potionFrame, 101, 89, [[0, 0, 'glass']]);
  paint(potionFrame, 103, 91, [[0, 0, 'purple']]);
  assertNear(potionFrame, findPotion(potionFrame), 51 + 19 * 2.1, 51 + 25 * 2.1);
});

test('追蹤器跨兩次擷取確認掉落，地面預警共用同一畫格', () => {
  let frame = makeFrame(144, 114);
  paint(frame, 41, 45, magnetSample);
  paint(frame, 82, 45, potionSamples[1]);
  let captures = 0;
  const previousDocument = global.document;
  global.document = {
    createElement: () => ({
      getContext: () => ({
        drawImage() {},
        getImageData() {
          captures += 1;
          return frame;
        },
      }),
    }),
  };
  try {
    const canvas = { width: 150, height: 122, clientWidth: 150, clientHeight: 122 };
    const tracker = track(canvas);
    assert.equal(tracker.read(0, 'magnet'), null);
    assert.equal(tracker.read(0, 'potion'), null);
    assert.equal(tracker.readHazards(0)(0.5, 0.5), false);
    assert.equal(tracker.read(209, 'magnet'), null);
    assert.equal(captures, 1);
    for (const [kind, detect] of [['magnet', findMagnet], ['potion', findPotion]]) {
      const marker = detect(frame);
      assert.deepEqual(tracker.read(210, kind), {
        x: (3 + marker.x * 144) / 150,
        y: (2 + marker.y * 114) / 122,
      });
    }
    assert.equal(captures, 2);
    assert.equal(tracker.read(1000, 'magnet'), null);

    Object.assign(canvas, { width: 334, height: 278, clientWidth: 334, clientHeight: 278 });
    frame = makeFrame(320, 261);
    for (let y = 0; y < frame.height; y += 1) {
      for (let x = 0; x < frame.width; x += 1) {
        const radius = Math.hypot((x - 160) / 60, (y - 130) / 38);
        const rgb = Math.abs(radius - 1) < 0.03 ? [244, 132, 88] : radius < 1 ? [84, 68, 52] : [41, 75, 57];
        frame.data.set([...rgb, 255], 4 * (y * frame.width + x));
      }
    }
    const warning = tracker.readHazards(1210);
    assert.equal(warning(0.5, 0.49), true);
    assert.equal(tracker.read(1210, 'magnet'), null);
    assert.equal(tracker.read(1210, 'potion'), null);
    frame.data.fill(0);
    assert.equal(tracker.readHazards(1420)(0.5, 0.49), false);
    assert.equal(warning(0.5, 0.49), true, '重用工作陣列後仍可查詢上一張紅色預警');
    assert.equal(tracker.read(1420, 'magnet'), null);
    assert.equal(tracker.read(1420, 'potion'), null);

    paintGround(frame, 'magnet');
    paint(frame, 141, 122, magnetSample, 1.54);
    paint(frame, 199, 133, potionSamples[2], 1.54);
    assert.equal(tracker.read(1630, 'magnet'), null);
    assert.equal(tracker.read(1630, 'potion'), null);
    for (const [kind, detect] of [['magnet', findMagnet], ['potion', findPotion]]) {
      const marker = detect(frame);
      assert.deepEqual(tracker.read(1840, kind), {
        x: (7 + marker.x * 320) / 334,
        y: (5 + marker.y * 261) / 278,
      });
    }
    tracker.close();
    assert.equal(tracker.read(2050, 'magnet'), null);
    assert.equal(tracker.readHazards(2050), null);
    assert.equal(captures, 7);
  } finally {
    if (previousDocument === undefined) delete global.document;
    else global.document = previousDocument;
  }
});
