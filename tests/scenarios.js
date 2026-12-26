function assert(condition,message){if(!condition) throw Error(message);print('PASS '+message);}
function step(s){for(let i=0;i<s*30&&!game.result;i++)tick(1/30);paint();updateUI();}
function event(x,y,button=0){return {clientX:x,clientY:y,button,preventDefault(){}};}
function click(x,y){map.listeners.pointerdown(event(x,y));map.listeners.pointerup(event(x,y));}
function right(x,y){map.listeners.contextmenu(event(x,y,2));}
assert(game.units.filter(u=>u.kind==='worker').map(u=>u.profession).sort().join()==='carpenter,farmer,hunter,smith','starts with all four professions');
for(const key of ['farmer','carpenter','hunter','smith']){
  $('group').value=key;$('group').onchange();
  assert(selection.length===1&&selection[0].profession===key,'select '+key+' by profession');
}
assert($('rider').disabled&&$('chariot').disabled&&$('catapult').disabled&&!$('guard').disabled,'training respects available camp types');
$('worker-job').value='gold';$('worker').onclick();step(7);
const goldsmith=game.units.filter(u=>u.kind==='worker').at(-1);
assert(goldsmith.profession==='smith'&&goldsmith.work.kind==='gold'&&goldsmith.command.action==='harvest','new smith immediately mines assigned gold');
const hunter=game.units.find(u=>u.profession==='hunter');
const farmer=game.units.find(u=>u.profession==='farmer');
assert(hunter.work.job==='hunt' && farmer.work.job==='food','hunting and farming use separate food sites');
selection=[hunter];right(253,416);
assert(hunter.work.job==='hunt','hunter keeps profession if ordered to a field');
step(24);
assert(game.stock.gold>95 && game.stock.wood>125 && game.stock.iron>90 && game.stock.food>=175,'professions deliver all four resources');

reset();
game.age=2;updateUI();

Object.assign(game.stock,{gold:600,wood:800,food:600,iron:600});
$('workers').onclick();
for(const [kind,x,y] of [['stable',442,224],['wagonWorks',525,275],['siegeWorks',531,415]]){
  $(kind).onclick();click(x,y);
  const camp=game.buildings.find(b=>b.team===0&&b.kind===kind);
  assert(camp && camp.progress===0 && !$('guard').disabled,'placed '+kind+' construction');
}
step(24);
for(const [kind,producer] of [['guard','barracks'],['rider','stable'],['chariot','wagonWorks'],['catapult','siegeWorks']]){
  const camp=building(0,producer);
  assert(readyCamp(camp) && !$(kind).disabled,'completed camp unlocks '+kind);
  selection=[camp];right(551,451);
  $(kind).onclick();
  assert(game.queue.some(job=>job.kind===kind && job.camp===camp),'job reserved at '+producer);
}
step(16);
assert(!game.queue.length,'four camps train at the same time');
for(const kind of ['guard','rider','chariot','catapult']){
  const unit=game.units.filter(u=>u.team===0 && u.kind===kind).at(-1);

  assert(unit && (unit.command?.target?.x===551 || distance(unit,{x:551,y:451})<19),'new '+kind+' follows its camp rally point');
}
const cat=game.units.find(u=>u.kind==='catapult'&&u.team===0);
const structure=building(1,'keep');
cat.x=structure.x-145;cat.y=structure.y;cat.cooldown=0;
const before=structure.hp;
engage(cat,structure,.03);
assert(structure.hp===before-types.catapult.buildingDamage,'catapult has long-range bonus against buildings');
assert($('count-catapult').textContent===1,'dedicated catapult tally');
queueUnit('catapult');queueUnit('catapult');queueUnit('guard');
assert(game.queue.length===3,'can queue multiple at one facility');
for(const unit of game.units) if(unit.kind==="worker") unit.command=null;

const wood=game.stock.wood;
building(0,'siegeWorks').hp=0;
step(.3);
assert(game.stock.wood===wood+2*types.catapult.cost.wood && game.queue.length===1 && game.queue[0].kind==='guard','losing workshop refunds only its queue');
reset();
game.units.forEach(u=>{if(u.team===1)u.hp=0;});
$('army').onclick();$('attack-move').onclick();click(750,350);step(13);
assert(selection.every(u=>u.x>710),'movement and bridge crossing still work');
reset();
$("age-up").onclick();step(10);

const woodBeforeStable=game.stock.wood;

$('workers').onclick();$('stable').onclick();click(442,224);
assert(game.stock.wood===woodBeforeStable-100 && $('rider').disabled,'stable is affordable in a fresh match and gates training during construction');
step(19);
assert(!$('rider').disabled,'first stable unlocks riders without extra resources');
reset();
const hunters=game.units.filter(u=>u.profession==='hunter');
const hunt=hunters[0].work;
const field=game.units.find(u=>u.profession==='farmer').work;
for(let i=0;i<3;i++) harvest(spawn('worker',0,280+i*4,275),hunt);
step(.3);
assert(occupiedSlots(hunt)===hunt.capacity && occupiedSlots(field)===1,'hunting overflow waits independently of open fields');
reset();
function waitFor(test,seconds){
  for(let i=0;i<seconds&&!test()&&!game.result;i++) step(1);
}
function buildAt(kind,x,y){
  $('workers').onclick();$(kind).onclick();click(x,y);
}
function rallyArmy(x,y){
  $('army').onclick();$('attack-move').onclick();click(x,y);
}
assert(game.scenario.step===0 && $('objective').textContent===scenario[0].title,'match begins with guided economy');
$('worker-job').value='gold';$('worker').onclick();
$('worker-job').value='wood';$('worker').onclick();
waitFor(()=>game.scenario.step===1,35);
assert(game.scenario.step===1,'1. collect and deliver four resources from normal start');
buildAt('farm',325,335);
waitFor(()=>game.scenario.step===2,22);
assert(game.scenario.step===2,'2. complete a farm');
$("age-up").onclick();waitFor(()=>game.age===1,20);
assert(game.age===1,"research unlocks Era of Banners");

waitFor(()=>!$('stable').disabled,30);
buildAt('stable',442,224);
$('guard').onclick();
waitFor(()=>!$('rider').disabled,30);
$('rider').onclick();
waitFor(()=>game.scenario.step===3,18);
assert(game.scenario.step===3 && Number.isFinite(game.nextRaid),'3. train infantry and cavalry and activate raids');
rallyArmy(695,350);
waitFor(()=>game.scenario.step===4,40);
assert(game.scenario.step===4,'4. capture the contested bridge');
$("age-up").onclick();waitFor(()=>game.age===2,20);
assert(game.age===2,"bridge unlocks research of Siege Era");

waitFor(()=>!$('siegeWorks').disabled,35);
buildAt('siegeWorks',531,415);
if(!$('guard').disabled) $('guard').onclick();
if(!$('rider').disabled) $('rider').onclick();
waitFor(()=>!$('catapult').disabled,40);
$('catapult').onclick();
if(!$("scout").disabled) $("scout").onclick();

waitFor(()=>game.scenario.step===5,27);
assert(game.scenario.step===5,'5. build siege facility and train a catapult');
buildAt("tower",540,363);

for(let round=0;round<6&&!game.result;round++){
  if(!$('catapult').disabled) $('catapult').onclick();
  if(!$('guard').disabled) $('guard').onclick();
  if(!$('rider').disabled) $('rider').onclick();
  rallyArmy(1065,517);
  print("attack "+round+" t="+game.time+" allied "+game.units.filter(u=>u.team===0&&isSoldier(u)).map(u=>u.kind).join(",")+" keep "+building(1,"keep")?.hp);

  waitFor(()=>game.result,26);
  if(!game.result){$('army').onclick();right(1130,480);waitFor(()=>game.result,18);}
}
print('Campaign state '+JSON.stringify({result:game.result, time:game.time, step:game.scenario.step, own:building(0,'keep')?.hp, enemy:building(1,'keep')?.hp}));
assert(game.scenario.step===6 && game.result==='انتصار الراية الزرقا' && !$('report').hidden,'6. destroy keep and display complete victory debrief');
assert($('report-trained').textContent>=5 && $('report-missions').textContent==='6 / 6','debrief reports actual campaign totals');
$('replay').onclick();
assert(game.scenario.step===0 && $('report').hidden && game.scenario.losses===0,'play again resets campaign state');
building(0,'keep').hp=0;step(1);
assert(game.result==='سقوط الراية الزرقا' && !$('report').hidden,'loss shows debrief');
reset();
const frontierPoint={x:765,y:411};
assert(!canPlace(frontierPoint,'tower') && $('stable').disabled,'frontier and stable are locked at start');
$('storage').onclick();step(11);
assert(game.upgrades.storage && $('storage').disabled,'storage research completes once');
const collector=game.units.find(u=>u.profession==='farmer');
const gatherPoint=collector.work;
collector.x=gatherPoint.x;collector.y=gatherPoint.y;
collector.command={action:'harvest',node:gatherPoint,load:17,returning:false};
gather(collector,collector.command,1);
assert(collector.command.load===23 && !collector.command.returning,'storage increases actual carry amount');
$('age-up').onclick();step(10);
assert(game.age===1 && $('age-up').disabled && $('age-up').title.includes('المعبر'),'siege age requires bridge ownership');
$('armor').onclick();step(13);
const guard=game.units.find(u=>u.team===0&&u.kind==='guard');
const enemy=game.units.find(u=>u.team===1&&u.kind==='guard');
const hp=guard.hp;
strike(enemy,guard,17,false);
assert(guard.hp===hp-15,'armor reduces friendly military damage');
$("worker-job").value="gold";$("worker").onclick();waitFor(()=>game.stock.gold>=40,30);

