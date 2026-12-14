// Sound for the whole game: synthesized samples from assets/audio (tools/build_audio.py),
// a small maqam sequencer for the music, and procedural wind, water and birds.
// Browsers keep audio locked until the first click or key press, so init() runs on any gesture.
/* exported gameAudio */
const gameAudio=(()=>{
  const version=(document.currentScript?.src?.match(/[?&]v=([\w.-]+)/)||[])[1]||'';
  const url=name=>'assets/audio/'+name+'.mp3'+(version&&version!=='dev'?'?v='+version:'');
  const names=['oud-d3','oud-a3','ney-d4','dum','tak','ka','riq','bendir','clash-1','clash-2','clash-3','arrow','boulder','fall','collapse',
    'hammer-1','hammer-2','horn','alarm','trained','coins','bell','sack','wood','tick','bird-1','bird-2','bird-3','victory','defeat'];
  const prefsKey='rise-of-power-audio-v1';
  const defaults={master:80,music:45,effects:75,ambient:40,muted:false};
  let prefs={...defaults};
  try{prefs={...defaults,...JSON.parse(localStorage.getItem(prefsKey)||'{}')};}catch{}
  // Each effect: sample(s), loudness, pitch spread, minimum gap between plays (seconds).
  const effects={
    select:{files:['oud-a3'],gain:.32,rate:[1.33,1.5],gap:.06,cut:.35},
    order:{files:['oud-d3'],gain:.3,rate:[1.5,1.5],gap:.06,cut:.3,then:{files:['oud-d3'],rate:2,delay:.07}},
    tick:{files:['tick'],gain:.25,rate:[.95,1.05],gap:.03},
    clash:{files:['clash-1','clash-2','clash-3'],gain:.42,rate:[.9,1.12],gap:.07},
    arrow:{files:['arrow'],gain:.35,rate:[.92,1.1],gap:.08},
    boulder:{files:['boulder'],gain:.7,rate:[.9,1.05],gap:.15},
    fall:{files:['fall'],gain:.5,rate:[.85,1.1],gap:.1},
    collapse:{files:['collapse'],gain:.85,rate:[.9,1],gap:.6},
    hammer:{files:['hammer-1','hammer-2'],gain:.32,rate:[.9,1.1],gap:.22},
    built:{files:['wood'],gain:.55,rate:[1,1],gap:.3},
    trained:{files:['trained'],gain:.5,rate:[1,1],gap:.4},
    research:{files:['bell'],gain:.5,rate:[1,1],gap:.5},
    age:{files:['horn'],gain:.6,rate:[1,1],gap:1},
    coins:{files:['coins'],gain:.5,rate:[.95,1.05],gap:.1},
    deposit:{files:['sack'],gain:.28,rate:[.9,1.1],gap:.25},
    alarm:{files:['alarm'],gain:.75,rate:[1,1],gap:4},
    victory:{files:['victory'],gain:.85,rate:[1,1],gap:3},
    defeat:{files:['defeat'],gain:.85,rate:[1,1],gap:3}
  };
  const maqams={kurd:[0,1,3,5,7,8,10],hijaz:[0,1,4,5,7,8,10],nahawand:[0,2,3,5,7,8,11]};
  const moods={
    menu:{maqam:'nahawand',tempo:64,drum:'none'},
    story:{maqam:'kurd',tempo:76,drum:'wahda'},
    battle:{maqam:'hijaz',tempo:98,drum:'maqsum'}
  };
  let ctx=null,bus=null,buffers=new Map(),loading=null,lastPlay=new Map(),voices=0;
  let view=null,mood='menu',intensity=0,scene={water:false,birds:false},ambient=null;
  let seq={step:0,next:0,phrase:[],bar:0};
  // Osama's tracks: «The Four-Motif Journey» on the start screen, «Living Civilization» while playing,
  // «Calculated Tension» when the enemy is at the gates, «Triumph of Pharaoh» once after a win.
  // Each streams through an <audio> element, so the long files are never decoded into memory,
  // and still goes through the music bus for volume and mute.
  const tracks={menu:{file:'theme',gain:1.6},story:{file:'play',gain:1.1},battle:{file:'play',gain:1.1},
    tension:{file:'tension',gain:1.05},victory:{file:'victory-theme',gain:1.5,once:true}};
  const players=new Map();
  // Tension starts at once and holds for 15 s after the last threat, so short lulls don't flip the music.
  let tenseUntil=-1;
  const current=()=>mood==='battle'&&ctx&&ctx.currentTime<tenseUntil?tracks.tension:tracks[mood];

  function store(){try{localStorage.setItem(prefsKey,JSON.stringify(prefs));}catch{}}
  function syncControls(){
    for(const key of ['master','music','effects','ambient']){const el=document.getElementById(key+'-volume');if(el)el.value=String(prefs[key]);}
    for(const id of ['mute','hist-mute','menu-mute']){
      const el=document.getElementById(id);if(!el)continue;
      el.textContent=id==='menu-mute'?(prefs.muted?'🔇 الصوت مكتوم · شغّله':'🔊 الصوت شغّال · اكتمه'):prefs.muted?'🔇':'🔊';
      el.setAttribute('aria-label',prefs.muted?'شغّل الصوت':'اكتم الصوت');
      el.setAttribute('aria-pressed',String(prefs.muted));
    }
  }
  function levels(){
    for(const key of ['master','music','effects','ambient']){
      const el=document.getElementById(key+'-volume');
      if(el&&el.value!==undefined&&el.value!=='')prefs[key]=Math.max(0,Math.min(100,Number(el.value)));
    }
    store();syncControls();
    if(!ctx)return;
    const now=ctx.currentTime;
    // Sliders follow a power curve so the low half stays usable. The make-up gains bring a
    // default mix to about -15 LUFS with peaks near -2 dBFS (measured in Chrome); the limiter catches the rest.
    const curve=v=>(v/100)**1.5;
    bus.master.gain.setTargetAtTime(prefs.muted?0:curve(prefs.master)*1.8,now,.05);
    bus.music.gain.setTargetAtTime(curve(prefs.music)*1.4,now,.1);
    bus.effects.gain.setTargetAtTime(curve(prefs.effects),now,.05);
    bus.ambient.gain.setTargetAtTime(curve(prefs.ambient)*1.2,now,.2);
  }
  function setMuted(value){prefs.muted=Boolean(value);levels();}
  function toggleMute(){setMuted(!prefs.muted);if(!prefs.muted)init();}

  function init(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return false;
    if(!ctx){
      ctx=new Context();
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-10;limiter.knee.value=8;limiter.ratio.value=6;limiter.attack.value=.003;limiter.release.value=.2;
      limiter.connect(ctx.destination);
      bus={master:ctx.createGain()};bus.master.connect(limiter);
      for(const key of ['music','effects','ambient']){bus[key]=ctx.createGain();bus[key].connect(bus.master);}
      levels();
      load();
      startTheme();
      startAmbient();
      setInterval(schedule,90);
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    return true;
  }
  function load(){
    if(loading)return loading;
    loading=Promise.all(names.map(name=>fetch(url(name)).then(r=>{if(!r.ok)throw Error(name);return r.arrayBuffer();})
      .then(data=>new Promise((ok,fail)=>ctx.decodeAudioData(data,ok,fail))).then(buffer=>buffers.set(name,buffer)).catch(()=>{})));
    return loading;
  }
  function ready(){return ctx&&ctx.state==='running';}

  // Plays one sample. Returns false when it was skipped (locked, not loaded, or too many voices).
  function sample(name,{gain=1,rate=1,pan=0,when=0,out='effects',cut=0}={}){
    if(!ready())return false;
    const buffer=buffers.get(name);
    if(!buffer||voices>=32)return false;
    const src=ctx.createBufferSource(),amp=ctx.createGain(),start=Math.max(ctx.currentTime,when);
    src.buffer=buffer;src.playbackRate.value=rate;amp.gain.value=gain;
    let node=src;
    if(pan&&ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));src.connect(p);node=p;}
    node.connect(amp);amp.connect(bus[out]);
    if(cut){amp.gain.setValueAtTime(gain,start+cut*.6);amp.gain.linearRampToValueAtTime(0,start+cut);}
    voices++;src.onended=()=>{voices--;};
    src.start(start);if(cut)src.stop(start+cut+.02);
    return true;
  }
  // Where the camera looks decides how loud a world event is and which side it comes from.
  function placeAt(point){
    if(!point||!view)return {gain:1,pan:0};
    const v=view();if(!v)return {gain:1,pan:0};
    const dx=(point.x-v.x)/(v.w/2),dy=(point.y-v.y)/(v.h/2);
    const outside=Math.max(0,Math.hypot(Math.max(0,Math.abs(dx)-1),Math.max(0,Math.abs(dy)-1)));
    return {gain:Math.max(0,1-outside*1.6)*(.75+.25/Math.max(1,v.w/1280)),pan:Math.max(-1,Math.min(1,dx))*.6};
  }
  function sfx(type,point){
    const spec=effects[type];
    if(!spec||!ready())return false;
    const now=ctx.currentTime;
    if(now-(lastPlay.get(type)??-9)<spec.gap)return false;
    const {gain,pan}=placeAt(point);
    if(gain<=.02)return false;
    lastPlay.set(type,now);
    const file=spec.files[Math.floor(Math.random()*spec.files.length)];
    const rate=spec.rate[0]+Math.random()*(spec.rate[1]-spec.rate[0]);
    const played=sample(file,{gain:spec.gain*gain,rate,pan,cut:spec.cut||0});
    if(played&&spec.then)sample(spec.then.files[0],{gain:spec.gain*gain,rate:spec.then.rate,pan,when:now+spec.then.delay,cut:spec.cut||0});
    return played;
  }

  function startTheme(){
    if(typeof Audio!=='function'||!ctx.createMediaElementSource)return;
    for(const track of Object.values(tracks)){
      const file=track.file;if(players.has(file))continue;
      const el=new Audio(url(file));el.loop=!track.once;el.preload=file==='theme'?'auto':'metadata';
      // The victory piece plays once, then the start-screen theme returns.
      if(track.once)el.addEventListener('ended',()=>{el.currentTime=0;if(mood==='victory')setMood('menu');});
      const gain=ctx.createGain();gain.gain.value=0;
      ctx.createMediaElementSource(el).connect(gain);gain.connect(bus.music);
      players.set(file,{el,gain,stop:0});
    }
    applyTheme();
  }
  function themeActive(){return players.has(current()?.file);}
  function applyTheme(){
    if(!ctx||!players.size)return;
    const wanted=current();
    const now=ctx.currentTime;
    for(const [file,p] of players){
      p.gain.gain.cancelScheduledValues(now);p.gain.gain.setValueAtTime(p.gain.gain.value,now);
      clearTimeout(p.stop);
      if(wanted?.file===file){
        // Story and battles share a track, so moving between them never restarts it.
        if(wanted.once&&p.el.paused)p.el.currentTime=0;
        if(p.el.paused)p.el.play().catch(()=>{});
        p.gain.gain.linearRampToValueAtTime(wanted.gain,now+1.2);
      }else{
        p.gain.gain.linearRampToValueAtTime(0,now+1.5);
        p.stop=setTimeout(()=>{if(current()?.file!==file)p.el.pause();},1600);
      }
    }
  }

  // ---- ambience: wind always, water near rivers and seas, birds in the story ----
  function startAmbient(){
    const length=ctx.sampleRate*4,buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
    let brown=0;for(let i=0;i<length;i++){brown=(brown+(Math.random()*2-1)*.02)/1.02;data[i]=brown*3.5;}
    // Crossfade the loop seam so the wind never clicks.
    for(let i=0;i<2048;i++){const a=i/2048;data[i]=data[i]*a+data[length-2048+i]*(1-a);}
    const make=(type,freq,q)=>{const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;src.loopEnd=(length-2048)/ctx.sampleRate;
      const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;const g=ctx.createGain();g.gain.value=0;
      src.connect(f);f.connect(g);g.connect(bus.ambient);src.start(ctx.currentTime,Math.random()*3);return {src,f,g};};
    ambient={wind:make('lowpass',420,.4),water:make('bandpass',900,.7),birdAt:ctx.currentTime+4};
    const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=.07;depth.gain.value=180;lfo.connect(depth);depth.connect(ambient.wind.f.frequency);lfo.start();
    applyScene();
  }
  function applyScene(){
    if(!ambient)return;
    const now=ctx.currentTime;
    ambient.wind.g.gain.setTargetAtTime(mood==='menu'?.35:.5,now,1);
    ambient.water.g.gain.setTargetAtTime(scene.water?.4:0,now,1);
    ambient.water.f.frequency.setTargetAtTime(scene.water==='sea'?520:scene.water==='canals'?1300:850,now,1);
  }
  function setScene(next){scene={water:false,birds:false,...next};applyScene();}

  // ---- music: a sequencer on a 16th-note grid, scheduled a little ahead of time ----
  function setMood(next,level=0,threat=false){
    if(!moods[next]&&!tracks[next])return;
    const before=current()?.file;
    if(next!==mood){mood=next;seq.phrase=[];seq.bar=0;applyScene();}
    intensity=Math.max(0,Math.min(1,level));
    if(ctx&&next==='battle'&&(threat||intensity>.35))tenseUntil=ctx.currentTime+15;
    if(current()?.file!==before)applyTheme();
  }
  function note(degree,octave=0){
    const scale=maqams[(moods[mood]||moods.menu).maqam],len=scale.length;
    const index=((degree%len)+len)%len,shift=Math.floor(degree/len)+octave;
    return scale[index]+12*shift;
  }
  function oud(semi,when,gain){
    const file=semi>=7?'oud-a3':'oud-d3',ref=semi>=7?7:0;
    sample(file,{gain,rate:2**((semi-ref)/12),when,out:'music',cut:1.6});
  }
  function ney(semi,when,length,gain){
    sample('ney-d4',{gain,rate:2**(semi/12),when,out:'music',cut:Math.min(3.2,length)});
  }
  function phrase(){
    // A short melody: walk the scale from the tonic or fifth, rest now and then, and land home.
    let degree=Math.random()<.5?0:4;const notes=[];
    const steps=mood==='battle'?6:5;
    for(let i=0;i<steps;i++){
      notes.push(Math.random()<.18&&i>0?null:degree);
      degree+=[-2,-1,-1,1,1,2][Math.floor(Math.random()*6)];
      degree=Math.max(-3,Math.min(8,degree));
    }
    notes.push(0);
    return notes;
  }
  function drums(step,when){
    const kind=(moods[mood]||moods.menu).drum,hot=intensity;
    if(kind==='maqsum'){
      // Maqsum: DUM tak . tak DUM . tak .  (eighth notes)
      if(step%2)return;
      const e=(step/2)%8;
      if(e===0||e===4)sample('dum',{gain:.55+.2*hot,when,out:'music'});
      if(e===1||e===3||e===6)sample('tak',{gain:.32+.15*hot,when,out:'music'});
      if(hot>.45&&(e===2||e===7))sample('ka',{gain:.22,when,out:'music'});
      if(hot>.6&&e===5)sample('riq',{gain:.25,when,out:'music'});
    }else if(kind==='wahda'){
      if(step===0)sample('bendir',{gain:.45,when,out:'music'});
      if(step===8)sample('ka',{gain:.16,when,out:'music'});
      if(step===12&&seq.bar%2)sample('ka',{gain:.12,when,out:'music'});
    }
  }
  function tickMusic(when,beat){
    if(themeActive()){seq.step++;return;}
    const step=seq.step%16;
    drums(step,when);
    if(mood==='battle'){
      // Oud ostinato on eighth notes, a ney call every fourth bar when the fight heats up.
      const riff=[0,0,4,3,0,0,1,0];
      if(step%2===0)oud(note(riff[(step/2)%8],0),when,.3+.15*intensity);
      if(step===0&&seq.bar%4===3&&intensity>.25){const m=phrase();m.slice(0,4).forEach((d,i)=>{if(d!==null)ney(note(d,1),when+i*beat,beat*1.8,.32);});}
    }else{
      if(!seq.phrase.length&&step===0){seq.phrase=phrase();seq.voice=seq.bar%2&&mood==='story'?'ney':'oud';}
      if(step%4===0&&seq.phrase.length){
        const d=seq.phrase.shift();
        if(d!==null){if(seq.voice==='ney')ney(note(d,1),when,beat*1.9,.34);else oud(note(d,0),when,.42);}
      }
      if(step===0&&!seq.phrase.length)oud(note(0,-1)+12,when,.18);
    }
    if(step===15)seq.bar++;
    seq.step++;
  }
  function schedule(){
    if(!ready()||!buffers.size)return;
    const now=ctx.currentTime,{tempo}=moods[mood]||moods.menu;
    if(mood==='battle'&&tenseUntil>0&&now>=tenseUntil){tenseUntil=-1;applyTheme();}
    const beat=60/(tempo*(mood==='battle'?1+.12*intensity:1)),sixteenth=beat/4;
    if(seq.next<now)seq.next=now+.05;
    while(seq.next<now+.25){tickMusic(seq.next,beat);seq.next+=sixteenth;}
    if(scene.birds&&now>ambient.birdAt){
      sample('bird-'+(1+Math.floor(Math.random()*3)),{gain:.25+.2*Math.random(),rate:.9+.25*Math.random(),pan:Math.random()*1.4-.7,out:'ambient'});
      ambient.birdAt=now+5+Math.random()*9;
    }
  }

  // Any click or key unlocks audio; buttons tick.
  window.addEventListener('pointerdown',()=>{if(!prefs.muted)init();},{capture:true});
  window.addEventListener('keydown',()=>{if(!prefs.muted)init();},{capture:true});
  window.addEventListener('click',event=>{if(event.target?.closest?.('button'))sfx('tick');},{capture:true});

  function bindControls(){
    for(const key of ['master','music','effects','ambient']){const el=document.getElementById(key+'-volume');if(el)el.oninput=levels;}
    for(const id of ['mute','hist-mute','menu-mute']){const el=document.getElementById(id);if(el)el.onclick=toggleMute;}
    syncControls();
  }
  // Story calls by its own names.
  function play(kind,point){return sfx({chapter:'victory',build:'built'}[kind]||kind,point);}
  return {files:()=>[...names,...new Set(Object.values(tracks).map(t=>t.file))].map(name=>'assets/audio/'+name+'.mp3'),init,levels,play,sfx,setMood,setScene,setView:fn=>{view=fn;},toggleMute,setMuted,bindControls,
    state:()=>({tense:Boolean(ctx&&ctx.currentTime<tenseUntil),tracks:Object.fromEntries([...players].map(([f,p])=>[f,{playing:!p.el.paused,time:p.el.currentTime,gain:p.gain.gain.value}])),context:ctx?.state||'none',loaded:buffers.size,total:names.length,muted:prefs.muted,mood,intensity,voices,prefs:{...prefs}})};
})();
