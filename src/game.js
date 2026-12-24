'use strict';
const $ = id => document.getElementById(id);
const map = $('map'), ctx = map.getContext('2d');
const minimap=$('minimap'), mapPreview=minimap.getContext('2d');
// Artwork is loaded from assets/. Replacing a file there changes it in the game.
const artRoot='assets/Rise-of-Power-Art/';
// deploy/publish.sh stamps index.html with the commit (game.js?v=<commit>). The same stamp goes on
// every art URL, so browsers fetch new pictures after a deploy instead of showing cached ones.
const assetVersion=(document.currentScript?.src?.match(/[?&]v=([\w.-]+)/)||[])[1]||'';
const stamp=path=>assetVersion&&assetVersion!=='dev'?path+'?v='+assetVersion:path;
const eraArt=['settlement','egypt','assyria','babylon','greece','rome'];
// iconKinds and portraitRoles list the expected files; the tests check each one exists.
/* exported iconKinds, portraitRoles */
const iconKinds=['resource','craft','architecture','authority'];
const portraitRoles=['farmer','artisan','courier','warrior','leader'];
const art={
  cover:stamp(artRoot+'covers/cover.jpg'),
  village:stamp('assets/village-buildings.png'),
  civilization:key=>stamp(artRoot+'covers/'+key+'.jpg'),
  icon:(era,kind)=>stamp(artRoot+'icons/'+eraArt[clampEra(era)]+'-'+kind+'.jpg'),
  portrait:(era,role)=>stamp(artRoot+'portraits/'+eraArt[clampEra(era)]+'-'+role+'.png'),
  motion:era=>stamp(artRoot+'motion/'+eraArt[clampEra(era)]+'.webp'),
  resource:key=>stamp(artRoot+'resources/'+key+'.png')
};
// Story resources with their own picture in assets/Rise-of-Power-Art/resources.
const storyResources=['grain','seed','stone','clay','water','oil'];
// Ages and portraits follow the chosen civilization: the first age is the shared village,
// later ages show that civilization's own pictures.
const ageKinds=['architecture','resource','craft','architecture','authority','architecture'];
function civEraIndex(civ){const i=eraArt.indexOf(civ);return i>0?i:0;}
function ageIcon(age,civ){
  const c=civEraIndex(civ);
  return c&&age>0?art.icon(c,ageKinds[clampEra(age)]):art.icon(age,'architecture');
}
function portraitEra(age,civ){const c=civEraIndex(civ);return c&&age>0?c:age;}
function clampEra(era){return Math.max(0,Math.min(eraArt.length-1,Math.floor(Number(era)||0)));}
function cssUrl(path){return "url('"+path+"')";}
function artStyle(path){return 'background-image:'+cssUrl(path);}
$('chronicle-art-style').textContent=[
  '.chronicle-hero{background-image:'+cssUrl(art.cover)+'}',
  '.hist-story-art[data-art=cover]{background-image:'+cssUrl(art.cover)+'}',
  ...['egypt','assyria','babylon','greece','rome'].map(key=>'.civilization-art[data-civ='+key+'],.hist-story-art[data-art='+key+']{background-image:'+cssUrl(art.civilization(key))+'}')
].join('\n');

const WIDTH = 1280, HEIGHT = 690, CROSSING = 348;
const reducedMotion=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const fogWidth=64,fogHeight=35,fogStepX=WIDTH/fogWidth,fogStepY=HEIGHT/fogHeight;
const bridgePoint={x:640,y:CROSSING};
const captureRadius=104, captureSeconds=6, bridgeIncomeSeconds=12;
const colors = ['#77c6ee','#f08d74'];
const labels = {leader:'قائد',food:'أكل',wood:'خشب',gold:'دهب',iron:'حديد',worker:'عامل',scout:'كشّاف',guard:'محارب',rider:'فارس',chariot:'عربة حربية',hall:'العاصمة',town:'مدينة جديدة',market:'سوق',project:'المشروع الحضاري',barracks:'معسكر مشاة',stable:'إسطبل',wagonWorks:'ورشة عربات',siegeWorks:'ورشة مقاليع',catapult:'مقلاع',convoy:'عربة مؤن',keep:'الحصن',farm:'مزرعة',tower:'برج مراقبة'};
const types = {
  worker:{hp:52,speed:66,damage:5,range:15,time:5,cost:{food:40},producer:'hall'},
  scout:{hp:62,speed:115,damage:5,range:15,time:6,cost:{food:45,gold:15},producer:'barracks'},
  guard:{hp:112,speed:76,damage:17,range:22,time:7,cost:{food:55,iron:25},producer:'barracks'},
  rider:{hp:126,speed:108,damage:20,range:23,interval:.85,time:9,cost:{food:65,gold:35},producer:'stable'},
chariot:{hp:150,speed:58,damage:23,range:106,interval:1.5,time:12,cost:{wood:75,iron:45},producer:'wagonWorks'},
  catapult:{hp:110,speed:42,damage:17,buildingDamage:43,range:165,interval:2.45,time:15,cost:{wood:95,iron:35,gold:30},producer:'siegeWorks'},
  // One per side. Soldiers near a living leader hit harder (leaderAura).
  leader:{hp:240,speed:74,damage:21,range:24,time:18,cost:{food:120,gold:90},producer:'keep',age:1}
};
const leaderAura={radius:135,bonus:.25};
const trainable=Object.keys(types);
const convoyStats={hp:125,speed:34,damage:0,range:0};
const convoyRoute=[{x:526,y:348},{x:729,y:348},{x:834,y:521}];
const convoyCamp=convoyRoute[convoyRoute.length-1];
const isSoldier=unit=>unit.kind!=='worker'&&unit.kind!=='convoy';
const structures = {

  farm:{hp:155,time:8,radius:26,cost:{wood:60}},
  // Only on painted maps; the real price grows with length (bridgeCost).
  bridge:{hp:220,time:10,radius:14,cost:{wood:40}},
  tower:{hp:240,time:12,radius:22,cost:{wood:85,iron:35}},
  barracks:{hp:300,time:12,radius:31,cost:{wood:90}},
  project:{age:2,hp:430,time:32,radius:40,cost:{wood:145,gold:95,iron:75}},
  market:{age:1,hp:220,time:11,radius:29,cost:{wood:80,gold:25}},
  town:{age:1,hp:360,time:19,radius:38,cost:{wood:135,food:85}},
  stable:{age:1,hp:270,time:13,radius:31,cost:{wood:100}},
  wagonWorks:{age:1,hp:290,time:15,radius:31,cost:{wood:110,iron:35}},
  siegeWorks:{age:2,hp:310,time:17,radius:33,cost:{wood:125,iron:45}}
};
const ages=[
  {name:'البذرة الأولى'},
  {name:'مدن النهر',description:'تفتح المدن والأسواق والإسطبلات',cost:{food:45,gold:30},time:9},
  {name:'عصر الحصون',description:'يفتح ورشة المقاليع بعد تأمين المعبر',cost:{food:50,gold:40},time:11},
  {name:'مدن التجارة',description:'تزود عائد بيع الموارد في السوق',cost:{food:65,gold:50},time:12},
  {name:'عصر الموانئ',description:'يسرّع تدريب الوحدات',cost:{wood:75,gold:55},time:13},
  {name:'عصر الطرق',description:'يسرّع بناء المنشآت',cost:{food:95,iron:60,gold:65},time:16}
];
const civilizations={
  egypt:{name:'مصر',perk:'المزرعة بتنتج 2 أكل زيادة في كل دفعة.',farm:2,paint:'#4b8297'},
  assyria:{name:'آشور',perk:'برج المراقبة بيعمل 2 ضرر زيادة.',tower:2,paint:'#ad8752'},
  babylon:{name:'بابل',perk:'بيع الموارد في السوق بيديك 2 دهب زيادة.',trade:2,paint:'#526bb7'},
  greece:{name:'الإغريق',perk:'الكشّاف بيكشف مساحة أوسع.',vision:28,paint:'#547d9b'},
  rome:{name:'روما',perk:'عمالك بيكمّلوا البناء أسرع بـ12%.',construction:.12,paint:'#a25f45'}
};
let chosenCivilization='egypt',activeCivilization=null;
try{
  const saved=localStorage.getItem('rise-of-powers-civilization');
  if(Object.hasOwn(civilizations,saved)) chosenCivilization=activeCivilization=saved;
}catch{}
// Team 0 uses the player's civilization; team 1 has a civilization only in a free match.
function civBonus(key,team=0){
  const civ=team===1?game.free?.config.enemy:game.civilization;
  return civilizations[civ]?.[key]||0;
}
function chooseCivilization(key){
  if(!Object.hasOwn(civilizations,key)) return;
  chosenCivilization=key;
  for(const id of Object.keys(civilizations)) $('civilization-'+id).setAttribute('aria-pressed',String(id===key));
  $('chronicle-info').textContent=civilizations[key].name+' · '+civilizations[key].perk;
  renderAges(key);
  $('battle-civ').textContent='هتلعب بحضارة '+civilizations[key].name+': '+civilizations[key].perk+' تقدر تغيّرها من «سِجل الحضارات».';
}
$('civilizations').innerHTML=Object.entries(civilizations).map(([key,info])=>
  '<button type="button" class="civilization" id="civilization-'+key+'" aria-pressed="false"><span class="civilization-art" data-civ="'+key+'" aria-hidden="true"></span><span class="civilization-text"><b>'+info.name+'</b><small>'+info.perk+'</small></span></button>'
).join('');
const renderAges=civ=>$('chronicle-ages').innerHTML=ages.map((age,i)=>'<li><span class="age-art" aria-hidden="true" style="'+artStyle(ageIcon(i,civ))+'"></span>'+age.name+'</li>').join('');
for(const key of Object.keys(civilizations)) $('civilization-'+key).onclick=()=>chooseCivilization(key);
chooseCivilization(chosenCivilization);
const upgrades={
  storage:{name:'مخازن القوافل',description:'زيادة حمولة العمال من 18 إلى 24',age:0,cost:{wood:35,gold:20},time:10},
  armor:{name:'دروع الصفوف',description:'جنودك بيتلقّوا نقطتين ضرر أقل لكل ضربة',age:1,cost:{iron:30,gold:25},time:12},
  weapons:{name:'سلاح مسنون',description:'جنودك بيضربوا الوحدات 3 ضرر زيادة',age:2,cost:{iron:55,gold:35},time:14},
  roads:{name:'طرق ممهّدة',description:'كل وحداتك بتتحرك أسرع بـ12%',age:3,cost:{wood:70,gold:45},time:14},
  walls:{name:'أسوار المدن',description:'الحصن والأبراج والمدن بتاخد ضرر أقل بالربع',age:4,cost:{wood:90,iron:50},time:16},
  legions:{name:'فيالق مدرّبة',description:'جنودك صحتهم أعلى بـ20%، الموجودين والجداد',age:5,cost:{food:90,iron:60,gold:60},time:18}
};
// Decrees: instant orders with a cooldown, unlocked by era.
const decrees={
  tax:{name:'ضريبة الحصاد',description:'60 دهب فورًا مقابل 40 أكل',age:1,cost:{food:40},cooldown:60},
  fortify:{name:'تحصين عاجل',description:'كل مبانيك بتسترد ربع صحتها',age:2,cost:{wood:60,iron:30},cooldown:75},
  levy:{name:'نفير عام',description:'محاربين اتنين بيطلعوا من الحصن فورًا',age:3,cost:{food:90,gold:40},cooldown:90},
  truce:{name:'رسل الهدنة',description:'الهجوم الجاي بيتأخر 45 ثانية',age:4,cost:{gold:70},cooldown:120}
};
const frontier={left:706,right:827,top:251,bottom:477};
const townRadius=157,townSpacing=155,capitalPopulation=28,townPopulation=12;
const marketActions=['sellWood','sellFood','buyIron'];
const militaryCamps
=['barracks','stable','wagonWorks','siegeWorks'];
const jobKinds=['gold','food','wood','iron','hunt'];
const jobs={
  food:{profession:'farmer',label:'مزارع'}, wood:{profession:'carpenter',label:'نجّار'},
  iron:{profession:'smith',label:'حدّاد حديد'},gold:{profession:'smith',label:'حدّاد دهب'},
  hunt:{profession:'hunter',label:'صيّاد'}
};
const professions={farmer:'مزارع',carpenter:'نجّار',smith:'حدّاد',hunter:'صيّاد'};
const stockKeys
 = ['gold','wood','food','iron'];
