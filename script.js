"use strict";
const BUILTIN = {
  sin:Math.sin, cos:Math.cos, tan:Math.tan, asin:Math.asin, acos:Math.acos, atan:Math.atan,
  arcsin:Math.asin, arccos:Math.acos, arctan:Math.atan, sinh:Math.sinh, cosh:Math.cosh, tanh:Math.tanh,
  sqrt:Math.sqrt, cbrt:Math.cbrt, abs:Math.abs, exp:Math.exp, ln:Math.log, log:Math.log10,
  floor:Math.floor, ceil:Math.ceil, round:Math.round, sign:Math.sign,
  min:Math.min, max:Math.max, mod:(a,b)=>a-b*Math.floor(a/b)
};
const CONST = { pi:Math.PI, "π":Math.PI, e:Math.E };
const has = (o,k)=>Object.prototype.hasOwnProperty.call(o,k);

function tokenize(s){
  s = s.replace(/[−–]/g,"-").replace(/[·×∙]/g,"*").replace(/÷/g,"/").replace(/≤/g,"<=").replace(/≥/g,">=");
  const re = /\s*(?:(\d+\.?\d*|\.\d+)|(π|[A-Za-z_]\w*)|(<=|>=|[-+*\/^(),<>=|]))/y;
  const out=[]; s=s.trim();
  while(re.lastIndex < s.length){
    const at = re.lastIndex, m = re.exec(s);
    if(!m) throw Error(`I can't read "${s.slice(at).trim()[0]}"`);
    out.push(m[1]!==undefined ? {num:+m[1]} : m[2] ? {id:m[2]} : {op:m[3]});
  }
  return out;
}