game.bridge.owner=0;updateUI();
assert(canPlace(frontierPoint,'tower')&&!canPlace(frontierPoint,'farm')&&!$('age-up').disabled,'capturing bridge opens forward military construction and siege research');
$('workers').onclick();$('tower').onclick();click(frontierPoint.x,frontierPoint.y);
waitFor(()=>game.buildings.some(b=>b.team===0&&b.kind==='tower'&&b.progress>=1),28);
assert(game.buildings.some(b=>b.team===0&&b.kind==='tower'&&b.progress>=1&&b.x>706),'worker crosses river to finish the forward tower');
game.bridge.owner=1;updateUI();
assert(!canPlace({x:799,y:309},'tower'),'losing bridge closes new forward construction');
reset();
assert(game.age===0&&!game.upgrades.armor&&!game.research,'research and era reset on replay');
reset();
const cursor={clientX:300,clientY:280,deltaY:-110,deltaMode:0,preventDefault(){}};
const worldBefore=pointAt(cursor);
map.listeners.wheel(cursor);
const worldAfter=pointAt(cursor);
assert(camera.zoom>1&&distance(worldBefore,worldAfter)<.001,'zoom preserves the scene point beneath cursor');
const carpenter=game.units.find(u=>u.profession==='carpenter');
click(carpenter.x*fit+offsetX,(carpenter.y-15)*fit+offsetY);
assert(selection.includes(carpenter)&&$('selection-portrait').innerHTML.includes('atlas-portrait'),'camera inverse mapping selects character and displays portrait');
$('zoom-in').onclick();$('zoom-in').onclick();$('zoom-in').onclick();$('zoom-in').onclick();
assert(camera.zoom===2.35&&$('zoom-in').disabled,'zoom caps at 235 percent');
$('fit-view').onclick();
assert(camera.zoom===1&&offsetX===0&&offsetY===0,'fit returns to original overview');
assert($('stock').innerHTML.includes('<svg')&&$('worker').innerHTML.includes('cost-icon'),'resource icons appear in stock and prices');
minimap.width=204;minimap.height=110;paintMinimap();
minimap.listeners.click({clientX:921,clientY:478});
assert(camera.zoom>=1.5&&camera.x>800&&camera.y>440,'minimap navigation pans to the clicked region');
$('fit-view').onclick();
reset();
assert(duskLevel(0)===0&&duskLevel(220)===1&&duskLevel(90)<duskLevel(160),'lighting transitions with elapsed match time');
$('guard').onclick();
const drill=game.queue[0];
assert(drill?.camp.kind==='barracks','training marker is tied to the camp running that job');
drawBuildingLife(drill.camp,drill,.5);
const redGuard=game.units.find(u=>u.team===1&&u.kind==='guard');
const blueGuard=game.units.find(u=>u.team===0&&u.kind==='guard');
redGuard.hp=5;strike(blueGuard,redGuard,12,false);strike(blueGuard,redGuard,12,false);
assert(game.wrecks.length===1&&game.wrecks[0].unit,'unit loss emits debris once');
step(1.8);
assert(!game.wrecks.length,'visual debris expires');
assert(unlockedChapter===1&&!$('escort-option').disabled,'chapter-one victory unlocks chapter two');
$('next-mission').onclick();
assert(game.chapter===1&&game.units.filter(u=>u.kind==='convoy').length===3&&game.scenario.step===0,'second chapter starts with three supply wagons');
$('army').onclick();
assert(selection.every(isSoldier),'select army excludes supply wagons');
const firstWagon=game.units.find(u=>u.kind==='convoy');
const startWagon={x:firstWagon.x,y:firstWagon.y};
step(2);
assert(distance(firstWagon,startWagon)<1,'convoy waits before bridge objective');
buildAt('tower',542,400);
waitFor(()=>game.scenario.step>=1,28);
assert(game.scenario.step===1,'escort chapter starts by building a tower');
if(!$('guard').disabled) $('guard').onclick();
rallyArmy(679,349);
waitFor(()=>game.scenario.step===2,38);
assert(game.scenario.step===2&&game.bridge.owner===0,'capture unlocks escort route');
for(let k=0;k<22&&!game.result;k++){
  const carts=game.units.filter(u=>u.kind==='convoy'&&u.hp>0);
  if(!carts.length) break;
  const front=carts.reduce((a,b)=>a.x>b.x?a:b);
  const back=carts.reduce((a,b)=>a.x<b.x?a:b);
  const lead=convoyRoute[front.waypoint];
  const dx=lead.x-front.x,dy=lead.y-front.y,len=Math.max(1,Math.hypot(dx,dy));
  rallyArmy((front.x+back.x)/2+dx*36/len,(front.y+back.y)/2+dy*36/len);
  if(k%4===0&&!$('guard').disabled) $('guard').onclick();
  step(4);
}
print('escort '+JSON.stringify({result:game.result,time:game.time,delivered:game.escort.delivered,lost:game.escort.lost,remaining:game.units.filter(u=>u.kind==='convoy').map(u=>({x:u.x,y:u.y,hp:u.hp,waypoint:u.waypoint,status:u.escortStatus}))}));
assert(game.escort.delivered>=2&&game.result==='انتصار الراية الزرقا'&&$('report-missions').textContent==='3 / 3','escort goes through bridge and completes campaign by delivering two wagons');
assert($('next-mission').hidden,'final chapter does not offer an unavailable next mission');
$('replay').onclick();
assert(game.chapter===1&&game.escort.delivered===0&&!game.result,'replay restarts current chapter');
game.units.filter(u=>u.kind==='convoy').slice(0,2).forEach(u=>u.hp=0);
step(.3);
assert(game.escort.lost===2&&game.result==='سقوط الراية الزرقا','losing two carts ends escort mission');
$('campaign-chapter').value='0';$('campaign-chapter').onchange();
assert(game.chapter===0&&game.scenario.step===0,'chapter picker returns to first scenario');
reset(1);
game.scenario.step=2;
const wagon=game.units.find(u=>u.kind==='convoy');
const allied=game.units.filter(u=>u.team===0&&isSoldier(u));
for(const u of allied){u.x=460;u.y=180;}
tendConvoy(wagon,1/30);
assert(wagon.escortStatus==='مستنية الحراسة'&&!wagon.moving,'wagon stops if army is too far');
allied[0].x=wagon.x;allied[0].y=wagon.y+22;
const blocker=spawn('guard',1,wagon.x+40,wagon.y);
tendConvoy(wagon,1/30);
assert(wagon.escortStatus.includes('العدو')&&!wagon.moving,'wagon waits when enemies enter danger radius');
blocker.hp=0;tendConvoy(wagon,1/30);
assert(wagon.moving&&wagon.escortStatus==='في الطريق للمخيم','wagon resumes with guard and clear route');
reset();
assert(populationLimit()===28 && $('population-count').textContent==='7 / 28' && $('town').disabled,'start with capital population and locked town button');
$('age-up').onclick();
waitFor(()=>game.age===1,16);
waitFor(()=>!$('town').disabled,22);
buildAt('town',394,440);
const town=building(0,'town');
assert(town && !readyCamp(town) && populationLimit()===28 && $('count-town').textContent===0,'founding pays and reserves site but no cap until complete');
waitFor(()=>readyCamp(town),24);
assert(readyCamp(town) && populationLimit()===40 && $('count-town').textContent===1,'completed town adds twelve points of population capacity');
assert(!canPlace({x:478,y:426},'town'),'cities require spacing');
selection=[town];
$('worker-job').value='food';
$('worker').onclick();
assert(game.queue[0].camp===town,'choosing a secondary city trains worker there');
step(6);
const worker=game.units.filter(u=>u.kind==='worker').at(-1);
assert(worker.x>340&&worker.work.kind==='food','new worker spawns at the chosen city with immediate work');
const mine=nodes[3];
worker.x=mine.x;worker.y=mine.y;
worker.command={action:'harvest',node:mine,load:18,returning:true};
gather(worker,worker.command,.03);
assert(worker.command.dropoff===town,'delivery chooses nearby completed town');
town.hp=0;
gather(worker,worker.command,.03);
assert(worker.command.dropoff===building(0,'hall')&&populationLimit()===28,'destroyed town removes capacity and reroutes load to capital');
reset();
game.age=1;game.bridge.owner=0;
Object.assign(game.stock,{wood:550,gold:100,food:300,iron:200});
updateUI();
const forwardTown={x:755,y:424}, beyondBridge={x:875,y:446};
assert(canPlace(forwardTown,'town')&&!canPlace(beyondBridge,'farm'),'bridge allows founding but farm beyond frontier needs town');
buildAt('town',forwardTown.x,forwardTown.y);
const east=building(0,'town');
waitFor(()=>readyCamp(east),45);

