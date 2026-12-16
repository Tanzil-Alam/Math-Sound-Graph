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
  return x=>f({x});
}