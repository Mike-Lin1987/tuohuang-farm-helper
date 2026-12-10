const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

function measure(file, document) {
  let bytes = 0;
  function count(Type) {
    return new Proxy(Type, {
      construct(target, args) {
        const array = new target(...args);
        bytes += array.byteLength;
        return array;
      },
    });
  }
  const module = {};
  const source = readFileSync(join(__dirname, '../chrome-extension', file), 'utf8');
  vm.runInNewContext(source, { module, document, Uint8Array: count(Uint8Array), Int32Array: count(Int32Array) });
  return { api: module.exports, bytes: () => bytes };
}

function frame(width, height) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function dot(image, left, top, rgb, size = 5) {
  for (let y = top; y < top + size; y += 1) {
    for (let x = left; x < left + size; x += 1) {
      image.data.set([...rgb, 255], 4 * (y * image.width + x));
    }
  }
}

test('小地圖工作陣列可跨普通、水世界、空白及換尺寸畫格重用', () => {
  const measured = measure('rules.js');
  const { analyzeMinimap } = measured.api;
  const work = {};
  const picture = frame(132, 132);
  const blank = frame(132, 132);
  dot(picture, 62, 64, [243, 243, 243]);
  dot(picture, 75, 71, [250, 59, 59]);
  const aquatic = analyzeMinimap(picture, null, 1, true, 'final', work);
  assert.equal(aquatic.player.x, 64.5 / 132);
  const warmed = measured.bytes();
  assert.equal(analyzeMinimap(blank, null, 1, true, undefined, work).player, null);
  assert.equal(analyzeMinimap(blank, null, 1, true, 'final', work).boss, null);
  assert.equal(analyzeMinimap(picture, null, 1, false, undefined, work).player.x, aquatic.player.x);
  assert.equal(measured.bytes(), warmed);

  const resized = frame(264, 185);
  dot(resized, 116, 78, [243, 243, 243]);
  const expected = analyzeMinimap(resized, null, 2, true);
  assert.deepEqual(analyzeMinimap(resized, null, 2, true, undefined, work), expected);
  assert.equal(analyzeMinimap(blank, null, 1, true, undefined, work).player, null);
});

test('場景追蹤空畫格在暖機後、同一畫格多次取樣均無新工作陣列', () => {
  const picture = frame(144, 114);
  let reads = 0;
  const document = {
    createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData() { reads += 1; return picture; } }) }),
  };
  const measured = measure('magnet.js', document);
  const tracker = measured.api.track({ width: 150, height: 122, clientWidth: 150, clientHeight: 122 });
  const warnings = tracker.readHazards(0);
  assert.equal(warnings(0.5, 0.5), false);
  assert.equal(tracker.read(0, 'magnet'), null);
  assert.equal(tracker.read(0, 'potion'), null);
  const warmed = measured.bytes();
  for (const now of [209, 210, 420]) {
    assert.equal(tracker.read(now, 'magnet'), null);
    assert.equal(tracker.read(now, 'potion'), null);
    assert.equal(tracker.readHazards(now)(0.5, 0.5), false);
  }
  assert.equal(reads, 3);
  assert.equal(measured.bytes(), warmed);
  assert.notEqual(tracker.readHazards(420), warnings);
  assert.equal(warnings(0.5, 0.5), false);
});