assert(readyCamp(east)&&canPlace(beyondBridge,'farm'),'forward city expands buildable territory beyond bridge zone');
game.bridge.owner=1;
assert(canPlace(beyondBridge,'farm'),'completed town holds territory when bridge falls');
selection=[east];$('worker-job').value='iron';$('worker').onclick();
step(6);
const eastMiner=game.units.filter(u=>u.kind==='worker').at(-1);
assert(eastMiner.x>704&&eastMiner.work===nodes[7],'east city recruits go straight to claimed local resources');
east.hp=0;
assert(!canPlace(beyondBridge,'farm'),'loss of city removes its expansion rights');
reset();
while(populationUsed()<populationLimit()) spawn('guard',0,370,310);
updateUI();
assert($('worker').disabled&&$('guard').disabled,'training buttons disabled when population capacity is full');
const queueLength=game.queue.length;queueUnit('worker');
assert(game.queue.length===queueLength,'population cap cannot be bypassed with hotkeys');
reset();
assert($('market').disabled&&$('market-tools').hidden,'market gated by era and menus hidden without market');
$('age-up').onclick();
waitFor(()=>game.age===1,16);
buildAt('market',394,440);
const marketBuilding=building(0,'market');
assert(marketBuilding&&!readyCamp(marketBuilding)&&$('market-tools').hidden,'unfinished market does not trade');
waitFor(()=>readyCamp(marketBuilding),19);
assert(workingMarket()&&!$('market-tools').hidden,'completed market exposes quotes');
const oldWood=game.stock.wood,oldGold=game.stock.gold;
$('market-action').value='sellWood';$('market-action').onchange();$('exchange').onclick();
assert(game.stock.wood===oldWood-30&&game.stock.gold===oldGold+20&&quoteTrade('sellWood').amount===18,'selling wood settles exact trade and adjusts next price');
$('market-action').value='buyIron';$('market-action').onchange();
const oldIron=game.stock.iron,beforeBuy=game.stock.gold;
$('exchange').onclick();
assert(game.stock.iron===oldIron+18&&game.stock.gold===beforeBuy-24&&quoteTrade('buyIron').cost===27,'iron purchase and repeat price are correct');
$('pause').onclick();const pauseGold=game.stock.gold;$('exchange').onclick();assert(game.stock.gold===pauseGold,'paused trading cannot spend resources');$('pause').onclick();
step(23);assert(quoteTrade('sellWood').amount===20&&quoteTrade('buyIron').cost===24,'market rates recover with elapsed time');
marketBuilding.hp=0;step(.3);assert($('market-tools').hidden,'trade closes after market is destroyed');
reset();
{

const enemyKeep=building(1,'keep');
assert(!isVisible(enemyKeep)&&!game.visibility.seen[fogIndex(enemyKeep)]&&!hitAt({x:enemyKeep.x,y:enemyKeep.y-20},1),'unexplored enemy keep is hidden and cannot be targeted');
$('scout').onclick();
step(7);
const scout=game.units.find(u=>u.kind==='scout');
assert(scout&&visionRadius(scout)>visionRadius(game.units.find(u=>u.kind==='rider'))&&$('count-scout').textContent===1,'barracks trains faster long-vision scout');
scout.x=901;scout.y=490;refreshVisibility();
assert(isVisible(enemyKeep)&&enemyKeep.knownStanding&&hitAt({x:enemyKeep.x,y:enemyKeep.y-20},1)===enemyKeep,'scout reveals the whole selectable enemy building');
const allied=game.units.find(u=>u.kind==='guard'&&u.team===0);
selection=[allied];right(enemyKeep.x,enemyKeep.y-20);
assert(allied.command.action==='attack','visible enemy receives direct attack command');
scout.x=300;scout.y=300;refreshVisibility();step(.2);
assert(!isVisible(enemyKeep)&&game.visibility.seen[fogIndex(enemyKeep)]&&enemyKeep.knownStanding,'explored location stays in memory but enemy is hidden again');
assert(allied.command.action==='advance'&&allied.command.target.x===enemyKeep.x,'army follows last known location instead of tracking hidden target');
reset();$('scout').onclick();step(7);
const ranger=game.units.find(u=>u.kind==='scout');
selection=[ranger];
$('patrol').onclick();click(430,223);click(550,223);
assert(ranger.command.action==='patrol'&&orderMode===null,'two clicks establish scout patrol');
step(8);
assert(ranger.command.action==='patrol'&&ranger.x>=420&&ranger.x<=552,'scout keeps moving between patrol points');
right(440,230);
assert(ranger.command.action==='move','new movement order cancels patrol');
for(const unit of game.units) if(unit.kind!=='scout'&&isSoldier(unit))unit.x=unit.team===0?387:980;
ranger.x=610;ranger.y=348;ranger.command=null;step(7);
assert(game.bridge.owner!==0,'scout cannot claim bridge without combat troops');
reset();
assert(!game.visibility.seen[fogIndex(enemyKeep)]&&!game.units.some(u=>u.kind==='scout'),'replay resets exploration and scout roster');
}
{
  reset();
  const smith=game.units.find(unit=>unit.profession==='smith');
  const phaseBefore=smith.walkCycle;
  move(smith,{x:500,y:301},.2);
  const walking=animationPose(smith);
  assert(smith.walkCycle>phaseBefore && walking.bob>=0 && Number.isFinite(walking.swing),'foot pose follows actual movement distance');
  const mine=smith.work;
  smith.x=mine.x;smith.y=mine.y;smith.moving=false;
  gather(smith,smith.command,.2);
  assert(smith.workPose==='smith','worker animates only once actually gathering');
  drawFigure(smith);
  const hall=building(0,'hall');
  smith.x=hall.x;smith.y=hall.y+20;hall.hp-=15;
  assert(repairNearby(smith,.2)&&smith.workPose==='hammer','repair drives hammer motion');
  const catapult=spawn('catapult',0,440,290);
  const target=spawn('guard',1,488,290);
  strike(catapult,target,8,true);
  const launched=animationPose(catapult);
  assert(launched.attack===1 && launched.recoil>0 && target.hitDirection===1,'strike starts source recoil and target direction');
  drawSiege(catapult);
  game.time+=.32;
  assert(animationPose(catapult).recoil<launched.recoil&&animationPose(catapult).recoil>0,'siege recoil eases out');
  game.time+=.5;
  assert(animationPose(catapult).attack===0&&animationPose(catapult).recoil===0,'attack animation returns to rest');
  const elapsed=game.time;
  game.paused=true;frame(100);
  assert(game.time===elapsed,'pause also freezes animation timeline');
}
{
  reset();
  assert(Object.keys(civilizations).length===5 && ages.length===6,'five civilizations and six actual eras');
  const artFiles=[art.cover,art.village,...Object.keys(civilizations).map(art.civilization),...storyResources.map(art.resource),
    ...eraArt.flatMap((_,era)=>[...iconKinds.map(kind=>art.icon(era,kind)),...portraitRoles.map(role=>art.portrait(era,role))])];
  assert(artFiles.length===67 && artFiles.every(path=>path.startsWith('assets/')),'all artwork is read from the assets folder');
  const missingArt=artFiles.filter(path=>!fileExists(path));
  assert(!missingArt.length,'every artwork file exists'+(missingArt.length?': '+missingArt.join(', '):''));
  const wrongSize=artFiles.filter(path=>!/(cover|village)/.test(path)).filter(path=>{const size=imageSize(path);return path.includes('/icons/')?size!=='140x140':path.includes('/portraits/')?size!=='288x288':path.includes('/resources/')?size!=='128x128':size!=='285x240';});
  assert(!wrongSize.length,'artwork files keep their tile sizes'+(wrongSize.length?': '+wrongSize.join(', '):''));
  assert(art.icon(9,'resource').includes('rome-')&&art.icon(-1,'resource').includes('settlement-'),'era art stays inside the six eras');
  const atlasTitle=$('civilizations').innerHTML;
  assert(atlasTitle.includes('روض')===false && atlasTitle.includes('روما') && atlasTitle.includes('مصر'),'civilization chooser displays the intended cards');
  $('open-chronicle').onclick(); assert($('chronicle').open,'chronicle opens from game toolbar');
  $('civilization-greece').onclick();
  assert(chosenCivilization==='greece'&&$('chronicle-info').textContent.includes('الإغريق'),'choosing updates the displayed faction perk');
  $('start-chronicle').onclick();
  assert(!$('chronicle').open && game.civilization==='greece' && game.chapter===0,'begin starts the campaign with chosen faction');
  assert(visionRadius({kind:'scout',team:0})===320 && visionRadius({kind:'scout',team:1})===292,'Greek scout bonus only applies to player');
  $('civilization-babylon').onclick();$('start-chronicle').onclick();
  assert(quoteTrade('sellWood').amount===22,'Babylon receives a trade bonus');
  $('civilization-egypt').onclick();$('start-chronicle').onclick();
  assert(game.civilization==='egypt'&&civBonus('farm')===2,'Egypt has farm bonus loaded');
  $('civilization-assyria').onclick();$('start-chronicle').onclick();
  assert(game.civilization==='assyria'&&civBonus('tower')===2,'Assyrian towers receive combat bonus');
  $('civilization-rome').onclick();$('start-chronicle').onclick();
  assert(civBonus('construction')===.12,'Rome provides construction bonus');
  Object.assign(game.stock,{gold:1000,food:1000,wood:1000,iron:1000});
  game.bridge.owner=0;updateUI();
  for(let i=1;i<=5;i++){
    $('age-up').onclick();
    assert(game.research?.spec===ages[i],'can start era '+i);
    tickResearch(ages[i].time+.1);
    assert(game.age===i && $('age-name').textContent===ages[i].name,'complete research and reveal art for era '+i);
  }
  assert($('age-up').disabled && quoteTrade('sellWood').amount===23,'sixth era closes advancement and retains era bonuses');
  const farmer=game.units.find(u=>u.profession==='farmer');
  selection=[farmer];updateUI();
  assert($('selection-portrait').innerHTML.includes('atlas-portrait') && $('selection-portrait').innerHTML.includes('portraits/rome-farmer.png'),'in-game worker portrait advances to the sixth era');
  assert($('current-age-art').getAttribute('style').includes('icons/rome-architecture.jpg'),'era badge shows the sixth era icon');
  const guard=game.units.find(u=>u.kind==='guard');selection=[guard];portraitIcon=null;updateUI();
  assert($('selection-portrait').innerHTML.includes('portraits/rome-warrior.png'),'guards use the warrior portrait of the current era');
}
{
  function hp(point){
    const d=historyMode.debug(),origin=d.pt({clientX:0,clientY:0}),a=d.pt({clientX:1,clientY:1});
    return {clientX:(point.x-origin.x)/(a.x-origin.x),clientY:(point.y-origin.y)/(a.y-origin.y),button:0,preventDefault(){}};
  }
  function histClick(point){const e=hp(point),el=$('hist-canvas');el.listeners.pointerdown(e);el.listeners.pointerup(e);}
  function histTick(s){const d=historyMode.debug();for(let i=0;i<s*12&&d.h.result==='';i++)d.tick(1/12);d.update();}
  function at(){return historyMode.debug().h;}
  function site(kind){const [_,x,y]=historicalData.chapters[at().chapter].sites.find(entry=>entry[0]===kind);return {x,y};}
  function selectHist(i){const u=at().units[i];histClick({x:u.x,y:u.y-12});}
  function collect(i,kind){selectHist(i);$('hist-order').onclick();histClick(site(kind));}
  function make(x,y,i=2){selectHist(i);$('hist-build').onclick();histClick({x,y});}
  function next(){
    $('hist-next').onclick();
    $('hist-skip').onclick();
  }
  $('menu-story').onclick();
  assert(at().chapter===0&&at().units.length===4&&Object.keys(at().stock).join()==='grain,food,wood,seed','historical main entry starts four workers with period resources only');
  $('hist-start').onclick();
  $('hist-start').onclick();
  collect(0,'grain');collect(1,'wood');
  histTick(8);
  assert(at().flags.firstGrain>=6 && at().step===2,'trackpad order deposits wild grain and reaches the seed choice');
  $('seed-slider').value='8';$('seed-confirm').onclick();
  histTick(5);
  make(445,396);
  histTick(16);
  assert(at().buildings[0]?.progress===1 && at().stock.seed===8,'granary completes and reserved seeds remain');
  $('hist-act').onclick();histTick(24);$('hist-act').onclick();
  assert(at().result==='win' && !$('hist-next').hidden,'first harvest completes first chapter and unlocks Egypt');
  const granary={...at().buildings[0]};
  $('hist-next').onclick();
  $('valley-0').onclick();
  assert(at().valley.skill==='صناعة الأوعية' && at().units[0].name===at().valley.apprentice,'next generation inherits the first household skill');
  assert(at().buildings[0].x===granary.x && at().buildings[0].y===granary.y,'return to the same granary after twenty years');
  const stock=at().stock.wood;
  $('valley-path').onclick();
  assert(at().stock.wood===stock-4 && at().valley.grazing.includes('مرور'),'grazing corridor costs timber and grants passage');
  const paid=at().stock.grain;
  $('valley-grain').onclick();
  assert(at().stock.grain===paid-2 && at().valley.wool===1,'market ledger exchanges two grain for one fleece');
  $('valley-upstream').onclick();
  assert(at().valley.water.join()==='3,2,1' && at().valley.phase==='repair','short season exposes downstream deficit');
  historyMode.open(0,true);
  assert(at().valley.phase==='repair' && !$('hist-choice').hidden,'resume at the unresolved downstream claim');
  $('valley-release').onclick();
  assert(at().valley.water.join()==='2,2,2' && at().valley.phase==='settled','redistribution serves all villages with six shares');
  next();
  assert(at().valley.wool===1 && at().valley.granary.x===granary.x,'valley ledger travels into Egypt');
  assert(at().chapter===1&&historicalData.chapters[1].water==='nile'&&Object.hasOwn(at().stock,'stone'),'Egypt changes map, opening, resource types and objective');
  $('hist-pick-heavy').onclick();
  collect(0,'stone');collect(1,'stone');collect(2,'food');make(528,408,3);
  histTick(27);
  assert(at().stock.stone>=12 && at().buildings[0]?.progress===1,'quarry and pier prepare shipment');
  $('hist-act').onclick();histTick(5);
  assert(at().journey?.cargo===12 && !at().flags.stone,'cargo waits until delivery');
  $('hist-save').onclick();const elapsed=at().journey.elapsed;
  historyMode.open(0,true);
  assert(at().journey?.elapsed===elapsed&&at().journey.cargo===12,'saved voyage resumes with same cargo and progress');
  $('hist-pause').onclick();histTick(4);assert(at().journey.elapsed===elapsed,'pause freezes shipment and clock');$('hist-pause').onclick();
  $('hist-speed').onclick();histTick(9);
  assert(at().result==='win'&&at().flags.stone===12,'double speed advances ship and loads stone exactly once');
  next();$('hist-pick-safe').onclick();
  make(376,350,1);make(522,317,2);histTick(21);
  assert(at().buildings.length===2&&at().buildings.every(b=>b.progress===1),'Assyria can build both relay stations');
  $('hist-act').onclick();histTick(25);
  assert(at().result==='win'&&at().flags.messageArrived,'courier reaches Nineveh objective');
  next();$('hist-pick-pact').onclick();$('hist-act').onclick();histTick(19);
  assert(at().result==='win'&&at().flags.waterHeld>=18,'Babylon sustains water after a distribution pact');
  next();$('hist-pick-gold').onclick();
  collect(0,'oil');collect(1,'oil');make(511,390,2);histTick(24);$('hist-act').onclick();histTick(27);
  assert(at().result==='win'&&at().flags.marketArrived,'Greek port agreement returns a grain shipment');
  next();$('hist-pick-direct').onclick();
  collect(0,'stone');collect(1,'stone');histTick(28);
  make(434,266,2);make(569,316,3);histTick(21);
  $('hist-act').onclick();histTick(19);
  assert(at().result==='win'&&at().stock.water>0&&$('hist-next').hidden,'Rome delivers water and closes six-chapter campaign');
  // Audit 3eba9ab: a canal section beside the forum trapped stone carriers in a detour loop.
  function romeRun(first){
    historyMode.open(5);if(!$('hist-skip').hidden)$('hist-skip').onclick();$('hist-pick-direct').onclick();
    collect(0,'stone');collect(1,'stone');make(first.x,first.y,2);histTick(14);make(330,330,3);histTick(81);
    return at().stock.stone;
  }
  for(const spot of [{x:246,y:270},{x:240,y:240},{x:280,y:280},{x:320,y:200},{x:400,y:200}])
    assert(romeRun(spot)>=6,'stone carriers route around a canal section at '+spot.x+','+spot.y);
  {
    historyMode.open(5);if(!$('hist-skip').hidden)$('hist-skip').onclick();$('hist-pick-direct').onclick();
    // Sixteen finished sections ring the quarry; three are missing, and the middle of that gap
    // is a legal spot by spacing alone (53+ from every section). Building there would seal the quarry.
    const quarry=site('stone'),ring=[];
    for(let k=0;k<16;k++){const a=k*Math.PI/8+Math.PI/2;ring.push({x:quarry.x+70*Math.cos(a),y:quarry.y+70*Math.sin(a)});}
    const gap=ring[0];
    ring.slice(2,15).forEach((p,k)=>at().buildings.push({id:'wall'+k,kind:'ring-wall',x:p.x,y:p.y,progress:1,time:1,cost:{},label:'قسم'}));
    assert(at().buildings.every(b=>Math.hypot(b.x-gap.x,b.y-gap.y)>53),'the sealing spot passes the spacing rule');
    const count=at().buildings.length;make(gap.x,gap.y,2);
    assert(at().buildings.length===count,'a building that would wall off a resource site is refused');
  }
  // Audit 3eba9ab: the pier and the harbour never changed where a voyage started or how long it took.
  function dockTrip(chapter,pick,kind,dock){
    historyMode.open(chapter);if(!$('hist-skip').hidden)$('hist-skip').onclick();$(pick).onclick();
    const d=historyMode.debug();Object.assign(d.h.stock,{stone:40,food:40,oil:40,gold:40});
    d.h.buildings.push({id:'dock',kind,x:dock.x,y:dock.y,progress:1,time:1,cost:{},label:kind});
    d.action();return d.h.journey;
  }
  const pathLength=route=>route.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-route[i].x,p.y-route[i].y),0);
  {
    const near=dockTrip(1,'hist-pick-heavy','pier',{x:575,y:396}),far=dockTrip(1,'hist-pick-heavy','pier',{x:420,y:396});
    assert(near.route[0].x===575&&far.route[0].x===420&&far.route[0].y===396,'the stone voyage starts at the pier');
    assert(far.duration>near.duration*1.5&&near.duration<18,'a pier far from the Nile makes the stone voyage longer');
    // The 165 px overland leg is short next to the river, so it must not take a full share of the time.
    const d=historyMode.debug(),total=pathLength(far.route);
    for(let i=0;i<24;i++)d.tick(1/12);
    assert(Math.abs(far.x-(420+total*far.elapsed/far.duration))<.5&&far.y===396,'the voyage moves at one steady pace along its route');
    for(let i=0;i<Math.ceil(far.duration*12)+12;i++)d.tick(1/12);
    assert(!d.h.journey&&d.h.flags.stone===12,'the longer stone voyage still delivers its cargo once');
  }
  {
    const near=dockTrip(4,'hist-pick-gold','harbor',{x:545,y:339}),far=dockTrip(4,'hist-pick-gold','harbor',{x:400,y:339});
    assert(far.route[0].x===400&&far.route.at(-1).x===400&&far.route.at(-1).y===339,'the grain ship leaves from the harbour and returns to it');
    assert(far.duration>near.duration*1.4&&near.duration<26,'a harbour far from the sea makes the grain voyage longer');
  }
  // Audit 3eba9ab: the protected Assyrian road ran through a fixed point, not through the two stations.
  function courier(pick,stations){
    historyMode.open(2);if(!$('hist-skip').hidden)$('hist-skip').onclick();$(pick).onclick();
    const d=historyMode.debug();d.h.stock.food=40;
    stations.forEach((s,k)=>d.h.buildings.push({id:'station'+k,kind:'station',x:s.x,y:s.y,progress:1,time:1,cost:{},label:'محطة'}));
    d.action();return d.h.journey;
  }
  {
    historyMode.open(2);if(!$('hist-skip').hidden)$('hist-skip').onclick();$('hist-pick-safe').onclick();
    assert(historyMode.debug().objectives()[1].includes('الرسول هيعدّي على المحطتين'),'the station objective says the protected courier walks past both stations');
  }
  {
    const a={x:560,y:330},b={x:300,y:170},home={x:184,y:287},city={x:762,y:239};
    const safe=courier('hist-pick-safe',[a,b]),near=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<1;
    assert(safe.route.length===4&&near(safe.route[0],home)&&near(safe.route[1],b)&&near(safe.route[2],a)&&near(safe.route[3],city),'the protected road runs from the gate through both stations, in the shorter order, to the city');
    const d=historyMode.debug(),seen=new Set();
    for(let i=0;i<Math.ceil(safe.duration*12)+12&&d.h.journey;i++){
      d.tick(1/12);const j=d.h.journey;if(!j)break;
      // Sample the courier's position each frame: it must actually pass each station on the way.
      [a,b].forEach((s,k)=>{if(Math.hypot(j.x-s.x,j.y-s.y)<4)seen.add(k);});
    }
    assert(seen.size===2,'the courier on the protected road walks past both stations');
    assert(d.h.flags.messageArrived&&d.h.result==='win','the message still arrives over the protected road');
    // Stations on the old line keep the old 24 s; stations far off the road make the trip longer.
    const onLine=courier('hist-pick-safe',[{x:371.5,y:333.5},{x:559,y:380}]);
    const detour=courier('hist-pick-safe',[{x:250,y:470},{x:700,y:470}]);
    assert(Math.abs(onLine.duration-24)<.5&&detour.duration>30,'stations far off the road make the protected trip longer');
    const fast=courier('hist-pick-fast',[a,b]);
    assert(fast.duration===13&&fast.route.length===3&&near(fast.route[1],{x:539,y:230}),'the open road keeps its own route and time');
    // An old save with a protected trip in flight keeps its stored route.
    const stored=courier('hist-pick-safe',[a,b]);stored.route=[{...home},{x:559,y:380},{...city}];
    historyMode.save();historyMode.open(2,true);
    const resumed=historyMode.debug().h.journey;
    assert(resumed&&resumed.route.length===3&&resumed.route[1].x===559,'a saved protected trip resumes on its stored route');
  }
  historyMode.close();
}
{
  function freeStart(win,level='normal',map='green'){
    $('free-player').value='egypt';$('free-enemy').value='rome';$('free-win').value=win;$('free-difficulty').value=level;$('free-map').value=map;
    $('free-start').onclick();
  }
  freeStart('keep','hard','dry');
  assert(game.free.config.player==='egypt'&&game.free.config.enemy==='rome'&&nodes[0].x===120,'free setup applies factions, difficulty and dry map deposits');
  step(.1);const think=game.free.ai.nextThink;game.free.ai.nextThink=Infinity;
  const wood=game.free.enemyStock.wood;
  step(17);
  assert(game.free.enemyStock.wood>wood,'AI workers deliver production into their own economy');
  game.free.ai.nextThink=think;
  step(3);
  assert(game.free.recruits.length>0||game.units.filter(u=>u.team===1&&isSoldier(u)).length>3,'AI uses actual stock to order military units');
  const returning=game.units.find(u=>u.team===0&&u.kind==='worker'&&u.command?.action==='harvest');
  const expectedNode=returning.command.node;
  returning.command.returning=true;returning.command.load=12;
  saveFree();assert(loadFree(),'free match round trips through versioned browser save');
  const loaded=game.units.find(u=>u.command?.returning&&u.command.load===12);
  assert(loaded.command.node===expectedNode,'load reconnects static resource identity and keeps carried load');
  saveFree();
  building(1,'keep').hp=0;step(.3);
  assert(game.result==='انتصار الراية الزرقا','free capital victory is applied');
  freeStart('trade','easy');
  game.age=1;Object.assign(game.stock,{wood:400,gold:200,food:250});updateUI();
  buildAt('market',394,440);
  step(16);
  $('market-action').value='sellWood';
  while(game.free.playerTrade<72&&game.stock.wood>=30)$('exchange').onclick();
  step(.3);
  assert(game.free.playerTrade>=72&&game.result==='انتصار الراية الزرقا','earned gold triggers free trade victory');
  freeStart('project');
  game.age=2;Object.assign(game.stock,{wood:550,gold:350,iron:300});updateUI();
  buildAt('project',410,431);
  step(42);
  assert(game.result==='انتصار الراية الزرقا','completed civic project triggers free project victory');
}
{
  historyMode.open(0);const d=historyMode.debug(); d.finishIntro(); if(d.h.night?.phase==='planning') d.finishIntro();
  d.select(['u3']);Object.assign(d.h.flags,{selected:true,firstGrain:8,choice:'seed'});
  d.h.stock.wood=60;d.update();
  $('hist-focus').onclick();
  d.order({x:368,y:300});
  assert(d.h.buildings.length===1 && d.h.buildings[0].kind==='granary','objective button places a granary using the normal order path');
  assert(d.objectives()[0].includes('جارٍ'),'construction objective updates immediately');
  for(let i=0;i<1200;i++)d.tick(1/30);
  assert(d.h.buildings[0].progress===1,'selected worker completes the granary');
  assert(typeof d.frameShape==='function','history renderer available');
  const sprite=document.getElementById('new-canvas');sprite.naturalWidth=288;sprite.naturalHeight=288;sprite.complete=true;
  d.frameShape();
  d.select(['u2']);d.update();
  assert($('hist-portrait').getAttribute('style').includes('portraits/settlement-farmer.png'),'history card shows the selected family portrait');
  d.select(['u3']);d.update();
  assert($('hist-portrait').getAttribute('style').includes('portraits/settlement-courier.png'),'carrier family uses the courier portrait on the card');
  d.select([]);d.update();
  assert($('hist-portrait').getAttribute('style')===null,'portrait clears when nothing is selected');
  const marker='<span>unchanged</span>';$('hist-stock').innerHTML=marker;d.update();
  assert($('hist-stock').innerHTML===marker,'resource bar is not rebuilt when nothing changed');
  d.h.stock.wood+=1;d.update();
  assert($('hist-stock').innerHTML!==marker&&$('hist-stock').innerHTML.includes('resources/grain.png'),'resource bar refreshes when stock changes');
}

