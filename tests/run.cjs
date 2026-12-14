const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const entry = 'return {open,close,render,handleKey,updateTimeline,save,restore};';
const probe = 'return {open,close,render,handleKey,updateTimeline,save,restore,debug:()=>({h,tick,action,order,buildAt,pick,finishIntro,objectives,update,layout,pt,frameShape,drawUnitOnMap,drawSite,select:ids=>{selected=ids;}})};';
const source = read('../src/game.js');
if (!source.includes(entry)) throw new Error('Update history test adapter for current game exports.');
const root = path.join(__dirname, '..');
const fileExists = file => fs.existsSync(path.join(root, file));
// Reads width x height from PNG, WebP and JPEG headers so art swaps keep their tile size.
function imageSize(file) {
  const data = fs.readFileSync(path.join(root, file));
  if (data.toString('ascii', 8, 16) === 'WEBPVP8X') {
    return (1 + data.readUIntLE(24, 3)) + 'x' + (1 + data.readUIntLE(27, 3));
  }
  if (data.readUInt32BE(0) === 0x89504e47) return data.readUInt32BE(16) + 'x' + data.readUInt32BE(20);
  for (let i = 2; i + 9 < data.length;) {
    if (data[i] !== 0xff) { i++; continue; }
    const marker = data[i + 1], length = data.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return data.readUInt16BE(i + 7) + 'x' + data.readUInt16BE(i + 5);
    i += 2 + length;
  }
  return 'unknown';
}
vm.runInNewContext([read('browser-stub.js'), read('../src/terrain-data.js'), read('../src/audio.js'), source.replace(entry, probe), read('scenarios.js')].join('\n'), {console, fileExists, imageSize});
