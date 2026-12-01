'use strict';
/* ------------------- Sprite art (SVG) -------------------
   Every enemy design and summon gets a hand-styled SVG sprite: a body
   archetype drawn with the theme palette, plus flags (horns, robes, wings,
   bones...) and accent tokens. Detail and size grow with the difficulty
   tier, so a tier-20 horror reads as a boss next to a tier-0.2 rat.
   Sprites are rasterized once into an offscreen image and cached; while a
   sprite is still loading the game draws the old role silhouette. */

const SPRITE_PX = 132;
const SPRITE_CACHE = {};

function sHex(h){
  h = h.replace('#','');
  if (h.length===3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
}
function sShade(hex, amt){
  const rgb = sHex(hex);
  const f = v => Math.max(0, Math.min(255, Math.round(amt>=0 ? v+(255-v)*amt : v*(1+amt))));
  return '#'+rgb.map(v=>f(v).toString(16).padStart(2,'0')).join('');
}
function sRgba(hex, a){
  const [r,g,b] = sHex(hex);
  return 'rgba('+r+','+g+','+b+','+a+')';
}

const THEME_EYE = {
  vermin:'#ff5050', swamp:'#d8ffb0', undead:'#ff5a5a', nature:'#c8ff8a',
  arcane:'#ffd84a', construct:'#ffb05a', fire:'#ffe95a', beast:'#ffb84a',
  corruption:'#ff8a9a', void:'#d84aff', draconic:'#ffb05a', celestial:'#ffe95a'
};

function palFor(theme, color){
  const c = color || '#8a7a6a';
  return { c, d:sShade(c,-.3), dd:sShade(c,-.5), l:sShade(c,.32), ll:sShade(c,.55),
    a:sRgba(c,.25), e:THEME_EYE[theme]||'#ff5050', line:'#14101a' };
}

function detailLevel(d){ return d<3?0 : d<6?1 : d<10?2 : d<16?3 : 4; }

/* ---------- small shared parts ---------- */
function sEye(x, y, rr, p){
  return '<circle cx="'+x+'" cy="'+y+'" r="'+rr+'" fill="'+p.e+'"/>'
    +'<circle cx="'+(x+rr*.25)+'" cy="'+(y-rr*.1)+'" r="'+(rr*.45)+'" fill="#14101a"/>';
}
function sEyes(x, y, rr, n, p, sp){
  let o = '';
  const sp2 = sp || rr*2.2;
  for (let i=0;i<n;i++) o += sEye(+(x+(i-(n-1)/2)*sp2).toFixed(1), y, rr, p);
  return o;
}
function sFangs(x, y, w, n, col){
  let o = '';
  for (let i=0;i<n;i++){
    const fx = x - w/2 + (i+.5)*(w/n);
    o += '<path d="M'+(fx-1.6).toFixed(1)+' '+y+' L'+fx.toFixed(1)+' '+(y+4.2).toFixed(1)+' L'+(fx+1.6).toFixed(1)+' '+y+' Z" fill="'+(col||'#efe8d8')+'"/>';
  }
  return o;
}
function sSpikes(x1, y1, x2, y2, n, sz, col){
  let o = '';
  for (let i=0;i<n;i++){
    const t = (i+.5)/n, mx = x1+(x2-x1)*t, my = y1+(y2-y1)*t;
    o += '<path d="M'+(mx-2.2).toFixed(1)+' '+my.toFixed(1)+' L'+mx.toFixed(1)+' '+(my-sz).toFixed(1)+' L'+(mx+2.2).toFixed(1)+' '+my.toFixed(1)+' Z" fill="'+col+'"/>';
  }
  return o;
}
function sRune(x, y, sz, col){
  return '<circle cx="'+x+'" cy="'+y+'" r="'+sz+'" fill="none" stroke="'+col+'" stroke-width="1.2"/>'
    +'<path d="M'+x+' '+(y-sz)+' L'+x+' '+(y+sz)+' M'+(x-sz*.6)+' '+(y-sz*.4)+' L'+(x+sz*.6)+' '+(y+sz*.4)+'" stroke="'+col+'" stroke-width="1.2" fill="none"/>';
}
function sClock(x, y, r, p){
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+p.ll+'" stroke="'+p.dd+'" stroke-width="1.4"/>'
    +'<path d="M'+x+' '+y+' L'+x+' '+(y-r*.65)+' M'+x+' '+y+' L'+(x+r*.5)+' '+(y+r*.25)+'" stroke="'+p.dd+'" stroke-width="1.3"/>'
    +'<circle cx="'+x+'" cy="'+y+'" r="1" fill="'+p.dd+'"/>';
}
function sHalo(x, y, r, col){
  return '<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+(r*.32)+'" fill="none" stroke="'+col+'" stroke-width="1.6"/>';
}
function sCrown(x, y, w, col){
  return '<path d="M'+(x-w/2)+' '+y+' L'+(x-w/2)+' '+(y-5)+' L'+(x-w/6)+' '+(y-2)+' L'+x+' '+(y-7)+' L'+(x+w/6)+' '+(y-2)+' L'+(x+w/2)+' '+(y-5)+' L'+(x+w/2)+' '+y+' Z" fill="'+col+'" stroke="#14101a" stroke-width=".8"/>';
}
function smallWings(x, y, p){
  const one = '<path d="M'+(x-4)+' '+y+' q-16 -12 -22 -4 q8 2 10 10 q6 -2 8 2 Z" fill="'+p+'" stroke="#14101a" stroke-width="1"/>';
  return one+'<g transform="matrix(-1,0,0,1,100,0)">'+one+'</g>';
}
function bigWings(x, y, w, h, p){
  const one = '<path d="M'+x+' '+y
    +' C'+(x-w*.6)+' '+(y-h)+' '+(x-w*1.15)+' '+(y-h*.4)+' '+(x-w*.95)+' '+(y+h*.2)
    +' C'+(x-w*.5)+' '+(y+h*.1)+' '+(x-w*.3)+' '+(y+h*.5)+' '+(x-w*.1)+' '+(y+h*.25)+' Z" fill="'+p+'" stroke="#14101a" stroke-width="1.2"/>';
  return one+'<g transform="matrix(-1,0,0,1,100,0)">'+one+'</g>';
}

/* ---------- floating accent tokens ---------- */
function renderAccents(acc, p, dl){
  let o = '';
  const n = 1 + dl;
  const acc2 = acc || [];
  for (let k=0;k<acc2.length;k++){
    const a = acc2[k];
    if (a==='flame'){
      for (let i=0;i<2+dl;i++){
        const fx = 22+((i*37)%56), fy = 28+((i*23)%32), fs = 3.5+(i%3);
        o += '<path d="M'+fx+' '+(fy+fs)+' C'+(fx-fs)+' '+fy+' '+(fx-fs*.4)+' '+(fy-fs*.8)+' '+fx+' '+(fy-fs*1.6)
          +' C'+(fx+fs*.4)+' '+(fy-fs*.8)+' '+(fx+fs)+' '+fy+' '+fx+' '+(fy+fs)+' Z" fill="'+(i%2?p.c:p.l)+'" opacity=".85"/>';
      }
    } else if (a==='rune'){
      for (let i=0;i<n;i++){
        const a2 = -.6+i*2.1;
        o += sRune(+(50+Math.cos(a2)*36).toFixed(1), +(55+Math.sin(a2)*26).toFixed(1), +(3+dl*.5).toFixed(1), p.l);
      }
    } else if (a==='chain'){
      o += '<path d="M34 46 q-6 14 -2 26" stroke="'+p.dd+'" stroke-width="2" fill="none"/>'
        +'<path d="M66 46 q6 14 2 26" stroke="'+p.dd+'" stroke-width="2" fill="none"/>'
        +'<circle cx="32" cy="74" r="2.4" fill="none" stroke="'+p.dd+'" stroke-width="1.6"/>'
        +'<circle cx="68" cy="74" r="2.4" fill="none" stroke="'+p.dd+'" stroke-width="1.6"/>';
    } else if (a==='clock'){
      o += sClock(50, 58, 6+dl, p);
    } else if (a==='vine'){
      o += '<path d="M38 72 q-8 -8 -4 -18" stroke="'+p.d+'" stroke-width="1.8" fill="none"/><circle cx="34" cy="52" r="2" fill="'+p.d+'"/>'
        +'<path d="M62 74 q8 -8 4 -18" stroke="'+p.d+'" stroke-width="1.8" fill="none"/><circle cx="66" cy="54" r="2" fill="'+p.d+'"/>';
    } else if (a==='gore'){
      o += '<path d="M42 78 q1 5 3 5 q2 0 2 -5 Z" fill="'+sShade(p.c,-.35)+'"/>'
        +'<path d="M56 80 q1 4 2.6 4 q1.6 0 1.6 -4 Z" fill="'+sShade(p.c,-.35)+'"/>';
    } else if (a==='void'){
      for (let i=0;i<1+dl;i++){
        const vx = 20+((i*41)%60), vy = 26+((i*29)%34);
        o += '<path d="M'+vx+' '+vy+' l4 7 l-8 0 Z" fill="rgba(10,6,20,.7)"/>';
      }
    } else if (a==='holy'){
      o += sHalo(50, 16, 9+dl, '#ffe95a');
    } else if (a==='moss'){
      o += '<ellipse cx="38" cy="76" rx="7" ry="3" fill="#4a7a3a" opacity=".8"/>'
        +'<ellipse cx="60" cy="80" rx="5" ry="2.4" fill="#5a8f3a" opacity=".8"/>';
    } else if (a==='crystal'){
      for (let i=0;i<n;i++){
        const cx2 = 30+i*14;
        o += '<path d="M'+cx2+' 40 l3 -8 l3 8 Z" fill="'+p.l+'" stroke="'+p.dd+'" stroke-width=".8"/>';
      }
    } else if (a==='spores'){
      for (let i=0;i<3+dl;i++){
        o += '<circle cx="'+(18+((i*31)%64))+'" cy="'+(22+((i*17)%40))+'" r="1.3" fill="'+p.l+'" opacity=".8"/>';
      }
    } else if (a==='ember'){
      for (let i=0;i<2+dl;i++){
        o += '<circle cx="'+(20+((i*43)%60))+'" cy="'+(20+((i*19)%36))+'" r="1.2" fill="#ffb05a" opacity=".9"/>';
      }
    } else if (a==='star'){
      for (let i=0;i<2+dl;i++){
        const sx = 16+((i*37)%68), sy = 14+((i*23)%30);
        o += '<path d="M'+sx+' '+sy+' l1 2.4 l2.4 0 l-2 1.6 l.8 2.4 l-2.2 -1.4 l-2.2 1.4 l.8 -2.4 l-2 -1.6 l2.4 0 Z" fill="#ffffff" opacity="'+(.5+dl*.12)+'"/>';
      }
    }
  }
  return o;
}

/* ---------- body archetypes (viewBox 0 0 100 100, facing right) ---------- */
const BODY_KINDS = {};

BODY_KINDS.quad = function bodyQuad(p, s, f, dl){
  let o = '';
  if (f.tail) o += '<path d="M26 58 q-14 -4 -16 -18" stroke="'+p.d+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  o += '<path d="M36 66 L32 84" stroke="'+p.dd+'" stroke-width="4" stroke-linecap="round"/>'
    +'<path d="M62 66 L66 84" stroke="'+p.dd+'" stroke-width="4" stroke-linecap="round"/>';
  o += '<ellipse cx="48" cy="60" rx="24" ry="15" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5"/>';
  o += '<path d="M40 68 L36 85" stroke="'+p.d+'" stroke-width="4.4" stroke-linecap="round"/>'
    +'<path d="M58 68 L62 85" stroke="'+p.d+'" stroke-width="4.4" stroke-linecap="round"/>';
  if (f.wings) o += smallWings(46, 50, p.dd);
  if (f.spikes && dl>=1) o += sSpikes(30, 46, 58, 42, 2+dl, 4+dl, p.dd);
  o += '<circle cx="72" cy="52" r="11" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5"/>';
  if (f.ear) o += '<path d="M66 43 l-3 -9 l7 4 Z" fill="'+p.d+'"/><path d="M76 42 l1 -10 l6 7 Z" fill="'+p.d+'"/>';
  if (f.mane) o += '<path d="M62 42 q10 -8 20 -2 l-3 6 q-8 -4 -14 1 Z" fill="'+p.dd+'"/>';
  if (f.horns) o += '<path d="M66 43 q-6 -8 -2 -13" stroke="'+p.ll+'" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    +'<path d="M78 42 q6 -8 2 -13" stroke="'+p.ll+'" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  o += sEyes(73, 50, 2.4, 1, p);
  if (f.fangs) o += sFangs(74, 58, 7, 2);
  if (f.maw) o += '<path d="M68 56 q6 5 10 0" stroke="'+p.line+'" stroke-width="1.4" fill="none"/>';
  return o;
};

BODY_KINDS.insect = function bodyInsect(p, s, f, dl){
  let o = '';
  const legs = f.spider ? 4 : 3;
  for (let i=0;i<legs;i++){
    const lx = 38+i*10;
    o += '<path d="M'+lx+' 58 q-9 '+(4+i)+' -14 '+(14+i*2)+'" stroke="'+p.d+'" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      +'<path d="M'+lx+' 58 q9 '+(4+i)+' 14 '+(14+i*2)+'" stroke="'+p.d+'" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  }
  if (f.shell){
    o += '<ellipse cx="56" cy="58" rx="17" ry="13" fill="'+p.d+'" stroke="'+p.line+'" stroke-width="1.3"/>'
      +'<ellipse cx="56" cy="58" rx="17" ry="13" fill="url(#g)" opacity=".55"/>'
      +'<path d="M56 45 L56 71" stroke="'+p.line+'" stroke-width="1" opacity=".6"/>';
  } else {
    o += '<ellipse cx="56" cy="58" rx="16" ry="12" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.4"/>';
  }
  o += '<circle cx="38" cy="56" r="9" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.4"/>';
  o += '<path d="M33 48 q-5 -8 -2 -12 M43 48 q4 -8 2 -12" stroke="'+p.d+'" stroke-width="1.6" fill="none"/>';
  o += sEyes(37, 54, 2.2, 2, p);
  if (f.maw) o += '<path d="M31 61 q-6 2 -8 6 M31 62 q-6 4 -7 9" stroke="'+p.dd+'" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  if (f.horn) o += '<path d="M30 50 q-12 -2 -16 -10" stroke="'+p.ll+'" stroke-width="3" fill="none" stroke-linecap="round"/>';
  if (f.spikes && dl>=2) o += sSpikes(44, 46, 66, 46, 2+dl, 3.5, p.dd);
  return o;
};

BODY_KINDS.flyer = function bodyFlyer(p, s, f, dl){
  let o = '';
  const w = f.wings==='big' ? 30 : 20, h = f.wings==='big' ? 24 : 15;
  o += bigWings(50, 54, w, h, p.dd);
  if (f.tail) o += '<path d="M50 72 q4 10 12 12" stroke="'+p.d+'" stroke-width="3" fill="none" stroke-linecap="round"/>';
  o += '<ellipse cx="50" cy="58" rx="12" ry="16" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.4"/>';
  o += '<circle cx="50" cy="40" r="9" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.4"/>';
  if (f.ear) o += '<path d="M43 35 l-3 -10 l8 4 Z" fill="'+p.d+'"/><path d="M57 35 l3 -10 l-8 4 Z" fill="'+p.d+'"/>';
  if (f.mane) o += '<path d="M42 34 q8 -7 16 0 l-2 4 q-6 -5 -12 0 Z" fill="'+p.dd+'"/>';
  if (f.horns) o += '<path d="M44 34 q-4 -7 -1 -11 M56 34 q4 -7 1 -11" stroke="'+p.ll+'" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  o += sEyes(50, 39, 2.3, 2, p);
  if (f.beak) o += '<path d="M50 43 l-3.5 7 l7 0 Z" fill="'+p.ll+'" stroke="'+p.line+'" stroke-width=".8"/>';
  if (f.maw) o += sFangs(50, 46, 8, 2);
  if (f.spikes && dl>=2) o += sSpikes(42, 44, 58, 44, 2+dl, 3, p.dd);
  return o;
};

BODY_KINDS.blob = function bodyBlob(p, s, f, dl){
  let o = '';
  o += '<path d="M22 84 q-4 -26 10 -38 q14 -12 34 -6 q18 6 16 30 q-1 12 -8 14 Z" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.6"/>';
  o += '<ellipse cx="40" cy="52" rx="8" ry="5" fill="'+p.ll+'" opacity=".5"/>';
  if (f.eyes3) o += sEyes(52, 58, 3, 3, p, 7);
  else o += sEyes(50, 58, 3.2, 2, p, 9);
  if (f.maw) o += '<path d="M40 68 q10 8 20 0" stroke="'+p.line+'" stroke-width="2" fill="none"/>'+sFangs(50, 68, 14, 3);
  o += '<path d="M30 82 q2 4 4 0 M64 82 q2 4 4 0" fill="none" stroke="'+p.d+'" stroke-width="2"/>';
  return o;
};

BODY_KINDS.humanoid = function bodyHumanoid(p, s, f, dl){
  let o = '';
  const hy = 24;
  if (f.wings) o += bigWings(50, 50, 24, 18, p.dd);
  if (f.robe){
    o += '<path d="M40 50 L34 84 L66 84 L60 50 Z" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.4"/>';
    o += '<path d="M42 62 L58 62" stroke="'+p.dd+'" stroke-width="1.6"/>';
  } else {
    o += '<path d="M44 58 L42 82 M56 58 L58 82" stroke="'+p.d+'" stroke-width="5" stroke-linecap="round"/>'
      +'<path d="M38 84 L46 84 M54 84 L62 84" stroke="'+p.dd+'" stroke-width="3.4" stroke-linecap="round"/>'
      +'<rect x="41" y="50" width="18" height="12" rx="4" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.3"/>';
  }
  o += '<path d="M40 52 q-8 6 -9 16" stroke="'+p.d+'" stroke-width="4" fill="none" stroke-linecap="round"/>'
    +'<path d="M60 52 q8 6 9 16" stroke="'+p.d+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  o += '<circle cx="50" cy="'+hy+'" r="8.5" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.4"/>';
  if (f.hood) o += '<path d="M40 '+hy+' a10 10 0 0 1 20 0 l1 6 q-11 5 -22 0 Z" fill="'+p.dd+'"/>';
  if (f.hat) o += '<rect x="36" y="'+(hy-6)+'" width="28" height="2.6" rx="1.3" fill="'+p.dd+'"/>'
    +'<path d="M50 '+(hy-18)+' L42 '+(hy-5)+' L58 '+(hy-5)+' Z" fill="'+p.d+'" stroke="'+p.line+'" stroke-width="1"/>';
  if (f.helm) o += '<path d="M41 '+(hy-1)+' a9 9 0 0 1 18 0 Z" fill="'+p.l+'" stroke="'+p.line+'" stroke-width="1.2"/>'
    +'<rect x="44" y="'+(hy-2)+'" width="12" height="3" rx="1.5" fill="#14101a"/>';
  if (f.bones){
    o += sEyes(50, hy-1, 2.1, 2, p)
      +'<path d="M46 '+(hy+4.5)+' L54 '+(hy+4.5)+' M47.5 '+(hy+4.5)+' L47.5 '+(hy+6.5)+' M52.5 '+(hy+4.5)+' L52.5 '+(hy+6.5)+'" stroke="'+p.line+'" stroke-width="1"/>';
  } else {
    o += sEyes(50, hy, 2.2, 2, p);
  }
  if (f.maw) o += '<path d="M46 '+(hy+5)+' q4 3 8 0" stroke="'+p.line+'" stroke-width="1.3" fill="none"/>';
  if (f.weapon==='staff') o += '<path d="M68 30 L68 82" stroke="'+p.dd+'" stroke-width="2.4"/><circle cx="68" cy="27" r="3.4" fill="'+p.l+'" stroke="'+p.line+'" stroke-width="1"/>';
  if (f.weapon==='sword') o += '<path d="M68 40 L68 66" stroke="'+p.ll+'" stroke-width="3"/><path d="M64 68 L72 68 M68 66 L68 74" stroke="'+p.dd+'" stroke-width="2"/>';
  if (f.weapon==='bow') o += '<path d="M69 36 q10 16 0 32" stroke="'+p.dd+'" stroke-width="2" fill="none"/><path d="M69 36 L69 68" stroke="'+p.ll+'" stroke-width="1"/>';
  if (f.rot) o += '<path d="M42 60 q3 2 2 6 M58 55 q3 1 2 5" stroke="'+sShade(p.c,-.4)+'" stroke-width="1.6" fill="none"/>';
  return o;
};

BODY_KINDS.ghost = function bodyGhost(p, s, f, dl){
  let o = '';
  o += '<path d="M30 78 q-2 -34 20 -34 q22 0 20 34 q-5 -5 -10 0 q-5 5 -10 0 q-5 -5 -10 0 q-5 5 -10 0 Z" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5" opacity=".92"/>';
  o += '<ellipse cx="42" cy="52" rx="7" ry="4.5" fill="'+p.ll+'" opacity=".35"/>';
  if (f.hood) o += '<path d="M36 46 a14 14 0 0 1 28 0 l2 6 q-16 -8 -32 0 Z" fill="'+p.dd+'" opacity=".95"/>';
  o += sEyes(50, 50, 2.6, 2, p, 8.5);
  if (f.maw) o += '<ellipse cx="50" cy="60" rx="3.4" ry="4.6" fill="#14101a"/>';
  if (f.rot) o += '<path d="M32 70 l3 4 M68 66 l-2 5" stroke="'+p.dd+'" stroke-width="1.6"/>';
  return o;
};

BODY_KINDS.orb = function bodyOrb(p, s, f, dl){
  let o = '';
  if (f.wings) o += smallWings(50, 44, p.dd);
  if (dl>=2) o += '<ellipse cx="50" cy="58" rx="26" ry="9" fill="none" stroke="'+sRgba(p.c,.5)+'" stroke-width="1.6" transform="rotate(-14 50 58)"/>';
  o += '<circle cx="50" cy="55" r="17" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5"/>';
  o += '<ellipse cx="44" cy="48" rx="6" ry="4" fill="'+p.ll+'" opacity=".55"/>';
  if (f.bigeye) o += '<circle cx="50" cy="55" r="7" fill="#f4efe2"/><circle cx="52" cy="55" r="3.4" fill="'+p.e+'"/><circle cx="53" cy="54" r="1.5" fill="#14101a"/>';
  else o += sEyes(50, 54, 3, 2, p, 8);
  if (f.spikes && dl>=1) o += sSpikes(38, 40, 62, 40, 2+dl, 3.4, p.dd);
  return o;
};

BODY_KINDS.golem = function bodyGolem(p, s, f, dl){
  let o = '';
  o += '<path d="M38 78 L38 86 M62 78 L62 86" stroke="'+p.dd+'" stroke-width="7" stroke-linecap="round"/>';
  if (f.wings) o += smallWings(50, 40, p.dd);
  o += '<rect x="30" y="40" width="40" height="42" rx="8" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.8"/>';
  o += '<path d="M22 46 L14 66 M78 46 L86 66" stroke="'+p.d+'" stroke-width="8" stroke-linecap="round"/>';
  o += '<rect x="34" y="26" width="32" height="20" rx="6" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.6"/>';
  o += sEyes(50, 34, 2.4, 2, p, 9);
  if (f.maw) o += '<path d="M44 41 L56 41" stroke="'+p.line+'" stroke-width="2"/>';
  if (f.horns) o += '<path d="M36 26 L30 16 M64 26 L70 16" stroke="'+p.ll+'" stroke-width="3" stroke-linecap="round"/>';
  if (f.moss) o += '<ellipse cx="40" cy="76" rx="8" ry="3" fill="#4a7a3a" opacity=".85"/><ellipse cx="62" cy="44" rx="6" ry="2.6" fill="#5a8f3a" opacity=".85"/>';
  if (f.plates && dl>=2) o += '<rect x="32" y="46" width="36" height="5" rx="2.5" fill="'+p.d+'" opacity=".8"/><rect x="32" y="63" width="36" height="4" rx="2" fill="'+p.d+'" opacity=".6"/>';
  if (dl>=1) o += '<path d="M36 52 L46 58 L42 70 M64 48 L58 62 L66 74" stroke="'+p.dd+'" stroke-width="1.4" fill="none" opacity="'+(dl>=3?1:.55)+'"/>';
  return o;
};

BODY_KINDS.brute = function bodyBrute(p, s, f, dl){
  let o = '';
  if (f.wings) o += bigWings(50, 40, 26, 20, p.dd);
  o += '<path d="M42 74 L40 84 M58 74 L60 84" stroke="'+p.d+'" stroke-width="6" stroke-linecap="round"/>';
  o += '<path d="M34 34 L22 58 L30 62 M66 34 L78 58 L70 62" stroke="'+p.d+'" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  o += '<path d="M32 36 Q50 24 68 36 L72 66 Q50 78 28 66 Z" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.8"/>';
  o += '<circle cx="50" cy="26" r="10" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5"/>';
  if (f.mane) o += '<path d="M40 20 q10 -10 20 0 l-2 5 q-8 -7 -16 0 Z" fill="'+p.dd+'"/>';
  if (f.horns) o += '<path d="M42 20 q-7 -7 -4 -14 M58 20 q7 -7 4 -14" stroke="'+p.ll+'" stroke-width="3" fill="none" stroke-linecap="round"/>';
  o += sEyes(50, 24, 2.4, 2, p, 9);
  if (f.maw) o += '<path d="M43 30 q7 6 14 0" stroke="#14101a" stroke-width="2" fill="none"/>'+sFangs(50, 30, 12, 4);
  if (f.spikes && dl>=1) o += sSpikes(34, 32, 66, 32, 3+dl, 4.5, p.dd);
  if (dl>=2) o += '<path d="M34 48 L44 52 L36 60 M66 48 L56 52 L64 60" stroke="'+p.dd+'" stroke-width="1.5" fill="none"/>';
  return o;
};

BODY_KINDS.tank = function bodyTank(p, s, f, dl){
  let o = '';
  if (f.wings) o += bigWings(50, 42, 26, 20, p.dd);
  o += '<path d="M42 72 L41 84 M58 72 L59 84" stroke="'+p.d+'" stroke-width="6.4" stroke-linecap="round"/>';
  o += '<path d="M36 40 Q50 32 64 40 L68 68 Q50 76 32 68 Z" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.8"/>';
  o += '<path d="M30 42 q-8 2 -10 10 q8 4 14 0 Z" fill="'+p.d+'" stroke="'+p.line+'" stroke-width="1.4"/>'
    +'<path d="M70 42 q8 2 10 10 q-8 4 -14 0 Z" fill="'+p.d+'" stroke="'+p.line+'" stroke-width="1.4"/>';
  o += '<circle cx="50" cy="24" r="9" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5"/>';
  if (f.helm) o += '<path d="M41 24 a9 9 0 0 1 18 0 Z" fill="'+p.l+'" stroke="'+p.line+'" stroke-width="1.2"/>'
    +'<rect x="45" y="23" width="10" height="3" rx="1.5" fill="#14101a"/>';
  if (f.horns) o += '<path d="M42 19 q-7 -8 -3 -14 M58 19 q7 -8 3 -14" stroke="'+p.ll+'" stroke-width="3" fill="none" stroke-linecap="round"/>';
  o += sEyes(50, 25, 2.2, 2, p, 8.5);
  if (f.weapon==='hammer') o += '<path d="M72 34 L74 70" stroke="'+p.dd+'" stroke-width="3"/><rect x="68" y="26" width="12" height="9" rx="2" fill="'+p.l+'" stroke="'+p.line+'" stroke-width="1.2"/>';
  if (f.weapon==='sword') o += '<path d="M70 36 L70 64" stroke="'+p.ll+'" stroke-width="3.4"/><path d="M65 66 L75 66 M70 64 L70 72" stroke="'+p.dd+'" stroke-width="2"/>';
  if (dl>=1) o += '<rect x="36" y="48" width="28" height="6" rx="3" fill="'+p.d+'" opacity=".85"/><circle cx="50" cy="58" r="4.5" fill="none" stroke="'+p.dd+'" stroke-width="1.4"/>';
  if (dl>=3) o += '<rect x="36" y="60" width="28" height="4" rx="2" fill="'+p.d+'" opacity=".7"/>';
  if (f.spikes && dl>=2) o += sSpikes(38, 34, 62, 34, 2+dl, 3.4, p.dd);
  return o;
};

BODY_KINDS.serpent = function bodySerpent(p, s, f, dl){
  let o = '';
  if (f.wings) o += bigWings(50, 40, 26, 20, p.dd);
  o += '<path d="M26 86 q-6 -12 4 -18 q12 -7 8 -18 q-3 -9 6 -14 q7 -4 8 -10" stroke="'+p.d+'" stroke-width="11" fill="none" stroke-linecap="round"/>'
    +'<path d="M26 86 q-6 -12 4 -18 q12 -7 8 -18 q-3 -9 6 -14 q7 -4 8 -10" stroke="url(#g)" stroke-width="7" fill="none" stroke-linecap="round"/>';
  o += '<circle cx="28" cy="76" r="3" fill="'+p.l+'" opacity=".5"/><circle cx="34" cy="60" r="3" fill="'+p.l+'" opacity=".5"/>'
    +'<circle cx="42" cy="46" r="3" fill="'+p.l+'" opacity=".5"/><circle cx="52" cy="34" r="3" fill="'+p.l+'" opacity=".5"/>';
  if (f.spikes && dl>=1) o += sSpikes(32, 66, 56, 34, 3, 3.6, p.dd);
  o += '<circle cx="68" cy="24" r="9" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.5"/>';
  if (f.horns) o += '<path d="M62 17 q-4 -8 0 -12 M74 17 q4 -8 0 -12" stroke="'+p.ll+'" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  if (f.crest) o += '<path d="M64 15 l4 -8 l4 8 Z" fill="'+p.l+'"/>';
  o += sEyes(69, 22, 2.2, 2, p, 8);
  if (f.fangs) o += sFangs(69, 29, 8, 2);
  o += '<path d="M76 28 q5 1 7 4" stroke="'+p.dd+'" stroke-width="1.6" fill="none"/>';
  return o;
};

BODY_KINDS.horror = function bodyHorror(p, s, f, dl){
  let o = '';
  o += '<path d="M30 66 q-12 6 -14 18 M70 66 q12 6 14 18 M50 78 q0 8 4 10" stroke="'+p.d+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  o += '<path d="M24 60 q-4 -22 14 -30 q18 -8 34 4 q12 10 6 28 q-4 14 -22 14 q-20 0 -32 -16 Z" fill="url(#g)" stroke="'+p.line+'" stroke-width="1.8"/>';
  o += sEyes(44, 48, 2.6, 3, p, 8);
  o += '<circle cx="60" cy="42" r="2" fill="'+p.e+'"/><circle cx="58" cy="58" r="2" fill="'+p.e+'"/>';
  if (f.maw){ o += '<ellipse cx="50" cy="64" rx="10" ry="7" fill="#14101a"/>'+sFangs(50, 58, 16, 5)+sFangs(50, 71, 14, 4); }
  if (f.spikes && dl>=1) o += sSpikes(30, 34, 68, 32, 3+dl, 4.5, p.dd);
  if (dl>=3) o += '<path d="M36 70 q6 3 10 -1 M56 72 q5 2 8 -2" stroke="'+p.dd+'" stroke-width="1.6" fill="none"/>';
  return o;
};

/* ---------- art configuration: one entry per catalog base design ---------- */
const MOB_ART = {
  vermin: {
    'Rat':        { kind:'quad', ear:1, tail:1, fangs:1 },
    'Bat':        { kind:'flyer', ear:1 },
    'Roach':      { kind:'insect', shell:1 },
    'Weasel':     { kind:'quad', ear:1, tail:1 },
    'Spider':     { kind:'insect', spider:1, maw:1 },
    'Beetle':     { kind:'insect', shell:1, horn:1 },
    'Centipede':  { kind:'serpent', spikes:1 },
    'Plague Rat': { kind:'quad', ear:1, tail:1, fangs:1, rot:1 }
  },
  swamp: {
    'Leech':         { kind:'blob', maw:1 },
    'Bog Frog':      { kind:'quad', maw:1, fangs:1 },
    'Marsh Wisp':    { kind:'ghost', hood:1 },
    'Slime':         { kind:'blob', maw:1 },
    'Fen Stalker':   { kind:'humanoid', hood:1, rot:1 },
    'Plague Toad':   { kind:'quad', maw:1, fangs:1, spikes:1 },
    'Leech Bloater': { kind:'blob', maw:1, eyes3:1 },
    'The Drowned':   { kind:'humanoid', rot:1, maw:1 }
  },
  undead: {
    'Skeleton':     { kind:'humanoid', bones:1, weapon:'sword' },
    'Zombie':       { kind:'humanoid', rot:1, maw:1 },
    'Ghoul':        { kind:'humanoid', rot:1, maw:1, fangs:1 },
    'Wraith':       { kind:'ghost', hood:1 },
    'Bone Archer':  { kind:'humanoid', bones:1, weapon:'bow' },
    'Banshee':      { kind:'ghost', maw:1, rot:1 },
    'Crypt Horror': { kind:'horror', maw:1, rot:1 },
    'Death Knight': { kind:'tank', helm:1, weapon:'sword', spikes:1 }
  },
  nature: {
    'Moss Beast':    { kind:'golem', moss:1 },
    'Thorn Stalker': { kind:'humanoid', spikes:1 },
    'Pollen Wisp':   { kind:'orb' },
    'Vine Lurker':   { kind:'serpent', crest:1, spikes:1 },
    'Sporeling':     { kind:'blob', eyes3:1 },
    'Root Horror':   { kind:'horror', maw:1, spikes:1 },
    'Bark Bulwark':  { kind:'tank', plates:1, moss:1 },
    'Grove Tyrant':  { kind:'brute', horns:1, moss:1, crown:1 }
  },
  arcane: {
    'Mad Mage':      { kind:'humanoid', hat:1, robe:1, weapon:'staff' },
    'Watchful Eye':  { kind:'orb', bigeye:1 },
    'Mimic':         { kind:'golem', maw:1, fangs:1, plates:1 },
    'Rune Horror':   { kind:'horror', maw:1 },
    'Floating Tome': { kind:'golem', plates:1, wings:1 },
    'Prism Wisp':    { kind:'orb', spikes:1 },
    'Spell Eater':   { kind:'brute', maw:1, horns:1 },
    'Aether Brute':  { kind:'brute', horns:1, spikes:1 }
  },
  construct: {
    'Stone Golem':    { kind:'golem', plates:1 },
    'Dungeon Jailer': { kind:'brute', maw:1 },
    'Sentry':         { kind:'orb', bigeye:1, spikes:1 },
    'Crusher':        { kind:'golem', plates:1, horns:1 },
    'Pillar Horror':  { kind:'tank', plates:1, spikes:1 },
    'Chainsworn':     { kind:'humanoid', helm:1, weapon:'sword' },
    'Vault Warden':   { kind:'tank', helm:1, weapon:'hammer', plates:1 },
    'Lockwork':       { kind:'insect', shell:1, horn:1 }
  },
  fire: {
    'Cinder Imp':    { kind:'humanoid', horns:1, maw:1, eye:'#ffe95a' },
    'Flame Cultist': { kind:'humanoid', hood:1, robe:1, weapon:'staff' },
    'Magma Hound':   { kind:'quad', mane:1, fangs:1, spikes:1, tail:1 },
    'Ash Revenant':  { kind:'ghost', rot:1, maw:1 },
    'Forge Brute':   { kind:'brute', horns:1, maw:1 },
    'Ember Wisp':    { kind:'orb', bigeye:1 },
    'Pyre Horror':   { kind:'horror', maw:1, spikes:1 },
    'Slag Titan':    { kind:'tank', helm:1, weapon:'hammer', spikes:1 }
  },
  beast: {
    'Dire Wolf': { kind:'quad', ear:1, mane:1, fangs:1, tail:1 },
    'Griffon':   { kind:'flyer', beak:1, wings:'big', mane:1, ear:1 },
    'Basilisk':  { kind:'serpent', crest:1, fangs:1 },
    'Chimera':   { kind:'brute', mane:1, horns:1, maw:1, wings:1 },
    'Manticore': { kind:'flyer', wings:'big', maw:1, fangs:1, spikes:1, tail:1 },
    'Roc':       { kind:'flyer', wings:'big', beak:1, ear:1 },
    'Behemoth':  { kind:'tank', horns:1, plates:1, spikes:1 },
    'Kirin':     { kind:'quad', horns:1, mane:1, tail:1, acc:['holy'], eye:'#ffe95a' }
  },
  corruption: {
    'Flesh Blob':          { kind:'blob', maw:1, eyes3:1 },
    'Gutter Abomination':  { kind:'horror', maw:1, rot:1 },
    'Bone Flute':          { kind:'ghost', maw:1 },
    'Goremaw':             { kind:'brute', maw:1, fangs:1 },
    'Sinew Stalker':       { kind:'humanoid', rot:1, maw:1 },
    'The Molar':           { kind:'tank', plates:1, spikes:1 },
    'Womb Spawn':          { kind:'blob', eyes3:1, maw:1 },
    'Devourer':            { kind:'horror', maw:1, spikes:1 }
  },
  void: {
    'Voidling':      { kind:'ghost', maw:1 },
    'Shade':         { kind:'ghost', hood:1 },
    'Rift Horror':   { kind:'horror', maw:1 },
    'Null Knight':   { kind:'tank', helm:1, weapon:'sword' },
    'Entropy Maw':   { kind:'horror', maw:1, spikes:1 },
    'Star Devourer': { kind:'tank', horns:1, plates:1, crown:1 },
    'The Unnamed':   { kind:'ghost', hood:1, maw:1 },
    'Silence':       { kind:'humanoid', hood:1, rot:1 }
  },
  draconic: {
    'Drake Hatchling': { kind:'quad', wings:1, tail:1, fangs:1, horns:1 },
    'Wyvern':          { kind:'flyer', wings:'big', tail:1, fangs:1, horns:1 },
    'Drake':           { kind:'brute', wings:1, horns:1, maw:1 },
    'Ancient Wyrm':    { kind:'serpent', horns:1, fangs:1, crest:1 },
    'Elder Dragon':    { kind:'horror', maw:1, spikes:1, crown:1 },
    'Dragonspawn':     { kind:'quad', wings:1, spikes:1, fangs:1 },
    'Dragon Cultist':  { kind:'humanoid', robe:1, hood:1, weapon:'staff' },
    'Dragon Knight':   { kind:'tank', helm:1, weapon:'sword', wings:1 }
  },
  celestial: {
    'Chrono Wisp':         { kind:'ghost', acc:['clock'] },
    'Hourglass Sentinel':  { kind:'tank', helm:1, plates:1, acc:['clock'] },
    'Moment Stalker':      { kind:'humanoid', hood:1, weapon:'sword', acc:['clock'] },
    'Time Eater':          { kind:'horror', maw:1, acc:['clock'] },
    'Paradox Twin':        { kind:'humanoid', hood:1, acc:['clock'] },
    'Sand Brute':          { kind:'brute', maw:1, horns:1, acc:['clock'] },
    'Eternity Warden':     { kind:'tank', helm:1, weapon:'hammer', crown:1, acc:['clock'] },
    'Clockwork Seraph':    { kind:'humanoid', robe:1, weapon:'staff', wings:1, acc:['clock','holy'] }
  }
};

const THEME_DEFAULT_ART = {
  vermin:    { kind:'insect', acc:[] },
  swamp:     { kind:'blob', maw:1, acc:['moss','spores'] },
  undead:    { kind:'humanoid', rot:1, acc:['gore'] },
  nature:    { kind:'golem', moss:1, acc:['vine','moss'] },
  arcane:    { kind:'orb', bigeye:1, acc:['rune','crystal'] },
  construct: { kind:'golem', plates:1, acc:['chain'] },
  fire:      { kind:'humanoid', horns:1, acc:['flame','ember'] },
  beast:     { kind:'quad', mane:1, fangs:1, acc:[] },
  corruption:{ kind:'blob', maw:1, eyes3:1, acc:['gore'] },
  void:      { kind:'ghost', hood:1, acc:['void','star'] },
  draconic:  { kind:'quad', wings:1, fangs:1, acc:['flame'] },
  celestial: { kind:'orb', spikes:1, acc:['clock','holy'] }
};

const CROWN_Y = { quad:36, insect:40, flyer:22, blob:32, humanoid:9, ghost:38, orb:32, golem:20, brute:8, tank:8, serpent:8, horror:24 };

function artConfigFor(def){
  const th = MOB_ART[def.theme];
  const cfg = th && th[def.base];
  const fb = THEME_DEFAULT_ART[def.theme] || { kind:'orb', acc:[] };
  return cfg ? Object.assign({}, fb, cfg) : fb;
}

/* ---------- minion art ---------- */
const MINION_ART = {
  skel_minion:  { kind:'humanoid', bones:1, weapon:'sword' },
  wolf_minion:  { kind:'quad', ear:1, mane:1, fangs:1, tail:1, eye:'#9fd4ff' },
  golem_minion: { kind:'golem', plates:1 },
  imp_minion:   { kind:'humanoid', horns:1, maw:1, wings:1 },
  bat_minion:   { kind:'flyer', ear:1 },
  skel_archer:  { kind:'humanoid', bones:1, weapon:'bow' },
  fen_wisp:     { kind:'ghost', maw:1, eye:'#d8ffb0' },
  grave_brute:  { kind:'brute', horns:1, maw:1 },
  void_bat:     { kind:'flyer', ear:1, acc:['void'], eye:'#d84aff' }
};
const MINION_KEY_BY_DEF = (typeof Map!=='undefined')
  ? new Map(Object.keys(MINIONS).map(k=>[MINIONS[k], k])) : null;

function minionSpriteSvg(key){
  const md = MINIONS[key];
  const art = MINION_ART[key] || { kind:'orb' };
  const p = palFor('undead', md.color);
  if (art.eye) p.e = art.eye;
  const fn = BODY_KINDS[art.kind] || BODY_KINDS.orb;
  let inner = fn(p, 1, art, 1);
  if (art.acc) inner += renderAccents(art.acc, p, 1);
  return svgWrap(inner, p);
}

/* ---------- SVG composition ---------- */
function svgWrap(inner, p){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
    +'<defs><radialGradient id="g" cx="35%" cy="30%" r="80%">'
    +'<stop offset="0%" stop-color="'+p.l+'"/>'
    +'<stop offset="55%" stop-color="'+p.c+'"/>'
    +'<stop offset="100%" stop-color="'+p.d+'"/>'
    +'</radialGradient></defs>'+inner+'</svg>';
}

function auraRing(p, dl){
  return '<circle cx="50" cy="58" r="'+(30+dl)+'" fill="none" stroke="'+sRgba(p.c,.35)+'" stroke-width="1.4" stroke-dasharray="4 5"/>';
}

function mobSvg(def){
  const d = Math.max(1, def.diff||1);
  const dl = detailLevel(d);
  const art = artConfigFor(def);
  const p = palFor(def.theme, def.color);
  if (art.eye) p.e = art.eye;
  const fn = BODY_KINDS[art.kind] || BODY_KINDS.orb;
  let inner = '';
  if (dl>=3) inner += auraRing(p, dl);
  inner += fn(p, 1, art, dl);
  if (art.acc && art.acc.length) inner += renderAccents(art.acc, p, dl);
  if (art.crown || dl>=4) inner += sCrown(50, CROWN_Y[art.kind]||30, 16, '#ffd700');
  return svgWrap(inner, p);
}

/* ---------- sprite cache & draw API ---------- */
function spriteEntry(key, build){
  let e = SPRITE_CACHE[key];
  if (e) return e;
  e = { img:null, ready:false };
  SPRITE_CACHE[key] = e;
  try {
    const img = new Image();
    img.onload = function(){ e.ready = true; };
    img.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(build());
    e.img = img;
  } catch(err){ e.broken = true; }
  return e;
}

function drawSpriteCentered(c, e, x, y, size, flip, bob){
  if (!e || !e.ready || !e.img) return false;
  c.save();
  c.translate(x, y+(bob||0));
  if (flip) c.scale(-1,1);
  c.drawImage(e.img, -size/2, -size/2, size, size);
  c.restore();
  return true;
}

/* mobs: bigger sprite and more props as difficulty climbs */
function drawMobArt(c, m, px, py, r, wob){
  const d = (typeof MOBS_BY_ID!=='undefined') ? MOBS_BY_ID[m.def] : null;
  if (!d || !BODY_KINDS) return false;
  const e = spriteEntry('mob:'+d.id, function(){ return mobSvg(d); });
  if (!e.ready) return false;
  const diff = d.diff||1;
  const size = r*2.9*(1+(diff-1)*0.012);
  const cy = py + r*0.82 - size*0.36;
  const flip = G.player && G.player.x < m.x;
  return drawSpriteCentered(c, e, px, cy, size, flip, Math.sin(m.wobble)*r*0.08);
}

/* minions: one sprite per minion type, scaled by the minion's radius */
function minionArtKey(mn){
  return (MINION_KEY_BY_DEF && MINION_KEY_BY_DEF.get(mn.def)) || null;
}
function drawMinionArt(c, mn){
  const k = minionArtKey(mn);
  if (!k) return false;
  const e = spriteEntry('min:'+k, function(){ return minionSpriteSvg(k); });
  if (!e.ready) return false;
  const r2 = mn.r*ENT_SCALE;
  const size = r2*3.2;
  const cy = mn.y + r2*0.8 - size*0.36;
  const flip = G.player && G.player.x < mn.x;
  const bob = Math.sin(G.time*3.2 + mn.x*0.13)*1.2;
  return drawSpriteCentered(c, e, mn.x, cy, size, flip, bob);
}

/* portrait icon for the minion side panel */
function drawMinionIconArt(cv, mn){
  const k = minionArtKey(mn);
  if (!k) return false;
  const e = spriteEntry('min:'+k, function(){ return minionSpriteSvg(k); });
  if (!e.ready) return false;
  const c = cv.getContext('2d');
  c.clearRect(0,0,cv.width,cv.height);
  drawGlow(c, cv.width/2, cv.height/2, cv.width*0.5, mn.color, .3);
  return drawSpriteCentered(c, e, cv.width/2, cv.height/2, cv.width*0.84, false, 0);
}

/* ---------- boss art: one animated design per archetype ----------
   Boss sprites are re-rendered ~12x/second with the game clock baked in,
   so the art itself moves: breathing armor, swinging swords, orbiting
   runes, chomping maws, flickering storm arcs — each animation matches
   the archetype's fighting style. Per-boss seed varies horns/eyes. */
const BOSS_SPRITES = {};
const BOSS_EYE = {
  tank:'#ffb05a', warmonger:'#ffb84a', assassin:'#ff5050', sorcerer:'#d84aff',
  invoker:'#c8ff8a', artillery:'#ffe95a', bloodpriest:'#ff8a9a', stormdancer:'#9adcf0',
  warden:'#ffd700', devourer:'#ff5050'
};
function bossOrnament(seed){
  return { horns: seed % 3, eyes: 1 + ((seed>>3) % 3) };
}
const BOSS_BODIES = {
  tank: function(p, t, orn){
    const br = 1 + Math.sin(t*1.8)*.025;
    let o = '<g transform="translate(50,60) scale('+br.toFixed(3)+') translate(-50,-60)">';
    o += '<path d="M20 76 L20 48 Q20 26 50 24 Q80 26 80 48 L80 76 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M24 54 H76 M26 64 H74 M30 42 Q50 36 70 42" stroke="'+p.dd+'" stroke-width="1.4" fill="none"/>';
    o += '<rect x="30" y="29" width="40" height="10" rx="3" fill="'+p.dd+'"/>';
    o += sEyes(50, 34, 2.4, Math.max(2, orn.eyes), p, 12);
    o += '<path d="M12 62 L20 56 L20 70 Z" fill="'+p.d+'"/><path d="M88 62 L80 56 L80 70 Z" fill="'+p.d+'"/>';
    o += sSpikes(26,24,74,24, 2+orn.horns, 5, p.d);
    o += '</g>';
    return o;
  },
  warmonger: function(p, t, orn){
    const sw = Math.sin(t*2.2)*.35;
    let o = '<g transform="rotate('+(sw*22).toFixed(1)+' 70 44)">'
      +'<rect x="68" y="10" width="4" height="36" rx="2" fill="#c9c2b0" stroke="#14101a"/>'
      +'<rect x="62" y="44" width="16" height="4" rx="2" fill="'+p.dd+'"/></g>';
    o += '<path d="M32 80 L32 50 Q32 34 50 32 Q68 34 68 50 L68 80 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M34 80 Q50 72 66 80 L66 86 Q50 80 34 86 Z" fill="'+p.d+'"/>';
    o += '<circle cx="50" cy="24" r="10" fill="'+p.l+'" stroke="#14101a" stroke-width="1.6"/>';
    o += sEyes(50, 24, 2, Math.max(2, orn.eyes), p, 9);
    if (orn.horns) o += '<path d="M42 16 Q38 8 44 6 Q44 12 47 15 Z" fill="'+p.d+'"/><path d="M58 16 Q62 8 56 6 Q56 12 53 15 Z" fill="'+p.d+'"/>';
    o += '<path d="M32 50 Q20 60 24 76" stroke="'+p.dd+'" stroke-width="3" fill="none"/>';
    return o;
  },
  assassin: function(p, t, orn){
    const lean = Math.sin(t*3)*2;
    let o = '<path d="M50 30 L62 60 L54 84 L46 84 L38 60 Z" fill="'+sRgba(p.c,.25)+'" transform="translate('+(-lean*2).toFixed(1)+',2)"/>';
    o += '<path d="M50 26 L64 58 L54 86 L46 86 L36 58 Z" fill="url(#g)" stroke="#14101a" stroke-width="2" transform="translate('+lean.toFixed(1)+',0)"/>';
    o += '<path d="M44 34 L50 22 L56 34" fill="none" stroke="'+p.dd+'" stroke-width="2"/>';
    o += sEyes(50, 38, 1.8, Math.max(2, orn.eyes), p, 8);
    o += '<rect x="48.5" y="10" width="3" height="20" rx="1.5" fill="#c9c2b0" transform="rotate(18 50 30)"/>';
    return o;
  },
  sorcerer: function(p, t, orn){
    let o = '<g transform="rotate('+((t*40)%360).toFixed(1)+' 50 58)">'+sRune(50,58,30,p.l)+sRune(50,58,22,sRgba(p.c,.6))+'</g>';
    o += '<path d="M50 26 L72 82 L28 82 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M40 26 Q50 18 60 26 L56 34 L44 34 Z" fill="'+p.d+'"/>';
    o += sEyes(50, 30, 1.8, Math.max(2, orn.eyes), p, 8);
    const ob = Math.sin(t*2.6)*3;
    o += '<circle cx="50" cy="'+(12+ob).toFixed(1)+'" r="5.5" fill="'+p.ll+'" stroke="'+p.dd+'" stroke-width="1.4"/>';
    o += '<circle cx="50" cy="'+(12+ob).toFixed(1)+'" r="2.2" fill="#fff"/>';
    return o;
  },
  invoker: function(p, t, orn){
    let o = '<g transform="rotate('+((t*50)%360).toFixed(1)+' 50 60)">';
    for (let i=0;i<3;i++){
      const a = i*2.09;
      o += '<circle cx="'+(50+Math.cos(a)*26).toFixed(1)+'" cy="'+(60+Math.sin(a)*16).toFixed(1)+'" r="3.4" fill="'+p.l+'" stroke="#14101a" stroke-width="1"/>';
    }
    o += '</g>';
    o += '<circle cx="50" cy="66" r="20" fill="none" stroke="'+sRgba(p.c,.5)+'" stroke-width="1.2" stroke-dasharray="2 4"/>';
    o += '<path d="M36 84 L40 48 Q50 40 60 48 L64 84 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<circle cx="50" cy="38" r="8" fill="'+p.l+'" stroke="#14101a" stroke-width="1.6"/>';
    o += sEyes(50, 38, 1.6, Math.max(1, orn.eyes), p, 7);
    o += '<rect x="68.5" y="18" width="3.6" height="52" rx="1.8" fill="'+p.dd+'" stroke="#14101a" stroke-width=".8"/>';
    o += '<circle cx="70.3" cy="70" r="3" fill="'+p.d+'" stroke="#14101a" stroke-width=".8"/>';
    o += '<circle cx="70.3" cy="16" r="4.6" fill="'+p.ll+'" stroke="'+p.dd+'" stroke-width="1.2"/>';
    o += '<circle cx="70.3" cy="16" r="1.8" fill="#fff"/>';
    o += '<path d="M38 48 L34 54 L42 54 Z M62 48 L66 54 L58 54 Z" fill="'+p.d+'"/>';
    return o;
  },
  artillery: function(p, t, orn){
    const rec = Math.abs(Math.sin(t*2))*3;
    let o = '';
    o += '<rect x="20" y="74" width="60" height="10" rx="4" fill="'+p.dd+'" stroke="#14101a" stroke-width="1.6"/>';
    for (let wi=0;wi<5;wi++) o += '<circle cx="'+(27+wi*11.5).toFixed(1)+'" cy="79" r="2.6" fill="'+p.d+'" stroke="#14101a" stroke-width=".8"/>';
    o += '<path d="M26 80 L34 58 L66 58 L74 80 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M36 62 l6 4 -6 4 M64 62 l-6 4 6 4" stroke="'+p.ll+'" stroke-width="1.4" fill="none"/>';
    o += '<circle cx="50" cy="52" r="14" fill="'+p.d+'" stroke="#14101a" stroke-width="2"/>';
    o += '<g transform="rotate(-28 50 52)"><rect x="'+(50-rec).toFixed(1)+'" y="46" width="34" height="11" rx="4" fill="'+p.dd+'" stroke="#14101a" stroke-width="1.4"/></g>';
    o += '<circle cx="50" cy="52" r="5" fill="'+p.ll+'"/>';
    o += sEyes(50, 68, 1.8, Math.max(2, orn.eyes), p, 8);
    o += sSpikes(32,58,68,58, 3, 4, p.d);
    return o;
  },
  bloodpriest: function(p, t, orn){
    let o = '<path d="M32 84 L38 44 Q50 30 62 44 L68 84 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M40 44 Q50 24 60 44 Q50 52 40 44 Z" fill="'+p.dd+'"/>';
    o += sEyes(50, 42, 1.8, Math.max(2, orn.eyes), p, 9);
    o += '<path d="M68 58 L78 56 L78 66 Q78 70 73 70 Q68 70 68 66 Z" fill="'+p.d+'" stroke="#14101a" stroke-width="1"/>';
    for (let i=0;i<3;i++){
      const dy = ((t*14) + i*11) % 33;
      o += '<circle cx="'+(73+Math.sin(t+i)*2).toFixed(1)+'" cy="'+(70+dy).toFixed(1)+'" r="1.4" fill="#ff3a5a" opacity=".8"/>';
    }
    o += '<circle cx="50" cy="58" r="'+(14+Math.sin(t*3)*2).toFixed(1)+'" fill="none" stroke="#ff3a5a" stroke-width="1.2" opacity=".55"/>';
    return o;
  },
  stormdancer: function(p, t, orn){
    const fl = .5 + .5*Math.sin(t*9);
    let o = '<path d="M50 18 L64 46 L56 52 L70 84 L46 62 L38 78 L40 48 L30 44 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M40 64 Q36 78 44 86 Q46 74 44 66 Z" fill="'+sRgba(p.c,.45)+'"/>';
    o += '<path d="M60 64 Q64 78 56 86 Q54 74 56 66 Z" fill="'+sRgba(p.c,.45)+'"/>';
    o += sEyes(50, 40, 2.4, Math.max(2, orn.eyes), p, 10);
    for (let i=0;i<3;i++){
      const a = t*2.4 + i*2.1, rx = 50+Math.cos(a)*30, ry = 52+Math.sin(a)*20;
      o += '<path d="M'+rx.toFixed(1)+' '+ry.toFixed(1)+' l6 -5 l-3 6 l6 -2" stroke="'+p.ll+'" stroke-width="1.3" fill="none" opacity="'+(0.3+fl*.6).toFixed(2)+'"/>';
    }
    return o;
  },
  warden: function(p, t, orn){
    const pu = 1 + Math.sin(t*1.2)*.02;
    let o = '<g transform="translate(50,56) scale('+pu.toFixed(3)+') translate(-50,-56)">';
    o += '<path d="M28 84 L28 34 Q28 20 50 18 Q72 20 72 34 L72 84 L60 84 L60 40 L40 40 L40 84 Z" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<circle cx="50" cy="52" r="6" fill="'+p.ll+'" stroke="'+p.dd+'" stroke-width="1.4"/>';
    o += '<circle cx="50" cy="52" r="2" fill="'+p.dd+'"/>';
    o += '<path d="M28 60 q-8 8 -6 18" stroke="'+p.dd+'" stroke-width="1.6" fill="none"/><path d="M72 60 q8 8 6 18" stroke="'+p.dd+'" stroke-width="1.6" fill="none"/>';
    o += sEyes(50, 30, 1.8, Math.max(2, orn.eyes), p, 9);
    o += '</g>';
    return o;
  },
  devourer: function(p, t, orn){
    const jaw = 4 + Math.abs(Math.sin(t*2.8))*6;
    let o = '<ellipse cx="50" cy="62" rx="28" ry="22" fill="url(#g)" stroke="#14101a" stroke-width="2"/>';
    o += '<path d="M24 58 Q50 '+(50-jaw).toFixed(1)+' 76 58 Q50 '+(58-jaw).toFixed(1)+' 24 58 Z" fill="#2a0d12"/>';
    o += '<path d="M24 62 Q50 '+(70+jaw).toFixed(1)+' 76 62 Q50 '+(62+jaw).toFixed(1)+' 24 62 Z" fill="#2a0d12"/>';
    o += sFangs(50, 58-jaw, 40, 5, '#efe8d8');
    o += sEyes(50, 36, 2, Math.max(2, orn.eyes), p, 11);
    o += sSpikes(26,44,74,44, 3, 4, p.d);
    return o;
  },
};
function bossSvg(m, def, t){
  const arch = m.arch || 'warmonger';
  const seed = m.bossSeed || 0;
  const p = palFor('void', m.color || def.color);
  p.e = BOSS_EYE[arch] || p.e;
  const orn = bossOrnament(seed);
  const fn = BOSS_BODIES[arch] || BOSS_BODIES.warmonger;
  let inner = '<ellipse cx="50" cy="89" rx="25" ry="4.5" fill="rgba(0,0,0,.4)"/>';
  inner += fn(p, t, orn);
  if (arch==='tank' || arch==='warden' || arch==='warmonger') inner += sCrown(50, 12, 16, '#ffd700');
  inner += '<circle cx="50" cy="55" r="47" fill="none" stroke="'+sRgba(p.c,.22)+'" stroke-width="1.1" stroke-dasharray="3 6"/>';
  return svgWrap(inner, p);
}
/* bosses animate at ~12 fps: the game clock is quantized and baked into the
   SVG, and each boss keeps ONE cached image slot (current frame only), so
   memory stays flat while the art moves */
function drawBossArt(c, m, px, py, r, wob){
  const def = (typeof FLOOR_BOSSES!=='undefined') ? FLOOR_BOSSES[m.def] : null;
  if (!def) return false;
  const t = Math.round((G.time||0)*12)/12;
  const key = m.def+'|'+(m.arch||'')+'|'+t;
  let e = BOSS_SPRITES[m.def];
  if (!e) e = BOSS_SPRITES[m.def] = { key:null, img:null, ready:false };
  if (e.key !== key){
    e.key = key;
    const img = new Image();
    img.onload = function(){ if (e.key===key){ e.img = img; e.ready = true; } };
    try { img.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(bossSvg(m, def, t)); }
    catch(err){ e.key = null; return false; }
  }
  if (!e.ready || !e.img) return false;
  const size = r*2.75;
  const cy = py + r*0.82 - size*0.36;
  const flip = G.player && G.player.x < m.x;
  c.save();
  c.translate(px, cy);
  if (flip) c.scale(-1,1);
  c.drawImage(e.img, -size/2, -size/2, size, size);
  c.restore();
  return true;
}