{
  historyMode.open(0);
  let d = historyMode.debug();
  d.finishIntro(); if(d.h.night?.phase==='planning') d.finishIntro();
  d.select(['u3']);
  const site = {x:368, y:300};
  $('hist-build').onclick();
  d.order(site);
  assert(d.h.stock.wood===12 && !d.h.buildings.length && d.h.message.includes('2 الأخشاب'), 'rejected granary states missing wood and preserves stock');
  d.h.stock.wood=20;
  d.order(site);
  assert(d.h.stock.wood===6 && d.h.buildings.length===1, 'placing a granary debits exactly fourteen wood');
  historyMode.save();
  historyMode.open(0,true);
  d=historyMode.debug();
  assert(d.h.stock.wood===6 && d.h.buildings[0].cost.wood===14,'resuming construction preserves payment');
  d.select([d.h.buildings[0].id]);
  $('hist-cancel').onclick();
  $('hist-cancel').onclick();
  assert(d.h.stock.wood===16 && !d.h.buildings.length,'immediate cancellation returns ten wood exactly once');

  const key='rise-of-power-history-v1';
  const old=JSON.parse(localStorage.getItem(key));
  delete old.buildLedgerVersion;
  old.stock.wood=20;
  old.stock.kind=null;
  localStorage.setItem(key,JSON.stringify(old));
  historyMode.open(0,true);
  d=historyMode.debug();
  assert(d.h.stock.wood===20 && !Object.hasOwn(d.h.stock,'kind'),'legacy balances preserved and non-resource fields removed');
  d.select([d.h.buildings[0].id]);
  $('hist-cancel').onclick();
  assert(d.h.stock.wood===20,'legacy unpaid construction gives no refund');
}

for(const [chapter,spec] of historicalData.chapters.entries()){
  historyMode.open(chapter);
  const d=historyMode.debug();
  d.finishIntro(); if(d.h.night?.phase==='planning') d.finishIntro();
  const before={...d.h.stock};
  for(const [key,value] of Object.entries(spec.build.cost)){
    before[key]=value+10;
    d.h.stock[key]=before[key];
  }
  const site={x:520,y:396};
  d.buildAt(site);
  const keys=Object.keys(before);
  assert(d.h.buildings.length===1 && Object.keys(d.h.stock).length===keys.length &&
    keys.every(key=>d.h.stock[key]===before[key]-(spec.build.cost[key]||0)),
    'construction only charges listed resources in chapter '+chapter);
  d.h.buildings[0].progress=.5;
  d.select([d.h.buildings[0].id]);
  $('hist-cancel').onclick();
  assert(keys.every(key=>{
    const cost=spec.build.cost[key]||0;
    return d.h.stock[key]===before[key]-cost+Math.floor(cost*.5*.75);
  }),'partial cancellation respects each paid resource in chapter '+chapter);
}

{
  // Fix 2: a second build order queues behind the first, and any worker sent to an unfinished site finishes it for free.
  historyMode.open(2);
  let d=historyMode.debug();d.finishIntro();if(d.h.night?.phase==='planning')d.finishIntro();
  const wood=d.h.stock.wood,cost=historicalData.chapters[2].build.cost.wood,builder=d.h.units[0];
  d.select([builder.id]);d.buildAt({x:520,y:396});
  d.select([builder.id]);d.buildAt({x:600,y:300});
  const [first,second]=d.h.buildings;
  assert(builder.command?.target===first.id&&builder.orders?.length===1&&builder.orders[0].target===second.id,'a busy builder queues the next station instead of abandoning the first');
  let firstDone=null;
  for(let i=0;i<12*80&&second.progress<1;i++){d.tick(1/12);if(first.progress>=1&&firstDone===null)firstDone=second.progress;}
  assert(first.progress>=1&&second.progress>=1&&firstDone===0,'both Assyrian stations finish, in the order they were placed');
  assert(d.h.stock.wood===wood-2*cost&&wood-d.h.stock.wood===24,'two stations cost exactly 24 wood');
  historyMode.open(2);
  d=historyMode.debug();d.finishIntro();if(d.h.night?.phase==='planning')d.finishIntro();
  d.select([d.h.units[0].id]);d.buildAt({x:520,y:396});
  const stranded=d.h.buildings[0],paid=d.h.stock.wood;
  d.h.units[0].command=null;
  const helper=d.h.units[1];d.select([helper.id]);d.order({x:stranded.x,y:stranded.y-10});
  assert(helper.command?.action==='build'&&helper.command.target===stranded.id,'right-clicking an unfinished site sends the worker to build it');
  for(let i=0;i<12*40&&stranded.progress<1;i++)d.tick(1/12);
  assert(stranded.progress>=1&&d.h.stock.wood===paid,'any worker completes a stranded site without paying again');
  historyMode.close();
}

{
  const slot='rise-of-power-history-v1';
  historyMode.open(0);
  let d=historyMode.debug();
  d.h.time=45;
  historyMode.save();
  const original=localStorage.getItem(slot);
  let prompts=0;
  window.confirm=()=>{prompts++;return false;};
  $('menu-story').onclick();
  assert(prompts===1 && localStorage.getItem(slot)===original && d.h.time===45,'declining new story preserves saved and active campaign');
  historyMode.updateTimeline();
  $('chapter-hist-0').onclick();
  assert(prompts===2 && localStorage.getItem(slot)===original,'timeline selection protects the same save slot');
  $('menu-continue').onclick();
  assert(prompts===2 && historyMode.debug().h.time===45,'continue restores without prompting');
  window.confirm=()=>true;
  $('menu-story').onclick();
  assert(historyMode.debug().h.time===0 && localStorage.getItem(slot)!==original,'confirmed new story starts a fresh save');
  for(const [food,grain] of [[0,0],[56,89],[58,90]]){
    historyMode.open(0);
    d=historyMode.debug(); d.finishIntro(); if(d.h.night?.phase==='planning') d.finishIntro();
    delete d.h.night; // A pre-first-night harvest has no soil bonus.
    d.h.buildings.push({kind:'granary',id:'b1',progress:1,x:368,y:300});
    Object.assign(d.h.flags,{choice:'seed',planted:8,initialSeed:8,harvestAt:20});
    Object.assign(d.h.stock,{food,grain});d.h.time=21;
    $('hist-act').onclick();
    const foodIn=Math.min(58-food,38),grainIn=Math.min(90-grain,4);
    assert(d.h.stock.food===food+foodIn && d.h.stock.grain===grain+grainIn,'harvest respects both capacities from '+food+'/'+grain);
    assert(d.h.reason.includes('اتخزّن '+foodIn+'، والفائض '+(38-foodIn)) && d.h.reason.includes('اتخزّن '+grainIn+'، والفائض '+(4-grainIn)),'harvest report balances both resources from '+food+'/'+grain);
    const finished=localStorage.getItem(slot);
    window.confirm=()=>false;
    $('hist-start').onclick();
    assert(localStorage.getItem(slot)===finished,'declining replay preserves completed harvest');
    historyMode.open(0,true);$('hist-act').onclick();
    assert(localStorage.getItem(slot)===finished && historyMode.debug().h.reason===d.h.reason,'reloading preserves harvest report and prevents duplicate credit');
  }
}

{
  function change(id,value){const el=$(id);el.value=value;el.onchange();}
  for(const camp of ['spring','field']){
    historyMode.open(0);
    $('hist-start').onclick();
    change('night-camp',camp);
    if(camp==='field'){
      assert($('hist-start').disabled,'distant spring requires a second water carrier');
      $('hist-start').onclick();
      assert(historyMode.debug().h.night.phase==='planning','unwatered households cannot end the night');
      change('night-job-2','water');
    }
    historyMode.open(0,true);
    let d=historyMode.debug();
    assert(!$('hist-night').hidden && $('night-camp').value===camp,'night choices survive reload at '+camp);
    const before=d.h.stock.food;
    $('hist-start').onclick();
    assert(d.h.stock.food===before-4 && d.h.night.phase==='done','each household eats once at '+camp);
    historyMode.open(0,true);d=historyMode.debug();
    assert(d.h.stock.food===before-4 && $('hist-night').hidden,'morning resumes without charging supper again');
    d.h.stock.food=0;
    d.h.buildings.push({kind:'granary',id:'b1',progress:1,x:368,y:300});
    Object.assign(d.h.flags,{choice:'seed',initialSeed:8,planted:8,harvestAt:20});
    d.h.time=21; $('hist-act').onclick();
    assert(d.h.result==='win' && d.h.stock.food===(camp==='spring'?42:41),'same eight seeds yield different harvest at '+camp);
  }
  historyMode.open(0);
  let d=historyMode.debug();d.h.stock.food=0;
  $('hist-start').onclick();
  assert($('hist-start').disabled,'empty food stores require foraging');
  change('night-job-3','forage');
  assert(!$('hist-start').disabled,'one foraging household feeds four');
  change('night-job-1','field');
  assert($('hist-start').disabled,'all four families need shelter');
  change('night-job-1','shelter');$('hist-start').onclick();
  assert(d.h.stock.food===0 && d.h.night.phase==='done','foraging recovers a night without food');
}