function compile(source){
  source=source
    .replace(/\bmod\(([^()\n]*?)\.\s*(?=[+-]?(?:\d|\.\d))/gi,"mod($1, ")
    .replace(/([A-Za-z_π\d)])\.\s*(?=[A-Za-z_π(])/g,"$1*")
    .replace(/\bpiecewise\b(?!\s*\()/g,"piecewise(")
    .replace(/((?:<=|>=|<|>)\s*[+-]?\s*(?:\d+(?:\.\d*)?|\.\d+|[A-Za-z_]\w*(?:\([^()]*\))?))(?=\s+(?:piecewise\b|[A-Za-z_(]|\d))/g,"$1, ")
    .replace(/([)\d])\s+(?=[A-Za-z_]\w*(?:\([^()\n]*\))?\s*=(?!=))/g,"$1\n")
    .replace(/(\d{8,})\s+(?=[A-Za-z]\w*\s*[<>])/g,"$1, ")
    .replace(/(\d)\s+(?=\d{8,})/g,"$1, ");
  const lines=[];
  for(const raw of source.split(/\n|;/)){
    const l=raw.trim(); if(!l) continue;
    if(!lines.length || /^[A-Za-z_]\w*\s*(\([^()]*\))?\s*=/.test(l)) lines.push(l);
    else lines[lines.length-1]+=" "+l;
  }
  if(!lines.length) throw Error("Type a function first, for example y = sin(x)");
  const defs=Object.create(null); let main=null;
  for(const l of lines){
    const m=l.match(/^([A-Za-z_]\w*)\s*(?:\(([^()]*)\))?\s*=(.*)$/);
    if(m && m[1]!=="y") defs[m[1]]={params:m[2]?m[2].split(",").map(p=>p.trim()):null, text:m[3]};
    else { if(main!==null) throw Error("Only one line can be y = …"); main=m?m[3]:l; }
  }
  if(main===null) throw Error("Add a line that starts with y =");
  const known=new Set(["x","piecewise",...Object.keys(defs),...Object.keys(BUILTIN),...Object.keys(CONST)]);
  for(const d of Object.values(defs)) (d.params||[]).forEach(p=>known.add(p));
  const text=[main,...Object.values(defs).map(d=>d.text)].join(" ");
  const missing=[...new Set(text.match(/\b[A-Za-z_]\w*/g))].filter(n=>!known.has(n));
  if(missing.length) throw Error("Please define: "+missing.join(", "));
  let depth=0;
  function parse(text, params){
    const t=tokenize(text); let i=0, bars=0;
    const peek=()=>t[i]||{};
    const eat=op=>peek().op===op && ++i;
    const need=op=>{ if(!eat(op)) throw Error(`Missing "${op}"`); };
    function compare(){
      let a=sum();
      while(["<",">","<=",">=","="].includes(peek().op)){
        const op=t[i++].op, l=a, r=sum();
        a = op==="<" ? s=>+(l(s)<r(s)) : op===">" ? s=>+(l(s)>r(s)) : op==="<=" ? s=>+(l(s)<=r(s))
          : op===">=" ? s=>+(l(s)>=r(s)) : s=>+(Math.abs(l(s)-r(s))<1e-9);
      }
      return a;
    }
    function sum(){
      let a=product();
      while(peek().op==="+"||peek().op==="-"){
        const op=t[i++].op, l=a, r=product();
        a = op==="+" ? s=>l(s)+r(s) : s=>l(s)-r(s);
      }
      return a;
    }
    function product(){
      let a=unary();
      for(;;){
        const k=peek(), l=a;
        if(k.op==="*"){ i++; const r=unary(); a=s=>l(s)*r(s); }
        else if(k.op==="/"){ i++; const r=unary(); a=s=>l(s)/r(s); }
        else if(k.num!==undefined || k.id || k.op==="(" || (k.op==="|"&&!bars)){ const r=power(); a=s=>l(s)*r(s); }
        else return a;
      }
    }
    function unary(){
      if(eat("-")){ const a=unary(); return s=>-a(s); }
      if(eat("+")) return unary();
      return power();
    }
    function power(){
      const a=atom();
      if(eat("^")){ const b=unary(); return s=>Math.pow(a(s),b(s)); }
      return a;
    }
    function args(){
      need("("); const list=[compare()];
      while(eat(",")) list.push(compare());
      need(")"); return list;
    }
    function atom(){
      const k=t[i++];
      if(!k) throw Error("The formula ends too early");
      if(k.num!==undefined){ const v=k.num; return ()=>v; }
      if(k.op==="("){ const a=compare(); need(")"); return a; }
      if(k.op==="|"){ bars++; const a=compare(); need("|"); bars--; return s=>Math.abs(a(s)); }
      if(!k.id) throw Error(`Unexpected "${k.op}"`);
      const n=k.id;
      if(params && params.includes(n)){ const p=params.indexOf(n); return s=>s.args[p]; }
      if(has(defs,n)){
        const d=defs[n];
        if(!d.fn) build(n);
        if(!d.params) return s=>d.fn({x:s.x});
        const a=args();
        if(a.length!==d.params.length) throw Error(`${n} needs ${d.params.length} input(s)`);
        return s=>d.fn({x:s.x,args:a.map(f=>f(s))});
      }
      if(n==="piecewise"){
        const a=args();
        return s=>{ let j=0; for(;j+1<a.length;j+=2) if(a[j](s)>0.5) return a[j+1](s); return j<a.length?a[j](s):NaN; };
      }
      if(has(BUILTIN,n) && peek().op==="("){
        const f=BUILTIN[n], a=args();
        return a.length===1 ? s=>f(a[0](s)) : s=>f(...a.map(g=>g(s)));
      }
      if(n==="x") return s=>s.x;
      if(has(CONST,n)){ const v=CONST[n]; return ()=>v; }
      throw Error(`"${n}" is not defined. Add a line like ${n} = …`);
    }
    const root=compare();
    if(i<t.length) throw Error("Check your brackets and commas");
    return root;
  }
  function build(n){
    const d=defs[n];
    if(d.busy || ++depth>60) throw Error(`"${n}" refers to itself`);
    d.busy=true; d.fn=parse(d.text,d.params); d.busy=false; depth--;
  }
  const f=parse(main,null);
  const evaluate=x=>f({x});
  evaluate.source=source;
  return evaluate;
}

const SR=44100;
const $=id=>document.getElementById(id);
function settings(){
  const n={}; for(const k of ["xmin","xmax","ymin","ymax","dur","flo","fhi"]) n[k]=parseFloat($(k).value);
  if(Object.values(n).some(v=>!Number.isFinite(v)) || n.xmax<=n.xmin || n.ymax<=n.ymin || n.flo<=0 || n.fhi<=n.flo || n.dur<=0)
    throw Error("Check the settings: each max must be above its min");
  n.dur=Math.min(n.dur,60); return n;
}
function synth(f,c,wave){
  const N=Math.round(c.dur*SR), out=new Float32Array(N);
  let phase=0, gain=0, freq=c.flo;
  const blep=(p,dt)=>p<dt ? (p/=dt, p+p-p*p-1) : p>1-dt ? (p=(p-1)/dt, p*p+p+p+1) : 0;
  for(let i=0;i<N;i++){
    const y=f(c.xmin+(c.xmax-c.xmin)*i/N);
    const on=y>=c.ymin && y<=c.ymax;
    if(on) freq=c.flo*Math.pow(c.fhi/c.flo,(y-c.ymin)/(c.ymax-c.ymin));
    gain+=((on&&i<N-300?1:0)-gain)*0.02;
    const dt=freq/SR; phase=(phase+dt)%1;
    let v;
    if(wave==="sine") v=Math.sin(2*Math.PI*phase);
    else if(wave==="triangle") v=1-4*Math.abs(phase-.5);
    else if(wave==="square") v=(phase<.5?1:-1)+blep(phase,dt)-blep((phase+.5)%1,dt);
    else v=2*phase-1-blep(phase,dt);
    out[i]=v*gain*0.5;
  }
  return out;
}

const canvas=$("graph"), g=canvas.getContext("2d");
const W=1440, H=Math.round(W*.82); canvas.width=W; canvas.height=H;
const L=110, R=W-110, T=30, B=H-30;
let fn=null, cfg=null, pts=[], progress=1, recording=false, captionLines=[];
const px=x=>L+(x-cfg.xmin)/(cfg.xmax-cfg.xmin)*(R-L);
const py=y=>B-(y-cfg.ymin)/(cfg.ymax-cfg.ymin)*(B-T);

function sample(){
  const N=6000; pts=[];
  for(let i=0;i<=N;i++){ const x=cfg.xmin+(cfg.xmax-cfg.xmin)*i/N; pts.push([x,fn(x)]); }
}
function draw(){
  const css=getComputedStyle(document.body), fg=css.getPropertyValue("--fg").trim(),
        bg=css.getPropertyValue("--bg").trim(), muted=css.getPropertyValue("--muted").trim();
  g.fillStyle=bg; g.fillRect(0,0,W,H);
  if(!cfg) return;
  const ax=Math.min(R,Math.max(L,px(0))), ay=Math.min(B,Math.max(T,py(0)));
  g.strokeStyle=g.fillStyle=fg; g.lineWidth=2;
  g.beginPath(); g.moveTo(L-30,ay); g.lineTo(R+40,ay); g.moveTo(ax,B+10); g.lineTo(ax,T-5); g.stroke();
  g.beginPath(); g.moveTo(R+55,ay); g.lineTo(R+37,ay-7); g.lineTo(R+37,ay+7);
  g.moveTo(ax,T-22); g.lineTo(ax-7,T-4); g.lineTo(ax+7,T-4); g.fill();
  g.font="italic 36px Times New Roman, serif"; g.fillText("x",R+65,ay+11); g.fillText("y",ax-30,T+10);


  const end=Math.floor(progress*(pts.length-1));
  g.save(); g.beginPath(); g.rect(L-4,T,R-L+8,B-T); g.clip();
  g.lineWidth=5; g.lineJoin=g.lineCap="round"; g.beginPath();
  let prev=null;
  for(let i=0;i<=end;i++){
    const y=pts[i][1];
    if(!Number.isFinite(y)){ prev=null; continue; }
    const X=px(pts[i][0]), Y=py(Math.max(cfg.ymin-1e4,Math.min(cfg.ymax+1e4,y)));

    const jump=prev!==null && ((prev>cfg.ymax&&y<cfg.ymin)||(prev<cfg.ymin&&y>cfg.ymax));
    prev===null||jump ? g.moveTo(X,Y) : g.lineTo(X,Y);
    prev=y;
  }
  g.stroke(); g.restore();

  const [x,y]=pts[end];
  if(progress<1 && y>=cfg.ymin && y<=cfg.ymax){
    g.globalAlpha=.15; g.beginPath(); g.arc(px(x),py(y),32,0,7); g.fill();
    g.globalAlpha=1; g.beginPath(); g.arc(px(x),py(y),12,0,7); g.fill();
  }
  g.fillStyle=muted; g.font="bold 30px Arial"; g.textAlign="right"; g.fillText("Sound Graph",R,ay-18); g.textAlign="left";
  if(recording){
    g.fillStyle=fg; g.font="24px Times New Roman, serif"; g.textAlign="center";
    captionLines.slice(0,5).forEach((l,i)=>g.fillText(l,W/2,H-30-(Math.min(captionLines.length,5)-1-i)*28,W-60));
    g.textAlign="left";
  }
}

function update(){
  try{
    fn=compile($("input").value); cfg=settings(); sample();
    $("error").textContent="";
    $("pretty").textContent=fn.source.replace(/\*/g," · ").replace(/-/g,"−").replace(/\bpi\b/g,"π");
    draw(); return true;
  }catch(err){ $("error").textContent=err.message; return false; }
}

let ctx=null, source=null, raf=0, recorder=null;
function stop(){
  cancelAnimationFrame(raf);
  if(source){ source.onended=null; try{source.stop()}catch{} source=null; }
  if(recorder && recorder.state!=="inactive") recorder.stop();
  recorder=null; recording=false; progress=1; if(cfg) draw();
}
function play(record){
  stop(); if(!update()) return;
  ctx=ctx||new (window.AudioContext||window.webkitAudioContext)(); ctx.resume();
  const data=synth(fn,cfg,$("wave").value);
  const buf=ctx.createBuffer(1,data.length,SR); buf.copyToChannel(data,0);
  source=ctx.createBufferSource(); source.buffer=buf;
  const vol=ctx.createGain(); vol.gain.value=+$("vol").value;
  source.connect(vol).connect(ctx.destination);
  if(record){
    if(!window.MediaRecorder || !canvas.captureStream){ $("error").textContent="This browser can't record video"; return; }
    const dest=ctx.createMediaStreamDestination(); vol.connect(dest);
    const stream=new MediaStream([...canvas.captureStream(30).getTracks(),...dest.stream.getTracks()]);
    const chunks=[]; recording=true;
    captionLines=$("pretty").textContent.match(/.{1,110}/g)||[];
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>chunks.push(e.data);
    const rec=recorder;
    recorder.onstop=()=>{ const type=rec.mimeType||"video/webm";
      save(new Blob(chunks,{type}), "sound-graph."+(type.includes("mp4")?"mp4":"webm")); };
    recorder.start();
  }
  const start=ctx.currentTime+.05; progress=0; source.start(start);
  source.onended=stop;
  (function frame(){
    progress=Math.min(1,Math.max(0,(ctx.currentTime-start)/cfg.dur));
    draw(); raf=requestAnimationFrame(frame);
  })();
}
function save(blob,name){
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function saveWav(){
  if(!update()) return;
  const d=synth(fn,cfg,$("wave").value), v=new DataView(new ArrayBuffer(44+d.length*2));
  const str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  str(0,"RIFF"); v.setUint32(4,36+d.length*2,true); str(8,"WAVEfmt "); v.setUint32(16,16,true);
  v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,SR,true); v.setUint32(28,SR*2,true);
  v.setUint16(32,2,true); v.setUint16(34,16,true); str(36,"data"); v.setUint32(40,d.length*2,true);
  d.forEach((s,i)=>v.setInt16(44+i*2,s*32767,true));
  save(new Blob([v],{type:"audio/wav"}),"sound-graph.wav");
}

const EXAMPLES={
  "Tangent waves":["y = tan(x*abs(x)/4 - 4*sin(x/2))/2",-8,8,-4,4],
  "Plucked melody":["y = (M(j) - 3 + 2.5*exp(-18*v))/7.79\nv = mod(2x, 1)\nj = mod(floor(2x) + 16, 8)\nM(i) = mod(floor(1721242628282421/10^(14 - 2i)), 100)",-8,8,-1.25,4.6],
  "Kick and beeps":["y = piecewise(mod(floor(2x), 2) = 0, (-13 + 21*exp(-8v))/7.79, v < 0.6, (20 + 4*mod(floor(x), 3))/7.79, 0/0)\nv = mod(2x, 1)",-8,8,-2,4.6],
  "Siren":["y = 2 sin(3x)",-8,8,-4,4],
  "Staircase":["y = floor(x)/3",-8,8,-3.5,3.5]
};
for(const k in EXAMPLES) $("examples").add(new Option(k,k));
function load(k){
  const [src,...r]=EXAMPLES[k]; $("input").value=src;
  ["xmin","xmax","ymin","ymax"].forEach((id,i)=>$(id).value=r[i]);
  stop(); update();
}
$("examples").onchange=e=>{ if(e.target.value) load(e.target.value); };
$("play").onclick=()=>play(false);
$("video").onclick=()=>play(true);
$("stop").onclick=stop;
$("wav").onclick=saveWav;
$("invert").onclick=()=>{ document.body.classList.toggle("dark"); draw(); };
let timer;
document.querySelectorAll("#input,.grid input").forEach(el=>el.addEventListener("input",()=>{
  if(el.id==="vol") return;
  clearTimeout(timer); timer=setTimeout(()=>{ stop(); update(); },300);
}));
$("input").addEventListener("keydown",e=>{ if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); play(false); } });
load(Object.keys(EXAMPLES)[0]);