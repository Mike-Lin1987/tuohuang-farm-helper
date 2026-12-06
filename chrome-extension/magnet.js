(() => {
  'use strict';

  const scales = [0.65, 0.78, 0.92, 1, 1.15, 1.32, 1.54, 1.8, 2.1];
  const yellow = [[5, -5], [10, -4], [15, -2], [14, 1], [16, 6], [15, 10]];
  const red = [[6, 5], [10, 8], [8, 11]];

  function color(red, green, blue, alpha) {
    if (alpha < 135) return 0;
    if (blue >= 103 && blue - red >= 40 && blue - green >= 22) return 1;
    if (red >= 144 && green >= 108 && green >= red * 0.65 && Math.min(red, green) - blue >= 54) return 2;
    if (red >= 108 && red - green >= 56 && red - blue >= 44) return 3;
    return 0;
  }

  function findMagnet({ width, height, data }) {
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < pixels.length; i += 1) {
      const k = i * 4;
      pixels[i] = color(data[k], data[k + 1], data[k + 2], data[k + 3]);
    }

    const hits = (x, y, kind, tolerance) => {
      const px = Math.round(x);
      const py = Math.round(y);
      for (let row = Math.max(0, py - tolerance); row <= Math.min(height - 1, py + tolerance); row += 1) {
        for (let col = Math.max(0, px - tolerance); col <= Math.min(width - 1, px + tolerance); col += 1) {
          if (pixels[row * width + col] === kind) return true;
        }
      }
      return false;
    };

    let best = null;
    for (let index = 0; index < pixels.length; index += 1) {
      if (pixels[index] !== 1) continue;
      const x = index % width;
      const y = Math.floor(index / width);
      for (const scale of scales) {
        if (y < scale * 4 || x + scale * 16 >= width || y + scale * 10 >= height) continue;
        const slack = scale >= 1.45 ? 2 : 1;
        if (!hits(x - 2 * scale, y - 2 * scale, 1, slack)) continue;
        if (!hits(x + 7 * scale, y + 6 * scale, 3, slack)) continue;
        if (!hits(x + 12 * scale, y - 3 * scale, 2, slack)) continue;

        const redHits = red.filter(([dx, dy]) => hits(x + dx * scale, y + dy * scale, 3, slack)).length;
        const yellowHits = yellow.filter(([dx, dy]) => hits(x + dx * scale, y + dy * scale, 2, slack)).length;
        if (redHits < 2 || yellowHits < 5) continue;
        // 用兩個以上的紅色錨點與上、右黃色輪廓排除單色藥水和傷害數字。
        const target = { x: (x + 8 * scale) / width, y: (y + 4 * scale) / height };
        const score = redHits * 2 + yellowHits - Math.hypot(target.x - 0.5, target.y - 0.5);
        if (!best || score > best.score) best = { ...target, score };
      }
    }
    return best;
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
    let previous = null;
    let confirmed = null;

    function close() {
      stopped = true;
      if (video) {
        for (const track of video.srcObject?.getTracks() ?? []) track.stop();
        video.srcObject = null;
        video.remove();
      }
    }

    function read(now) {
      if (stopped || !ctx || (video && video.readyState < 2)) return null;
      if (now - scannedAt < 210) return confirmed;
      scannedAt = now;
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

      try {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(video ?? canvas, x, y, w, h, 0, 0, sampleWidth, sampleHeight);
        const marker = findMagnet(ctx.getImageData(0, 0, sampleWidth, sampleHeight));
        const point = marker ? { x: (x + marker.x * w) / width, y: (y + marker.y * h) / height } : null;
        const stable = point && previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 0.11;
        confirmed = stable ? point : null;
        previous = point;
      } catch {
        close();
        return null;
      }
      return confirmed;
    }

    return { read, close };
  }

  const magnet = Object.freeze({ findMagnet, track });
  if (typeof module === 'object') module.exports = magnet;
  else globalThis.TuohuangMagnet = magnet;
})();