{
  historyMode.open(0);
  let d=historyMode.debug(); d.finishIntro();d.finishIntro();
  d.h.stock.food=0; d.h.stock.wood=0;d.h.stock.grain=0;
  d.h.result='win';d.h.reason='حصاد';$('hist-next').onclick();
  assert($('valley-1').disabled,'training blocked until the family can spare food');
  $('valley-forage').onclick();$('valley-1').onclick();
  assert($('hist-choice').innerHTML.includes('3 خشب'),'trained carpenter reduces the timber needed for a corridor');
  $('valley-forage').onclick();$('valley-share').onclick();
  $('valley-forage').onclick();$('valley-meal').onclick();
  $('valley-turns').onclick();
  assert(d.h.stock.food===1 && d.h.time===27 && d.h.valley.wool===1,'three extra foraging days fund the training, shepherd and trade');
  assert(d.h.valley.phase==='settled' && d.h.valley.water.every(n=>n===2),'scheduled turns satisfy all three villages directly');
}
{
  freeOptions=null;reset(1);
  const wagon=game.units.find(u=>u.kind==='convoy');
  wagon.hp=0;tick(.01);
  assert(game.escort.lost===1&&game.scenario.losses===0,'lost supply wagons are reported apart from troop losses');
}
{
  assert(!artStyle(art.icon(0,'resource')).includes('"'),'inline art styles stay valid inside quoted HTML attributes');
}
{
  function freeMatch(enemy,level='normal',win='keep'){
    freeOptions={player:'egypt',enemy,map:'green',win,level};seed=54823;reset(0);
  }
  freeOptions=null;reset(0);
  assert(civBonus('tower',1)===0,'campaign enemies have no civilization perk');
  freeMatch('assyria');
  assert(civBonus('tower',1)===2&&civBonus('farm',0)===2&&civBonus('tower',0)===0,'free match gives each side its own civilization perk');
  assert($('chapter-number').textContent.includes('حصار'),'free match names the enemy play style');
  freeMatch('rome');
  assert(civBonus('construction',1)===.12,'Roman AI builds faster');

  freeMatch('babylon','normal','trade');
  game.free.enemyStock.wood=100;game.free.nextAction=0;const trade=game.free.enemyTrade;tickFree(0);
  assert(game.free.enemyTrade-trade===16,'Babylonian AI earns its market bonus');

  freeMatch('egypt');
  game.upgrades.storage=true;
  const miner=game.units.find(u=>u.team===1&&u.kind==='worker');
  let peak=0;for(let i=0;i<300;i++){tick(1/30);peak=Math.max(peak,miner.command?.load||0);}
  assert(peak<=18,'the player storage upgrade does not enlarge enemy loads');

  freeMatch('greece');
  game.units.filter(u=>u.team===0&&u.kind==='worker').forEach((u,i)=>{if(i)u.hp=0;});
  tick(.01);
  game.free.enemyStock={gold:0,wood:0,food:500,iron:0};game.free.ai.nextThink=0;tickFree(0);
  assert(game.free.recruits.some(job=>job.kind==='worker'),'AI trains workers up to its target');

  freeMatch('rome');
  const hall=building(1,'hall');
  const intruder=spawn('guard',0,hall.x-60,hall.y);
  refreshVisibility();
  game.free.ai.nextThink=0;tickFree(0);
  const defenders=game.units.filter(u=>u.team===1&&isSoldier(u)&&u.hp>0);
  assert(defenders.every(u=>u.command?.target===intruder),'AI soldiers answer an attack on their base');
  intruder.hp=0;tick(.01);

  freeMatch('greece','hard');
  for(let i=0;i<6;i++) spawn('rider',1,1000+i*8,450);
  game.time=difficulty.hard.firstWave;game.free.ai.nextThink=0;tickFree(0);
  const wave=game.free.ai.wave;
  assert(wave&&wave.members.length>=4&&wave.members.every(u=>u.raiding),'AI launches a wave once it outnumbers the defence');
  assert(game.units.filter(u=>u.team===1&&isSoldier(u)&&u.hp>0&&!u.raiding).length>=difficulty.hard.guard,'AI keeps a home guard back from the wave');
  const hurt=wave.members[0];hurt.hp=10;game.free.ai.nextThink=0;tickFree(0);
  assert(!hurt.raiding&&hurt.command?.action==='move','badly hurt raiders fall back home');
  wave.members.forEach(u=>u.hp=1);game.free.ai.nextThink=0;tickFree(0);
  assert(!game.free.ai.wave&&game.units.filter(u=>u.team===1&&u.raiding&&u.hp>0).length===0,'a broken wave is recalled instead of fighting to the last unit');

  freeMatch('assyria');
  game.free.ai.waves=1;game.free.enemyStock={gold:0,wood:200,food:0,iron:100};game.free.ai.nextThink=0;tickFree(0);
  const tower=game.buildings.find(b=>b.team===1&&b.kind==='tower');
  assert(tower&&game.units.some(u=>u.team===1&&u.command?.target===tower),'siege-minded AI raises a tower after its first wave');
  for(let i=0;i<30*20;i++) tick(1/30);
  assert(tower.progress===1,'the enemy tower gets built');

  // Saves from before the AI rework have no ai state and still continue.
  freeMatch('egypt');delete game.free.ai;game.free.ai=undefined;game.time=5;tickFree(0);
  assert(game.free.ai&&game.free.ai.waves===0,'older free-match saves pick up the new AI');
}
{
  freeOptions=null;reset(0);
  game.stock={gold:900,wood:900,food:900,iron:900};
  queueUnit('leader');
  assert(!game.queue.some(j=>j.kind==='leader')&&$('leader').disabled,'leader needs the second era');
  game.age=1;queueUnit('leader');
  assert(game.queue.some(j=>j.kind==='leader'),'leader trains at the keep from the second era');
  queueUnit('leader');
  assert(game.queue.filter(j=>j.kind==='leader').length===1,'only one leader per side');
  for(let i=0;i<30*20&&!game.units.some(u=>u.kind==='leader');i++) tick(1/30);
  const leader=game.units.find(u=>u.kind==='leader'&&u.team===0);
  assert(leader&&leader.max===types.leader.hp,'leader joins the army');
  selection=[leader];portraitIcon=null;updateUI();
  game.civilization='egypt';portraitIcon=null;updateUI();
  assert($('selection-portrait').innerHTML.includes('portraits/egypt-leader.png'),'leader shows the leader portrait of the chosen civilization');
  game.civilization='babylon';portraitIcon=null;updateUI();
  assert($('selection-portrait').innerHTML.includes('portraits/babylon-leader.png')&&$('current-age-art').getAttribute('style').includes('icons/babylon-resource.jpg'),'portraits and the age badge follow the chosen civilization');
  game.age=0;portraitIcon=null;updateUI();
  assert($('selection-portrait').innerHTML.includes('portraits/settlement-leader.png')&&$('current-age-art').getAttribute('style').includes('icons/settlement-architecture.jpg'),'the first age is the shared village for every civilization');
  game.age=1;

  const ally=spawn('guard',0,leader.x+20,leader.y),dummy=spawn('worker',1,ally.x+10,ally.y);dummy.max=dummy.hp=500;
  ally.cooldown=0;engage(ally,dummy,0);
  assert(500-dummy.hp===Math.round(types.guard.damage*1.25),'soldiers near the leader hit 25% harder');
  leader.hp=0;ally.cooldown=0;const before=dummy.hp;engage(ally,dummy,0);
  assert(before-dummy.hp===types.guard.damage,'the aura ends with the leader');
  dummy.hp=0;tick(.01);

  game.upgrades.weapons=true;const dummy2=spawn('worker',1,ally.x+10,ally.y);dummy2.max=dummy2.hp=500;ally.cooldown=0;engage(ally,dummy2,0);
  assert(500-dummy2.hp===types.guard.damage+3,'sharpened weapons add 3 damage');
  dummy2.hp=0;tick(.01);

  game.research=null;game.age=5;startResearch('legions');tickResearch(99);
  assert(game.upgrades.legions&&ally.max===Math.round(types.guard.hp*1.2),'legions raise existing soldiers health');
  assert(spawn('rider',0,300,300).max===Math.round(types.rider.hp*1.2),'legions raise new soldiers health');
  assert(spawn('worker',0,300,300).max===types.worker.hp,'legions leave workers alone');

  game.upgrades.walls=true;const keep=building(0,'keep');const hp=keep.hp;strike(spawn('guard',1,keep.x,keep.y),keep,20,false);
  assert(hp-keep.hp===15,'city walls take a quarter off damage to the keep');

  game.upgrades.roads=true;const runner=spawn('guard',0,100,300);move(runner,{x:500,y:300},1);
  assert(Math.abs(runner.x-100-types.guard.speed*1.12)<.01,'paved roads speed units up');

  for(const key of ['weapons','roads','walls','legions']) assert(upgrades[key]&&$(key).innerHTML.includes('icons/'),'research '+key+' uses its era craft art');
}
{
  freeOptions=null;reset(0);
  game.stock={gold:0,wood:300,food:300,iron:300};
  assert(!issueDecree('tax'),'decrees need their era');
  game.age=4;updateUI();
  assert($('decree-tax').innerHTML.includes('authority')&&!$('decree-tax').disabled,'decree buttons show authority art');
  assert(issueDecree('tax')&&game.stock.gold===60&&game.stock.food===260,'harvest tax turns food into gold');
  assert(!issueDecree('tax')&&decreeBlocker('tax').includes('بعد'),'decrees wait for their cooldown');
  game.time+=61;assert(decreeBlocker('tax')==='','cooldown ends');
  const keep=building(0,'keep');keep.hp=100;
  issueDecree('fortify');
  assert(keep.hp===100+keep.max*.25,'emergency fortification repairs a quarter');
  game.stock.gold=100;const guards=game.units.filter(u=>u.kind==='guard'&&u.team===0).length;
  assert(issueDecree('levy')&&game.units.filter(u=>u.kind==='guard'&&u.team===0).length===guards+2,'general levy brings two guards');
  game.stock.gold=100;const raid=game.nextRaid;issueDecree('truce');
  assert(game.nextRaid===raid+45,'truce delays the next campaign raid');
  freeOptions={player:'egypt',enemy:'rome',map:'green',win:'keep',level:'hard'};reset(0);
  game.age=4;game.stock.gold=100;const wave=game.free.ai.nextWave;issueDecree('truce');
  assert(game.free.ai.nextWave===wave+45,'truce delays the AI wave');
  freeOptions=null;
}
{
  freeOptions={player:'egypt',enemy:'rome',map:'green',win:'keep',level:'hard'};reset(0);
  for(let i=0;i<6;i++) spawn('guard',1,1000+i*9,440);
  game.free.enemyStock={gold:500,wood:500,food:500,iron:500};game.free.ai.nextThink=0;tickFree(0);
  assert(game.free.recruits.some(j=>j.kind==='leader'),'AI raises a leader once its army is six strong');
  game.free.ai.nextThink=0;tickFree(0);
  assert(game.free.recruits.filter(j=>j.kind==='leader').length===1,'AI keeps one leader');
  freeOptions=null;
}
{
  const markup={};
  for(let chapter=0;chapter<6;chapter++){
    historyMode.open(chapter);const h=historyMode.debug();h.update();
    for(const k of Object.keys(h.h.stock)){
      const html=$('hist-stock').innerHTML;
      const item=html.split('data-resource="'+k+'"')[1].split('</span>')[0]+html.split('data-resource="'+k+'"')[1].split('</span>')[1];
      markup[k]=markup[k]||item;
    }
    historyMode.close();
  }
  assert(storyResources.every(k=>markup[k].includes('resources/'+k+'.png')),'every story resource shows its own picture');
  assert(new Set(['stone','water','seed','grain','clay','oil'].map(k=>markup[k])).size===6,'no two story resources share an icon');
}
{
  assert(stamp('assets/x.png')==='assets/x.png'&&!art.cover.includes('?'),'art paths stay plain until publish stamps a version');
}
{
  function painted(id,enemy='rome',level='normal'){freeOptions={player:'egypt',enemy,map:id,win:'keep',level};seed=54823;reset(0);}
  assert(paintedMaps.length===10&&paintedMaps.every(m=>fileExists(m.image)),'ten painted maps with their images');
  for(const m of paintedMaps){
    painted('m'+m.id);
    assert(game.terrain&&[...game.buildings,...game.units].every(o=>walkableAt(o)),m.title+': bases and units stand on land');
    assert(nodes.every(n=>walkableAt(n))&&nodes.filter(n=>n.side===0).length>=6&&nodes.filter(n=>n.side===1).length>=5,m.title+': resources on land, split between the sides');
    assert(game.units.filter(u=>u.team===0&&u.kind==='worker').every(u=>u.command?.node?.side===0),m.title+': starting workers gather on their own side');
  }
  painted('m09');
  const [home,away]=game.terrain.anchors;
  const route=findPath(home,away);
  assert(route&&!clearLine(home,away),'the lake blocks the straight line, and a path goes round it');
  const walker=spawn('rider',0,home.x,home.y);walker.max=walker.hp=1e6;let wet=false;
  walker.command={action:'move',target:away};
  for(let i=0;i<30*40&&walker.command;i++){tick(1/30);if(!walkableAt(walker))wet=true;}
  assert(!wet&&distance(walker,away)<12,'a rider walks round the lake and arrives');

  painted('m03');
  game.free.ai.nextThink=Infinity;
  step(150);
  const t=game.terrain,cell=t.traffic.findIndex(v=>v>=wornTraffic);
  assert(t.roads>0&&cell>=0,'busy worker routes wear into paths');
  assert(cellSpeed(cell,0)===pathSpeed&&cellSpeed(cell,1)===pathSpeed,'paths are faster for everyone');
  game.upgrades.roads=true;
  assert(cellSpeed(cell,0)===pavedSpeed&&cellSpeed(cell,1)===pathSpeed,'paved roads research paves the player\'s paths');
  assert(cellSpeed(cellIndex({x:5,y:5}),0)<=1,'unworn ground stays at walking pace');

  painted('m06');
  const myHall=building(0,'hall'),theirHall=building(1,'hall');
  assert(!reachable(myHall,theirHall),'the islands start cut off from each other');
  const plan=planBridgeBetween(myHall,theirHall);
  assert(plan&&plan.cells.length<=bridgeMax&&plan.cells.every(i=>game.terrain.grid[i]===T_WATER),'a crossing short enough for a bridge exists');
  const builder=game.units.find(u=>u.team===0&&u.kind==='worker');
  game.visibility.seen.fill(1);game.stock.wood=500;selection=[builder];placement='bridge';
  const water=cellCentre(plan.cells[Math.floor(plan.cells.length/2)]);
  const straight=planBridge(water);
  assert(straight&&straight.cells.length<=bridgeMax,'clicking that water plans a straight bridge');
  placeBuilding(water);
  const bridge=game.buildings.find(b=>b.kind==='bridge'&&b.team===0);
  assert(bridge&&game.stock.wood===500-bridgeCost(straight).wood,'placing the bridge pays wood by its length');
  assert(!placeBridge({x:5,y:5})&&game.buildings.filter(b=>b.kind==='bridge').length===1,'land clicks do not make a bridge');
  for(let i=0;i<30*90&&bridge.progress<1;i++) tick(1/30);
  assert(bridge.progress===1&&bridge.cells.every(i=>game.terrain.grid[i]===T_BRIDGE),'the worker finishes the bridge');
  bridge.hp=0;tick(.01);
  assert(bridge.cells.every(i=>game.terrain.grid[i]===T_WATER),'a destroyed bridge falls back into the water');

  painted('m06','rome','hard');
  game.free.enemyStock.wood=500;game.free.ai.nextThink=0;tickFree(0);
  const aiBridgeSite=game.free.ai.bridge;
  assert(aiBridgeSite&&aiBridgeSite.team===1&&game.units.some(u=>u.team===1&&u.command?.target===aiBridgeSite),'the AI starts a bridge when water cuts it off');
  for(let i=0;i<30*120&&aiBridgeSite.progress<1;i++) tick(1/30);
  assert(aiBridgeSite.progress===1&&reachable(building(1,'hall'),building(0,'keep')),'the AI bridge links the islands');

  painted('m02');step(20);
  saveFree();assert(loadFree()&&game.terrain&&game.terrain.grid instanceof Uint8Array&&game.terrain.id==='m02','free matches on painted maps save and load with their terrain');
  painted('green');
  assert(!game.terrain&&nodes[0].side===0,'classic maps keep the river layout');
  freeOptions=null;
}

