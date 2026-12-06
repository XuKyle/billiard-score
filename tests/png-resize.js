/* 纯 Node 实现 PNG 解码 -> 面积平均缩放 -> 重新编码，不依赖第三方库 */
const fs = require('fs');
const zlib = require('zlib');

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readChunks(buf) {
  let offset = 8;
  const chunks = [];
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    chunks.push({ type, data });
    offset += 12 + length;
  }
  return chunks;
}

function decodePng(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 1, 4) !== 'PNG') throw new Error('不是 PNG: ' + file);
  const chunks = readChunks(buf);
  const ihdr = chunks.find(c => c.type === 'IHDR').data;
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const bitDepth = ihdr[8];
  const colorType = ihdr[9];
  const interlace = ihdr[12];
  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    throw new Error('暂不支持的 PNG 格式 bitDepth=' + bitDepth + ' colorType=' + colorType + ' interlace=' + interlace);
  }
  const channels = colorType === 6 ? 4 : 3;
  const idat = Buffer.concat(chunks.filter(c => c.type === 'IDAT').map(c => c.data));
  const raw = zlib.inflateSync(idat);
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const line = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
      }
      cur[x] = value & 0xff;
    }
  }
  return { width, height, channels, data: out };
}

function resizeArea(img, targetW, targetH) {
  const { width, height, channels, data } = img;
  const out = Buffer.alloc(targetW * targetH * channels);
  const scaleX = width / targetW;
  const scaleY = height / targetH;
  for (let ty = 0; ty < targetH; ty++) {
    const sy0 = ty * scaleY;
    const sy1 = sy0 + scaleY;
    const yStart = Math.floor(sy0);
    const yEnd = Math.min(height, Math.ceil(sy1));
    for (let tx = 0; tx < targetW; tx++) {
      const sx0 = tx * scaleX;
      const sx1 = sx0 + scaleX;
      const xStart = Math.floor(sx0);
      const xEnd = Math.min(width, Math.ceil(sx1));
      let r = 0, g = 0, b = 0, a = 0, weightSum = 0;
      for (let y = yStart; y < yEnd; y++) {
        const wy = Math.min(y + 1, sy1) - Math.max(y, sy0);
        if (wy <= 0) continue;
        for (let x = xStart; x < xEnd; x++) {
          const wx = Math.min(x + 1, sx1) - Math.max(x, sx0);
          if (wx <= 0) continue;
          const w = wx * wy;
          const idx = (y * width + x) * channels;
          r += data[idx] * w;
          g += data[idx + 1] * w;
          b += data[idx + 2] * w;
          a += (channels === 4 ? data[idx + 3] : 255) * w;
          weightSum += w;
        }
      }
      const outIdx = (ty * targetW + tx) * channels;
      out[outIdx] = Math.round(r / weightSum);
      out[outIdx + 1] = Math.round(g / weightSum);
      out[outIdx + 2] = Math.round(b / weightSum);
      if (channels === 4) out[outIdx + 3] = Math.round(a / weightSum);
    }
  }
  return { width: targetW, height: targetH, channels, data: out };
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function encodePng(img) {
  const { width, height, channels, data } = img;
  const stride = width * channels;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = channels === 4 ? 6 : 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function convert(src, dest, size) {
  const img = decodePng(src);
  const resized = resizeArea(img, size, size);
  fs.writeFileSync(dest, encodePng(resized));
  return { src: img.width + 'x' + img.height, dest: size + 'x' + size };
}

if (require.main === module) {
  const dir = process.argv[2];
  const keys = (process.argv[3] || 'a,b,c,d').split(',');
  const sizes = (process.argv[4] || '512,144').split(',').map(Number);
  keys.forEach(k => {
    sizes.forEach(size => {
      const info = convert(
        dir + '/icon-' + k + '-1024.png',
        dir + '/icon-' + k + '-' + size + '.png',
        size
      );
      console.log('icon-' + k, info.src, '->', info.dest);
    });
  });
}

module.exports = { decodePng, resizeArea, encodePng, convert };
