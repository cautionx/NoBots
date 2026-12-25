import { deflateSync } from 'node:zlib';
import { randomInt } from 'node:crypto';

// Five columns per glyph. Drawing digits locally avoids sending challenges to an image service.
const glyphs = {
  2: [14,17,1,2,4,8,31], 3: [30,1,1,14,1,1,30],
  4: [2,6,10,18,31,2,2], 5: [31,16,16,30,1,1,30],
  6: [14,16,16,30,17,17,14], 7: [31,1,2,4,8,8,8],
  8: [14,17,17,14,17,17,14], 9: [14,17,17,15,1,1,14]
};
function chunk(type, data) {
  const bytes = Buffer.concat([Buffer.from(type), data]);
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const result = Buffer.alloc(bytes.length + 8);
  result.writeUInt32BE(data.length);
  bytes.copy(result, 4);
  result.writeUInt32BE((crc ^ -1) >>> 0, result.length - 4);
  return result;
}
export function captchaPng(code) {
  const width = 190, height = 58, stride = width + 1;
  const pixels = Buffer.alloc(stride * height, 249);
  for (let y = 0; y < height; y++) pixels[y * stride] = 0;
  for (let i = 0; i < 340; i++) pixels[randomInt(height) * stride + 1 + randomInt(width)] = randomInt(130,210);
  Array.from(code).forEach((digit, n) => {
    const top = randomInt(8,17), left = 7 + n * 30 + randomInt(3);
    const tilt = randomInt(-2,3) / 10;
    glyphs[digit].forEach((row, y) => {
      for (let x = 0; x < 5; x++) {
        if (!(row & (16 >> x))) continue;
        for (let dy = 0; dy < 5; dy++) {
          const offset = (top + y * 5 + dy) * stride + 1 + left + x * 4 + Math.round((y * 5 + dy) * tilt);
          pixels.fill(34, offset, offset + 4);
        }
      }
    });
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit grayscale, default PNG filter and interlace methods.
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