{
  // Menu: nothing to return to before the first match, and no live battle behind it.
  assert(ageIcon(3,'egypt').includes('egypt-architecture')&&ageIcon(4,'egypt').includes('egypt-authority')&&ageIcon(2,null).includes('assyria-architecture'),'age icons come from the chosen civilization, era art without one');
  matchStarted=false;openMenu();
  assert($('continue-current').hidden===true,'no «return to match» before a match starts');
  freeOptions=null;reset(0);openMenu();
  assert(matchStarted&&$('continue-current').hidden===false,'«return to match» appears once a match is running');
  chooseCivilization('greece');
  assert($('battle-civ').textContent.includes('الإغريق')&&$('chronicle-ages').innerHTML.includes('greece-'),'campaign pane names the chosen civilization and ages show its art');
  localStorage.setItem('rise-of-power-free-v1','x');localStorage.setItem('rise-of-powers-civilization','greece');
  window.confirm=()=>true;$('reset-progress').onclick();
  assert(localStorage.getItem('rise-of-power-free-v1')===null&&localStorage.getItem('rise-of-powers-civilization')===null,'reset progress clears every saved key');
}
{
  // Story labels never sit on top of each other.
  const {chapters}=historicalData;
  const boxes=(chapter)=>[...chapter.sites.map(([,x,y,label])=>({x,y:y+26,label})),{x:chapter.landmark[0],y:chapter.landmark[1]+34,label:chapter.landmark[2]}]
    .map(b=>({...b,w:b.label.length*8.5,h:18}));
  const clashes=[];
  chapters.forEach((chapter,i)=>{const list=boxes(chapter);for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){const p=list[a],q=list[b];if(Math.abs(p.x-q.x)<(p.w+q.w)/2&&Math.abs(p.y-q.y)<(p.h+q.h)/2)clashes.push(i+': '+p.label+' / '+q.label);}});
  assert(!clashes.length,'story labels do not overlap'+(clashes.length?': '+clashes.join(', '):''));
}
{
  assert(!/[٠-٩]/.test(Object.values(civilizations).map(c=>c.perk).join('')+Object.values(upgrades).map(u=>u.description).join('')),'numbers use one set of digits');
}