const stockIcons = ['◆','▰','✿','⬟'];
const stockColors = ['#efbc59','#d0a075','#f49b86','#b4cbd9'];
const iconShapes={
  gold:'<path class="ink" d="m3 16 4-8 7-3 5 5 2 8-8 2z"/><path class="light" d="m7 8 7-3 5 5-7 3z"/><path d="m12 13 1 7m6-10 2 8"/>',
  wood:'<path class="ink" d="m4 10 11-5c5-2 8 2 5 6L9 17z"/><ellipse class="light" cx="7" cy="14" rx="4" ry="4"/><path d="m10 10 8-4M6 13l2 1-1 2"/>',
  food:'<path class="ink" d="M6 19c1-3 4-6 9-12l3-2-1 5c-2 5-5 8-11 9z"/><path d="m6 21 9-12m-5 7-2-5m5 2 4-1m-3-1-1-5"/>',
  iron:'<path class="ink" d="m3 15 5-8 9-1 4 8-5 4H7z"/><path class="light" d="m8 7 9-1 4 8-10 1z"/><path d="m7 18 4-3m4 0 1 3"/>',
  worker:'<path class="ink" d="M8 13h8l4 7H4z"/><path class="light" d="M8 7c0-5 8-5 8 0v4a4 4 0 0 1-8 0z"/><path class="ink" d="M5 8h14v2H5zM9 4h6l2 4H7z"/><path d="m17 14 4-6m-4 0 4 2"/>',
  farmer:'<path class="ink" d="M6 13h11l3 8H3z"/><path class="light" d="M8 8h8v5l-4 3-4-3z"/><path class="ink" d="M4 8h16v2H4zm4-4h8l2 4H6z"/><path d="m16 20 3-6m-3 2h4m-2 2h3"/>',
  carpenter:'<path class="ink" d="M5 14h12l3 7H4z"/><path class="light" d="M8 7h8v6l-4 2-4-2z"/><path class="ink" d="M7 6l4-3 6 2v4H7z"/><path d="m15 19 5-9m-4 0 5 2"/>',
  smith:'<path class="ink" d="M5 14h12l3 7H4z"/><path class="light" d="M8 7h8v6l-4 3-4-3z"/><path class="ink" d="M7 7l3-4h4l3 4v3H7zm3 10h4v4h-4z"/><path d="m17 13 4 2m-6 5 4-6"/>',
  hunter:'<path class="ink" d="m12 3 5 7-1 5 4 6H4l4-6-1-5z"/><path class="light" d="m9 10 3-3 3 3v3l-3 2-3-2z"/><path d="M18 9c4 4 4 7 0 11m0-11v11"/>',
  patrol:'<path class="ink" d="M6 8h10V4l5 5-5 5v-3H6zm12 8H8v4l-5-5 5-5v3h10z"/><circle class="light" cx="5" cy="6" r="1.6"/><circle class="light" cx="19" cy="18" r="1.6"/>',
  scout:'<path class="ink" d="m12 3 6 7-1 5 4 6H3l4-6-1-5z"/><path class="light" d="m9 10 3-3 3 3v3l-3 2-3-2z"/><path d="m16 10 6-3m-5 4 5-3m-5 7 3 4"/>',
  guard:'<path class="ink" d="M4 5q4 1 8-2 4 3 8 2v7q0 6-8 9-8-3-8-9z"/><path class="light" d="M7 8q3 0 5-2 2 2 5 2v4q0 4-5 6-5-2-5-6z"/><path d="M12 8v8m-3-5h6"/>',
  rider:'<path class="ink" d="M5 20v-3l5-6-3-4 6 1 4-5 1 5 3 6-3 3-4-2-3 5z"/><path class="light" d="m13 8 4-4 1 5 2 5-2 1-3-2z"/><path d="m5 16 7-2m-4-4 5 4m-9 6h17"/><circle cx="17" cy="10" r=".75" fill="currentColor" stroke="none"/>',
  chariot:'<path class="ink" d="M3 6h9l2 10H5z"/><path class="light" d="M4 7h8l1 5H5z"/><circle class="ink" cx="8" cy="18" r="3"/><path d="M8 16v4m-2-2h4m3-5 8-5m-1-3 2 2-1 4"/>',
  catapult:'<path class="ink" d="M3 15h18v3H3zM7 15l4-8 5 8z"/><path class="light" d="m5 12 2 2 12-8-1-2z"/><circle class="ink" cx="6" cy="19" r="2"/><circle class="ink" cx="18" cy="19" r="2"/><circle class="light" cx="20" cy="4" r="2"/>',
  farm:'<path class="ink" d="m3 13 9-8 9 8-9 7z"/><path class="light" d="m3 13 9-8 9 8-4 3-9-7z"/><path d="m7 10 9 7m-5-10 9 7M4 14l9-8m-5 11 9-8"/>',
  tower:'<path class="ink" d="M5 4h3v3h3V4h2v3h3V4h3v6l-2 3v7H7v-7l-2-3z"/><path class="light" d="M5 8h14v3H5zm5 7h4v5h-4z"/><path d="M7 13h10m-5-2v2"/>',
  barracks:'<path class="ink" d="M3 19h18L12 6z"/><path class="light" d="m8 19 4-8 4 8z"/><path d="M12 6V3l6 2-6 2M6 19l6-11"/>',
  stable:'<path class="ink" d="M3 10l9-6 9 6v10H3z"/><path class="light" d="M7 20v-8h10v8zM3 10l9-6 9 6-9-2z"/><path d="m7 12 10 8m0-8L7 20"/>',
  wagonWorks:'<path class="ink" d="M3 10l9-6 9 6v10H3z"/><path class="light" d="M3 10l9-6 9 6z"/><circle class="light" cx="12" cy="15" r="4"/><path d="M8 15h8m-4-4v8"/>',
  siegeWorks:'<path class="ink" d="M3 10l9-6 9 6v10H3z"/><path class="light" d="M3 10l9-6 9 6zm5 6 7-6 3 2-9 6z"/><path d="M6 19h12m-9-1 2-5"/>',
  keep:'<path class="ink" d="M3 7h3V4h3v4h6V4h3v3h3v13H3z"/><path class="light" d="M9 20v-5l3-3 3 3v5zm-4-9h3v3H5zm11 0h3v3h-3z"/>',
  market:'<path class="ink" d="M3 11l3-6h12l3 6v2H3zM5 13h14v7H5z"/><path class="light" d="M8 5h3l-1 6H6zm5 0h3l2 6h-4zM8 16h8v3H8z"/>',
  exchange:'<path class="ink" d="M4 8h12V4l5 5-5 5v-3H4zm16 8H8v4l-5-5 5-5v3h12z"/>',
  project:'<path class="ink" d="m3 10 9-7 9 7h-3v9H6v-9zm2 10h14"/><path class="light" d="M8 10h2v8H8zm6 0h2v8h-2z"/>',
  town:'<path class="ink" d="M2 11l5-4 5 4 5-7 5 7v9H2z"/><path class="light" d="M5 20v-5h4v5zm10 0v-7h4v7zm-2-9 4-6 4 6z"/><path d="M11 12v8"/>',
  hall:'<path class="ink" d="M3 10l9-7 9 7-2 2v8H5v-8z"/><path class="light" d="m4 10 8-6 8 6zM8 20v-7h3v7zm5-7h3v7h-3z"/>',
  workers:'<path class="ink" d="M3 19v-4l5-3 4 2 4-2 5 3v4z"/><circle class="light" cx="7" cy="9" r="3"/><circle class="light" cx="17" cy="9" r="3"/><path class="ink" d="M7 21v-5l5-3 5 3v5z"/><circle class="light" cx="12" cy="10" r="3"/>',
  army:'<path class="ink" d="m4 4 6 2 10 10-4 4L6 10zm16 0-6 2-3 3 4 4 3-3z"/><path class="light" d="m5 5 12 12 1-1L9 6zm1 13 4-4 2 2-4 4z"/><path d="m13 18 5-5M5 16l3 3"/>',
  order:'<circle class="ink" cx="12" cy="12" r="7"/><circle class="light" cx="12" cy="12" r="3"/><path d="M12 3v4m0 10v4M3 12h4m10 0h4"/>',
  advance:'<path class="ink" d="M3 10h11l-2-4 9 6-9 6 2-4H3z"/><path class="light" d="M3 11h13l-1-2 5 3H3z"/>',
  pause:'<path class="ink" d="M6 5h4v14H6zm8 0h4v14h-4z"/><path d="M8 6v12m8-12v12"/>',
  play:'<path class="ink" d="m7 4 13 8-13 8z"/><path class="light" d="m8 6 10 6H8z"/>',
  help:'<circle class="ink" cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.1"/>',
  era:'<path class="ink" d="M4 19h5v-4h4v-4h4V7h4v13H4z"/><path class="light" d="m13 7 4-4 4 4h-3v4h-2V7z"/>',
  convoy:'<path class="ink" d="M3 9c0-3 14-3 14 0v7H3zm14 3 5-2"/><circle class="light" cx="6" cy="17" r="3"/><circle class="light" cx="13" cy="17" r="3"/><path d="M7 8v5m4-5v5m4-4v4"/>',
  storage:'<path class="ink" d="M4 6h16v13H4z"/><path class="light" d="M4 6h16v5H4z"/><path d="M9 6v13m6-13v13m-4-6h2"/>',
  armor:'<path class="ink" d="M7 5l3 2h4l3-2 4 4-3 3v7H6v-7L3 9z"/><path class="light" d="m8 7 4 2 4-2v7H8z"/><path d="M8 16h8"/>',
  restart:'<path class="ink" d="M5 6v5h5z"/><path d="M5 10a7.5 7.5 0 1 1 1 7M5 5v5h5"/>',
  zoomIn:'<circle class="ink" cx="10" cy="10" r="6"/><path d="m14 14 6 6M7 10h6m-3-3v6"/>',
  zoomOut:'<circle class="ink" cx="10" cy="10" r="6"/><path d="m14 14 6 6M7 10h6"/>',
  fitView:'<path class="ink" d="M4 5h16v14H4z"/><path d="M7 10V8h3m4 0h3v2m0 4v2h-3m-4 0H7v-2"/>',
  leader:'<path class="ink" d="M5 9l3 3 4-6 4 6 3-3-1 8H6z"/><path class="light" d="M6 17h12v3H6z"/>',
  bridge:'<path class="ink" d="M2 15h20v3H2z"/><path class="light" d="M4 15c2-5 14-5 16 0"/><path d="M7 15v-3m5 3v-4m5 4v-3"/>'
};
function iconMarkup(name,extra=''){
  return '<svg class="icon '+extra+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+iconShapes[name]+'</svg>';
}
$('stock').innerHTML=stockKeys.map((key,i)=>'<span class="res" style="--resource:'+stockColors[i]+'"><span class="resource-icon">'+iconMarkup(key)+'</span>'+labels[key]+' <b id="res-'+key+'"></b></span>').join('');
const tallyKinds=['worker','scout','guard','rider','chariot','catapult','farm','town'];
$('population-icon').innerHTML=iconMarkup('workers');
const tallyLabels=['عمال','كشّافين','محاربين','فرسان','عربات حربية','مقاليع','مزارع','مدن جديدة'];
$('tally').innerHTML=tallyKinds.map((kind,i)=>'<span class="tally-item" data-kind="'+kind+'">'+iconMarkup(kind)+'<span><b id="count-'+kind+'">0</b>'+(kind==='farm'?'<small id="farm-pending" hidden></small>':'')+'</span><span class="tally-label">'+tallyLabels[i]+'</span></span>').join('');
function costMarkup(cost){
  return cost?'<small aria-hidden="true">'+Object.entries(cost).map(([key,n])=>'<span><span class="cost-icon" style="--resource:'+stockColors[stockKeys.indexOf(key)]+'">'+iconMarkup(key)+'</span>'+n+'</span>').join('')+'</small>':'';
}
// Like iconButton, with era artwork instead of a line icon.
function artButton(id,image,description,cost){
  const button=$(id);
  button.classList.add('icon-button');
  button.setAttribute('aria-label',description);
  button.title=description;
  button.innerHTML='<span class="art-icon" aria-hidden="true" style="'+artStyle(image)+'"></span>'+costMarkup(cost);
}
function iconButton(id,icon,description,cost){
  const button=$(id);
  button.classList.add('icon-button');
  button.setAttribute('data-icon',icon);
  button.setAttribute('aria-label',description);
  button.title=description;
  button.innerHTML=iconMarkup(icon)+(cost?'<small aria-hidden="true">'+Object.entries(cost).map(([key,n])=>'<span><span class="cost-icon" style="--resource:'+stockColors[stockKeys.indexOf(key)]+'">'+iconMarkup(key)+'</span>'+n+'</span>').join('')+'</small>':'');
}
for(const [id,icon,description] of [
  ['workers','workers','اختار العمال · W'],['army','army','اختار الجيش · A'],['order','order','أمر بالضغط · M'],
  ['attack-move','advance','تحرّك وهاجم · G'],['patrol','patrol','دورية استطلاع · P'],['pause','pause','إيقاف مؤقت'],['help','help','طريقة اللعب'],['open-chronicle','era','فتح سفر الزمان'],['exchange','exchange','نفّذ التبادل في السوق'],
  ['new','restart','مباراة جديدة'],['zoom-in','zoomIn','قرّب الخريطة'],['zoom-out','zoomOut','بعّد الخريطة'],['fit-view','fitView','اعرض الخريطة كاملة'],['replay','restart','العب تاني'],['resume-guide','play','الرجوع للمعركة']
]) iconButton(id,icon,description);
$('pause').innerHTML=iconMarkup('pause','pause-icon')+iconMarkup('play','resume-icon');
for(const [id,action,key] of [['bridge','ابنِ',''],['leader','درّب',''],['worker','درّب','Q'],['scout','درّب','K'],['guard','درّب','E'],['rider','درّب','R'],['chariot','درّب','C'],['catapult','درّب','V'],['project','ابنِ',''],['town','أسّس','Y'],['market','ابنِ',''],['barracks','ابنِ',''],['stable','ابنِ',''],['wagonWorks','ابنِ',''],['siegeWorks','ابنِ',''],['farm','ابنِ','F'],['tower','ابنِ','T']]){
  const {cost}=types[id]||structures[id];
  const price=Object.entries(cost).map(([resource,n])=>n+' '+labels[resource]).join(' + ');
  const facility=types[id] && id!=='worker'?' · '+labels[types[id].producer]:'';
  const minimum=structures[id]?.age?' · '+ages[structures[id].age].name:'';
  iconButton(id,id,action+' '+labels[id]+' · '+price+facility+minimum+(key?' · '+key:''),cost);
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
let seed = 54823;
function random(){ seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed / 4294967296; }
const nodes = [
  [167,320,'wood'],[253,416,'food'],[421,150,'gold'],[444,315,'iron'],
  [1089,356,'wood'],[1006,574,'food'],[864,521,'gold'],[850,363,'iron'],
  [479,527,'food'],[790,164,'gold'],[332,512,'food','hunt'],[1081,622,'food','hunt']
].map(([x,y,kind,job=kind]) => ({x,y,kind,job,resource:true,radius:25,capacity:kind==='iron'||kind==='gold'?2:3}));

const valleyPositions=nodes.map(({x,y})=>({x,y}));
const dryPositions=[{x:120,y:371},{x:205,y:444},{x:483,y:176},{x:459,y:366},{x:1112,y:319},{x:994,y:576},{x:832,y:535},{x:793,y:342},{x:467,y:534},{x:765,y:209},{x:323,y:528},{x:1102,y:622}];
function applyBattleMap(variant){
  const painted=paintedMap(variant);
  const positions=painted?painted.nodes.map(([x,y])=>({x,y})):variant==='dry'?dryPositions:valleyPositions;
  for(const [i,point] of positions.entries()) Object.assign(nodes[i],point);
  // side: whose half a resource belongs to. Painted maps list each base's sites in the same order as the classic map.
  for(const [i,node] of nodes.entries()){
    if(!painted){node.side=node.x<640?0:1;continue;}
    const mine=distance(node,{x:painted.player[0],y:painted.player[1]}),theirs=distance(node,{x:painted.enemy[0],y:painted.enemy[1]});
    node.side=[0,1,2,3,8,10].includes(i)?0:[4,5,6,7,11].includes(i)?1:mine<=theirs?0:1;
  }
}
function reconnectResourceSites(state){
  function canonical(node){
    if(!node?.resource)return node;
    return nodes.find(known=>known.x===node.x&&known.y===node.y&&known.job===node.job)||node;
  }
  for(const unit of state.units){
    unit.work=canonical(unit.work);
    const all=[unit.command,...(unit.orders||[])];
    for(const command of all){
      if(command?.node)command.node=canonical(command.node);
      if(command?.preferred)command.preferred=canonical(command.preferred);
    }
  }
}
// ---- Painted maps (free match): terrain, paths, worn roads and bridges ----
// Grid codes from tools/build_terrain.py: 0 open, 1 water, 2 rough, 3 cliff; 4 marks a finished bridge.
const T_OPEN=0,T_WATER=1,T_ROUGH=2,T_CLIFF=3,T_BRIDGE=4;
const terrainCols=64,terrainRows=35,terrainCellW=WIDTH/terrainCols,terrainCellH=HEIGHT/terrainRows;
const terrainSpeed=[1,0,.7,0,1];
// Seconds of footsteps on one cell before it wears into a path; paths are faster, paved ones more so.
const wornTraffic=12,pathSpeed=1.15,pavedSpeed=1.3;
const bridgeMax=12;
const paintedMaps=typeof terrainData==='undefined'?[]:terrainData.maps;
const mapImages=new Map();
function paintedMap(id){return paintedMaps.find(m=>'m'+m.id===id)||null;}
function mapImage(id){
  const map=paintedMap(id);
  if(!map) return null;
  if(!mapImages.has(id)){const img=document.createElement('img');img.src=stamp(map.image);mapImages.set(id,img);}
  return mapImages.get(id);
}
function createTerrain(id){
  const map=paintedMap(id);
  if(!map) return null;
  const grid=new Uint8Array(terrainCols*terrainRows);
  map.grid.forEach((row,y)=>{for(let x=0;x<terrainCols;x++) grid[y*terrainCols+x]=Number(row[x])||0;});
  return {id,grid,traffic:new Array(grid.length).fill(0),version:0,roads:0};
}
function cellIndex(p){
  const cx=clamp(Math.floor(p.x/terrainCellW),0,terrainCols-1),cy=clamp(Math.floor(p.y/terrainCellH),0,terrainRows-1);
  return cy*terrainCols+cx;
}
function cellCentre(i){return {x:(i%terrainCols+.5)*terrainCellW,y:(Math.floor(i/terrainCols)+.5)*terrainCellH};}
function walkable(i){const t=game.terrain.grid[i];return t===T_OPEN||t===T_ROUGH||t===T_BRIDGE;}
function walkableAt(p){return !game.terrain||walkable(cellIndex(p));}
function worn(i){return game.terrain.traffic[i]>=wornTraffic;}
function cellSpeed(i,team){
  const base=terrainSpeed[game.terrain.grid[i]]||1;
  return worn(i)?Math.max(base,team===0&&game.upgrades.roads?pavedSpeed:pathSpeed):base;
}
function nearestWalkable(i,reach=6){
  const x0=i%terrainCols,y0=Math.floor(i/terrainCols);
  let best=-1,bestD=Infinity;
  for(let dy=-reach;dy<=reach;dy++) for(let dx=-reach;dx<=reach;dx++){
    const x=x0+dx,y=y0+dy;
    if(x<0||y<0||x>=terrainCols||y>=terrainRows) continue;
    const j=y*terrainCols+x,d=dx*dx+dy*dy;
    if(d<bestD&&walkable(j)){best=j;bestD=d;}
  }
  return best;
}
function snapToGround(p){
  if(!game.terrain||walkableAt(p)) return p;
  const j=nearestWalkable(cellIndex(p),10);
  return j<0?p:cellCentre(j);
}
// Distance-to-goal fields (Dijkstra from the goal), shared by every unit heading to the same cell.
// Kept outside the saved game; rebuilt after two seconds so worn paths count.
const flowFields=new Map();
function flowField(goal,team){
  const t=game.terrain,paved=team===0&&game.upgrades.roads?1:0;
  const key=t.id+':'+t.version+':'+goal+':'+team+':'+paved;
  const hit=flowFields.get(key);
  if(hit&&game.time-hit.at<2&&hit.at<=game.time) return hit.cost;
  if(flowFields.size>64) flowFields.clear();
  const n=t.grid.length,cost=new Float32Array(n).fill(Infinity),done=new Uint8Array(n);
  const heap=[[0,goal]];cost[goal]=0;
  const push=item=>{heap.push(item);let k=heap.length-1;while(k){const p=(k-1)>>1;if(heap[p][0]<=heap[k][0])break;[heap[p],heap[k]]=[heap[k],heap[p]];k=p;}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let k=0;for(;;){const a=2*k+1,b=a+1;let m=k;if(a<heap.length&&heap[a][0]<heap[m][0])m=a;if(b<heap.length&&heap[b][0]<heap[m][0])m=b;if(m===k)break;[heap[m],heap[k]]=[heap[k],heap[m]];k=m;}}return top;};
  while(heap.length){
    const [,i]=pop();
    if(done[i]) continue;
    done[i]=1;
    const x=i%terrainCols,y=Math.floor(i/terrainCols);
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy) continue;
      const nx=x+dx,ny=y+dy;
      if(nx<0||ny<0||nx>=terrainCols||ny>=terrainRows) continue;
      const j=ny*terrainCols+nx;
      if(done[j]||!walkable(j)) continue;
      if(dx&&dy&&(!walkable(y*terrainCols+nx)||!walkable(ny*terrainCols+x))) continue;
      const c=cost[i]+(dx&&dy?Math.SQRT2:1)/cellSpeed(j,team);
      if(c<cost[j]){cost[j]=c;push([c,j]);}
    }
  }
  flowFields.set(key,{cost,at:game.time});
  return cost;
}
// Waypoints from one point to another over land, or null when water or cliffs cut them off.
function findPath(from,to,team=0){
  let goal=cellIndex(to);
  if(!walkable(goal)) goal=nearestWalkable(goal,3);
  if(goal<0) return null;
  let cell=cellIndex(from);
  if(!walkable(cell)) cell=nearestWalkable(cell,3);
  if(cell<0) return null;
  if(cell===goal) return [];
  const cost=flowField(goal,team);
  if(cost[cell]===Infinity) return null;
  const cells=[];
  while(cell!==goal&&cells.length<terrainCols*terrainRows){
    const x=cell%terrainCols,y=Math.floor(cell/terrainCols);
    let best=cell;
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
      const nx=x+dx,ny=y+dy;
      if((!dx&&!dy)||nx<0||ny<0||nx>=terrainCols||ny>=terrainRows) continue;
      const j=ny*terrainCols+nx;
      if(dx&&dy&&(!walkable(y*terrainCols+nx)||!walkable(ny*terrainCols+x))) continue;
      if(cost[j]<cost[best]) best=j;
    }
    if(best===cell) break;
    cells.push(best);cell=best;
  }
  // Keep only the turns: skip ahead while the straight line stays on walkable ground.
  const points=[];let at=from;
  for(let k=0;k<cells.length;){
    let far=k;
    while(far+1<cells.length&&far-k<12&&clearLine(at,cellCentre(cells[far+1]))) far++;
    const p=cellCentre(cells[far]);points.push(p);at=p;k=far+1;
  }
  return points;
}
function clearLine(a,b){
  const steps=Math.ceil(distance(a,b)/6);
  for(let s=1;s<=steps;s++) if(!walkable(cellIndex({x:a.x+(b.x-a.x)*s/steps,y:a.y+(b.y-a.y)*s/steps}))) return false;
  return true;
}
// Connected land, recomputed when a bridge opens or falls, so reachability is a lookup.
function landRegions(){
  const t=game.terrain;
  if(t.regions?.version===t.version) return t.regions.of;
  const of=new Int32Array(t.grid.length).fill(-1);let next=0;
  for(let s0=0;s0<of.length;s0++){
    if(of[s0]>=0||!walkable(s0)) continue;
    const stack=[s0];of[s0]=next;
    while(stack.length){
      const i=stack.pop(),x=i%terrainCols,y=Math.floor(i/terrainCols);
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
        const nx=x+dx,ny=y+dy;
        if((!dx&&!dy)||nx<0||ny<0||nx>=terrainCols||ny>=terrainRows) continue;
        const j=ny*terrainCols+nx;
        if(of[j]>=0||!walkable(j)) continue;
        if(dx&&dy&&(!walkable(y*terrainCols+nx)||!walkable(ny*terrainCols+x))) continue;
        of[j]=next;stack.push(j);
      }
    }
    next++;
  }
  t.regions={version:t.version,of};
  return of;
}
function regionOf(p,reach=3){
  let i=cellIndex(p);
  if(!walkable(i)) i=nearestWalkable(i,reach);
  return i<0?-1:landRegions()[i];
}
function reachable(from,to){
  if(!game.terrain) return true;
  const a=regionOf(from),b=regionOf(to);
  return a>=0&&a===b;
}
function moveOnTerrain(unit,target,dt,stop){
  const t=game.terrain,goalCell=cellIndex(target);
  let route=unit.route;
  const stale=!route||route.version!==t.version||(route.goal!==goalCell&&game.time-route.at>.5);
  if(stale){
    // Straight ahead needs no search; other land is not worth searching for.
    const points=!reachable(unit,target)?null:clearLine(unit,target)?[]:findPath(unit,target,unit.team);
    route=unit.route={goal:goalCell,version:t.version,points:points||[],blocked:!points,at:game.time};
  }
  unit.blocked=route.blocked;
  if(route.blocked) return false;
  if(route.points.length&&distance(unit,route.points[0])<5) route.points.shift();
  const goal=route.points[0]||target;
  const length=distance(unit,goal);
  if(length>0){
    const here=cellIndex(unit);
    const speed=(unit.kind==='convoy'?convoyStats.speed:types[unit.kind].speed)*(unit.team===0&&game.upgrades.roads?1.12:1)*cellSpeed(here,unit.team);
    const step=Math.min(length,speed*dt);
    let x=unit.x+(goal.x-unit.x)*step/length,y=unit.y+(goal.y-unit.y)*step/length;
    // Never step onto water or cliff: slide along the edge, or replan if boxed in.
    if(!walkable(cellIndex({x,y}))){
      if(walkable(cellIndex({x,y:unit.y}))) y=unit.y;
      else if(walkable(cellIndex({x:unit.x,y}))) x=unit.x;
      else{
        const back=nearestWalkable(here,2);
        if(back<0||back===here){unit.route=null;return false;}
        const c=cellCentre(back),d=distance(unit,c)||1;
        x=unit.x+(c.x-unit.x)*Math.min(1,step/d);y=unit.y+(c.y-unit.y)*Math.min(1,step/d);
        unit.route=null;
      }
    }
    unit.x=x;unit.y=y;
    unit.moving=true;
    const stride=unit.kind==='rider'?33:unit.kind==='chariot'||unit.kind==='convoy'?27:unit.kind==='catapult'?22:19;
    unit.walkCycle+=step/stride;
    if(Math.abs(goal.x-unit.x)>5) unit.facing=goal.x<unit.x?-1:1;
    if(t.traffic[here]<wornTraffic){
      t.traffic[here]+=dt;
      if(t.traffic[here]>=wornTraffic) t.roads++;
    }
  }
  return distance(unit,target)<=stop;
}
// Shortest straight water crossing through a clicked water cell, land at both ends.
function planBridge(point){
  if(!game.terrain) return null;
  const start=cellIndex(point);
  if(game.terrain.grid[start]!==T_WATER) return null;
  const x0=start%terrainCols,y0=Math.floor(start/terrainCols);
  let best=null;
  for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
    const cells=[start],ends=[];
    for(const sign of [1,-1]){
      for(let k=1;;k++){
        const x=x0+dx*k*sign,y=y0+dy*k*sign;
        if(x<0||y<0||x>=terrainCols||y>=terrainRows){ends.push(-1);break;}
        const j=y*terrainCols+x,g=game.terrain.grid[j];
        if(g===T_WATER){if(sign>0)cells.push(j);else cells.unshift(j);continue;}
        ends.push(g===T_CLIFF?-1:j);break;
      }
    }
    if(ends.includes(-1)||cells.length>bridgeMax) continue;
    if(!best||cells.length<best.cells.length) best={cells,ends};
  }
  return best;
}
// Shortest water crossing between the land of two points (used by the AI).
function planBridgeBetween(from,to){
  const grid=game.terrain.grid,n=grid.length;
  const land=new Int32Array(n).fill(-1);
  const fill=(seed,mark)=>{const q=[seed];land[seed]=mark;while(q.length){const i=q.pop();const x=i%terrainCols,y=Math.floor(i/terrainCols);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=terrainCols||ny>=terrainRows)continue;const j=ny*terrainCols+nx;if(land[j]<0&&walkable(j)){land[j]=mark;q.push(j);}}}};
  const a=nearestWalkable(cellIndex(from),3),b=nearestWalkable(cellIndex(to),3);
  if(a<0||b<0) return null;
  fill(a,0);
  if(land[b]===0) return null;
  fill(b,1);
  const prev=new Int32Array(n).fill(-2),queue=[];
  for(let i=0;i<n;i++) if(land[i]===0){prev[i]=-1;queue.push(i);}
  for(let q=0;q<queue.length;q++){
    const i=queue[q],x=i%terrainCols,y=Math.floor(i/terrainCols);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy;
      if(nx<0||ny<0||nx>=terrainCols||ny>=terrainRows) continue;
      const j=ny*terrainCols+nx;
      if(prev[j]!==-2) continue;
      if(land[j]===1){
        const cells=[];for(let k=i;land[k]!==0;k=prev[k]) cells.unshift(k);
        return cells.length&&cells.length<=bridgeMax?{cells,ends:[prev[cells[0]],j]}:null;
      }
      if(grid[j]===T_WATER){prev[j]=i;queue.push(j);}
    }
  }
  return null;
}
function bridgeCost(plan){return {wood:20+10*plan.cells.length};}
function bridgeSite(plan,team){
  const ends=plan.ends.map(cellCentre),mid=cellCentre(plan.cells[Math.floor(plan.cells.length/2)]);
  const spec=structures.bridge;
  return {x:mid.x,y:mid.y,kind:'bridge',team,cells:plan.cells,ends,radius:Math.ceil(distance(ends[0],ends[1])/2)+14,
    hp:Math.ceil(spec.hp*.4),max:spec.hp,cooldown:0,hit:0,progress:0,cost:bridgeCost(plan)};
}
function finishBridge(site){
  for(const i of site.cells) game.terrain.grid[i]=T_BRIDGE;
  game.terrain.version++;
}
function tickTerrain(){
  const t=game.terrain;
  for(const b of game.buildings){
    if(b.kind!=='bridge'||b.hp>0||b.fallen) continue;
    b.fallen=true;
    for(const i of b.cells) t.grid[i]=T_WATER;
    t.version++;
    for(const u of game.units) if(u.hp>0&&!walkableAt(u)) Object.assign(u,snapToGround(u));
  }
}
// Bases from tools/build_terrain.py; the classic layout is moved there around each hall.
const classicHalls=[{x:254,y:235},{x:1070,y:477}];
function moveToPaintedBases(map){
  const anchors=[{x:map.player[0],y:map.player[1]},{x:map.enemy[0],y:map.enemy[1]}];
  const relocate=obj=>{
    const from=classicHalls[obj.team],to=anchors[obj.team];
    const p=snapToGround({x:clamp(obj.x-from.x+to.x,40,WIDTH-40),y:clamp(obj.y-from.y+to.y,60,HEIGHT-40)});
    obj.x=p.x;obj.y=p.y;
  };
  game.buildings.forEach(relocate);
  game.units.forEach(relocate);
}
// Start buildings that overlap another one or a resource move to the nearest clear ground; the rest stay put.
// Works back from the workshops, so a crowded hall or keep is freed by moving the lesser building.
function separateBases(){
  for(const b of [...game.buildings].reverse()){
    const others=[...nodes,...game.buildings.filter(o=>o!==b)];
    const clear=p=>others.every(o=>distance(o,p)>o.radius+b.radius);
    if(clear(b)) continue;
    const spot=nearestSpot(b,p=>openGround(p,b.radius)&&clear(p)&&sideOf(p)===b.team&&reachable(b,p));
    if(spot) Object.assign(b,spot);
  }
}
function nearestSpot(from,fits){
  for(let r=4;r<=240;r+=4) for(let k=0;k<24;k++){
    const angle=k*Math.PI/12,p={x:Math.round(from.x+Math.cos(angle)*r),y:Math.round(from.y+Math.sin(angle)*r)};
    if(fits(p)) return p;
  }
  return null;
}
function sideOf(p){
  if(p.side!==undefined) return p.side;
  if(game.terrain) return distance(p,game.terrain.anchors[0])<=distance(p,game.terrain.anchors[1])?0:1;
  return p.x<640?0:1;
}
// Builders stand on the nearer shore of a bridge.
function buildSpot(unit,site){
  if(site.kind!=='bridge') return site;
  return distance(unit,site.ends[0])<=distance(unit,site.ends[1])?site.ends[0]:site.ends[1];
}
function aiHome(){return building(1,'hall')||building(1,'keep')||(game.terrain?game.terrain.anchors[1]:enemyHome);}
function aiTowerSpot(){
  if(!game.terrain) return enemyTowerSite;
  const home=aiHome(),keep=building(0,'keep')||game.terrain.anchors[0];
  return snapToGround({x:home.x+(keep.x-home.x)*.22,y:home.y+(keep.y-home.y)*.22});
}
const roadCanvas=document.createElement('canvas');roadCanvas.width=WIDTH;roadCanvas.height=HEIGHT;
let roadKey='';
function drawRoads(){
  const t=game.terrain,paved=Boolean(game.upgrades.roads),key=t.id+':'+t.roads+':'+paved;
  if(key!==roadKey){
    roadKey=key;
    const g=roadCanvas.getContext('2d');
    g.clearRect(0,0,WIDTH,HEIGHT);
    // Worn cells join their worn neighbours into tracks; paving widens and lightens them.
    g.lineCap='round';g.lineJoin='round';
    for(const [width,colour] of paved?[[13,'#6f5c40c0'],[9,'#cdbf9f']]:[[9,'#6a4f32a0'],[5,'#a07c52c0']]){
      g.strokeStyle=colour;g.lineWidth=width;g.beginPath();
      for(let i=0;i<t.traffic.length;i++){
        if(!worn(i)||t.grid[i]===T_BRIDGE) continue;
        const c=cellCentre(i),x=i%terrainCols,y=Math.floor(i/terrainCols);
        g.moveTo(c.x,c.y);g.lineTo(c.x+.1,c.y);
        for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]){
          const nx=x+dx,ny=y+dy;
          if(nx<0||nx>=terrainCols||ny>=terrainRows) continue;
          const j=ny*terrainCols+nx;
          if(!worn(j)||t.grid[j]===T_BRIDGE) continue;
          const d=cellCentre(j);g.moveTo(c.x,c.y);g.lineTo(d.x,d.y);
        }
      }
      g.stroke();
    }
  }
  ctx.drawImage(roadCanvas,0,0);
}
function drawBridges(){
  for(const b of game.buildings){
    if(b.kind!=='bridge'||b.hp<=0) continue;
    const [a,c]=b.ends,len=distance(a,c),built=Math.min(1,b.progress??1);
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(c.y-a.y,c.x-a.x));
    ctx.fillStyle='#00000045';ctx.fillRect(0,-4,len*built,15);
    const planks=Math.max(3,Math.round(len/7));
    for(let k=0;k<Math.floor(planks*built);k++){ctx.fillStyle=k%2?'#8a6239':'#a37647';ctx.fillRect(k*len/planks,-8,len/planks-1,16);}
    ctx.fillStyle=b.team===0?'#4d6f86':'#86504a';ctx.fillRect(0,-10,len*built,2.5);ctx.fillRect(0,7.5,len*built,2.5);
    ctx.restore();
    if(b.progress<1||b.hp<b.max) bar(b,b.x,b.y-18,34);
  }
}
const scenario=[
  {
    title:'أمّن المؤن',
    hint:'درّب حدّاد دهب من دار المدينة. باقي العمال بيجمعوا الموارد التانية بالفعل.',
    goal:()=>stockKeys.every(key=>game.scenario.delivered[key]>0),
    detail:()=>stockKeys.map(key=>(game.scenario.delivered[key]>0?'✓ ':'○ ')+labels[key]).join(' · ')
  },
  {
    title:'وسّع الزراعة',
    hint:'اختار عامل، واضغط أيقونة المزرعة، وبعدها اختار مكان فاضي على ضفتك.',
    goal:()=>game.scenario.built.farm,
    detail:()=> 'ابنِ مزرعة واحدة عشان تزود الأكل وتفتح أماكن شغل للمزارعين.'
  },
  {
    title:'جهّز الجيش',
    hint:'طوّر لمدن النهر من أيقونة العصر، وابنِ إسطبل عشان تدرّب فارس. المحارب بيتدرّب في معسكر المشاة.',
    goal:()=>game.scenario.trained.guard && game.scenario.trained.rider,
    detail:()=> (game.scenario.trained.guard?'✓':'○')+' محارب جديد · '+(game.scenario.trained.rider?'✓':'○')+' فارس جديد'
  },
  {
    title:'سيطر على المعبر',
    hint:'اختار الجيش واضغط G، وبعدين دوس جوّه دايرة المعبر. سيب جنودك هناك لحد ما الراية تتغيّر.',
    goal:()=>game.scenario.capturedBridge,
    detail:()=> 'طرد قوات الخصم وتثبيت رايتك على المعبر لمدة 6 ثواني.'
  },
  {
    title:'جهّز المقلاع',
    hint:'طوّر لعصر الحصون بعد السيطرة على المعبر. بعدها ابنِ ورشة مقاليع ودرّب مقلاع.',
    goal:()=>game.scenario.trained.catapult,
    detail:()=> (game.scenario.built.siegeWorks?'✓':'○')+' ورشة مقاليع · '+(game.scenario.trained.catapult?'✓':'○')+' مقلاع'
  },
  {
    title:'احسم المعركة',
    hint:'قدّم المحاربين والفرسان، وخلّي المقلاع وراهم. وجّه الجيش والمقلاع لحصن الراية الحمرا.',
    goal:()=>!building(1,'keep'),
    detail:()=>{
      const keep=building(1,'keep');
      return keep && isVisible(keep)?'صحة حصن الخصم '+Math.ceil(keep.hp)+' / 560':'اكشف منطقة الحصن عشان تشوف حالته.';
    }
  }
];
const escortScenario=[
  {
    title:'حصّن مدخل المعبر',
    hint:'القافلة مستنياك تحت المدينة. ابنِ برج مراقبة على ضفتك عشان تحمي طريقها.',
    goal:()=>game.scenario.built.tower,
    detail:()=> 'ابنِ برج مراقبة واحد.'
  },
  {
    title:'افتح الطريق للقافلة',
    hint:'استخدم «تحرّك وهاجم» ووصل جنودك للمعبر عشان ترفع الراية الزرقا.',
    goal:()=>game.bridge.owner===0,
    detail:()=> 'سيطر على المعبر عشان العربات تبدأ تتحرّك.'
  },
  {
    title:'وصّل عربات المؤن',
    hint:'خلّي جنودك قريبين من العربات. هتتحرّك مع الحراسة وهتقف لو عدو قرّب منها.',
    goal:()=>game.escort.delivered>=2,
    detail:()=> 'وصل '+game.escort.delivered+' / 2 · اتدمّر '+game.escort.lost+' / 3'
  }
];
const campaign=[
  {name:'معبر السرو',steps:scenario},
  {name:'طريق القافلة',steps:escortScenario}
];
// The red banner raids by this time even if the player never arms; arming earlier brings the first raid sooner.
const campaignFirstRaid=180;
let unlockedChapter=0;
try{if(localStorage.getItem('rise-of-powers-campaign')==='1') unlockedChapter=1;}catch{}
let game, selection, drag, orderMode, placement, hoverPoint, fit=1, offsetX=0, offsetY=0, ratio=1;
const camera={zoom:1,x:WIDTH/2,y:HEIGHT/2,width:WIDTH,height:HEIGHT};
gameAudio.setView(()=>({x:camera.x,y:camera.y,w:camera.width/fit,h:camera.height/fit}));
let portraitIcon,patrolStart;
function spawn(kind,team,x,y){
  const spec=kind==='convoy'?convoyStats:types[kind];
  const hp=team===0&&game.upgrades?.legions&&isSoldier({kind})?Math.round(spec.hp*1.2):spec.hp;
  const unit = {kind,team,x,y,hp,max:hp,unit:true,walkCycle:0,radius:9,hit:0,cooldown:0,phase:random()*6};
  game.units.push(unit);
  return unit;
}
// The menu first opens over an empty stage: no match yet, nothing to return to.
let booted=false,matchStarted=false;
function openMenu(){
  const fresh=!matchStarted;
  $('chronicle').classList.toggle('fresh',fresh);
  $('continue-current').hidden=fresh||Boolean(game.result);
  if(fresh){gameAudio.setMood('menu');gameAudio.setScene({});}
  if(!$('chronicle').open) $('chronicle').showModal();
}
function reset(chapter=0){
  combatHeat=0;gatesCheck={at:-1,value:false};gameAudio.setMood('battle');gameAudio.setScene({water:'river'});
  if(booted) matchStarted=true;
  const free=freeOptions?{config:{...freeOptions},enemyStock:{gold:80,wood:100,food:165,iron:85},recruits:[],nextAction:19,playerTrade:0,enemyTrade:0,speed:1,ai:newAI(freeOptions.level)}:null;
  applyBattleMap(free?.config.map);
  game = {chapter,free,civilization:free?.config.player||activeCivilization,visibility:{seen:new Uint8Array(fogWidth*fogHeight),visible:new Uint8Array(fogWidth*fogHeight),next:0},escort:{delivered:0,lost:0},time:0,units:[],buildings:[],stock:chapter===1?{gold:120,wood:180,food:195,iron:110}:{gold:95,wood:125,food:175,iron:90},age:chapter===1?1:0,research:null,upgrades:{},market:{sellWood:[],sellFood:[],buyIron:[]},scenario:{step:0,delivered:{gold:0,wood:0,food:0,iron:0},trained:{},built:{},capturedBridge:false,losses:0},queue:[],shots:[],sparks:[],impacts:[],wrecks:[],paused:false,result:'',bridge:{owner:null,challenger:null,progress:0,income:0,contested:false},nextProbe:43,nextWorkerTurn:0,nextSpawn:22,nextRaid:campaignFirstRaid,groups:{},message:'اختار العمال ووجّههم للموارد. العمال الأربعة بدأوا يجمعوا بالفعل.',messageUntil:10};
  for(const team of [0,1]){
    const buildings = team ? [[1070,477,'hall'],[993,409,'barracks'],[1130,519,'keep'],[1072,383,'stable'],[1177,434,'wagonWorks'],[1204,495,'siegeWorks']] : [[254,235,'hall'],[352,263,'barracks'],[178,185,'keep']];
    for(const [x,y,kind] of buildings){
      const hp = kind==='keep' ? 560 : 300;
      game.buildings.push({kind,team,x,y,hp,max:hp,radius:31,cooldown:0,hit:0});
    }
  }
  harvest(spawn('worker',0,221,274),nodes[0]);
  harvest(spawn('worker',0,272,283),nodes[1]);
  harvest(spawn('worker',0,288,246),nodes.find(n=>n.job==='hunt' && n.side===0));
  harvest(spawn('worker',0,270,257),nodes[3]);
  spawn('guard',0,391,353); spawn('rider',0,408,370); spawn('chariot',0,368,370);
  spawn('guard',1,970,445); spawn('rider',1,950,475); spawn('chariot',1,986,503);
  if(game.free){
    for(const [i,kind] of ['wood','food','gold','iron'].entries()){
      const resource=nodes.find(n=>n.kind===kind&&n.side===1);
      harvest(spawn('worker',1,1042+i*17,500+i*9),resource);
    }
  }
  if(chapter===1){
    for(let i=0;i<3;i++) spawn('convoy',0,299-i*19,500+i*17).waypoint=0;
    spawn('guard',0,348,399);spawn('rider',0,372,409);
    game.message='ثلاث عربات مؤن مستنياك. ابنِ برج وبعدها أمّن المعبر.';
  }
  const painted=game.free&&paintedMap(game.free.config.map);
  game.terrain=painted?createTerrain(game.free.config.map):null;
  flowFields.clear();
  if(painted){
    game.terrain.anchors=[{x:painted.player[0],y:painted.player[1]},{x:painted.enemy[0],y:painted.enemy[1]}];
    moveToPaintedBases(painted);
  }
  separateBases();
  assignWaitingWorkers();
  $('campaign-chapter').value=String(chapter);
  $('guide-title').textContent=campaign[chapter].name;
  $('guide-intro').textContent=chapter===1?'ابنِ برجًا، وسيطر على المعبر، ورافق عربتين مؤن على الأقل لحد ما يوصلوا المخيم.':'إنت الراية الزرقا. خلّي عمالك يجمعوا موارد، وكوّن جيش يعدّي المعبر ويدمّر حصن الراية الحمرا.';
  $('group').value='';
  $('worker-job').value='auto';
  $('market-action').value='sellWood';
  selection=[]; drag=null; orderMode=null; placement=null; hoverPoint=null; patrolStart=null;
  $('report').hidden=true;
  centerCamera();
  refreshVisibility();
  updateUI();
}
function visionRadius(source){
  if(source.kind==='scout') return 292+(source.team===0?civBonus('vision'):civilizations[game.free?.config.enemy]?.vision||0);
  if(source.kind==='rider') return 222;
  if(source.kind==='catapult') return 215;
  if(source.kind==='tower') return 235;
  if(isCity(source)||source.kind==='keep') return 254;
  return source.unit?(source.kind==='worker'?133:185):147;
}
function fogIndex({x,y}){
  const col=clamp(Math.floor(x/fogStepX),0,fogWidth-1),row=clamp(Math.floor(y/fogStepY),0,fogHeight-1);
  return row*fogWidth+col;
}
function isVisible(point){
  return Boolean(game.visibility.visible[fogIndex(point)]);
}
// What the free-match enemy sees right now. Rebuilt on every refresh, so saves leave it out.
const enemySight=new Uint8Array(fogWidth*fogHeight);
function enemySees(point){
  return Boolean(enemySight[fogIndex(point)]);
}
// The enemy remembers where it last saw each player unit and building, until it looks there again and finds nothing.
function rememberSightings(){
  for(const thing of [...game.buildings,...game.units]){
    if(thing.team!==0) continue;
    if(enemySees(thing)) thing.sighted={x:thing.x,y:thing.y,at:game.time};
    else if(thing.sighted&&enemySees(thing.sighted)) thing.sighted=null;
  }
}
function refreshVisibility(){
  const {seen,visible}=game.visibility;
  visible.fill(0);enemySight.fill(0);
  for(const source of [...game.buildings,...game.units]){
    if((source.team!==0&&!game.free) || source.hp<=0 || source.delivered || source.progress<1) continue;
    const radius=visionRadius(source);
    const left=Math.max(0,Math.floor((source.x-radius)/fogStepX));
    const right=Math.min(fogWidth-1,Math.floor((source.x+radius)/fogStepX));
    const top=Math.max(0,Math.floor((source.y-radius)/fogStepY));
    const bottom=Math.min(fogHeight-1,Math.floor((source.y+radius)/fogStepY));
    for(let row=top;row<=bottom;row++){
      for(let col=left;col<=right;col++){
        const dx=(col+.5)*fogStepX-source.x,dy=(row+.5)*fogStepY-source.y;
        if(dx*dx+dy*dy>radius*radius) continue;
        const cell=row*fogWidth+col;
        if(source.team===0) visible[cell]=seen[cell]=1;
        else enemySight[cell]=1;
      }
    }
  }
  for(const building of game.buildings){
    if(building.team===1 && isVisible(building)) building.knownStanding=building.hp>0;
  }
  if(game.free) rememberSightings();
  paintFogTexture();
  game.visibility.next=game.time+.14;
}
function notice(message){game.message=message;game.messageUntil=game.time+5;updateUI();}
function building(team,kind){return game.buildings.find(b=>b.team===team && b.kind===kind && b.hp>0);}
function readyCamp(b){
  return b.hp>0 && !(b.progress<1);
}
function isCity(building){
  return building.kind==='hall'||building.kind==='town';
}
function readyCities(team=0){
  return game.buildings.filter(b=>b.team===team && isCity(b) && readyCamp(b));
}
function travelDistance(from,to){
  if(game.terrain||(from.x<614)===(to.x<614)) return distance(from,to);
  return distance(from,bridgePoint)+distance(bridgePoint,to);
}
function nearestCity(unit){
  return readyCities(unit.team).reduce((best,city)=>!best||travelDistance(unit,city)<travelDistance(unit,best)?city:best,null);
}
function populationLimit(){
  const cities=readyCities();
  return cities.reduce((total,city)=>total+(city.kind==='hall'?capitalPopulation:townPopulation),0);
}
function populationUsed(){
  return game.units.filter(u=>u.team===0&&u.hp>0&&u.kind!=='convoy').length;
}
function trainingCamp(kind){
  const campKind=types[kind].producer;
  const camps=kind==='worker'?readyCities():game.buildings.filter(b=>b.team===0 && b.kind===campKind && readyCamp(b));

  if(selection.length===1 && camps.includes(selection[0])) return selection[0];
  return camps.sort((a,b)=>game.queue.filter(job=>job.camp===a).length-game.queue.filter(job=>job.camp===b).length)[0];
}
function resourceSites(){

  return nodes.concat(game.buildings.filter(b=>b.worksite && b.hp>0 && b.progress>=1).map(b=>b.worksite));
}
function occupiedSlots(node){
  return game.units.filter(u=>u.hp>0 && u.command?.action==='harvest' && u.command.node===node).length;
}
function harvest(unit,node){
  const profession=jobs[node.job].profession;
  if(unit.profession && unit.profession!==profession) return;
  unit.profession=profession;
  if(unit.command?.action==='harvest' && unit.command.node===node) return;
  unit.work=node;
  unit.command={action:'waitForWork',preferred:node,turn:game.nextWorkerTurn++};
}
function assignWaitingWorkers(){
  const workers=game.units.filter(u=>u.hp>0 && u.command?.action==='waitForWork');
  if(!workers.length) return;
  const sites=resourceSites();
  workers.sort((a,b)=>a.command.turn-b.command.turn);
  for(const worker of workers){
    if(!nearestCity(worker)) continue;
    const {preferred}=worker.command;
    const available=sites.filter(site=>site.job===preferred.job &&
      (site===preferred || sideOf(site)===sideOf(preferred)) &&
      occupiedSlots(site)<site.capacity);
    const site=available.includes(preferred)?preferred:available.sort((a,b)=>distance(worker,a)-distance(worker,b))[0];
    if(site){
      worker.work=site;
      worker.command={action:'harvest',node:site,load:0,returning:false};
    }
  }
}
function chooseWorkerJob(){
  const requested=$('worker-job').value;
  if(jobKinds.includes(requested)) return requested;
  const counts=Object.fromEntries(jobKinds.map(key=>[key,0]));
  for(const unit of game.units) if(unit.team===0 && unit.hp>0 && unit.work) counts[unit.work.job]++;
  for(const job of game.queue) if(job.resource) counts[job.resource]++;
  const capacity=Object.fromEntries(jobKinds.map(key=>[key,0]));
  for(const site of resourceSites()) if(inTerritory(site)) capacity[site.job]+=site.capacity;
  const jobsWithRoom=jobKinds.filter(key=>counts[key]<capacity[key]);
  return (jobsWithRoom.length?jobsWithRoom:jobKinds).reduce((least,key)=>counts[key]<counts[least]?key:least);
}
function startWorkerJob(unit,resource){
  const sites=resourceSites().filter(node=>node.job===resource);
  const claimed=sites.filter(node=>inTerritory(node));
  const available=claimed.filter(node=>occupiedSlots(node)<node.capacity);
  const candidates=available.length?available:claimed.length?claimed:sites;
  const site=candidates.reduce((nearest,node)=>!nearest||travelDistance(unit,node)<travelDistance(unit,nearest)?node:nearest,null);
  if(site) harvest(unit,site);
}
function move(unit,target,dt,stop=0){
  if(distance(unit,target)<=stop) return true;
  if(game.terrain) return moveOnTerrain(unit,target,dt,stop);
  let goal=target;
  if(unit.x<614 && target.x>=614 && Math.abs(unit.y-CROSSING)>3) goal={x:611,y:CROSSING};
  if(unit.x>666 && target.x<=666 && Math.abs(unit.y-CROSSING)>3) goal={x:669,y:CROSSING};
  if(unit.x>=614 && unit.x<=666) goal={x:target.x>unit.x?669:611,y:CROSSING};
  const length=distance(unit,goal);
  if(length>0){
    const step=Math.min(length,(unit.kind==='convoy'?convoyStats.speed:types[unit.kind].speed)*(unit.team===0&&game.upgrades.roads?1.12:1)*dt);
    unit.x+=(goal.x-unit.x)*step/length;
    unit.y+=(goal.y-unit.y)*step/length;
    unit.moving=true;
    const stride=unit.kind==='rider'?33:unit.kind==='chariot'||unit.kind==='convoy'?27:unit.kind==='catapult'?22:19;
    unit.walkCycle+=step/stride;
    if(Math.abs(goal.x-unit.x)>5) unit.facing=goal.x<unit.x?-1:1;
  }
  return false;
}
function available(cost){
  return Object.entries(cost).every(([key,n])=>game.stock[key]>=n);
}
function workingMarket(){
  return game.buildings.some(b=>b.team===0 && b.kind==='market' && readyCamp(b));
}
function quoteTrade(action){
  if(!marketActions.includes(action)) return null;
  const recent=game.market[action].filter(time=>game.time-time<22).length;
  if(action==='buyIron') return {give:'gold',cost:Math.min(45,24+3*recent),receive:'iron',amount:18};
  return {give:action==='sellWood'?'wood':'food',cost:30,receive:'gold',amount:Math.max(10,20-2*recent)+civBonus('trade')+(game.age>=3?3:0)};
}
function trade(){
  if(game.paused || game.result || !workingMarket()) return;
  const action=$('market-action').value;
  const quote=quoteTrade(action);
  if(!quote || game.stock[quote.give]<quote.cost){notice('الموارد مش كفاية للتبادل.');return;}
  game.stock[quote.give]-=quote.cost;
  game.stock[quote.receive]+=quote.amount;
  if(game.free&&quote.receive==='gold') game.free.playerTrade+=quote.amount;
  game.market[action]=game.market[action].filter(time=>game.time-time<22);
  game.market[action].push(game.time);
  gameAudio.sfx('coins');
  notice('استلمت '+quote.amount+' '+labels[quote.receive]+' من السوق.');
}
function researchSpec(key){

  return key==='age-up'?ages[game.age+1]:upgrades[key];
}
function researchBlocker(key){
  const spec=researchSpec(key);
  if(!spec || game.upgrades[key]) return 'البحث اكتمل';
  if(game.research) return 'فيه بحث شغّال في دار المدينة';
  if(!readyCities().length) return 'محتاج مدينة شغّالة للأبحاث';
  if(key==='age-up' && game.age===1 && !game.terrain && game.bridge.owner!==0) return 'سيطر على المعبر الأول';
  if(spec.age>game.age) return 'متاح في '+ages[spec.age].name;
  if(!available(spec.cost)) return 'الموارد مش كفاية';
  return '';
}
function startResearch(key){
  if(game.paused || game.result) return;
  const blocker=researchBlocker(key);
  if(blocker){notice(blocker+'.');return;}
  const spec=researchSpec(key);
  for(const [resource,n] of Object.entries(spec.cost)) game.stock[resource]-=n;
  game.research={key,spec,left:spec.time};
  notice('بدأ البحث · '+spec.name);
}
function tickResearch(dt){
  const job=game.research;
  if(!job) return;
  if(!readyCities().length){
    for(const [resource,n] of Object.entries(job.spec.cost)) game.stock[resource]+=n;
    game.research=null;
    notice('البحث اتلغى بعد خسارة مراكز المدن والموارد رجعت.');
    return;
  }
  job.left-=dt;
  if(job.left>0) return;
  game.research=null;
  if(job.key==='age-up') game.age++;
  else game.upgrades[job.key]=true;
  if(job.key==='legions') for(const u of game.units) if(u.team===0&&u.hp>0&&isSoldier(u)){u.max=Math.round(u.max*1.2);u.hp=Math.round(u.hp*1.2);}
  gameAudio.sfx(job.key==='age-up'?'age':'research');
  notice('اكتمل البحث · '+job.spec.name);
}
function decreeBlocker(key){
  const spec=decrees[key];
  if(game.paused||game.result) return 'اللعبة متوقفة';
  if(spec.age>game.age) return 'متاح في '+ages[spec.age].name;
  const ready=(game.decrees?.[key]||0)-game.time;
  if(ready>0) return 'متاح بعد '+Math.ceil(ready)+' ث';
  if(!available(spec.cost)) return 'الموارد مش كفاية';
  if(key==='levy'&&!building(0,'keep')) return 'محتاج الحصن';
  if(key==='levy'&&populationUsed()+game.queue.length+2>populationLimit()) return 'مفيش مكان في السكان';
  return '';
}
function issueDecree(key){
  const blocker=decreeBlocker(key);
  if(blocker){notice(blocker+'.');return false;}
  const spec=decrees[key];
  for(const [resource,n] of Object.entries(spec.cost)) game.stock[resource]-=n;
  game.decrees??={};
  game.decrees[key]=game.time+spec.cooldown;
  if(key==='tax') game.stock.gold+=60;
  if(key==='fortify') for(const b of game.buildings) if(b.team===0&&b.hp>0&&!(b.progress<1)) b.hp=Math.min(b.max,b.hp+b.max*.25);
  if(key==='levy'){
    const keep=building(0,'keep');
    for(let i=0;i<2;i++) spawn('guard',0,keep.x+30+i*14,keep.y+30);
  }
  if(key==='truce'){
    game.nextRaid+=45;
    if(game.free?.ai) game.free.ai.nextWave=Math.max(game.free.ai.nextWave,game.time)+45;
  }
  notice('صدر القرار · '+spec.name);
  updateUI();
  return true;
}
function inTerritory(point,kind){
  if(game.terrain) return game.buildings.some(b=>b.team===0&&readyCamp(b)&&(isCity(b)||b.kind==='keep')&&distance(b,point)<=(b.kind==='town'?townRadius:300));
  const home=point.x>=48 && point.x<=575 && point.y>=85 && point.y<=640;
  const forward=game.bridge.owner===0 && kind!=='farm' &&
    point.x>=frontier.left && point.x<=frontier.right &&
    point.y>=frontier.top && point.y<=frontier.bottom;
  const claimedTown=readyCities().some(city=>city.kind==='town' &&
    (city.x<614)===(point.x<614) && distance(city,point)<=townRadius);
  return home || forward || claimedTown;
}
function openGround(point,radius){
  return game.terrain
    ? point.x>=40 && point.x<=WIDTH-40 && point.y>=60 && point.y<=HEIGHT-40 &&
      [[0,0],[radius,0],[-radius,0],[0,radius*.6],[0,-radius*.6]].every(([dx,dy])=>[T_OPEN,T_ROUGH].includes(game.terrain.grid[cellIndex({x:point.x+dx,y:point.y+dy})]))
    : point.x>=48 && point.x<=1232 && point.y>=70 && point.y<=643 && (point.x<=575 || point.x>=704);
}
function canPlace(point,kind){
  const {radius}=structures[kind];
  const citiesTooClose=kind==='town' && game.buildings.some(b=>b.team===0 && b.hp>0 && isCity(b) && distance(point,b)<townSpacing);
  return openGround(point,radius) && !citiesTooClose && inTerritory(point,kind) && ![...nodes,...game.buildings.filter(b=>b.hp>0)].some(obj=>distance(obj,point)<obj.radius+radius+12);
}
function beginBuild(kind){
  if(game.result || game.paused) return;
  if(kind==='project'&&game.free?.config.win!=='project') return;
  if(kind==='bridge'&&!game.terrain) return;
  if(placement===kind){placement=null;updateUI();return;}
  if(structures[kind].age>game.age){notice('متاح في '+ages[structures[kind].age].name+'.');return;}
  if(!selection.some(u=>u.kind==='worker'&&u.hp>0)){notice('اختار عامل الأول عشان تبني.');return;}
  if(!available(structures[kind].cost)){notice('الموارد لسه مش كفاية للبناء.');return;}
  orderMode=null;
  placement=kind;
  notice(kind==='bridge'?'اضغط على المية في المكان اللي عايز تعدّي منه. Esc للإلغاء.':'اختار مكان فاضي داخل حدود البناء. Esc للإلغاء.');
}
function placeBuilding(point){
  const kind=placement, spec=structures[kind];
  if(game.paused || game.result) return;
  if(kind==='bridge'){placeBridge(point);return;}
  if(!canPlace(point,kind)){
    notice(kind==='town'?'اختار أرض داخل حدودك وبعيدة عن مراكز المدن التانية.':'اختار مكان فاضي داخل حدود البناء.');
    return;
  }
  const workers=selection.filter(u=>u.kind==='worker'&&u.hp>0);
  workers.sort((a,b)=>Number(a.command?.action==='build')-Number(b.command?.action==='build') ||
    distance(a,point)-distance(b,point));
  const worker=workers[0];
  if(!worker || !available(spec.cost)){
    placement=null;
    notice('البناء محتاج عامل والموارد المطلوبة.');
    return;
  }
  for(const [key,n] of Object.entries(spec.cost)) game.stock[key]-=n;
  const site={...point,kind,team:0,hp:Math.ceil(spec.hp*.4),max:spec.hp,radius:spec.radius,cooldown:0,hit:0,progress:0};
  if(kind==='farm') site.worksite={x:site.x,y:site.y,kind:'food',job:'food',radius:site.radius,capacity:3,building:site};
  game.buildings.push(site);
  worker.orders=[];worker.command={action:'build',target:site};
  placement=null;
  notice('العامل رايح يبني '+labels[kind]+'.');
}
function placeBridge(point){
  const plan=game.visibility.seen[fogIndex(point)]?planBridge(point):null;
  if(!plan){notice('اضغط على مية ضيقة بين أرضين، لحد '+bridgeMax+' خانات.');return;}
  const cost=bridgeCost(plan);
  const worker=selection.filter(u=>u.kind==='worker'&&u.hp>0).sort((a,b)=>distance(a,point)-distance(b,point))[0];
  if(!worker){placement=null;notice('البناء محتاج عامل.');return;}
  if(!available(cost)){notice('الجسر ده محتاج '+cost.wood+' خشب.');return;}
  game.stock.wood-=cost.wood;
  const site=bridgeSite(plan,0);
  game.buildings.push(site);
  worker.orders=[];worker.command={action:'build',target:site};
  placement=null;
  notice('العامل رايح يبني جسر طوله '+plan.cells.length+' خانات.');
}
function formationPoint(point,index,count){
  const columns=Math.min(5,count);
  let x=clamp(point.x+(index%5-(columns-1)/2)*16,20,1260);
  const y=clamp(point.y+(Math.floor(index/5)-Math.floor((count-1)/5)/2)*16,38,665);
  if(!game.terrain && x>=614 && x<=666) x=point.x<640?611:669;
  return {x,y};
}
function setPatrolPoint(point){
  const scouts=selection.filter(u=>u.kind==='scout' && u.hp>0);
  if(!scouts.length){orderMode=null;patrolStart=null;notice('اختار كشّاف عشان تحدد دورية.');return;}
  if(!patrolStart){
    patrolStart=point;
    notice('اختار النقطة التانية للدورية.');
    return;
  }
  if(distance(point,patrolStart)<28){notice('خلّي النقطة التانية أبعد شوية.');return;}
  scouts.forEach((scout,i)=>{
    scout.command={action:'patrol',waypoints:[formationPoint(patrolStart,i,scouts.length),formationPoint(point,i,scouts.length)],next:0};
  });
  patrolStart=null;
  orderMode=null;
  notice('الكشّاف بدأ دوريته بين النقطتين.');
}
function setAttackMove(point){

  const army=selection.filter(u=>u.unit && isSoldier(u) && u.hp>0);
  if(!army.length){notice('اختار جنود عشان تستخدم «تحرّك وهاجم».');return;}
  army.forEach((unit,index)=>{
    unit.command={action:'advance',target:formationPoint(point,index,army.length)};
  });
  game.sparks.push({...point,time:.65,color:'#ffb78e'});
  notice('الجيش هيتحرّك ويهاجم في الطريق.');
}
function commandAt(point,append=false){


  if(game.result || !inside(point)) return;
  const producer=selection.length===1 && selection[0];
  if(producer && producer.hp>0 && militaryCamps.includes(producer.kind) && readyCamp(producer)){
    const x=!game.terrain && point.x>=614 && point.x<=666 ? (point.x<640?611:669) : clamp(point.x,20,1260);
    producer.rally={x,y:clamp(point.y,38,665)};
    notice('اتحددت نقطة تجمع '+labels[producer.kind]+'.');
    return;
  }
  const units=selection.filter(u=>u.unit && u.kind!=='convoy' && u.hp>0);
  if(!units.length){notice('اختار عمال أو جنود الأول.');return;}
  gameAudio.sfx('order');
  const enemy=hitAt(point,1);
  const resource=resourceSites().find(n=>game.visibility.seen[fogIndex(n)] && (distance(n,point)<31 || distance({x:n.x,y:n.y-17},point)<27));
  const site=game.buildings.find(b=>b.team===0 && b.hp>0 && b.progress<1 && distance(b,point)<b.radius+8);
  if(site){
    const builder=units.filter(u=>u.kind==='worker').sort((a,b)=>distance(a,site)-distance(b,site))[0];
    if(builder){builder.command={action:'build',target:site};notice('العامل رايح يكمّل البناء.');}
    else notice('اختار عامل عشان يكمّل البناء.');
    return;
  }
  const workers=units.filter(u=>u.kind==='worker');
  const collectors=resource?workers.filter(u=>!u.profession || u.profession===jobs[resource.job].profession):[];
  if(!enemy && resource && !collectors.length){notice('الموقع محتاج '+professions[jobs[resource.job].profession]+'.');return;}
  units.forEach((u,i)=>{
    const order=enemy?{action:'attack',target:enemy,lastSeen:{x:enemy.x,y:enemy.y}}:
      resource?collectors.includes(u)&&{action:'gatherOrder',node:resource}:{action:'move',target:formationPoint(point,i,units.length)};
    if(!order) return;
    if(append && u.command){
      (u.orders??=[]).push(order);
      return;
    }
    u.orders=[];
    if(order.action==='gatherOrder') harvest(u,order.node);
    else u.command=order;
  });
  game.sparks.push({...point,time:.65,color:enemy?'#ffc0a7':'#f8db87'});
  if(enemy) notice('أمر هجوم');
  else if(resource){
    assignWaitingWorkers();
    notice(collectors.some(u=>u.command?.action==='waitForWork')
      ? 'المواقع كاملة. العمال الزيادة هيستنوا مكان فاضي.' : 'جمع '+labels[resource.kind]);
  }
}
function queueUnit(kind){
  if(game.result || game.paused || $('guide').open) return;
  const spec=types[kind];
  const camp=trainingCamp(kind);
  if(!camp){notice('محتاج '+labels[spec.producer]+' جاهز للتدريب.');return;}
  const blocker=trainBlocker(kind);
  if(blocker){notice(blocker+'.');return;}
  if(game.queue.length>=8){notice('طوابير التدريب مليانة.');return;}
  if(populationUsed()+game.queue.length>=populationLimit()){notice('وصلت لسعة السكان. أسّس مدينة عشان تزودها.');return;}
  if(Object.entries(spec.cost).some(([key,n])=>game.stock[key]<n)){notice('الموارد لسه مش كفاية.');return;}
  for(const [key,n] of Object.entries(spec.cost)) game.stock[key]-=n;
  game.queue.push({kind,camp,left:spec.time,resource:kind==='worker'?chooseWorkerJob():null});
  updateUI();
}
function closestEnemy(source,range,includeBuildings=true){
  let nearest=null;
  for(const enemy of includeBuildings ? [...game.units,...game.buildings] : game.units){
    if(enemy.hp<=0 || enemy.delivered || enemy.team===source.team) continue;
    const d=distance(source,enemy)-enemy.radius;
    if(d<range){nearest=enemy;range=d;}
  }
  return nearest;
}
function strike(source,target,damage,ranged){
  const wasAlive=target.hp>0;
  source.attackAt=game.time;
  // A shot gives its shooter away, even from beyond the enemy's sight.
  if(game.free&&source.team===0) source.sighted={x:source.x,y:source.y,at:game.time};
  const direction=Math.sign(target.x-source.x);
  if(direction) source.facing=direction;
  target.hitDirection=direction || 1;
  const reduction=target.team===0 && target.unit && target.kind!=='worker' && game.upgrades.armor ? 2 : 0;
  if(target.team===0 && !target.unit && game.upgrades.walls && ['keep','tower','hall','town'].includes(target.kind)) damage*=.75;
  target.hp=Math.max(0,target.hp-Math.max(1,Math.round(damage-reduction)));
  target.hit=.22;
  if(wasAlive && target.hp===0) game.wrecks.push({x:target.x,y:target.y,kind:target.kind,team:target.team,unit:target.unit,time:target.unit?1.4:3.2});
  const heavy=source.kind==='catapult';
  if(gameAudio.sfx(heavy?'boulder':ranged?'arrow':'clash',heavy||!ranged?target:source)) combatHeat=Math.min(1,combatHeat+.05);
  if(wasAlive && target.hp===0) gameAudio.sfx(target.unit?'fall':'collapse',target);
  if(ranged) game.shots.push({x:source.x,y:source.y-(source.unit?13:52),tx:target.x,ty:target.y-(target.unit?10:15),time:heavy?.42:.24,length:heavy?.42:.24,heavy});
  game.impacts.push({x:target.x,y:target.y-(target.unit?9:13),time:.35,delay:ranged?(heavy?.36:.21):0,heavy});
}
function leaderNear(unit){
  return game.units.some(u=>u.kind==='leader'&&u.team===unit.team&&u.hp>0&&distance(u,unit)<=leaderAura.radius);
}
function leaderCount(team){
  const queued=team===0?game.queue.filter(job=>job.kind==='leader').length:game.free?.recruits.filter(job=>job.kind==='leader').length||0;
  return game.units.filter(u=>u.kind==='leader'&&u.team===team&&u.hp>0).length+queued;
}
function trainBlocker(kind){
  if(types[kind].age>game.age) return 'متاح في '+ages[types[kind].age].name;
  if(kind==='leader'&&leaderCount(0)) return 'عندك قائد بالفعل';
  return '';
}
function engage(unit,target,dt){
  const spec=types[unit.kind];
  if(distance(unit,target)>spec.range+target.radius){move(unit,target,dt,spec.range+target.radius-2);return;}
  if(unit.cooldown<=0){
    let damage=target.unit?spec.damage:spec.buildingDamage??spec.damage;
    if(target.unit&&unit.team===0&&game.upgrades.weapons&&isSoldier(unit)) damage+=3;
    if(unit.kind!=='leader'&&isSoldier(unit)&&leaderNear(unit)) damage*=1+leaderAura.bonus;
    strike(unit,target,damage,unit.kind==='chariot'||unit.kind==='catapult');
    unit.cooldown=spec.interval??.95;
  }
}
function gather(unit,command,dt){
  const {node}=command;
  const lostSite=node.building && node.building.hp<=0;
  if(lostSite && !command.returning){
    unit.command=null;
    harvest(unit,node);
    return;
  }
  if(command.returning){
    if(!command.dropoff || !readyCamp(command.dropoff)) command.dropoff=nearestCity(unit);
    const city=command.dropoff;
    if(!city) return;
    if(move(unit,city,dt,city.radius+3)){
      const delivered=Math.round(command.load);
      const stock=unit.team===1&&game.free?game.free.enemyStock:game.stock;
      stock[node.kind]+=delivered+(unit.team===1&&node.kind==='food'?civBonus('farm',1):0);
      if(unit.team===0) gameAudio.sfx('deposit',unit);
      if(unit.team===0) game.scenario.delivered[node.kind]+=delivered;
      command.load=0;command.returning=false;command.dropoff=null;
      if(unit.orders?.length){unit.command=null;return;}
      if(lostSite){unit.command=null;harvest(unit,node);}
      game.sparks.push({x:city.x,y:city.y-32,time:.6,color:'#f3db92'});
    }
  }else if(move(unit,node,dt,23)){
    unit.workPose=unit.profession||'farmer';
    const capacity=unit.team===0&&game.upgrades.storage?24:18;
    command.load=Math.min(capacity,command.load+dt*6);
    command.returning=command.load>=capacity;
  }
}
function updateBridge(dt){
  const bridge=game.bridge;
  const present=[false,false];
  for(const unit of game.units){
    if(unit.hp>0 && isSoldier(unit) && unit.kind!=='scout' && distance(unit,bridgePoint)<=captureRadius) present[unit.team]=true;
  }
  bridge.contested=present[0] && present[1];
  const team=bridge.contested?null:present[0]?0:present[1]?1:null;
  if(team===null || team===bridge.owner){
    bridge.challenger=null;
    bridge.progress=0;
  }else{
    if(bridge.challenger!==team) bridge.progress=0;
    bridge.challenger=team;
    bridge.progress+=dt;
    if(bridge.progress>=captureSeconds){
      bridge.owner=team;
        if(team===0) game.scenario.capturedBridge=true;
      bridge.challenger=null;
      bridge.progress=0;
      bridge.income=0;
      notice(team===0?'الراية الزرقا سيطرت على المعبر.':'الراية الحمرا سيطرت على المعبر.');
    }
  }
  if(bridge.owner===0 && !bridge.contested && bridge.challenger===null){
    bridge.income+=dt;
    if(bridge.income>=bridgeIncomeSeconds){
      bridge.income-=bridgeIncomeSeconds;
      game.stock.gold+=12;
      game.sparks.push({...bridgePoint,time:.65,color:'#ffde8a'});
    }
  }
}
function repairNearby(worker,dt){
  let target=null;
  let nearest=Infinity;
  for(const b of game.buildings){
    if(b.team!==worker.team || b.hp<=0 || b.hp>=b.max || b.progress<1 || b.repairing) continue;
    const d=distance(worker,b);
    if(d<=b.radius+20 && d<nearest){
      nearest=d;
      target=b;
    }
  }
  if(!target) return false;
  target.repairing=true;
  worker.repairing=true;
  worker.workPose='hammer';
  target.hp=Math.min(target.max,target.hp+9*dt);
  return true;
}
function advanceScenario(){
  const state=game.scenario;
  const steps=campaign[game.chapter].steps;
  const previous=state.step;
  while(state.step<steps.length && steps[state.step].goal()) state.step++;
  const combatStep=game.chapter===1?2:3;
  if(previous<combatStep && state.step>=combatStep) game.nextRaid=Math.min(game.nextRaid,game.time+(game.chapter===1?18:64));
  if(state.step!==previous && state.step<steps.length) notice('المهمة اللي جاية · '+steps[state.step].title);
}
function tendConvoy(unit,dt){
  if(game.scenario.step<2){unit.escortStatus='مستنية فتح المعبر';return;}
  const guarded=game.units.some(soldier=>soldier.team===0 && soldier.hp>0 && isSoldier(soldier) && distance(unit,soldier)<=124);
  const danger=closestEnemy(unit,58,false);
  if(danger || !guarded){
    unit.escortStatus=danger?'واقفة بسبب اقتراب العدو':'مستنية الحراسة';
    return;
  }
  unit.escortStatus='في الطريق للمخيم';
  const target=convoyRoute[unit.waypoint];
  if(move(unit,target,dt,8)){
    unit.waypoint++;
    if(unit.waypoint===convoyRoute.length){
      unit.delivered=true;
      game.escort.delivered++;
      game.sparks.push({...convoyCamp,time:.65,color:'#ffe398'});
      notice('عربة مؤن وصلت المخيم.');
    }
  }
}
// Fights the player can hear raise the music; it settles again over a few seconds.
let combatHeat=0,gatesCheck={at:-1,value:false};
// Three or more enemy soldiers near the player's buildings switch the music to tension. Checked once a second.
function enemyAtGates(){
  if(game.time-gatesCheck.at<1)return gatesCheck.value;
  const mine=game.buildings.filter(b=>b.team===0&&b.hp>0);
  const near=game.units.filter(u=>u.team===1&&u.hp>0&&isSoldier(u)&&mine.some(b=>distance(u,b)<260)).length;
  gatesCheck={at:game.time,value:near>=3};
  return gatesCheck.value;
}
function tick(dt){
  game.time+=dt;
  combatHeat*=Math.exp(-dt/6);
  if(!game.result) gameAudio.setMood('battle',combatHeat,enemyAtGates());
  tickResearch(dt);
  if(game.free){tickFree(dt);completeFreeTraining(dt);}
  const activeCamps=new Set();
  const pending=[];
  let cancelled=false;
  for(const job of game.queue){
    const producer=job.camp;
    if(!readyCamp(producer)){
      for(const [key,n] of Object.entries(types[job.kind].cost)) game.stock[key]+=n;
      cancelled=true;
      continue;
    }
    if(activeCamps.has(producer)){
      pending.push(job);
      continue;
    }
    activeCamps.add(producer);
    job.left-=dt*(game.age>=4?1.18:1);
    if(job.left>0){
      pending.push(job);
      continue;
    }
    const spot={x:Math.min(producer.x<614||game.terrain?(game.terrain?WIDTH-20:608):1260,producer.x+26+random()*18),y:Math.min(665,producer.y+33+random()*15)};
    const ground=snapToGround(spot);
    const recruit=spawn(job.kind,0,ground.x,ground.y);
    game.scenario.trained[job.kind]=(game.scenario.trained[job.kind]||0)+1;
    gameAudio.sfx('trained',recruit);
    if(job.resource) startWorkerJob(recruit,job.resource);
    else if(producer.rally) recruit.command={action:'move',target:{...producer.rally}};
  }
  game.queue=pending;
  if(cancelled) notice('اتلغى تدريب المعسكر اللي اتدمّر والموارد رجعت.');
  if(!game.free&&game.time>=game.nextSpawn){
    game.nextSpawn=game.time+(game.bridge.owner===1 && !game.bridge.contested && game.bridge.challenger===null?17:24);
    const enemyLimit=game.chapter===1?(game.scenario.step<2?5:8):game.scenario.step<3?5:game.scenario.step<5?7:10;
    if(game.units.filter(u=>u.team===1 && u.hp>0).length<enemyLimit){
      const options=['guard','guard','rider','chariot',...(game.scenario.step>=5?['catapult']:[])].filter(kind=>building(1,types[kind].producer));
      if(options.length){
        const kind=options[Math.floor(random()*options.length)];
        const camp=building(1,types[kind].producer);
        spawn(kind,1,camp.x-24,camp.y+30);
      }
    }
  }
  if((game.free||game.scenario.step>=(game.chapter===1?1:2)) && game.time>=game.nextProbe){
    game.nextProbe=game.time+50;
    if(game.bridge.owner!==1){
      const patrol=game.units.filter(u=>u.team===1 && u.hp>0 && !u.raiding && !u.command).slice(0,2);
      const [a,b]=game.terrain?game.terrain.anchors:[];
      const probe=game.terrain?snapToGround({x:(a.x+b.x)/2,y:(a.y+b.y)/2}):{x:696,y:CROSSING};
      patrol.forEach((unit,i)=>{unit.command={action:'advance',target:{x:probe.x+i*12,y:probe.y+i*16}};});
    }
  }
  if(!game.free&&game.time>=game.nextRaid){
    game.nextRaid=game.time+(game.chapter===1?40:72);
    const convoy=game.chapter===1 && game.units.find(u=>u.kind==='convoy'&&u.hp>0&&!u.delivered);
    const target=convoy || building(0,'keep');
    gameAudio.sfx('alarm');
    const raiders=game.units.filter(u=>u.team===1&&u.hp>0&&!u.raiding && isSoldier(u)).slice(0,game.scenario.step>=5?4:3);
    raiders.forEach(u=>{u.raiding=true;u.command={action:'attack',target};});
    if(raiders.length) notice(convoy?'قوات الراية الحمرا بتطارد القافلة!':'قوات الراية الحمرا بتتحرك ناحية المعبر!');
  }
  for(const b of game.buildings) b.repairing=false;
  for(const unit of game.units){
    unit.repairing=false;
    if(unit.hp<=0) continue;
    unit.moving=false;unit.workPose=null;unit.hit=Math.max(0,unit.hit-dt);unit.cooldown-=dt;
    if(unit.kind==='convoy'){tendConvoy(unit,dt);continue;}
    if(!unit.command&&unit.orders?.length){
      const queued=unit.orders.shift();
      if(queued.action==='gatherOrder') harvest(unit,queued.node);
      else unit.command=queued;
    }
    const command=unit.command;
    if(command?.action==='build'){
      const site=command.target;
      if(site.hp<=0 || site.progress>=1){
        if(unit.work) harvest(unit,unit.work);
        else unit.command=null;
      }
      else if(move(unit,buildSpot(unit,site),dt,site.kind==='bridge'?16:site.radius+5)){
        unit.workPose='hammer';
        if(unit.team===0&&game.time>=(unit.knockAt||0)){unit.knockAt=game.time+.55+Math.random()*.3;gameAudio.sfx('hammer',unit);}
        const speed=unit.team===0?1+civBonus('construction')+(game.age>=5?.2:0):1+civBonus('construction',1);
        const gain=Math.min(1-site.progress,dt*speed/structures[site.kind].time);
        site.progress+=gain;
        site.hp=Math.min(site.max,site.hp+gain*site.max*.6);
        if(site.progress>=.999999){
          site.progress=1;
          if(site.kind==='bridge') finishBridge(site);
          if(unit.team===0) game.scenario.built[site.kind]=(game.scenario.built[site.kind]||0)+1;
          site.cooldown=site.kind==='farm'?8:0;
          if(unit.work) harvest(unit,unit.work);
          else unit.command=null;
          if(unit.team===0){notice(labels[site.kind]+' جاهز.');gameAudio.sfx('built',site);}
        }
      }
      continue;
    }
    if(unit.kind==='worker' && unit.team===0 && command?.action!=='move' && command?.action!=='attack' && repairNearby(unit,dt)) continue;
    if(command?.action==='waitForWork') continue;
    if(command?.action==='harvest'){gather(unit,command,dt);continue;}
    if(command?.action==='move'){if(move(unit,command.target,dt,3)) unit.command=null;continue;}
    if(command?.action==='patrol'){
      if(move(unit,command.waypoints[command.next],dt,4)) command.next=1-command.next;
      continue;
    }
    if(command?.action==='advance'){
      const threat=unit.kind==='scout'?null:closestEnemy(unit,Math.max(82,types[unit.kind].range));
      if(threat) engage(unit,threat,dt);
      else if(move(unit,command.target,dt,3)) unit.command=null;
      continue;
    }
    if((unit.kind==='worker'||unit.kind==='scout') && !command) continue;
    const nearby=closestEnemy(unit,unit.raiding?95+(unit.team===1?civBonus('vision',1)/2:0):64);
    let intended=command?.target?.hp>0 && !command.target.delivered?command.target:null;
    if(intended && unit.team===0 && command.action==='attack'){
      if(isVisible(intended)) command.lastSeen={x:intended.x,y:intended.y};
      else{
        const target=command.lastSeen;
        unit.command=target?{action:unit.kind==='worker'?'move':'advance',target}:null;
        intended=null;
      }
    }
    if(intended && unit.team===1 && game.free && command.action==='attack' && !enemySees(intended)){
      // Out of sight: go to where the target was last seen, fighting whatever is met on the way.
      const spot=intended.sighted;
      if(nearby) engage(unit,nearby,dt);
      else if(!spot || move(unit,spot,dt,3)) unit.command=null;
      continue;
    }
    const screening=intended && !intended.unit ? closestEnemy(unit,58,false) : null;
    const target=screening || (unit.raiding && nearby ? nearby : intended || nearby);
    if(target) engage(unit,target,dt);
    else if(command && unit.command===command) unit.command=null;
  }
  for(let i=0;i<game.units.length;i++){
    const a=game.units[i];
    if(a.hp<=0 || (!game.terrain&&a.x>610&&a.x<670)) continue;
    for(let j=i+1;j<game.units.length;j++){
      const b=game.units[j];
      if(b.hp<=0||a.team!==b.team||(!game.terrain&&b.x>610&&b.x<670)) continue;
      const d=distance(a,b);
      if(d>=12) continue;
      const push=(12-d)*dt*3, dx=d?(a.x-b.x)/d:1,dy=d?(a.y-b.y)/d:0;
      for(const [u,sign] of [[a,1],[b,-1]]){
        if(game.terrain){
          const next={x:clamp(u.x+dx*push*sign,15,WIDTH-15),y:clamp(u.y+dy*push*sign,35,673)};
          if(walkableAt(next)){u.x=next.x;u.y=next.y;}
          continue;
        }
        u.x=clamp(u.x+dx*push*sign,u.x<614?15:668,u.x<614?612:1265);
        u.y=clamp(u.y+dy*push*sign,35,673);
      }
    }
  }
  for(const b of game.buildings){
    if(b.hp<=0) continue;
    b.hit=Math.max(0,b.hit-dt); b.cooldown-=dt;
    if(b.progress<1) continue;
    if(b.kind==='farm' && b.cooldown<=0){
      game.stock.food+=8+civBonus('farm');
      b.cooldown=8;
      game.sparks.push({x:b.x,y:b.y,time:.55,color:'#f3db92'});
    }
    if((b.kind==='keep' || b.kind==='tower') && b.cooldown<=0){
      const target=closestEnemy(b,b.kind==="tower"?153:132,false);
      if(target){strike(b,target,14+(b.kind==='tower'?civBonus('tower',b.team):0),true);b.cooldown=1.4;}
    }
  }
  assignWaitingWorkers();
  if(game.terrain) tickTerrain(); else updateBridge(dt);
  if(game.time>=game.visibility.next) refreshVisibility();
  if(!game.free) advanceScenario();
  game.scenario.losses+=game.units.filter(u=>u.team===0 && u.hp<=0 && u.kind!=='convoy').length;
  game.escort.lost+=game.units.filter(u=>u.kind==='convoy' && u.hp<=0).length;
  game.units=game.units.filter(u=>u.hp>0 && !u.delivered);
  selection=selection.filter(u=>u.hp>0);
  for(const key of ['shots','sparks','wrecks']) game[key]=game[key].filter(effect=>(effect.time-=dt)>0);
  game.impacts=game.impacts.filter(effect=>{
    if(effect.delay>0){
      effect.delay-=dt;
      return true;
    }
    effect.time-=dt;
    return effect.time>0;
  });
  const escortMission=game.chapter===1;
  // Losing the keep ends the match in every free mode; trade and project add a second way to win.
  const keepFell=!building(0,'keep'),enemyKeepFell=!building(1,'keep');
  let goalMet=false,enemyGoalMet=false;
  if(game.free?.config.win==='trade'){
    goalMet=game.free.playerTrade>=72;
    enemyGoalMet=game.free.enemyTrade>=72;
  }else if(game.free?.config.win==='project'){
    goalMet=game.buildings.some(b=>b.team===0&&b.kind==='project'&&readyCamp(b));
    enemyGoalMet=game.buildings.some(b=>b.team===1&&b.kind==='project'&&readyCamp(b));
  }
  const won=escortMission?game.escort.delivered>=2:enemyKeepFell||goalMet;
  const lost=keepFell||enemyGoalMet||(escortMission&&game.escort.lost>=2);
  if(won||lost){
    game.result=won&&lost?'تعادل':won?'انتصار الراية الزرقا':'سقوط الراية الزرقا';
    if(won&&!lost) gameAudio.setMood('victory');
    else{gameAudio.sfx('defeat');gameAudio.setMood('menu');}
    const recruits=Object.values(game.scenario.trained).reduce((sum,count)=>sum+count,0);
    $('report-title').textContent=game.result;
    if(won && !lost && !game.free && game.chapter===0){
      unlockedChapter=1;
      try{localStorage.setItem('rise-of-powers-campaign','1');}catch{}
    }
    $('next-mission').hidden=!(won && !lost && !game.free && game.chapter===0);
    $('report-note').textContent=game.free?[keepFell&&'مقرّك وقع.',enemyKeepFell&&'مقر الخصم وقع.',goalMet&&freeRuleNames[game.free.config.win]+' · حققت الشرط.',enemyGoalMet&&freeRuleNames[game.free.config.win]+' · الخصم حقق الشرط.'].filter(Boolean).join(' '):escortMission
      ?(won&&!lost?'المؤن وصلت للمخيم والقافلة خلّصت مهمتها.':'القافلة ماقدرتش تكمّل مهمتها.')
      :(won&&lost?'الحصنين وقعوا في نفس المعركة.':won?'حصن الراية الحمرا وقع. فصل طريق القافلة اتفتح.':'حصن الراية الزرقا وقع، ومعركة معبر السرو خلصت.');
    $('report-missions').textContent=game.free?'مواجهة تخيّلية':game.scenario.step+' / '+campaign[game.chapter].steps.length;
    $('report-time').textContent=matchTime();
    $('report-trained').textContent=recruits;
    $('report-losses').textContent=game.scenario.losses;
    $('report').hidden=false;
    $('replay').focus?.();
    updateUI();
  }
}
function ellipse(c,x,y,rx,ry,fill){
  c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();
}
function poly(c,points,fill,stroke){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function line(c,points,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
}
function tree(c,x,y,s,tone=0){
  const palettes=[
    ['#172e23','#254a32','#3b6240','#5f814d','#9ba363'],
    ['#17352d','#285649','#417564','#65917a','#a5b397'],
    ['#333b22','#52623a','#738548','#9aa258','#c0bd7a']
  ];
  const palette=palettes[tone];
  ellipse(c,x+8*s,y+3*s,20*s,7*s,'#18281b4f');
  ellipse(c,x+2*s,y,9*s,4*s,'#1b2b20a0');
  line(c,[[x,y],[x+1*s,y-25*s]],'#59432e',4*s);
  line(c,[[x-1*s,y-2*s],[x,y-19*s]],'#a0794c',1.25*s);
  if(tone===1 || tone===2){
    for(const [dx,dy,w,h,index] of [[8,26,13,12,0],[-9,24,12,11,1],[1,18,14,11,1],[2,32,15,13,2],[-6,34,12,12,2],[-5,38,10,8,3],[7,30,10,9,2],[-8,35,6,5,4]]){
      ellipse(c,x+dx*s,y-dy*s,w*s,h*s,palette[index]);
    }
    for(const [dx,dy,r] of [[-4,41,3],[4,37,3],[-13,31,2],[-7,32,3],[2,43,2],[10,31,3]]){
      ellipse(c,x+dx*s,y-dy*s,r*s,1.4*s,'#f0dca743');
    }
    return;
  }
  for(const [dy,w,h] of [[10,16,25],[17,14,25],[24,11,24],[31,8,21]]){
    const crown=[[x-w*s,y-dy*s],[x-(w*.65)*s,y-(dy+6)*s],[x,y-(dy+h)*s],[x+(w*.54)*s,y-(dy+7)*s],[x+w*s,y-dy*s],[x+3*s,y-(dy-4)*s]];
    poly(c,crown,palette[0]);
    poly(c,[crown[0],crown[1],crown[2],[x+2*s,y-(dy-2)*s]],palette[2]);
    poly(c,[crown[0],crown[1],crown[2],[x-4*s,y-(dy-1)*s]],palette[1]);
    line(c,[[x-w*.68*s,y-(dy+1)*s],[x-3*s,y-(dy+h*.61)*s]],palette[3],1.15*s);
  }
}
const fogCanvas=document.createElement('canvas');
fogCanvas.width=fogWidth;fogCanvas.height=fogHeight;
const fogContext=fogCanvas.getContext('2d');
const fogPixels=fogContext.createImageData(fogWidth,fogHeight);
function paintFogTexture(){
  for(let i=0;i<game.visibility.seen.length;i++){
    fogPixels.data[i*4]=12;
    fogPixels.data[i*4+1]=23;
    fogPixels.data[i*4+2]=20;
    fogPixels.data[i*4+3]=game.visibility.visible[i]?0:game.visibility.seen[i]?105:200;
  }
  fogContext.putImageData(fogPixels,0,0);
}
const ground=document.createElement('canvas');ground.width=WIDTH;ground.height=HEIGHT;
const g=ground.getContext('2d');
const bank=(y,side)=>640+side*35+Math.sin(y*.014)*5+Math.sin(y*.044)*2;
const waterStreaks=[];
function terrainNoise(x,y){
  let hash=Math.imul(x,374761393)+Math.imul(y,668265263);
  hash=Math.imul(hash^(hash>>>13),1274126177);
  return ((hash^(hash>>>16))>>>0)/4294967295;
}
function terrainSample(x,y,scale){
  x/=scale;y/=scale;
  const ix=Math.floor(x),iy=Math.floor(y);
  let fx=x-ix,fy=y-iy;
  fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
  const a=terrainNoise(ix,iy)*(1-fx)+terrainNoise(ix+1,iy)*fx;
  const b=terrainNoise(ix,iy+1)*(1-fx)+terrainNoise(ix+1,iy+1)*fx;
  return a*(1-fy)+b*fy;
}
function landscape(){
  const texture=g.createImageData(WIDTH,HEIGHT);
  for(let y=0;y<HEIGHT;y++){
    const left=bank(y,-1),right=bank(y,1);
    for(let x=0;x<WIDTH;x++){
      const i=(y*WIDTH+x)*4;
      const broad=terrainSample(x,y*1.3,91)-.5;
      const patch=terrainSample(x+251,y+72,25)-.5;
      const fine=terrainSample(x+11,y,6)-.5;
      const grain=(terrainNoise(x,y)-.5)*10;
      const sunlight=Math.max(0,1-Math.hypot((x-574)/730,(y-257)/550));
      const d=Math.min(Math.abs(x-left),Math.abs(x-right));
      const loam=Math.max(0,1-d/35)*9;
      const tone=broad*53+patch*27+fine*10+grain+sunlight*15;
      texture.data[i]=84+tone+loam*1.8;
      texture.data[i+1]=106+tone+loam*.7;
      texture.data[i+2]=68+tone*.73-loam*.2;
      texture.data[i+3]=255;
    }
  }
  g.putImageData(texture,0,0);

  // Ground cover is painted once. The marker and unit layers stay sharp on top.
  for(let i=0;i<1800;i++){
    const x=random()*WIDTH,y=random()*HEIGHT;
    if(x>bank(y,-1)-14 && x<bank(y,1)+14) continue;
    const s=.5+random()*1.1;
    const shade=['#304c31a0','#6c8147a0','#d3bd7075','#8d986c85'][i%4];
    line(g,[[x-3*s,y],[x-2*s,y-4*s],[x,y],[x+2*s,y-5*s],[x+3*s,y-1]],shade,.65);
    if(i%21===0) ellipse(g,x+1,y-3,1.4,1.1,['#edc383','#d4ce91','#bba3ac'][i%3]);
  }
  const roads=[
    [[-25,149],[79,158],[148,197],[250,243],[355,272],[461,323],[563,349],[705,348],[813,394],[914,413],[997,439],[1077,482],[1183,548],[1300,572]],
    [[256,239],[229,302],[238,365],[257,412],[328,454]],
    [[1080,482],[1022,523],[1006,574],[1037,694]]
  ];
  for(const [index,road] of roads.entries()){
    line(g,road,'#444d2f80',30-index*4);
    line(g,road,'#96835b',24-index*4);
    line(g,road,'#b7a173',18-index*3);
    line(g,road,'#d8bc832d',11-index*2);
    for(let j=1;j<road.length;j++){
      const [ax,ay]=road[j-1],[bx,by]=road[j];
      const length=Math.hypot(bx-ax,by-ay);
      for(let t=0;t<length;t+=3){
        const side=(random()-.5)*19;
        const x=ax+(bx-ax)*t/length+(ay-by)*side/length;
        const y=ay+(by-ay)*t/length+(bx-ax)*side/length;
        ellipse(g,x,y,.7+random()*1.4,.4+random()*.8,j%2?'#675d414d':'#e8cfa977');
      }
    }
  }
  const fordShade=g.createLinearGradient(590,0,690,0);
  fordShade.addColorStop(0,'#64a096');fordShade.addColorStop(.24,'#397a80');
  fordShade.addColorStop(.53,'#204e63');fordShade.addColorStop(.78,'#326e78');fordShade.addColorStop(1,'#72a79e');
  function strip(extra,fill,dy=0){
    const left=[],right=[];
    for(let y=-12;y<=HEIGHT+12;y+=4){
      left.push([bank(y,-1)-extra,y+dy]);right.unshift([bank(y,1)+extra,y+dy]);
    }
    poly(g,left.concat(right),fill);
  }
  strip(11,'#393f2b66');strip(7,'#96845f');strip(4,'#c2a77d');strip(1,fordShade);
  for(const side of [-1,1]){
    for(let i=0;i<480;i++){
      const y=random()*HEIGHT,x=bank(y,side)+side*(random()*10-3);
      if(Math.abs(y-CROSSING)<20) continue;
      const shade=['#d2bb8a','#655e47','#8f8c65','#cadcc894'][i%4];
      ellipse(g,x,y,.5+random()*2.1,.45+random()*1.1,shade);
      if(i%15===0) line(g,[[x,y+2],[x+side*3,y-7],[x+side*6,y-12]],'#606f48',1.4);
    }
  }
  for(let i=0;i<420;i++){
    const y=random()*HEIGHT,x=bank(y,-1)+3+random()*59;
    const length=2+random()*11;
    line(g,[[x,y],[x+length*.4,y+1],[x+length,y]],i%2?'#c9ebd236':'#173d5857',.7);
  }
  for(let i=0;i<68;i++) waterStreaks.push([random(),random()*HEIGHT,2+random()*8,.1+random()*.35]);
  // The stone crossing has piers, an exposed side wall and individual paving slabs.
  for(const x of [601,629,657,682]){
    ellipse(g,x+1,CROSSING+19,12,12,'#20344480');
    poly(g,[[x-5,CROSSING+6],[x+6,CROSSING+6],[x+8,CROSSING+25],[x-5,CROSSING+27]],'#676b60','#3b4945');
    line(g,[[x-4,CROSSING+13],[x+6,CROSSING+14]],'#a09e82',1);
  }
  poly(g,[[585,329],[695,329],[704,362],[590,362]],'#a99976','#484b3c');
  poly(g,[[590,362],[704,362],[704,369],[591,369]],'#6e6653','#3d493e');
  for(let row=0;row<3;row++){
    for(let i=0;i<13;i++){
      const x=587+i*8+row*1.8,y=332+row*9;
      poly(g,[[x,y],[x+7,y],[x+9,y+8],[x+2,y+8]],['#c1ad85','#aa9875','#baa784','#8c856d'][(i+row*3)%4],'#81755b');
    }
  }
  for(const [x1,y,x2] of [[584,329,697],[589,360,702]]){
    line(g,[[x1,y],[x2,y]],'#4d4a3c',5);
    line(g,[[x1,y-2],[x2,y-2]],'#dbcb9c',2.4);
    for(let x=x1;x<x2;x+=18) line(g,[[x,y-5],[x,y+4]],'#8f8269',2);
  }
  const forest=[];
  for(const [cx,cy,rx,ry,n] of [[55,349,67,100,58],[337,64,115,52,64],[530,618,90,61,57],[793,96,90,60,58],[1191,275,88,83,68],[1217,635,76,51,51],[92,611,110,67,66],[724,620,34,56,23]]){
    ellipse(g,cx+12,cy+6,rx*.79,ry*.75,'#273d2b60');
    for(let i=0;i<n;i++){
      const a=random()*Math.PI*2,r=Math.sqrt(random());
      forest.push([cx+Math.cos(a)*r*rx,cy+Math.sin(a)*r*ry,.48+random()*.72,Math.floor(random()*3)]);
    }
  }
  forest.sort((a,b)=>a[1]-b[1]).forEach(args=>tree(g,...args));
  for(const [x,y] of [[299,197],[216,205],[302,304],[1084,438],[1174,550],[1114,566]]){
    ellipse(g,x+4,y+14,22,9,'#3b392f58');
    cottage(g,x,y+13,.54,'#8b5948','#d2b98a');
  }
}
const atmosphere=document.createElement('canvas');
atmosphere.width=WIDTH;atmosphere.height=HEIGHT;
function paintAtmosphere(){
  const c=atmosphere.getContext('2d');
  const light=c.createRadialGradient(570,190,35,570,190,580);
  light.addColorStop(0,'#ffdf9128');light.addColorStop(.62,'#ffe5b60b');light.addColorStop(1,'#cdcba000');
  c.fillStyle=light;c.fillRect(0,0,WIDTH,HEIGHT);
  const edge=c.createRadialGradient(640,320,265,640,320,760);
  edge.addColorStop(0,'#111c1700');edge.addColorStop(.71,'#141f1910');edge.addColorStop(1,'#0b181b73');
  c.fillStyle=edge;c.fillRect(0,0,WIDTH,HEIGHT);
}
function drawWater(){

  for(const [fraction,start,length,opacity] of waterStreaks){
    const y=(start+(reducedMotion?0:game.time*13))%HEIGHT;
    if(Math.abs(y-CROSSING)<24) continue;
    const left=bank(y,-1),right=bank(y,1);
    const x=left+3+fraction*(right-left-14);
    const width=Math.min(length,right-x-1);
    line(ctx,[[x,y],[x+width*.5,y+1],[x+width,y+.1]],'rgba(182,231,215,'+opacity+')',.85);
  }
}
function cottage(c,x,y,s,roof,wall){
  const p=coords=>coords.map(([a,b])=>[x+a*s,y+b*s]);
  poly(c,p([[-32,-6],[4,9],[35,-4],[0,-18]]),'#6b654e','#483f32');
  poly(c,p([[-31,-8],[4,6],[35,-7],[0,-21]]),'#ada282','#6d634d');
  poly(c,p([[-26,-8],[5,3],[5,-22],[-26,-32]]),wall,'#554533');
  poly(c,p([[5,3],[28,-7],[28,-29],[5,-22]]),'#917b5d','#4d4735');
  for(const y of [-10,-15,-20,-25]){
    line(c,p([[-25,y-7],[4,y+3],[27,y-7]]),'#60543b42',.75*s);
  }
  for(const x of [-24,-15,-3,4]) line(c,p([[x,-9+(x+24)*.31],[x,-30+(x+24)*.32]]),'#705137',1.55*s);
  poly(c,p([[-30,-31],[-15,-51],[19,-40],[6,-20]]),roof,'#393c34');
  poly(c,p([[6,-20],[19,-40],[33,-28]]),'#514b40','#332e25');
  for(let i=1;i<7;i++){
    const k=i/7;
    line(c,p([[-30+15*k,-31-20*k],[6+13*k,-20-20*k]]),'#211e225c',.85*s);
    for(let j=1;j<8;j++){
      const tile=(j+(i%2)*.4)/8;
      const tx=-30+15*k+(36-2*k)*tile,ty=-31-20*k+11*tile;
      line(c,p([[tx,ty],[tx-1.5,ty+2.2]]),'#e9cdb24f',.65*s);
    }
  }
  line(c,p([[-15,-51],[19,-40]]),'#dec3a9ba',1.85*s);
  line(c,p([[-30,-31],[6,-20],[33,-28]]),'#352e28',2*s);
  poly(c,p([[-21,-13],[-14,-11],[-14,-20],[-21,-22]]),'#473b2d');
  poly(c,p([[-20,-15],[-15,-13],[-15,-19],[-20,-20]]),'#f0c97d');
  poly(c,p([[-8,-1],[-.2,2],[-.2,-13],[-4,-17],[-8,-16]]),'#3d3226');
  line(c,p([[-4,0],[-4,-14]]),'#856146',1*s);
  poly(c,p([[12,-11],[19,-14],[19,-21],[12,-18]]),'#41382b');
  line(c,p([[15,-14],[15,-19]]),'#ebc77f',1.8*s);
}
function tower(c,x,y,s,accent){
  const p=coords=>coords.map(([a,b])=>[x+a*s,y+b*s]);
  poly(c,p([[-16,0],[4,8],[19,1],[0,-8]]),'#665e4d','#524c3e');
  poly(c,p([[-14,0],[4,6],[4,-40],[-14,-46]]),'#c8b491','#655a46');
  poly(c,p([[4,6],[16,-1],[16,-46],[4,-40]]),'#8e826b','#574f40');
  for(let course=0;course<7;course++){
    const z=-4-course*5.4;
    line(c,p([[-13,z-2],[4,z+3],[15,z-3]]),'#655b4b6c',.65*s);
    for(let j=0;j<3;j++){
      const a=-12+j*5+course%2*2;
      line(c,p([[a,z+(a+5)*.25],[a,z+(a+5)*.25-4.7]]),'#665c4b40',.65*s);
    }
  }
  poly(c,p([[-16,-44],[4,-38],[18,-45],[-2,-52]]),'#635b4d','#4e4538');
  for(const [a,b] of [[-15,-48],[-7,-45],[2,-42],[13,-47]]){
    poly(c,p([[a,b],[a+6,b+1],[a+6,b-6],[a,b-7]]),'#d8c6a5','#786b54');
    line(c,p([[a+.8,b-6],[a+5,b-5]]),'#f3dfae',.7*s);
  }
  poly(c,p([[-9,-23],[-6,-23],[-6,-32],[-7.5,-35],[-9,-33]]),'#413930');
  line(c,p([[-8,-25],[-8,-31]]),'#fbe0aa',.7*s);
  if(accent){
    line(c,p([[0,-47],[0,-70]]),'#40362c',1.8*s);
    featureFlag(c,x+s,y-69*s,s,accent);
  }
}
function featureFlag(c,x,y,s,accent){
  const wave=reducedMotion?0:Math.sin(game.time*2.6+x*.08)*2.1*s;
  poly(c,[[x,y],[x+19*s,y+3*s+wave],[x+14*s,y+9*s+wave],[x+19*s,y+15*s+wave],[x,y+12*s]],accent,'#3a3932');
  line(c,[[x+2*s,y+2.7*s],[x+14*s,y+5*s+wave]],'#ffffce9f',.8*s);
  poly(c,[[x+6*s,y+4*s],[x+9*s,y+7*s],[x+6*s,y+10*s],[x+3*s,y+7*s]],'#292e38a8');
}
function fortWall(c,x,y,direction){
  const q=(x1,y1)=>[x+x1,y+y1*direction];
  poly(c,[q(0,0),q(39,5),q(39,-17),q(0,-22)],'#a3967a','#5a5345');
  poly(c,[q(0,-22),q(39,-17),q(41,-21),q(2,-26)],'#d5c3a0','#746c55');
  for(let i=0;i<3;i++) line(c,[q(1,-4-i*5),q(39,1-i*5)],'#5a534d7b',1);
  for(let i=2;i<38;i+=8){
    poly(c,[q(i,-21+i*.13),q(i+5,-20+i*.13),q(i+5,-27+i*.13),q(i,-28+i*.13)],'#d5c3a0','#86785c');
  }
}
function drawBuilding(b){
  const {x,y,kind,team}=b;
  if(b.hp<=0){
    ellipse(ctx,x,y,32,14,'#483b3180');
    for(let i=0;i<8;i++) poly(ctx,[[x-22+i*6,y-3+(i%3)*5],[x-17+i*6,y-14+(i%3)*6],[x-11+i*6,y-3+(i%3)*6]],i%2?'#8a7862':'#605547');
    return;
  }
  ellipse(ctx,x+17,y+8,45,18,'#17251a46');
  ellipse(ctx,x+6,y+3,36,13,'#1d211985');
  if(kind!=='farm'){
    poly(ctx,[[x-34,y],[x,y-15],[x+35,y],[x+27,y+10],[x,y+17],[x-29,y+8]],'#8f83659c','#c7b18165');
    for(let i=0;i<14;i++){
      const px=x-24+i*3.4,py=y+3+((i*7)%9);
      ellipse(ctx,px,py,2.3,1.1,i%2?'#c7b490b5':'#554c3d94');
    }
  }
  if(selection.includes(b)){
    ellipse(ctx,x,y+2,40,18,'#ecd28b4d');
    ctx.beginPath();ctx.ellipse(x,y+2,40,18,0,0,Math.PI*2);ctx.strokeStyle='#ffdc8e';ctx.lineWidth=2;ctx.stroke();
  }
  if(b.progress<1){
    drawConstruction(b);
    return;
  }
  if(kind==='farm'){
    drawNode(b.worksite);
    cottage(ctx,x+24,y+5,.43,'#856149','#ccaf82');
  }else if(kind==='tower'){
    tower(ctx,x,y,1.31,colors[team]);
  }else if(kind==='market'){
    const awning=team?'#b15c4e':'#587b8a';
    for(const dx of [-22,21]) line(ctx,[[x+dx,y+3],[x+dx,y-26]],'#77593c',2.8);
    poly(ctx,[[x-31,y-14],[x-21,y-32],[x+20,y-30],[x+30,y-12]],awning,'#534534');
    for(let i=0;i<6;i++){
      const dx=i*8;
      poly(ctx,[[x-29+dx,y-14],[x-20+dx*.8,y-31],[x-16+dx*.8,y-31],[x-24+dx,y-14]],'#d9c18c');
    }
    poly(ctx,[[x-23,y-8],[x+19,y-7],[x+23,y+5],[x-24,y+6]],'#9d7349','#52402d');
    for(const [dx,shade] of [[-15,'#e0a761'],[-5,'#c9c278'],[6,'#aa7546'],[16,'#8b9b91']]){
      ellipse(ctx,x+dx,y-4,4.4,3.4,shade);
      ellipse(ctx,x+dx-1,y-5,2,1,'#f2d8a88a');
    }
  }else if(kind==='project'){
    poly(ctx,[[x-41,y],[x,y-20],[x+43,y],[x,y+20]],'#c9b48b','#6a5e49');
    for(const dx of [-22,-11,0,11,22]) line(ctx,[[x+dx,y],[x+dx,y-35]],'#e6d6b1',5);
    poly(ctx,[[x-31,y-33],[x,y-57],[x+32,y-33]],colors[team],'#8a7357');
  }else if(kind==='town'){
    cottage(ctx,x+16,y-1,1.1,'#6d7656','#dbc99c');
    cottage(ctx,x-14,y+5,1.28,team?'#9e4f40':'#467282','#d5bb8a');
    tower(ctx,x+25,y+8,.72,colors[team]);
    poly(ctx,[[x-26,y+8],[x-5,y+14],[x+4,y+10],[x-17,y+3]],'#a4997a','#5e5742');
    for(const dx of [-16,-7]) ellipse(ctx,x+dx,y+8,2.3,2.3,'#dfc48c');
  }else if(kind==='keep'){
    tower(ctx,x+8,y-13,1.26,colors[team]);
    cottage(ctx,x-2,y+2,1.07,team?'#9e4f40':'#467282','#c7b391');
    fortWall(ctx,x-22,y+7,1);
    tower(ctx,x-24,y+2,.93);
    tower(ctx,x+25,y+8,.99);
    poly(ctx,[[x-7,y+8],[x+4,y+9],[x+4,y-11],[x-1,y-15],[x-7,y-12]],'#4c3928','#62513c');
    for(const dx of [-5,-2,1]) line(ctx,[[x+dx,y+7],[x+dx,y-11]],'#a18055',.85);
  }else{
    const factionPaint=team===0?civilizations[game.civilization]?.paint:civilizations[game.free?.config.enemy]?.paint;
    const roof=factionPaint||{stable:'#776346',wagonWorks:'#5c7462',siegeWorks:'#845067'}[kind]||(team?'#a65948':'#52758b');
    cottage(ctx,x,y,kind==='hall'?1.35:1.03,roof,'#ccaf82');
    if(kind==='hall'){
      for(const dx of [-13,9]){
        line(ctx,[[x+dx,y+3],[x+dx,y-11]],'#745f46',1.8);
        ellipse(ctx,x+dx,y-12,2.5,3.1,'#f7d494');
      }
      poly(ctx,[[x-12,y+3],[x+5,y+6],[x+9,y+10],[x-10,y+8]],'#c0af87','#756751');
    }else if(kind==='barracks'){
      for(const dx of [-21,12]){
        poly(ctx,[[x+dx-3,y-16],[x+dx+4,y-15],[x+dx+3,y-7],[x+dx,y-3],[x+dx-4,y-8]],colors[team],'#514735');
        line(ctx,[[x+dx-1,y-14],[x+dx+1,y-8]],'#eee1ba',1);
      }
    }else if(kind==='stable'){
      line(ctx,[[x-31,y+5],[x-17,y+9],[x-5,y+5]],'#d0aa74',2.6);
      for(const dx of [-31,-23,-15,-7]) line(ctx,[[x+dx,y+7],[x+dx,y-2]],'#8f6b42',1.7);
      ellipse(ctx,x-23,y+3,5,3,'#dfbe75');
    }else if(kind==='wagonWorks'){
      drawWheel(x-20,y+2,6);
      drawWheel(x-25,y+6,4.7);
      line(ctx,[[x-32,y-5],[x-18,y-9]],'#c89d72',2.4);
    }else if(kind==='siegeWorks'){
      ellipse(ctx,x-21,y+4,10,5,'#524c43');
      for(const [dx,dy,r] of [[-25,3,4],[-18,3,5],[-21,-1,4]]) ellipse(ctx,x+dx,y+dy,r,r*.76,'#8e8b76');
      line(ctx,[[x+4,y+6],[x+16,y-3]],'#d5a978',3);
    }
    line(ctx,[[x+20,y-23],[x+20,y-54]],'#494134',2);
    featureFlag(ctx,x+21,y-52,1,colors[team]);
  }
  const barY=y-(kind==='keep'?109:kind==='tower'?98:kind==='town'?88:kind==='farm'?42:74);
  if(b.hp<b.max || b.kind==='keep') bar(b,x,barY,53);
  if(b.repairing){
    const iconY=barY-14;
    ellipse(ctx,x,iconY,10,10,'#263a2c');
    line(ctx,[[x-4,iconY+5],[x+3,iconY-3]],'#f4dc9f',2.4);
    line(ctx,[[x-1,iconY-5],[x+6,iconY]],'#a8e2b1',3.2);
  }
}
function drawResourceGlyph(key,x,y,s){
  const col=stockColors[stockKeys.indexOf(key)];
  const p=coords=>coords.map(([a,b])=>[x+a*s,y+b*s]);
  if(key==='food'){
    line(ctx,p([[-4,5],[1,1],[5,-5]]),col,1.45*s);
    for(const [dx,dy] of [[-1,1],[1,-1],[3,-3]]){
      ellipse(ctx,x+(dx-1)*s,y+(dy-1)*s,1.4*s,2*s,col);
      ellipse(ctx,x+(dx+1)*s,y+(dy+1)*s,1.55*s,1*s,'#f4d8a0');
    }
  }else if(key==='wood'){
    poly(ctx,p([[-5,-1],[3,-5],[6,-2],[4,2],[-3,4]]),'#9a6846');
    ellipse(ctx,x-3*s,y+1*s,3*s,3*s,col);
    ellipse(ctx,x-3*s,y+1*s,1.6*s,1.5*s,'#8d613f');
  }else{
    poly(ctx,p([[-6,3],[-4,-2],[1,-5],[5,-2],[6,3],[2,5]]),col);
    poly(ctx,p([[-4,-2],[1,-5],[5,-2],[1,0]]),'#fff1c4a0');
    poly(ctx,p([[1,0],[5,-2],[6,3],[2,5]]),'#292d2d58');
  }
}
function drawNode(n){

  const {kind,x,y}=n;
  ellipse(ctx,x,y+3,31,14,'#363c254d');
  if(kind==='wood'){
    tree(ctx,x-13,y+3,.84);tree(ctx,x+13,y+5,.76,2);tree(ctx,x,y,1.03,1);
  }else if(n.job==='hunt'){
    for(const [dx,dy] of [[-14,0],[6,-6],[19,4]]){
      const xx=x+dx, yy=y+dy;
      ellipse(ctx,xx,yy-5,8,4,'#a67e57');
      line(ctx,[[xx-5,yy-4],[xx-5,yy],[xx-1,yy-4]],'#51412e',1.6);
      line(ctx,[[xx+4,yy-4],[xx+5,yy+1]],'#51412e',1.6);
      line(ctx,[[xx+5,yy-5],[xx+9,yy-12],[xx+12,yy-11]],'#bb9565',3);
    }
  }else if(kind==='food'){
    poly(ctx,[[x-30,y-9],[x-4,y-23],[x+31,y-7],[x+9,y+13]],'#725035','#c09c60');
    for(let row=0;row<5;row++){
      line(ctx,[[x-24+row*5,y-8-row*2.2],[x+7+row*5,y+10-row*3.1]],row%2?'#483a2d':'#b38e53',1.4);
    }
    for(let i=0;i<8;i++){
      const xx=x-23+i*6, yy=y-8+Math.abs(i-3)*1.5;
      for(let j=0;j<3;j++){
        line(ctx,[[xx+j*3,yy+j*5],[xx+j*3-2,yy+j*5-8]],'#d5b65a',2);
        ellipse(ctx,xx+j*3-2,yy+j*5-8,2.4,3,'#e5cc75');
      }
    }
  }else{
    const shades=kind==='gold'?['#d4af62','#a9844e','#e9cc84']:['#8f9c9f','#5a6469','#b9c8c8'];
    for(const [dx,dy,s] of [[-16,3,.7],[9,1,.95],[-2,-5,1.1],[20,8,.58]]){
      const xx=x+dx,yy=y+dy;
      poly(ctx,[[xx-9*s,yy],[xx-8*s,yy-13*s],[xx+3*s,yy-20*s],[xx+11*s,yy-12*s],[xx+10*s,yy]],shades[1],'#514d3c');
      poly(ctx,[[xx-8*s,yy-13*s],[xx+3*s,yy-20*s],[xx+11*s,yy-12*s],[xx,yy-9*s]],shades[0]);
      poly(ctx,[[xx-5*s,yy-12*s],[xx+1*s,yy-15*s],[xx+4*s,yy-12*s],[xx,yy-10*s]],shades[2]);
    }
  }
  ellipse(ctx,x+1,y+17,9.5,7,'#16231bb0');
  ellipse(ctx,x,y+15,8.5,8.5,'#a99467');
  ellipse(ctx,x,y+15,7.6,7.6,'#253328');
  if(n.job==='hunt'){
    line(ctx,[[x-4,y+18],[x+4,y+12]],'#dfc092',1.2);
    line(ctx,[[x-4,y+11],[x-1,y+10],[x+4,y+12],[x+5,y+16],[x+4,y+19],[x-4,y+11]],'#f6da9b',1);
  }else drawResourceGlyph(kind,x,y+15,.96);
}
function bar(obj,x,y,w){
  ctx.fillStyle='#242822';ctx.fillRect(x-w/2-2,y-2,w+4,8);
  ctx.fillStyle='#5a5140';ctx.fillRect(x-w/2,y,w,4);
  ctx.fillStyle=colors[obj.team];ctx.fillRect(x-w/2,y,w*obj.hp/obj.max,4);
  ctx.fillStyle='#ffffff50';ctx.fillRect(x-w/2,y,w*obj.hp/obj.max,1);
}
function workerStatus(worker){
  if(worker.repairing) return {label:'بيصلّح',icon:'hammer',color:'#b0e0b7'};
  const command=worker.command;
  if(command?.action==='build') return {label:'بيبني '+labels[command.target.kind],icon:'triangle',color:'#edc788'};
  if(command?.action==='waitForWork') return {label:'مستني مكان لجمع '+labels[worker.work.kind],icon:'clock',color:'#f8d195'};
  if(command?.action==='harvest'){
    const i=stockKeys.indexOf(command.node.kind);
    return {label:(command.returning?'بيسلّم ':'بيجمع ')+labels[command.node.kind],icon:command.node.job==='hunt'?'⌖':stockIcons[i],color:stockColors[i]};
  }
  if(command?.action==='move') return {label:'بيتحرّك',icon:'›',color:'#b1d8eb'};
  if(command?.action==='attack') return {label:'بيهاجم',icon:'×',color:'#ffbea6'};
  return {label:'مستني أمر',icon:'·',color:'#eee0c3'};
}
function drawWorkerStatus(worker){
  const {icon,color}=workerStatus(worker);
  const x=worker.x, y=worker.y-51;
  ellipse(ctx,x,y,8,8,'#21281f');
  if(icon==='hammer'){
    line(ctx,[[x-3,y+4],[x+3,y-3]],color,2);
    line(ctx,[[x,y-4],[x+5,y]],color,2.5);
  }else if(icon==='clock'){
    ctx.strokeStyle=color;ctx.lineWidth=1.2;
    ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.stroke();
    line(ctx,[[x,y-2],[x,y],[x+2,y+1]],color,1.1);
  }else if(icon==='triangle'){
    poly(ctx,[[x,y-4],[x+4,y+3],[x-4,y+3]],color);
  }else{
    ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.fillStyle=color;
    ctx.fillText(icon,x,y+4);
  }
}
const workerClothes={
  farmer:['#937d40','#ba9c57','#dfc388'],
  carpenter:['#744b32','#a36c43','#e0a971'],
  smith:['#3d4d57','#647582','#b1b5ab'],
  hunter:['#354e36','#4d7450','#a7bc83']
};
function animationPose(u){
  const phase=(u.walkCycle||0)*Math.PI*2+(u.phase||0);
  const swing=u.moving?Math.sin(phase)*(reducedMotion?1.5:4.3):0;
  const bob=u.moving?Math.abs(Math.cos(phase))*(reducedMotion?.6:1.35):u.workPose&&!reducedMotion?.5:0;
  const age=game.time-(u.attackAt??-Infinity);
  const duration=u.kind==='catapult'?.7:u.kind==='chariot'?.42:.32;
  const attack=age>=0 && age<duration?1-age/duration:0;
  const recoil=attack*(u.kind==='catapult'?4.8:u.kind==='chariot'?2.6:0)*(reducedMotion?.3:1);
  const work=u.workPose?(reducedMotion?.55:(1-Math.cos((game.time*1.7+(u.phase||0)*.14)*Math.PI*2))*.5):0;
  return {phase,swing,bob,attack,recoil,work};
}
function drawWorkAction(c,p,u,work){
  const action=u.workPose;
  const reach=7+8*work,lift=-29+17*work;
  line(c,p([[4,-20],[9,-22+6*work],[reach,lift]]),'#a6805e',2.3);
  if(action==='hunter'){
    line(c,p([[reach,lift-7],[reach+4,lift-4],[reach+5,lift+2],[reach+1,lift+6]]),'#d5aa72',1.7);
    line(c,p([[reach,lift-7],[reach-2*(1-work),lift],[reach+1,lift+6]]),'#f6dfaf',.8);
    return;
  }
  if(work>.81 && action==='hammer' && !reducedMotion){
    const glow=(work-.81)*4;
    for(const dx of [0,3,6]){
      const [x,y]=p([[reach+7+dx,lift+dx*.3]])[0];
      ellipse(c,x,y,1.7-dx*.12,1.25-dx*.09,'rgba(247,213,154,'+glow.toFixed(3)+')');
    }
  }
  const toolX=reach+4+3*work,toolY=lift-7+5*work;
  line(c,p([[reach,lift],[toolX,toolY]]),'#d8af79',1.65);
  if(action==='farmer'){
    line(c,p([[toolX-2,toolY+1],[toolX+2,toolY-2],[toolX+5,toolY],[toolX+4,toolY+3]]),'#e3d9b1',1.35);
  }else{
    const width=action==='smith'?4:2.6;
    line(c,p([[toolX-width,toolY-2],[toolX+width,toolY+1]]),'#cfd6c4',2.65);
  }
}
function drawFigure(u,c=ctx){

  const {x,y,team,kind}=u;
  const {swing:stride,bob,attack,work}=animationPose(u);
  const facing=u.facing??(team===0?1:-1);
  const isGuard=kind==='guard';
  const cloth=workerClothes[kind==='scout'?'hunter':u.profession]||workerClothes.farmer;
  const era=team===0?game.age:2;
  const guardMetal=era===0?['#503d29','#866748','#c3a271']:era<3?['#5e4931','#927945','#d5bd79']:['#39474a','#6d7978','#c8d1ca'];
  const [dark,mid,lit]=isGuard?guardMetal:cloth;
  const blue=team===0;
  const herald=blue?'#4d92b7':'#bd5446';
  const flinch=u.hit>0 && !reducedMotion?(u.hitDirection||1)*u.hit*5:0;
  const p=coords=>coords.map(([a,b])=>[x+a*facing+flinch,y+b-bob]);
  for(const [dx,step] of [[-3,stride],[3,-stride]]){
    const lift=u.moving?Math.max(0,step)*.46:0;
    line(c,p([[dx,-10],[dx+step*.5,-6-lift*.25],[dx+step,-2+bob-lift]]),isGuard?'#202b2c':'#3f3027',3.5);
    line(c,p([[dx+step-1,-1+bob-lift],[dx+step+2,-1+bob-lift]]),'#241f1a',2.4);
  }
  poly(c,p([[-7,-20],[-3,-25],[4,-24],[8,-19],[6,-10],[2,-7],[-7,-10]]),u.hit?'#f5d9a8':mid,'#252c26');
  poly(c,p([[-7,-20],[-3,-25],[-1,-17],[-3,-9],[-7,-10]]),dark);
  poly(c,p([[-2,-22],[4,-23],[5,-18],[2,-13],[-1,-18]]),lit);
  line(c,p([[-5,-13],[5,-12]]),'#3d3023',1.7);
  ellipse(c,x+2*facing,y-12-bob,1.2,1,'#d6b477');
  line(c,p([[-5,-20],[-5-stride*.4,-16],[-6-stride*.6,-12+Math.abs(stride)*.2]]),'#443f35',2.5);
  ellipse(c,x+1*facing,y-28-bob,4.5,5.1,'#8b593f');
  poly(c,p([[-2,-30],[3,-32],[6,-29],[5,-25],[2,-23],[-1,-26]]),'#dba57c');
  line(c,p([[3,-29],[4,-29]]),'#452f24',.85);
  if(isGuard){
    poly(c,p([[-4,-30],[-3,-34],[1,-36],[6,-34],[7,-30],[3,-27],[2,-31],[-3,-28]]),guardMetal[1],'#303939');
    line(c,p([[-2,-33],[3,-34],[6,-32]]),guardMetal[2],1);
    line(c,p([[0,-35],[-4,-37],[-6,-35]]),herald,1.85);
    const handX=10+attack*6+stride*.24,handY=-17+attack*3;
    const angle=-1.02+attack*1.18;
    const tip=[handX+Math.cos(angle)*15,handY+Math.sin(angle)*15];
    line(c,p([[5,-18],[7+attack*4,-14],[handX,handY]]),'#536762',2.5);
    const guardX=Math.sin(angle)*2.1,guardY=-Math.cos(angle)*2.1;
    line(c,p([[handX,handY],tip]),'#eef0d8',1.9);
    line(c,p([[handX+guardX,handY+guardY],[handX-guardX,handY-guardY]]),'#c6a56a',1.8);
    if(attack>.18 && !reducedMotion){
      const trail=[handX+Math.cos(angle-.54)*14,handY+Math.sin(angle-.54)*14];
      line(c,p([trail,tip]),'#ffedb777',1.3);
    }
    poly(c,p([[-11,-18],[-5,-21],[0,-17],[-1,-10],[-6,-5],[-11,-10]]),herald,'#2b3835');
    poly(c,p([[-9,-17],[-5,-19],[-2,-16],[-4,-11],[-6,-9]]),colors[team]);
    line(c,p([[-7,-17],[-4,-13]]),'#f0dfb6',.85);
  }else{
    const profession=kind==='scout'?'hunter':u.profession;
    if(profession==='farmer'){
      poly(c,p([[-5,-31],[-3,-35],[4,-35],[7,-31]]),'#ba9a55','#5f542f');
      line(c,p([[-7,-31],[7,-30]]),'#e1c78b',2.4);
      if(!u.workPose){line(c,p([[7,-16],[14,-6]]),'#bfa579',1.45);line(c,p([[11,-6],[16,-8]]),'#d5c7a1',1.55);}
    }else if(profession==='smith'){
      poly(c,p([[-4,-30],[-1,-35],[3,-36],[7,-32],[6,-29]]),'#8e9c9b','#394a4c');
      poly(c,p([[-3,-23],[3,-22],[6,-10],[-5,-10]]),'#47545a','#2d3a3a');
      if(!u.workPose){line(c,p([[6,-17],[12,-12]]),'#a99270',1.7);line(c,p([[10,-12],[14,-15]]),'#cfdbc8',2.3);}
    }else if(profession==='hunter'){
      poly(c,p([[-5,-30],[-2,-35],[2,-37],[7,-31],[5,-27],[3,-32],[-1,-27],[-6,-23]]),dark,'#283b2e');
      line(c,p([[-4,-32],[1,-35],[4,-33]]),lit,1);
      if(!u.workPose){
        line(c,p([[9,-24],[13,-22],[14,-18],[12,-13],[9,-12]]),'#bf925e',1.45);
        line(c,p([[9,-24],[9,-12]]),'#e0ce9a',.75);
      }
      if(kind==='scout') line(c,p([[5,-28],[14,-32]]),'#ecd187',2.3);
    }else{
      poly(c,p([[-4,-31],[-1,-35],[4,-35],[6,-31],[1,-32]]),'#a86d50','#563d32');
      if(!u.workPose){line(c,p([[7,-18],[13,-11]]),'#b69768',1.55);line(c,p([[10,-11],[14,-15]]),'#dad7b8',2.0);}
    }
    line(c,p([[-4,-17],[5,-20]]),herald,1.7);
    if(u.command?.returning){
      poly(c,p([[-13,-20],[-7,-22],[-4,-17],[-6,-9],[-12,-10],[-15,-15]]),'#b68d57','#604d34');
      line(c,p([[-12,-19],[-9,-17],[-10,-14]]),'#e3bb79',.85);
    }
    if(u.workPose) drawWorkAction(c,p,u,work);
  }
}
function drawMounted(u,c=ctx){
  const {x,y,team,kind}=u, direction=u.facing??(team===0?1:-1);
  const chariot=kind==='chariot';
  const {swing:stride,bob,attack,recoil,phase}=animationPose(u);
  const p=coords=>coords.map(([a,b])=>[x+(a-recoil)*direction,y+b-bob]);
  const horse=chariot?8:0;
  const barding=team===0?'#397c9e':'#ac4d3c';
  for(const [dx,k] of [[-8,-.7],[-4,1],[6,-1],[9,.6]]){
    line(c,p([[horse+dx,-9],[horse+dx+stride*k*.3,-5],[horse+dx+stride*k,0]]),'#48362b',2.7);
    line(c,p([[horse+dx+stride*k-1,0],[horse+dx+stride*k+1,0]]),'#2d2b24',1.6);
  }
  line(c,p([[horse-10,-12],[horse-16,-10],[horse-18,-5+stride*.25]]),'#493831',2.3);
  ellipse(c,x+(horse-recoil)*direction,y-12-bob,13,6.8,'#674c3a');
  ellipse(c,x+(horse-3-recoil)*direction,y-14-bob,9,3.5,'#ad7f53');
  poly(c,p([[horse+3,-10],[horse+6,-21],[horse+11,-25],[horse+15,-23],[horse+19,-18],[horse+16,-15],[horse+12,-17],[horse+10,-11]]),'#a57754','#44392b');
  poly(c,p([[horse+9,-23],[horse+9,-28],[horse+12,-25],[horse+13,-28],[horse+14,-23]]),'#6c5141','#46372c');
  line(c,p([[horse+6,-19],[horse+8,-24],[horse+12,-23]]),'#483527',2.1);
  line(c,p([[horse+13,-22],[horse+16,-19]]),'#d3b38a',1.1);
  ellipse(c,x+(horse+13)*direction,y-21,1,.8,'#221e19');
  line(c,p([[horse+12,-23],[horse+15,-16],[horse+19,-18]]),'#513d2d',1.2);
  if(chariot){
    const cx=-13;
    line(c,p([[cx,-9],[horse+8,-12]]),'#d2a571',2.6);
    poly(c,p([[-23,-17],[-9,-20],[-4,-11],[-20,-6]]),'#96683c','#423526');
    poly(c,p([[-23,-17],[-9,-20],[-8,-14],[-21,-10]]),barding,'#43382f');
    line(c,p([[-21,-16],[-10,-18]]),'#eec790',1.4);
    drawWheel(x+direction*(cx-recoil),y-5,6.7,c,phase);
    poly(c,p([[-21,-25],[-17,-29],[-13,-28],[-10,-22],[-13,-16],[-20,-17]]),colors[team],'#343e35');
    ellipse(c,x-16*direction,y-30,3.65,4.1,'#d5a17b');
    line(c,p([[-19,-32],[-15,-34],[-12,-31]]),'#c8c4a9',1.8);
    line(c,p([[-12,-26],[-7+attack*3,-28],[-4+attack*3,-25],[-5+attack*3,-18],[-8+attack*3,-17]]),'#e3b77a',1.5);
    line(c,p([[-7+attack*3,-28],[-7-2*(1-attack),-23],[-8+attack*3,-17]]),'#e7e1b8',.75);
  }else{
    poly(c,p([[-9,-16],[-2,-19],[7,-17],[4,-8],[-5,-8]]),barding,'#393d34');
    line(c,p([[-8,-15],[-5,-10],[4,-10]]),'#e0b781',1.7);
    line(c,p([[0,-18],[2,-12],[7,-11]]),'#434847',3.6);
    poly(c,p([[-7,-21],[-6,-30],[-2,-33],[4,-30],[6,-23],[3,-19]]),colors[team],'#323e38');
    poly(c,p([[-4,-30],[1,-31],[4,-27],[2,-23],[-2,-25]]),'#a4aaa1');
    ellipse(c,x-.5*direction,y-34,4,4.2,'#ce9973');
    poly(c,p([[-5,-35],[-4,-39],[1,-41],[5,-38],[5,-34],[1,-33],[0,-36]]),'#c2c9bf','#434343');
    line(c,p([[-2,-40],[-7,-42],[-10,-39]]),barding,2.1);
    const advance=attack*6,drop=attack*8;
    line(c,p([[3,-25],[9+advance*.55,-27+drop*.4],[23+advance,-34+drop]]),'#d7b06e',1.55);
    poly(c,p([[21+advance,-34+drop],[27+advance,-36+drop],[24+advance,-32+drop]]),'#f2e6c6','#564b40');
  }
}
function drawWheel(x,y,r,c=ctx,rotation=0){
  ellipse(c,x,y,r,r,'#49372b');
  ellipse(c,x,y,r*.77,r*.77,'#ba905c');
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+rotation;
    line(c,[[x,y],[x+Math.cos(a)*r*.76,y+Math.sin(a)*r*.76]],'#745639',.95);
  }
  ellipse(c,x,y,1.5,1.5,'#4c4030');
}
function drawSiege(u,c=ctx){
  const {x,y,team}=u,facing=u.facing??(team===0?1:-1);
  const {attack,recoil,phase}=animationPose(u);
  const p=coords=>coords.map(([a,b])=>[x+(a-recoil)*facing,y+b]);
  poly(c,p([[-22,-10],[-9,-16],[17,-12],[22,-4],[14,1],[-17,-2]]),'#614c32','#372e25');
  poly(c,p([[-20,-12],[-8,-18],[18,-13],[21,-7],[-16,-7]]),'#ba905b','#664b32');
  poly(c,p([[-18,-11],[-11,-12],[-11,-6],[-18,-5]]),colors[team],'#513b30');
  line(c,p([[-13,-9],[-4,-27],[9,-9]]),'#9b794e',3.9);
  line(c,p([[-10,-12],[0,-26],[12,-24]]),'#d1ab73',2.7);
  const angle=-.35-attack*1.23;
  const tip=[Math.cos(angle)*17,-24+Math.sin(angle)*17];
  const back=[-Math.cos(angle)*12,-24-Math.sin(angle)*12];
  line(c,p([back,[0,-24],tip]),'#d2ae78',4);
  ellipse(c,x+(back[0]-recoil)*facing,y+back[1],3.3,2.55,'#655842');
  if(attack<.35) poly(c,p([[tip[0]-2,tip[1]],[tip[0]+2,tip[1]-3],[tip[0]+5,tip[1]],[tip[0]+2,tip[1]+3]]),'#939483','#4e5448');
  line(c,p([[-11,-12],[-8,-5],[3,-9]]),'#3f382b',2);
  drawWheel(x+(-13-recoil)*facing,y-3,6.6,c,phase);
  drawWheel(x+(13-recoil)*facing,y-1,6.9,c,phase);
}
function paintPortrait(obj,icon){
  const frame=$('selection-portrait');
  const roles={farmer:'farmer',carpenter:'artisan',smith:'artisan',hunter:'courier',scout:'courier',guard:'warrior',leader:'leader'};
  const role=obj?.kind==='worker'?obj.profession:obj?.kind;
  if(Object.hasOwn(roles,role)){
    frame.innerHTML='<span class="atlas-portrait" style="'+artStyle(art.portrait(portraitEra(game.age,game.civilization),roles[role]))+'"></span>';
    return;
  }
  if(!obj?.unit){
    frame.innerHTML=iconMarkup(icon);
    return;
  }
  frame.innerHTML='<canvas id="unit-portrait" width="116" height="120" aria-hidden="true"></canvas>';
  const c=$('unit-portrait').getContext('2d');
  const mounted=obj.kind==='rider'||obj.kind==='chariot'||obj.kind==='catapult'||obj.kind==='convoy';
  const zoom=mounted?2.05:2.35;
  const figure={...obj,x:0,y:0,facing:1,moving:false,hit:0,workPose:null,attackAt:null};
  c.save();
  c.translate(56,107);c.scale(zoom,zoom);
  ellipse(c,1,0,mounted?22:13,4,'#13231c8a');
  if(obj.kind==='convoy') drawConvoy(figure,c);
  else if(obj.kind==='catapult') drawSiege(figure,c);
  else if(mounted) drawMounted(figure,c);
  else drawFigure(figure,c);
  c.restore();
}
function drawConvoy(u,c=ctx){
  const {x,y}=u,face=u.facing??1;
  const p=coords=>coords.map(([a,b])=>[x+a*face,y+b]);
  const {swing:hoof,phase}=animationPose(u);
  for(const dx of [11,18]) line(c,p([[dx,-8],[dx-1,-3],[dx+hoof,0]]),'#4a3728',2.3);
  ellipse(c,x+13*face,y-9,10,4.5,'#96714e');
  poly(c,p([[15,-8],[17,-19],[21,-21],[25,-17],[24,-13],[21,-15],[20,-8]]),'#b1835b','#4c3a2f');
  line(c,p([[17,-17],[20,-23],[22,-20]]),'#5b4332',1.75);
  line(c,p([[-5,-8],[18,-11]]),'#b6925b',2.4);
  poly(c,p([[-24,-15],[-3,-16],[2,-8],[-21,-6]]),'#74543a','#3c3529');
  poly(c,p([[-24,-12],[-24,-24],[-20,-29],[-7,-30],[-2,-24],[-1,-14]]),'#e7d6a0','#67533b');
  poly(c,p([[-24,-22],[-19,-26],[-7,-27],[-2,-22],[-1,-14],[-24,-12]]),'#bdab7b');
  for(const dx of [-20,-15,-10,-5]) line(c,p([[dx,-26],[dx,-15]]),'#88765286',.9);
  line(c,p([[-23,-15],[-2,-17]]),'#f0e0ad',1);
  poly(c,p([[-17,-24],[-12,-25],[-12,-19],[-15,-17],[-17,-19]]),'#427b92','#6c6a50');
  drawWheel(x-19*face,y-5,5.6,c,phase);
  drawWheel(x-7*face,y-6,4.7,c,phase);
}
function drawUnit(u){


  const {x,y,kind}=u;
  const mounted=kind==='rider'||kind==='chariot'||kind==='catapult'||kind==='convoy';
  const width=kind==='catapult'?26:mounted?20:10;
  if(u.moving){
    const dust=Math.abs(Math.sin(animationPose(u).phase));
    if(!reducedMotion){
      const back=u.facing??1;
      ellipse(ctx,x-(6+dust*4)*back,y+4,3+dust*2,1.5,'#cdbb8270');
      if(mounted) ellipse(ctx,x-(15+dust*6)*back,y+4.6,4+dust*2,2,'#d4bf8157');
    }
  }
  ellipse(ctx,x+7,y+3,width+5,6,'#13221b49');
  ellipse(ctx,x+2,y+1,width,4.7,'#17221c91');
  if(selection.includes(u)){
    ellipse(ctx,x,y+1,width+1,mounted?7:6,'#ffe09d33');
    ctx.beginPath();ctx.ellipse(x,y+1,width+1,mounted?7:6,0,0,Math.PI*2);
    ctx.strokeStyle='#fff0bc';ctx.lineWidth=1.7;ctx.stroke();
  }
  if(kind==='convoy') drawConvoy(u);
  else if(kind==='catapult') drawSiege(u);
  else if(mounted) drawMounted(u);
  else if(kind==='leader') drawLeader(u);
  else drawFigure(u);
  if(kind==='worker' && u.team===0) drawWorkerStatus(u);
  if(u.hp<u.max || selection.includes(u)) bar(u,x,y-(kind==='leader'?55:kind==='rider'?46:41),mounted?29:23);
}
// A leader is drawn as an armoured figure with a crown and a standard in the team colour.
function drawLeader(u){
  drawFigure(Object.assign(Object.create(u),{kind:'guard'}));
  const {x,y,team}=u,facing=u.facing??(team===0?1:-1),pole=x-9*facing,cx=x+1*facing;
  line(ctx,[[pole,y-1],[pole,y-49]],'#3d3023',2);
  poly(ctx,[[pole,y-49],[pole-15*facing,y-44],[pole,y-38]],team===0?'#e8c45a':'#d9664f','#3d3023');
  poly(ctx,[[cx-4,y-34],[cx-4,y-39],[cx-2,y-36],[cx,y-40],[cx+2,y-36],[cx+4,y-39],[cx+4,y-34]],'#f1cf6b','#6b4f1d');
}
function bannerLabel(x,y,label,fill){
  const width=Math.max(66,label.length*8.2+22);
  poly(ctx,[[x-width/2-6,y-14],[x-width/2,y-18],[x+width/2,y-18],[x+width/2+6,y-14],[x+width/2+2,y+6],[x-width/2-2,y+6]],'#182a22db','#b6a173a6');
  ctx.textAlign='center';ctx.font='bold 14px Tahoma, Arial';ctx.fillStyle=fill;ctx.fillText(label,x,y);
}
function labelMap(x,y,label,fill){

  ctx.textAlign='center';ctx.font='bold 17px Tahoma, Arial';ctx.strokeStyle='#263023';ctx.lineWidth=4;
  ctx.strokeText(label,x,y);ctx.fillStyle=fill;ctx.fillText(label,x,y);
}
function drawBridgeControl(){
  const {owner,challenger,contested}=game.bridge;
  const accent=contested?'#f4d389':colors[challenger??owner]||'#e1d1a4';
  ctx.beginPath();ctx.strokeStyle=accent+'99';ctx.lineWidth=2;
  ctx.setLineDash([5,7]);ctx.arc(bridgePoint.x,bridgePoint.y,captureRadius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  ellipse(ctx,644,327,7,3,'#2b3525a0');
  line(ctx,[[641,329],[641,272]],'#463d2d',3);
  featureFlag(ctx,643,273,1.35,colors[owner]||'#d3be83');
}
function drawRally(producer){
  if(!producer.rally) return;
  const {x,y}=producer.rally;
  ctx.setLineDash([4,6]);line(ctx,[[producer.x,producer.y],[x,y]],'#a7dcf4',1.5);ctx.setLineDash([]);
  line(ctx,[[x,y],[x,y-28]],'#43382b',3);
  poly(ctx,[[x,y-28],[x+18,y-22],[x,y-15]],'#9cd8f3','#394b50');
  ellipse(ctx,x,y,5,3,'#c6eaff');
}
function drawPatrolLine(a,b){
  ctx.setLineDash([5,6]);line(ctx,[[a.x,a.y],[b.x,b.y]],'#d9f2a6cf',1.6);ctx.setLineDash([]);
  for(const p of [a,b]){
    ellipse(ctx,p.x,p.y,6,3.7,'#364b2ddf');
    ellipse(ctx,p.x,p.y,3,2,'#d9f2a6');
  }
}
function drawAdvanceOrder(unit){
  if(unit.command?.action==='patrol') drawPatrolLine(...unit.command.waypoints);

  const target=unit.command?.action==='advance' && unit.command.target;
  if(!target) return;
  const color='#ffb78e';
  ctx.setLineDash([3,6]);
  line(ctx,[[unit.x,unit.y],[target.x,target.y]],color+'a0',1.4);
  ctx.setLineDash([]);
  line(ctx,[[target.x-5,target.y-5],[target.x+5,target.y+5]],color,2);
  line(ctx,[[target.x-5,target.y+5],[target.x+5,target.y-5]],color,2);
}
function drawKnownBuilding(b){
  const {x,y}=b;
  poly(ctx,[[x-18,y],[x,y-8],[x+18,y],[x,y+8]],'#a98a712e','#c0a58b85');
  ctx.textAlign='center';ctx.font='bold 14px Tahoma, Arial';ctx.fillStyle='#e5c6a8';
  ctx.fillText('?',x,y-12);
}
function paintMinimap(){

  const {width,height}=minimap;
  if(!width || !height) return;
  const sx=width/WIDTH,sy=height/HEIGHT;
  const paintedGround=game.terrain&&mapImage(game.terrain.id);
  if(paintedGround?.naturalWidth) mapPreview.drawImage(paintedGround,0,0,width,height);
  else mapPreview.drawImage(ground,0,0,width,height);
  mapPreview.drawImage(fogCanvas,0,0,width,height);
  for(const b of game.buildings){
    if(b.hp<=0 || (b.team===1&&!isVisible(b))) continue;
    const size=b.kind==='keep'?6:3;
    mapPreview.fillStyle='#162218';
    mapPreview.fillRect(b.x*sx-size/2-1,b.y*sy-size/2-1,size+2,size+2);
    mapPreview.fillStyle=colors[b.team];
    mapPreview.fillRect(b.x*sx-size/2,b.y*sy-size/2,size,size);
  }
  for(const u of game.units){
    if(u.team===1&&!isVisible(u)) continue;
    mapPreview.fillStyle=u.kind==='convoy'?'#ffe19a':colors[u.team];
    mapPreview.fillRect(u.x*sx-1,u.y*sy-1,2,2);
  }
  if(camera.zoom>1){
    const left=Math.max(0,-offsetX/fit)*sx, top=Math.max(0,-offsetY/fit)*sy;
    const right=Math.min(WIDTH,(camera.width-offsetX)/fit)*sx;
    const bottom=Math.min(HEIGHT,(camera.height-offsetY)/fit)*sy;
    mapPreview.strokeStyle='#fff0bf';
    mapPreview.lineWidth=1;
    mapPreview.strokeRect(left+.5,top+.5,right-left-1,bottom-top-1);
  }
}
function duskLevel(time){
  return (1-Math.cos(Math.min(time/220,1)*Math.PI))*.5;
}
function drawSkyTint(dusk){
  const warm=.06+.16*Math.sin(dusk*Math.PI);
  ctx.fillStyle='rgba(247,172,100,'+warm.toFixed(3)+')';
  ctx.fillRect(0,0,WIDTH,HEIGHT);
  ctx.fillStyle='rgba(27,53,81,'+(dusk*.28).toFixed(3)+')';
  ctx.fillRect(0,0,WIDTH,HEIGHT);
}
function drawSmoke(x,y,phase,activity){
  for(let i=0;i<5;i++){
    const t=(phase+i*.2)%1;
    const dx=t*17+Math.sin(t*8)*3,dy=t*26;
    const a=(1-t)*(.18+activity*.16);
    ellipse(ctx,x+dx,y-dy,2.5+t*7,2+t*4,'rgba(229,218,187,'+a.toFixed(3)+')');
  }
}
function drawTorch(x,y,dusk){
  const pulse=.5+.5*Math.sin(game.time*7+x*.7);
  ellipse(ctx,x,y,8+pulse*2,6+pulse*1.3,'rgba(255,173,69,'+(dusk*.17).toFixed(3)+')');
  ellipse(ctx,x,y-.8,1.1+pulse*.6,2.2+pulse*.7,'#ffd384');
  ellipse(ctx,x,y-.5,.85,1.1,'#fff1b5');
}
function drawBuildingLife(building,job,dusk){
  if(building.hp<=0 || building.progress<1) return;
  const {x,y,kind}=building;
  const shot=game.time-(building.attackAt??-Infinity);
  if(shot>=0&&shot<.16){
    const alpha=1-shot/.16;
    ellipse(ctx,x+(building.facing??1)*7,y-52,3.5,2,'rgba(255,215,143,'+alpha.toFixed(3)+')');
  }
  if(isCity(building) || kind.endsWith('Works') || job){
    const phase=(game.time*.39+x*.016)%1;
    const height=kind==='hall'?61:49;
    drawSmoke(x-10,y-height,phase,job?1:.25);
  }
  if(dusk>.14 && (isCity(building)||kind==='keep'||kind==='barracks')){
    drawTorch(x-12,y-11,dusk);
    drawTorch(x+10,y-10,dusk);
  }
  if(!job) return;
  const total=types[job.kind].time;
  const progress=clamp(1-job.left/total,0,1);
  ellipse(ctx,x,y+14,10,7,'#17291fe6');
  ctx.strokeStyle='#827455';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.ellipse(x,y+14,8.2,5.3,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#ffe09a';ctx.lineWidth=1.7;
  ctx.beginPath();ctx.ellipse(x,y+14,8.2,5.3,0,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);ctx.stroke();
}
function drawConstruction(b){
  const {x,y,progress}=b;
  const rise=10+progress*28;
  poly(ctx,[[x-32,y],[x,y-16],[x+32,y],[x,y+17]],'#987657','#d9b884');
  poly(ctx,[[x-24,y-1],[x,y-12],[x+24,y-1],[x,y+11]],'#b29a75','#6a573d');
  if(progress>.16){
    poly(ctx,[[x-21,y-3],[x-1,y+5],[x-1,y-rise*.49],[x-21,y-rise*.49-6]],'#bba482','#6e5e49');
    poly(ctx,[[x-1,y+5],[x+21,y-3],[x+21,y-rise*.46-6],[x-1,y-rise*.49]],'#857658','#635740');
  }
  for(const [dx,dy] of [[-26,-2],[-5,10],[24,1]]){
    line(ctx,[[x+dx,y+dy],[x+dx,y+dy-rise]],'#654c33',3);
    line(ctx,[[x+dx-1,y+dy-2],[x+dx-1,y+dy-rise]],'#d7b186',1.1);
  }
  line(ctx,[[x-29,y-rise+5],[x-5,y-rise+14],[x+29,y-rise+4]],'#bc956a',3);
  line(ctx,[[x-25,y-5],[x-5,y-rise+13],[x+24,y-1]],'#9b724e',1.6);
  for(const [dx,dy,r] of [[-17,7,4],[-11,10,3],[13,8,5]]) ellipse(ctx,x+dx,y+dy,r,2,'#c9ad82');
  ctx.fillStyle='#252a20';ctx.fillRect(x-24,y-rise-10,48,6);
  ctx.fillStyle='#f5d28d';ctx.fillRect(x-23,y-rise-9,46*progress,4);
}
function drawWrecks(){
  for(const wreck of game.wrecks){
    if(!isVisible(wreck)) continue;
    const duration=wreck.unit?1.4:3.2;
    const t=1-wreck.time/duration;
    const spread=(wreck.unit?13:31)*t;
    ctx.save();
    ctx.globalAlpha=(1-t)*.87;
    if(wreck.unit) ellipse(ctx,wreck.x,wreck.y+2,8+spread*.65,2.2+spread*.25,'#c7a17180');
    for(let j=0;j<(wreck.unit?5:9);j++){
      const a=j*2.399;
      const x=wreck.x+Math.cos(a)*(4+spread),y=wreck.y+Math.sin(a)*(4+spread)*.52;
      const alt=Math.sin(t*Math.PI)*(wreck.unit?8:19)*(1-j*.045);
      poly(ctx,[[x-2,y-alt],[x+1,y-alt-3],[x+4,y-alt],[x+2,y-alt+2]],j===1?colors[wreck.team]:j%2?'#b19870':'#725f45');
    }
    if(!wreck.unit) drawSmoke(wreck.x,wreck.y-7,t,.65);
    ctx.restore();
  }
}
function drawTerritory(){
  for(const city of readyCities()){
    if(city.kind!=='town') continue;
    ctx.save();
    ctx.beginPath();
    if(game.terrain) ctx.rect(0,0,WIDTH,HEIGHT);
    else if(city.x<614) ctx.rect(0,0,575,HEIGHT);
    else ctx.rect(704,0,WIDTH-704,HEIGHT);
    ctx.clip();
    ctx.beginPath();ctx.arc(city.x,city.y,townRadius,0,Math.PI*2);
    ctx.fillStyle='#85c7b01f';ctx.fill();
    ctx.strokeStyle='#afe8cb9e';ctx.lineWidth=1.6;ctx.setLineDash([5,5]);ctx.stroke();
    ctx.restore();
  }
}
function drawConvoyRoute(){

  if(game.chapter!==1) return;
  const route=[{x:299,y:516},...convoyRoute];
  ctx.setLineDash([4,9]);
  line(ctx,route.map(p=>[p.x,p.y]),'#f3d7978c',1.8);
  ctx.setLineDash([]);
  const {x,y}=convoyCamp;
  ellipse(ctx,x,y,36,19,'#edce664a');
  poly(ctx,[[x-19,y-2],[x-2,y-28],[x+19,y-2]],'#d2bf88','#5b5340');
  poly(ctx,[[x-9,y-2],[x-2,y-21],[x+4,y-2]],'#534b3a','#716750');
  line(ctx,[[x+20,y+2],[x+20,y-37]],'#483b29',2.1);
  featureFlag(ctx,x+21,y-36,.84,'#efd28b');
  bannerLabel(x,y+29,'مخيم المؤن','#f7e7b8');
}
function paint(){
  paintMinimap();



  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle='#292e23';ctx.fillRect(0,0,map.width/ratio,map.height/ratio);
  ctx.translate(offsetX,offsetY);ctx.scale(fit,fit);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,WIDTH,HEIGHT);ctx.clip();
  const paintedGround=game.terrain&&mapImage(game.terrain.id);
  if(paintedGround){
    if(paintedGround.complete&&paintedGround.naturalWidth) ctx.drawImage(paintedGround,0,0,WIDTH,HEIGHT);
    else{ctx.fillStyle='#6f7a4f';ctx.fillRect(0,0,WIDTH,HEIGHT);}
    drawRoads();
    drawBridges();
  }else{
    ctx.drawImage(ground,0,0);
    drawWater();
    ctx.drawImage(atmosphere,0,0);
  }
  const dusk=duskLevel(game.time);
  drawSkyTint(dusk);
  if(game.free?.config.map==='dry'){ctx.fillStyle='#a88c505c';ctx.fillRect(0,0,WIDTH,HEIGHT);}
  if(game.bridge.owner===0 && !game.terrain){
    const {left,right,top,bottom}=frontier;
    poly(ctx,[[left,top],[right,top],[right,bottom],[left,bottom]],'#6ac9ee25','#a9e1f7aa');
    labelMap((left+right)/2,bottom-12,'منطقة توسّع','#c3ebfc');
  }
  drawTerritory();
  ctx.drawImage(fogCanvas,0,0,WIDTH,HEIGHT);
  drawConvoyRoute();
  if(!game.terrain) drawBridgeControl();
  if(selection.length===1 && selection[0].rally) drawRally(selection[0]);
  for(const unit of selection) drawAdvanceOrder(unit);
  if(orderMode==='patrol' && patrolStart && hoverPoint && inside(hoverPoint)) drawPatrolLine(patrolStart,hoverPoint);
  const jobsByCamp=new Map();
  for(const job of game.queue) if(!jobsByCamp.has(job.camp)) jobsByCamp.set(job.camp,job);
  const subjects=[...nodes,...game.buildings,...game.units].sort((a,b)=>a.y-b.y);
  for(const thing of subjects){
    if(thing.resource){
      if(isVisible(thing)) drawNode(thing);
      else if(game.visibility.seen[fogIndex(thing)]) ellipse(ctx,thing.x,thing.y,6,4,'#9e937267');
    }else if(thing.team===1 && !isVisible(thing)){
      if(!thing.unit && thing.knownStanding) drawKnownBuilding(thing);
    }else if(thing.unit) drawUnit(thing);
    else if(thing.kind!=='bridge'){drawBuilding(thing);drawBuildingLife(thing,jobsByCamp.get(thing),dusk);}
  }
  drawWrecks();
  for(const shot of game.shots){
    if(!isVisible({x:shot.tx,y:shot.ty})&&!isVisible(shot)) continue;
    const t=clamp(1-shot.time/shot.length,0,1);
    const at=p=>[shot.x+(shot.tx-shot.x)*p,shot.y+(shot.ty-shot.y)*p-(shot.heavy?55:17)*Math.sin(p*Math.PI)];
    const head=at(t),tail=at(Math.max(0,t-(shot.heavy?.19:.29)));
    line(ctx,[tail,head],shot.heavy?'#e9af696e':'#fff0c181',shot.heavy?3.5:1.35);
    ellipse(ctx,head[0],head[1],shot.heavy?3.8:1.6,shot.heavy?3.5:1.3,shot.heavy?'#5a594e':'#fff3bd');
  }
  for(const impact of game.impacts){
    if(impact.delay>0 || !isVisible(impact)) continue;
    const t=1-impact.time/.35;
    const spread=(impact.heavy?25:12)*t;
    ctx.save();ctx.globalAlpha=1-t;
    if(impact.heavy) ellipse(ctx,impact.x+3,impact.y-4*t,4+spread*.76,2+spread*.38,'#d6b78f8f');
    for(let i=0;i<(impact.heavy?8:4);i++){
      const angle=i*2.39;
      const x=impact.x+Math.cos(angle)*spread,y=impact.y+Math.sin(angle)*spread*.64;
      line(ctx,[[x,y],[x-Math.cos(angle)*3,y-Math.sin(angle)*2]],i%2?'#ffd09b':'#fff3c2',impact.heavy?1.7:1.05);
    }
    ctx.restore();
  }
  for(const spark of game.sparks){
    ctx.beginPath();ctx.strokeStyle=spark.color;ctx.lineWidth=2;
    const size=5+(1-spark.time)*13;ctx.ellipse(spark.x,spark.y,size,size*.51,0,0,Math.PI*2);ctx.stroke();
  }
  // Team banners sit by each hall; on painted maps the halls move, and there is no Cypress crossing.
  const [blueAt,redAt]=game.terrain?game.terrain.anchors.map((a,t)=>({x:clamp(a.x+(t?25:-14),70,WIDTH-70),y:clamp(a.y+(t?136:-103),30,HEIGHT-20)})):[{x:240,y:132},{x:1095,y:613}];
  bannerLabel(blueAt.x,blueAt.y,'الراية الزرقا','#a5def7');if(game.visibility.seen[fogIndex(redAt)]) bannerLabel(redAt.x,redAt.y,'الراية الحمرا','#ffb49f');
  if(!game.terrain) bannerLabel(642,259,'معبر السرو','#f0ddab');
  const marked=game.chapter===0 && game.scenario.step===0 && !game.scenario.delivered.gold
    ? nodes.find(n=>n.job==='gold' && n.side===0)
    : game.chapter===0 && game.scenario.step===5 ? building(1,'keep') : null;
  if(marked){
    const y=marked.y-(marked.kind==='keep'?123:45);
    poly(ctx,[[marked.x,y-7],[marked.x+6,y],[marked.x,y+7],[marked.x-6,y]],'#ffcf7a','#523e29');
  }
  if(hoverPoint && !placement && !drag && !orderMode){
    const hovered=hitAt(hoverPoint,0);
    if(hovered && militaryCamps.includes(hovered.kind)) labelMap(hovered.x,hovered.y-84,labels[hovered.kind],'#f0ddab');
    const worker=hovered;
    if(worker?.kind==='worker'){
      const status=workerStatus(worker);
      labelMap(worker.x,worker.y-65,status.label,status.color);
    }
    const site=resourceSites().find(n=>distance(n,hoverPoint)<31 || distance({x:n.x,y:n.y-17},hoverPoint)<27);
    if(site && isVisible(site) && worker?.kind!=='worker'){
      const count=occupiedSlots(site);
      labelMap(site.x,site.y-48,(site.job==='hunt'?'منطقة صيد':labels[site.kind])+' · '+count+'/'+site.capacity,count===site.capacity?'#ffd395':'#f0ddab');
    }
  }
  if(placement && hoverPoint && inside(hoverPoint)){
    const {x,y}=hoverPoint;
    const valid=canPlace(hoverPoint,placement);
    const outline=valid?'#ffe08c':'#ffc0a7';
    if(placement==='town' && valid){
      ctx.beginPath();ctx.arc(x,y,townRadius,0,Math.PI*2);ctx.strokeStyle='#b8efd19c';ctx.setLineDash([5,8]);ctx.stroke();ctx.setLineDash([]);
    }
    if(placement==='tower' && valid){
      ctx.beginPath();ctx.arc(x,y,153,0,Math.PI*2);ctx.strokeStyle='#ffe09b7a';ctx.setLineDash([4,8]);ctx.stroke();ctx.setLineDash([]);
    }
    poly(ctx,[[x-33,y],[x,y-18],[x+33,y],[x,y+18]],valid?'#f9db6d66':'#bf574888',outline);
    labelMap(x,y-24,valid?labels[placement]:'المكان مش متاح',outline);
  }
  if(drag?.end && distance(drag.start,drag.end)>6){
    const {start,end}=drag;ctx.fillStyle='#ffe09a30';ctx.strokeStyle='#ffe09a';ctx.lineWidth=1;
    ctx.fillRect(start.x,start.y,end.x-start.x,end.y-start.y);ctx.strokeRect(start.x,start.y,end.x-start.x,end.y-start.y);
  }
  ctx.restore();
}
landscape();
paintAtmosphere();
// Terrain decoration has its own deterministic sequence.
seed=38141827;
function updateTally(){
  const counts={worker:0,scout:0,guard:0,rider:0,chariot:0,catapult:0,farm:0,town:0};
  for(const unit of game.units){
    if(unit.team===0 && unit.hp>0 && unit.kind!=='convoy') counts[unit.kind]++;
  }
  let farmsPending=0;
  for(const farm of game.buildings){
    if(farm.team!==0 || farm.hp<=0) continue;
    if(farm.kind==='town' && readyCamp(farm)) counts.town++;
    if(farm.kind!=='farm') continue;
    if(farm.progress>=1) counts.farm++;
    else farmsPending++;
  }
  for(const kind of tallyKinds) $('count-'+kind).textContent=counts[kind];
  $('farm-pending').hidden=!farmsPending;
  $('farm-pending').textContent=farmsPending?'+'+farmsPending:'';
  $('farm-pending').title=farmsPending+' مزارع تحت الإنشاء';
  $('farm-pending').setAttribute('aria-label',$('farm-pending').title);
}
function matchTime(){
  const seconds=Math.floor(game.time);
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
function updateResearchUI(){
  $('age-name').textContent=ages[game.age].name;
  $('current-age-art').setAttribute('style',artStyle(ageIcon(game.age,game.civilization)));
  const faction=civilizations[game.civilization];
  $('faction-label').hidden=!faction;
  $('faction-label').textContent=faction?'حضارة '+faction.name:'';
  const active=game.research;
  $('research-status').textContent=active?active.spec.name+' · '+Math.ceil(active.left)+' ث':'';
  $('research-progress').hidden=!active;
  $('research-progress').value=active?1-active.left/active.spec.time:0;
  for(const key of ['age-up',...Object.keys(upgrades)]){
    const spec=researchSpec(key);
    const blocker=researchBlocker(key);
    const cost=spec?.cost;
    const price=cost?Object.entries(cost).map(([resource,n])=>n+' '+labels[resource]).join(' + '):'';
    const title=[spec?.name||'آخر عصر',spec?.description,price,blocker].filter(Boolean).join(' · ');
    if($(key).title!==title){
      if(key==='age-up') iconButton(key,'era',title,cost);
      else artButton(key,art.icon(upgrades[key].age,'craft'),title,cost);
    }
    $(key).disabled=Boolean(blocker || game.paused || game.result);
    $(key).classList.toggle('active',active?.key===key);
  }
}
function updateDecreesUI(){
  for(const [key,spec] of Object.entries(decrees)){
    const blocker=decreeBlocker(key);
    const price=Object.entries(spec.cost).map(([resource,n])=>n+' '+labels[resource]).join(' + ');
    const title=[spec.name,spec.description,price,blocker].filter(Boolean).join(' · ');
    const button=$('decree-'+key);
    if(button.title!==title) artButton('decree-'+key,art.icon(spec.age,'authority'),title,spec.cost);
    button.disabled=Boolean(blocker);
  }
}
function updateUI(){
  updateDecreesUI();
  const used=populationUsed(),limit=populationLimit();
  $('population-count').textContent=used+' / '+limit;
  $('population-queued').textContent=game.queue.length?'+'+game.queue.length:'';
  $('population-icon').parentElement?.classList.toggle('at-cap',used+game.queue.length>=limit);
  const market=workingMarket();
  $('market-tools').hidden=!market;
  if(market){
    const quote=quoteTrade($('market-action').value);
    $('market-price').textContent=quote?'ادفع '+quote.cost+' '+labels[quote.give]+' · خُد '+quote.amount+' '+labels[quote.receive]:'';
    $('exchange').disabled=!quote || game.paused || Boolean(game.result) || game.stock[quote.give]<quote.cost;
  }
  updateResearchUI();
  updateTally();

  for(const key of stockKeys) $('res-'+key).textContent=game.stock[key];
  $('clock').textContent=matchTime();
  const step=game.scenario.step;
  const activeChapter=campaign[game.chapter];
  $('campaign-chapter').hidden=Boolean(game.free);
  $('save-free').hidden=!game.free;
  $('free-speed').hidden=!game.free;
  $('free-speed').textContent=(game.free?.speed||1)+'×';
  $('project').hidden=game.free?.config.win!=='project';
  $('bridge').hidden=!game.terrain;
  const chapter=activeChapter.steps[step];
  $('campaign-label').textContent='سيناريو '+activeChapter.name;
  $('escort-option').disabled=unlockedChapter===0;
  $('chapter-number').textContent='المهمة '+Math.min(step+1,activeChapter.steps.length)+' / '+activeChapter.steps.length;
  $('chapter-progress').max=activeChapter.steps.length;
  $('chapter-progress').value=step;
  $('objective').textContent=game.result || chapter?.title || 'السيناريو اكتمل';
  $('chapter-detail').textContent=game.result?'':chapter?.detail()||'';
  $('chapter-hint').textContent=game.result?'':chapter?.hint||'';
  const mine=projectProgress(0),rival=projectProgress(1);
  if(game.free){
    $('campaign-label').textContent=paintedMap(game.free.config.map)?.title||(game.free.config.map==='dry'?'معبر السهل الجاف':'وادي السرو');
    $('chapter-number').textContent='مواجهة تخيّلية · '+(civilizations[game.free.config.enemy]?.name||'الخصم')+' · أسلوبه: '+aiStyle().name;
    $('objective').textContent=game.result||freeGoal(game.free.config.win);
    $('chapter-detail').textContent=game.free.config.win==='trade'?game.free.playerTrade+' / 72 · الخصم '+game.free.enemyTrade+' / 72':[mine!==null&&'مشروعك '+Math.floor(mine*100)+'%',rival!==null&&'مشروع الخصم '+Math.floor(rival*100)+'%'].filter(Boolean).join(' · ');
    $('chapter-hint').textContent=game.free.config.win!=='project'||game.result?'':rival!==null?'الخصم بيبني مشروعه جنب عاصمته. اهدمه قبل ما يكمّل.':'ابحث عصر الحصون، وبعدها اختار أيقونة المشروع في البناء.';
    $('chapter-progress').max=game.free.config.win==='project'?1:72;
    $('chapter-progress').value=game.free.config.win==='trade'?game.free.playerTrade:mine||0;
  }
  $('rival-progress').hidden=rival===null;
  $('rival-progress').value=rival||0;
  const bridge=game.bridge;
  $('bridge-status').textContent=bridge.contested?'المعبر متنازع عليه':bridge.challenger===0?'الراية الزرقا بتسيطر على المعبر…':bridge.challenger===1?'الراية الحمرا بتسيطر على المعبر…':bridge.owner===0?'المعبر للراية الزرقا · +12 دهب':bridge.owner===1?'المعبر للراية الحمرا':'المعبر محايد';
  $('bridge-progress').hidden=bridge.challenger===null||Boolean(game.terrain);
  $('bridge-status').hidden=Boolean(game.terrain);
  $('bridge-progress').value=bridge.progress;
  const pauseLabel=game.paused?'كمّل اللعب':'إيقاف مؤقت';
  $('pause').title=pauseLabel;
  $('pause').setAttribute('aria-label',pauseLabel);
  $('pause').classList.toggle('is-paused',game.paused);
  $('pause').disabled=Boolean(game.result);
  $('message').textContent=game.result?'':game.paused?'اللعب متوقف مؤقتًا':game.time<game.messageUntil?game.message:placement?'اختار مكان على الخريطة. Esc للإلغاء.':orderMode==='advance'?'دوس على وجهة الجيش. Esc للإلغاء.':orderMode==='patrol'?(patrolStart?'اختار النقطة التانية للدورية.':'اختار أول نقطة للدورية.'):'';
  const selected=selection.filter(x=>x.hp>0);
  const label=selected.length===1?(professions[selected[0].profession]||labels[selected[0].kind]):selected.length?selected.length+' وحدات مختارة':'مفيش تحديد';
  $('selection').textContent=label;
  const single=selected[0];
  const icon=selected.length>1?'army':single?.profession||single?.kind||'order';
  const portraitKey=icon+':'+game.age;
  if(portraitKey!==portraitIcon){
    paintPortrait(selected.length===1?single:null,icon);
    portraitIcon=portraitKey;
  }
  $('detail').textContent=selected.length===1?('الصحة '+Math.ceil(single.hp)+' / '+single.max+(single.repairing?' · جاري الإصلاح':'')+(single.rally?' · نقطة تجمع محددة':'')+(single.progress<1?' · البناء '+Math.floor(single.progress*100)+'%':'')+(single.kind==='worker'&&!single.repairing?' · '+workerStatus(single).label:single.kind==='convoy'?' · '+(single.escortStatus||'مستنية فتح المعبر'):'')+(single.command?.action==='advance'?' · بيتحرّك وبيهاجم':single.command?.action==='patrol'?' · في دورية استطلاع':'')):selected.length>1?'جاهزين للأوامر':'اختار العاملين أو الجيش من هنا';
  const waiting=Object.create(null);
  for(const u of game.units){
    if(u.team===0 && u.hp>0 && u.command?.action==='waitForWork') waiting[u.work.kind]=(waiting[u.work.kind]||0)+1;
  }
  const waitingText=stockKeys.filter(key=>waiting[key]).map(key=>labels[key]+' '+waiting[key]).join(' · ');
  $('waiting').textContent=waitingText?'عمال مستنيين · '+waitingText:'';
  $('waiting').hidden=!waitingText;
  for(const [id,mode] of [['order','command'],['attack-move','advance'],['patrol','patrol']]){
    $(id).classList.toggle('active',orderMode===mode);
    $(id).setAttribute('aria-pressed',String(orderMode===mode));
  }
  $('attack-move').disabled=Boolean(game.result);
  $('patrol').disabled=Boolean(game.result);
  for(const kind of Object.keys(structures)){
    $(kind).disabled=Boolean(game.result || game.paused || structures[kind].age>game.age || !available(structures[kind].cost));
    $(kind).classList.toggle('active',placement===kind);
    $(kind).setAttribute('aria-pressed',String(placement===kind));
  }
  const selectedCamp=single && selected.length===1 && (isCity(single) || militaryCamps.includes(single.kind))?single:null;
  const queue=selectedCamp?game.queue.filter(job=>job.camp===selectedCamp):game.queue;
  const first=queue[0];
  const active=new Set(queue.map(job=>job.camp)).size;
  $('queue').textContent=first?(first.resource?jobs[first.resource].label:labels[first.kind])+' · '+Math.ceil(first.left)+' ث'+(queue.length>1?' · +'+(queue.length-1):'')+(active>1?' · '+active+' مباني بتدرّب':''):'طابور التدريب فاضي';
  for(const kind of trainable){
    const spec=types[kind];
    $(kind).disabled=Boolean(game.result || game.paused || !trainingCamp(kind) || trainBlocker(kind) || game.queue.length>=8 || used+game.queue.length>=limit || Object.entries(spec.cost).some(([key,n])=>game.stock[key]<n));
  }
}
function hitAt(point,team){
  for(const u of [...game.units].reverse()){
    const mounted=u.kind==='rider'||u.kind==='chariot'||u.kind==='catapult'||u.kind==='convoy';
    const dx=(u.x-point.x)/(mounted?23:12),dy=(u.y-15-point.y)/(mounted?25:21);
    if(u.team===team && u.hp>0 && (team===0 || isVisible(u)) && dx*dx+dy*dy<1) return u;
  }
  return game.buildings.find(b=>b.team===team && b.hp>0 && (team===0 || isVisible(b)) && Math.abs(b.x-point.x)<38 && point.y>b.y-(b.kind==='keep'?100:61) && point.y<b.y+15);
}
function pointAt(event){
  const rect=map.getBoundingClientRect();
  return {x:(event.clientX-rect.left-offsetX)/fit,y:(event.clientY-rect.top-offsetY)/fit};
}
function inside({x,y}){return x>=0&&x<=WIDTH&&y>=0&&y<=HEIGHT;}
map.addEventListener('pointerdown',event=>{
  if(event.button!==0 || game.result) return;
  const point=pointAt(event);
  if(!inside(point)) return;
  if(placement){placeBuilding(point);return;}
  if(orderMode==='patrol'){setPatrolPoint(point);return;}
  if(orderMode){
    const mode=orderMode;
    orderMode=null;
    if(mode==='advance') setAttackMove(point);
    else commandAt(point,event.shiftKey);
    updateUI();
    return;
  }
  drag={start:point,end:point,add:event.shiftKey};
  map.setPointerCapture(event.pointerId);
});
map.addEventListener('pointermove',event=>{hoverPoint=pointAt(event);if(drag) drag.end=hoverPoint;});
map.addEventListener('pointerleave',()=>{hoverPoint=null;});
map.addEventListener('pointercancel',()=>{drag=null;});
map.addEventListener('pointerup',event=>{
  if(!drag || event.button!==0) return;
  const {start,add}=drag,end=pointAt(event);
  drag=null;
  let picked;
  if(distance(start,end)>6){
    const minX=Math.min(start.x,end.x),maxX=Math.max(start.x,end.x);
    const minY=Math.min(start.y,end.y),maxY=Math.max(start.y,end.y);
    picked=game.units.filter(u=>u.team===0 && u.x>=minX && u.x<=maxX && u.y>=minY && u.y<=maxY+11);
  }else{
    const target=hitAt(end,0);
    picked=target?[target]:[];
  }
  selection=add?[...new Set([...selection,...picked])]:picked;
  if(picked.length) gameAudio.sfx('select');
  updateUI();
});
map.addEventListener('contextmenu',event=>{event.preventDefault();if(placement || orderMode==='advance' || orderMode==='patrol'){placement=null;orderMode=null;patrolStart=null;updateUI();return;}commandAt(pointAt(event),event.shiftKey);});
function selectGroup(workers){
  selection=game.units.filter(u=>u.team===0 && (workers?u.kind==='worker':isSoldier(u)));
  updateUI();
}
// Numbered groups: Ctrl+digit stores the selection, the digit alone selects it again.
function controlGroup(slot,store){
  const groups=game.groups??={};
  if(store){
    groups[slot]=selection.filter(u=>u.team===0 && u.hp>0);
    notice(groups[slot].length?'المجموعة '+slot+' اتحفظت ('+groups[slot].length+'). اضغط '+slot+' عشان تختارها.':'المجموعة '+slot+' بقت فاضية.');
    return;
  }
  const members=(groups[slot]||[]).filter(u=>u.hp>0 && (game.units.includes(u) || game.buildings.includes(u)));
  groups[slot]=members;
  if(!members.length){notice('المجموعة '+slot+' فاضية. اختار وحدات واضغط Ctrl+'+slot+'.');return;}
  selection=members.slice();
  gameAudio.sfx('select');
  updateUI();
}
function togglePause(){if(!game.result){game.paused=!game.paused;updateUI();}}
$('pause').onclick=togglePause;
$('new').onclick=()=>reset(game.chapter);
$('replay').onclick=()=>reset(game.chapter);
$('next-mission').onclick=()=>{if(unlockedChapter>0) reset(1);};
$('campaign-chapter').onchange=()=>{
  const requested=Number($('campaign-chapter').value);
  if(Number.isInteger(requested)&&requested>=0&&requested<=unlockedChapter){freeOptions=null;reset(requested);}
  else $('campaign-chapter').value=String(game.chapter);
};
$('help').onclick=()=>$('guide').showModal();
$('open-chronicle').onclick=openMenu;
$('start-chronicle').onclick=()=>{
  freeOptions=null;
  activeCivilization=chosenCivilization;
  try{localStorage.setItem('rise-of-powers-civilization',activeCivilization);}catch{}
  $('chronicle').close();
  reset(0);
};
$('group').onchange=()=>{
  const key=$('group').value;
  if(!key) return;
  selection=game.units.filter(unit=>unit.team===0 && unit.hp>0 && (unit.kind===key || unit.profession===key));
  $('group').value='';
  if(!selection.length) notice('الفئة دي لسه مفيهاش وحدات.');
  else updateUI();
};
$('market-action').onchange=updateUI;
$('exchange').onclick=trade;
$('workers').onclick=()=>selectGroup(true);
$('army').onclick=()=>selectGroup(false);
$('order').onclick=()=>{
  placement=null;
  orderMode=orderMode==='command'?null:'command';
  updateUI();
};
$('patrol').onclick=()=>{
  if(game.result) return;
  if(!selection.some(unit=>unit.kind==='scout'&&unit.hp>0)){notice('اختار كشّاف عشان تبدأ الدورية.');return;}
  placement=null;
  patrolStart=null;
  orderMode=orderMode==='patrol'?null:'patrol';
  if(orderMode) notice('اختار أول نقطة في دورية الاستطلاع.');
  else updateUI();
};
$('attack-move').onclick=()=>{

  if(game.result) return;
  if(!selection.some(unit=>unit.unit && isSoldier(unit) && unit.hp>0)){
    notice('اختار جنود عشان تستخدم «تحرّك وهاجم».');
    return;
  }
  placement=null;
  orderMode=orderMode==='advance'?null:'advance';
  if(orderMode) notice('دوس على وجهة الجيش. Esc للإلغاء.');
  else updateUI();
};
for(const key of ['age-up',...Object.keys(upgrades)]) $(key).onclick=()=>startResearch(key);
for(const key of Object.keys(decrees)) $('decree-'+key).onclick=()=>issueDecree(key);
for(const kind of Object.keys(structures)) $(kind).onclick=()=>beginBuild(kind);
for(const kind of trainable) $(kind).onclick=()=>queueUnit(kind);
window.addEventListener('keydown',event=>{
  if(historyMode.handleKey(event)) return;
  if(camera.zoom>1 && !$('chronicle').open && !event.altKey && !event.metaKey && !event.ctrlKey && !$('guide').open && !(event.target instanceof HTMLSelectElement)){
    const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.code];
    if(direction){
      event.preventDefault();
      camera.x+=direction[0]*42/camera.zoom;
      camera.y+=direction[1]*42/camera.zoom;
      layoutCamera();
      return;
    }
  }
  const slot=/^Digit(\d)$/.exec(event.code)?.[1];
  if(slot && !event.altKey && !event.metaKey && !event.shiftKey && !$('guide').open && !$('chronicle').open && !(event.target instanceof HTMLSelectElement) && !(event.target instanceof HTMLInputElement)){
    event.preventDefault();
    if(!event.repeat) controlGroup(slot,event.ctrlKey);
    return;
  }
  if(event.repeat || event.altKey || event.metaKey || event.ctrlKey || $('guide').open || $('chronicle').open || event.target instanceof HTMLSelectElement) return;
  if(event.code==='Space' && event.target instanceof HTMLButtonElement) return;
  const hotkeys={KeyW:$('workers').onclick,KeyA:$('army').onclick,KeyM:$('order').onclick,KeyG:$('attack-move').onclick,KeyQ:$('worker').onclick,KeyE:$('guard').onclick,KeyK:$('scout').onclick,KeyP:$('patrol').onclick,KeyR:$('rider').onclick,KeyC:$('chariot').onclick,KeyV:$('catapult').onclick,KeyY:$('town').onclick,KeyF:$('farm').onclick,KeyT:$('tower').onclick,Space:togglePause,Escape:()=>{if(!placement && !orderMode){if(!$('chronicle').open)$('chronicle').showModal();return;}placement=null;orderMode=null;patrolStart=null;updateUI();}};
  if(hotkeys[event.code]){event.preventDefault();hotkeys[event.code]();}
});
function layoutCamera(rect=map.getBoundingClientRect()){
  camera.width=rect.width;
  camera.height=rect.height;
  const base=Math.min(rect.width/WIDTH,rect.height/HEIGHT);
  fit=Math.max(.001,base*camera.zoom);
  const halfW=Math.min(rect.width/(2*fit),WIDTH/2),halfH=Math.min(rect.height/(2*fit),HEIGHT/2);
  camera.x=clamp(camera.x,halfW,WIDTH-halfW);
  camera.y=clamp(camera.y,halfH,HEIGHT-halfH);
  offsetX=rect.width/2-camera.x*fit;
  offsetY=rect.height/2-camera.y*fit;
  $('zoom-level').textContent=Math.round(camera.zoom*100)+'%';
  $('zoom-out').disabled=camera.zoom<=1;
  $('zoom-in').disabled=camera.zoom>=2.35;
  $('fit-view').disabled=camera.zoom<=1;
}
function centerCamera(){
  camera.zoom=1;
  camera.x=WIDTH/2;
  camera.y=HEIGHT/2;
  layoutCamera();
}
function changeZoom(multiplier,event){
  if(drag) return;
  const rect=map.getBoundingClientRect();
  const cursor=event?{x:event.clientX-rect.left,y:event.clientY-rect.top}:{x:rect.width/2,y:rect.height/2};
  const world={x:(cursor.x-offsetX)/fit,y:(cursor.y-offsetY)/fit};
  const before=camera.zoom;
  camera.zoom=clamp(camera.zoom*multiplier,1,2.35);
  const nextFit=fit*camera.zoom/before;
  camera.x=world.x-(cursor.x-rect.width/2)/nextFit;
  camera.y=world.y-(cursor.y-rect.height/2)/nextFit;
  hoverPoint=null;
  layoutCamera(rect);
}
map.addEventListener('wheel',event=>{
  if(event.ctrlKey || game.result) return;
  event.preventDefault();
  const scale=event.deltaMode===1?14:event.deltaMode===2?90:1;
  changeZoom(Math.exp(-clamp(event.deltaY*scale,-340,340)*.002),event);
},{passive:false});
minimap.addEventListener('click',event=>{
  if(game.result || drag) return;
  const rect=minimap.getBoundingClientRect();
  if(!rect.width || !rect.height) return;
  camera.x=clamp((event.clientX-rect.left)/rect.width,0,1)*WIDTH;
  camera.y=clamp((event.clientY-rect.top)/rect.height,0,1)*HEIGHT;
  camera.zoom=Math.max(1.5,camera.zoom);
  hoverPoint=null;
  layoutCamera();
});
$('zoom-in').onclick=()=>changeZoom(1.25);

$('zoom-out').onclick=()=>changeZoom(.8);
$('fit-view').onclick=centerCamera;
function resize(){

  const rect=map.getBoundingClientRect();
  ratio=Math.min(2,window.devicePixelRatio||1);
  map.width=Math.round(rect.width*ratio);map.height=Math.round(rect.height*ratio);
  layoutCamera(rect);
}
const historicalData=(()=>{
  const resources={food:'الغذاء',wood:'الأخشاب',grain:'الحبوب',seed:'البذور',stone:'الحجر',clay:'الطين',oil:'الزيت',gold:'الذهب',water:'المياه'};
  const chapters=[
    {title:'البذرة الأولى',date:'الهلال الخصيب · نحو 7000 ق.م',theme:'seed',color:'#8b8d58',earth:'#b28956',water:false,
      intro:'من الحبوب اللي في إيدك، جزء هيأكّل القرية النهارده، وجزء ممكن يزرع لها سنة جاية.',
      stock:{grain:12,food:27,wood:12,seed:0},depot:'مأوى القرية',build:{kind:'granary',name:'مخزن حبوب',cost:{wood:14},time:9},
      sites:[['grain',340,231,'حبوب برّية'],['wood',490,144,'قصب وأخشاب'],['food',273,438,'غذاء بري للإنقاذ']],
      landmark:[522,392,'حقل القرية']},
    {title:'حجر على النيل',date:'مصر · عصر الدولة القديمة',theme:'nile',color:'#c4a866',earth:'#d1b176',water:'nile',
      intro:'يد الكاتب بتسجّل الحصاد على البردي. في الضفة التانية عمّال مستنيين أول حمولة حجر.',
      stock:{food:31,wood:23,stone:0},depot:'مخزن الضفة',build:{kind:'pier',name:'مرسى نقل',cost:{wood:16},time:8},
      sites:[['food',329,362,'حقول الفيضان'],['stone',444,147,'محجر الحجر'],['wood',217,395,'قصب وأخشاب']],
      landmark:[750,293,'موقع المشروع الحجري']},
    {title:'رسالة إلى نينوى',date:'آشور الحديثة · القرن السابع ق.م تقريبًا',theme:'assyria',color:'#9d8360',earth:'#c09a72',water:false,
      intro:'يد تُسلّم لوحًا مختومًا. طريق نينوى يمر بين محطتين، والرسول محتاج يوصل قبل انقطاع الإمدادات.',
      stock:{food:29,wood:40,clay:5},depot:'بوابة نينوى',build:{kind:'station',name:'محطة رسل',cost:{wood:12},time:8,max:2},
      sites:[['wood',337,157,'أخشاب المحطات'],['food',301,387,'حقول القرى'],['clay',464,438,'طين الأختام']],
      landmark:[762,239,'المدينة التابعة']},
    {title:'مياه بابل',date:'بابل الحديثة · القرن السادس ق.م تقريبًا',theme:'babylon',color:'#9a925c',earth:'#bc9d70',water:'canals',
      intro:'على اللوح الطيني حصتان للماء. الحيّان وبساتين التمر بيطلبوا أكتر من اللي القناة تقدر تشيله.',
      stock:{food:29,wood:24,clay:14,water:6},depot:'مخزن البوابة',build:{kind:'canal',name:'بوابة ري',cost:{wood:10,clay:10},time:9},
      sites:[['food',335,405,'بساتين التمر'],['clay',396,152,'طين الآجر'],['wood',240,436,'جريد النخل']],
      landmark:[744,320,'الحيّان والبساتين']},
    {title:'ثمن الشراع',date:'مدن إغريقية · العصر الكلاسيكي',theme:'greece',color:'#a2a276',earth:'#c5ac82',water:'sea',
      intro:'صانع الفخّار بيسدّ جرار الزيت. السفينة لسه على الرصيف، ومخزون الحبوب عند أهل الميناء بيقل.',
      stock:{food:24,wood:20,oil:0,gold:12},depot:'الأغورا',build:{kind:'harbor',name:'رصيف تجاري',cost:{wood:12},time:8},
      sites:[['oil',416,175,'بستان الزيتون'],['wood',278,155,'أخشاب للسفن'],['food',337,442,'حبوب الميناء']],
      landmark:[761,380,'ميناء الحبوب']},
    {title:'الماء إلى روما',date:'روما · العصر الإمبراطوري المبكر',theme:'rome',color:'#8a9b70',earth:'#b5a18a',water:false,
      intro:'المسّاح بيرسم خط المياه. الطريق المباشر محتاج أقواس أغلى، والطريق الملتف بياخد وقت وعمال أكتر.',
      stock:{food:33,wood:25,stone:15,water:0},depot:'منتدى المدينة',build:{kind:'aqueduct',name:'قسم قناة مياه',cost:{stone:12,wood:6},time:10,max:2},
      sites:[['stone',423,136,'محجر الأقواس'],['wood',314,398,'أخشاب السقالات'],['food',190,440,'سوق الحيين']],
      landmark:[746,310,'أحياء روما']}
  ];
  return {resources,chapters};
})();
const historyMode=(()=>{
  const {resources,chapters}=historicalData;
  const W=920,H=550,home={x:184,y:287},bridge={x:633,y:276};
  const key='rise-of-power-history-v1', progressKey='rise-of-power-chapters-v1';
  const screen=$('history-screen'), stage=$('hist-canvas'), view=stage.getContext('2d');
  const mini=$('hist-mini'), preview=mini.getContext('2d');
  const ground=document.createElement('canvas');ground.width=W;ground.height=H;
  const land=ground.getContext('2d');
  let h=null,unlocked=read(progressKey,0),intro=false,mode='',selected=[],drag=null,pointer=null,last=0,stamp=0,stockMarkup='';
  // Story resources use their own pictures; food, wood and gold keep the line icons of the main game.
  const resourceIcon=k=>storyResources.includes(k)?'<span class="hist-res-art" aria-hidden="true" style="'+artStyle(art.resource(k))+'"></span>':iconMarkup(iconShapes[k]?k:'food');
  // One portrait per family, used by both the map figure and the selection card.
  const familyPortrait=['farmer','artisan','farmer','courier'];
  const familyRole=id=>familyPortrait[Number(String(id).slice(1))]||'farmer';
  let fit=1,ox=0,oy=0,scale=1,zoom=1,center={x:W/2,y:H/2};
  const ids=['آرا','نِدا','تارا','إيل'];
  const occupations=['مزارع','عامل بناء','جامع مؤن','عامل نقل'];
  const names=(obj)=>obj.map(o=>o.id);
  const data=()=>chapters[h.chapter];
  const terminal=()=>Boolean(h?.result);
  function read(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback;}catch{return fallback;}}
  function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}
  function save(manual=false){
    if(!h) return false;
    const ok=write(key,h);
    if(manual) alert(ok?'الماتش اتحفظ.':'المتصفح منع الحفظ المحلي.');
    return ok;
  }
  function restore(){
    const record=read(key,null);
    if(!record||record.version!==1||!chapters[record.chapter]||!Array.isArray(record.units)||!Array.isArray(record.buildings))return null;
    if (!record.buildLedgerVersion) {
      // Earlier builds checked affordability but never debited construction costs.
      const allowed = chapters[record.chapter].stock;
      for (const key of Object.keys(record.stock)) {
        if (!Object.hasOwn(allowed, key)) delete record.stock[key];
      }
      for (const building of record.buildings) building.cost = {};
      record.buildLedgerVersion = 1;
    }
    record.paused=false;
    return record;
  }
  function sound(kind,point){ if(typeof gameAudio!=='undefined') gameAudio.play(kind,point); }
  function alert(message){h.message=message;h.messageUntil=h.time+5;}
  function init(chapter){
    const p=chapters[chapter];
    return {version:1,buildLedgerVersion:1,chapter,time:0,speed:1,paused:false,step:0,result:'',message:'',messageUntil:0,serial:0,
      night:chapter===0?{phase:'arrival',camp:'spring',jobs:['water','shelter','field','field']}:null,
      stock:{...p.stock},delivered:{},flags:{selected:false,choice:null,harvestAt:null,harvested:false,firstGrain:0,waterHeld:0},journey:null,deadline:chapter===1?180:chapter===2?170:chapter===4?175:0,
      units:Array.from({length:4},(_,i)=>({id:'u'+i,x:232+i*24,y:302+(i%2)*28,name:chapter===0?ids[i]:['مزارع','بنّاء','جامع مؤن','ناقل'][i],role:occupations[i],command:null,walk:0})),buildings:[],lastFood:0,hunger:0,
      seen:Array(24*15).fill(false)};
  }
  function updateTimeline(){
    $('timeline-options').innerHTML=chapters.map((p,i)=>'<button id="chapter-hist-'+i+'" '+(i>unlocked?'disabled':'')+'>'+p.title+'<small>'+p.date+'</small></button>').join('');
    chapters.forEach((_,i)=>{$('chapter-hist-'+i).onclick=()=>{if(i<=unlocked) open(i,false,true);};});
    $('menu-continue').disabled=!restore();
  }
  function open(chapter=0,resume=false,confirmReplacement=false){
    if(confirmReplacement){
      const saved=restore();
      if(saved && !window.confirm('بدء فصل «'+chapters[chapter].title+'» هيستبدل حفظ «'+chapters[saved.chapter].title+'». تكمّل؟')) return false;
    }
    h=resume?restore():init(chapter);
    if(!h) return false;
    storyMotionSheet(h.chapter);
    gameAudio.setMood('story');gameAudio.setScene({water:data().water,birds:true});
    screen.hidden=false;document.body.classList.add('historical');
    if($('chronicle').open) $('chronicle').close();
    selected=[];drag=null;mode='';pointer=null;last=0;stamp=0;stockMarkup='';zoom=1;center={x:W/2,y:H/2};intro=!resume&&!terminal();
    $('hist-choice').innerHTML='';
    $('hist-choice').setAttribute('data-key','');
    Object.assign(home,camps[h.night?.phase==='done'?h.night.camp:'spring'].point);
    $('hist-night').hidden=true;
    $('hist-start').disabled=false;
    makeTerrain();layout();
    if(resume && h.night && h.night.phase!=='done'){intro=true;showIntro();if(h.night.phase==='planning')showNight();}
    else if(intro) showIntro();
    else if(h.chapter===0 && h.valley && h.valley.phase!=='settled') $('hist-splash').hidden=true;
    else if(h.result) showEnd();
    else $('hist-splash').hidden=true;
    if(!resume) save();
    update();
    return true;
  }
  function close(){
    if(h) save();
    screen.hidden=true;document.body.classList.remove('historical');
    updateTimeline();
    openMenu();
    resize();
  }
  function showIntro(){
    const p=data();
    $('hist-story-art').setAttribute('data-art',['cover','egypt','assyria','babylon','greece','rome'][h.chapter]);
    $('hist-splash').hidden=false;$('hist-splash-date').textContent=p.date+' · حكاية متخيّلة';
    $('hist-splash-title').textContent=p.title;$('hist-splash-text').textContent=p.intro+(h.valley?.phase==='settled'?' · من سجل الوادي: '+valleySummary():'');
    $('hist-start').textContent='ابدأ الفصل';$('hist-start').hidden=false;$('hist-skip').hidden=false;$('hist-next').hidden=true;
  }
  const camps={
    spring:{name:'جنب العين',point:{x:184,y:287},trip:30,field:2},
    field:{name:'جنب الحقل',point:{x:424,y:342},trip:60,field:3}
  };
  const nightJobs={water:'جلب الماء',shelter:'تجهيز المأوى',field:'تجهيز التربة',forage:'جمع غذاء بري'};
  function nightTotals(n){
    const camp=camps[n.camp], count=job=>n.jobs.filter(j=>j===job).length;
    return {trips:count('water')*(60/camp.trip),beds:count('shelter')*4,
      field:count('field')*camp.field,food:count('forage')*4};
  }
  function showNight(){
    const n=h.night,panel=$('hist-night');
    $('hist-splash-title').textContent='أول ليلة';
    $('hist-splash-text').textContent='فاضل ساعة للنور ما يختفي. كل أسرة تختار شغلانة. رحلة العين تجيب حصتين، وأسرة واحدة تجهّز مأوى للأربع أسر. كل أسرة محتاجة حصة ماء ووجبة.';
    panel.hidden=false;
    panel.innerHTML='<label>مكان المأوى <select id="night-camp">'+Object.entries(camps).map(([k,c])=>'<option value="'+k+'">'+c.name+'</option>').join('')+'</select></label> '+
      ids.map((name,i)=>'<label>أسرة '+name+' <select id="night-job-'+i+'">'+Object.entries(nightJobs).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label> ').join('')+'<p id="night-report" aria-live="polite"></p>';
    function previewNight(){
      const t=nightTotals(n),c=camps[n.camp];
      $('night-report').textContent='رحلة العين '+c.trip+' دقيقة · الرحلات '+t.trips+' · الماء '+(2*t.trips)+'/4 · أماكن النوم '+t.beds+'/4 · المؤن '+(counter('food')+t.food)+'/4 · تجهيز التربة يضيف '+t.field+' غذاء للحصاد.';
      $('hist-start').disabled=t.trips<2||t.beds<4||counter('food')+t.food<4;
    }
    const selector=$('night-camp');selector.value=n.camp;
    selector.onchange=()=>{n.camp=selector.value;previewNight();save();};
    n.jobs.forEach((job,i)=>{const el=$('night-job-'+i);el.value=job;
      el.onchange=()=>{n.jobs[i]=el.value;previewNight();save();};});
    $('hist-start').textContent='اقضِ الليلة';$('hist-skip').hidden=true;
    previewNight();
  }
  function finishIntro(){
    if(h.night?.phase==='arrival'){
      h.night.phase='planning';showNight();save();return;
    }
    if(h.night?.phase==='planning'){
      const n=h.night,t=nightTotals(n);
      if(t.trips<2||t.beds<4||counter('food')+t.food<4)return;
      n.phase='done';n.harvestBonus=t.field;
      h.stock.food=Math.min(limit('food'),counter('food')+t.food-4);
      const point=camps[n.camp].point;
      for(const u of h.units){u.x+=point.x-home.x;u.y+=point.y-home.y;}
      Object.assign(home,point);makeTerrain();reveal();
      $('hist-night').hidden=true;save();
    }
    intro=false;$('hist-splash').hidden=true;alert('اضغط على الهدف عشان تعرف الخطوة أو تروح لمكانها.');update();
  }
  function finish(win,reason){
    if(h.result)return;
    h.result=win?'win':'loss';h.reason=reason;
    if(win){
      if(h.chapter!==0)unlocked=Math.max(unlocked,Math.min(chapters.length-1,h.chapter+1));
      write(progressKey,unlocked);gameAudio.setMood('victory');
    }else sound('alarm');
    save();showEnd();updateTimeline();update();
  }
  function showEnd(){
    const p=data(),win=h.result==='win';
    $('hist-story-art').setAttribute('data-art',['cover','egypt','assyria','babylon','greece','rome'][h.chapter]);
    $('hist-splash').hidden=false;$('hist-splash-date').textContent=p.date;
    $('hist-splash-title').textContent=win?'اكتمل فصل '+p.title:'الفصل انتهى';
    $('hist-splash-text').textContent=h.reason;
    $('hist-start').hidden=false;$('hist-start').textContent='العب الفصل تاني';$('hist-skip').hidden=true;
    $('hist-next').textContent=h.chapter===0 && h.valley?.phase!=='settled'?'الجيل التالي في الوادي':'الفصل التالي';
    $('hist-next').hidden=!win||h.chapter===chapters.length-1;
  }
  const villages=['القرية العليا','قرية المرعى','قرية المصب'];
  const trades={water:'صناعة الأوعية',shelter:'النجارة',field:'العناية بالتربة',forage:'جمع المؤن'};
  // The next generation lives on the line of seeds reserved in the first season: each seed leaves
  // three food after the families ate, and every two leave one grain, the rates of the first harvest.
  const nextSeason=seed=>({seed,food:seed*3,grain:Math.floor(seed/2)});
  function seasonReport(){
    const s=h.valley.harvest;
    if(!s)return '';
    return s.seed?'البذور المحجوزة '+s.seed+'، فالجيل الجديد لقى في المخزن '+s.food+' غذاء و'+s.grain+' حبوب. ':'ماحجزتش بذور، فالجيل الجديد لقى المخزن من غير غذاء ولا حبوب. ';
  }
  function valleySummary(){
    const v=h.valley;
    return seasonReport()+v.apprentice+' ورث مهارة '+v.skill+'. '+v.grazing+' في قرية المرعى. دخل المخزن '+v.wool+' صوف. '+v.agreement+'. حصص الماء من أعلى الوادي للمصب '+v.water.join(' / ')+'.';
  }
  function beginGeneration(){
    const storehouse=completed('granary')[0];
    h.valley={phase:'train',camp:{...home},granary:storehouse?{x:storehouse.x,y:storehouse.y}:null,
      grazing:'',water:[0,0,0]};
    $('hist-splash').hidden=true;save();update();
  }
  function valleyChoices(){
    const v=h.valley,frame=$('hist-choice');
    frame.hidden=false;
    if(frame.dataset.key==='valley-'+v.phase)return;
    frame.setAttribute('data-key','valley-'+v.phase);
    const corridorWood=v.skill===trades.shelter?3:4;
    let title,detail,options;
    if(v.phase==='train'){
      title='مين هيعلّم الجيل الجديد؟';
      detail='عدّى موسم الحصاد. اختار أسرة تفرّغ حد للتدريب مقابل حصتين من الغذاء. بعد عشرين سنة هنرجع لنفس المخزن.';
      options=ids.map((name,i)=>[String(i),'أسرة '+name+' · '+trades[h.night?.jobs?.[i]||'field']]);
    }else if(v.phase==='graze'){
      title='بعد عشرين سنة · القطيع عند حقل الجار';
      detail=seasonReport()+v.apprentice+' اتعلّم '+v.skill+'. اختار بين ممر حوالين الحقل وحصّة للراعي المشترك.';
      options=[['path','جهّز ممر رعي · '+corridorWood+' خشب'],['share','اتفق مع راعٍ مشترك · 3 غذاء']];
    }else if(v.phase==='trade'){
      title='يوم السوق · أول تبادل';
      detail='أهل المرعى وصلوا بالصوف. المكيال المتفق عليه حصتين من الحبوب أو ثلاث حصص غذاء مقابل جزة صوف. أمين المخزن يسجّل اللي خرج واللي دخل.';
      options=[['grain','سلّم مكيال حبوب'],['meal','سلّم ثلاث حصص غذاء']];
    }else if(v.phase==='water'){
      title='مجلس القرى الثلاث · موسم شحيح';
      detail='كل قرية محتاجة حصتين. المتاح ست حصص. فتح البوابة من فوق يدي العليا 3 والمرعى 2 والمصب 1. الدور المتساوي يدي كل قرية حصتين.';
      options=[['turns','قسّم أدوار البوابة بالتساوي'],['upstream','افتح من أعلى الوادي']];
    }else{
      title='أهل المصب مستنيين الميه';
      detail='وصلت حصة واحدة من أصل اتنين. اختار تعويض المصب من فائض العليا قبل تثبيت الاتفاق.';
      options=[['release','حوّل الحصة الزيادة من العليا للمصب']];
    }
    const phase=v.phase;
    $('hist-objective').textContent=title;$('hist-progress').textContent=detail;
    frame.innerHTML=options.map(([id,label])=>'<button id="valley-'+id+'">'+label+'</button>').join('');
    const costs=v.phase==='train'?[['food',2]]:v.phase==='graze'?[['wood',corridorWood],['food',3]]:v.phase==='trade'?[['grain',2],['food',3]]:[];
    options.forEach(([id],i)=>{
      const cost=costs.length?costs[Math.min(i,costs.length-1)]:null;
      const btn=$('valley-'+id);btn.disabled=!!cost && counter(cost[0])<cost[1];
      btn.onclick=()=>{
        if(v.phase!==phase || cost && counter(cost[0])<cost[1])return;
        if(cost)h.stock[cost[0]]-=cost[1];
        if(phase==='train'){
          const i=Number(id);
          v.skill=trades[h.night?.jobs?.[i]||'field'];v.apprentice='متدرّب أسرة '+ids[i];
          h.units[i].name=v.apprentice;h.units[i].role=v.skill;
          if(h.flags.initialSeed!==undefined){
            v.harvest=nextSeason(h.flags.initialSeed);
            h.stock.food=v.harvest.food;h.stock.grain=v.harvest.grain;
          }
          v.phase='graze';
        }else if(phase==='graze'){
          v.grazing=id==='path'?'حق مرور القطيع حول الحقل':'حق الرعي المشترك';v.phase='trade';
        }else if(phase==='trade'){
          v.exchange={resource:cost[0],paid:cost[1]};v.wool=1;v.phase='water';
        }else{
          v.agreement=id==='turns'?'دور ثابت لكل قرية':id==='release'?'رد فائض العليا للمصب':'الأولوية للقرية العليا';
          v.water=id==='upstream'?[3,2,1]:[2,2,2];
          v.phase=v.water[2]<2?'repair':'settled';
          if(v.phase==='settled'){
            unlocked=Math.max(unlocked,1);write(progressKey,unlocked);
            h.reason+=' '+valleySummary();showEnd();
          }
        }
        save();update();
      };
    });
    if(costs.length && costs.every(([k,n])=>counter(k)<n)){
      const recovery=document.createElement('button');recovery.id='valley-forage';recovery.textContent='اجمع 3 غذاء بري في يوم إضافي';frame.appendChild(recovery);
      recovery.onclick=()=>{if(v.phase!==phase||!costs.every(([k,n])=>counter(k)<n))return;
        h.stock.food+=3;h.time+=9;frame.setAttribute('data-key','');save();update();};
    }
  }
  function sites(){
    return data().sites.map(([kind,x,y,label],index)=>({id:'n'+index,kind,x,y,label}));
  }
  function byId(id){return [...h.buildings,...sites()].find(x=>x.id===id);}
  function completed(kind){return h.buildings.filter(b=>b.kind===kind&&b.progress>=1);}
  function depot(source,node){
    const options=completed('granary');
    if(!options.length)return {...home,id:'home'};
    const closest=options.reduce((a,b)=>distance(source,b)<distance(source,a)?b:a);
    return h.chapter===0 && (node?.kind==='grain'||node?.kind==='food')?closest:distance(source,closest)<distance(source,home)?closest:{...home,id:'home'};
  }
  function limit(kind){
    return h.chapter===0&&kind==='grain'?completed('granary').length?90:28:h.chapter===0&&kind==='food'?58:120;
  }
  function counter(key){return h.stock[key]||0;}
  function afford(cost){return Object.entries(cost).every(([k,v])=>counter(k)>=v);}
  function charge(cost){for(const [k,v] of Object.entries(cost))h.stock[k]-=v;}
  // A full stride spans 32 world pixels, independent of frame rate and path turns.
  function advanceStride(unit,dx,movement){
    if(!(movement>0))return;
    unit.moving=true;
    if(Math.abs(dx)>movement*.08)unit.facing=Math.sign(dx);
    unit.walk=((unit.walk||0)+movement/32)%1;
  }
  function near(unit,point,dt,range){
    const d=distance(unit,point);
    if(d<=range)return true;
    const movement=Math.min(d,68*dt),dx=(point.x-unit.x)*movement/d;
    unit.x+=dx;unit.y+=(point.y-unit.y)*movement/d;
    advanceStride(unit,dx,movement);
    return false;
  }
  function onWater(point){
    if(data().water==='nile')return point.x>=585&&point.x<=677;
    if(data().water==='sea')return point.x>=560;
    if(data().water==='canals')return point.y>=201&&point.y<=220&&point.x>459;
    return false;
  }
  // The nearest water to a dock on the same bank: cargo is hauled overland to here before sailing.
  function shore(p){
    if(data().water==='nile')return {x:p.x<631?585:677,y:p.y};
    if(data().water==='sea')return {x:560,y:p.y};
    return p;
  }
  function pathLength(route){let s=0;for(let i=1;i<route.length;i++)s+=distance(route[i-1],route[i]);return s;}
  // A voyage starts at the finished dock instead of the fixed launch point it was tuned from, and keeps
  // that tuned pace, so a dock far from the water makes the trip longer and one beside it shorter.
  function voyage(dock,launchPoint,legs,duration,back=false){
    const start=[dock,shore(dock)],reference=[launchPoint,...legs,...(back?[launchPoint]:[])];
    const route=[...start,...legs,...(back?[...start].reverse():[])].map(p=>({x:p.x,y:p.y}));
    return [route,duration*pathLength(route)/pathLength(reference)];
  }
  // Story paths: a coarse grid walls off water (except the Nile bridge) and finished buildings.
  // Units follow A* routes, so a row of buildings can no longer trap a worker in a detour loop.
  const CELL=10,GW=Math.ceil(W/CELL),GH=Math.ceil(H/CELL),BLOCK=24;
  let navKey='',navGrid=null;
  const routes=new WeakMap();
  const cellOf=p=>Math.max(0,Math.min(GH-1,Math.floor(p.y/CELL)))*GW+Math.max(0,Math.min(GW-1,Math.floor(p.x/CELL)));
  const centerOf=i=>({x:(i%GW)*CELL+CELL/2,y:Math.floor(i/GW)*CELL+CELL/2});
  function crossing(p){return data().water==='nile'&&Math.abs(p.y-bridge.y)<=10;}
  function blockers(extra){return h.buildings.filter(b=>b.progress>=1).concat(extra?[extra]:[]);}
  function buildGrid(list){
    const grid=new Uint8Array(GW*GH);
    for(let i=0;i<grid.length;i++){
      const p=centerOf(i);
      if(onWater(p)&&!crossing(p)){grid[i]=1;continue;}
      if(list.some(b=>distance(b,p)<BLOCK))grid[i]=2;
    }
    return grid;
  }
  function nav(){
    const key=h.chapter+'|'+blockers().map(b=>b.id).join(',');
    if(key!==navKey){navKey=key;navGrid=buildGrid(blockers());}
    return navGrid;
  }
  // Cells a unit may enter: open ground, plus the footprint of the building it is heading to.
  function passable(grid,i,goal){
    if(!grid[i])return true;
    return grid[i]===2&&goal&&distance(centerOf(i),goal)<BLOCK+CELL;
  }
  function nearestOpen(grid,from){
    const seen=new Uint8Array(grid.length),queue=[from];seen[from]=1;
    for(let k=0;k<queue.length;k++){
      const i=queue[k];if(!grid[i])return i;
      for(const n of [i-1,i+1,i-GW,i+GW]) if(n>=0&&n<grid.length&&!seen[n]&&Math.abs(n%GW-i%GW)<=1){seen[n]=1;queue.push(n);}
    }
    return from;
  }
  function findRoute(grid,from,to,goal){
    let start=cellOf(from);if(!passable(grid,start,goal))start=nearestOpen(grid,start);
    const end=cellOf(to);if(!passable(grid,end,goal))return null;
    const cost=new Float32Array(grid.length).fill(Infinity),prev=new Int32Array(grid.length).fill(-1),done=new Uint8Array(grid.length);
    const ex=end%GW,ey=Math.floor(end/GW),guess=i=>{const dx=Math.abs(i%GW-ex),dy=Math.abs((i/GW|0)-ey);return dx+dy-.586*Math.min(dx,dy);};
    // Binary heap of [priority, cell]: a full search of the grid stays under a millisecond.
    const heap=[];
    const push=(f,i)=>{heap.push([f,i]);let k=heap.length-1;while(k){const up=(k-1)>>1;if(heap[up][0]<=heap[k][0])break;[heap[up],heap[k]]=[heap[k],heap[up]];k=up;}};
    const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let k=0;for(;;){const l=2*k+1,r=l+1;let m=k;
      if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===k)break;[heap[m],heap[k]]=[heap[k],heap[m]];k=m;}}return top[1];};
    cost[start]=0;push(guess(start),start);
    while(heap.length){
      const i=pop();
      if(i===end)break;
      if(done[i])continue;done[i]=1;
      const x=i%GW,y=Math.floor(i/GW);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy)continue;
        const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=GW||ny>=GH)continue;
        const n=ny*GW+nx;if(done[n]||!passable(grid,n,goal))continue;
        if(dx&&dy&&(!passable(grid,y*GW+nx,goal)||!passable(grid,ny*GW+x,goal)))continue;
        const c=cost[i]+(dx&&dy?1.414:1);
        if(c<cost[n]){cost[n]=c;prev[n]=i;push(c+guess(n),n);}
      }
    }
    if(start!==end&&prev[end]<0)return null;
    const cells=[];for(let i=end;i>=0&&i!==start;i=prev[i])cells.push(i);
    cells.reverse();
    return cells;
  }
  function clearPath(grid,a,b,goal){
    const steps=Math.ceil(distance(a,b)/4);
    for(let k=1;k<=steps;k++){const i=cellOf({x:a.x+(b.x-a.x)*k/steps,y:a.y+(b.y-a.y)*k/steps});if(!passable(grid,i,goal))return false;}
    return true;
  }
  function plan(grid,from,to,goal){
    const cells=findRoute(grid,from,to,goal);
    if(!cells)return null;
    const points=cells.map(centerOf);points[points.length-1]={x:to.x,y:to.y};
    // Keep only the corners: from each anchor jump to the farthest point still in plain sight.
    const smooth=[];let anchor=from,k=0;
    while(k<points.length){
      let far=k;
      for(let j=Math.min(points.length-1,k+24);j>k;j--) if(clearPath(grid,anchor,points[j],goal)){far=j;break;}
      smooth.push(points[far]);anchor=points[far];k=far+1;
    }
    return smooth;
  }
  function walkPoint(unit,target){
    const grid=nav();
    const goal=h.buildings.find(b=>b.progress>=1&&distance(b,target)<BLOCK);
    const key=navKey+'|'+Math.round(target.x)+','+Math.round(target.y);
    let route=routes.get(unit);
    if(!route||route.key!==key){route={key,points:plan(grid,unit,target,goal)||[target]};routes.set(unit,route);}
    while(route.points.length>1&&distance(unit,route.points[0])<5)route.points.shift();
    return route.points[0]||target;
  }
  // A new building may not cut any resource site off from the forum.
  let routeCheck={key:'',ok:true};
  function keepsRoutes(point){
    nav();
    const key=navKey+'|'+h.buildings.length+'|'+cellOf(point);
    if(routeCheck.key===key)return routeCheck.ok;
    routeCheck={key,ok:checkRoutes(point)};
    return routeCheck.ok;
  }
  function checkRoutes(point){
    const reach=grid=>{
      const seen=new Uint8Array(grid.length),start=nearestOpen(grid,cellOf(home)),queue=[start];seen[start]=1;
      for(let k=0;k<queue.length;k++){const i=queue[k],x=i%GW;
        for(const n of [i-1,i+1,i-GW,i+GW]) if(n>=0&&n<grid.length&&!seen[n]&&Math.abs(n%GW-x)<=1&&!grid[n]){seen[n]=1;queue.push(n);}}
      return seen;
    };
    const now=nav(),next=buildGrid(blockers({x:point.x,y:point.y}));
    const before=reach(now),after=reach(next);
    const targets=[...sites(),...h.buildings.filter(b=>b.progress<1)];
    return targets.every(t=>!before[nearestOpen(now,cellOf(t))]||after[nearestOpen(next,cellOf(t))]);
  }
  function move(unit,target,dt,r=9){
    if(distance(unit,target)<=r)return true;
    near(unit,walkPoint(unit,target),dt,1);
    return false;
  }
  function availableBuild(){return data().build;}
  function canPlace(point){
    return point.x>35&&point.x<W-35&&point.y>48&&point.y<H-28&&!onWater(point)&&
      distance(point,home)>63&&sites().every(n=>distance(n,point)>46)&&h.buildings.every(b=>distance(b,point)>53)&&keepsRoutes(point)&&
      (h.chapter!==1||point.x>380);
  }
  function buildAt(point){
    const spec=availableBuild();
    if(h.buildings.filter(b=>b.kind===spec.kind).length>=(spec.max||1)){alert('وصلت لعدد المباني المطلوب هنا.');return;}
    if(!canPlace(point)){alert('اختار أرض فاضية بعيد عن المباني والمياه.');return;}
    if(!afford(spec.cost)){
      const missing=Object.entries(spec.cost).filter(([key,need])=>counter(key)<need)
        .map(([key,need])=>(need-counter(key))+' '+resources[key]);
      alert('ناقصك '+missing.join(' و')+' لبناء '+spec.name+'.');return;
    }
    const people=h.units.filter(u=>selected.includes(u.id));
    const worker=(people.length?people:h.units).reduce((a,b)=>distance(a,point)<distance(b,point)?a:b);
    charge(spec.cost);
    const building={id:'b'+(++h.serial),kind:spec.kind,x:point.x,y:point.y,progress:0,time:spec.time,cost:{...spec.cost},label:spec.name};
    h.buildings.push(building);
    const plan={action:'build',target:building.id};
    // A worker already on a construction site finishes it first; the new site waits in its queue.
    const busy=worker.command?.action==='build'&&byId(worker.command.target)?.progress<1;
    if(busy)(worker.orders??=[]).push(plan);
    else{worker.orders=[];worker.command=plan;worker.status='بينقل مواد البناء';}
    mode='';alert('اتحجز موقع '+spec.name+(busy?'. العامل هيبنيه بعد اللي في إيده.':'.')); update();
  }
  function cancelBuilding(){
    const building=h.buildings.find(b=>selected.includes(b.id)&&b.progress<1);
    if(!building)return;
    const amount=Object.entries(building.cost).map(([k,v])=>{
      const refunded=Math.floor(v*(1-building.progress)*.75);h.stock[k]+=refunded;return refunded+' '+resources[k];
    });
    h.buildings=h.buildings.filter(b=>b!==building);
    for(const u of h.units) if(u.command?.target===building.id) u.command=null;
    selected=[];alert(amount.length?'اتلغى البناء. استردّيت '+amount.join(' و')+'.':'اتلغى البناء القديم. لم تُدفع مواد عند إنشائه.');update();
  }
  function order(point,append=false){
    if(mode==='build'){buildAt(point);return;}
    // An unfinished site is already paid for, so any worker sent to it just builds.
    const unfinished=h.buildings.find(b=>b.progress<1&&distance({x:b.x,y:b.y-10},point)<28);
    const found=!unfinished&&sites().find(n=>distance(n,point)<36);
    const work=h.units.filter(u=>selected.includes(u.id));
    if(!work.length){alert('اختار عامل الأول.');return;}
    if(!found&&!unfinished&&onWater(point)){alert('المكان جوّه المية. اختار أرض أو استخدم المرسى لنقل الشحنة.');return;}
    sound('order');
    work.forEach((u,i)=>{
      const plan=unfinished?{action:'build',target:unfinished.id}:found?{action:'collect',node:found.id,load:0,phase:'out'}:{action:'move',x:point.x+(i%2)*13,y:point.y+Math.floor(i/2)*13};
      if(append && u.command){(u.orders??=[]).push(plan);return;}
      u.status='بيتحرك';u.orders=[];u.command=plan;
    });
    mode='';update();
  }
  function gather(u,c,dt){
    const node=byId(c.node);
    if(!node){u.command=null;return;}
    if(c.phase==='back'){
      const receiving=depot(u,node);
      if(!move(u,receiving,dt,23)){u.status='بيحمل '+resources[node.kind]+' لـ'+(receiving.label||data().depot);return;}
      const room=Math.max(0,limit(node.kind)-counter(node.kind));
      if(!room){u.status='المخزن ممتلئ';return;}
      const amount=Math.min(room,Math.floor(c.load));
      h.stock[node.kind]=counter(node.kind)+amount;h.delivered[node.kind]=(h.delivered[node.kind]||0)+amount;
      c.load-=amount;
      if(!c.load){
        if(u.orders?.length)u.command=null;
        else c.phase='out';
      }
      u.status='سلّم '+amount+' '+resources[node.kind]; sound('deposit');
      if(h.chapter===0&&node.kind==='grain') h.flags.firstGrain=h.delivered.grain;
      return;
    }
    if(!move(u,node,dt,22)){u.status='رايح يجمع '+resources[node.kind];return;}
    u.working=true;
    if(Math.abs(node.x-u.x)>1)u.facing=Math.sign(node.x-u.x);
    u.status='بيجمع '+resources[node.kind];
    c.load=Math.min(6,c.load+dt*3);
    if(c.load>=6){u.working=false;c.phase='back';u.status='راجع بالحمولة';}
  }
  function tend(u,dt){
    u.moving=false;u.working=false;
    if(!u.command&&u.orders?.length)u.command=u.orders.shift();
    const c=u.command;
    if(!c){u.status='متاح';return;}
    if(c.action==='collect'){gather(u,c,dt);return;}
    if(c.action==='move'){if(move(u,c,dt))u.command=null;return;}
    const target=byId(c.target);
    if(!target||target.progress>=1){u.command=null;return;}
    if(!move(u,target,dt,24)){u.status='بينقل مواد البناء';return;}
    target.progress=Math.min(1,target.progress+dt/target.time);
    u.working=target.progress<1;
    if(Math.abs(target.x-u.x)>1)u.facing=Math.sign(target.x-u.x);
    u.status='بيبني '+target.label;
    if(target.progress>=1){sound('build');alert(target.label+' جاهز.');u.command=null;}
  }
  function transition(next){
    if(h.step===next)return;
    h.step=next;save();
  }
  function choice(options){
    if(h.flags.choice)return;
    const frame=$('hist-choice');
    frame.hidden=false;
    if(frame.dataset?.key===String(h.chapter))return;
    frame.setAttribute('data-key',String(h.chapter));
    if(h.chapter===0){
      frame.innerHTML='<label for="seed-slider">كم حبة نحتفظ بيها؟</label><input id="seed-slider" type="range" min="0" max="'+Math.min(16,counter('grain'))+'" value="8"><span id="seed-estimate"></span><button id="seed-confirm">أكّد القرار</button>';
      const status=()=>{
        const n=Number($('seed-slider').value);
        const food=counter('food')+counter('grain')-n;
        $('seed-estimate').textContent=n+' للبذر · مؤن لنحو '+Math.min(limit('food'),food)+' يوم قرية · '+n*2+' مساحة مزروعة · للجيل الجاي '+nextSeason(n).food+' غذاء';
      };
      $('seed-slider').oninput=status;status();
      $('seed-confirm').onclick=()=>pick(Number($('seed-slider').value));
    }else{
      frame.innerHTML=options.map(([v,label])=>'<button id="hist-pick-'+v+'">'+label+'</button>').join('');
      options.forEach(([v])=>{$('hist-pick-'+v).onclick=()=>pick(v);});
    }
  }
  function pick(value){
    if(h.flags.choice||terminal())return;
    if(h.chapter===0){
      if(!Number.isInteger(value)||value<0||value>counter('grain'))return;
      h.stock.seed=value;h.stock.food=Math.min(limit('food'),counter('food')+counter('grain')-value);h.stock.grain=0;
      h.flags.choice=value?'seed':'rescue';h.flags.initialSeed=value;
      alert(value?'البذور اتحجزت. ابني المخزن وجهّز الحقل.':'البذور اتاكلت. اجمع غذاء بري للإنقاذ وبذور جديدة من الحبوب البرّية.');
    }else{
      h.flags.choice=value;
      if(h.chapter===2) alert(value==='fast'?'الرسول هياخد الطريق المكشوف. زوّده بمؤن للحماية.':'الرسول هيمر بالمحطتين المحميتين.');
      if(h.chapter===3) alert(value==='pact'?'اتفق مع الحيين على توزيع المياه مقابل ثمار.':'ابنِ بوابة ري ووسّع التصريف.');
      if(h.chapter===4) alert(value==='gold'?'اتفاق الميناء محتاج 8 ذهب و8 زيت للرحلة.':'الاتفاق بالمقايضة محتاج 14 زيت للرحلة.');
      if(h.chapter===5) alert(value==='direct'?'الطريق المباشر يحتاج 6 حجر زيادة عند فتح المياه.':'الطريق الملتف يحتاج 8 أخشاب ووقت أطول.');
      if(h.chapter===1) alert(value==='light'?'هنشحن حجر في رحلتين بحمولة أخف.':'شحنة واحدة تقيلة هتوفر وقت التحميل وتستهلك غذاء أكتر.');
    }
    $('hist-choice').hidden=true;save();update();
  }
  function launch(route,cargo,duration,label){
    h.journey={route,cargo,elapsed:0,duration,label,x:route[0].x,y:route[0].y};
    alert('بدأت الرحلة · '+label);save();
  }
  function journey(dt){
    const j=h.journey;if(!j)return;
    j.elapsed=Math.min(j.duration,j.elapsed+dt);
    // Constant speed along the route, so a short overland leg does not take as long as a long river leg.
    let left=j.elapsed/j.duration*pathLength(j.route),i=0;
    while(i<j.route.length-2&&left>distance(j.route[i],j.route[i+1])){left-=distance(j.route[i],j.route[i+1]);i++;}
    const a=j.route[i],b=j.route[Math.min(j.route.length-1,i+1)],t=Math.min(1,left/(distance(a,b)||1));
    const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
    if(h.chapter===2)advanceStride(j,x-j.x,Math.hypot(x-j.x,y-j.y));
    j.x=x;j.y=y;
    if(j.elapsed>=j.duration){
      h.journey=null;
      h.flags.shipments=(h.flags.shipments||0)+1;
      if(h.chapter===1)h.flags.stone=(h.flags.stone||0)+j.cargo;
      if(h.chapter===2)h.flags.messageArrived=true;
      if(h.chapter===4)h.stock.food=Math.min(limit('food'),counter('food')+j.cargo);
      if(h.chapter===4)h.flags.marketArrived=true;
      sound('deposit');alert(j.label+' وصل.');save();
    }
  }
  function action(){
    if(intro||terminal())return;
    const f=h.flags,p=data(),site={x:p.landmark[0],y:p.landmark[1]};
    if(h.chapter===0){
      if(f.harvestAt&&h.time>=f.harvestAt&&!f.harvested){
        const harvest={food:f.planted*3+14+(h.night?.harvestBonus||0),grain:Math.floor(f.planted/2)};
        const report=[];
        for(const [kind,total] of Object.entries(harvest)){
          const room=Math.max(0,limit(kind)-counter(kind));
          const stored=Math.min(total,room);
          h.stock[kind]=counter(kind)+stored;
          report.push(resources[kind]+' — المحصود '+total+'، اتخزّن '+stored+'، والفائض '+(total-stored)+'.');
        }
        f.harvested=true;
        finish(true,report.join(' ')+' '+(h.night?.phase==='done'?'تجهيز التربة أول ليلة أضاف '+h.night.harvestBonus+' غذاء للمحصود. ':'')+(f.initialSeed?'بدأ الموسم بـ'+f.initialSeed+' بذور.':'أنقذت الموسم بحبوب البرّية.')+' الوادي جاهز لاستقبال جيل جديد.');
      }else if(!f.harvestAt&&f.choice&&completed('granary').length){
        if(!counter('seed')&&f.choice==='rescue'&&counter('grain')>=6){h.stock.grain-=6;h.stock.seed=6;}
        if(!counter('seed')){alert('محتاج 6 حبوب برّية عشان تعوّض البذور.');return;}
        f.planted=counter('seed');h.stock.seed=0;f.harvestAt=h.time+22;alert('الحقل اتزرع. استنّى موسم الحصاد.');save();
      }
    }else if(h.chapter===1 && f.choice&&completed('pier').length&&!h.journey){
      const mass=f.choice==='light'?6:12,cost={stone:mass,food:f.choice==='light'?3:8};
      if(!afford(cost)){alert('اجمع '+mass+' حجر ومؤن أكتر قبل الشحن.');return;}
      const [route,time]=voyage(completed('pier')[0],{x:590,y:396},[{x:629,y:330},{x:679,y:302},site],f.choice==='light'?10:16);
      charge(cost);launch(route,mass,time,'حمولة الحجر');
    }else if(h.chapter===2 && f.choice&&completed('station').length>=2&&!h.journey){
      const cost={food:f.choice==='fast'?10:4};if(!afford(cost)){alert('الرسول محتاج مؤن قبل ما يطلع.');return;}
      charge(cost);
      if(f.choice==='fast')launch([home,{x:539,y:230},site],1,13,'الرسول');
      else{
        // The protected road runs through both stations, in whichever order is shorter, at the old 24 s pace.
        const [a,b]=completed('station'),ab=[home,a,b,site],ba=[home,b,a,site];
        const route=(pathLength(ab)<=pathLength(ba)?ab:ba).map(p=>({x:p.x,y:p.y}));
        launch(route,1,24*pathLength(route)/pathLength([home,{x:559,y:380},site]),'الرسول');
      }
    }else if(h.chapter===3&&f.choice&&!f.irrigated){
      const cost=f.choice==='pact'?{food:12}:{};
      if((f.choice!=='pact'&&!completed('canal').length)||!afford(cost)){alert('كمّل بوابة الري أو وفّر مؤن الاتفاق.');return;}
      charge(cost);f.irrigated=true;alert('المياه وصلت للحيّين. حافظ على الحصاد.');save();
    }else if(h.chapter===4&&f.choice&&completed('harbor').length&&!h.journey){
      const cost=f.choice==='gold'?{oil:8,gold:8}:{oil:14};
      if(!afford(cost)){alert('كمّل حمولة الزيت وشروط اتفاق الميناء.');return;}
      const [route,time]=voyage(completed('harbor')[0],{x:559,y:339},[{x:697,y:468},site,{x:630,y:415}],24,true);
      charge(cost);launch(route,24,time,'سفينة الحبوب');
    }else if(h.chapter===5&&f.choice&&completed('aqueduct').length>=2&&!f.irrigated){
      const cost=f.choice==='direct'?{stone:6}:{wood:8};
      if(!afford(cost)){alert('المواد الأخيرة للمسار مش كفاية.');return;}
      charge(cost);f.irrigated=true;alert('المياه بدأت تتحرك ناحية الحيّين.');save();
    }
    update();
  }
  function objectives(){
    const f=h.flags,p=data();
    if(h.chapter===0){
      if(!f.selected)return ['اختار واحد من أهل القرية','اضغط على أي عامل جنب المأوى.',h.units[0],0];
      if(f.firstGrain<6)return ['أودِع الحبوب '+f.firstGrain+' / 6','اختار عامل ثم اضغط «أمر بالضغط» واضغط على الحبوب البرّية.',sites()[0],1];
      if(!f.choice)return ['كم نحتفظ به للبذر؟','وازن بين غذاء النهارده ومحصول الموسم الجاي.',home,2];
      const building=h.buildings.find(b=>b.kind==='granary'&&b.progress<1);
      if(building)return ['جارٍ بناء المخزن · '+Math.floor(building.progress*100)+'%','اضغط للانتقال إلى موقع البناء.',building,3];
      if(!completed('granary').length)return ['ابنِ مخزن حبوب','اضغط هنا ثم اختار أرض فاضية قريبة من الحقل.',home,3];
      if(!f.harvestAt)return ['ازرع حقل القرية',f.choice==='rescue'?'اجمع 6 حبوب جديدة عشان تعوّض البذور.':'اضغط «ازرع الحقل».',{x:p.landmark[0],y:p.landmark[1]},4];
      return [h.time>=f.harvestAt?'احصد الحقل':'استنّى الحصاد',h.time>=f.harvestAt?'اضغط «احصد» عشان تدخل المحصول للمخزن.':'باقي '+Math.ceil(f.harvestAt-h.time)+' ث',{x:p.landmark[0],y:p.landmark[1]},5];
    }
    if(!f.choice)return ['اختار خطة الفصل','اختيارك بيغيّر التكلفة ووقت التنفيذ.',home,0];
    if(h.chapter===3&&f.choice==='pact')return ['وزّع المياه على الحيّين',f.irrigated?'استمرار الري '+Math.floor(f.waterHeld)+' / 18 ث':'نفّذ اتفاق التوزيع مقابل 12 غذاء.',{x:p.landmark[0],y:p.landmark[1]},2];
    if(completed(p.build.kind).length<(p.build.max||1))return ['أنهِ '+p.build.name,'مكتمل '+completed(p.build.kind).length+' / '+(p.build.max||1)+(h.chapter===1||h.chapter===4?' · كل ما يقرب من المية الرحلة تقصر':h.chapter===2&&f.choice==='safe'?' · الرسول هيعدّي على المحطتين، وكل ما يبعدوا الرحلة تطول':''),home,1];
    if(h.journey)return ['تابع '+h.journey.label,'حمولة '+h.journey.cargo+' · الوصول بعد '+Math.ceil(h.journey.duration-h.journey.elapsed)+' ث',h.journey,3];
    if(h.chapter===1)return ['انقل الحجر للمشروع','وصل '+(f.stone||0)+' / 12 حجر · المحجر على ضفتك.',sites()[1],2];
    if(h.chapter===2)return ['ابعث الرسول','الطريق الطويل أأمن، لكنه أبطأ.',{x:p.landmark[0],y:p.landmark[1]},2];
    if(h.chapter===3||h.chapter===5)return ['وصّل المياه للحيّين',f.irrigated?'تدفق مستمر '+Math.floor(f.waterHeld)+' / '+(h.chapter===3?18:f.choice==='direct'?17:27)+' ث':'افتح المياه بعد تجهيز المسار.',{x:p.landmark[0],y:p.landmark[1]},3];
    return ['صدّر الزيت ورجّع الحبوب','اجمع الزيت ثم شغّل رحلة الميناء.',sites()[0],2];
  }
  function tick(dt){
    if(!h||intro||h.paused||terminal())return;
    dt*=h.speed;h.time+=dt;
    for(const u of h.units)tend(u,dt);
    journey(dt);
    if(h.time-h.lastFood>=9){
      h.lastFood+=9;
      if(counter('food')>0)h.stock.food--;
      else{h.hunger+=9;if(h.hunger>=27){finish(false,'نفد الغذاء واضطرت الأسر تسيب المستوطنة. جرّب توزّع عامل على مصدر الغذاء قبل ما تلتزم بالمشروع.');return;}}
      if(counter('food')>0)h.hunger=0;
    }
    if(h.deadline&&h.time>=h.deadline){
      finish(false,h.chapter===1?'موسم الملاحة انتهى قبل وصول الحجر المطلوب.':'الوقت خلص قبل وصول الشحنة.');return;
    }
    const f=h.flags;
    if(f.irrigated){
      f.waterHeld+=dt;h.stock.water=Math.min(12,Math.floor(f.waterHeld/2));
      if(h.chapter===3&&f.waterHeld>=18){finish(true,'المياه فضلت واصلة للحيّين، وبساتين التمر كملت حصادها عبر '+(f.choice==='pact'?'اتفاق التوزيع.':'القناة الجديدة.'));return;}
      if(h.chapter===5&&f.waterHeld>=(f.choice==='direct'?17:27)){finish(true,'المسّاح سلّم قناة شغّالة. وصلت المياه للحيّين عبر '+(f.choice==='direct'?'المسار القصير بالأقواس.':'المسار الأطول اللي وفّر الحجر.'));return;}
    }
    if(h.chapter===1&&(f.stone||0)>=12&&counter('food')>0){finish(true,'وصل 12 حجر للمشروع قبل نهاية الموسم. فضِل عند الضفة '+counter('food')+' غذاء.');return;}
    if(h.chapter===2&&f.messageArrived){finish(true,'الرسالة وصلت للمدينة التابعة '+(f.choice==='fast'?'في وقت أقصر بتكلفة مؤن أكبر.':'عبر الطريق المحمي بالمحطتين.'));return;}
    if(h.chapter===4&&f.marketArrived){finish(true,'شحنة الحبوب رجعت للميناء. التجارة تمت '+(f.choice==='gold'?'باتفاق ميناء مدفوع بالذهب.':'بمقايضة الزيت بالحبوب.'));return;}
    const objective=objectives();transition(objective[3]);
    reveal();
  }
  const branching=[
    [],
    [['light','رحلتين خفاف · مؤن أقل'],['heavy','شحنة تقيلة · 8 غذاء']],
    [['fast','طريق مكشوف · 10 غذاء'],['safe','طريق محمي · أبطأ']],
    [['canal','افتح قناة إضافية'],['pact','اتفاق توزيع · 12 غذاء']],
    [['gold','اتفاق الميناء · ذهب وزيت'],['barter','مقايضة بالزيت']],
    [['direct','مسار مباشر · 6 حجر إضافي'],['long','مسار ملتف · 8 خشب إضافي']]
  ];
  function update(){
    if(!h)return;
    const p=data(),f=h.flags,[title,detail]=objectives();
    $('hist-title').textContent=p.title;$('hist-date').textContent=p.date;
    if(!(h.chapter===0 && h.valley && h.valley.phase!=='settled')){
      $('hist-objective').textContent=title;$('hist-progress').textContent=detail;
    }
    const stock=Object.entries(h.stock).map(([k,v])=>'<span class="hist-stock-item" data-resource="'+k+'">'+resourceIcon(k)+resources[k]+' <b>'+Math.floor(v)+'</b></span>').join('');
    if(stock!==stockMarkup){$('hist-stock').innerHTML=stock;stockMarkup=stock;}
    $('hist-time').textContent=Math.floor(h.time/60)+':'+String(Math.floor(h.time%60)).padStart(2,'0')+(h.deadline?' / '+Math.floor(h.deadline/60)+':'+String(h.deadline%60).padStart(2,'0'):'');
    $('hist-speed').textContent=h.speed+'×';$('hist-pause').textContent=h.paused?'استئناف':'إيقاف';
    const one=selected.length===1&&(h.units.find(u=>u.id===selected[0])||h.buildings.find(b=>b.id===selected[0]));
    const portrait=$('hist-portrait');
    portrait.classList.toggle('atlas-portrait',Boolean(one?.role));
    if(one?.role)portrait.setAttribute('style',artStyle(art.portrait(h.chapter,familyRole(one.id))));
    else portrait.removeAttribute('style');
    $('hist-selection').textContent=one?.name||one?.label||(selected.length?selected.length+' عمال':'اختار عامل');
    $('hist-status').textContent=one?.role?(one.role+' · '+(one.status||'متاح')):one?.progress<1?'البناء '+Math.floor(one.progress*100)+'%':selected.length?'جاهزين للأوامر':'نقرة اختيار · سحب لمجموعة';
    $('hist-order').classList.toggle('active',mode==='order');$('hist-build').classList.toggle('active',mode==='build');
    $('hist-cancel').hidden=!(one?.progress<1);
    $('hist-build').textContent='ابنِ '+p.build.name;
    $('hist-build').title=Object.entries(p.build.cost).map(([k,v])=>v+' '+resources[k]).join(' + ');
    $('hist-build').disabled=terminal()||h.buildings.filter(b=>b.kind===p.build.kind).length>=(p.build.max||1);
    $('hist-order').disabled=!selected.some(id=>id.startsWith('u'))||terminal();
    $('hist-alert').textContent=h.time<h.messageUntil?h.message:'';
    const actionNames=['ازرع الحقل','أرسل حمولة الحجر','ابعث الرسول','افتح الري','أرسل سفينة الزيت','افتح قناة المياه'];
    $('hist-act').textContent=h.chapter===0&&f.harvestAt?'احصد الحقل':actionNames[h.chapter];
    const actionAvailable=h.chapter===0?f.choice&&completed('granary').length&&(!f.harvestAt||h.time>=f.harvestAt):
      f.choice&&!h.journey&&!f.irrigated&&(h.chapter===3&&f.choice==='pact'||completed(p.build.kind).length>=(p.build.max||1));
    $('hist-act').disabled=!actionAvailable||terminal();
    const needChoice=!intro&&!terminal()&&!f.choice&&(h.chapter!==0||f.firstGrain>=6&&f.selected);
    if(h.chapter===0 && h.valley && h.valley.phase!=='settled'){valleyChoices();}
    else if(needChoice)choice(branching[h.chapter]);
    else $('hist-choice').hidden=true;
  }
  function reveal(){
    for(const u of [...h.units,home]){
      const gx=Math.floor(u.x/W*24),gy=Math.floor(u.y/H*15);
      for(let y=Math.max(0,gy-3);y<=Math.min(14,gy+3);y++){
        for(let x=Math.max(0,gx-3);x<=Math.min(23,gx+3);x++)if((x-gx)**2+(y-gy)**2<12)h.seen[y*24+x]=true;
      }
    }
  }
  function rand(x,y){const n=Math.sin(x*197.5+y*91.73+h.chapter*61.17)*43172.14;return n-Math.floor(n);}
  function block(c,x,y,w,height,roof,wall){
    poly(c,[[x-w/2,y],[x+w/2,y],[x+w/2,y-height],[x-w/2,y-height]],wall,'#5a513c');
    poly(c,[[x+w/2,y],[x+w*.73,y-7],[x+w*.73,y-height-7],[x+w/2,y-height]],'#7f6b52','#594d38');
    poly(c,[[x-w/2-3,y-height],[x+w/2+3,y-height],[x+w*.7,y-height-9],[x-w*.35,y-height-9]],roof,'#64523b');
    for(let i=0;i<3;i++)line(c,[[x-w*.4,y-height+6+i*6],[x+w*.44,y-height+6+i*6]],'#5e4d3e52',.7);
    poly(c,[[x-5,y],[x+5,y],[x+5,y-12],[x-5,y-12]],'#473b2e');
  }
