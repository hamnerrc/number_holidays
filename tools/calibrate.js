// Permissive "cool age" generator for calibration. Prints N stratified samples.
const S=1000, MIN=60*S, H=60*MIN, D=24*H, Y=365.2425*D;
const units = {
  nanoseconds:1e-6, milliseconds:1, seconds:S, minutes:MIN, hours:H, days:D, weeks:7*D,
  fortnights:14*D, months:Y/12, years:Y, heartbeats:MIN/72, breaths:MIN/15,
  "lunar months":29.530589*D, "Mercury years":87.969*D, "Venus years":224.701*D,
  "Mars years":686.98*D, "Jupiter years":4332.59*D, "dog years":Y/7,
  "Swatch .beats":86.4*S, microcenturies:Y/1e4, "Planck times":5.391247e-41,
  "sidereal days":86164.0905*S,
};
const BIG = 1e60;
const fam = {
  round: () => { const o=[]; for(let k=1;k<60;k++) for(const d of [1,2,5]) o.push({v:d*10**k, txt:fmt(d*10**k), why:"round number"}); return o; },
  repdigit: () => { const o=[]; for(let n=3;n<=15;n++) for(let d=1;d<=9;d++){const s=String(d).repeat(n); o.push({v:+s,txt:fmt(+s),why:"repdigit"});} return o; },
  palindrome: () => { const o=[]; for(let h=10;h<100000;h++){const l=String(h),r=[...l].reverse().join(""); for(const s of [l+r,l+r.slice(1)]) if(s.length>=5) o.push({v:+s,txt:fmt(+s),why:"palindrome"});} return o; },
  pow2: () => { const o=[]; for(let k=8;k<200;k++) o.push({v:2**k, txt:k%2?`2^${k}  (= ${fmt(2**k)})`:`${"1"+"0".repeat(k)} in binary (2^${k})`, why:"power of 2"}); return o; },
  sequential: () => { const o=[]; const up="1234567890", dn="9876543210"; for(let n=4;n<=10;n++){o.push({v:+up.slice(0,n),txt:fmt(+up.slice(0,n)),why:"counting digits"}); o.push({v:+dn.slice(0,n),txt:fmt(+dn.slice(0,n)),why:"countdown digits"});} return o; },
  hexspeak: () => ["C0FFEE","BADA55","DEADBEEF","CAFEBABE","FACADE","DECADE","BEEF","CAFE","F00D","C0DE","FACE","B00B","DEAD","BABE","1CEB00DA","ABBA","D00D","DEC0DE","C0C0A","5CA1AB1E","0FF1CE","ACCE55"].map(h=>({v:parseInt(h,16),txt:`0x${h}`,why:"hexspeak"})),
  factorial: () => { const o=[]; let f=1; for(let n=1;n<45;n++){f*=n; if(n>=5) o.push({v:f,txt:`${n}!  (= ${fmt(f)})`,why:"factorial"});} return o; },
  constant: () => { const o=[]; const c={"π":"314159265358979","e":"271828182845904","φ":"161803398874989","√2":"141421356237309","τ":"628318530717958"}; for(const[k,s] of Object.entries(c)) for(let n=3;n<=15;n++) o.push({v:+s.slice(0,n),txt:fmt(+s.slice(0,n)),why:`digits of ${k}`}); for(const[k,s] of Object.entries(c)) for(let p=-2;p<40;p++) o.push({v:+(s[0]+"."+s.slice(1))*10**p,txt:p?`${s[0]}.${s.slice(1,6)}… × 10^${p}`:`${s[0]}.${s.slice(1,6)}…`,why:`${k} itself`}); return o; },
  meme: () => [42,69,420,666,777,1337,8008,9001,80085,42069,69420,8675309,1234,4200,6969,13337,31337,58008].map(v=>({v,txt:fmt(v),why:"meme number"})),
  si: () => { const o=[]; const p={kilo:1e3,mega:1e6,giga:1e9,tera:1e12,peta:1e15,exa:1e18}; for(const[k,m] of Object.entries(p)) for(const d of [1,2,10,100]) o.push({v:d*m,txt:`${d} ${k}`,why:"SI prefix"}); return o; },
  square: () => { const o=[]; for(let n=100;n<200000;n++) o.push({v:n*n,txt:`${fmt(n)}²`,why:"perfect square"}); return o; },
  fibonacci: () => { const o=[]; let a=1,b=2; for(let i=0;i<90;i++){[a,b]=[b,a+b]; if(b>=100) o.push({v:b,txt:fmt(b),why:"Fibonacci"});} return o; },
};
function fmt(n){ return n>=1e21||n<1e-3 ? n.toExponential(3) : Number.isInteger(n)? n.toLocaleString("en-US") : n.toLocaleString("en-US",{maximumFractionDigits:6}); }
let seed = +(process.argv[2]||7);
function rnd(){ seed=(seed*1664525+1013904223)%4294967296; return seed/4294967296; }
const pick=a=>a[Math.floor(rnd()*a.length)];
const fams = Object.keys(fam), N=+(process.argv[3]||12);
const order = fams.slice().sort(()=>rnd()-0.5);
const t0 = Date.UTC(2026,11,1);
const iso = t => new Date(t).toISOString().slice(0,16).replace("T"," ");
for(let i=0;i<N;i++){
  const now = t0 + rnd()*365*D;
  const ageY = 1 + rnd()*85;
  const birth = now - ageY*Y;
  const f = order[i%order.length];
  const cands = fam[f]();
  // nearest upcoming across ALL units for this family
  let best=null;
  for(const [u,ms] of Object.entries(units)) for(const c of cands){
    const t = birth + c.v*ms;
    if(t>now && (!best || t<best.t)) best={...c,u,t};
  }
  const dt = (best.t-now)/D;
  const when = dt<1? `${(dt*24).toFixed(1)} h` : `${dt.toFixed(1)} days`;
  const ageAt = ((best.t-birth)/Y).toFixed(2);
  console.log(`#${i+1}  born ${iso(birth)} (age ${ageY.toFixed(1)}), checking on ${iso(now)}`);
  console.log(`    → in ${when}, at age ${ageAt}: ${best.txt} ${best.u} old   [${best.why}]\n`);
}
