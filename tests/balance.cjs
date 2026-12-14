// Plays free matches between the AI and a simple defensive player bot, headless.
// Usage: node tests/balance.cjs [path/to/game.js] [seconds] [map: green | dry | m01..m10]
// The bot keeps its workers busy, alternates workers (up to 7) and guards, holds its army at the keep, and never attacks.
// It is a yardstick for AI pressure, not a model of a good player.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const stub = fs.readFileSync(path.join(__dirname, 'browser-stub.js'), 'utf8');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../src/game.js'), 'utf8');
const limit = Number(process.argv[3] || 900);
const mapId = process.argv[4] || 'green';
const bot = `
function playMatch(enemy, level, limit){
  freeOptions={player:'rome',enemy,map:MAP,win:'keep',level};
  seed=54823;reset(0);
  let peak=0,seenWaves=0;const sizes=[];
  for(let i=0;i<limit*20&&!game.result;i++){
    if(i%20===0){
      const workers=game.units.filter(u=>u.team===0&&u.kind==='worker'&&u.hp>0).length;
      if(!game.queue.length) queueUnit(workers<7&&i%40===0?'worker':'guard');
      // Soldiers wait beside the keep, where raids arrive.
      const keep=building(0,'keep')||{x:215,y:225},post={x:keep.x+37,y:keep.y+40};
      for(const u of game.units) if(u.team===0&&u.hp>0&&isSoldier(u)&&!u.command&&distance(u,post)>70) u.command={action:'move',target:{x:post.x-10+random()*30,y:post.y-10+random()*30}};
      peak=Math.max(peak,game.units.filter(u=>u.team===1&&u.hp>0&&isSoldier(u)).length);
    }
    tick(1/20);
    const ai=game.free.ai;if(ai&&ai.waves>seenWaves){seenWaves=ai.waves;sizes.push(ai.wave?.members.length||0);}
  }
  const keep=building(0,'keep');
  return {enemy,level,result:!game.result?'none':building(1,'keep')?'ai':'player',
    time:Math.round(game.time),keep:keep?keep.hp:0,
    waves:game.free.ai?.waves??'-',avgWave:sizes.length?(sizes.reduce((a,b)=>a+b,0)/sizes.length).toFixed(1):'-',peakArmy:peak,
    playerSoldiers:game.units.filter(u=>u.team===0&&u.hp>0&&isSoldier(u)).length};
}
const rows=[];
for(const level of ['easy','normal','hard'])
  for(const enemy of Object.keys(civilizations)) rows.push(playMatch(enemy,level,LIMIT));
report(JSON.stringify(rows));
`.replace('LIMIT', String(limit)).replace('MAP', JSON.stringify(mapId));
let out = '';
const terrain = fs.readFileSync(path.join(__dirname, '../src/terrain-data.js'), 'utf8');
const audio = fs.readFileSync(path.join(__dirname, '../src/audio.js'), 'utf8');
vm.runInNewContext([stub, terrain, audio, source, bot].join('\n'), {console, report: s => { out = s; }, fileExists: () => true, imageSize: () => ''});
const rows = JSON.parse(out);
console.log('level   enemy    result  time  keepHP waves avgWave peakArmy playerSoldiers');
for (const r of rows) console.log([r.level.padEnd(7), r.enemy.padEnd(8), r.result.padEnd(6), String(r.time).padStart(5), String(r.keep).padStart(6), String(r.waves).padStart(5), String(r.avgWave).padStart(7), String(r.peakArmy).padStart(8), String(r.playerSoldiers).padStart(14)].join(' '));
