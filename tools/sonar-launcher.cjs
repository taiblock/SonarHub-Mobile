// Original Sonar Hub app mark. Render Android 5–7 fallback PNGs from the
// same 64-unit geometry as the adaptive vector, without image dependencies.
const { crc32, deflateSync } = require('node:zlib')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
function chunk (name, body) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length)
  head.write(name, 4)
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(body, crc32(head.subarray(4))))
  return Buffer.concat([head, body, tail])
}
function rgba (x, y, round) {
  const r = Math.hypot(x, y)
  if (round ? r > 31 : Math.hypot(Math.max(Math.abs(x) - 16, 0), Math.max(Math.abs(y) - 16, 0)) > 14) return null
  if (Math.abs(r - 19) < 1.25) {
    const a = Math.atan2(y, x)
    return (a > 0.35 && a < 1.71) || (a > -2.79 && a < -1.43) ? [162, 229, 219] : [40, 78, 103]
  }
  if (Math.abs(r - 14) < 0.75) return [58, 113, 131]
  if (Math.hypot(x, Math.max(0, Math.abs(y) - 9)) <= 2.5) return [119, 227, 203]
  if (Math.hypot(Math.abs(x) - 7.5, Math.max(0, Math.abs(y) - 3.5)) <= 2.5) return [153, 229, 214]
  return [20, 36, 62]
}
function render (size, round) {
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size)
  head.writeUInt32BE(size, 4)
  head[8] = 8
  head[9] = 6
  const pixels = Buffer.alloc(size * (4 * size + 1))
  let offset = 0
  for (let iy = 0; iy < size; iy++) {
    offset++
    for (let ix = 0; ix < size; ix++) {
      let red = 0; let green = 0; let blue = 0; let alpha = 0
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const c = rgba((ix + (sx + 0.5) / 4) * 64 / size - 32, (iy + (sy + 0.5) / 4) * 64 / size - 32, round)
          if (c) {
            red += c[0]; green += c[1]; blue += c[2]; alpha++
          }
        }
      }
      const n = alpha || 1
      pixels[offset++] = Math.round(red / n)
      pixels[offset++] = Math.round(green / n)
      pixels[offset++] = Math.round(blue / n)
      pixels[offset++] = Math.round(255 * alpha / 16)
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))])
}
if (require.main === module) {
  assert.equal(require('../package.json').name, 'sonar-hub-mobile')
  for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
    for (const round of [false, true]) {
      const file = path.join(__dirname, '../android/app/src/main/res/mipmap-' + density, round ? 'ic_launcher_round.png' : 'ic_launcher.png')
      fs.writeFileSync(file, render(size, round))
    }
  }
}
module.exports = { render }