const dwellings = document.createElement('img');
dwellings.onload = () => { if (h && data().theme === 'seed') makeTerrain(); };
dwellings.src = art.village;
function villageBuilding(c, type, x, y, width) {
  if (!dwellings.naturalWidth) return false;
  const half = dwellings.naturalWidth / 2;
  const height = width * dwellings.naturalHeight / half;
  c.drawImage(dwellings,type * half,0,half,dwellings.naturalHeight,x-width/2,y-height+5,width,height);
  return true;
}
function civic(c,x,y,large=false){
  if (data().theme==='seed' && villageBuilding(c,0,x,y,large?70:47)) return;

    const p=data(),kind=p.theme,s=large?1.12:.72;
    ellipse(c,x+12,y+4,41*s,13*s,'#2a35244f');
    if(kind==='seed'){block(c,x,y,43*s,23*s,'#ad8853','#ba9464');for(const dx of [-17,-9,0,9,17])line(c,[[x+dx*s,y-19*s],[x+(dx+4)*s,y-31*s]],'#d5b77a',1.25);return;}
    if(kind==='nile'){
      if(large){poly(c,[[x-45,y],[x,y-68],[x+44,y],[x+7,y+13]],'#d7b783','#957b52');poly(c,[[x,y-68],[x+44,y],[x+7,y+13]],'#a28659');}
      else block(c,x,y,46*s,23*s,'#d3bb82','#c6a56c');
      return;
    }
    if(kind==='assyria'||kind==='babylon'){
      const blue=kind==='babylon'?'#2e627f':'#786447',stone=kind==='babylon'?'#38718e':'#b39469';
      block(c,x,y,51*s,38*s,'#a98150',stone);
      for(const dx of [-24,24]){
        block(c,x+dx*s,y+4*s,16*s,52*s,blue,stone);
        for(const z of [-5,0,5])poly(c,[[x+(dx+z-1.5)*s,y-50*s],[x+(dx+z+1.5)*s,y-50*s],[x+(dx+z+1.5)*s,y-55*s],[x+(dx+z-1.5)*s,y-55*s]],'#dcb56b');
      }
      line(c,[[x-22*s,y-29*s],[x+22*s,y-29*s]],'#e8be73',2);
      return;
    }
    const wall=kind==='greece'?'#e3dccc':'#d0c5ae',roof=kind==='greece'?'#c57d58':'#b2765f';
    block(c,x,y,55*s,28*s,roof,wall);
    poly(c,[[x-30*s,y-28*s],[x,y-45*s],[x+30*s,y-28*s]],roof,'#79614f');
    for(const dx of [-20,-10,0,10,20])line(c,[[x+dx*s,y-4],[x+dx*s,y-27*s]],'#f1e6d0',3.2*s);
    line(c,[[x-32*s,y+1],[x+31*s,y+1]],'#b2a187',3*s);
  }
  function makeTerrain(){
    const p=data(),gradient=land.createLinearGradient(0,0,W,H);
    gradient.addColorStop(0,p.earth);gradient.addColorStop(.63,p.color);gradient.addColorStop(1,'#697853');
    land.fillStyle=gradient;land.fillRect(0,0,W,H);
    for(let i=0;i<180;i++){
      const x=rand(i,3)*W,y=rand(i,7)*H;
      ellipse(land,x,y,10+rand(i,5)*42,6+rand(i,11)*23,i%5===0?'#6e784737':'#e5c99129');
    }
    for(let i=0;i<3500;i++){
      const x=rand(i,0)*W,y=rand(i,1)*H;
      ellipse(land,x,y,.7+rand(i,4)*4,.45+rand(i,9)*2,i%3?'#e5c68d31':'#384b313f');
    }
    const road=[[46,292],[180,295],[331,272],[474,274],[632,276],[748,298],[875,311]];
    line(land,road,'#645b463b',24);line(land,road,p.earth,18);line(land,road,'#e5ce9358',8);
    for(let i=0;i<120;i++){
      const x=49+rand(i,13)*829,y=276+Math.sin(x*.007)*14+(rand(i,22)-.5)*17;
      if(!onWater({x,y}))ellipse(land,x,y,1.5,.6,i%3?'#c5a6758a':'#76634680');
    }
    if(data().water==='nile'){
      poly(land,[[600,0],[683,0],[660,160],[675,336],[697,H],[587,H],[597,330],[581,170]],'#417889','#97b6a2');
      for(let i=0;i<130;i++){const y=rand(i,2)*H,x=610+rand(i,6)*48;line(land,[[x,y],[x+10,y+1]],'#bde4d55c',.8);}
      for(let i=0;i<18;i++){const y=17+i*30;line(land,[[579,y+7],[580,y],[583,y-4]],'#828651',1.6);line(land,[[695,y+7],[691,y],[694,y-4]],'#828651',1.6);}
      line(land,[[582,276],[687,276]],'#9e896a',13);
    }else if(data().water==='sea'){
      poly(land,[[551,252],[602,215],[619,0],[W,0],[W,H],[547,H],[562,432],[538,364]],'#476e84','#aaa98a');
      for(let i=0;i<180;i++){const y=rand(i,2)*H,x=583+rand(i,6)*319;line(land,[[x,y],[x+12,y+2]],'#bde4d54a',.8);}
    }else if(data().water==='canals'){
      line(land,[[463,211],[612,211],[706,211],[875,211]],'#4f8590',18);
      line(land,[[650,216],[670,348],[834,365]],'#56848e',10);
    }
    for(let i=0;i<35;i++){
      const x=40+rand(i,8)*838,y=41+rand(i,12)*460;
      if(onWater({x,y})||distance({x,y},home)<100||sites().some(n=>distance(n,{x,y})<58)||Math.abs(y-280)<34)continue;
      if(p.theme==='seed'||p.theme==='greece'||p.theme==='rome')tree(land,x,y,.54+rand(i,3)*.4,i%3);
      else{
        line(land,[[x,y],[x-3,y-25]],'#775b3d',3);
        for(const d of [-1,1])line(land,[[x-3,y-24],[x+11*d,y-29],[x+17*d,y-20]],'#596e43',2);
      }
    }
    civic(land,home.x+11,home.y-8,p.theme!=='nile');
    civic(land,home.x-62,home.y+42);
    const [x,y]=p.landmark;
    if(h.chapter&&h.chapter!==1)civic(land,x,y,true);
  }
  function caption(text,x,y,color='#f9ebc8'){
    view.textAlign='center';view.font='bold 14px Tahoma,Arial';
    view.strokeStyle='#20291e';view.lineWidth=3;view.strokeText(text,x,y);
    view.fillStyle=color;view.fillText(text,x,y);
  }
  // Work progress drives both the painted pose and the nearby ears of grain.
  function harvestBeat(unit){
    return ((unit.command?.load||0)/2)%1;
  }
  function wheatStalk(x,y,height,growth,bend){
    const length=height*growth,ripe=growth>.74;
    const wind=reducedMotion?0:Math.sin(h.time*2.3-x*.064-y*.03)*.13+
      Math.sin(h.time*.91-x*.023)*.09;
    const sway=length*(wind+.07+bend),tipX=x+sway,tipY=y-length+Math.abs(sway)*.17;
    line(view,[[x,y],[x+sway*.18,y-length*.5],[tipX,tipY]],ripe?'#b68c46':'#788249',1.15);
    if(growth>.35){
      line(view,[[x+sway*.1,y-length*.27],[x-2.6+sway*.22,y-length*.54]],ripe?'#bd9852':'#849655',.9);
    }
    if(ripe){
      line(view,[[tipX-1.7,tipY+.5],[tipX,tipY+2],[tipX+1.5,tipY-1.8]],'#d6ac62',1.45);
      line(view,[[tipX,tipY+1],[tipX+sway*.12,tipY-2.8]],'#f1d58a',1.35);
    }
  }
  function drawGrainPatch(site){
    const cutters=h.units.filter(u=>u.working && u.command?.node===site.id && u.command.phase!=='back');
    for(let i=0;i<32;i++){
      const x=site.x-24+rand(i,31)*48,y=site.y-7+Math.floor(i/8)*4+rand(i,21)*2;
      let bend=0;
      for(const u of cutters){
        const reach=Math.max(0,1-Math.hypot(x-u.x,y-u.y)/25);
        const beat=reducedMotion?0:Math.sin(Math.PI*harvestBeat(u))**4;
        bend+=reach*beat*(site.x>=u.x?1:-1)*.85;
      }
      wheatStalk(x,y,8+rand(i,19)*9,1,bend);
    }
    if(reducedMotion)return;
    for(const u of cutters){
      const elapsed=(harvestBeat(u)-.48)*2.3;
      if(elapsed<=0||elapsed>=1)continue;
      const dx=site.x-u.x,dy=site.y-u.y,d=Math.max(1,Math.hypot(dx,dy));
      for(let i=0;i<3;i++){
        const x=u.x+dx/d*14+(i-1)*elapsed*7,y=u.y+dy/d*14-8-8*Math.sin(elapsed*Math.PI)+elapsed*i;
        ellipse(view,x,y,1.2*(1-elapsed),.65*(1-elapsed),'#edcb82');
      }
    }
  }
  function drawSite(site){
    const {x,y,kind}=site;
    ellipse(view,x,y+1,27,11,'#3f4b344e');
if(!h.chapter && kind==='food'){
  for(let i=0;i<12;i++){
    const px=x-21+rand(i,15)*42,py=y-3+rand(i,17)*10;
    ellipse(view,px,py-4,7,5,i%2?'#59613b':'#737c45');
    ellipse(view,px-2,py-6,1.7,1.6,'#be7652');
  }
}else if(kind==='grain'||(kind==='food'&&[1,2,4].includes(h.chapter))){
  drawGrainPatch(site);
}else if(kind==='wood'){tree(view,x-13,y,.66,0);tree(view,x+10,y+4,.78,2);}
    else if(kind==='stone'||kind==='clay'){
      for(let i=0;i<5;i++){
        const dx=-20+i*9,dy=i%2*6;
        poly(view,[[x+dx-9,y+dy],[x+dx-7,y+dy-10],[x+dx+1,y+dy-15],[x+dx+10,y+dy-4],[x+dx+7,y+dy+2]],kind==='stone'?'#aea691':'#bc8767','#6e5946');
      }
    }else{
      poly(view,[[x-31,y-1],[x-8,y-15],[x+31,y-2],[x+12,y+14]],'#896344','#b68d61');
      for(let i=0;i<19;i++){
        const px=x-25+(i%7)*7+Math.floor(i/7)*4,py=y-8+Math.floor(i/7)*6;
        line(view,[[px,py],[px-1,py-7]],kind==='oil'?'#778957':'#d3ad58',1.5);
        ellipse(view,px,py-7,1.7,2.3,kind==='oil'?'#6e6562':'#ead285');
      }
    }
    if(h.chapter || (pointer && distance(pointer,site)<45) || (!h.flags.firstGrain && kind==='grain')) caption(site.label,x,y+26);
  }
  const walkFrames=16,cellSize=128;
  const motionSheets=new Map();
  function storyMotionSheet(chapter){
    const src=art.motion(chapter);
    if(!motionSheets.has(src)){
      const image=document.createElement('img');
      image.src=src;
      motionSheets.set(src,image);
    }
    return motionSheets.get(src);
  }
  function drawUnitOnMap(u){
    ellipse(view,u.x+4,u.y+2,11,4,'#27362465');
    if(u.id&&selected.includes(u.id)){
      view.beginPath();view.ellipse(u.x,u.y+1,13,6,0,0,Math.PI*2);
      view.lineWidth=2;view.strokeStyle='#ffe099';view.stroke();
    }
    const sheet=storyMotionSheet(h.chapter);
    const role=u===h.journey?'courier':familyRole(u.id);
    const row=role==='artisan'?1:role==='courier'?2:0;
    let frame=walkFrames;
    if(!reducedMotion){
      if(u.moving)frame=Math.floor((u.walk||0)*walkFrames)%walkFrames;
      else if(u.working&&u.command){
        const phase=u.command.action==='collect'?harvestBeat(u):(h.time*1.5)%1;
        frame+=[0,1,2,1][Math.floor(phase*4)];
      }
    }
    view.save();
    view.translate(u.x,u.y);
    view.scale(u.facing===-1?-1:1,1);
    if(sheet.complete&&sheet.naturalWidth===19*cellSize&&sheet.naturalHeight===3*cellSize){
      view.drawImage(sheet,cellSize*frame,cellSize*row,cellSize,cellSize,-22,-43,44,44);
    }else{
      // Keep workers visible and selectable during a slow or failed image load.
      const swing=frame<walkFrames?Math.sin(frame*Math.PI/8)*4:0;
      line(view,[[-3,-12],[-3+swing,0]],'#4b3729',3);
      line(view,[[3,-12],[3-swing,0]],'#3b2e26',3);
      poly(view,[[-7,-10],[-5,-25],[5,-25],[7,-10]],['#e0bd75','#9ea899','#578a88'][row],'#494437');
      ellipse(view,0,-29,4,4.5,'#d7a276');
    }
    if(u.command?.phase==='back'&&u.command.load>0){
      ellipse(view,9,-14,5,4,'#885c34');
      ellipse(view,9,-16,4.6,1.8,'#e1bd75');
      line(view,[[6,-13],[12,-13]],'#c29255',1);
    }
    view.restore();
  }
  function frameShape(){
    const p=data();
    view.setTransform(scale,0,0,scale,0,0);
    view.fillStyle='#273224';view.fillRect(0,0,stage.width/scale,stage.height/scale);
    view.translate(ox,oy);view.scale(fit,fit);
    view.drawImage(ground,0,0);
    if(p.water){
      for(let i=0;i<29;i++){const x=571+rand(i,9)*94,y=(rand(i,8)*H+h.time*8)%H;if(onWater({x,y}))line(view,[[x,y],[x+9,y]],'#ccf1d364',1);}
    }
    for(const site of sites())drawSite(site);
    if(h.chapter===0){
      const [x,y]=p.landmark,f=h.flags;
      poly(view,[[x-41,y-2],[x-15,y-26],[x+45,y-9],[x+18,y+17]],'#9d724c','#e0b576');
      for(let n=0;n<25;n++){const xx=x-31+(n%8)*8,yy=y-12+Math.floor(n/8)*6;
        line(view,[[xx,yy],[xx+4,yy+3]],'#694c34',1.15);
        if(f.harvestAt&&!f.harvested){
          const grown=clamp((h.time-(f.harvestAt-22))/22,.12,1);
          wheatStalk(xx,yy,11+rand(n,18)*3,grown,0);
        }
      }
      caption(p.landmark[2],x,y+34);
      if(h.valley){
        villages.forEach((name,i)=>caption(name+' · ماء '+h.valley.water[i]+'/2',240+i*220,188+i*70));
        if(h.valley.grazing)caption(h.valley.grazing,460,280);
      }
    }else{
      const [x,y]=p.landmark;
      if(h.chapter===1){
        const progress=Math.min(1,(h.flags.stone||0)/12),high=9+progress*54;
        poly(view,[[x-43,y],[x,y-12],[x+43,y],[x,y+12]],'#a98b61','#76634c');
        poly(view,[[x-39,y],[x,y-high],[x+39,y],[x,y+10]],'#d1b280','#8e754f');
        poly(view,[[x,y-high],[x+39,y],[x,y+10]],'#a48557');
        for(let j=0;j<4;j++){
          const course=(j+1)/5,width=38*(1-course);
          line(view,[[x-width,y-high*course],[x,y-high*course+10*(1-course)],[x+width,y-high*course]],'#8d765476',.8);
        }
        if(progress<1)line(view,[[x-45,y+6],[x-11,y-4],[x+20,y-14]],'#af895a',2);
      }
      caption(p.landmark[2],x,y+27);
    }
    for(const b of h.buildings){
      if(b.progress>=1){
        if(b.kind==='aqueduct'||b.kind==='canal'){
          for(let i=0;i<4;i++){
            const x=b.x-23+i*14;
            line(view,[[x,b.y],[x,b.y-20]],'#bca282',3);
          }
          line(view,[[b.x-26,b.y-22],[b.x+26,b.y-22]],h.flags.irrigated?'#76a9b1':'#c3b09a',5);
        }else if(b.kind!=='granary'||!villageBuilding(view,1,b.x,b.y,60)) block(view,b.x,b.y,42,25,data().theme==='babylon'?'#397392':'#9b7e50','#c2a778');
      }else{
        poly(view,[[b.x-27,b.y],[b.x,b.y-13],[b.x+27,b.y],[b.x,b.y+13]],'#977455','#cda778');
        for(const x of [-22,0,22])line(view,[[b.x+x,b.y+3],[b.x+x,b.y-8-b.progress*26]],'#bd9764',2);
if (b.kind==='granary' && b.progress>.3) {
  view.save(); view.beginPath(); view.rect(b.x-35,b.y+6-60*b.progress,70,60*b.progress);view.clip();
  villageBuilding(view,1,b.x,b.y,60);view.restore();
}
view.fillStyle='#29291c';view.fillRect(b.x-20,b.y-44,40,5);
        view.fillStyle='#efc775';view.fillRect(b.x-20,b.y-44,40*b.progress,5);
      }
    }
    if(h.journey){
      const j=h.journey;
      line(view,j.route.map(p=>[p.x,p.y]),'#f7da8961',1.6);
      const x=j.x,y=j.y;
      if(h.chapter===2) drawUnitOnMap(j);
      // Overland legs between the dock and the water carry the load as a crate, not a sailing boat.
      else if(!onWater(j))poly(view,[[x-11,y-9],[x+11,y-9],[x+11,y+3],[x-11,y+3]],'#a8784a','#493824');
      else{
        poly(view,[[x-21,y-2],[x+22,y-2],[x+12,y+7],[x-15,y+7]],'#92633d','#493824');
        line(view,[[x,y+3],[x,y-28]],'#6c5135',2);
        poly(view,[[x+2,y-25],[x+14,y-4],[x+2,y-4]],'#e6ce98','#94795a');
      }
      caption(j.label,x,y-36,'#ffe0a3');
    }
    for(const u of [...h.units].sort((a,b)=>a.y-b.y))drawUnitOnMap(u);
    if(mode==='build'&&pointer){
      const valid=canPlace(pointer)&&afford(availableBuild().cost),{x,y}=pointer;
      if(!h.chapter){view.save();view.globalAlpha=.55;villageBuilding(view,1,x,y,60);view.restore();}
      poly(view,[[x-29,y],[x,y-17],[x+29,y],[x,y+17]],valid?'#e5cb7663':'#bf665c7c',valid?'#ffdf96':'#ffb8a3');
      line(view,[[x,y-9],[x,y+8]],valid?'#f9e4ad':'#f7b4a8',2);
    }
    if(drag?.end&&distance(drag.start,drag.end)>8){
      const a=drag.start,b=drag.end;view.fillStyle='#e9d18a40';view.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);view.strokeStyle='#fff0b0';view.lineWidth=1;view.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    paintMini();
  }
  function paintMini(){
    const w=160,hg=96;
    preview.drawImage(ground,0,0,w,hg);
    for(let i=0;i<h.seen.length;i++)if(!h.seen[i]){
      preview.fillStyle='#1322198e';preview.fillRect(i%24*w/24,Math.floor(i/24)*hg/15,w/24+1,hg/15+1);
    }
    preview.fillStyle='#ffe9a1';for(const u of h.units)preview.fillRect(u.x*w/W-1,u.y*hg/H-1,3,3);
    preview.strokeStyle='#fce39b';preview.lineWidth=1;
    const left=clamp(-ox/fit,0,W),top=clamp(-oy/fit,0,H);
    const right=clamp((stage.width/scale-ox)/fit,0,W),bottom=clamp((stage.height/scale-oy)/fit,0,H);
    preview.strokeRect(left*w/W,top*hg/H,(right-left)*w/W,(bottom-top)*hg/H);
  }
  function layout(){
    const r=stage.getBoundingClientRect();
    scale=Math.min(2,window.devicePixelRatio||1);stage.width=Math.round(r.width*scale);stage.height=Math.round(r.height*scale);
    fit=Math.max(.001,Math.max(r.width/W,r.height/H)*zoom);
    const mx=Math.min(W/2,r.width/(2*fit)),my=Math.min(H/2,r.height/(2*fit));
    center.x=clamp(center.x,mx,W-mx);center.y=clamp(center.y,my,H-my);
    ox=r.width/2-center.x*fit;oy=r.height/2-center.y*fit;
  }
  function pt(e){const r=stage.getBoundingClientRect();return {x:(e.clientX-r.left-ox)/fit,y:(e.clientY-r.top-oy)/fit};}
  function pointInside(p){return p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H;}
  function setZoom(factor,anchor){
    if(anchor)center=anchor;
    zoom=clamp(zoom*factor,1,2.25);layout();
  }
  stage.addEventListener('pointerdown',e=>{
    if(!h||intro||terminal()||e.button!==0)return;
    const p=pt(e);if(!pointInside(p))return;
    if(mode){order(p,e.shiftKey);return;}
    drag={start:p,end:p,add:e.shiftKey};stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove',e=>{pointer=pt(e);if(drag)drag.end=pointer;});
  stage.addEventListener('pointerleave',()=>{pointer=null;});
  stage.addEventListener('pointercancel',()=>{drag=null;});
  stage.addEventListener('pointerup',e=>{
    if(!drag||e.button!==0)return;
    const {start,add}=drag,end=pt(e);drag=null;
    const pick=distance(start,end)>8?h.units.filter(u=>u.x>=Math.min(start.x,end.x)&&u.x<=Math.max(start.x,end.x)&&u.y>=Math.min(start.y,end.y)&&u.y<=Math.max(start.y,end.y)+12):[h.units.find(u=>Math.hypot((u.x-end.x)/15,(u.y-19-end.y)/23)<1)||h.buildings.find(b=>distance({x:b.x,y:b.y-10},end)<28)].filter(Boolean);
    selected=add?[...new Set([...selected,...names(pick)])]:names(pick);
    if(pick.some(u=>u.id.startsWith('u'))){h.flags.selected=true;sound('select');}
    update();
  });
  stage.addEventListener('contextmenu',e=>{e.preventDefault();if(!intro&&!terminal())order(pt(e),e.shiftKey);});
  stage.addEventListener('wheel',e=>{if(e.ctrlKey)return;e.preventDefault();setZoom(e.deltaY<0?1.12:.88,e.deltaY<0?pt(e):null);},{passive:false});
  mini.onclick=e=>{const r=mini.getBoundingClientRect();zoom=Math.max(1.4,zoom);center={x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};layout();};
  $('hist-plus').onclick=()=>setZoom(1.23);$('hist-minus').onclick=()=>setZoom(.81);
  $('hist-order').onclick=()=>{mode=mode==='order'?'':'order';update();};
  $('hist-build').onclick=()=>{mode=mode==='build'?'':'build';if(mode)alert('اختار مكان للمبنى. التكلفة '+$('hist-build').title+'.');update();};
  $('hist-cancel').onclick=cancelBuilding;$('hist-act').onclick=action;
  $('hist-start').onclick=()=>terminal()?open(h.chapter,false,true):finishIntro();$('hist-skip').onclick=finishIntro;
  $('hist-next').onclick=()=>{
    if(h.result!=='win'||h.chapter+1>=chapters.length)return;
    if(!h.chapter && !h.valley){beginGeneration();return;}
    if(h.valley && h.valley.phase!=='settled')return;
    const valley=h.valley;
    open(h.chapter+1);
    if(valley){h.valley=valley;showIntro();save();}
  };
  $('hist-home').onclick=close;$('hist-splash-home').onclick=close;
  $('hist-save').onclick=()=>save(true);
  $('hist-focus').onclick=()=>{if(!h.chapter&&objectives()[3]===3&&!h.buildings.some(b=>b.kind==='granary')){mode='build';alert('اختار مكان المخزن. التكلفة '+$('hist-build').title);update();return;}center={...objectives()[2]};zoom=Math.max(1.22,zoom);layout();};
  $('hist-speed').onclick=()=>{h.speed=h.speed===1?2:1;update();};
  $('hist-pause').onclick=()=>{h.paused=!h.paused;update();};
  function handleKey(e){
    if(screen.hidden)return false;
    if($('chronicle').open||e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||e.metaKey||e.altKey||e.ctrlKey)return true;
    const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.code];
    if(direction){e.preventDefault();center.x+=direction[0]*32/zoom;center.y+=direction[1]*32/zoom;layout();}
    if(e.code==='Escape'){e.preventDefault();if(mode){mode='';update();}else close();}
    if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();$('hist-pause').onclick();}
    if(e.code==='KeyM')$('hist-order').onclick();
    return true;
  }
  function render(now){
    if(screen.hidden||!h)return false;
    const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
    tick(dt);frameShape();
    if(now-stamp>160){update();stamp=now;}
    return true;
  }
  new ResizeObserver(()=>{if(!screen.hidden)layout();}).observe(stage);
  return {open,close,render,handleKey,updateTimeline,save,restore};
})();