// The same family stays on the same sheet row when it walks, works and returns.
{
  const calls=[],baskets=[],lines=[];
  c.drawImage=(...args)=>calls.push(args);
  c.ellipse=(...args)=>baskets.push(args);
  c.lineTo=(...args)=>lines.push(args);
  const image=document.getElementById('new-canvas');
  Object.assign(image,{complete:true,naturalWidth:2432,naturalHeight:384});
  historyMode.open(0);
  const d=historyMode.debug();
  d.finishIntro();d.finishIntro();
  const u=d.h.units[1];
  function pose(){
    calls.length=0;baskets.length=0;
    d.drawUnitOnMap(u);
    return calls[0]?.slice(1,3).map(n=>n/128).join();
  }
  assert(pose()==='16,1','idle story artisan uses the standing frame on row 1');
  for(const [i,era] of eraArt.entries()){
    const path=art.motion(i);
    assert(path.endsWith('/motion/'+era+'.webp')&&fileExists(path)&&imageSize(path)==='2432x384','valid 19 by 3 animation sheet for '+era);
  }
  d.select([u.id]);d.order({x:340,y:231});
  const walk=new Set(),work=new Set();
  for(let i=0;i<300;i++){
    d.tick(1/60);
    if(u.command?.phase==='back')break;
    const [frame,row]=pose().split(',').map(Number);
    if(row!==1)throw Error('worker changed identity');
    (frame<16?walk:work).add(frame);
  }
  assert(walk.size===16&&work.size===3,'all sixteen walk frames and three work frames play during collection');
  d.tick(1/60);
  assert(u.command.phase==='back'&&pose().endsWith(',1')&&baskets.length>1,'returning worker keeps row and shows a load');
  function wheat(){
    lines.length=0;d.drawSite({kind:'grain',x:340,y:231,id:'n0',label:'grain'});
    return JSON.stringify(lines);
  }
  const first=wheat();
  d.tick(.05);
  assert(first!==wheat(),'wheat moves with simulation time');
  d.h.paused=true;
  const frozen=wheat(),frame=pose();
  d.tick(.05);
  assert(frozen===wheat()&&pose()===frame,'pause freezes field and worker');
  image.naturalWidth=0;
  assert(!pose()&&baskets.length>1,'missing sheet still draws the worker and its load');
  delete c.drawImage;delete c.ellipse;delete c.lineTo;
  historyMode.close();
}
{
  // Sound: every game event asks the audio engine for its effect, and settings persist.
  const heard=[],moods=[];
  const sfx=gameAudio.sfx,setMood=gameAudio.setMood;
  gameAudio.sfx=(type,point)=>{heard.push(type);return true;};
  gameAudio.setMood=(mood)=>{moods.push(mood);};
  freeOptions={player:'rome',enemy:'egypt',map:'green',win:'keep',level:'normal'};seed=7;reset(0);
  assert(moods.at(-1)==='battle','a match switches the music to battle');
  const mine=game.units.find(u=>u.team===0&&u.kind==='worker'),foe=spawn('guard',1,mine.x+10,mine.y);
  strike(foe,mine,1,false);assert(heard.at(-1)==='clash','melee hits clash');
  strike(foe,mine,999,false);assert(heard.includes('fall'),'a falling unit is heard');
  const archer=spawn('guard',0,foe.x+40,foe.y);strike(archer,foe,1,true);assert(heard.at(-1)==='arrow','ranged shots whistle');
  const stable=building(1,'stable');strike(archer,stable,9999,true);assert(heard.includes('collapse'),'a destroyed building collapses');
  heard.length=0;game.stock.wood+=200;game.age=1;game.buildings.push({kind:'market',team:0,x:300,y:300,hp:220,max:220,radius:29,progress:1,cooldown:0,hit:0});
  $('market-action').value='sellWood';trade();assert(heard.includes('coins'),'trading clinks coins');
  game.research={key:'storage',spec:upgrades.storage,left:.01};tickResearch(.1);assert(heard.includes('research'),'finished research rings a bell');
  game.research={key:'age-up',spec:ages[2],left:.01};tickResearch(.1);assert(heard.includes('age'),'a new age sounds the horn');
  const worker=game.units.find(u=>u.team===0&&u.kind==='worker'&&u.hp>0);
  click(worker.x,worker.y-8);assert(heard.includes('select'),'selecting units answers');
  right(worker.x+60,worker.y);assert(heard.includes('order'),'orders are acknowledged');
  moods.length=0;for(let i=0;i<4;i++)spawn('guard',1,building(0,'keep').x+30,building(0,'keep').y+30);
  const threat=[];gameAudio.setMood=(m,l,t)=>{moods.push(m);threat.push(t);};step(1.2);
  assert(threat.includes(true),'enemy soldiers at the gates raise the tension music');
  gameAudio.setMood=(mood)=>{moods.push(mood);};
  for(const u of game.units) if(u.team===1&&isSoldier(u)) u.hp=0;
  building(1,'keep').hp=0;step(.2);assert(moods.at(-1)==='victory','a win plays the victory piece');
  moods.length=0;historyMode.open(1);assert(moods.at(-1)==='story','the story has its own music');historyMode.close();
  gameAudio.sfx=sfx;gameAudio.setMood=setMood;
  gameAudio.setMuted(true);
  assert(JSON.parse(localStorage.getItem('rise-of-power-audio-v1')).muted===true&&$('mute').attributes['aria-pressed']==='true','mute is remembered and shown');
  gameAudio.setMuted(false);
  const missing=gameAudio.files().filter(f=>!fileExists(f));
  assert(!missing.length&&['theme','play','tension','victory-theme'].every(t=>gameAudio.files().includes('assets/audio/'+t+'.mp3')),'every sound file and all four music tracks ship with the game'+(missing.length?': '+missing.join(', '):''));
}
{
  // Start positions: no base building overlaps another building or sits on a resource, on any map or campaign chapter.
  const ids=['green','dry',...paintedMaps.map(m=>'m'+m.id)],bad=[];
  let checked=0;
  const inspect=name=>{
    const base=game.buildings;
    for(const [i,b] of base.entries()){
      for(const other of [...base.slice(i+1),...nodes]){
        checked++;
        if(distance(b,other)<=b.radius+other.radius) bad.push(name+': '+b.team+' '+b.kind+' / '+(other.resource?'site '+other.job:other.kind));
      }
      const hall=building(b.team,'hall');
      if(!walkableAt(b)||!reachable(hall,b)||sideOf(b)!==b.team) bad.push(name+': '+b.kind+' is off its own ground');
      if(b.x<40||b.x>WIDTH-40||b.y<60||b.y>HEIGHT-40) bad.push(name+': '+b.kind+' is off the map');
    }
    if(base.length!==9) bad.push(name+': '+base.length+' buildings');
  };
  for(const map of ids){freeOptions={player:'egypt',enemy:'rome',map,win:'keep',level:'normal'};reset(0);inspect(map);}
  assert(ids.length===12&&checked===12*(36+9*12)&&!bad.length,'start buildings stand clear of each other and of resources on all 12 maps'+(bad.length?': '+bad.join(', '):''));
  bad.length=0;freeOptions=null;
  for(const chapter of [0,1]){reset(chapter);inspect('campaign '+chapter);}
  assert(!bad.length,'campaign start buildings stand clear of each other and of resources'+(bad.length?': '+bad.join(', '):''));
  // Placement is fixed: it must not consume the match's random numbers or differ between two starts.
  const layout=()=>JSON.stringify(game.buildings.map(b=>[b.kind,b.x,b.y]));
  freeOptions={player:'egypt',enemy:'rome',map:'m06',win:'keep',level:'normal'};
  seed=7;reset(0);const first=layout(),after=seed;seed=99;reset(0);
  const other=layout();seed=7;for(const u of game.units) random();
  assert(first===other&&seed===after,'start positions are the same every match and leave the random sequence alone');
  saveFree();freeOptions={...freeOptions,map:'green'};reset(0);
  assert(loadFree()&&layout()===first,'saved matches keep their building positions');
  localStorage.removeItem(freeSaveKey);freeOptions=null;reset(0);
}
{
  // A fallen keep ends the match in every free mode, for either side.
  const outcome=(win,fall)=>{
    freeOptions={player:'egypt',enemy:'rome',map:'green',win,level:'normal'};seed=54823;reset(0);
    fall();tick(1/30);return game.result;
  };
  const drop=(...teams)=>()=>{for(const team of teams) building(team,'keep').hp=0;};
  const note=()=>$('report-note').textContent;
  for(const win of ['keep','trade','project']){
    assert(outcome(win,()=>{building(1,'keep').hp=1;})==='',win+' mode: a damaged enemy keep does not end the match');
    assert(outcome(win,drop(1))==='انتصار الراية الزرقا'&&!$('report').hidden,win+' mode: destroying the enemy keep wins');
    assert(note()==='مقر الخصم وقع.',win+' mode: the report says the enemy keep fell');
    assert(outcome(win,drop(0))==='سقوط الراية الزرقا'&&note()==='مقرّك وقع.',win+' mode: losing your keep still loses');
    assert(outcome(win,drop(0,1))==='تعادل'&&note().includes('مقرّك وقع.')&&note().includes('مقر الخصم وقع.'),win+' mode: both keeps falling together is a draw');
  }
  assert(outcome('trade',()=>{game.free.enemyTrade=72;})==='سقوط الراية الزرقا'&&note().includes('الخصم حقق الشرط')&&!note().includes('وقع'),'the enemy still wins by trade with both keeps standing');
  assert(outcome('trade',()=>{game.free.enemyTrade=72;building(1,'keep').hp=0;})==='تعادل','an enemy that meets its goal as its keep falls gets a draw');
  // Played through real combat, after a save and load.
  outcome('project',()=>{});
  const keep=building(1,'keep');keep.hp=60;
  for(const u of game.units) if(u.team===1&&isSoldier(u)) u.hp=0;
  for(let i=0;i<4;i++) spawn('catapult',0,keep.x-170,keep.y+i*12).command={action:'attack',target:keep,lastSeen:{x:keep.x,y:keep.y}};
  saveFree();assert(loadFree()&&!game.result,'a match with a standing enemy keep loads as still running');
  for(let i=0;i<30*20&&!game.result;i++) tick(1/30);
  assert(game.result==='انتصار الراية الزرقا'&&!building(1,'keep'),'catapults that bring the keep down win a project match');
  $('free-win').value='trade';$('free-win').onchange();
  assert($('free-rule').textContent.includes('دمّر مقر الخصم')&&!freeGoal('keep').includes('أو'),'the menu tells the player the keep is a second way to win');
  localStorage.removeItem(freeSaveKey);freeOptions=null;
  reset(1);building(1,'keep').hp=0;tick(1/30);
  assert(game.result==='','the escort mission is still decided by its wagons, not the enemy keep');
  reset(0);
}
{
  // Enemy civic project: it needs the same age as the player's, starts with an alert, and shows its progress.
  const heard=[],sfx=gameAudio.sfx;gameAudio.sfx=type=>{heard.push(type);return true;};
  const begin=(map='green',win='project')=>{
    freeOptions={player:'egypt',enemy:'rome',map,win,level:'normal'};seed=54823;reset(0);
    Object.assign(game.free.enemyStock,{food:900,wood:900,gold:900,iron:900});game.free.ai.nextThink=Infinity;game.free.ai.nextWave=Infinity;heard.length=0;
    game.units=game.units.filter(u=>u.team===0||u.kind==='worker');
    spawn('worker',1,building(1,'hall').x+20,building(1,'hall').y+40);
  };
  const act=()=>{game.free.nextAction=0;tickFree(0);};
  const run=seconds=>{for(let i=0;i<seconds*10;i++) tickFree(.1);};
  const site=()=>building(1,'project'),stock=()=>game.free.enemyStock;
  begin();act();
  assert(!site()&&game.free.enemyAge===0,'a rich enemy cannot start its project in the first age');
  assert(stock().food===855&&stock().gold===870,'the enemy pays the player\'s price for the second age');
  run(8.8);assert(game.free.enemyAge===0,'enemy research takes the player\'s time');
  run(.4);assert(game.free.enemyAge===1&&!site(),'the second age alone does not open the project');
  game.bridge.owner=0;run(20);act();
  assert(game.free.enemyAge===1&&!site(),'on the classic maps the enemy needs the crossing for the third age, as the player does');
  game.bridge.owner=1;run(6);
  updateUI();assert($('rival-progress').hidden&&$('chapter-detail').textContent==='','no progress bar before the enemy starts');
  saveFree();assert(loadFree()&&game.free.enemyAge===1&&game.free.enemyResearch>4&&game.free.enemyResearch<6,'enemy research survives a save');
  heard.length=0;game.message='';run(5.5);act();
  assert(game.free.enemyAge===2&&site(),'the third age opens the enemy project');
  assert(game.message.includes('الخصم بدأ مشروعه')&&heard.includes('alarm'),'the player is warned when the enemy project starts');
  updateUI();assert(!$('rival-progress').hidden&&$('rival-progress').value===0&&$('chapter-hint').textContent.includes('اهدمه'),'the enemy project bar appears at once');
  heard.length=0;act();assert(!heard.length&&game.buildings.filter(b=>b.kind==='project').length===1,'one project, one warning');
  site().progress=.428;
  game.buildings.push({kind:'project',team:0,x:400,y:430,hp:100,max:430,radius:40,progress:.25,cooldown:0,hit:0});
  saveFree();loadFree();
  assert($('rival-progress').value===.428&&$('chapter-progress').value===.25&&$('chapter-progress').max===1&&$('chapter-detail').textContent==='مشروعك 25% · مشروع الخصم 42%','both projects show their own progress, also after loading');
  site().hp=0;updateUI();
  assert($('rival-progress').hidden&&$('chapter-detail').textContent==='مشروعك 25%','destroying the enemy project clears its bar');

  begin();act();building(1,'hall').hp=0;run(1);
  assert(game.free.enemyAge===0&&stock().food===900&&stock().gold===900,'losing its city cancels enemy research and refunds it');
  run(20);assert(game.free.enemyAge===0,'without a city the enemy cannot research');
  begin();delete game.free.enemyAge;delete game.free.enemyResearch;saveFree();loadFree();run(1);
  assert(game.free.enemyAge===0&&game.free.enemyResearch>0,'matches saved before this rule go on from the first age');
  begin('m06');act();run(9.1);run(11.2);act();
  assert(game.free.enemyAge===2&&site(),'painted maps have no crossing to hold');
  for(const win of ['keep','trade']){
    begin('green',win);act();updateUI();
    assert(!game.free.enemyAge&&stock().food===900&&$('rival-progress').hidden,win+' mode: the enemy does not pay for ages');
  }
  // A whole match, without help: the enemy ages, builds, warns and wins by its project.
  freeOptions={player:'egypt',enemy:'rome',map:'green',win:'project',level:'easy'};seed=54823;reset(0);
  let warned=0,aged=0,shown=0;
  for(let i=0;i<30*400&&!game.result;i++){
    building(0,'keep').hp=560;tick(1/30);
    if(!aged&&game.free.enemyAge===2) aged=game.time;
    if(!warned&&site()) warned=game.time;
    if(site()) shown=Math.max(shown,$('rival-progress').value);
    if(i%5===0) updateUI();
  }
  assert(game.result==='سقوط الراية الزرقا'&&aged>0&&warned>aged&&game.time-warned>25&&shown>.9,'in a full match the enemy reaches the age, then starts, and the bar fills before it wins');
  gameAudio.sfx=sfx;localStorage.removeItem(freeSaveKey);freeOptions=null;reset(0);updateUI();
  assert($('rival-progress').hidden,'the campaign shows no enemy project bar');
}
{
  // Enemy vision: it picks only targets it has seen, and remembers where it last saw them.
  const begin=(map='green',level='hard',enemy='rome')=>{freeOptions={player:'egypt',enemy,map,win:'keep',level};seed=54823;reset(0);};
  const think=()=>{game.free.ai.nextThink=0;tickFree(0);};
  const clear=team=>{game.units=game.units.filter(u=>u.team!==team);};
  const reach=source=>visionRadius(source)+25;
  // Counts attack orders on things no enemy has ever been near enough to see, without using the game's own sight code.
  const play=seconds=>{
    const known=new Set(),checked=new Set();let blind=0,orders=0;
    for(let i=0;i<seconds*20&&!game.result;i++){
      building(0,'keep').hp=560;
      const eyes=[...game.units,...game.buildings].filter(s=>s.team===1&&s.hp>0&&!(s.progress<1));
      for(const t of [...game.units,...game.buildings]) if(t.team===0&&!known.has(t)&&(t.attackAt||eyes.some(e=>distance(e,t)<=reach(e)))) known.add(t);
      tick(1/20);
      for(const u of game.units) if(u.team===1&&u.command?.action==='attack'&&!checked.has(u.command)){checked.add(u.command);orders++;if(!known.has(u.command.target)) blind++;}
    }
    return {blind,orders};
  };
  for(const [map,seconds] of [['green',200],['dry',200],['m06',240]]){
    begin(map);const {blind,orders}=play(seconds);
    assert(orders>0&&blind===0,map+': every enemy attack order is on something it has seen');
  }

  begin();
  assert(!aiTargets().length,'the enemy knows no target at kick-off');
  const hidden={kind:'farm',team:0,x:120,y:600,hp:155,max:155,radius:26,progress:1,cooldown:8,hit:0};
  game.buildings.push(hidden);refreshVisibility();
  for(let i=0;i<6;i++) spawn('rider',1,1000+i*8,450);
  game.time=difficulty.hard.firstWave;game.message='';think();
  const wave=game.free.ai.wave;
  assert(wave&&!wave.target&&wave.members.every(u=>u.raiding&&u.command.action==='advance'),'with nothing seen the first wave marches out to scout');
  assert(game.message.includes('تدوّر'),'the player hears that the enemy is searching');
  saveFree();loadFree();
  assert(game.free.ai.wave.spot&&!game.free.ai.wave.target&&!aiTargets().length,'a scouting wave survives a save');
  for(let i=0;i<30*60&&!game.free.ai.wave?.target;i++) tick(1/30);
  assert(game.free.ai.wave?.target?.sighted,'a scouting wave attacks what it finds');
  assert(!aiTargets().some(t=>t.target.kind==='farm'),'a building nobody passed stays unknown');

  // Memory: a worker that slips away is looked for where it was last seen.
  begin();clear(0);clear(1);
  const worker=spawn('worker',0,780,600),hunter=spawn('guard',1,880,600);
  refreshVisibility();
  assert(aiTargets()[0]?.target===worker,'a worker in sight is a target');
  worker.x=300;worker.y=150;refreshVisibility();
  hunter.x=1150;refreshVisibility();
  assert(worker.sighted===null,'a spot that is looked at and found empty is forgotten');
  worker.x=780;worker.y=600;hunter.x=880;refreshVisibility();
  hunter.x=1200;refreshVisibility();worker.x=300;worker.y=150;refreshVisibility();
  const seenAt=worker.sighted;
  assert(seenAt?.x===780&&aiTargets()[0]?.target===worker,'a worker out of sight is remembered at its last known place');
  saveFree();loadFree();
  const runner=game.units.find(u=>u.kind==='worker'),chaser=game.units.find(u=>u.team===1);
  assert(runner.sighted.x===780&&runner.sighted.y===600,'the enemy memory survives a save');
  game.free.ai.nextThink=Infinity;aiAttack([chaser],{target:runner});
  for(let i=0;i<30*10&&chaser.command;i++) tick(1/30);
  assert(!chaser.command&&!runner.sighted&&chaser.x>700,'the hunter checks the last known place, finds nothing and gives up');

  // Defence: only soldiers it has seen count.
  begin();
  for(let i=0;i<5;i++) spawn('guard',0,200+i*8,230);
  refreshVisibility();
  const keep=building(0,'keep');
  assert(defenseAt(keep)===0,'an unseen garrison is not counted');
  const spy=spawn('scout',1,320,230);refreshVisibility();spy.hp=0;refreshVisibility();
  assert(defenseAt(keep)>10000,'a garrison once seen is remembered');

  // With the keep known but too strong it raids for workers; once it has settled on the keep it waits for that push.
  const gather=(harass,hp)=>{
    begin('green','hard','egypt');clear(0);clear(1);
    for(let i=0;i<6;i++) spawn('guard',1,1000+i*14,450);
    const mark=building(0,'keep');mark.hp=mark.max=hp;mark.sighted={x:mark.x,y:mark.y,at:0};
    game.free.ai.harass=harass;game.time=difficulty.hard.firstWave;think();
    return game.free.ai;
  };
  const raid=gather(0,3000);
  assert(raid.wave&&!raid.wave.target&&nodes.some(n=>n.side===0&&n.x===raid.wave.spot.x&&n.y===raid.wave.spot.y),'too weak for the known keep, the enemy looks for workers at the resource sites');
  const push=gather(9,900);
  assert(!push.wave,'a planned push on the keep is not traded for a scouting trip');
  game.time+=120;think();
  assert(push.wave?.target===building(0,'keep'),'the planned push goes for the keep');

  // Siege from beyond its sight still draws an answer, and a lost intruder does not freeze the enemy.
  begin('green','normal');clear(0);
  const barracks=building(1,'barracks'),siege=spawn('catapult',0,barracks.x-190,barracks.y-40);
  clear(1);const guard=spawn('guard',1,1130,560);
  refreshVisibility();
  assert(!enemySees(siege),'the catapult outranges the base\'s sight');
  think();assert(!guard.command,'an unseen catapult draws no answer before it fires');
  strike(siege,barracks,43,true);refreshVisibility();think();
  assert(guard.command?.target===siege,'a shot gives the shooter away');
  for(let i=0;i<30*12&&siege.hp>=types.catapult.hp;i++) tick(1/30);
  assert(siege.hp<types.catapult.hp,'the defender finds and hits the catapult');
  siege.x=100;siege.y=600;game.time+=defendMemory;
  assert(!aiDefend([guard]),'the base stands down once the intruder is long gone');

  // Saves from before this rule hold no sightings.
  begin();play(difficulty.hard.firstWave+20);
  for(const t of [...game.units,...game.buildings]) delete t.sighted;
  saveFree();loadFree();play(30);
  assert(game.units.some(u=>u.team===1&&u.raiding),'a match saved before this rule goes on');
  localStorage.removeItem(freeSaveKey);freeOptions=null;
  reset(0);for(let i=0;i<60;i++) tick(1/30);
  assert(![...game.units,...game.buildings].some(t=>t.sighted)&&!enemySight.some(Boolean),'the campaign keeps no enemy memory');
}

