/* ============================================================
   CORE — RNG, helpers, save/load
   ============================================================ */
'use strict';

const R = {
  f: (a=1, b) => b===undefined ? Math.random()*a : a + Math.random()*(b-a),
  i: (a, b) => Math.floor(R.f(a, b+1)),
  pick: arr => arr[Math.floor(Math.random()*arr.length)],
  chance: p => Math.random() < p,
  weighted: (entries) => { // [[value, weight], ...]
    let total = entries.reduce((s,e)=>s+e[1],0), roll = Math.random()*total;
    for (const [v,w] of entries){ if ((roll -= w) <= 0) return v; }
    return entries[entries.length-1][0];
  },
  shuffle: arr => { const a=arr.slice(); for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]];} return a; },
  sign: () => Math.random()<.5 ? -1 : 1,
};
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
const lerp = (a,b,t) => a+(b-a)*t;
const uid = (()=>{ let n=0; return () => 'id'+(++n)+'_'+Date.now().toString(36); })();

/* ------------------- Save / load ------------------- */
const SAVE_KEY = 'infinite_dungeon_save_v1';
let SAVE = null;

function defaultSave(){
  return {
    gold: 1000,
    runs: 0, kills: 0, deaths: 0,
    souls: [],    // soul objects
    bodies: [],   // body instances
    hasCompass: false,
    beaten: false,
  };
}
function loadSave(){
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    SAVE = raw ? Object.assign(defaultSave(), JSON.parse(raw)) : defaultSave();
  } catch(e){ SAVE = defaultSave(); }
}
function saveGame(){
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch(e){}
}

/* ------------------- Stat helpers ------------------- */
// The 13 core stats
/* bodies are drawn this much larger than their collision radius (mobs, player, minions) */
const ENT_SCALE = 1.3;
const STAT_KEYS = ['hp','force','mana','intelligence','endurance','armor','magicArmor','crit','critDmg','armorPen','magicPen','manaRegen','healthRegen','enduranceRegen','luck','speed','atkSpeed','range','scale','vampirism'];
const STAT_LABEL = {
  hp:'HP', force:'Force', mana:'Mana', intelligence:'Intelligence', endurance:'Endurance',
  armor:'Armor', magicArmor:'Magic Armor', crit:'Crit %', critDmg:'Crit Dmg', armorPen:'Armor Pen %', magicPen:'Magic Pen %',
  manaRegen:'Mana Regen', healthRegen:'HP Regen', enduranceRegen:'Endurance Regen', luck:'Luck',
  speed:'Speed', atkSpeed:'Attack Speed', range:'Range', scale:'Scale', vampirism:'Vampirism',
};

// Derived from the SOUL's stats (bodies no longer give stats) + equipment.
// All minimums live on the SOUL: generation rolls are always "minimum + random"
// (regen mins: mana/endurance 1, health 5), and binding a body raises the soul's
// mana/endurance to what its actions require (ensureSoulMinimums). computeStats
// itself adds equipment on top and guarantees nothing.
function computeStats(bodyInst, soul, level){
  const s = {};
  for (const k of STAT_KEYS) s[k] = 0;
  if (soul){ for (const k of STAT_KEYS) s[k] += (soul.stats[k]||0); }
  for (const it of Object.values(bodyInst.equipment)){
    if (!it) continue;
    for (const [k,v] of Object.entries(it.bonus)) s[k] = (s[k]||0) + v;
  }
  return s;
}

/* Run-scoped stat bonuses (shrine blessings/hexes, the fortune wheel). Kept
   separate from the soul so they survive recalcPlayer but never leak into the
   saved soul — the character sheet lists them as their own "fate" tag. */
function addRunBonus(p, k, amt){
  if (!p.runBonus) p.runBonus = {};
  const prec = k==='critDmg' ? 1000 : 10; // crit damage moves in small steps
  p.runBonus[k] = Math.round(((p.runBonus[k]||0)+amt)*prec)/prec;
  if (!p.runBonus[k]) delete p.runBonus[k];
}
/* the Rest Sanctuary also teaches the soul where to strike: a small permanent
   (run-scoped) critical damage blessing that grows with the dungeon's difficulty */
function sanctuaryCritBlessing(p){
  const amt = Math.round((0.01 + Math.min(0.04, (G.diffScore||0)*0.00002))*1000)/1000;
  p.stats.critDmg = (p.stats.critDmg||0) + amt;
  addRunBonus(p, 'critDmg', amt);
  toast('Sanctuary blessing: +'+(Math.round(amt*1000)/10)+'% crit damage', 'good');
}