const freeRuleNames={keep:'دمّر مقر الخصم',trade:'اكسب 72 ذهب من البيع في السوق',project:'كمّل المشروع الحضاري قبل الخصم'};
const freeGoal=win=>freeRuleNames[win]+(win==='keep'?'':'، أو دمّر مقر الخصم');
// interval: economy/trade step. think: military decisions. ratio: attack only when the wave is this much stronger than the defence.
const difficulty={
  easy:{interval:24,think:4,workers:5,army:8,rich:2,ratio:1.9,guard:1,firstWave:170,minWave:3,bridgeAt:360},
  normal:{interval:17,think:3,workers:7,army:12,rich:6,ratio:1.3,guard:2,firstWave:120,minWave:4,bridgeAt:180},
  hard:{interval:12,think:2,workers:9,army:16,rich:10,ratio:1.05,guard:2,firstWave:85,minWave:4,bridgeAt:0}
};
// Each enemy civilization plays its own way. target weights: keep, building, economy (workers).
const aiStyles={
  egypt:{name:'نَفَس طويل',mix:{guard:3,rider:2,chariot:2,catapult:1},target:{keep:1,building:1,economy:1},wave:1.3,retreat:.3,workers:2},
  assyria:{name:'حصار',mix:{guard:2,rider:1,chariot:3,catapult:3},target:{keep:1.6,building:1.6,economy:.5},wave:1.1,retreat:.2,tower:true},
  babylon:{name:'خنق الاقتصاد',mix:{guard:2,rider:3,chariot:2,catapult:1},target:{keep:.8,building:1,economy:2},wave:1,retreat:.35,workers:1},
  greece:{name:'غارات سريعة',mix:{guard:1,rider:5,chariot:1,catapult:0},target:{keep:.6,building:.8,economy:2.6},wave:.85,retreat:.45},
  rome:{name:'زحف منظّم',mix:{guard:4,rider:2,chariot:2,catapult:2},target:{keep:1.4,building:1.2,economy:.8},wave:1.2,retreat:.3,tower:true}
};
const enemyHome={x:1040,y:470},enemyTowerSite={x:948,y:452};
let freeOptions=null;
const freeSaveKey='rise-of-power-free-v1';
// Everything the game keeps in the browser, cleared by «امسح تقدّمي».
const progressKeys=['rise-of-power-history-v1','rise-of-power-chapters-v1',freeSaveKey,'rise-of-powers-campaign','rise-of-powers-civilization'];
const encodeGame=value=>{
  const seen=new Map(),records=[];
  function encode(obj){
    if(obj===Infinity)return {infinite:true};
    if(obj===undefined)return {undefined:true};
    if(obj===null||typeof obj!=='object')return obj;
    if(seen.has(obj))return {ref:seen.get(obj)};
    const ref=records.length;seen.set(obj,ref);records.push(null);
    if(obj instanceof Uint8Array)records[ref]={type:'bytes',values:[...obj]};
    else if(Array.isArray(obj))records[ref]={type:'array',values:obj.map(encode)};
    else records[ref]={type:'object',values:Object.entries(obj).map(([k,v])=>[k,encode(v)])};
    return {ref};
  }
  return {version:1,root:encode(value),records};
};
function decodeGame(save){
  if(save?.version!==1||!Array.isArray(save.records)||save.records.length>20000) return null;
  const entries=save.records.map(entry=>entry.type==='bytes'?Uint8Array.from(entry.values):entry.type==='array'?[]:{});
  const decode=value=>{
    if(!value||typeof value!=='object')return value;
    if(value.infinite)return Infinity;
    if(value.undefined)return undefined;
    return entries[value.ref];
  };
  save.records.forEach((record,index)=>{
    if(record.type==='array')entries[index].push(...record.values.map(decode));
    if(record.type==='object')for(const [key,value] of record.values){
      if(key==='__proto__'||key==='prototype'||key==='constructor')continue;
      entries[index][key]=decode(value);
    }
  });
  return decode(save.root);
}
function saveFree(){
  try{localStorage.setItem(freeSaveKey,JSON.stringify(encodeGame(game)));notice('المواجهة اتحفظت.');return true;}
  catch{notice('المتصفح منع حفظ المواجهة.');return false;}
}
function loadFree(){
  let record;
  try{record=decodeGame(JSON.parse(localStorage.getItem(freeSaveKey)));}catch{}
  if(!record?.free||!record.units?.length||!record.visibility){$('free-menu-status').textContent='مفيش مواجهة محفوظة قابلة للتحميل.';return false;}
  freeOptions={...record.free.config};game=record;game.paused=false;matchStarted=true;
  applyBattleMap(freeOptions.map);
  reconnectResourceSites(game);
  selection=[];modeResetAfterLoad();
  if($('chronicle').open)$('chronicle').close();
  centerCamera();refreshVisibility();updateUI();
  return true;
}
function modeResetAfterLoad(){
  drag=null;orderMode=null;placement=null;patrolStart=null;hoverPoint=null;
  portraitIcon=null;
  $('report').hidden=!game.result;
}
function configureMenu(){
  const options=Object.entries(civilizations).map(([id,c])=>'<option value="'+id+'">'+c.name+'</option>').join('');
  $('free-player').innerHTML=options;$('free-enemy').innerHTML=options;
  $('free-map').innerHTML='<option value="green">وادي السرو</option><option value="dry">معبر السهل الجاف</option>'+
    paintedMaps.map(m=>'<option value="m'+m.id+'">'+m.title+'</option>').join('');
  $('free-player').value=chosenCivilization;$('free-enemy').value='assyria';
  function panel(name){
    for(const key of ['timeline','battle','free','settings','civilization'])$(key+'-pane').hidden=key!==name;
  }
  const rule=()=>{$('free-rule').textContent=freeGoal($('free-win').value);};$('free-win').onchange=rule;rule();
  $('menu-story').onclick=()=>{if(historyMode.open(0,false,true)) gameAudio.init();};
  $('menu-continue').onclick=()=>{gameAudio.init();historyMode.open(0,true);};
  $('menu-free').onclick=()=>{panel('free');rule();};
  $('menu-battle').onclick=()=>panel('battle');
  $('reset-progress').onclick=()=>{
    if(!window.confirm('هتمسح الحكاية والفصول المفتوحة والمباراة المحفوظة والحضارة المختارة. متأكد؟')) return;
    for(const key of progressKeys) try{localStorage.removeItem(key);}catch{}
    window.location?.reload?.();
  };
  $('menu-record').onclick=()=>{
    panel('civilization');
    $('registry-note').textContent='في الحكاية: مخزن الحبوب يحفظ البذور، المرسى ينقل الحجر، ومحطات الرسل بتؤمّن الطريق. في المواجهة الحرة اختار أي حضارة عشان تقرأ ميزتها.';
  };
  $('menu-settings').onclick=()=>panel('settings');
  $('free-start').onclick=()=>{
    const win=$('free-win').value,level=$('free-difficulty').value;
    if(!freeRuleNames[win]||!difficulty[level])return;
    freeOptions={player:$('free-player').value,enemy:$('free-enemy').value,map:$('free-map').value,win,level};
    gameAudio.init();$('chronicle').close();reset(0);
  };
  $('free-resume').onclick=loadFree;
  gameAudio.bindControls();
  $('save-free').onclick=saveFree;
  $('free-speed').onclick=()=>{if(game.free){game.free.speed=game.free.speed===1?2:1;updateUI();}};
}
function newAI(level){return {nextThink:0,nextWave:difficulty[level]?.firstWave??120,wave:null,waves:0,harass:0};}
function aiStyle(){return aiStyles[game.free?.config.enemy]||aiStyles.rome;}
function unitPower(unit){
  const spec=types[unit.kind];
  // Ranged units fight longer before they are reached, so range adds to their weight.
  return spec&&isSoldier(unit)?unit.hp*spec.damage/(spec.interval??.95)*(1+spec.range/200):0;
}
// Player strength the enemy knows of that would answer an attack on this point: nearby soldiers plus keep and towers in range.
function defenseAt(point){
  let power=0;
  for(const u of game.units) if(u.team===0&&u.hp>0&&u.sighted&&distance(u.sighted,point)<240) power+=unitPower(u);
  for(const b of game.buildings){
    if(b.team!==0||b.hp<=0||!b.sighted||b.progress<1||(b.kind!=='keep'&&b.kind!=='tower')) continue;
    if(distance(b,point)<(b.kind==='tower'?153:132)+40) power+=b.hp*(14+(b.kind==='tower'?civBonus('tower'):0))/1.4;
  }
  return power;
}
// Only what the enemy has seen, judged from where it last saw it.
function aiTargets(){
  const style=aiStyle(),f=game.free,list=[];
  for(const b of game.buildings){
    if(b.team!==0||b.hp<=0||!b.sighted) continue;
    const kind=b.kind==='keep'||b.kind==='project'?'keep':'building';
    let value=b.kind==='keep'?520:b.kind==='project'?700:(b.max||300)*.6;
    if(b.kind==='keep'&&f.config.win==='keep') value*=1.4;
    list.push({target:b,kind,value});
  }
  for(const u of game.units) if(u.team===0&&u.hp>0&&u.kind==='worker'&&u.sighted) list.push({target:u,kind:'economy',value:170});
  const home=aiHome();
  for(const t of list){
    t.defense=defenseAt(t.target.sighted);
    t.score=(style.target[t.kind]||1)*t.value/(1+t.defense/2200)/(1+distance(t.target.sighted,home)/1100);
  }
  // On painted maps a target across water waits for a bridge.
  return list.filter(t=>!game.terrain||reachable(home,t.target.sighted)).sort((a,b)=>b.score-a.score);
}
// Where to look when no known target is worth attacking. Start positions and resources are fixed on every map, so
// the enemy may know them: the player's start until it has been seen, then one resource site after another.
function aiScout(beatable){
  const keep=building(0,'keep'),home=aiHome();
  const places=(keep&&!keep.sighted?[keep]:nodes.filter(n=>n.side===0)).filter(p=>!game.terrain||reachable(home,p));
  const options=places.map(({x,y})=>({target:null,spot:{x,y},kind:'scout',defense:defenseAt({x,y})})).filter(beatable);
  return options[game.free.ai.waves%options.length];
}
function aiRecall(unit){
  unit.raiding=false;
  const home=aiHome();
  unit.command={action:'move',target:snapToGround({x:home.x-40+random()*50,y:home.y-30+random()*40})};
}
function aiAttack(units,entry){
  for(const u of units){u.raiding=true;u.command=entry.target?{action:'attack',target:entry.target}:{action:'advance',target:entry.spot};}
}
function aiQueue(kind){
  const f=game.free,spec=types[kind],camp=building(1,spec.producer);
  if(!camp||f.recruits.some(job=>job.camp===camp)) return false;
  if(!Object.entries(spec.cost).every(([k,v])=>f.enemyStock[k]>=v)) return false;
  for(const [k,v] of Object.entries(spec.cost)) f.enemyStock[k]-=v;
  f.recruits.push({kind,left:spec.time,camp});
  return true;
}
function aiEconomy(){
  const f=game.free,supply=f.enemyStock,cfg=difficulty[f.config.level],style=aiStyle();
  const workers=game.units.filter(u=>u.team===1&&u.kind==='worker'&&u.hp>0);
  for(const worker of workers.filter(u=>!u.command)){
    const keys=['food','wood','gold','iron'].sort((a,b)=>supply[a]-supply[b]);
    const site=nodes.find(n=>n.side===1&&n.kind===keys[0]);
    if(site){worker.profession=null;harvest(worker,site);}
  }
  aiBridge(workers);
  const pendingWorkers=f.recruits.filter(job=>job.kind==='worker').length;
  if(workers.length+pendingWorkers<cfg.workers+(style.workers||0)&&supply.food>=110) aiQueue('worker');
  // Towers once the first wave is out, so early stock goes to the army.
  if(style.tower&&f.ai.waves>0&&!game.buildings.some(b=>b.team===1&&b.kind==='tower'&&b.hp>0)&&supply.wood>=85&&supply.iron>=35){
    supply.wood-=85;supply.iron-=35;
    const spot=aiTowerSpot(),spec=structures.tower,site={x:spot.x,y:spot.y,kind:'tower',team:1,radius:spec.radius,hp:1,max:spec.hp,progress:0,cooldown:0,hit:0};
    game.buildings.push(site);
    const builder=workers.sort((a,b)=>distance(a,site)-distance(b,site))[0];
    if(builder) builder.command={action:'build',target:site};
  }
}
// On painted maps the AI bridges water that cuts it off from the player.
function aiBridge(workers){
  const f=game.free,supply=f.enemyStock,hall=building(1,'hall'),keep=building(0,'keep');
  if(!game.terrain||!hall||!keep) return;
  const site=f.ai.bridge;
  if(site&&site.hp>0){
    if(site.progress<1&&!workers.some(u=>u.command?.target===site)){
      const builder=workers.slice().sort((a,b)=>distance(a,site)-distance(b,site))[0];
      if(builder) builder.command={action:'build',target:site};
    }
    return;
  }
  if(reachable(hall,keep)||game.time<(difficulty[f.config.level].bridgeAt||0)) return;
  const plan=planBridgeBetween(hall,keep);
  if(!plan) return;
  const cost=bridgeCost(plan);
  if(supply.wood<cost.wood) return;
  supply.wood-=cost.wood;
  f.ai.bridge=bridgeSite(plan,1);
  game.buildings.push(f.ai.bridge);
  const builder=workers.slice().sort((a,b)=>distance(a,f.ai.bridge)-distance(b,f.ai.bridge))[0];
  if(builder) builder.command={action:'build',target:f.ai.bridge};
}
function aiRecruit(){
  const f=game.free,cfg=difficulty[f.config.level],style=aiStyle();
  const army=game.units.filter(u=>u.team===1&&u.hp>0&&isSoldier(u)).length+f.recruits.filter(job=>job.kind!=='worker').length;
  // The army cap grows with match time and with unspent stock, so long games keep escalating.
  const stock=Object.values(f.enemyStock).reduce((sum,v)=>sum+v,0);
  if(army>=cfg.army+Math.min(8,Math.floor(game.time/150))+Math.min(cfg.rich,Math.floor(stock/400))) return;
  const playerSiege=game.units.filter(u=>u.team===0&&u.hp>0&&(u.kind==='catapult'||u.kind==='chariot')).length;
  const weights=Object.entries(style.mix).map(([kind,w])=>[kind,w+(kind==='rider'&&playerSiege>=2?3:0)]).filter(([kind,w])=>w>0);
  let roll=random()*weights.reduce((sum,[,w])=>sum+w,0);
  const order=[];
  for(const [kind,w] of weights){roll-=w;if(roll<=0&&!order.length)order.push(kind);}
  for(const [kind] of weights) if(!order.includes(kind)) order.push(kind);
  let queued=0;
  // An army of six or more gets a leader for its aura.
  if(army>=6&&!leaderCount(1)&&aiQueue('leader')) queued++;
  for(const kind of order) if(aiQueue(kind)&&++queued>=2) return;
}
// Seconds the base stays on alert for an intruder it lost sight of.
const defendMemory=10;
function aiDefend(soldiers){
  const base=game.buildings.filter(b=>b.team===1&&b.hp>0);
  const threats=game.units.filter(u=>u.team===0&&u.hp>0&&u.kind!=='convoy'&&u.sighted&&game.time-u.sighted.at<defendMemory&&base.some(b=>distance(u.sighted,b)<260));
  if(!threats.length) return false;
  for(const u of soldiers.filter(u=>!u.raiding)){
    const threat=threats.reduce((best,t)=>distance(u,t.sighted)<distance(u,best.sighted)?t:best);
    if(u.command?.target!==threat) u.command={action:'attack',target:threat};
  }
  return true;
}
function aiWave(soldiers){
  const f=game.free,ai=f.ai,cfg=difficulty[f.config.level],style=aiStyle();
  if(ai.wave){
    const wave=ai.wave;
    wave.members=wave.members.filter(u=>u.hp>0&&u.raiding);
    for(const u of wave.members) if(u.hp<style.retreat*types[u.kind].hp) aiRecall(u);
    wave.members=wave.members.filter(u=>u.raiding);
    const power=wave.members.reduce((sum,u)=>sum+unitPower(u),0);
    if(!wave.members.length||power<wave.start*.35){
      wave.members.forEach(aiRecall);
      ai.wave=null;ai.nextWave=game.time+cfg.interval*1.5;
      return;
    }
    if(!wave.target||wave.target.hp<=0||wave.target.delivered||wave.members.some(u=>!u.command)){
      const next=aiTargets()[0],beats=defense=>power>=defense*cfg.ratio*.8;
      if(next&&beats(next.defense)){wave.target=next.target;aiAttack(wave.members,next);}
      // A scouting wave marches on until it arrives or meets too much.
      else if(!wave.target&&wave.spot&&beats(defenseAt(wave.spot))&&wave.members.every(u=>u.command&&!u.blocked)) return;
      else{wave.members.forEach(aiRecall);ai.wave=null;ai.nextWave=game.time+cfg.interval;}
    }
    return;
  }
  if(game.time<ai.nextWave) return;
  const idle=soldiers.filter(u=>!u.raiding&&u.kind!=='scout'&&(!u.command||u.command.action==='move'||u.command.action==='advance'));
  const hall=building(1,'hall')||enemyHome;
  const keepHome=idle.slice().sort((a,b)=>distance(a,hall)-distance(b,hall)).slice(0,cfg.guard);
  const available=idle.filter(u=>!keepHome.includes(u));
  if(available.length<cfg.minWave) return;
  const targets=aiTargets();
  const power=available.reduce((sum,u)=>sum+unitPower(u),0);
  // A wave strong enough to take the keep goes straight for it. Each raid that avoided the keep
  // lowers the bar a little, so a stalemate turns into an all-in push.
  const patience=Math.max(.65,1-.05*(f.ai.harass||0));
  const decisive=targets.find(t=>t.target.kind==='keep'&&power>=t.defense*cfg.ratio*1.15*patience);
  const beatable=t=>power>=t.defense*cfg.ratio*style.wave;
  let best=decisive||targets[0];
  // A planned push on the keep is not traded for a scouting trip.
  if(!decisive&&!(best&&beatable(best))) best=aiScout(beatable)||best;
  if(!best) return;
  const forced=game.time>=ai.nextWave+120;
  if(!beatable(best)&&!forced) return;
  aiAttack(available,best);
  ai.harass=best.target?.kind==='keep'?0:(ai.harass||0)+1;
  ai.wave={members:available,target:best.target,spot:best.spot,start:power};
  ai.waves++;
  gameAudio.sfx('alarm');
  notice(best.kind==='scout'?'قوات الراية الحمرا طالعة تدوّر على مواقعك!':best.kind==='economy'?'قوات الراية الحمرا بتغير على عمالك!':'قوات الراية الحمرا بتتحرك ناحية '+(labels[best.target.kind]||'مواقعك')+'!');
}
// In project mode the enemy climbs to the project's age under the player's rules: same price, time, city and crossing.
function aiAge(dt){
  const f=game.free,supply=f.enemyStock;
  f.enemyAge??=0;
  if(f.enemyAge>=structures.project.age) return;
  const {cost,time}=ages[f.enemyAge+1],hasCity=readyCities(1).length>0;
  if(f.enemyResearch>0){
    if(!hasCity){
      for(const [key,n] of Object.entries(cost)) supply[key]+=n;
      f.enemyResearch=0;
      return;
    }
    f.enemyResearch-=dt;
    if(f.enemyResearch<=0) f.enemyAge++;
    return;
  }
  if(!hasCity||(f.enemyAge===1&&!game.terrain&&game.bridge.owner!==1)) return;
  // A fifth worker comes first: research at kick-off would eat the food and stunt the economy.
  if(game.units.filter(u=>u.team===1&&u.kind==='worker'&&u.hp>0).length<5) return;
  if(!Object.entries(cost).every(([key,n])=>supply[key]>=n)) return;
  for(const [key,n] of Object.entries(cost)) supply[key]-=n;
  f.enemyResearch=time;
}
// How far a team's civic project is, from 0 to 1, or null when it has none standing.
function projectProgress(team){
  const sites=game.buildings.filter(b=>b.team===team&&b.kind==='project'&&b.hp>0);
  return sites.length?Math.max(...sites.map(b=>b.progress)):null;
}
function tickFree(dt){
  const f=game.free,supply=f.enemyStock,cfg=difficulty[f.config.level];
  f.ai??=newAI(f.config.level);
  if(f.config.win==='project') aiAge(dt);
  if(game.time>=f.ai.nextThink){
    f.ai.nextThink=game.time+cfg.think;
    aiEconomy();
    aiRecruit();
    const soldiers=game.units.filter(u=>u.team===1&&u.hp>0&&isSoldier(u));
    if(!aiDefend(soldiers)) aiWave(soldiers);
  }
  if(game.time<f.nextAction)return;
  f.nextAction=game.time+cfg.interval;
  if(f.config.win==='trade'&&supply.wood>=32){
    const gold=14+civBonus('trade',1);
    supply.wood-=32;supply.gold+=gold;f.enemyTrade+=gold;
  }
  if(f.config.win==='project'&&f.enemyAge>=structures.project.age&&supply.wood>=145&&supply.gold>=95&&supply.iron>=75&&!building(1,'project')){
    supply.wood-=145;supply.gold-=95;supply.iron-=75;
    const spot=game.terrain?snapToGround({x:aiHome().x+50,y:aiHome().y-110}):{x:1120,y:365};
    const spec=structures.project,site={x:spot.x,y:spot.y,kind:'project',team:1,radius:spec.radius,hp:spec.hp,max:spec.hp,progress:0,cooldown:0,hit:0};
    game.buildings.push(site);
    const builder=game.units.find(u=>u.kind==='worker'&&u.team===1&&u.hp>0);
    if(builder)builder.command={action:'build',target:site};
    gameAudio.sfx('alarm');
    notice('الخصم بدأ مشروعه الحضاري! اهدمه قبل ما يكمّل.');
  }
}
function completeFreeTraining(dt){
  const pending=[];
  for(const job of game.free.recruits){
    if(job.camp.hp<=0)continue;
    job.left-=dt;
    if(job.left>0)pending.push(job);
    else{const spot=snapToGround({x:job.camp.x-24,y:job.camp.y+24});spawn(job.kind,1,spot.x,spot.y);}
  }
  game.free.recruits=pending;
}
configureMenu();
for(const panel of ['build','training','research','decrees']){
  $('show-'+panel).onclick=()=>$('combat-dock').setAttribute('data-panel',panel);
}
$('show-counts').onclick=()=>document.body.classList.toggle('show-counts');
new ResizeObserver(resize).observe(map);

reset();resize();
booted=true;
$('chronicle').addEventListener('cancel',event=>{if(!matchStarted) event.preventDefault();});
if(typeof HTMLDialogElement!=='undefined'){
  historyMode.updateTimeline();openMenu();
  if(window.matchMedia?.('(max-width: 899px), (max-height: 519px)')?.matches) $('small-screen').showModal();
}
let last=performance.now(),lastUI=0;
function frame(now){
  if(historyMode.render(now)){last=now;requestAnimationFrame(frame);return;}
  const dt=clamp((now-last)/1000,0,.05);last=now;
  if(!game.paused && !game.result && !$('guide').open && !$('chronicle').open) tick(dt*(game.free?.speed||1));
  paint();
  if(now-lastUI>150){updateUI();lastUI=now;}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
