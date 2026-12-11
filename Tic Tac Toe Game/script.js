(function(){
const $=s=>document.querySelector(s);
// win lines are built per board size by mkLines()
const cfg={mode:'bot',diff:'hard',me:'X',sound:true,vol:.7,camp:false,lvl:1};
let board,turn,starter='X',over,scores={X:0,O:0,D:0},timer;
const other=p=>p==='X'?'O':'X';

/* ---------- sound (Web Audio synth) ---------- */
let ac;
function ctx(){try{ if(!ac) ac=new (window.AudioContext||window.webkitAudioContext)(); if(ac.state==='suspended') ac.resume(); return ac;}catch(e){return null}}
function tone(f,d,type,v,at,to){
  if(!cfg.sound||cfg.vol<=0) return; const a=ctx(); if(!a) return;
  const t=a.currentTime+(at||0), o=a.createOscillator(), g=a.createGain();
  o.type=type||'sine'; o.frequency.setValueAtTime(f,t);
  if(to) o.frequency.exponentialRampToValueAtTime(to,t+d);
  g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(Math.max(.0002,(v||.2)*cfg.vol*1.4),t+.012);
  g.gain.exponentialRampToValueAtTime(0.0001,t+d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t+d+.02);
}
const sfx={
  tap:()=>tone(700,.05,'triangle',.12),
  X:()=>{tone(420,.14,'triangle',.25,0,300);tone(840,.08,'sine',.08)},
  O:()=>{tone(620,.18,'sine',.28,0,820);tone(310,.1,'sine',.1)},
  win:()=>[523,659,784,1047,1319].forEach((f,i)=>{tone(f,.28,'triangle',.22,i*.09);tone(f*2,.2,'sine',.05,i*.09)}),
  lose:()=>[392,349,311,262].forEach((f,i)=>tone(f,.3,'sawtooth',.1,i*.14)),
  draw:()=>{tone(330,.22,'square',.07);tone(330,.3,'square',.07,.2)}
};
const sfxNormal={...sfx};
const sfxCute={
  tap:()=>tone(900,.06,'sine',.16,0,1250),
  X:()=>{tone(650,.12,'sine',.28,0,1050);tone(1050,.2,'sine',.22,.1,600);tone(1300,.1,'triangle',.06,.05)},
  O:()=>{tone(280,.22,'sine',.32,0,950);tone(950,.12,'triangle',.12,.12,1400)},
  win:()=>[784,988,1175,1568,1976,2349].forEach((f,i)=>{tone(f,.45,'sine',.2,i*.1);tone(f*2,.3,'triangle',.05,i*.1)}),
  lose:()=>[587,523,440].forEach((f,i)=>tone(f,.4,'sine',.2,i*.22,f*.94)),
  draw:()=>{tone(494,.18,'sine',.22,0,520);tone(392,.26,'sine',.22,.2,380)}
};

/* ---------- game logic ---------- */
function winner(b){for(const l of LINES){const v=b[l[0]];if(v&&l.every(i=>b[i]===v))return{m:v,line:l}}return null}
const empties=b=>b.map((v,i)=>v?null:i).filter(i=>i!==null);
function nega(b,p,d){
  const w=winner(b); if(w) return d-10;
  const e=empties(b); if(!e.length) return 0;
  let best=-99;
  for(const i of e){b[i]=p;best=Math.max(best,-nega(b,other(p),d+1));b[i]=null}
  return best;
}
function bestMoves(b,p){
  let top=-99,list=[];
  for(const i of empties(b)){b[i]=p;const s=-nega(b,other(p),1);b[i]=null;
    if(s>top){top=s;list=[i]}else if(s===top)list.push(i)}
  return list;
}
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function findLine(b,p){ // a cell that completes a line for p
  for(const i of empties(b)){b[i]=p;const w=winner(b);b[i]=null;if(w)return i}
  return null;
}
function bigPick(p,e){
  const rate={easy:.55,medium:.18,hard:.05,max:0}[cfg.diff]||.1,o=other(p);
  if(Math.random()<rate)return rnd(e);
  const mw=[1,4,20,200,200],ow=[1,3,15,150,150],mid=(N-1)/2;
  let best=-1,list=[];
  for(const i of e){
    let s=0;
    for(const l of LINES){
      if(!l.includes(i))continue;
      let m=0,q=0;
      for(const j of l){if(board[j]===p)m++;else if(board[j]===o)q++}
      if(q===0)s+=mw[m];else if(m===0)s+=ow[q];
    }
    s+=3-(Math.abs(Math.floor(i/N)-mid)+Math.abs(i%N-mid))*.5;
    if(s>best+1e-9){best=s;list=[i]}else if(Math.abs(s-best)<1e-9)list.push(i);
  }
  return rnd(list);
}
function botPick(){
  const p=turn,e=empties(board);
  if(N>3)return bigPick(p,e);
  if(cfg.camp)return Math.random()<LEVELS[cfg.lvl-1].s?rnd(bestMoves(board,p)):rnd(e);
  if(cfg.diff==='easy') return Math.random()<.85?rnd(e):rnd(bestMoves(board,p));
  if(cfg.diff==='medium'){
    const w=findLine(board,p); if(w!==null&&Math.random()<.85) return w;
    const bl=findLine(board,other(p)); if(bl!==null&&Math.random()<.7) return bl;
    return rnd(e);
  }
  if(cfg.diff==='hard') return Math.random()<.15?rnd(e):rnd(bestMoves(board,p));
  return rnd(bestMoves(board,p));
}

/* ---------- UI ---------- */
const boardEl=$('#board'),overEl=$('#over'),statusEl=$('#status');
let N=3,K=3,LINES=mkLines(3,3),cells=[];
function mkLines(n,k){
  const L=[];
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)for(const[dr,dc]of[[0,1],[1,0],[1,1],[1,-1]]){
    const er=r+dr*(k-1),ec=c+dc*(k-1);
    if(er<0||er>=n||ec<0||ec>=n)continue;
    const l=[];for(let t=0;t<k;t++)l.push((r+dr*t)*n+c+dc*t);L.push(l);
  }
  return L;
}
function buildBoard(){
  boardEl.innerHTML='';boardEl.style.gridTemplateColumns='repeat('+N+',1fr)';
  boardEl.parentNode.classList.toggle('big',N>3);
  cells=[];
  for(let i=0;i<N*N;i++){
    const c=document.createElement('button');c.className='cell';c.setAttribute('aria-label','Cell '+(i+1));
    c.innerHTML='<i></i>';c.addEventListener('click',()=>onCell(i));boardEl.appendChild(c);cells.push(c);
  }
}
function ensureBoard(){
  const n=cfg.big?5:3;if(n===N&&cells.length)return;
  N=n;K=cfg.big?4:3;LINES=mkLines(N,K);buildBoard();
}
buildBoard();
const MARK={
  X:'<svg viewBox="0 0 100 100"><path class="a" pathLength="1" d="M18 18L82 82"/><path class="b" pathLength="1" d="M82 18L18 82"/></svg>',
  O:'<svg viewBox="0 0 100 100"><circle pathLength="1" cx="50" cy="50" r="33"/></svg>'
};
let curPack=null;
const markHTML=p=>curPack&&curPack.x?'<span class="pet">'+curPack[p.toLowerCase()]+'</span>':MARK[p];
function labels(){
  const bot=cfg.mode==='bot';
  const dn=cfg.camp?'Lv '+cfg.lvl:{easy:'Easy',medium:'Medium',hard:'Hard',max:'Unbeatable'}[cfg.diff];
  $('#lX').textContent=bot?(cfg.me==='X'?'You':'Bot · '+dn):'Player X';
  $('#lO').textContent=bot?(cfg.me==='O'?'You':'Bot · '+dn):'Player O';
}
const isBotTurn=()=>cfg.mode==='bot'&&turn!==cfg.me;
function who(p){return cfg.mode==='bot'?(p===cfg.me?'You':'Bot'):'Player '+p}
function setStatus(){
  if(over) return;
  statusEl.innerHTML=isBotTurn()?'Bot is thinking…':(cfg.mode==='bot'?'Your move':'Player '+turn+'’s move');
  statusEl.style.color=turn==='X'?'var(--x)':'var(--o)';
  $('#sX').classList.toggle('turn',turn==='X');$('#sO').classList.toggle('turn',turn==='O');
}
function drawScores(){$('#sX b').textContent=scores.X;$('#sO b').textContent=scores.O;$('#sD b').textContent=scores.D}
function newRound(keepStarter){
  clearTimeout(timer);
  ensureBoard();board=Array(N*N).fill(null);over=false;overEl.innerHTML='';
  lastPass=false;
  if(cfg.camp) starter=LEVELS[cfg.lvl-1].bot?'O':'X';
  else if(!keepStarter) starter=other(starter);
  turn=starter;
  cells.forEach(c=>{c.disabled=false;c.className='cell';c.firstChild.innerHTML=''});
  $('#next').classList.remove('ready');$('#next').textContent='New round';
  setStatus();sfx.tap();botMaybe();
}
function botMaybe(){
  if(over||!isBotTurn())return;
  cells.forEach(c=>c.disabled=true);
  timer=setTimeout(()=>{cells.forEach((c,i)=>c.disabled=!!board[i]);place(botPick())},450+Math.random()*450);
}
function onCell(i){ if(over||board[i]||isBotTurn())return; place(i) }
function place(i){
  const p=turn;board[i]=p;
  const c=cells[i];c.disabled=true;c.classList.add('m'+p.toLowerCase());c.firstChild.innerHTML=markHTML(p);
  sfx[p]();
  const w=winner(board);
  if(w){return finish(w)}
  if(!empties(board).length){return finish(null)}
  turn=other(p);setStatus();botMaybe();
}
function finish(w){
  over=true;cells.forEach(c=>c.disabled=true);
  $('#sX').classList.remove('turn');$('#sO').classList.remove('turn');
  if(w){
    scores[w.m]++;
    w.line.forEach(i=>cells[i].classList.add('win'));
    cells.forEach((c,i)=>{if(!w.line.includes(i))c.classList.add('dim')});
    const S=300/N,pt=i=>[(i%N)*S+S/2,Math.floor(i/N)*S+S/2],a=pt(w.line[0]),b=pt(w.line[w.line.length-1]);
    overEl.innerHTML=`<line pathLength="1" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
    const botLost=cfg.mode==='bot'&&w.m!==cfg.me;
    statusEl.textContent=cfg.mode==='bot'?(botLost?'Bot wins this one':'You win! 🎉'):'Player '+w.m+' wins! 🎉';
    statusEl.style.color=w.m==='X'?'var(--x)':'var(--o)';
    botLost?sfx.lose():(sfx.win(),confetti());
  }else{
    scores.D++;statusEl.textContent='It’s a draw';statusEl.style.color='var(--muted)';sfx.draw();
  }
  drawScores();
  $('#next').textContent='Next round';$('#next').classList.add('ready');
  if(cfg.camp)campaignEnd(w);
}
function confetti(){
  const cols=['var(--x)','var(--o)','var(--gold)','#ffffff'];
  for(let i=0;i<46;i++){
    const b=document.createElement('div');b.className='bit';
    b.style.left=Math.random()*100+'vw';b.style.background=cols[i%4];
    b.style.setProperty('--dx',(Math.random()*200-100)+'px');
    b.style.setProperty('--r',(Math.random()*900-450)+'deg');
    b.style.setProperty('--d',(1.4+Math.random()*1.2)+'s');
    b.style.animationDelay=Math.random()*.3+'s';
    document.body.appendChild(b);setTimeout(()=>b.remove(),3200);
  }
}

/* ---------- controls ---------- */
document.querySelectorAll('.seg').forEach(seg=>{
  seg.addEventListener('click',e=>{
    const btn=e.target.closest('button');if(!btn)return;
    const k=seg.dataset.k,v=btn.dataset.v;
    if(k==='mode'){cfg.camp=v==='level';cfg.mode=v==='pvp'?'pvp':'bot';
      if(cfg.camp){cfg.me='X';document.querySelectorAll('[data-k="me"] button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v==='X'))}}
    else cfg[k]=v;
    seg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===btn));
    $('#botOpts').hidden=!(cfg.mode==='bot'&&!cfg.camp);$('#levelOpts').hidden=!cfg.camp;
    if(cfg.camp)lvlUI();
    scores={X:0,O:0,D:0};drawScores();labels();starter='X';newRound(true);
  });
});
$('#next').addEventListener('click',()=>{
  if(cfg.camp&&lastPass&&cfg.lvl<LEVELS.length){cfg.lvl++;lvlUI();labels()}
  newRound(false);
});
$('#reset').addEventListener('click',()=>{scores={X:0,O:0,D:0};drawScores();starter='X';newRound(true)});
$('#snd').addEventListener('click',e=>{
  cfg.sound=!cfg.sound;e.currentTarget.textContent=cfg.sound?'🔊':'🔇';
  e.currentTarget.setAttribute('aria-label',cfg.sound?'Sound on':'Sound off');
  if(cfg.sound)sfx.tap();
});
/* ---------- levels ---------- */
const LEVELS=[
  {n:'Rookie',s:.05},{n:'Tinkerer',s:.2},{n:'Scout',s:.35},{n:'Trickster',s:.5,bot:1},{n:'Tactician',s:.65},
  {n:'Hustler',s:.8},{n:'Strategist',s:.88,bot:1},{n:'Mastermind',s:.94,draw:1},{n:'Grandmaster',s:.98,bot:1,draw:1},{n:'The Machine',s:1,draw:1}
];
let unlocked=1,lastPass=false;
try{const u=+localStorage.getItem('ttt-unlocked');if(u)unlocked=Math.min(LEVELS.length,Math.max(1,u));
  const v=localStorage.getItem('ttt-vol');if(v!==null&&v!=='')cfg.vol=Math.min(1,Math.max(0,+v))}catch(e){}
function lvlUI(){
  const box=$('#levels');box.innerHTML='';
  LEVELS.forEach((L,i)=>{
    const n=i+1,b=document.createElement('button');
    b.className='lvl'+(n<unlocked?' done':'')+(n===cfg.lvl?' cur':'');
    b.textContent=n>unlocked?'🔒':n;b.disabled=n>unlocked;b.setAttribute('aria-label','Level '+n+', '+L.n);
    b.onclick=()=>{cfg.lvl=n;lvlUI();labels();newRound(true)};
    box.appendChild(b);
  });
  const L=LEVELS[cfg.lvl-1];
  $('#lvlInfo').textContent='Level '+cfg.lvl+': '+L.n+'. '+(L.bot?'Bot moves first. ':'')+(L.draw?'Win or draw to advance.':'Win to advance.');
}
function campaignEnd(w){
  const L=LEVELS[cfg.lvl-1],pass=w?w.m===cfg.me:!!L.draw;lastPass=pass;
  if(pass&&cfg.lvl>=unlocked&&unlocked<LEVELS.length){unlocked=cfg.lvl+1;try{localStorage.setItem('ttt-unlocked',unlocked)}catch(e){}}
  const got=pass?ALL.filter(a=>a.lv===cfg.lvl&&!own.has(a.id)):[];
  got.forEach(a=>own.add(a.id));
  if(got.length){saveLook();$('#wardBtn').classList.add('dot')}
  statusEl.textContent=(pass?(cfg.lvl===LEVELS.length?'You beat The Machine! 🏆':(w?'Level cleared! 🎉':'Draw. Level cleared!')):(w?'Bot wins. Try again':'Draw. You need a win here'))+(got.length?' 🎁 New reward: '+got.map(a=>a.n).join(', '):'');
  $('#next').textContent=pass?(cfg.lvl<LEVELS.length?'Next level':'Play again'):'Retry';
  lvlUI();
}

/* ---------- settings ---------- */
// Add codes here, for example: CODES['HELLO']=()=>{ /* do something */ return 'Message to show'; };
/* ---------- rewards ---------- */
const SETS={classic:sfxNormal,cute:sfxCute,
  magic:{
    tap:()=>tone(1200,.08,'sine',.12,0,1800),
    X:()=>{tone(880,.25,'triangle',.2);tone(1320,.3,'sine',.12,.05);tone(1760,.35,'sine',.06,.1)},
    O:()=>{tone(660,.3,'triangle',.2,0,990);tone(1480,.3,'sine',.1,.08)},
    win:()=>[659,784,988,1319,1568,1976].forEach((f,i)=>tone(f,.5,'triangle',.18,i*.08)),
    lose:()=>[440,415,392,349].forEach((f,i)=>tone(f,.35,'triangle',.14,i*.16)),
    draw:()=>{tone(587,.25,'triangle',.15);tone(440,.35,'triangle',.15,.2)}
  },
  bloop:{
    tap:()=>tone(500,.05,'sine',.15,0,800),
    X:()=>tone(350,.16,'sine',.35,0,700),
    O:()=>tone(700,.16,'sine',.35,0,350),
    win:()=>[400,500,600,800,1000].forEach((f,i)=>tone(f,.15,'sine',.3,i*.07,f*1.5)),
    lose:()=>[500,400,300].forEach((f,i)=>tone(f,.2,'sine',.25,i*.15,f*.6)),
    draw:()=>{tone(450,.12,'sine',.25,0,300);tone(450,.12,'sine',.25,.18,300)}
  }};
const TS={ // one sound set per theme
  cute:sfxCute,
  sunset:{
    tap:()=>tone(660,.08,'triangle',.14),
    X:()=>{tone(392,.35,'triangle',.3);tone(784,.25,'sine',.08)},
    O:()=>{tone(523,.35,'triangle',.3);tone(1046,.25,'sine',.08)},
    win:()=>[392,440,523,587,659,784].forEach((f,i)=>tone(f,.5,'triangle',.22,i*.11)),
    lose:()=>[392,349,294].forEach((f,i)=>tone(f,.45,'triangle',.18,i*.2)),
    draw:()=>{tone(440,.4,'triangle',.2);tone(392,.5,'triangle',.2,.25)}
  },
  forest:{
    tap:()=>tone(220,.05,'triangle',.2,0,150),
    X:()=>{tone(190,.09,'triangle',.45,0,110);tone(95,.12,'sine',.25)},
    O:()=>{tone(2200,.07,'sine',.16,0,3200);tone(2800,.08,'sine',.14,.09,3600);tone(3000,.1,'sine',.1,.2,2400)},
    win:()=>[0,.15,.3,.45,.6].forEach((t,i)=>{tone(2400+i*220,.09,'sine',.16,t,3400+i*180);tone(3000,.07,'sine',.1,t+.07,2600)}),
    lose:()=>{tone(330,.35,'sine',.22,0,290);tone(290,.5,'sine',.22,.4,240)},
    draw:()=>{tone(180,.1,'triangle',.4,0,110);tone(180,.1,'triangle',.4,.2,110)}
  },
  neon:{
    tap:()=>tone(1500,.04,'square',.07),
    X:()=>tone(1400,.16,'sawtooth',.14,0,220),
    O:()=>{tone(440,.1,'square',.13);tone(880,.12,'square',.11,.08)},
    win:()=>[262,330,392,523,659,784,1047].forEach((f,i)=>tone(f,.12,'square',.11,i*.07)),
    lose:()=>tone(400,.7,'sawtooth',.14,0,50),
    draw:()=>{tone(600,.1,'square',.1);tone(600,.1,'square',.1,.16)}
  },
  gold:{
    tap:()=>tone(1760,.08,'sine',.1),
    X:()=>{tone(1319,.45,'sine',.22);tone(1976,.35,'sine',.1,.05);tone(2637,.25,'sine',.05,.1)},
    O:()=>{tone(988,.5,'sine',.22);tone(1480,.4,'sine',.1,.06);tone(1976,.3,'sine',.05,.1)},
    win:()=>[0,.07,.14,.21,.28,.35,.42].forEach((t,i)=>{tone(1319+i*110,.3,'sine',.16,t);tone(2637+i*150,.2,'sine',.06,t)}),
    lose:()=>{tone(110,1,'sine',.35);tone(220,.8,'triangle',.15);tone(165,.9,'sine',.15)},
    draw:()=>{tone(784,.4,'sine',.18);tone(659,.5,'sine',.18,.25)}
  }
};
Object.assign(SETS,{ // sounds tied to pieces (looked up by piece id)
  space:TS.neon,
  royal:TS.gold,
  ocean:{
    tap:()=>tone(600,.06,'sine',.14,0,900),
    X:()=>{tone(300,.14,'sine',.32,0,800);tone(500,.1,'sine',.18,.1,1000)},
    O:()=>{tone(1000,.7,'sine',.2);tone(1000,.7,'sine',.07,.22)},
    win:()=>[0,.1,.2,.3,.4,.5].forEach((t,i)=>tone(350+i*90,.16,'sine',.25,t,700+i*150)),
    lose:()=>tone(220,1,'sine',.3,0,110),
    draw:()=>{tone(1000,.5,'sine',.18);tone(750,.6,'sine',.18,.35)}
  },
  sport:{
    tap:()=>tone(180,.06,'triangle',.25,0,110),
    X:()=>{tone(160,.1,'sine',.55,0,60);tone(150,.08,'sine',.3,.14,70)},
    O:()=>{tone(2700,.12,'sine',.14,0,2900);tone(2700,.12,'sine',.14,.04,3000);tone(2800,.2,'sine',.12,.2,2600)},
    win:()=>{[0,.18,.36].forEach(t=>tone(2700,.15,'sine',.14,t,3000));[523,659,784,1047].forEach((f,i)=>tone(f,.25,'triangle',.18,.6+i*.1))},
    lose:()=>[392,330,262].forEach((f,i)=>tone(f,.3,'sawtooth',.1,i*.2)),
    draw:()=>{tone(2600,.4,'sine',.14,0,2500);tone(2600,.4,'sine',.14,.5,2500)}
  }
});
const THEMES=[
  {id:'default',n:'Classic',sw:['#e9f3ef','#e5513f','#0f9c8c']},
  {id:'cute',n:'Cute Pink',sw:['#ffe3ef','#ff6fa5','#9b6bff']},
  {id:'sunset',n:'Sunset',lv:2,sw:['#ffe6d5','#ff5a3c','#7b4dff']},
  {id:'forest',n:'Forest',lv:4,sw:['#0f2218','#ffb347','#7be08a']},
  {id:'neon',n:'Midnight Neon',lv:6,sw:['#0a0612','#ff2e93','#00e5ff']},
  {id:'gold',n:'Black and Gold',lv:8,sw:['#121008','#ffd34d','#f2f2f2']}
];
const PACKS=[
  {id:'classic',n:'Classic X and O',x:null,snd:'classic'},
  {id:'pets',n:'Cat and Bunny',x:'🐱',o:'🐰',snd:'cute'},
  {id:'fruit',n:'Fruit Salad',x:'🍓',o:'🍋',snd:'bloop',lv:1},
  {id:'space',n:'Outer Space',x:'🚀',o:'🪐',snd:'magic',lv:3},
  {id:'ocean',n:'Deep Sea',x:'🐙',o:'🐬',snd:'bloop',lv:5},
  {id:'myth',n:'Myth',x:'🐉',o:'🦄',snd:'magic',lv:7},
  {id:'sport',n:'Sports',x:'⚽',o:'🏀',snd:'bloop',lv:9},
  {id:'royal',n:'Royal',x:'👑',o:'💎',snd:'magic',lv:10}
];
const ALL=[...THEMES.map(t=>({...t,k:'theme'})),...PACKS.map(p=>({...p,k:'pack'}))];
const own=new Set(['default','classic']);
let eq={theme:'default',pack:'classic'};
try{
  JSON.parse(localStorage.getItem('ttt-own')||'[]').forEach(id=>own.add(id));
  const q=JSON.parse(localStorage.getItem('ttt-eq')||'null');if(q)eq={...eq,...q};
  if(localStorage.getItem('ttt-skin')==='cute'&&!q){own.add('cute');own.add('pets');eq={theme:'cute',pack:'pets'}}
}catch(e){}
ALL.forEach(a=>{if(a.lv&&a.lv<unlocked)own.add(a.id)});
function saveLook(){try{localStorage.setItem('ttt-own',JSON.stringify([...own]));localStorage.setItem('ttt-eq',JSON.stringify(eq))}catch(e){}}
function applyLook(){
  const r=document.documentElement;
  if(eq.theme==='default')delete r.dataset.skin;else r.dataset.skin=eq.theme;
  curPack=PACKS.find(p=>p.id===eq.pack)||PACKS[0];
  Object.assign(sfx,SETS[curPack.id]||SETS[curPack.snd]);
  r.style.setProperty('--px',curPack.x?'"'+curPack.x+' "':'""');
  r.style.setProperty('--po',curPack.o?'"'+curPack.o+' "':'""');
  if(board)cells.forEach((c,i)=>{if(board[i])c.firstChild.innerHTML=markHTML(board[i])});
}
function buildWard(){
  const mk=(list,kind,box)=>{
    box.innerHTML='';
    list.forEach(a=>{
      const has=own.has(a.id),on=eq[kind]===a.id,b=document.createElement('button');
      b.className='card'+(on?' on':'');b.disabled=!has;
      const pv=document.createElement('span');
      if(kind==='theme'){pv.className='sw';a.sw.forEach(c=>{const d=document.createElement('i');d.style.background=c;pv.appendChild(d)})}
      else{pv.className='pv';pv.textContent=a.x?a.x+a.o:'✕ ◯'}
      const nm=document.createElement('b');nm.textContent=a.n;
      const st=document.createElement('small');st.textContent=on?'Equipped':has?'Tap to equip':(a.lv?'Beat level '+a.lv:'Secret code');
      b.append(pv,nm,st);
      b.addEventListener('click',()=>{
        eq[kind]=a.id;applyLook();saveLook();buildWard();
        sfx.X();setTimeout(()=>sfx.O(),220);
      });
      box.appendChild(b);
    });
  };
  mk(THEMES,'theme',$('#themeList'));mk(PACKS,'pack',$('#packList'));
}
const ward=$('#ward');
$('#wardBtn').addEventListener('click',()=>{$('#wardBtn').classList.remove('dot');buildWard();ward.hidden=false;$('#closeWard').focus()});
const closeWard=()=>{ward.hidden=true;$('#wardBtn').focus()};
$('#closeWard').addEventListener('click',closeWard);
ward.addEventListener('click',e=>{if(e.target===ward)closeWard()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!ward.hidden)closeWard()});
const CODES={
  UNLOCKALL:()=>{
    ALL.forEach(a=>own.add(a.id));unlocked=LEVELS.length;
    try{localStorage.setItem('ttt-unlocked',unlocked)}catch(e){}
    saveLook();lvlUI();
    return 'Everything unlocked! All levels, themes and pieces. 🎉';
  },
  ST:()=>{
    if(eq.theme==='cute'&&eq.pack==='pets'){eq={theme:'default',pack:'classic'};applyLook();saveLook();return 'Back to the classic look.'}
    own.add('cute');own.add('pets');eq={theme:'cute',pack:'pets'};applyLook();saveLook();
    return 'Cute theme and Cat and Bunny unlocked! 🐱🐰 Find them in 🎁 Rewards.';
  }
};
applyLook();
const modal=$('#modal');
function openSet(){modal.hidden=false;$('#vol').focus()}
function closeSet(){modal.hidden=true;$('#set').focus()}
$('#set').addEventListener('click',openSet);
$('#closeSet').addEventListener('click',closeSet);
modal.addEventListener('click',e=>{if(e.target===modal)closeSet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)closeSet()});
function showVol(){const p=Math.round(cfg.vol*100);$('#vol').value=p;$('#volOut').textContent=p+'%'}
$('#vol').addEventListener('input',e=>{cfg.vol=e.target.value/100;showVol();try{localStorage.setItem('ttt-vol',cfg.vol)}catch(x){}});
$('#vol').addEventListener('change',()=>sfx.O());
showVol();
function redeem(){
  const inp=$('#code'),c=inp.value.trim().toUpperCase(),fn=CODES[c];
  let m=c?'That code doesn’t exist.':'Type a code first.';
  if(fn){m=fn()||'Code applied!';inp.value='';sfx.win()}else sfx.draw();
  $('#codeMsg').textContent=m;
}
$('#redeem').addEventListener('click',redeem);
$('#code').addEventListener('keydown',e=>{if(e.key==='Enter')redeem()});
$('#resetProg').addEventListener('click',()=>{
  unlocked=1;cfg.lvl=1;try{localStorage.setItem('ttt-unlocked',1)}catch(e){}
  lvlUI();labels();if(cfg.camp)newRound(true);
  $('#codeMsg').textContent='Level progress reset.';
});

/* ---------- theme ---------- */
const root=document.documentElement,mq=window.matchMedia('(prefers-color-scheme: dark)');
try{const s=localStorage.getItem('ttt-theme');if(s)root.dataset.theme=s}catch(e){}
const isDark=()=>root.dataset.theme?root.dataset.theme==='dark':mq.matches;
function paintTheme(){const d=isDark(),b=$('#theme');b.textContent=d?'☀️':'🌙';b.setAttribute('aria-label',d?'Switch to light mode':'Switch to dark mode')}
$('#theme').addEventListener('click',()=>{
  root.dataset.theme=isDark()?'light':'dark';
  try{localStorage.setItem('ttt-theme',root.dataset.theme)}catch(e){}
  paintTheme();sfx.tap();
});
mq.addEventListener&&mq.addEventListener('change',paintTheme);
paintTheme();

/* ---------- screens ---------- */
const show=s=>['home','menu','game'].forEach(id=>{$('#'+id).hidden=id!==s});
['✕','◯','','◯','✕','','','','✕'].forEach((g,i)=>{
  const d=document.createElement('div');d.textContent=g;d.className=g==='✕'?'lx':g?'lo':'';
  d.style.animationDelay=i*.08+'s';$('#logo').appendChild(d);
});
$('#playBtn').addEventListener('click',()=>{sfx.tap();show('menu')});
$('#homeBtn').addEventListener('click',()=>show('home'));
$('#menuBtn').addEventListener('click',()=>{clearTimeout(timer);show('menu')});
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>{
  const m=b.dataset.m,big=m.startsWith('big'),base=m==='level'?'level':m.endsWith('pvp')?'pvp':'bot';
  cfg.big=big;
  document.querySelector('[data-k="mode"] [data-v="'+base+'"]').click();
  $('#note').textContent=big?'Big board: get 4 in a row to win':'';
  show('game');sfx.tap();
}));

labels();drawScores();newRound(true);
})();