// Fix 8: the seeds reserved in the first season decide what the next generation finds in the store.
{
  const wasAllowed=window.confirm;window.confirm=()=>true;
  const now=()=>historyMode.debug().h;
  // Harvest the first season with n reserved seeds and a well-stocked village, then open the next generation.
  function harvested(n){
    historyMode.open(0);const d=historyMode.debug();d.finishIntro();d.finishIntro();
    d.h.flags.selected=true;d.h.flags.firstGrain=6;d.h.stock.grain=18;d.update();
    $('seed-slider').value=String(n);$('seed-slider').oninput();
    const estimate=$('seed-estimate').textContent;
    $('seed-confirm').onclick();
    d.h.stock.grain=20;d.h.stock.wood=20;
    d.h.buildings.push({kind:'granary',id:'b1',progress:1,x:445,y:396});
    d.action();d.h.time=d.h.flags.harvestAt;d.action();
    assert(d.h.result==='win','the first season is won with '+n+' reserved seeds');
    $('hist-next').onclick();
    return estimate;
  }
  // Finish the generation on food and grain alone, foraging only when nothing is affordable.
  function settle(){
    const start=now().time;
    for(const ways of [['share','path'],['grain','meal'],['turns']]){
      while(ways.every(id=>$('valley-'+id).disabled))$('valley-forage').onclick();
      $('valley-'+ways.find(id=>!$('valley-'+id).disabled)).onclick();
    }
    return now().time-start;
  }
  const runs=[0,1,8,16].map(n=>{
    const estimate=harvested(n),before=now().stock.food;
    $('valley-3').onclick();
    return {n,estimate,before,food:now().stock.food,grain:now().stock.grain,wood:now().stock.wood,detail:$('hist-progress').textContent};
  });
  assert(runs.every((r,i)=>!i||r.food>runs[i-1].food&&r.grain>=runs[i-1].grain),'fewer reserved seeds leave the next generation less food: '+runs.map(r=>r.n+'→'+r.food+'/'+r.grain).join(', '));
  assert(runs[0].food===0&&runs[0].grain===0&&runs[3].food===48&&runs[3].grain===8,'0 seeds leave an empty store and 16 leave 48 food and 8 grain');
  assert(runs.every(r=>r.wood===20),'the season changes food and grain only, the timber stays');
  assert(runs.every(r=>r.estimate.includes('للجيل الجاي '+r.food+' غذاء')),'the seed slider states what the next generation will find before the choice');
  assert(runs[0].detail.includes('ماحجزتش بذور')&&runs[3].detail.includes('48 غذاء و8 حبوب'),'the scene after twenty years explains the store');
  harvested(0);$('valley-3').onclick();
  assert($('valley-share').disabled&&!$('valley-path').disabled,'without reserved seeds the shared shepherd is out of reach');
  historyMode.open(0,true);
  assert(now().stock.food===0&&now().valley.phase==='graze'&&$('hist-progress').textContent.includes('ماحجزتش بذور'),'the empty store and its reason survive a reload');
  const poor=settle(),poorRecord=$('hist-splash-text').textContent;
  harvested(16);$('valley-3').onclick();$('valley-3').onclick();
  assert(now().stock.food===48,'a second click does not run the season twice');
  const rich=settle(),richRecord=$('hist-splash-text').textContent;
  assert(poor===9&&rich===0,'0 seeds cost an extra foraging day and 16 cost none');
  assert(poorRecord!==richRecord&&poorRecord.includes('ماحجزتش بذور')&&richRecord.includes('48 غذاء'),'the valley record tells the two outcomes apart');
  $('hist-next').onclick();
  assert(now().chapter===1&&$('hist-splash-text').textContent.includes('48 غذاء')&&now().stock.food===31,'the record reaches Egypt and Egypt keeps its own stock');
  // A save already past the twenty years has no season on record and must go on unchanged.
  harvested(8);$('valley-0').onclick();
  delete now().valley.harvest;Object.assign(now().stock,{food:40,grain:7});historyMode.save();historyMode.open(0,true);
  assert(now().stock.food===40&&!$('hist-progress').textContent.includes('undefined'),'a save from before this rule keeps its store');
  settle();
  assert(now().valley.phase==='settled'&&!/undefined|NaN/.test(now().reason),'a save from before this rule settles with a clean record');
  historyMode.close();window.confirm=wasAllowed;
}

// Fix 11: the crossing campaign raids on schedule even while the player sits still.
{
  freeOptions=null;
  const alarms=gameAudio.sfx;let heard=0;gameAudio.sfx=(name,...rest)=>{if(name==='alarm')heard++;return alarms(name,...rest);};
  // Idle for ten minutes (or until the match ends) and record every raid: when it left and how many marched.
  function idle(chapter){
    reset(chapter);heard=0;
    const raids=[];
    for(let i=0;i<600*30&&!game.result;i++){
      const due=game.nextRaid;tick(1/30);
      if(game.nextRaid!==due&&game.time>=due) raids.push({t:game.time,marching:game.units.filter(u=>u.team===1&&u.raiding&&u.hp>0).length});
    }
    const marks=[0,...raids.map(r=>r.t),game.time];
    return {raids,gap:Math.max(...marks.slice(1).map((t,i)=>t-marks[i])),step:game.scenario.step,heard,end:game.result?game.result+' at '+game.time.toFixed(0)+' s':'still standing at 600 s'};
  }
  for(const chapter of [0,1]){
    const run=idle(chapter);
    assert(run.step===0&&run.raids.length>=2,'campaign '+chapter+': an idle player is raided ('+run.raids.map(r=>r.t.toFixed(0)).join(', ')+' s; '+run.end+')');
    assert(run.gap<=240,'campaign '+chapter+': four minutes never pass without a raid (longest gap '+run.gap.toFixed(0)+' s)');
    assert(run.raids[0].marching>=3&&run.heard===run.raids.length,'campaign '+chapter+': the first raid marches with soldiers and sounds the alarm');
  }
  // A player who arms quickly is raided as before: 64 s after the army is ready.
  function armed(at){
    reset(0);
    while(game.time<at) tick(1/30);
    for(const key of stockKeys) game.scenario.delivered[key]=1;
    game.scenario.built.farm=1;game.scenario.trained.guard=1;game.scenario.trained.rider=1;
    tick(1/30);
    return {step:game.scenario.step,wait:game.nextRaid-game.time};
  }
  const quick=armed(20);
  assert(quick.step===3&&Math.abs(quick.wait-64)<.05,'arming early keeps the first raid 64 s later ('+quick.wait.toFixed(1)+' s)');
  // Arming late must not push back a raid that is already on its way.
  const late=armed(170);
  assert(late.step===3&&late.wait<=10+1/30,'arming late does not postpone the scheduled raid ('+late.wait.toFixed(1)+' s left)');
  gameAudio.sfx=alarms;freeOptions=null;reset(0);
}

// Fix 12: the game writes the Latin percent sign everywhere, and the campaign raid carries no free-match branches.
{
  freeOptions=null;reset(0);
  const arabic='\u066a';
  const texts=[civilizations.rome.perk,...Object.values(upgrades).map(u=>u.description)];
  chooseCivilization('rome');texts.push($('battle-civ').textContent,$('chronicle-info').textContent);
  Object.assign(game.stock,{gold:600,wood:800,food:600,iron:600});
  buildAt('barracks',442,224);
  const site=game.buildings.find(b=>b.team===0&&b.kind==='barracks'&&b.progress<1);
  selection=[site];updateUI();texts.push($('detail').textContent);
  assert(site&&$('detail').textContent.includes('البناء 0%'),'a battle building site shows its progress with % ('+$('detail').textContent+')');
  historyMode.open(0);const d=historyMode.debug();d.finishIntro();if(d.h.night?.phase==='planning') d.finishIntro();
  d.select(['u3']);Object.assign(d.h.flags,{selected:true,firstGrain:8,choice:'seed'});d.h.stock.wood=60;d.update();
  $('hist-focus').onclick();d.order({x:368,y:300});
  const granary=d.h.buildings.find(b=>b.kind==='granary');
  d.select([granary.id]);d.update();texts.push($('hist-status').textContent,d.objectives()[0]);
  assert(granary.progress<1&&$('hist-status').textContent.includes('%')&&d.objectives()[0].includes('%'),'a story building site shows its progress with % ('+d.objectives()[0]+')');
  assert(texts.every(t=>!t.includes(arabic)),'no game text uses the Arabic percent sign ('+texts.filter(t=>t.includes(arabic)).length+' of '+texts.length+')');
  historyMode.close();
  const raid=/if\(!game\.free&&game\.time>=game\.nextRaid\)\{([\s\S]*?)\n {2}\}/.exec(tick.toString());
  assert(raid&&!raid[1].includes('game.free'),'the campaign raid has no dead free-match branches');
  freeOptions=null;reset(0);
}

// Fix 14: Ctrl+digit stores the selection as a numbered group and the digit alone selects it again.
{
  freeOptions=null;reset(0);
  if($('chronicle').open) $('chronicle').close();
  if($('guide').open) $('guide').close();
  const keydown=window.listeners.keydown;
  const press=(code,ctrl=false,extra={})=>{let prevented=false;keydown({code,ctrlKey:ctrl,altKey:false,metaKey:false,shiftKey:false,repeat:false,target:{},preventDefault(){prevented=true;},...extra});return prevented;};
  const ids=list=>list.map(u=>game.units.indexOf(u)).sort((a,b)=>a-b).join();
  const soldiers=game.units.filter(u=>u.team===0&&isSoldier(u));
  const workers=game.units.filter(u=>u.team===0&&u.kind==='worker');
  assert(typeof keydown==='function'&&soldiers.length>=3&&workers.length===4,'the battle listens to the keyboard ('+soldiers.length+' soldiers, '+workers.length+' workers)');
  selection=[soldiers[0],soldiers[1]];
  const stored=press('Digit1',true);
  selection=[workers[0]];
  press('Digit1');
  assert(stored&&ids(selection)===ids([soldiers[0],soldiers[1]]),'Ctrl+1 stores the selection and 1 selects it again ('+selection.length+' units)');
  selection=[...workers];press('Digit2',true);
  press('Digit1');const first=ids(selection);press('Digit2');
  assert(first===ids([soldiers[0],soldiers[1]])&&ids(selection)===ids(workers),'two groups are kept apart (group 2 holds '+selection.length+' workers)');
  selection=[workers[0]];press('Digit3');
  assert(selection.length===1&&selection[0]===workers[0],'an empty group leaves the selection as it is');
  soldiers[0].hp=0;tick(1/30);
  selection=[];press('Digit1');
  assert(selection.length===1&&selection[0]===soldiers[1],'a fallen unit drops out of its group');
  selection=[soldiers[2]];press('Digit1',true);selection=[];press('Digit1');
  assert(selection.length===1&&selection[0]===soldiers[2],'Ctrl+1 again replaces the old group');
  selection=[];press('Digit1',false,{repeat:true});
  assert(!selection.length,'a held digit key does not reselect');
  $('chronicle').open=true;press('Digit1');$('chronicle').open=false;
  assert(!selection.length,'digits do nothing while the menu is open');
  reset(0);selection=[];press('Digit1');press('Digit2');
  assert(!selection.length,'a new match starts with no groups');
  // Groups are part of a saved free match.
  freeOptions={player:'egypt',enemy:'rome',map:'green',win:'keep',level:'normal'};reset(0);
  const guard=game.units.find(u=>u.team===0&&u.kind==='guard'),rider=game.units.find(u=>u.team===0&&u.kind==='rider');
  selection=[guard,rider];press('Digit4',true);
  saveFree();reset(0);assert(loadFree(),'free match with groups saves and loads');
  selection=[];press('Digit4');
  assert(selection.length===2&&selection.every(u=>game.units.includes(u))&&selection.map(u=>u.kind).sort().join()==='guard,rider','a loaded free match keeps its groups ('+selection.map(u=>u.kind).join()+')');
  freeOptions=null;reset(0);
}

// Fix 16: Esc in battle opens the menu through openMenu, so «return to match» and the fresh backdrop follow the match.
{
  freeOptions=null;
  if($('chronicle').open) $('chronicle').close();
  const classes=new Set(),oldClassList=$('chronicle').classList;
  $('chronicle').classList={toggle(name,on){if(on)classes.add(name);else classes.delete(name);},add(name){classes.add(name);}};
  const keydown=window.listeners.keydown;
  const press=code=>keydown({code,ctrlKey:false,altKey:false,metaKey:false,shiftKey:false,repeat:false,target:{},preventDefault(){}});
  matchStarted=false;openMenu();
  assert($('continue-current').hidden===true&&classes.has('fresh'),'the first menu has nothing to return to');
  $('start-chronicle').onclick();
  placement=null;orderMode=null;press('Escape');
  assert($('chronicle').open&&$('continue-current').hidden===false&&!classes.has('fresh'),'Esc during a match offers «return to match» (hidden='+$('continue-current').hidden+', fresh='+classes.has('fresh')+')');
  $('chronicle').close();
  game.result='lost';press('Escape');
  assert($('chronicle').open&&$('continue-current').hidden===true,'Esc after the match ended offers no «return to match»');
  $('chronicle').close();
  placement='farm';press('Escape');
  assert(!$('chronicle').open&&placement===null,'Esc while placing a building cancels it and keeps the menu shut');
  $('chronicle').classList=oldClassList;
  freeOptions=null;reset(0);
}
