const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const entry = 'return {open,close,render,handleKey,updateTimeline,save,restore};';
const probe = 'return {open,close,render,handleKey,updateTimeline,save,restore,debug:()=>({h,tick,action,order,buildAt,pick,finishIntro,objectives,update,layout,pt,frameShape,select:ids=>{selected=ids;}})};';
const source = read('../src/game.js');
if (!source.includes(entry)) throw new Error('Update history test adapter for current game exports.');
vm.runInNewContext([read('browser-stub.js'), source.replace(entry, probe), read('scenarios.js')].join('\n'), {console});
