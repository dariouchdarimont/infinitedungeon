/* ============================================================
   UI — canvas rendering, HUD, hub screens, gacha
   ============================================================ */
'use strict';

/* ------------------- Small fx helpers (used by combat) ------------------- */
function addText(x,y,str,color,size,bold){ G.texts.push({ x,y,str:String(str),color,size:size||12,t:0,bold:!!bold }); }
function spawnParticles(x,y,color,n){
  for (let i=0;i<n;i++){
    const a = R.f(0,Math.PI*2), s = R.f(30,140);
    G.particles.push({ x,y, vx:Math.cos(a)*s, vy:Math.sin(a)*s-40, t:0, dur:R.f(.3,.7), color, size:R.f(2,4) });
  }
  capParticles();
}
/* bright fast sparks with glow — used for hits, casts and impacts */
function spark(x,y,color,n,pow){
  pow = pow||1;
  for (let i=0;i<n;i++){
    const a = R.f(0,Math.PI*2), s = R.f(80,260)*pow;
    G.particles.push({ x,y, vx:Math.cos(a)*s, vy:Math.sin(a)*s-30, t:0, dur:R.f(.2,.5), color, size:R.f(1.5,3.5), glow:true, drag:.9 });
  }
  capParticles();
}
/* a single expanding shockwave puff (impacts, deaths, portals) */
function puff(x,y,color,n){
  for (let i=0;i<n;i++){
    const a = R.f(0,Math.PI*2), s = R.f(15,60);
    G.particles.push({ x,y, vx:Math.cos(a)*s, vy:Math.sin(a)*s, t:0, dur:R.f(.5,1.1), color, size:R.f(3,7), soft:true, drag:.94 });
  }
  capParticles();
}
function capParticles(){ if (G.particles.length > 220) G.particles.splice(0, G.particles.length-220); }

/* cached glow sprites: one offscreen canvas per color — drawing one is far
   cheaper than building a radial gradient for every particle every frame */
const _glowCache = {};
function glowSprite(color){
  if (_glowCache[color]) return _glowCache[color];
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const g2 = cv.getContext('2d');
  const g = g2.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = g;
  g2.fillRect(0,0,64,64);
  _glowCache[color] = cv;
  return cv;
}
/* draw a soft glow blob of `color`, radius `r`, at x/y (additive) */
function drawGlow(c, x, y, r, color, alpha){
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.drawImage(glowSprite(color), x-r, y-r, r*2, r*2);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
}
function toast(msg, cls){
  const w = document.getElementById('toast-wrap') || (()=>{ const d=document.createElement('div'); d.id='toast-wrap'; document.getElementById('game').appendChild(d); return d; })();
  const t = document.createElement('div');
  t.className = 'toast'+(cls?' '+cls:'');
  t.textContent = msg;
  w.appendChild(t);
  setTimeout(()=>t.remove(), 2600);
}
let bannerTimer = null;
function banner(msg, ms){
  const b = document.getElementById('banner');
  b.innerHTML = '<span>'+msg+'</span>';
  b.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(()=>b.classList.add('hidden'), ms||2600);
}

/* ------------------- Rarity helpers ------------------- */
function rarColor(i){
  // GODLY is prismatic: hue cycles over time (quantized to 15° steps so glow sprites stay cached)
  if (i===8) return 'hsl('+Math.floor((((G.time||0)*110)%360)/15)*15+',95%,62%)';
  return RARITIES[i].color;
}
/* DOM spans: GODLY gets a CSS-animated prismatic class instead of a static color */
function rarNameHtml(i, text){
  if (i===8) return '<span class="prism">'+text+'</span>';
  return '<span style="color:'+RARITIES[i].color+'">'+text+'</span>';
}
function spellSummary(sids){ return sids.filter(Boolean).map(s=>SPELLS[s]?SPELLS[s].name:s).join(', '); }

function statLine(stats){
  return Object.entries(stats).filter(([k,v])=>v)
    .map(([k,v])=>STAT_LABEL[k]+' '+(Math.round(v*10)/10)).join(' · ') || '—';
}

/* ------------------- Stat view (soul & character pages) -------------------
   Bars only for the three pools (HP/Mana/Endurance) — short, so the regen
   "+x/s" fits beside them. Every other stat is icon + number. */
const SVG_STAT_ICONS = {
  hp:'<path fill="#ff6b7a" d="M12 21C7 16.5 3 13.2 3 9.1 3 6.3 5.2 4 8 4c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.8 0 5 2.3 5 5.1 0 4.1-4 7.4-9 11.9z"/>',
  mana:'<path fill="#5a8fd8" d="M12 2.5C8.5 7.5 6 11 6 14.5a6 6 0 0 0 12 0C18 11 15.5 7.5 12 2.5z"/>',
  endurance:'<path fill="#ffd75a" d="M13 2 4.5 13.5H10L9 22l8.5-11.5H12L13 2z"/>',
  force:'<path fill="#e8925a" d="M20.2 3.8 21 4.6 10.8 14.8l-1.6-1.6L19.4 3z"/><path fill="#e8925a" d="M7.6 14.8 9 16.2 5.8 19.4 4.4 18z"/><path fill="#e8925a" d="m6.2 12.6 5 5-1 1-5-5z"/>',
  intelligence:'<path fill="#8ad8ff" d="M12 2a7 7 0 0 0-4 12.7c.7.6 1.2 1.4 1.4 2.3h5.2c.2-.9.7-1.7 1.4-2.3A7 7 0 0 0 12 2z"/><path fill="#8ad8ff" d="M9.5 18.5h5V20h-5z"/><path fill="#8ad8ff" d="M10 20.5h4v1.5h-4z"/>',
  armor:'<path fill="#8a9ab8" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/>',
  magicArmor:'<path fill="#b08ae8" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/><path fill="#fff" d="m12 7 1.2 2.5 2.8.4-2 2 .5 2.8L12 13.4l-2.5 1.3.5-2.8-2-2 2.8-.4L12 7z"/>',
  crit:'<circle cx="12" cy="12" r="6.5" fill="none" stroke="#ff8a5a" stroke-width="2"/><path stroke="#ff8a5a" stroke-width="2" stroke-linecap="round" d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.8" fill="#ff8a5a"/>',
  critDmg:'<circle cx="12" cy="12" r="6.5" fill="none" stroke="#e8c04a" stroke-width="2"/><path stroke="#e8c04a" stroke-width="2" stroke-linecap="round" d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.8" fill="#e8c04a"/>',
  armorPen:'<path fill="#d8b06a" d="M10.5 3 4 5.8v5.4c0 4.6 2.6 8.7 6.5 10.2V3z"/><path fill="#d8b06a" opacity=".45" d="M13 3.2 12 9l2.5 1.5L11 13l1 8c4-1.6 7-5.7 7-10.3V5.5L13 3.2z"/><path fill="#d8b06a" d="m13.5 15.5 7-7v3.6h-3.4v3.4h-3.6z"/>',
  magicPen:'<path fill="#c88ae8" d="m3 21 11-11 1.5 1.5L4.5 22.5 3 21z"/><path fill="#c88ae8" d="m17 2.5 1 2.3 2.3 1-2.3 1-1 2.2-1-2.2-2.3-1 2.3-1 1-2.3z"/><path fill="#c88ae8" d="m20.5 10 .6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4z"/>',
  manaRegen:'<path fill="#5a8fd8" opacity=".8" d="M12 2.5C8.5 7.5 6 11 6 14.5a6 6 0 0 0 12 0C18 11 15.5 7.5 12 2.5z"/><path fill="#fff" d="M11.2 10.5h1.6v2.2H15v1.6h-2.2v2.2h-1.6v-2.2H9v-1.6h2.2v-2.2z"/>',
  healthRegen:'<path fill="#ff6b7a" opacity=".85" d="M12 21C7 16.5 3 13.2 3 9.1 3 6.3 5.2 4 8 4c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.8 0 5 2.3 5 5.1 0 4.1-4 7.4-9 11.9z"/><path fill="#fff" d="M11.2 8h1.6v2.2H15v1.6h-2.2V14h-1.6v-2.2H9v-1.6h2.2V8z"/>',
  enduranceRegen:'<path fill="#ffd75a" opacity=".85" d="M13 2 4.5 13.5H10L9 22l8.5-11.5H12L13 2z"/><path fill="#fff" d="M14.5 14.5h2v2h2v2h-2v2h-2v-2h-2v-2h2v-2z"/>',
  luck:'<circle cx="8.5" cy="8.5" r="3.1" fill="#5fd88a"/><circle cx="15.5" cy="8.5" r="3.1" fill="#5fd88a"/><circle cx="8.5" cy="14.5" r="3.1" fill="#5fd88a"/><circle cx="15.5" cy="14.5" r="3.1" fill="#5fd88a"/><path stroke="#5fd88a" stroke-width="1.8" fill="none" stroke-linecap="round" d="M12 13c0 4-1.5 6-4 8"/>',
  speed:'<path fill="none" stroke="#9ad8e8" stroke-width="2" stroke-linecap="round" d="M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h8"/>',
  atkSpeed:'<path fill="none" stroke="#ffe95a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" d="m6 5 7 7-7 7M13 5l7 7-7 7"/>',
  range:'<path fill="none" stroke="#d8c88f" stroke-width="2" stroke-linecap="round" d="M5 19 18 6M11 5h8v8"/>',
  scale:'<path fill="none" stroke="#a8e8c8" stroke-width="2" stroke-linecap="round" d="M4 20V4M4 15l5-5 3 3 7-7"/><path fill="#a8e8c8" d="M14 5h5v5l-5-5z"/>',
  vampirism:'<path fill="#d85a6a" d="M12 2.5C8.5 7.5 6 11 6 14.5a6 6 0 0 0 12 0C18 11 15.5 7.5 12 2.5z"/><path fill="#fff" d="m9 13 1.2 3 1-2.4L12 16l.8-2.4 1 2.4L15 13l-3 1.2L9 13z"/>',
};
const STAT_ICONS = Object.fromEntries(Object.entries(SVG_STAT_ICONS).map(([k,v])=>
  [k, `<svg viewBox="0 0 24 24" width="15" height="15" style="vertical-align:-2.5px" aria-hidden="true">${v}</svg>`]));
function statBars(stats, base, fate){
  // base = the SOUL-only stats; the difference is what equipment grants
  const fromBase = k => base ? (base[k]||0) : (stats[k]||0);
  const fmt = v => Math.round(v*10)/10;
  const star = k => STAT_TIPS[k] ? ' <span style="color:#e8c04a">✦</span>' : '';
  // equipment bonus: shown in green when the gear adds to the soul's value
  const eqTag = k => {
    if (!base) return '';
    const eq = Math.round(((stats[k]||0) - fromBase(k) - (fate?(fate[k]||0):0))*10)/10;
    if (eq > 0) return ` <span style="color:#7fd4a8" title="">+${fmt(eq)} ⚙</span>`;
    if (eq < 0) return ` <span style="color:#d87a7a">−${fmt(-eq)} ⚙</span>`;
    return '';
  };
  // fate bonus: shrine blessings/hexes and fortune-wheel spins (run-scoped)
  const fateTag = k => {
    if (!fate) return '';
    const f = Math.round((fate[k]||0)*10)/10;
    if (f > 0) return ` <span style="color:#c9a227" title="shrine / fortune this run">+${fmt(f)} ✧</span>`;
    if (f < 0) return ` <span style="color:#d86a6a">−${fmt(-f)} ✧</span>`;
    return '';
  };
  const baseTag = k => base && fromBase(k) ? ` <span style="color:#6a6288">(${fmt(fromBase(k))} soul)</span>` : '';
  // pool row: icon + label + SHORT bar + value (+ regen beside the bar)
  const poolRow = (k, regenK, max, col) => {
    const v = stats[k]||0, rg = stats[regenK]||0;
    return `<div class="sb-row" data-stat="${k}">`+
      `<span class="sb-l" style="width:auto;flex:0 0 96px;text-align:left"><span class="sb-ic">${STAT_ICONS[k]}</span> ${STAT_LABEL[k]}</span>`+
      `<div class="sb-track sb-track-sm"><div class="sb-fill" style="width:${clamp(v/max*100,3,100)}%;background:${col}"></div></div>`+
      `<span class="sb-v" style="width:auto"><b>${fmt(v)}</b>${eqTag(k)}${fateTag(k)}${rg?` <span style="color:#7fd4a8">+${fmt(rg)}/s</span>`:''}${baseTag(k)}</span></div>`;
  };
  // plain stat row: icon + label ... value (no bar)
  const numRow = k => {
    const v = stats[k]||0;
    const main = (k==='armorPen'||k==='magicPen') ? fmt(penEff(v))+'%'
      : k==='critDmg' ? Math.round((1.5+v+critOverflowBonus(stats.crit||0))*100)+'%'
      : fmt(v)+(k==='crit'?'%':'');
    return `<div class="sb-row" data-stat="${k}" data-v="${v}" data-crit="${stats.crit||0}" style="padding:0 2px">`+
      `<span class="sb-l" style="width:auto;flex:1;text-align:left"><span class="sb-ic">${STAT_ICONS[k]||''}</span> ${STAT_LABEL[k]}${star(k)}</span>`+
      `<span class="sb-v" style="width:auto;color:${v?'#e8e0d0':'#55506a'}">${main}${eqTag(k)}${fateTag(k)}${baseTag(k)}</span></div>`;
  };
  let html = '';
  if (base) html += '<div style="font-size:9px;color:#665a80;margin:2px 0 4px">total = <span style="color:#c9a227">soul</span> (<span style="color:#6a6288">shown in brackets</span>) <span style="color:#7fd4a8">+ equipment</span> (⚙) <span style="color:#c9a227">+ fate</span> (✧ shrine &amp; wheel)</div>';
  html += '<div style="font-size:9px;color:#665a80;letter-spacing:1px;margin:2px 0">VITALITY</div>';
  html += poolRow('hp','healthRegen',3500,'#d86060');
  html += poolRow('mana','manaRegen',80,'#5a8fd8');
  html += poolRow('endurance','enduranceRegen',20,'#c9a227');
  html += '<div style="font-size:9px;color:#665a80;letter-spacing:1px;margin:4px 0 2px">OFFENSE & DEFENSE</div>';
  for (const k of ['force','intelligence','armor','magicArmor','crit','armorPen','magicPen']) html += numRow(k);
  const hiddenStats = ['luck','speed','atkSpeed','range','scale','vampirism','critDmg'];
  const hiddenOwned = hiddenStats.filter(k=>(stats[k]||0));
  html += `<details class="sb-hidden"><summary>Hidden characteristics ✦${hiddenOwned.length?' ('+hiddenOwned.length+')':''}</summary>`;
  for (const k of hiddenStats) html += numRow(k);
  html += '</details>';
  return `<div class="stat-bars">${html}</div>`;
}
/* short per-stat explanations for the icon-only card rows (hover tooltip) */
const STAT_DESC = {
  force:'Drives melee and physical attack power.',
  intelligence:'Boosts spell damage and how strongly spells scale with your stats.',
  armor:'Reduces physical damage taken.',
  magicArmor:'Reduces magic damage taken.',
  crit:'Chance to strike for critical bonus damage. Caps at 100% — beyond it each point converts into +0.7% critical damage (rate halving every 250 points, total growing toward 500%).',
  critDmg:'Critical strikes deal this % of normal damage. Base 150%; Rest Sanctuaries and Cruel boons raise it, and crit chance beyond 100% keeps adding.',
  armorPen:'Pierces enemy Armor on a curve: the more you have, the less each point adds — it never reaches 100%.',
  magicPen:'Pierces enemy Magic Armor on a curve: the more you have, the less each point adds — it never reaches 100%.',
  luck:'Better loot: rarity rolls, drop chance and richer spell scrolls.',
  speed:'Each point adds +1% movement speed.',
  atkSpeed:'Each point makes basic attacks and spell cooldowns 1% faster.',
  range:'Each point extends melee reach, spell radii, dashes and blinks by 1%.',
  scale:'Each point makes your spells’ stat scaling 1% stronger.',
  vampirism:'Each point heals you for 1% of the damage you deal.',
};
/* hidden characteristics get an explanatory tooltip on stat pages */
const STAT_TIPS = {
  luck:'<b style="color:#e8c04a">Luck</b> — a hidden characteristic. It improves your loot: better rarity rolls, more drops, and richer spell scrolls. Extremely rare: only special souls, items and fates grant it.',
  speed:'<b style="color:#e8c04a">Speed</b> — a hidden characteristic. Each point adds +1% movement speed. Very rare: only special souls or items grant it.',
  atkSpeed:'<b style="color:#e8c04a">Attack Speed</b> — a hidden characteristic. Each point makes your basic attacks and spell cooldowns 1% faster. Very rare: only special souls or items grant it.',
  range:'<b style="color:#e8c04a">Range</b> — a hidden characteristic. Each point extends your melee reach, spell radii, dashes and blinks by 1%. Very rare.',
  scale:'<b style="color:#e8c04a">Scale</b> — a hidden characteristic. Each point makes your spells\' stat scaling 1% stronger. Very rare.',
  vampirism:'<b style="color:#e8c04a">Vampirism</b> — a hidden characteristic. Each point heals you for 1% of the damage you deal. Very rare.',
  critDmg:'<b style="color:#e8c04a">Crit Dmg</b> — a hidden characteristic. Critical strikes deal 150% damage at base; this raises the multiplier. Rest Sanctuaries and Cruel boons grant it.',
};
function attachStatTips(container){
  if (!container) return;
  container.querySelectorAll('[data-stat]').forEach(row=>{
    const k = row.dataset.stat;
    const desc = STAT_DESC[k];
    if (!desc) return;
    let extra = '';
    if (k==='armorPen'||k==='magicPen'){
      const v = parseFloat(row.dataset.v)||0;
      extra = '<br><span style="color:#9a92b8">Real total: '+(Math.round(v*10)/10)+' → effective '+(Math.round(penEff(v)*10)/10)+'%</span>';
    }
    if (k==='crit' && (parseFloat(row.dataset.v)||0) > 100){
      const v = parseFloat(row.dataset.v);
      extra = '<br><span style="color:#9a92b8">Real total: '+v+'% → capped at 100%, overflow +'+(Math.round(critOverflowBonus(v)*1000)/10)+'% crit damage (+0.7% per point, rate halving every 250, crits growing toward 500%)</span>';
    }
    if (k==='critDmg'){
      const v = parseFloat(row.dataset.v)||0, ov = critOverflowBonus(parseFloat(row.dataset.crit)||0);
      extra = '<br><span style="color:#9a92b8">Base 150% + bonus '+(Math.round(v*100))+'% + crit overflow '+(Math.round(ov*100))+'% = crits deal '+Math.round(Math.min(5,1.5+v+ov)*100)+'% of normal damage (max 500%)</span>';
    }
    attachTip(row, `<b style="color:#e8c04a">${STAT_LABEL[k]||k}</b><br><span style="color:#c8c0b0">${desc}</span>${extra}`);
  });
}
/* effect keywords shown anywhere get a hover tooltip explaining them */
function attachEffectTips(container){
  if (!container) return;
  container.querySelectorAll('[data-eff]').forEach(sp=>{
    const id = sp.dataset.eff;
    const tr = SOUL_TRAITS.find(x=>x.id===id);
    let txt = tr ? tr.desc : EFFECT_EXPLAIN[id];
    let name = tr ? tr.name : sp.textContent;
    if (id.startsWith('element-')){
      const ei = ELEMENT_INFO[id.slice(8)];
      if (ei){ name = ei.icon+' '+ei.name; txt = ei.desc; }
    } else if (id==='element-none'){
      txt = 'This body has no elemental attunement: it can only wield elementless (lame) spells and actions.';
      name = 'Elementless';
    }
    if (txt) attachTip(sp, '<b style="color:#c9a227">'+name+'</b><br><span style="color:#c8c0b0">'+txt+'</span>');
  });
}

/* ------------------- HUB ------------------- */
const hubSel = { soulId:null, bodyId:null };

function renderHub(){
  document.getElementById('hub-gold').textContent = SAVE.gold;
  const gg = document.getElementById('btn-gold-grant');
  if (gg) gg.onclick = ()=>{ SAVE.gold += 50000; saveGame(); renderHub(); toast('+50,000 gold', 'good'); };
  document.getElementById('hub-runs').textContent = SAVE.runs;
  document.getElementById('hub-kills').textContent = SAVE.kills;
  document.getElementById('hub-deaths').textContent = SAVE.deaths;
  renderTabSouls(); renderTabBodies(); renderTabShop(); renderTabSpells(); renderTabDescend(); renderTabMp();
}

/* ------------------- Spells tab (grimoire) ------------------- */
let spellRarFilter = null;
function renderTabSpells(){
  const el = document.getElementById('tab-spells');
  if (!el) return;
  const spells = Object.values(SPELLS).slice().sort((a,b)=>(a.rar||0)-(b.rar||0) || a.name.localeCompare(b.name));
  const counts = {};
  spells.forEach(s=>{ counts[s.rar||0] = (counts[s.rar||0]||0)+1; });
  const rars = Object.keys(counts).map(Number).sort((a,b)=>a-b);

  el.innerHTML = `<div style="font-size:12px;color:#9a92b5;margin-bottom:8px">Every spell in the game — <span style="color:#c9a227">${spells.length}</span> incantations. Hover a tile for full numbers (hold Shift for the plain-language effects). Click a rarity to filter.</div>`;
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px';
  const mkBtn = (label, val, color) => {
    const b = document.createElement('button');
    b.className = 'gr-f' + (spellRarFilter===val ? ' on' : '');
    b.textContent = label;
    if (color){ b.style.borderColor = color; b.style.color = spellRarFilter===val ? '#141024' : color; if (spellRarFilter===val) b.style.background = color; }
    b.onclick = ()=>{ spellRarFilter = val; renderTabSpells(); };
    bar.appendChild(b);
  };
  mkBtn('All · '+spells.length, null, null);
  rars.forEach(ri=>mkBtn(RARITIES[ri].name+' · '+counts[ri], ri, RARITIES[ri].color));
  el.appendChild(bar);

  const grid = document.createElement('div');
  grid.className = 'card-list';
  for (const def of spells){
    if (spellRarFilter !== null && (def.rar||0) !== spellRarFilter) continue;
    const r = RARITIES[def.rar||0];
    const d = document.createElement('div');
    d.className = 'gr-spell';
    d.style.borderLeftColor = r.color;
    const cv = document.createElement('canvas');
    cv.width = 52; cv.height = 52;
    cv.style.cssText = 'width:36px;height:36px;flex:0 0 36px;border-radius:6px;background:#0f0c1e;border:1px solid #33294f';
    drawSpellIcon(cv, def);
    d.appendChild(cv);
    const info = document.createElement('div');
    info.style.flex = '1';
    const cost = def.cost.mana ? def.cost.mana+'m' : def.cost.endurance+'e';
    const els = (def.elements||[]).map(e=>`<span style="color:${ELEMENT_INFO[e].color}">${ELEMENT_INFO[e].icon}</span>`).join(' ') || '<span style="color:#665a80">—</span>';
    info.innerHTML = `<div style="font-size:12px;color:${r.color}"><b>${def.name}</b></div>`+
      `<div style="font-size:10px;color:#8878aa">${def.kind} · <span style="color:#c9bfae">${cost}</span> · ${els}</div>`;
    d.appendChild(info);
    attachSpellTip(d, def);
    grid.appendChild(d);
  }
  if (!grid.children.length) grid.innerHTML = '<span style="color:#555">No spells at this rarity.</span>';
  el.appendChild(grid);
}

/* ------------------- Multiplayer tab ------------------- */
function renderTabMp(){
  const el = document.getElementById('tab-mp');
  if (!el) return;
  if (!netAvailable()){
    el.innerHTML = '<p style="color:#b08a8a;margin-top:20px;line-height:1.7">⚠ Multiplayer needs an internet connection to load the relay library (mqtt.js).<br>Reopen the game while online to enable it.</p>';
    return;
  }
  el.innerHTML = `
    <div class="shop-row">
      <div class="shop-box"><h3>🕸 Host a dungeon</h3>
        <p>Create a room code and share it with your friend. They dive <b>your</b> dungeon with you — shared rooms, shared fights.
        Select your soul & body in the <b>Descend</b> tab first, then create the room.</p>
        <div id="mp-host-status" style="color:#7fd4a8;margin:6px 0;min-height:20px;font-weight:700;letter-spacing:1px"></div>
        <button id="mp-host">Create room</button>
        <button id="mp-start" style="display:none">⚡ Wake up together</button>
        <div id="mp-guests" style="margin-top:8px;font-size:12px;color:#9a92b5;min-height:18px"></div>
      </div>
      <div class="shop-box"><h3>🔗 Join a dungeon</h3>
        <p>Enter your friend's room code. Then select your soul & body in the <b>Descend</b> tab — you'll wake up when the host starts the run.
        If you die, your rules apply: body gone, soul roll.</p>
        <div style="margin-top:4px">
          <input id="mp-code" maxlength="5" placeholder="CODE" autocomplete="off">
          <button id="mp-join" style="margin-left:8px">Join</button>
        </div>
        <div id="mp-join-status" style="color:#7fd4a8;margin-top:10px;min-height:20px"></div>
      </div>
    </div>
    <p style="color:#665a80;font-size:11px">Co-op: one room at a time, host's world is the truth. Kills give XP and gold to whoever lands the killing blow; loot goes to whoever grabs it.</p>`;
  el.querySelector('#mp-host').onclick = ()=>{
    if (Net.mode==='host'){ toast('Room already open', 'bad'); return; }
    netHost(msg => { const s = el.querySelector('#mp-host-status'); if (s) s.textContent = msg; });
  };
  el.querySelector('#mp-start').onclick = ()=>{
    const soul = SAVE.souls.find(s=>s.id===hubSel.soulId);
    const body = SAVE.bodies.find(b=>b.id===hubSel.bodyId && !b.dead);
    if (!soul || !body){ toast('Select a soul AND a body in the Descend tab first.', 'bad'); return; }
    netSend({ t:'start' });
    startRun(soul, body);
  };
  el.querySelector('#mp-join').onclick = ()=>{
    const code = el.querySelector('#mp-code').value.trim();
    if (code.length < 4){ toast('Enter the room code first.', 'bad'); return; }
    netJoin(code, msg => { const s = el.querySelector('#mp-join-status'); if (s) s.textContent = msg; });
  };
  netHostRefreshGuests(); // restore Start button + guest list after a hub re-render
}

function soulCard(s, selected, onClick){
  const r = RARITIES[s.rarity];
  const d = document.createElement('div');
  d.className = 'card soul-card'+(selected?' selected':'');
  d.style.setProperty('--rc', r.color);
  const stats = s.stats||{};
  const f1 = v => { v = Math.round((v||0)*10)/10; return v >= 1000 ? v.toLocaleString('en-US') : String(v); };
  const pct = k => (k==='crit'||k==='critDmg'||k==='armorPen'||k==='magicPen') ? '%' : '';
  const pool = (k, rk, max, col) => {
    const v = stats[k]||0, rg = stats[rk]||0;
    return `<div class="c-pool" data-stat="${k}"><span class="c-ic">${STAT_ICONS[k]||''}</span><span class="c-lb">${STAT_LABEL[k]}</span>`+
      `<span class="c-bar"><i style="width:${clamp(v/max*100,3,100)}%;background:${col};color:${col}"></i></span>`+
      `<span class="c-vl">${f1(v)}${rg?`<em>+${f1(rg)}/s</em>`:''}</span></div>`;
  };
  const statRow = k => {
    const v = stats[k]||0;
    const shown = (k==='armorPen'||k==='magicPen') ? penEff(v)
      : k==='critDmg' ? Math.round((1.5+v+critOverflowBonus(stats.crit||0))*100) : v;
    return `<div class="c-stat${v?'':' zero'}" data-stat="${k}" data-v="${v}" data-crit="${stats.crit||0}" title=""><span class="c-ic">${STAT_ICONS[k]||''}</span>`+
      `<span class="c-vl">${f1(shown)}${pct(k)}</span></div>`;
  };
  const hiddenStats = ['luck','speed','atkSpeed','range','scale','vampirism','critDmg'];
  const hiddenOwned = hiddenStats.filter(k=>(stats[k]||0));
  const traits = (s.traits||[]).map(t=>`<span class="chip" data-eff="${t}">\u2726 ${((SOUL_TRAITS.find(x=>x.id===t)||{name:t}).name)}</span>`).join('');
  d.innerHTML = `
    <div class="c-head">
      <div class="c-lvl"><i>Lvl</i>${s.level||1}</div>
      <h4 style="color:${r.color}">${s.name}</h4>
    </div>
    <div class="c-body">
      <div class="c-sec"><div class="c-sec-t">Vitality</div>
        ${pool('hp','healthRegen',3500,'#e06070')}
        ${pool('mana','manaRegen',80,'#5a8fd8')}
        ${pool('endurance','enduranceRegen',20,'#d8b23a')}
      </div>
      <div class="c-sec"><div class="c-sec-t">Offense &amp; Defense</div>
        <div class="c-grid">${OFFDEF_KEYS.map(statRow).join('')}</div>
      </div>
      <details class="sb-hidden c-hidden"><summary>Hidden characteristics${hiddenOwned.length?` <b>(${hiddenOwned.length})</b>`:''} \u2726</summary>
        <div class="c-grid">${hiddenStats.map(statRow).join('')}</div>
      </details>
      ${traits?`<div class="c-chips">${traits}</div>`:''}
    </div>
    <div class="c-foot"><span class="c-surv" title="">\u2620 ${Math.round(soulSurvivalChance(s)*100)}%</span></div>`;
  attachTip(d.querySelector('h4'), `<b style="color:${r.color}">${r.name}</b><br><span style="color:#c8c0b0">Soul rarity</span>`);
  attachTip(d.querySelector('.c-surv'), '<b style="color:#c9a227">Survival</b><br><span style="color:#c8c0b0">Chance the soul survives if its body dies. Lower-rarity souls start safer: lame 90–100%, each rarity tier −10%, −10% per death.</span>');
  attachEffectTips(d);
  attachStatTips(d);
  const hid = d.querySelector('.sb-hidden summary');
  if (hid) hid.addEventListener('click', e=>e.stopPropagation());
  d.onclick = onClick;
  return d;
}

function bodyCard(b, selected, onClick){
  const r = RARITIES[b.rarity];
  const d = document.createElement('div');
  d.className = 'card body-card'+(selected?' selected':'')+(b.dead?' dead':'');
  d.style.setProperty('--rc', r.color);
  const soul = SAVE.souls.find(s=>s.id===b.soulId);
  const a = b.archetype;
  const els = (b.elements&&b.elements.length)
    ? b.elements.map(e=>`<span class="chip el-chip" data-eff="element-${e}" style="color:${ELEMENT_INFO[e].color};border-color:${ELEMENT_INFO[e].color}55">${ELEMENT_INFO[e].icon} ${ELEMENT_INFO[e].name}</span>`).join('')
    : '<span class="chip dim" data-eff="element-none">No attunement \u2014 elementless spells only</span>';
  const fx = (b.effects||[]).map(id=>{ const t = SOUL_TRAITS.find(x=>x.id===id); return `<span class="chip fx-chip" data-eff="${id}">\u2726 ${t?t.name:id}</span>`; }).join('');
  d.innerHTML = `
    <div class="c-head">
      <div class="bc-id">
        <canvas class="body-portrait" width="84" height="84"></canvas>
        <div class="bc-id-t"><h4 style="color:${r.color}">${a.name}</h4><div class="bc-elems">${els}</div></div>
      </div>
      ${a.desc?`<div class="bc-quote">\u201C${a.desc}\u201D</div>`:''}
    </div>
    <div class="c-body">
      <div class="c-sec"><div class="c-sec-t">Actions</div><div class="acts"></div></div>
      <div class="c-sec"><div class="c-sec-t">Body effects</div>${fx?`<div class="c-chips">${fx}</div>`:'<div class="c-none">No special effects</div>'}</div>
    </div>
    <div class="c-foot">
      <span>${soul?`\u{1F701} <b>${soul.name}</b> \u00B7 Lvl ${soul.level||1}`:'\u{1F701} No soul bound'}</span>
      <span class="dim" title="Level-ups feed the SOUL: 10 random-stat upgrades per level">XP curve \u00D7${(a.xpMult||1).toFixed(2)}</span>
      ${b.dead?`<span class="dead-tag">\u2620 Died at depth ${b.deepest||'?'}</span>`:''}
    </div>`;
  attachTip(d.querySelector('h4'), `<b style="color:${r.color}">${r.name}</b><br><span style="color:#c8c0b0">Body rarity</span>`);
  const pc = d.querySelector('.body-portrait');
  if (pc){
    const c2 = pc.getContext('2d');
    drawCharacter(c2, 42, 62, 21*(1+(b.rarity||0)*0.022), charLook(a), -0.5, 0, { time:0, rar:b.rarity||0, tags:a.tags||[] });
  }
  if (!soul){
    const val = Math.round(BODY_VALUE[b.rarity]*(b.dead?.5:1));
    const btn = document.createElement('button');
    btn.className = 'sell-btn';
    btn.textContent = 'Sell +'+val+'g';
    btn.onclick = (e)=>{
      e.stopPropagation();
      const i = SAVE.bodies.indexOf(b);
      if (i>=0) SAVE.bodies.splice(i,1);
      if (hubSel.bodyId===b.id) hubSel.bodyId = null;
      SAVE.gold += val;
      saveGame(); renderHub();
      toast('Sold the \u201C'+a.name+'\u201D body for '+val+'g', 'good');
    };
    d.appendChild(btn);
  }
  // actions rendered like tooltip entries: icon + cost + base dmg/heal, hover for the full spell tooltip
  const acts = d.querySelector('.acts');
  for (const sid of a.spells.concat(b.extraActions||[])){
    const def = SPELLS[sid]; if (!def) continue;
    const row = document.createElement('div');
    row.className = 'act-row';
    const ic = document.createElement('canvas');
    ic.width = 52; ic.height = 52;
    drawSpellIcon(ic, def);
    row.appendChild(ic);
    const cost = def.cost.mana ? def.cost.mana+'m' : def.cost.endurance+'e';
    const eff = [];
    if (def.dmg) eff.push('dmg '+def.dmg);
    if (def.heal && !def.healCloud) eff.push('heal '+def.heal);
    if (def.burn) eff.push('burn('+Math.round(def.burn)+')');
    if (def.chill) eff.push('chill '+def.chill+'s');
    if (def.stun) eff.push('stun '+def.stun+'s');
    if (def.dot) eff.push('poison('+Math.round(def.dot)+')');
    if (def.radius) eff.push('radius '+def.radius);
    if (def.summon) eff.push('summon');
    if (def.shield) eff.push('shield '+def.shield);
    if (def.buff) eff.push(def.buff);
    row.insertAdjacentHTML('beforeend',
      rarNameHtml(def.rar||0, '<b>'+def.name+'</b>')+
      ' <span style="color:#6a9fe8;font-size:10px">'+cost+'</span>'+
      (eff.length?' <span style="color:#8878aa;font-size:10px">'+eff.join(' \u00B7 ')+'</span>':''));
    attachSpellTip(row, def);
    acts.appendChild(row);
  }
  attachEffectTips(d);
  d.onclick = onClick;
  return d;
}

const SOUL_VALUE = [30,120,270,480,750,1080,1470,1920,2430];
const BODY_VALUE = [10,40,90,160,250,360,490,640,810];
const itemValue = r => Math.round(12*Math.pow((r||0)+1, 1.6));

function renderTabSouls(){
  const el = document.getElementById('tab-souls');
  el.innerHTML = '';
  const free = SAVE.souls.filter(s=>!SAVE.bodies.some(b=>!b.dead && b.soulId===s.id));
  const bound = SAVE.souls.filter(s=>SAVE.bodies.some(b=>!b.dead && b.soulId===s.id));
  if (!SAVE.souls.length){ el.innerHTML = '<p style="color:#776">No souls yet. Buy some in the Gacha tab — every soul rolls random stats.</p>'; return; }
  const h = document.createElement('div'); h.className='card-list';
  for (const s of free){
    const card = soulCard(s, false, null);
    const btn = document.createElement('button');
    btn.className = 'sell-btn';
    btn.textContent = 'Dissolve +'+SOUL_VALUE[s.rarity]+'g';
    btn.onclick = (e)=>{
      e.stopPropagation();
      const i = SAVE.souls.indexOf(s);
      if (i>=0) SAVE.souls.splice(i,1);
      SAVE.gold += SOUL_VALUE[s.rarity];
      saveGame(); renderHub();
      toast('Dissolved “'+s.name+'” for '+SOUL_VALUE[s.rarity]+'g', 'good');
    };
    card.appendChild(btn);
    h.appendChild(card);
  }
  el.appendChild(h);
  if (bound.length){
    const t = document.createElement('p'); t.style.cssText='color:#776;margin:12px 0 6px';
    t.textContent = 'Currently inhabiting living bodies:';
    el.appendChild(t);
    const h2 = document.createElement('div'); h2.className='card-list';
    for (const s of bound) h2.appendChild(soulCard(s, false, ()=>{}));
    el.appendChild(h2);
  }
  attachStatTips(el);
}

function renderTabBodies(){
  const el = document.getElementById('tab-bodies');
  el.innerHTML = '';
  if (!SAVE.bodies.length){ el.innerHTML = '<p style="color:#776">No bodies yet. Roll the Body gacha — death here is forever.</p>'; return; }
  const h = document.createElement('div'); h.className='card-list';
  for (const b of SAVE.bodies) h.appendChild(bodyCard(b, false, ()=>{}));
  el.appendChild(h);
  attachStatTips(el);
}

function gachaOddsHtml(bias, godChance, weights){
  const W = weights || GACHA_WEIGHTS;
  const w = RARITIES.map((r,i)=> W[i] * (bias>0 ? 1+bias*i*0.35 : 1));
  const tot = w.reduce((a,b)=>a+b,0);
  let out = RARITIES.map((r,i)=>`<span style="color:${r.color}">${r.name} ${(w[i]/tot*100).toFixed(1)}%</span>`).join(' · ');
  if (godChance) out += `<br><span style="color:#ffd700">+ ${Math.round(godChance*100)}% guaranteed GODLY!!</span>`;
  return out;
}

function gachaBox(b){
  return `<div class="shop-box gacha-box" id="box-${b.id}">
    <h3>${b.icon} ${b.name}</h3>
    <div class="g-price">${b.price}g</div>
    <div class="g-blurb">${b.blurb}</div>
    <button id="${b.id}">Summon</button>
    <details class="g-odds"><summary>Odds ▾</summary><div>${gachaOddsHtml(b.bias, b.god, b.weights)}</div></details>
  </div>`;
}

function renderTabShop(){
  const el = document.getElementById('tab-shop');
  const boxes = [
    { id:'buy-soul',        what:'soul', icon:'\u2726', name:'Soul Summon',  price:150,  bias:0,   blurb:'A random soul with rolled stats. Souls are forever.' },
    { id:'buy-soul-adept',  what:'soul', icon:'\u2726', name:'Adept Soul',   price:1000, bias:0.8, blurb:'Better odds, serious price.' },
    { id:'buy-soul-prem',   what:'soul', icon:'\u{1F451}', name:'Premium Soul', price:3000, bias:1.4, god:0.04, blurb:'4% guaranteed GODLY!! chance.' },
    { id:'buy-soul-mythic', what:'soul', icon:'\u{1F31F}', name:'Mythic Soul',  price:10000, bias:0, god:0.10, weights:MYTHIC_GACHA_WEIGHTS, blurb:'No lame/Ok/nearly good. 10% guaranteed GODLY!! — the deepest pull.' },
    { id:'buy-body',        what:'body', icon:'\u2694', name:'Body Summon',  price:50,   bias:0,   blurb:'A random body. Death is definitive.' },
    { id:'buy-body-adept',  what:'body', icon:'\u2694', name:'Adept Body',   price:1000, bias:0.8, blurb:'Better odds, serious price.' },
    { id:'buy-body-prem',   what:'body', icon:'\u{1F451}', name:'Premium Body', price:3000, bias:1.4, god:0.04, blurb:'4% guaranteed GODLY!! chance.' },
    { id:'buy-body-mythic', what:'body', icon:'\u{1F31F}', name:'Mythic Body',  price:10000, bias:0, god:0.10, weights:MYTHIC_GACHA_WEIGHTS, blurb:'No lame/Ok/nearly good. 10% guaranteed GODLY!! — legendary bodies live here.' },
  ];
  el.innerHTML = `
    <div class="shop-row">${boxes.slice(0,4).map(gachaBox).join('')}</div>
    <div class="shop-row">${boxes.slice(4).map(gachaBox).join('')}</div>
    <div class="gacha-result" id="gacha-result"></div>`;
  for (const b of boxes){
    el.querySelector('#'+b.id).onclick = ()=>buy(b.what, b.price, b.bias, b.god, b.weights);
    const box = el.querySelector('#box-'+b.id);
    attachTip(box.querySelector('h3'), `<div style="max-width:230px"><b style="color:#c9a227">Rarity odds</b><br>${gachaOddsHtml(b.bias, b.god, b.weights)}</div>`);
  }
}

function gachaResultCards(items){
  const el = document.getElementById('gacha-result');
  el.innerHTML = '';
  const h = document.createElement('div'); h.className='card-list';
  items.forEach((it, i)=>{
    const d = document.createElement('div');
    d.className = 'ga-pop'; d.style.animationDelay = (i*90)+'ms';
    if (it.__type==='soul'){
      d.appendChild(soulCard(it, false, ()=>{}));
    } else if (it.__type==='body'){
      d.appendChild(bodyCard(it, false, ()=>{}));
    }
    h.appendChild(d);
  });
  el.appendChild(h);
}

/* summoning result popup: the pulled cards appear in a dialog over the hub,
   closed with the Close button or by clicking the dark backdrop. */
function showGachaPopup(results){
  const ov = document.createElement('div');
  ov.className = 'gacha-popup';
  const panel = document.createElement('div');
  panel.className = 'gp-panel';
  const h = document.createElement('h3');
  const soul = results.some(r=>r.__type==='soul');
  h.textContent = results.length>1 ? 'Summoning results' : (soul ? 'A soul answers your call' : 'A body takes shape');
  const list = document.createElement('div');
  list.className = 'card-list gp-list';
  results.forEach((it, i)=>{
    const w = document.createElement('div');
    w.className = 'ga-pop'; w.style.animationDelay = (i*90)+'ms';
    w.appendChild(it.__type==='body' ? bodyCard(it, false, ()=>{}) : soulCard(it, false, ()=>{}));
    list.appendChild(w);
  });
  const btn = document.createElement('button');
  btn.className = 'gp-close'; btn.textContent = 'Close';
  panel.appendChild(h); panel.appendChild(list); panel.appendChild(btn);
  ov.appendChild(panel);
  document.body.appendChild(ov);
  const close = ()=>ov.remove();
  btn.onclick = (e)=>{ e.stopPropagation(); close(); };
  ov.onclick = (e)=>{ if (e.target===ov) close(); };
}

/* skippable gacha opening animation: rune rings spin around an orb tinted by
   the best rarity pulled, then the result cards pop in. Tap anywhere to skip. */
function playGachaAnimation(results, done){
  done = done || (()=>{ gachaResultCards(results); showGachaPopup(results); });
  const ov = document.createElement('div');
  ov.className = 'gacha-anim';
  const best = results.reduce((m,r)=>Math.max(m, r.rarity||0), 0);
  const col = (RARITIES[best]||RARITIES[0]).color;
  ov.innerHTML = `
    <div class="ga-core" style="--ga-col:${col}">
      <div class="ga-ring ga-r1"></div>
      <div class="ga-ring ga-r2"></div>
      <div class="ga-orb"></div>
    </div>
    <div class="ga-text">Summoning</div>
    <button class="ga-skip">Skip \u25B8</button>`;
  document.body.appendChild(ov);
  let closed = false;
  const finish = ()=>{
    if (closed) return; closed = true;
    ov.classList.add('ga-out');
    setTimeout(()=>{ ov.remove(); done(); }, 240);
  };
  ov.querySelector('.ga-skip').onclick = (e)=>{ e.stopPropagation(); finish(); };
  ov.onclick = finish;
  setTimeout(finish, 1500);
}

function buy(what, cost, bias, godChance, weights){
  if (SAVE.gold < cost){ toast('Not enough gold', 'bad'); return; }
  SAVE.gold -= cost;
  const results = [];
  if (what==='soul'){
    const s = genSoul(gachaRarity(bias, godChance, weights)); SAVE.souls.push(s); s.__type='soul'; results.push(s);
  } else if (what==='body'){
    const b = rollBody(gachaRarity(bias, godChance, weights)); SAVE.bodies.push(b); b.__type='body'; results.push(b);
  }
  saveGame(); renderHub();
  if (results.length) playGachaAnimation(results); else gachaResultCards(results);
}

function rollBody(rarIdx){
  const arch = R.pick(BODIES);
  return makeBodyInstance(arch, rarIdx);
}
function makeBodyInstance(arch, rarIdx){
  // elemental attunement: each body is attuned to a handful of elements and can
  // only wield spells whose elements it shares (elementless spells suit all).
  // The count grows with rarity: lame 0-1 … GODLY 6-8.
  const EL_COUNTS = [[0,1],[0,2],[1,2],[1,3],[2,4],[2,4],[3,5],[4,6],[6,8]];
  const [elo, ehi] = EL_COUNTS[clamp(rarIdx,0,8)];
  // the archetype's own spells tilt its affinity — and are ALWAYS included,
  // so a body can wield its own signature actions
  const affin = [];
  for (const sid of (arch.spells||[])){ const d = SPELLS[sid]; for (const e of (d&&d.elements)||[]) if (!affin.includes(e)) affin.push(e); }
  const n = Math.max(R.i(elo, ehi), affin.length);
  const els = [...affin];
  while (els.length < n){ const e = R.pick(ELEMENTS); if (!els.includes(e)) els.push(e); }
  // body effects: rolled here. `only`/`not` affinities filter against body tags,
  // capacity grows with rarity — rare bodies can carry more effects.
  const tags = arch.tags||[];
  const pool = SOUL_TRAITS.filter(t =>
    (!t.only || t.only.every(g=>tags.includes(g))) &&
    (!t.not || !t.not.some(g=>tags.includes(g))));
  const effects = [];
  const capacity = 1 + Math.floor(rarIdx/2);
  for (let i=0;i<capacity;i++){
    if (!R.chance(.35 + rarIdx*.06)) continue;
    const t = R.pick(pool.filter(t=>!effects.includes(t.id)));
    if (t) effects.push(t.id);
  }
  return {
    id: uid(), archetype: arch, rarity: rarIdx,
    elements: els,
    level: 1, xp: 0, extraActions: [], effects,
    equipment: { weapon:null, armor:null, trinket:null },
    dead: false, deepest: 0, kills: 0, soulId: null,
  };
}

function renderTabDescend(){
  const el = document.getElementById('tab-descend');
  const alive = SAVE.bodies.filter(b=>!b.dead);
  const boundIds = new Set(alive.map(b=>b.soulId).filter(Boolean));
  const freeSouls = SAVE.souls.filter(s=>!boundIds.has(s.id));
  el.innerHTML = `
    <p style="color:#9a92b5;font-size:13px;margin-bottom:8px">
      Bind a free soul to a living body, then wake up in the dungeon.
      The Heart of the Dungeon waits at its center — <b>60 rooms deep</b>.
      If your body dies, it is gone forever. Your soul survives with
      <b>${'50% - 10% per prior death'}</b>… maybe.</p>
    <div id="descend-souls"><h3 style="color:#c9a227;margin:8px 0">Choose a soul</h3></div>
    <div id="descend-bodies"><h3 style="color:#c9a227;margin:8px 0">Choose a body</h3></div>
    <div style="margin-top:14px">
      <button id="btn-descend" style="background:#2a2148;border:1px solid #c9a227;color:#ffd;padding:12px 34px;font-size:17px;cursor:pointer;letter-spacing:2px">
        ⚡ WAKE UP IN THE DUNGEON</button>
      <span id="descend-status" style="margin-left:14px;color:#776;font-size:12px"></span>
      <button id="btn-descend-test" style="background:#3a1420;border:1px solid #e8781e;color:#ffd;padding:12px 22px;font-size:14px;cursor:pointer;letter-spacing:2px;margin-left:12px">
        ☠ TEST DESCEND · DIFFICULTY 200</button>
      <div style="margin-top:6px;color:#776;font-size:11px">Test descend: you wake at difficulty 200 · spell drops never roll lame or Ok (rarer spells much more likely) · items never drop below amazing.</div>
    </div>`;
  const ds = el.querySelector('#descend-souls'), db = el.querySelector('#descend-bodies');
  const sh = document.createElement('div'); sh.className='card-list';
  if (!freeSouls.length) ds.insertAdjacentHTML('beforeend','<p style="color:#776;font-size:12px">No free souls. Summon one in the Gacha tab.</p>');
  for (const s of freeSouls) sh.appendChild(soulCard(s, hubSel.soulId===s.id, ()=>{ hubSel.soulId = hubSel.soulId===s.id?null:s.id; renderTabDescend(); }));
  ds.appendChild(sh);
  const bh = document.createElement('div'); bh.className='card-list';
  if (!alive.length) db.insertAdjacentHTML('beforeend','<p style="color:#776;font-size:12px">No living bodies. Summon one in the Gacha tab.</p>');
  for (const b of alive) bh.appendChild(bodyCard(b, hubSel.bodyId===b.id, ()=>{ hubSel.bodyId = hubSel.bodyId===b.id?null:b.id; renderTabDescend(); }));
  db.appendChild(bh);
  el.querySelector('#btn-descend').onclick = ()=>{
    const soul = SAVE.souls.find(s=>s.id===hubSel.soulId);
    const body = SAVE.bodies.find(b=>b.id===hubSel.bodyId && !b.dead);
    if (!soul || !body){ el.querySelector('#descend-status').textContent = 'Select both a soul and a body.'; return; }
    startRun(soul, body);
  };
  el.querySelector('#btn-descend-test').onclick = ()=>{
    const soul = SAVE.souls.find(s=>s.id===hubSel.soulId);
    const body = SAVE.bodies.find(b=>b.id===hubSel.bodyId && !b.dead);
    if (!soul || !body){ el.querySelector('#descend-status').textContent = 'Select both a soul and a body.'; return; }
    startRun(soul, body, { test:true });
  };
}

/* ------------------- HUD ------------------- */
function buildActionSlots(){
  const el = document.getElementById('hud-actions');
  el.innerHTML = '';
  G.slotEls = [];
  G.player.actions.forEach((a,i)=>{
    const d = document.createElement('div');
    d.className = 'slot'+(a.spell?'':' empty');
    if (a.spell){
      const sr = SPELLS[a.spell].rar||0;
      if (sr===8) d.classList.add('prism-border');
      else { d.classList.remove('prism-border'); d.style.borderColor = rarColor(sr); }
    }
    d.innerHTML = `<span class="key">${i+1}</span><canvas width="52" height="52"></canvas><div class="cd" style="height:0"></div><span class="cost"></span>`;
    el.appendChild(d);
    G.slotEls.push(d);
    if (a.spell) drawSpellIcon(d.querySelector('canvas'), SPELLS[a.spell]);
    else d.querySelector('canvas').getContext('2d').clearRect(0,0,52,52);
  });
  refreshSlotCosts();
}
function refreshSlotCosts(){
  G.player.actions.forEach((a,i)=>{
    const d = G.slotEls[i]; if (!d) return;
    const c = d.querySelector('.cost');
    if (a.spell){
      let def = SPELLS[a.spell];
      const ab = actionBoonList(a);
      if (ab.length){
        def = applyActionBoons(def, a);
        attachTip2(d, ()=>spellTipHtml(def,false), ()=>spellTipHtml(def,true));
      } else attachSpellTip(d, def);
      c.textContent = def.cost.mana ? def.cost.mana+'m' : def.cost.endurance+'e';
    } else c.textContent = '';
  });
}
function hashStr(s){ let h = 2166136261; for (let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h>>>0; }
function mulberry32(seed){ let a = seed>>>0; return function(){ a|=0; a = (a + 0x6D2B79F5)|0; let t = Math.imul(a ^ (a>>>15), 1|a); t = (t + Math.imul(t ^ (t>>>7), 61|t)) ^ t; return ((t ^ (t>>>14))>>>0)/4294967296; }; }
function star4(c,x,y,s){ c.beginPath(); c.moveTo(x,y-s); c.quadraticCurveTo(x,y,x+s,y); c.quadraticCurveTo(x,y,x,y+s); c.quadraticCurveTo(x,y,x-s,y); c.quadraticCurveTo(x,y,x,y-s); c.fill(); }
/* ------------------- Spell sigils (SVG) -------------------
   Every spell above lame gets a layered vector sigil, built from components:
   an element motif per element (droplet, flame, swirl, rocks, leaf, skull,
   rift, clock), the spell kind's central glyph, and ornament layers that stack
   with rarity — the rarer the spell, the more components and glow. A few
   keywords from the spell's own description seed extra flourishes (skulls,
   wings, crowns, eyes...), so the design follows the element and the words.
   Each spell's sigil is generated once as an SVG string, rasterised into a
   cached image, and blitted onto the 52x52 icon canvases; the old procedural
   sigil stays as the instant fallback while the raster loads. */
const SPELL_ICON_CACHE = {};
function escXml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function sigilG(attrs, inner){ return `<g ${attrs}>${inner}</g>`; }

/* one motif per element, drawn around (0,0) within ~radius 13 */
const SIGIL_EL = {
  water: c => `<path d="M0,-10 C4.5,-3.5 7,0.5 7,4 a7,7 0 1,1 -14,0 C-7,0.5 -4.5,-3.5 0,-10 Z" fill="${c}"/><path d="M-8.5,8.5 q4.2,3.2 8.5,0 t8.5,0" stroke="${c}" fill="none" stroke-width="1.7" stroke-linecap="round"/><circle cx="-2.2" cy="2.6" r="1.5" fill="#ffffff" opacity=".65"/>`,
  fire: c => `<path d="M0,-11 C3,-6 8,-3.5 8,2.5 A8,8 0 1,1 -8,2.5 C-8,-1 -5,-4 -3.5,-7 C-2,-4 -0.5,-3 0,-11 Z" fill="${c}"/><path d="M0,-3.5 C2,-0.5 3.6,1 3.6,3.4 A3.6,3.6 0 1,1 -3.6,3.4 C-3.6,1 -1.6,-0.8 0,-3.5 Z" fill="#fff" opacity=".5"/>`,
  air: c => `<path d="M-11,-5 q7,-5 13,-1 q5,3 -1,5" stroke="${c}" fill="none" stroke-width="2.2" stroke-linecap="round"/><path d="M-12,1 q9,-3 16,1" stroke="${c}" fill="none" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M-9,7 q6,3 12,0" stroke="${c}" fill="none" stroke-width="1.7" stroke-linecap="round" opacity=".6"/>`,
  earth: c => `<path d="M-9,8 L-5,-3 L0,8 Z" fill="${c}"/><path d="M-2,8 L4,-8 L10,8 Z" fill="${c}" opacity=".8"/><path d="M-5,-3 L-3.4,1 M4,-8 L5.6,-3" stroke="#fff" stroke-width="1" opacity=".5"/>`,
  life: c => `<path d="M0,9 C-9,4 -10,-5 -2,-10 C8,-6 9,4 0,9 Z" fill="${c}"/><path d="M0,8 L0,-8 M0,0 L-4,-4 M0,3 L4,-1" stroke="#0f0c1d" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  death: c => `<path d="M-8,1 a8,8.6 0 1,1 16,0 c0,3.4 -2.2,5 -3.4,5.6 L-4.6,6.6 C-5.8,6 -8,4.4 -8,1 Z" fill="${c}"/><rect x="-4.4" y="6.4" width="8.8" height="3.4" rx="1" fill="${c}"/><circle cx="-3.4" cy="0.4" r="1.9" fill="#0f0c1d"/><circle cx="3.4" cy="0.4" r="1.9" fill="#0f0c1d"/><path d="M-2.2,8.1 v1.6 M0,8.1 v1.6 M2.2,8.1 v1.6" stroke="#0f0c1d" stroke-width="1"/>`,
  void: c => `<path d="M4,-10 a10.5,10.5 0 1,0 0,20 a8.4,8.4 0 1,1 0,-20 Z" fill="${c}"/><circle cx="6.5" cy="-4.5" r="1.5" fill="${c}"/><circle cx="9" cy="2" r="1" fill="${c}" opacity=".7"/><circle cx="3" cy="6.5" r=".8" fill="${c}" opacity=".5"/>`,
  time: c => `<circle cx="0" cy="0" r="9.5" stroke="${c}" stroke-width="2" fill="none"/><path d="M0,0 L0,-6 M0,0 L4.4,2.6" stroke="${c}" stroke-width="1.9" stroke-linecap="round"/><circle cx="0" cy="0" r="1.5" fill="${c}"/><path d="M0,-13.4 l1.8,2.6 h-3.6 Z" fill="${c}"/>`,
};
/* central glyph per spell kind, ~radius 13 around (0,0) */
function sigilKind(k, c, rnd){
  const a = ()=>rnd();
  if (k==='melee'){
    const tilt = (a()-0.5)*0.5;
    return `<g transform="rotate(${(tilt*57).toFixed(1)})"><path d="M-11,13 L11,-11" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><path d="M-8,6 L4,16" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/><circle cx="12.4" cy="-12.4" r="1.6" fill="#fff" opacity=".9"/></g>`;
  }
  if (k==='projectile'||k==='drain'){
    const ang = a()*6.283, dx = Math.cos(ang), dy = Math.sin(ang);
    return `<circle cx="2" cy="-2" r="6.5" fill="${c}"/><path d="M${(2-dx*4).toFixed(1)},${(-2-dy*4).toFixed(1)} L${(2-dx*17).toFixed(1)},${(-2-dy*17).toFixed(1)}" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><circle cx="0" cy="-4" r="1.8" fill="#fff" opacity=".7"/>`;
  }
  if (k==='nova'){
    let s = '';
    for (let i=1;i<=3;i++) s += `<circle cx="0" cy="0" r="${i*4.5}" fill="none" stroke="${c}" stroke-width="1.8" opacity="${(1/i).toFixed(2)}"/>`;
    const n = 3+Math.floor(a()*3), off = a()*6.283;
    for (let i=0;i<n;i++){ const t = off+i*6.283/n;
      s += `<path d="M${(Math.cos(t)*6).toFixed(1)},${(Math.sin(t)*6).toFixed(1)} L${(Math.cos(t)*13).toFixed(1)},${(Math.sin(t)*13).toFixed(1)}" stroke="${c}" stroke-width="2"/>`; }
    return s;
  }
  if (k==='heal') return `<path d="M-3,-13 h6 v10 h10 v6 h-10 v10 h-6 v-10 h-10 v-6 h10 Z" fill="${c}"/>`;
  if (k==='buff') return `<path d="M0,-13 L9,0 L0,13 L-9,0 Z" fill="${c}"/><rect x="-1.5" y="-7" width="3" height="14" fill="#171329"/>`;
  if (k==='dash'||k==='blink'||k==='blinkstorm'){
    let s = `<path d="M-12,-9 L-1,0 L-12,9" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-4,-9 L7,0 L-4,9" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (k!=='dash'){ const a0 = a()*6.283;
      for (let i=0;i<3;i++) s += `<circle cx="${(Math.cos(a0)*(13+i*3.4)).toFixed(1)}" cy="${(Math.sin(a0)*(13+i*3.4)).toFixed(1)}" r="2" fill="${c}" opacity="${(1-i*.28).toFixed(2)}"/>`; }
    return s;
  }
  if (k==='summon'){
    let s = `<circle cx="-3" cy="3" r="7.5" fill="${c}"/>`;
    const n = 2+Math.floor(a()*3), off = a()*6.283;
    for (let i=0;i<n;i++){ const t = off+i*6.283/n, r = 12+a()*3;
      s += `<circle cx="${(Math.cos(t)*r).toFixed(1)}" cy="${(Math.sin(t)*r).toFixed(1)}" r="2.6" fill="${c}"/>`; }
    return s;
  }
  if (k==='cloud'){
    let s = '';
    const n = 3+Math.floor(a()*2);
    for (let i=0;i<n;i++){ const t = a()*6.283, r = a()*7;
      s += `<circle cx="${(Math.cos(t)*r).toFixed(1)}" cy="${(Math.sin(t)*r-2).toFixed(1)}" r="${(6.5-i).toFixed(1)}" fill="${c}"/>`; }
    return s;
  }
  if (k==='strike') return `<circle cx="0" cy="9" r="8" stroke="${c}" stroke-width="2" fill="none"/><path d="M2,-14 L-6,-3 L0,-3 L-5,7 L6,-6 L0,-6 Z" fill="${c}"/>`;
  if (k==='wall'){
    let s = ''; const n = 3+Math.floor(a()*3), w = 30/n;
    for (let i=0;i<n;i++) s += `<rect x="${(-15+i*w).toFixed(1)}" y="${-12+(i%2)*5}" width="${(w-1.5).toFixed(1)}" height="12" fill="${c}"/>`;
    return s;
  }
  if (k==='leap') return `<path d="M-13,7 A13,13 0 0,1 13,7" stroke="${c}" stroke-width="2.4" fill="none"/><path d="M13,-5 L4,-9 L9,-1 Z" fill="${c}"/><rect x="-16" y="11" width="9" height="4" fill="${c}"/>`;
  if (k==='chain'){
    let s = '', x = -14, y = -10+a()*4;
    s += `<path d="M${x},${y.toFixed(1)}`;
    const n = 3+Math.floor(a()*2);
    for (let i=0;i<n;i++){ x += 26/n; y = (i%2?-6:6)+(a()-0.5)*5; s += ` L${x.toFixed(1)},${y.toFixed(1)}`; }
    s += `" stroke="${c}" stroke-width="2.2" fill="none" stroke-linejoin="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${c}"/>`;
    return s;
  }
  if (k==='orbit'){
    let s = `<circle cx="0" cy="0" r="11" stroke="${c}" stroke-width="2" fill="none"/>`;
    const n = 3+Math.floor(a()*4), off = a()*6.283;
    for (let i=0;i<n;i++){ const t = off+i*6.283/n;
      s += `<circle cx="${(Math.cos(t)*11).toFixed(1)}" cy="${(Math.sin(t)*11).toFixed(1)}" r="3.2" fill="${c}"/>`; }
    return s;
  }
  if (k==='mine'){
    let s = `<circle cx="0" cy="2" r="8.5" fill="${c}"/>`;
    const n = 4+Math.floor(a()*3), off = a()*6.283;
    for (let i=0;i<n;i++){ const t = off+i*6.283/n;
      s += `<path d="M${(Math.cos(t)*8).toFixed(1)},${(2+Math.sin(t)*8).toFixed(1)} L${(Math.cos(t)*15).toFixed(1)},${(2+Math.sin(t)*15).toFixed(1)}" stroke="${c}" stroke-width="2"/>`; }
    return s;
  }
  if (k==='antimat'){
    let s = '';
    for (let i=0;i<2;i++){ const r = 8+i*4.5;
      s += `<circle cx="0" cy="0" r="${r}" stroke="${c}" stroke-width="1.2" fill="none" stroke-dasharray="${3+i} ${2+i}" opacity="${(.8-i*.25).toFixed(2)}" transform="rotate(${Math.floor(a()*60)})"/>`; }
    const n = 4+Math.floor(a()*3);
    for (let i=0;i<n;i++){
      const t = a()*6.283; let x = Math.cos(t)*4, y = Math.sin(t)*4, d = `M${x.toFixed(1)},${y.toFixed(1)}`;
      for (let s2=0;s2<3;s2++){ x += Math.cos(t+((s2%2)?1:-1)*.8)*4.5; y += Math.sin(t+((s2%2)?1:-1)*.8)*4.5; d += ` L${x.toFixed(1)},${y.toFixed(1)}`; }
      s += `<path d="${d}" stroke="${c}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    }
    s += `<circle cx="0" cy="0" r="4.2" fill="#0a0812" stroke="${c}" stroke-width="1.4"/><circle cx="1.2" cy="-1.2" r="1.1" fill="#fff"/>`;
    return s;
  }
  if (k==='judgment'){
    let s = `<circle cx="0" cy="-12" r="3.4" fill="${c}"/>`;
    const n = 5+Math.floor(a()*3);
    for (let i=0;i<n;i++){
      const t = Math.PI*(.15+.7*i/(n-1)), x1 = Math.cos(t)*5.5, y1 = -10+Math.sin(t)*3.5, x2 = Math.cos(t)*15, y2 = -10+Math.sin(t)*15;
      s += `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}" stroke="${c}" stroke-width="2" stroke-linecap="round"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="2.2" fill="${c}"/>`;
    }
    return s;
  }
  return `<circle cx="0" cy="0" r="10" stroke="${c}" stroke-width="2" fill="none"/>`;
}
/* extra flourishes keyed to words in the spell's description */
const SIGIL_FLOURISH = [
  [/skull|bone|dead|death|grave|reaper|necro/, c=>`<circle cx="0" cy="-1" r="4" fill="${c}"/><rect x="-2.4" y="2.6" width="4.8" height="2.4" rx="1" fill="${c}"/><circle cx="-1.4" cy="-1.4" r="1" fill="#171329"/><circle cx="1.4" cy="-1.4" r="1" fill="#171329"/>`],
  [/dragon|wyrm|drake/, c=>`<path d="M-5,3 C-3,-3 1,-6 6,-6 M-1,-6 L6,-6 L4,-1" stroke="${c}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`],
  [/wing|angel|choir|feather/, c=>`<path d="M0,2 C-3,-4 -8,-6 -12,-5 C-9,-2 -8,1 -4,3 Z" fill="${c}" opacity=".85"/><path d="M0,2 C3,-4 8,-6 12,-5 C9,-2 8,1 4,3 Z" fill="${c}" opacity=".85"/>`],
  [/crown|king|queen|rule|reign|royal/, c=>`<path d="M-6,3 L-6,-3 L-3,0 L0,-4 L3,0 L6,-3 L6,3 Z" fill="${c}"/>`],
  [/eye|gaze|watch|sees|sight/, c=>`<path d="M-5,0 Q0,-4 5,0 Q0,4 -5,0 Z" fill="${c}"/><circle cx="0" cy="0" r="1.5" fill="#171329"/>`],
  [/storm|thunder|lightning|bolt/, c=>`<path d="M1,-5 L-3,0 L0,0 L-1,5 L3,-1 L0,-1 Z" fill="${c}"/>`],
  [/moon|night|eclipse|dusk/, c=>`<path d="M2,-4.5 a4.6,4.6 0 1,0 0,9 a3.7,3.7 0 1,1 0,-9 Z" fill="${c}"/>`],
  [/sun|dawn|noon|flare|radiant/, c=>{ let s=''; for (let i=0;i<8;i++){ const t=i*0.785; s+=`<path d="M${(Math.cos(t)*3).toFixed(1)},${(Math.sin(t)*3).toFixed(1)} L${(Math.cos(t)*5.5).toFixed(1)},${(Math.sin(t)*5.5).toFixed(1)}" stroke="${c}" stroke-width="1.4"/>`; } return s+`<circle cx="0" cy="0" r="2" fill="${c}"/>`; }],
  [/blood|crimson| Gore |gore/, c=>`<path d="M0,-4 C2.2,-1 3,0.8 3,2.2 a3,3 0 1,1 -6,0 C-3,0.8 -2.2,-1 0,-4 Z" fill="${c}"/>`],
  [/ice|frost|glacier|winter|snow|freeze|chill/, c=>{ let s=''; for (let i=0;i<3;i++){ const t=i*1.047; s+=`<path d="M${(Math.cos(t)*5).toFixed(1)},${(Math.sin(t)*5).toFixed(1)} L${(-Math.cos(t)*5).toFixed(1)},${(-Math.sin(t)*5).toFixed(1)}" stroke="${c}" stroke-width="1.5"/>`; } return s; }],
  [/root|thorn|vine|bramble|brlour|briar/, c=>`<path d="M-5,4 C-2,1 2,0 5,-4 M1,-0.5 L3,-3 M-2,1.5 L-4,0" stroke="${c}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`],
  [/chain|prison|cage|shackle/, c=>`<circle cx="-2.6" cy="0" r="2.4" stroke="${c}" stroke-width="1.4" fill="none"/><circle cx="2.6" cy="0" r="2.4" stroke="${c}" stroke-width="1.4" fill="none"/>`],
  [/serpent|snake|wyrm tail|coiled/, c=>`<path d="M-5,3 C-1,-4 1,4 5,-3" stroke="${c}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`],
  [/star|astral|cosmic|void|heaven/, c=>`<path d="M0,-4.5 L1.2,-1.2 L4.5,0 L1.2,1.2 L0,4.5 L-1.2,1.2 L-4.5,0 L-1.2,-1.2 Z" fill="${c}"/>`],
];
function sigilFlourishes(desc, c, rnd){
  if (!desc) return '';
  const low = ' '+desc.toLowerCase()+' ';
  let out = '', spots = [[-16.5,-14],[16.5,-12],[-15,13],[15.5,14]];
  let si = Math.floor(rnd()*spots.length);
  for (const [re, draw] of SIGIL_FLOURISH){
    if (out.split('<g').length > 3) break;
    if (re.test(low)){ const [x,y] = spots[si%spots.length]; si++;
      out += sigilG(`transform="translate(${x},${y}) scale(.85)" opacity=".9"`, draw(c)); }
  }
  return out;
}
/* rarity ornament layers — the visual language of power, stacked */
function sigilOrnaments(rar, col, rnd){
  let s = '';
  if (rar>=2){
    const n = 1+Math.min(3, rar-1), off = rnd()*6.283;
    for (let i=0;i<n;i++){ const t = off+i*6.283/n, x = Math.cos(t)*17.5, y = Math.sin(t)*17.5;
      s += `<path d="M${x.toFixed(1)},${(y-2.6).toFixed(1)} L${(x+2.6).toFixed(1)},${y.toFixed(1)} L${x.toFixed(1)},${(y+2.6).toFixed(1)} L${(x-2.6).toFixed(1)},${y.toFixed(1)} Z" fill="${col}"/>`; }
  }
  if (rar>=3){
    const n = 2+Math.floor(rnd()*2);
    for (let i=0;i<n;i++){ const t = rnd()*6.283, r = 8+rnd()*4;
      s += `<path transform="translate(${(Math.cos(t)*r).toFixed(1)},${(Math.sin(t)*r).toFixed(1)})" d="M0,-2.2 L0.7,-0.7 L2.2,0 L0.7,0.7 L0,2.2 L-0.7,0.7 L-2.2,0 L-0.7,-0.7 Z" fill="${col}" opacity=".85"/>`; }
  }
  if (rar>=4) s += `<circle cx="0" cy="0" r="19" stroke="${col}" stroke-width="1.2" fill="none" opacity=".45"/>`;
  if (rar>=5){
    const a0 = rnd()*6.283;
    s += `<path d="M${(Math.cos(a0)*21).toFixed(1)},${(Math.sin(a0)*21).toFixed(1)} A21,21 0 0,1 ${(Math.cos(a0+1.2)*21).toFixed(1)},${(Math.sin(a0+1.2)*21).toFixed(1)}" stroke="${col}" stroke-width="1.6" fill="none" opacity=".7"/>`;
    s += `<path d="M${(Math.cos(a0+Math.PI)*21).toFixed(1)},${(Math.sin(a0+Math.PI)*21).toFixed(1)} A21,21 0 0,1 ${(Math.cos(a0+Math.PI+1.2)*21).toFixed(1)},${(Math.sin(a0+Math.PI+1.2)*21).toFixed(1)}" stroke="${col}" stroke-width="1.6" fill="none" opacity=".7"/>`;
  }
  if (rar>=6){
    const off = rnd()*Math.PI;
    let spokes = '';
    for (let i=0;i<6;i++){ const t = off+i*Math.PI/3;
      spokes += `M${(Math.cos(t)*15).toFixed(1)},${(Math.sin(t)*15).toFixed(1)} L${(Math.cos(t)*22).toFixed(1)},${(Math.sin(t)*22).toFixed(1)} `; }
    s += `<path d="${spokes}" stroke="${col}" stroke-width="1.4" opacity=".55"/>`;
  }
  if (rar>=7){
    s += `<circle cx="0" cy="0" r="22.8" stroke="${col}" stroke-width="1.3" fill="none" opacity=".6" stroke-dasharray="3,3"/>`;
    for (const [cx,cy] of [[-18,-16],[18,-16],[-18,15],[18,15]])
      s += `<path transform="translate(${cx},${cy})" d="M0,-2.6 L0.8,-0.8 L2.6,0 L0.8,0.8 L0,2.6 L-0.8,0.8 L-2.6,0 L-0.8,-0.8 Z" fill="${col}" opacity=".8"/>`;
  }
  if (rar>=8){
    s += `<circle cx="0" cy="0" r="10" stroke="${col}" stroke-width="1" fill="none" opacity=".5"/>`;
    const off = rnd()*6.283;
    for (let i=0;i<4;i++){ const t = off+i*Math.PI/2, x = Math.cos(t)*14, y = Math.sin(t)*14;
      s += `<path transform="translate(${x.toFixed(1)},${y.toFixed(1)})" d="M0,-3.2 L1,-1 L3.2,0 L1,1 L0,3.2 L-1,1 L-3.2,0 L-1,-1 Z" fill="${col}"/>`; }
    for (let i=0;i<6;i++){ const t = rnd()*6.283, r = 6+rnd()*14;
      s += `<circle cx="${(Math.cos(t)*r).toFixed(1)}" cy="${(Math.sin(t)*r).toFixed(1)}" r="1.2" fill="${col}" opacity=".55"/>`; }
  }
  return s;
}
function spellIconSvg(def){
  const rnd = mulberry32(hashStr(def.id||def.name||'spell'));
  const rar = clamp(def.rar||0,0,8), col = def.color||'#d8d2c4';
  const rarCol = RARITIES[rar].color, els = def.elements||[];
  const tilt = ((rnd()-0.5)*0.5*57).toFixed(1), sc = (0.9+rnd()*0.25).toFixed(3);
  let inner = '';
  for (let i=0;i<els.length && i<2;i++){
    const m = SIGIL_EL[els[i]]; if (!m) continue;
    const pos = els.length===1 ? 'translate(26,23)' : (i===0 ? 'translate(19,16) scale(.72)' : 'translate(33,30) scale(.72)');
    inner += sigilG(`transform="${pos}" opacity="${els.length===1?'.34':'.5'}"`, m(col));
  }
  const glow = rar>=4 ? ' filter="url(#sglow)"' : '';
  inner += sigilG(`transform="translate(26,23) rotate(${tilt}) scale(${sc})"${glow}`, sigilKind(def.kind, col, rnd));
  inner += sigilG(`transform="translate(26,23)"`, sigilOrnaments(rar, col, rnd));
  inner += sigilFlourishes(def.desc, rarCol, rnd);
  const bg1 = rar>=6 ? '#241b3f' : '#171329';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 52 52">`
    +`<defs><radialGradient id="sbg" cx="50%" cy="42%" r="75%">`
    +`<stop offset="0%" stop-color="${rar>=4?rarCol:'#2a2344'}" stop-opacity="${rar>=4?'.28':'.5'}"/>`
    +`<stop offset="100%" stop-color="${bg1}"/></radialGradient>`
    +`<filter id="sglow" x="-40%" y="-40%" width="180%" height="180%">`
    +`<feGaussianBlur stdDeviation="${rar>=7?2:1.4}" result="b"/>`
    +`<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    +`<rect width="52" height="52" fill="url(#sbg)"/>`
    +`<rect x="1" y="1" width="50" height="50" fill="none" stroke="${rarCol}" stroke-opacity="${rar>=4?'.8':'.4'}" stroke-width="${rar>=4?1.6:1}"/>`
    + inner
    +`<text x="26" y="49" font-family="sans-serif" font-size="9" fill="#fff" text-anchor="middle">${escXml(def.name.slice(0,7).toUpperCase())}</text>`
    +`</svg>`;
}
/* build (once) and rasterise a spell's sigil; cached by spell id */
function spellIconAsset(def){
  const id = def.id || def.name || 'spell';
  let e = SPELL_ICON_CACHE[id];
  if (!e){
    e = SPELL_ICON_CACHE[id] = { img:null };
    const img = new Image();
    img.onload = ()=>{ e.img = img; };
    img.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(spellIconSvg(def));
  }
  return e;
}
function preloadSpellIcons(){ for (const id in SPELLS) spellIconAsset(SPELLS[id]); }
function drawSpellIcon(cv, def){
  const c = cv.getContext('2d');
  c.clearRect(0,0,52,52);
  const e = spellIconAsset(def);
  if (e.img){ c.drawImage(e.img, 0, 0, 52, 52); return; }
  drawSpellIconFallback(c, def);
}

/* instant procedural fallback while a spell's SVG raster loads */
function drawSpellIconFallback(c, def){
  const rnd = mulberry32(hashStr(def.id || def.name || 'spell'));
  const rar = def.rar||0, k = def.kind;
  c.clearRect(0,0,52,52);
  c.fillStyle = '#171329'; c.fillRect(0,0,52,52);
  c.save();
  c.strokeStyle = def.color; c.fillStyle = def.color; c.lineWidth = 2;
  if (rar>=4){ c.shadowColor = def.color; c.shadowBlur = 9; }
  // seeded jitter: every spell's sigil is tilted, scaled and detailed by its id
  c.translate(26,23);
  c.rotate((rnd()-0.5)*0.5);
  const sc = 0.9 + rnd()*0.25;
  c.scale(sc,sc);
  if (k==='melee'){
    const a = (rnd()-0.5)*0.5;
    c.beginPath(); c.moveTo(-11,13); c.lineTo(11*Math.cos(a-1.05), 13*Math.sin(a-1.05)-2); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.moveTo(-8,6); c.lineTo(8,12); c.stroke(); c.lineWidth = 2;
  } else if (k==='projectile'){
    const a = rnd()*Math.PI*2, dx = Math.cos(a), dy = Math.sin(a);
    c.beginPath(); c.arc(2,-2,6.5,0,7); c.fill();
    c.beginPath(); c.moveTo(2-dx*4,-2-dy*4); c.lineTo(2-dx*17,-2-dy*17); c.stroke();
  } else if (k==='nova'){
    for (let i=1;i<=3;i++){ c.globalAlpha = 1/i; c.beginPath(); c.arc(0,0,i*4.5,0,7); c.stroke(); }
    c.globalAlpha = 1;
    const n = 3 + Math.floor(rnd()*3), off = rnd()*Math.PI;
    for (let i=0;i<n;i++){ const a = off + i*Math.PI*2/n;
      c.beginPath(); c.moveTo(Math.cos(a)*6, Math.sin(a)*6); c.lineTo(Math.cos(a)*13, Math.sin(a)*13); c.stroke(); }
  } else if (k==='heal'){
    c.fillRect(-3,-13,6,26); c.fillRect(-13,-3,26,6);
  } else if (k==='buff'){
    c.beginPath(); c.moveTo(0,-13); c.lineTo(9,0); c.lineTo(0,13); c.lineTo(-9,0); c.fill();
    c.fillStyle = '#171329'; c.fillRect(-1.5,-7,3,14); c.fillStyle = def.color;
  } else if (k==='dash' || k==='blink' || k==='blinkstorm'){
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(-12,-9); c.lineTo(-1,0); c.lineTo(-12,9); c.stroke();
    c.beginPath(); c.moveTo(-4,-9); c.lineTo(7,0); c.lineTo(-4,9); c.stroke();
    c.lineWidth = 2;
    if (k!=='dash'){ const a = rnd()*Math.PI*2;
      for (let i=0;i<3;i++){ c.globalAlpha = 1 - i*0.28;
        c.beginPath(); c.arc(Math.cos(a)*(13+i*3.4), Math.sin(a)*(13+i*3.4), 2, 0, 7); c.fill(); }
      c.globalAlpha = 1; }
  } else if (k==='summon'){
    c.beginPath(); c.arc(-3,3,7.5,0,7); c.fill();
    const n = 2 + Math.floor(rnd()*3), off = rnd()*Math.PI;
    for (let i=0;i<n;i++){ const a = off + i*Math.PI*2/n, r = 12 + rnd()*3;
      c.beginPath(); c.arc(Math.cos(a)*r, Math.sin(a)*r, 2.6, 0, 7); c.fill(); }
  } else if (k==='cloud' || k==='drain'){
    const n = 3 + Math.floor(rnd()*2);
    for (let i=0;i<n;i++){ const a = rnd()*Math.PI*2, r = rnd()*7;
      c.beginPath(); c.arc(Math.cos(a)*r, Math.sin(a)*r - 2, 6.5 - i, 0, 7); c.fill(); }
    if (k==='drain'){ c.beginPath(); c.moveTo(0,6); c.lineTo(0,14); c.stroke(); }
  } else if (k==='strike'){
    c.beginPath(); c.arc(0,9,8,0,7); c.stroke();
    c.beginPath(); c.moveTo(2,-14); c.lineTo(-6,-3); c.lineTo(0,-3); c.lineTo(-5,7); c.lineTo(6,-6); c.lineTo(0,-6); c.closePath(); c.fill();
  } else if (k==='wall'){
    const n = 3 + Math.floor(rnd()*3), w = 30/n;
    for (let i=0;i<n;i++){ c.fillRect(-15 + i*w, -12 + (i%2)*5, w - 1.5, 12); }
  } else if (k==='leap'){
    c.beginPath(); c.arc(0,7,13,Math.PI,0); c.stroke();
    c.beginPath(); c.moveTo(13,-5); c.lineTo(4,-9); c.lineTo(9,-1); c.closePath(); c.fill();
    c.fillRect(-16,11,9,4);
  } else if (k==='chain'){
    const n = 3 + Math.floor(rnd()*2);
    let x = -14, y = -10 + rnd()*4;
    c.beginPath(); c.moveTo(x,y);
    for (let i=0;i<n;i++){ x += 26/n; y = (i%2 ? -6 : 6) + (rnd()-0.5)*5; c.lineTo(x,y); }
    c.stroke();
    c.beginPath(); c.arc(x,y,4.5,0,7); c.fill();
  } else if (k==='orbit'){
    c.beginPath(); c.arc(0,0,11,0,7); c.stroke();
    const n = 3 + Math.floor(rnd()*4), off = rnd()*Math.PI;
    for (let i=0;i<n;i++){ const a = off + i*Math.PI*2/n;
      c.beginPath(); c.arc(Math.cos(a)*11, Math.sin(a)*11, 3.2, 0, 7); c.fill(); }
  } else if (k==='mine'){
    c.beginPath(); c.arc(0,2,8.5,0,7); c.fill();
    const n = 4 + Math.floor(rnd()*3), off = rnd()*Math.PI;
    for (let i=0;i<n;i++){ const a = off + i*Math.PI*2/n;
      c.beginPath(); c.moveTo(Math.cos(a)*8, 2+Math.sin(a)*8); c.lineTo(Math.cos(a)*15, 2+Math.sin(a)*15); c.stroke(); }
  } else if (k==='antimat'){
    c.lineWidth = 1.2;
    for (let i=0;i<2;i++){ c.globalAlpha = .8-i*.3; c.beginPath(); c.arc(0,0,8+i*4.5,0,7); c.stroke(); }
    c.globalAlpha = 1;
    for (let i=0;i<5;i++){ const t = rnd()*6.283; let x = Math.cos(t)*4, y = Math.sin(t)*4;
      c.beginPath(); c.moveTo(x,y);
      for (let s2=0;s2<3;s2++){ x += Math.cos(t+((s2%2)?1:-1)*.8)*4.5; y += Math.sin(t+((s2%2)?1:-1)*.8)*4.5; c.lineTo(x,y); }
      c.stroke(); }
    c.fillStyle = '#0a0812'; c.beginPath(); c.arc(0,0,4.2,0,7); c.fill();
    c.strokeStyle = def.color; c.beginPath(); c.arc(0,0,4.2,0,7); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(1.2,-1.2,1.1,0,7); c.fill();
  } else if (k==='judgment'){
    c.beginPath(); c.arc(0,-11,3.4,0,7); c.fill();
    c.lineWidth = 2;
    for (let i=0;i<6;i++){ const a = Math.PI*(.15+.7*i/5);
      c.beginPath(); c.moveTo(Math.cos(a)*5.5, -11+Math.sin(a)*3.5); c.lineTo(Math.cos(a)*15, -11+Math.sin(a)*15); c.stroke(); }
  } else {
    c.beginPath(); c.arc(0,0,10,0,7); c.stroke();
  }
  // ---- rarity layers: the rarer the spell, the more ornate the sigil ----
  if (rar>=2){
    const n = 1 + Math.min(3, rar-1), off = rnd()*Math.PI*2;
    for (let i=0;i<n;i++){ const a = off + i*Math.PI*2/n, x = Math.cos(a)*17.5, y = Math.sin(a)*17.5;
      c.beginPath(); c.moveTo(x,y-2.6); c.lineTo(x+2.6,y); c.lineTo(x,y+2.6); c.lineTo(x-2.6,y); c.fill(); }
  }
  if (rar>=3){
    const n = 2 + Math.floor(rnd()*2);
    for (let i=0;i<n;i++){ const a = rnd()*Math.PI*2, r = 8 + rnd()*4;
      c.globalAlpha = .85; star4(c, Math.cos(a)*r, Math.sin(a)*r, 2.2); c.globalAlpha = 1; }
  }
  if (rar>=4){ c.globalAlpha = .45; c.beginPath(); c.arc(0,0,19,0,7); c.stroke(); c.globalAlpha = 1; }
  if (rar>=5){
    const a0 = rnd()*Math.PI*2;
    c.globalAlpha = .7;
    c.beginPath(); c.arc(0,0,21,a0,a0+1.2); c.stroke();
    c.beginPath(); c.arc(0,0,21,a0+Math.PI,a0+Math.PI+1.2); c.stroke();
    c.globalAlpha = 1;
  }
  if (rar>=6){
    c.globalAlpha = .55;
    const off = rnd()*Math.PI;
    for (let i=0;i<6;i++){ const a = off + i*Math.PI/3;
      c.beginPath(); c.moveTo(Math.cos(a)*15, Math.sin(a)*15); c.lineTo(Math.cos(a)*22, Math.sin(a)*22); c.stroke(); }
    c.globalAlpha = 1;
  }
  if (rar>=7){
    c.globalAlpha = .6; c.setLineDash([3,3]); c.beginPath(); c.arc(0,0,22.8,0,7); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    for (const [cx,cy] of [[-18,-16],[18,-16],[-18,15],[18,15]]){ c.globalAlpha = .8; star4(c,cx,cy,2.6); c.globalAlpha = 1; }
  }
  if (rar>=8){
    c.globalAlpha = .5; c.beginPath(); c.arc(0,0,10,0,7); c.stroke(); c.globalAlpha = 1;
    const off = rnd()*Math.PI*2;
    for (let i=0;i<4;i++){ const a = off + i*Math.PI/2; star4(c, Math.cos(a)*14, Math.sin(a)*14, 3.2); }
    c.globalAlpha = .55;
    for (let i=0;i<6;i++){ const a = rnd()*Math.PI*2, r = 6 + rnd()*14;
      c.beginPath(); c.arc(Math.cos(a)*r, Math.sin(a)*r, 1.2, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
  c.restore();
  c.fillStyle = '#fff'; c.font = '9px sans-serif'; c.textAlign = 'center';
  c.fillText(def.name.slice(0,7).toUpperCase(), 26, 50);
}

function drawPortrait(){
  const cv = document.getElementById('portrait-cv');
  const c = cv.getContext('2d');
  c.clearRect(0,0,52,52);
  drawCharacter(c, 26, 36, 13*(1 + (G.player.body.rarity||0)*0.022), charLook(G.player.body.archetype), -0.4, 0, { time:0, aura: G.player.soul ? rarColor(G.player.soul.rarity) : null, rar: G.player.body.rarity||0, tags: G.player.body.archetype.tags||[] });
  document.getElementById('portrait-name').textContent = G.player.body.archetype.name;
  document.getElementById('portrait-level').textContent = 'Lvl '+G.player.level;
}

function updateHUD(){
  const p = G.player;
  document.getElementById('portrait-level').textContent = 'Lvl '+p.level;
  document.getElementById('bar-hp').style.width = clamp(p.hp/p.stats.hp*100,0,100)+'%';
  document.getElementById('txt-hp').textContent = `HP ${Math.ceil(p.hp)}/${Math.round(p.stats.hp)}`;
  document.getElementById('bar-mana').style.width = clamp(p.mana/Math.max(1,p.stats.mana)*100,0,100)+'%';
  document.getElementById('txt-mana').textContent = `MP ${Math.floor(p.mana)}/${Math.round(p.stats.mana)}`;
  document.getElementById('bar-end').style.width = clamp(p.endurance/Math.max(1,p.stats.endurance)*100,0,100)+'%';
  document.getElementById('txt-end').textContent = `EN ${Math.floor(p.endurance)}`;
  document.getElementById('bar-xp').style.width = clamp(p.xp/xpNext(p.level)*100,0,100)+'%';
  document.getElementById('txt-xp').textContent = `Lvl ${p.level}`;
  const bf = Object.entries(p.buffs).map(([k,b])=>k+' '+Math.ceil(b.t)+'s').join(' · ');
  document.getElementById('hud-buffs').textContent = bf;
  const tier = diffTierFor(G.diffScore);
  document.getElementById('hud-room').textContent = FLOORS[G.floor-1].name + ' · ' + ROOM_LABEL[G.room.type] + (G.room.depth>0?` · depth ${G.room.depth}`:'') + ((G.floorRoll||0)>0 ? ` · 🎲 ${Math.min(G.floorCleared||0,G.floorRoll)}/${G.floorRoll}` : '') + ` · ☠ ${G.diffScore||0} (T${tier})`;
  document.getElementById('hud-gold').textContent = 'Gold '+G.gold;
  document.getElementById('hud-potions').textContent = `Q ${G.potions.heal||0} hp · E ${G.potions.mana||0} mp`;
  const wv = document.getElementById('hud-wave');
  if (wv){
    const rw = G.room;
    const show = rw && rw.state==='fighting' && rw.pendingWaves && rw.pendingWaves.length;
    wv.classList.toggle('hidden', !show);
    if (show){
      wv.textContent = '⚔ WAVE '+(rw.waveNum||1)+'/'+rw.waveTotal+' · next in '+Math.ceil(Math.max(0, rw.nextWaveT||0))+'s';
      wv.classList.toggle('urgent', (rw.nextWaveT||0) <= 3);
    }
  }
  const he = document.getElementById('hud-elite');
  if (he){
    const showE = G.room && G.room.type===RoomType.ELITE && G.room.state==='fighting';
    he.classList.toggle('hidden', !showE);
    if (showE) he.textContent = '⚔ ELITE ROOM · budget doubles';
  }
  const hr = document.getElementById('hud-revive');
  if (hr){
    let revMsg = '';
    if (p.downed) revMsg = '☠ YOU ARE DOWN — reviving in '+Math.max(0, Math.ceil(p.reviveT||0))+'s';
    else if (Net.mode==='host'){
      for (const id in Net.guests){
        const g = Net.guests[id];
        if (g.dead) revMsg = '☠ ALLY DOWN'+(g.reviveT ? ' — reviving in '+Math.ceil(g.reviveT)+'s' : '');
      }
    }
    else if (Net.mode==='guest' && Net.remotePlayer && Net.remotePlayer.dead){
      revMsg = '☠ ALLY DOWN'+(Net.remotePlayer.rev ? ' — reviving in '+Math.ceil(Net.remotePlayer.rev)+'s' : '');
    }
    hr.classList.toggle('hidden', !revMsg);
    hr.textContent = revMsg;
  }
  // cooldowns
  G.player.actions.forEach((a,i)=>{
    const d = G.slotEls[i]; if (!d) return;
    const def = a.spell ? SPELLS[a.spell] : null;
    const cdEl = d.querySelector('.cd');
    if (def && a.cd>0) cdEl.style.height = clamp(a.cd/def.cd*100,0,100)+'%';
    else cdEl.style.height = '0';
  });
  if (G.inspected) updateInspect();
  drawMinimap(document.getElementById('minimap').getContext('2d'), G.room);
  updateMinionPanel();
}

/* ------------------- Enemy inspector ------------------- */
const BEHAVIOR_LABEL = { chase:'melee brawler', shooter:'ranged caster', zigzag:'erratic diver', boss:'???' };
function closeInspect(){
  G.inspected = null;
  document.getElementById('inspect').classList.add('hidden');
}
function showInspect(m){
  const el = document.getElementById('inspect');
  // the × lives outside the refreshed body so it survives per-frame updates
  el.innerHTML = `<button class="inspect-close" title="close">×</button><div id="inspect-body"></div>`;
  el.querySelector('.inspect-close').onclick = closeInspect;
  el.classList.remove('hidden');
  updateInspect();
}
function updateInspect(){
  const m = G.inspected;
  if (!m || !G.mobs.includes(m)){ closeInspect(); return; }
  const body = document.getElementById('inspect-body');
  if (!body) return;
  const mr = (m.rar||0) > 0 ? rarNameHtml(m.rar, '<span class="tag" style="border-color:'+rarColor(m.rar)+';color:'+rarColor(m.rar)+'">'+RARITIES[m.rar].name.toUpperCase()+'</span> ') : '';
  body.innerHTML = `${m.elite?'<span class="tag">ELITE</span> ':''}${mr}<h4>${m.name}</h4>
    <div class="bar hp"><div style="width:${clamp(m.hp/m.maxHp*100,0,100)}%"></div><span>${Math.max(0,Math.ceil(m.hp))}/${Math.round(m.maxHp)}</span></div>
    <table>
      <tr><td>Damage</td><td>${Math.round(m.dmg)} (${m.magic?'magic':'physical'})</td></tr>
      <tr><td>Armor</td><td>${Math.round(m.armor)}</td></tr>
      <tr><td>Magic armor</td><td>${Math.round(m.marmor)}</td></tr>
      <tr><td>Speed</td><td>${Math.round(m.speed)}</td></tr>
      <tr><td>Behavior</td><td>${BEHAVIOR_LABEL[m.behavior]||m.behavior}</td></tr>
      ${m.resist?`<tr><td>Resists</td><td>${[m.resist.phys?'phys '+Math.round(m.resist.phys*100)+'%':'',m.resist.magic?'magic '+Math.round(m.resist.magic*100)+'%':''].filter(Boolean).join(', ')}</td></tr>`:''}
      ${m.immune&&m.immune.length?`<tr><td>Immune</td><td>${m.immune.join(', ')}</td></tr>`:''}
      ${m.special?`<tr><td>Special</td><td style="color:#c9a227">${m.special.kind} attack</td></tr>`:''}
      ${m.tier?`<tr><td>Difficulty</td><td>${m.tier} / 20${m.theme?' · '+((MOB_THEMES.find(t=>t.id===m.theme)||{}).name||m.theme):''}</td></tr>`:''}
      <tr><td>Reward</td><td>${Math.round(m.xpGain)} xp · better loot</td></tr>
    </table>
    <div style="color:#665a80;margin-top:4px;font-size:9px">depth ${G.room.depth} · × or click it again to close</div>`;
}

/* ------------------- Inventory ------------------- */
function renderInventory(){
  updateRelicBar();
  const p = G.player;
  const eq = document.getElementById('equip-slots');
  eq.innerHTML = '';
  for (const slot of ITEM_SLOTS){
    const it = p.body.equipment[slot];
    const d = document.createElement('div');
    d.className = 'eq-slot';
    if (it){
      const r = RARITIES[it.rarity];
      d.style.borderLeftColor = r.color;
      d.innerHTML = `<div class="tag">${slot}</div><b>${it.name}</b> <span style="color:${r.color}">(${r.name})</span><br>${statLine(it.bonus)}`;
      attachTip(d, ()=>itemTipHtml(it));
      d.onclick = ()=>{ unequip(slot); renderInventory(); };
    } else {
      d.innerHTML = `<div class="tag">${slot}</div><span style="color:#555">— empty —</span>`;
    }
    eq.appendChild(d);
  }
  const acts = document.getElementById('action-list');
  acts.innerHTML = '';
  G.player.actions.forEach((a,i)=>{
    const d = document.createElement('div');
    d.className = 'act-slot';
    if (a.spell){
      const rawDef = SPELLS[a.spell];
      const def = actionBoonList(a).length ? applyActionBoons(rawDef, a) : rawDef;
      const sr = RARITIES[def.rar||0];
      const from = a.bonus ? ' <span style="color:#c9a227;font-size:9px">(from item)</span>' : '';
      d.innerHTML = `<b>${i+1}.</b> ${rarNameHtml(def.rar||0, '<b>'+def.name+'</b>')} <span style="color:${sr.color};font-size:9px">${sr.name}</span>${from} <span style="color:#69f">(${def.cost.mana?def.cost.mana+'m':def.cost.endurance+'e'})</span></span>`;
      const ic = document.createElement('canvas');
      ic.width = 52; ic.height = 52;
      ic.style.cssText = 'width:26px;height:26px;vertical-align:middle;margin-right:4px;border:1px solid #332b52;border-radius:4px';
      d.prepend(ic);
      drawSpellIcon(ic, def);
      attachSpellTip(d, def);
      if (!a.bonus){
        const btn = document.createElement('button');
        btn.className = 'forget'; btn.textContent = 'forget';
        btn.onclick = ()=>{ a.spell = null; buildActionSlots(); renderInventory(); toast('Forgot '+def.name); };
        d.appendChild(btn);
      }
    } else d.innerHTML = `<span style="color:#555">${i+1}. — empty —</span><span style="color:#776;font-size:9px">learn a scroll</span>`;
    acts.appendChild(d);
  });
  const bp = document.getElementById('backpack');
  bp.innerHTML = '';
  if (!G.inventory.length) bp.innerHTML = '<span style="color:#555">Nothing. The dungeon provides… nothing.</span>';
  for (const it of G.inventory) bp.appendChild(bpRow(it));
  // keep an open character sheet in sync with inventory changes
  const cs = document.getElementById('charsheet');
  if (cs && !cs.classList.contains('hidden')) renderCharSheet();
}
function bpRow(it){
  const d = document.createElement('div');
  d.className = 'bp-item';
  const r = RARITIES[it.rarity||0];
  d.style.borderLeftColor = r.color;
  if (it.kind==='item'){
    d.innerHTML = `<b>${it.name}</b> <span style="color:${r.color}">(${r.name} ${it.slot})</span><br>${statLine(it.bonus)}<div class="use">click: equip · shift-click: sell +${itemValue(it.rarity)}g</div>`;
    attachTip(d, ()=>itemTipHtml(it));
    d.onclick = (e)=>{ if (e.shiftKey) sellItem(it); else equipItem(it); refreshBackpackBig(); };
  } else if (it.kind==='scroll'){
    const sdef = SPELLS[it.spell];
    const sr = RARITIES[sdef.rar||0];
    d.innerHTML = `<b>${it.name}</b> <span style="color:${sr.color}">(${sr.name} scroll)</span><br>Teaches: ${rarNameHtml(sdef.rar||0, sdef.name)}<div class="use">click: study · shift-click: sell +${Math.round(itemValue(it.rarity||0)/2)}g</div>`;
    attachTip(d, ()=>itemTipHtml(it));
    d.onclick = (e)=>{
      if (e.shiftKey){ sellItem(it, Math.round(itemValue(it.rarity||0)/2)); refreshBackpackBig(); return; }
      openLearnDialog(it);
    };
  } else if (it.kind==='boon'){
    const b = BOONS_BY_ID[it.boon] || SPELL_BOONS_BY_ID[it.boon];
    d.innerHTML = `<b style="color:${rarColor(b.rarity)}">${b.name}</b> <span style="color:${rarColor(b.rarity)};font-size:9px">${RARITIES[b.rarity].name} BOON</span><br>${b.desc}<div class="use">click: bless an action · shift-click: sell</div>`;
    attachTip(d, ()=>itemTipHtml(it));
    d.onclick = (e)=>{
      if (e.shiftKey){ sellItem(it, Math.round(itemValue(b.rarity)/2)); refreshBackpackBig(); return; }
      openBoonSocketDialog(it);
    };
  } else if (it.kind==='relic'){
    const rel = RELICS[it.relic];
    d.innerHTML = `<b style="color:#e8c04a">${rel.icon} ${it.name}</b> <span style="color:#8878aa;font-size:10px">×${it.uses}</span><br>${rel.desc}<div class="use">click: activate · shift-click: sell +20g</div>`;
    attachTip(d, ()=>itemTipHtml(it));
    d.onclick = (e)=>{
      if (e.shiftKey){ sellItem(it, 20); renderInventory(); refreshBackpackBig(); return; }
      activateRelic(it);
    };
  } else if (it.kind==='potion'){
    d.innerHTML = `<b>${it.name}</b> <div class="use">click: drink · shift-click: sell +10g</div>`;
    attachTip(d, ()=>itemTipHtml(it));
    d.onclick = (e)=>{
      if (e.shiftKey){ sellItem(it, 10); refreshBackpackBig(); return; }
      drinkPotionEffect(it.heal||0, it.mana||0, it.ptype==='heal'?'#6fe86f':'#46f');
      G.inventory.splice(G.inventory.indexOf(it),1); renderInventory(); refreshBackpackBig();
    };
  }
  return d;
}
const BP_GROUPS = [
  { kind:'item',   label:'Gear' },
  { kind:'scroll', label:'Spell scrolls' },
  { kind:'boon',   label:'Boons' },
  { kind:'relic',  label:'Relics' },
  { kind:'potion', label:'Potions' },
];
function toggleBackpackBig(){
  const el = document.getElementById('backpack-big');
  if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
  else openBackpackBig();
}
/* bottom-right quick-activate bar: one slot per owned relic */
function updateRelicBar(){
  let bar = document.getElementById('relic-bar');
  if (!bar){
    bar = document.createElement('div');
    bar.id = 'relic-bar';
    const game = document.getElementById('game');
    if (game) game.appendChild(bar);
  }
  if (!bar) return;
  const relics = (G.inventory||[]).filter(it=>it.kind==='relic');
  if (!relics.length){ bar.classList.add('hidden'); bar.innerHTML = ''; return; }
  bar.classList.remove('hidden');
  bar.innerHTML = '';
  for (const it of relics){
    const d = document.createElement('div');
    d.className = 'relic-slot';
    const rel = RELICS[it.relic]||{};
    d.innerHTML = `<span class="rl-ic">${rel.icon||'⚱'}</span><span class="rl-uses">${it.uses}</span>`;
    attachTip(d, ()=>itemTipHtml(it));
    d.onclick = ()=>activateRelic(it);
    bar.appendChild(d);
  }
}
function refreshBackpackBig(){
  updateRelicBar();
  const el = document.getElementById('backpack-big');
  if (el && !el.classList.contains('hidden')) openBackpackBig();
}
let bpTab = 'item';
function openBackpackBig(){
  updateRelicBar();
  const el = modalShell('backpack-big', 660);
  const avail = BP_GROUPS.map(g=>({ g, n: G.inventory.filter(it=>it.kind===g.kind).length })).filter(x=>x.n>0);
  if (!avail.some(x=>x.g.kind===bpTab)) bpTab = avail.length ? avail[0].g.kind : null;
  const tabs = avail.map(x=>`<div class="bpb-tab${x.g.kind===bpTab?' on':''}" data-k="${x.g.kind}">${x.g.label.toUpperCase()} · ${x.n}</div>`).join('');
  el.innerHTML = `<div style="text-align:center;margin-bottom:6px;position:relative">
      <div id="bpb-close" title="close" style="position:absolute;top:-6px;right:-10px;font-size:16px;color:#8878aa;cursor:pointer;line-height:1">✕</div>
      <div style="font-size:10px;color:#c9a227;letter-spacing:3px">BACKPACK</div>
      <div style="font-size:10px;color:#8878aa;margin-top:2px">click to use · shift-click to sell · I or ✕ to close</div>
    </div>
    <div id="bpb-tabs" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 2px">${tabs}</div>
    <div id="bpb-body"></div>`;
  const body = el.querySelector('#bpb-body');
  if (!bpTab) body.innerHTML = '<span style="color:#555">Nothing. The dungeon provides… nothing.</span>';
  else G.inventory.filter(it=>it.kind===bpTab).forEach(it=>body.appendChild(bpRow(it)));
  el.querySelectorAll('.bpb-tab').forEach(t=>{ t.onclick = ()=>{ bpTab = t.dataset.k; openBackpackBig(); }; });
  el.querySelector('#bpb-close').onclick = ()=> el.classList.add('hidden');
  el.classList.remove('hidden');
}
/* keep sub-dialogs (scroll study, boon socketing) above the backpack modal */
function raiseDialog(el){ el.style.zIndex = 70; document.getElementById('game').appendChild(el); }
/* ------------------- Scroll study dialog (choose a slot) ------------------- */
function openLearnDialog(scroll){
  let el = document.getElementById('learn-dialog');
  if (!el){
    el = document.createElement('div');
    el.id = 'learn-dialog';
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:70;'+
      'background:#141024;border:2px solid #c9a227;border-radius:10px;padding:16px 20px;color:#e8e0d0;'+
      'font-family:sans-serif;min-width:320px;box-shadow:0 0 40px rgba(0,0,0,.7)';
    document.getElementById('game').appendChild(el);
  }
  const sdef = SPELLS[scroll.spell];
  // elemental attunement: the body must share every element of the spell
  const be = (G.player && G.player.body && G.player.body.elements) || [];
  const missingEls = (sdef.elements||[]).filter(e=>!be.includes(e));
  const elsBad = missingEls.length > 0;
  let rows = '';
  G.player.actions.forEach((a,i)=>{
    if (a.bonus) return; // spellwoven item slots are not learn targets
    if (a.spell){
      const cur = SPELLS[a.spell];
      rows += `<div class="learn-slot" data-i="${i}" style="display:flex;align-items:center;gap:8px;margin:5px 0;padding:6px 10px;background:#1e1832;border:1px solid #4a3f66;border-radius:6px;cursor:pointer;${elsBad?'opacity:.5':''}">
        <canvas width="52" height="52" style="width:26px;height:26px;border-radius:4px"></canvas>
        <div style="flex:1"><div style="font-size:9px;color:#8878aa">REPLACE SLOT ${i+1}</div>${rarNameHtml(cur.rar||0, '<b>'+cur.name+'</b>')}</div>
        <span style="color:#d86a6a;font-size:11px">replace</span></div>`;
    } else {
      rows += `<div class="learn-slot" data-i="${i}" style="display:flex;align-items:center;gap:8px;margin:5px 0;padding:6px 10px;background:#1a2432;border:1px solid #3a5f66;border-radius:6px;cursor:pointer;${elsBad?'opacity:.5':''}">
        <canvas width="52" height="52" style="width:26px;height:26px;border-radius:4px;opacity:.35"></canvas>
        <div style="flex:1"><div style="font-size:9px;color:#6a9aaa">EMPTY SLOT ${i+1}</div><span style="color:#8ab">learn here</span></div>
        <span style="color:#6ad88a;font-size:11px">learn</span></div>`;
    }
  });
  el.innerHTML = `<div style="text-align:center;margin-bottom:10px">
      <div style="font-size:10px;color:#c9a227;letter-spacing:2px">STUDY SCROLL</div>
      <div style="font-size:17px"><b>${rarNameHtml(sdef.rar||0, sdef.name)}</b></div>
      <div style="font-size:10px;color:${rarColor(sdef.rar||0)};letter-spacing:1px;margin-top:2px">${RARITIES[sdef.rar||0].name.toUpperCase()} SPELL</div>
      ${(sdef.elements||[]).length?`<div style="font-size:11px;margin-top:2px">${sdef.elements.map(e=>`<span style="color:${ELEMENT_INFO[e].color}">${ELEMENT_INFO[e].icon} ${ELEMENT_INFO[e].name}</span>`).join(' + ')}</div>`:'<div style="font-size:10px;color:#665a80">Elementless</div>'}
      ${elsBad?`<div style="font-size:11px;color:#d86a6a;margin-top:4px">✖ Your body lacks: ${missingEls.map(e=>ELEMENT_INFO[e].name).join(', ')} — it cannot learn this spell</div>`:''}
      <div style="font-size:11px;color:#9988aa;margin-top:2px">${sdef.desc || ''}</div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;padding:8px;background:#0f0c1e;border-radius:6px">
      <canvas id="learn-preview" width="52" height="52" style="width:36px;height:36px;border:1px solid #c9a227;border-radius:6px"></canvas>
      <div style="font-size:11px;color:#b0a8c0">Choose where to inscribe this spell.<br>This consumes the scroll.</div>
    </div>
    ${rows}
    <div style="text-align:center;margin-top:10px"><button id="learn-cancel" style="padding:5px 16px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px">Not yet</button></div>`;
  el.classList.remove('hidden');
  raiseDialog(el);
  // preview + row icons
  drawSpellIcon(el.querySelector('#learn-preview'), sdef);
  el.querySelectorAll('.learn-slot').forEach(row=>{
    const i = +row.dataset.i, cur = G.player.actions[i].spell;
    drawSpellIcon(row.querySelector('canvas'), SPELLS[cur] || sdef);
    if (cur) attachSpellTip(row, SPELLS[cur]); else attachSpellTip(row, sdef);
    row.onmouseenter = ()=>{ row.style.outline = '1px solid #c9a227'; };
    row.onmouseleave = ()=>{ row.style.outline = 'none'; };
    row.onclick = ()=>{
      if (elsBad){ toast('Your body cannot wield '+sdef.name+' — wrong elements', 'bad'); return; }
      G.player.actions[i].spell = scroll.spell;
      G.player.actions[i].cd = 0;
      G.inventory.splice(G.inventory.indexOf(scroll),1);
      closeLearnDialog();
      buildActionSlots(); refreshSlotCosts(); renderInventory();
      toast('Learned '+sdef.name+'!', 'good');
    };
  });
  el.querySelector('#learn-cancel').onclick = closeLearnDialog;
}
function closeLearnDialog(){
  const el = document.getElementById('learn-dialog');
  if (el) el.classList.add('hidden');
}

/* ------------------- Level-up dialog: spend 10 upgrades on a random stat set -------------------
   Bodies no longer define level-up stats: every level-up rolls a fresh random set
   of stats on screen (LEVELUP_OFFERS of them, LEVELUP_VALUES in data.js) and the
   player can spend LEVELUP_PICKS upgrades among them. Upgrades go to the SOUL
   permanently. */
function openLevelUpDialog(p){
  // a Boss Boon modal can be stacked on top of this one (a boss kill levels you
  // up AND offers a boon in the same frame): queue the level-up behind the boon
  // choice — otherwise the game pauses with one dialog buried under the other
  // and no way back, which reads as the whole game freezing
  if (G.boonChoiceOpen){ G.pendingLevelUp = p; return; }
  // multi-level gains queue up: if a pick dialog is already on screen, fold this
  // level into the queue — each level-up session opens one after another
  const el = document.getElementById('lvlup-dialog');
  if (el && !el.classList.contains('hidden')){ p.pendingLevelUps = (p.pendingLevelUps||0)+1; return; }
  openLevelUpDialogNow(p);
}
function openLevelUpDialogNow(p){
  // freeze the game while choosing — in co-op BOTH sides pause in sync: this
  // side pauses locally and the t:'lvl' message pauses the other one
  if (G.state==='playing'){
    G.levelupPaused = true;
    G.state = 'paused';
  }
  if (Net.mode) netSend({ t:'lvl', on:true });
  let el = document.getElementById('lvlup-dialog');
  if (!el){
    el = document.createElement('div');
    el.id = 'lvlup-dialog';
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;'+
      'background:#141024;border:2px solid #c9a227;border-radius:10px;padding:16px 20px;color:#e8e0d0;'+
      'font-family:sans-serif;min-width:340px;box-shadow:0 0 40px rgba(0,0,0,.7)';
    document.getElementById('game').appendChild(el);
  }
  // the offered stats are RANDOM and re-rolled after EVERY choice — never
  // filtered by the body. Crit is pulled from the pool once it is at (or near)
// its 100% cap. Each offer also rolls one of the game's RARITIES: the rarity
// colors the button and sets a small x1..x2 multiplier on the gain. Rare rolls
// are steeply weighted; Luck pushes the odds toward the good ones.
  const capOk = k => k!=='crit' || (statOf(p,'crit')||0) < 95;
  let picksLeft = LEVELUP_PICKS;
  const rollOffers = () => R.shuffle(ROLLABLE.filter(capOk).concat(['hp'])).slice(0, LEVELUP_OFFERS)
    .map(k => {
      const rar = pickRarityRoll(statOf(p,'luck')||0);
      return { k, rar, v: pickValueFor(k, p.level, rar), r: RARITIES[rar] };
    });
  const renderOffers = () => {
    const ups = rollOffers();
    let rows = '';
    for (const u of ups){
      const isHp = u.k==='hp';
      const cur = isHp ? Math.round(statOf(p,'hp')) : Math.round((p.soul.stats[u.k]||0)*10)/10;
      rows += `<div class="lvlup-opt" data-k="${u.k}" data-v="${u.v}" style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin:5px 0;padding:7px 12px;background:#1a2432;border:1px solid ${u.r.color};border-radius:6px;cursor:pointer">
        <span><b style="color:${u.r.color}">${STAT_LABEL[u.k]||u.k}</b> <span style="color:#8878aa;font-size:11px">+${u.v}</span> <span style="color:${u.r.color};font-size:9px;letter-spacing:1px">${u.r.name.toUpperCase()}</span></span>
        <span style="color:#9a92b5;font-size:11px">${cur} → ${Math.round((cur+u.v)*10)/10}</span></div>`;
    }
    const box = el.querySelector('#lvlup-offers');
    if (box) box.innerHTML = rows;
    el.querySelectorAll('.lvlup-opt').forEach(row=>{
      row.onmouseenter = ()=>{ row.style.outline = '1px solid #c9a227'; };
      row.onmouseleave = ()=>{ row.style.outline = 'none'; };
      row.onclick = ()=>{
        if (picksLeft <= 0) return;
        picksLeft--;
        const k = row.dataset.k, v = +row.dataset.v;
        p.soul.stats[k] = Math.round(((p.soul.stats[k]||0) + v)*10)/10;
        recalcPlayer(p);
        saveGame();
        toast(STAT_LABEL[k]+' +'+v+' — your soul grows', 'good');
        buildActionSlots(); refreshSlotCosts(); renderInventory();
        const picksEl = el.querySelector('#lvlup-picks');
        if (picksEl) picksEl.textContent = picksLeft;
        if (picksLeft <= 0){
          closeLevelUpDialog(); // any queued level-ups reopen here, one after another
        } else {
          renderOffers(); // every choice re-rolls the stats AND their rarities
        }
      };
    });
  };
  el.innerHTML = `<div style="text-align:center;margin-bottom:8px;position:relative">
      <div id="lvlup-close" title="close" style="position:absolute;top:-6px;right:-10px;font-size:16px;color:#8878aa;cursor:pointer;line-height:1">✕</div>
      <div style="font-size:10px;color:#c9a227;letter-spacing:2px">LEVEL ${p.level - (p.pendingLevelUps||0)}</div>
      ${(p.pendingLevelUps||0)>0?`<div style="font-size:9px;color:#8878aa">${p.pendingLevelUps} more level-up${p.pendingLevelUps>1?'s':''} queued after this one</div>`:''}
      ${(typeof levelAutoBonusFor==='function' && p.soul)?(()=>{ const ab = levelAutoBonusFor(p); return `<div style="font-size:9px;color:#7fd4a8;margin-top:2px">Body growth: ${Object.entries(ab).map(([k,v])=>'+'+(Math.round(v*100)/100)+' '+STAT_LABEL[k]).join(' · ')}</div>`; })():''}
      <div style="font-size:17px"><b>Soul Ascension</b></div>
      <div style="font-size:11px;color:#9988aa;margin-top:2px">Fate offers <b style="color:#c9a227">${LEVELUP_OFFERS} stats</b> — every choice re-rolls them, with a rarity from <span style="color:#6b6b6b">lame</span> to <span style="color:#ffd700">GODLY!!</span><br>
      Spend your <b style="color:#c9a227"><span id="lvlup-picks">${picksLeft}</span> upgrades</b> — click a stat each time.
      Upgrades are written into your <b style="color:#c9a227">soul</b> and survive body death.</div>
    </div><div id="lvlup-offers"></div>`;
  el.classList.remove('hidden');
  // the ✕ is a manual escape: it closes the dialog without spending picks;
  // any queued level-ups still open one after another
  el.querySelector('#lvlup-close').onclick = ()=>{ closeLevelUpDialog(); };
  renderOffers();
}
function closeLevelUpDialog(){
  const el = document.getElementById('lvlup-dialog');
  if (el) el.classList.add('hidden');
  const wasPaused = G.levelupPaused;
  if (G.levelupPaused) G.levelupPaused = false;
  if (Net.mode) netSend({ t:'lvl', on:false });
  // stay frozen while the ally is still choosing — their close resumes us
  if (wasPaused && !G.mpLvlPause && G.state==='paused') G.state = 'playing';
  // multi-level gains: each level's pick session opens one after another
  const p = G.player;
  if (p && p.pendingLevelUps > 0){
    p.pendingLevelUps--;
    openLevelUpDialog(p);
  }
}

/* ------------------- Character sheet (press C): all stats + big inventory ------------------- */
function ensureCharSheet(){
  let el = document.getElementById('charsheet');
  if (!el){
    el = document.createElement('div');
    el.id = 'charsheet';
    el.classList.add('hidden');
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:55;'+
      'background:#12101f;border:2px solid #c9a227;border-radius:12px;padding:16px 22px;color:#e8e0d0;'+
      'font-family:sans-serif;width:660px;max-height:88%;overflow-y:auto;box-shadow:0 0 60px rgba(0,0,0,.85)';
    document.getElementById('game').appendChild(el);
  }
  return el;
}
function toggleCharSheet(){
  const el = ensureCharSheet();
  if (el.classList.contains('hidden')) renderCharSheet();
  else el.classList.add('hidden');
}
function closeCharSheet(){
  const el = document.getElementById('charsheet');
  if (el) el.classList.add('hidden');
}
function renderCharSheet(){
  const p = G.player;
  if (!p) return;
  const el = ensureCharSheet();
  el.classList.remove('hidden');
  const b = p.body, arch = b.archetype, s = p.soul;
  // live p.stats: soul + equipment + run bonuses (shrine/fortune) as kept by recalcPlayer
  const stats = p.stats || computeStats(b, s, p.level);
  const br = RARITIES[b.rarity||0];

  let html = `<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
    <div>
      <div style="font-size:10px;color:#c9a227;letter-spacing:2px">CHARACTER SHEET</div>
      <div style="font-size:20px"><b style="color:${arch.color}">${arch.name}</b>
        <span style="color:#8878aa;font-size:12px"> · Lvl ${p.level} · ${arch.atk.kind} · <span style="color:${br.color}">${br.name}</span></span></div>
      <div style="font-size:11px;color:#9a92b5;margin-top:2px">Soul: <span style="color:${s?RARITIES[s.rarity].color:'#665a80'}">${s?s.name:'—'}</span>${s && (s.traits||[]).length ? ` <span style="color:#665a80">· traits: ${(s.traits||[]).map(t=>`<span class="cs-trait" data-trait="${t}" style="color:#c9a227;border-bottom:1px dotted #665a80;cursor:help">${(SOUL_TRAITS.find(x=>x.id===t)||{name:t}).name}</span>`).join(', ')}</span>`:''}</div>
      ${(b.effects||[]).length ? `<div style="font-size:11px;color:#9a92b5;margin-top:2px">Body effects: ${(b.effects||[]).map(id=>`<span class="cs-trait" data-trait="${id}" style="color:#8ab8d8;border-bottom:1px dotted #665a80;cursor:help">${(SOUL_TRAITS.find(x=>x.id===id)||{name:id}).name}</span>`).join(', ')}</div>`:''}
      <div style="font-size:11px;color:#9a92b5;margin-top:2px">Attunement: ${(b.elements||[]).length ? (b.elements||[]).map(e=>`<span style="color:${ELEMENT_INFO[e].color};border-bottom:1px dotted #665a80" title="${ELEMENT_INFO[e].desc}">${ELEMENT_INFO[e].icon} ${ELEMENT_INFO[e].name}</span>`).join(' + ') : '<span style="color:#665a80">Elementless — every spell fits</span>'}</div>
    </div>
    <button id="cs-close" style="cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px;padding:4px 12px">✕ close</button>
  </div>`;

  // auto attack: the free basic attack every body has (Space / left click)
  const aatk = arch.atk, aMelee = aatk.kind === 'melee';
  const aForce = stats.force||0, aInt = stats.intelligence||0;
  const aAspd = 1 + (stats.atkSpeed||0)/100, aRange = 1 + (stats.range||0)/100;
  const aBase = aMelee ? 6 : 4;
  const aParts = aMelee
    ? [{ label:STAT_LABEL.force, statVal:aForce, coef:.8 }]
    : [{ label:STAT_LABEL.intelligence, statVal:aInt, coef:.7 },
       { label:STAT_LABEL.force, statVal:aForce, coef:.4 }];
  const aaDmg = Math.max(1, Math.round(aBase + aParts.reduce((s,pt)=>s+pt.statVal*pt.coef,0)));
  const aaInt = Math.round((.45/aAspd)*100)/100;
  const aaDps = Math.round(aaDmg/aaInt*10)/10;
  const aaReach = aMelee ? Math.round(70*aRange) : null;
  const aaTip = shift => {
    if (!shift) return '<b style="color:#e8e3d0">'+aaDmg+'</b> <span style="color:#9a92b5">damage</span>'
      +' · <span style="color:#9a92b5">every '+aaInt+'s · '+aaDps+' dps</span>'
      +'<br><span style="color:#665a80;font-size:10px">Hold Shift for the calculation</span>';
    const calc = aBase+' base'+aParts.map(pt=>' + '+Math.round(pt.statVal*10)/10+' '+pt.label+' × '+pt.coef).join('<br>');
    return '<div style="max-width:300px;white-space:normal;font-size:11px;line-height:1.5">'
      +'<b style="color:#c9a227">Auto attack damage</b><br>'
      +'<span style="color:#c8c0b0">'+calc+' = <b style="color:#e8e3d0">'+aaDmg+'</b></span><br>'
      +'<span style="color:#9a92b5">Interval: 0.45s ÷ (1 + '+(stats.atkSpeed||0)+' Attack Speed%) = '+aaInt+'s</span><br>'
      +'<span style="color:#9a92b5">'+aaDmg+' ÷ '+aaInt+'s = '+aaDps+' damage per second</span>'
      +(aMelee ? '<br><span style="color:#9a92b5">Reach: 70 × (1 + '+(stats.range||0)+' Range%) = '+aaReach+'</span>' : '')
      +'<br><span style="color:#665a80">No mana or endurance cost · never crits · always available</span></div>';
  };
  html += '<div style="font-size:10px;color:#c9a227;letter-spacing:2px;margin:12px 0 4px">AUTO ATTACK</div>';
  html += '<div style="background:#0f0c1e;border:1px solid #332b52;border-radius:8px;padding:8px 10px;font-size:12px">'
    +'<span id="cs-autoatk" style="cursor:help">'+aaTip(false)+'</span></div>';

  // every stat, even the ones at 0
  html += `<div style="font-size:10px;color:#c9a227;letter-spacing:2px;margin-bottom:4px">STATS</div>`;
  html += `<div style="background:#0f0c1e;border:1px solid #332b52;border-radius:8px;padding:8px 10px">`+statBars(stats, s?s.stats:null, p.runBonus)+`</div>`;

  // equipment
  html += `<div style="font-size:10px;color:#c9a227;letter-spacing:2px;margin:12px 0 4px">EQUIPMENT</div>`;
  html += `<div id="cs-equip" style="display:flex;gap:8px;flex-wrap:wrap"></div>`;

  // actions
  html += `<div style="font-size:10px;color:#c9a227;letter-spacing:2px;margin:12px 0 4px">ACTIONS</div>`;
  html += `<div id="cs-actions" style="display:flex;flex-direction:column;gap:4px"></div>`;

  // backpack
  html += `<div style="font-size:10px;color:#c9a227;letter-spacing:2px;margin:12px 0 4px">BACKPACK</div>`;
  html += `<div id="cs-backpack" style="display:flex;gap:8px;flex-wrap:wrap"></div>`;

  html += `<div style="font-size:10px;color:#665a80;margin-top:10px;text-align:center">Click equipment: unequip · Click item: equip · Shift-click: sell · Click scroll: study · C: close</div>`;

  el.innerHTML = html;
  el.querySelector('#cs-close').onclick = closeCharSheet;
  attachStatTips(el);
  const aaEl = el.querySelector('#cs-autoatk');
  if (aaEl) attachTip2(aaEl, ()=>aaTip(false), ()=>aaTip(true));
  // soul trait tooltips
  el.querySelectorAll('.cs-trait').forEach(sp=>{
    const tr = SOUL_TRAITS.find(x=>x.id===sp.dataset.trait);
    if (tr) attachTip(sp, `<b style="color:#c9a227">${tr.name}</b><br><span style="color:#c8c0b0">${tr.desc}</span>`);
  });

  // equipment slots
  const eq = el.querySelector('#cs-equip');
  for (const slot of ITEM_SLOTS){
    const it = b.equipment[slot];
    const d = document.createElement('div');
    d.style.cssText = 'flex:1;min-width:180px;background:#1a1530;border:1px solid #332b52;border-left:4px solid #332b52;border-radius:8px;padding:8px 10px;font-size:12px';
    if (it){
      const r = RARITIES[it.rarity];
      d.style.borderLeftColor = r.color;
      d.innerHTML = `<div class="tag">${slot}</div><b>${it.name}</b> <span style="color:${r.color}">(${r.name})</span><br><span style="color:#c8c0b0">${statLine(it.bonus)}</span><div class="use">click: unequip</div>`;
      attachTip(d, ()=>itemTipHtml(it));
      d.style.cursor = 'pointer';
      d.onclick = ()=>{ unequip(slot); renderInventory(); };
    } else {
      d.innerHTML = `<div class="tag">${slot}</div><span style="color:#555">— empty —</span>`;
    }
    eq.appendChild(d);
  }

  // actions with rarity + icon
  const acts = el.querySelector('#cs-actions');
  p.actions.forEach((a,i)=>{
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;align-items:center;gap:10px;background:#1a1530;border:1px solid #332b52;border-radius:8px;padding:6px 10px;font-size:12px';
    if (a.spell){
      const rawDef = SPELLS[a.spell];
      const def = actionBoonList(a).length ? applyActionBoons(rawDef, a) : rawDef;
      const sr = RARITIES[def.rar||0];
      const cost = def.cost.mana ? def.cost.mana+' mana' : def.cost.endurance+' endurance';
      const from = a.bonus ? ' <span style="color:#c9a227;font-size:9px">(from item)</span>' : '';
      const els = def.elements||[];
      const elsHtml = els.length
        ? els.map(e=>`<span style="color:${ELEMENT_INFO[e].color}" title="${ELEMENT_INFO[e].desc}">${ELEMENT_INFO[e].icon} ${ELEMENT_INFO[e].name}</span>`).join(' + ')
        : '<span style="color:#665a80">Elementless</span>';
      d.innerHTML = `<span style="color:#8878aa;width:16px">${i+1}.</span>${rarNameHtml(def.rar||0, '<b>'+def.name+'</b>')}${from}`+
        `<span style="color:${sr.color};font-size:10px;letter-spacing:1px">${sr.name.toUpperCase()}</span>`+
        `<span style="color:#69f">${cost}</span><span style="color:#8878aa">cd ${def.cd}s · scales ${spellPowLabel(def)}</span>`+
        `<span style="font-size:10px">${elsHtml}</span>`;
      const ic = document.createElement('canvas');
      ic.width = 52; ic.height = 52;
      ic.style.cssText = 'width:30px;height:30px;border:1px solid #332b52;border-radius:4px';
      d.prepend(ic);
      drawSpellIcon(ic, def);
      attachSpellTip(d, def);
      if (!a.bonus){
        const btn = document.createElement('button');
        btn.className = 'forget'; btn.textContent = 'forget';
        btn.onclick = ()=>{ a.spell = null; buildActionSlots(); renderInventory(); };
        d.appendChild(btn);
      }
    } else {
      d.innerHTML = `<span style="color:#555">${i+1}. — empty —</span><span style="color:#776;font-size:9px">learn a scroll</span>`;
    }
    acts.appendChild(d);
  });

  // backpack
  const bp = el.querySelector('#cs-backpack');
  if (!G.inventory.length) bp.innerHTML = '<span style="color:#555;font-size:12px">Nothing. The dungeon provides… nothing.</span>';
  for (const it of G.inventory){
    const d = document.createElement('div');
    d.className = 'bp-item';
    const r = RARITIES[it.rarity||0];
    d.style.borderLeftColor = r.color;
    d.style.minWidth = '180px';
    if (it.kind==='item'){
      d.innerHTML = `<b>${it.name}</b> <span style="color:${r.color}">(${r.name} ${it.slot})</span><br><span style="color:#c8c0b0">${statLine(it.bonus)}</span><div class="use">click: equip · shift-click: sell +${itemValue(it.rarity)}g</div>`;
      attachTip(d, ()=>itemTipHtml(it));
      d.onclick = (e)=>{ if (e.shiftKey) sellItem(it); else equipItem(it); };
    } else if (it.kind==='scroll'){
      const sdef = SPELLS[it.spell];
      const sr = RARITIES[sdef.rar||0];
      d.innerHTML = `<b>${it.name}</b> <span style="color:${sr.color}">(${sr.name} scroll)</span><br>Teaches: ${rarNameHtml(sdef.rar||0, sdef.name)}<div class="use">click: study · shift-click: sell +${Math.round(itemValue(it.rarity||0)/2)}g</div>`;
      attachTip(d, ()=>itemTipHtml(it));
      d.onclick = (e)=>{
        if (e.shiftKey){ sellItem(it, Math.round(itemValue(it.rarity||0)/2)); return; }
        openLearnDialog(it);
      };
    } else if (it.kind==='potion'){
      d.innerHTML = `<b>${it.name}</b><div class="use">click: drink · shift-click: sell +10g</div>`;
      attachTip(d, ()=>itemTipHtml(it));
      d.onclick = (e)=>{
        if (e.shiftKey){ sellItem(it, 10); return; }
        drinkPotionEffect(it.heal||0, it.mana||0, it.ptype==='heal'?'#6fe86f':'#46f');
        G.inventory.splice(G.inventory.indexOf(it),1); renderInventory();
      };
    }
    bp.appendChild(d);
  }
}

function sellItem(it, price){
  const v = price !== undefined ? price : itemValue(it.rarity);
  G.inventory.splice(G.inventory.indexOf(it),1);
  G.gold += v;
  toast('Sold '+it.name+' for '+v+'g', 'good');
  renderInventory();
}
function equipItem(it){
  const p = G.player;
  const old = p.body.equipment[it.slot];
  p.body.equipment[it.slot] = it;
  G.inventory.splice(G.inventory.indexOf(it),1);
  if (old) G.inventory.push(old);
  recalcPlayer(p);
  toast('Equipped '+it.name + (it.spell && SPELLS[it.spell] ? ' — grants '+SPELLS[it.spell].name+'!' : ''), 'good');
  renderInventory();
}
function unequip(slot){
  const p = G.player;
  const it = p.body.equipment[slot];
  if (!it) return;
  p.body.equipment[slot] = null;
  G.inventory.push(it);
  recalcPlayer(p);
}

/* ------------------- Death / victory screens ------------------- */
function showEndScreen(kind, title, sub){
  const el = document.getElementById('endscreen');
  el.innerHTML = `<h1 class="${kind}">${title}</h1><div class="sub">${sub}</div>
    <button id="btn-to-hub">Return to the surface</button>`;
  el.classList.remove('hidden');
  document.getElementById('btn-to-hub').onclick = endRun;
}

/* ------------------- Main canvas render ------------------- */
function render(){
  const c = G.ctx;
  const p = G.player, room = G.room;
  const theme = (FLOORS[G.floor-1]||FLOORS[0]).theme;
  c.setTransform(CV.k||1,0,0,CV.k||1,0,0);
  c.save();
  if (G.shake>0) c.translate(R.f(-G.shake,G.shake), R.f(-G.shake,G.shake));
  // ---- floor & walls: baked per-room texture, blitted in one drawImage ----
  c.fillStyle = '#100c1c'; c.fillRect(0,0,CV.w,CV.h);
  c.drawImage(roomTexture(room, theme), 0, 0, CV.w, CV.h);
  // blood decals
  for (const dcl of G.decals){
    c.fillStyle = 'rgba(115,22,26,'+dcl.a+')';
    c.beginPath(); c.arc(dcl.x, dcl.y, dcl.r, 0, 7); c.fill();
  }
  // ---- dressing: decor & traps (deterministic from the room seed, identical for both players) ----
  const dressing = roomDressing(room);
  for (const d of dressing.decor) drawDecor(c, d);
  for (const tr of dressing.traps) drawTrap(c, tr);
  // ---- walls: baked brickwork (see roomTexture) — door openings painted live below ----
  const gap = 110;
  for (const [dirName2,[dx,dy]] of Object.entries(DIRS)){
    const open = room.doors[dirName2];
    let x0,y0,w,h;
    if (dirName2==='N'){ x0=CV.w/2-gap/2; y0=0; w=gap; h=CV.wall; }
    if (dirName2==='S'){ x0=CV.w/2-gap/2; y0=CV.h-CV.wall; w=gap; h=CV.wall; }
    if (dirName2==='W'){ x0=0; y0=CV.h/2-gap/2; w=CV.wall; h=gap; }
    if (dirName2==='E'){ x0=CV.w-CV.wall; y0=CV.h/2-gap/2; w=CV.wall; h=gap; }
    if (open){
      c.fillStyle = room.state==='fighting' ? '#3a1010' : '#101c2a';
      c.fillRect(x0,y0,w,h);
      if (room.state==='fighting'){ c.strokeStyle='#a03030'; c.lineWidth=2; c.strokeRect(x0+2,y0+2,w-4,h-4); }
    }
  }
  // inner edge highlight + soft wall shadow on the floor
  c.strokeStyle = theme.edge; c.lineWidth = 2;
  c.strokeRect(CV.wall, CV.wall, CV.w-2*CV.wall, CV.h-2*CV.wall);
  const sh = 26; let gsh;
  gsh = c.createLinearGradient(0,CV.wall,0,CV.wall+sh); gsh.addColorStop(0,'rgba(0,0,0,.42)'); gsh.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle = gsh; c.fillRect(CV.wall,CV.wall,CV.w-2*CV.wall,sh);
  gsh = c.createLinearGradient(0,CV.h-CV.wall,0,CV.h-CV.wall-sh); gsh.addColorStop(0,'rgba(0,0,0,.42)'); gsh.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle = gsh; c.fillRect(CV.wall,CV.h-CV.wall-sh,CV.w-2*CV.wall,sh);
  gsh = c.createLinearGradient(CV.wall,0,CV.wall+sh,0); gsh.addColorStop(0,'rgba(0,0,0,.42)'); gsh.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle = gsh; c.fillRect(CV.wall,CV.wall,sh,CV.h-2*CV.wall);
  gsh = c.createLinearGradient(CV.w-CV.wall,0,CV.w-CV.wall-sh,0); gsh.addColorStop(0,'rgba(0,0,0,.42)'); gsh.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle = gsh; c.fillRect(CV.w-CV.wall-sh,CV.wall,sh,CV.h-2*CV.wall);
  // wall torches
  for (const [tx,ty] of TORCH_POS) drawTorch(c, tx, ty, theme.torch);

  // ---- obstacles (drawn above the floor so entities pass behind pillars) ----
  for (const o of dressing.obstacles) drawObstacle(c, o, theme);

  // room features
  if (room.chest && !room.chest.opened) drawChest(c, room.chest);
  if (room.chest && room.chest.opened) drawChestOpen(c, room.chest);
  if (room.bossChest){
    if (room.bossChest.opened) drawChestOpen(c, room.bossChest);
    else { drawChest(c, room.bossChest); // hoard marker: golden halo
      c.strokeStyle = 'rgba(255,215,0,'+(0.4+Math.sin(G.time*3)*0.25)+')'; c.lineWidth = 3;
      c.beginPath(); c.arc(room.bossChest.x, room.bossChest.y, 30, 0, 7); c.stroke(); }
  }
  if (room.fountain) drawFountain(c, room.fountain, room.fountain.used);
  if (room.shrine) drawShrine(c, room.shrine, room.shrine.used);
  if (room.fortune) drawFortuneWheelMap(c, room.fortune, room.fortune.used);
  if (room.portal) drawPortal(c, room.portal);
  if (room.exitPortal && !room.exitPortal.used) drawExitPortal(c, room.exitPortal);
  if (room.type===RoomType.GATE && room.gateShop) drawGateShopNpc(c, room.gateShop);
  // the huge boss door (gate rooms) and the sealed heart (boss room before the dice quota is met)
  if (room.type===RoomType.GATE) drawGateDoor(c, room);
  if (room.type===RoomType.BOSS && room.sealed) drawBossSeal(c);

  // drops: glowing pickups (each player only sees their own + shared drops in co-op)
  const myDropId = Net.mode==='guest' ? Net.myId : 'host';
  for (const dr of G.drops){
    const own = dr.owner!=null ? dr.owner : dr.own;
    if (own && own!==myDropId) continue;
    const bob2 = Math.sin(dr.t*5)*3, dy2 = dr.y + bob2;
    c.shadowBlur = 8;
    if (dr.item.kind==='potion'){
      const pc = dr.item.ptype==='heal' ? '#e05555' : '#5577e0';
      c.shadowColor = pc; c.fillStyle = pc;
      c.beginPath(); c.arc(dr.x, dy2, 6, 0, 7); c.fill();
      c.shadowBlur = 0; c.fillStyle = '#d8d2c4'; c.fillRect(dr.x-2, dy2-10, 4, 4);
    } else if (dr.item.kind==='scroll'){
      c.shadowColor = '#c9a227'; c.fillStyle = '#e8d9a0';
      c.fillRect(dr.x-7, dy2-5, 14, 10);
      c.shadowBlur = 0;
      c.strokeStyle = '#c9a227'; c.strokeRect(dr.x-7, dy2-5, 14, 10);
    } else {
      const rc = rarColor(dr.item.rarity);
      c.shadowColor = rc; c.fillStyle = rc;
      c.beginPath();
      c.moveTo(dr.x, dy2-8); c.lineTo(dr.x+7, dy2); c.lineTo(dr.x, dy2+8); c.lineTo(dr.x-7, dy2);
      c.closePath(); c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.stroke();
    }
  }

  // clouds (under entities)
  for (const cl of G.clouds){
    if (cl.t<0) { c.strokeStyle=cl.color; c.setLineDash([6,6]); c.beginPath(); c.arc(cl.x,cl.y,cl.radius,0,7); c.stroke(); c.setLineDash([]); continue; }
    if (cl.comet && !cl.mapRain){ // cometstorm: no permanent red zone — just a faint flickering ember rim
      c.globalAlpha = .16 + .07*Math.sin(G.time*2.3);
      c.strokeStyle = cl.color; c.lineWidth = 2; c.setLineDash([10,16]);
      c.beginPath(); c.arc(cl.x,cl.y,cl.radius,0,7); c.stroke(); c.setLineDash([]);
      c.globalAlpha = .05;
      c.fillStyle = cl.color;
      c.beginPath(); c.arc(cl.x,cl.y,cl.radius,0,7); c.fill();
      c.globalAlpha = 1;
      continue;
    }
    c.globalAlpha = .28;
    c.fillStyle = cl.color;
    c.beginPath(); c.arc(cl.x,cl.y,cl.radius,0,7); c.fill();
    c.globalAlpha = 1;
  }

  // mobs
  for (const m of G.mobs) drawMob(c, m);
  // minions (with HP bar and a fade-out when their time runs short)
  for (const mn of G.minions){
    const fade = mn.life < 3 ? Math.max(.3, mn.life/3) : 1;
    c.globalAlpha = fade;
    if (!drawMinionArt(c, mn)){
    c.fillStyle = mn.color;
    c.beginPath(); c.arc(mn.x,mn.y,mn.r*ENT_SCALE,0,7); c.fill();
    c.strokeStyle='#0006'; c.stroke();
    c.fillStyle='#fff'; c.beginPath(); c.arc(mn.x-2,mn.y-2,1.6,0,7); c.fill();
    }
    if (mn.hp < mn.maxHp){
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(mn.x-10, mn.y-mn.r-8, 20, 3);
      c.fillStyle = '#6fe86f'; c.fillRect(mn.x-10, mn.y-mn.r-8, 20*Math.max(0, mn.hp/mn.maxHp), 3);
    }
    if (mn.life < 3){
      c.strokeStyle = 'rgba(200,180,120,.5)'; c.lineWidth = 1;
      c.beginPath(); c.arc(mn.x, mn.y, mn.r+3, -Math.PI/2, -Math.PI/2 + (mn.life/3)*Math.PI*2); c.stroke();
    }
    c.globalAlpha = 1;
  }
  // spell-cast strikes: telegraph on the caster's own screen
  for (const st of G.strikes){
    if (st.t < st.delay){
      c.strokeStyle = st.color; c.lineWidth = 2;
      c.setLineDash([5,5]); c.globalAlpha = .5 + Math.sin(G.time*12)*.3;
      c.beginPath(); c.arc(st.x, st.y, st.radius*(0.4 + 0.6*(st.t/st.delay)), 0, 7); c.stroke();
      c.setLineDash([]); c.globalAlpha = 1;
    }
  }
  // spell-cast walls (burning/blocking lines)
  for (const w of G.walls){
    const a = Math.min(1, (w.life - w.t)/1);
    c.globalAlpha = a;
    for (const pt of w.pts){
      if (w.zoneR){ // element aura zone: a breathing tinted disc + dashed ring
        c.globalAlpha = a * (.09 + .04*Math.sin(G.time*3 + pt.x*.07));
        c.fillStyle = w.color;
        c.beginPath(); c.arc(pt.x, pt.y, w.zoneR, 0, 7); c.fill();
        c.globalAlpha = a * .32;
        c.setLineDash([4,7]); c.strokeStyle = w.color; c.lineWidth = 1;
        c.beginPath(); c.arc(pt.x, pt.y, w.zoneR*(.95 + .04*Math.sin(G.time*2.4 + pt.y*.05)), 0, 7); c.stroke();
        c.setLineDash([]);
        c.globalAlpha = a;
      }
      if (w.block){
        c.fillStyle = shade(w.color, -0.15);
        c.fillRect(pt.x-10, pt.y-16, 20, 24);
        c.strokeStyle = 'rgba(0,0,0,.5)'; c.strokeRect(pt.x-10, pt.y-16, 20, 24);
      } else {
        const fl = Math.sin(G.time*10 + pt.x)*2;
        c.fillStyle = w.color;
        c.beginPath(); c.moveTo(pt.x-7, pt.y+8); c.quadraticCurveTo(pt.x-9, pt.y-8, pt.x, pt.y-16-fl); c.quadraticCurveTo(pt.x+9, pt.y-8, pt.x+7, pt.y+8); c.fill();
        c.globalAlpha = a*.5; c.fillStyle = '#fff';
        c.beginPath(); c.arc(pt.x, pt.y-6-fl, 2.5, 0, 7); c.fill();
        c.globalAlpha = a;
      }
    }
    c.globalAlpha = 1;
  }
  // mines (armed traps)
  for (const mi of G.mines){
    const pulse = mi.t < mi.arm ? .5 : .5 + Math.sin(G.time*8)*.35;
    c.globalAlpha = pulse;
    c.fillStyle = mi.color;
    c.beginPath(); c.arc(mi.x, mi.y, 6, 0, 7); c.fill();
    c.strokeStyle = mi.color; c.lineWidth = 1;
    c.beginPath(); c.arc(mi.x, mi.y, 10, 0, 7); c.stroke();
    c.globalAlpha = 1;
  }
  // orbiting blades
  for (const o of G.orbits){
    for (let b=0;b<o.blades;b++){
      const a = o.ang + b*Math.PI*2/o.blades;
      const bx = G.player.x+Math.cos(a)*o.radius, by = G.player.y+Math.sin(a)*o.radius;
      c.save();
      c.translate(bx, by); c.rotate(a + G.time*9);
      c.shadowColor = o.color; c.shadowBlur = 6;
      c.fillStyle = o.color;
      c.fillRect(-2, -9, 4, 18); // blade
      c.shadowBlur = 0;
      c.restore();
    }
  }
  // player
  drawPlayer(c, p);
  // remote players (co-op)
  if (Net.mode==='host'){
    for (const id in Net.guests){
      const g = Net.guests[id];
      if (g.dead && !g.reviveT) continue; // gone for good
      drawCharacter(c, g.x, g.y, 15, charLook(BODIES_BY_NAME[g.bodyName]||{name:'Wretch',color:'#8fa890'}), g.aim||0, g.walk||0, { aura:'#7fd4a8' });
      c.fillStyle='#a8f0c8'; c.font='10px sans-serif'; c.textAlign='center';
      c.fillText(g.name||'Ally', g.x, g.y-24);
      if (g.dead){
        c.fillStyle='#ffd700'; c.font='bold 11px sans-serif'; c.textAlign='center';
        c.fillText('DOWN'+(g.reviveT ? ' '+Math.ceil(g.reviveT)+'s' : ''), g.x, g.y-38);
      }
    }
  } else if (Net.mode==='guest' && Net.remotePlayer){
    const rp = Net.remotePlayer;
    drawCharacter(c, rp.x, rp.y, 20, charLook(BODIES_BY_NAME[rp.name]||{name:'Wretch',color:'#8fa890'}), rp.aim||0, rp.walk||0, { aura:'#c9a227' });
    if (rp.dead){
      c.fillStyle='#ffd700'; c.font='bold 11px sans-serif'; c.textAlign='center';
      c.fillText('DOWN'+(rp.rev ? ' '+Math.ceil(rp.rev)+'s' : ''), rp.x, rp.y-38);
    }
  }

  // projectiles (own + remote mob + mirrored co-op spells) — glowing core with a motion trail
  for (const pr of G.projectiles.concat(G.mobProjs||[], G.fxProjectiles||[])){
    if (pr.spear){
      // godlance: a golden spear — dark shaft, shining head, triangle aura
      const a = Math.atan2(pr.vy||0, pr.vx||1);
      c.save(); c.translate(pr.x, pr.y); c.rotate(a);
      c.globalCompositeOperation = 'lighter';
      drawGlow(c, 0, 0, pr.size*3.2, '#ffd700', .9);
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#8a6a1e'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-pr.size*2.6, 0); c.lineTo(-pr.size*.4, 0); c.stroke();
      c.shadowColor = '#ffd700'; c.shadowBlur = 14;
      c.fillStyle = '#ffd700';
      c.beginPath(); c.moveTo(pr.size*1.8, 0); c.lineTo(-pr.size*.5, -pr.size*.62); c.lineTo(-pr.size*.5, pr.size*.62); c.closePath(); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(pr.size*1.8, 0); c.lineTo(-pr.size*.2, -pr.size*.2); c.lineTo(-pr.size*.2, pr.size*.2); c.closePath(); c.fill();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,215,0,.75)'; c.lineWidth = 1.6;
      c.save(); c.rotate(-G.time*4);
      c.beginPath();
      for (let k=0;k<3;k++){ const t = k*2.094, tx = Math.cos(t)*pr.size*2.6, ty = Math.sin(t)*pr.size*2.6; if (k) c.lineTo(tx,ty); else c.moveTo(tx,ty); }
      c.closePath(); c.stroke();
      c.restore();
      c.globalCompositeOperation = 'source-over';
      c.restore();
      if (G.state==='playing' && G.particles.length < 180 && R.chance(.4)) G.particles.push({ x:pr.x, y:pr.y, vx:R.f(-14,14), vy:R.f(-14,14), t:0, dur:R.f(.25,.45), color:'#ffd700', size:R.f(1,2.4), glow:true, drag:.92 });
      continue;
    }
    if (pr.antimat){
      // antimatter missile: a black shining dart with a violet gleam
      const a = Math.atan2(pr.vy||0, pr.vx||1);
      c.save(); c.translate(pr.x, pr.y); c.rotate(a);
      c.globalCompositeOperation = 'lighter';
      drawGlow(c, 0, 0, pr.size*2.6, '#b090ff', .55);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#0a0812';
      c.beginPath(); c.moveTo(pr.size*1.7, 0); c.quadraticCurveTo(0, -pr.size*.8, -pr.size*1.9, 0); c.quadraticCurveTo(0, pr.size*.8, pr.size*1.7, 0); c.closePath(); c.fill();
      c.strokeStyle = '#e8e0ff'; c.lineWidth = 1.4; c.shadowColor = '#b090ff'; c.shadowBlur = 8;
      c.beginPath(); c.moveTo(pr.size*1.7, 0); c.quadraticCurveTo(0, -pr.size*.8, -pr.size*1.9, 0); c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(pr.size*.5, 0, pr.size*.22, 0, 7); c.fill();
      c.restore();
      if (G.state==='playing' && G.particles.length < 180 && R.chance(.45)) G.particles.push({ x:pr.x, y:pr.y, vx:R.f(-10,10), vy:R.f(-10,10), t:0, dur:R.f(.2,.4), color:'#b090ff', size:R.f(1,2), glow:true, drag:.9 });
      continue;
    }
    if (pr.vx || pr.vy){
      const tl = Math.hypot(pr.vx||0, pr.vy||0)*0.06 + 6;
      const a = Math.atan2(pr.vy||0, pr.vx||0);
      const tx = pr.x - Math.cos(a)*tl, ty = pr.y - Math.sin(a)*tl;
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = .45;
      c.strokeStyle = pr.color; c.lineWidth = pr.size*1.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(pr.x, pr.y); c.lineTo(tx, ty); c.stroke();
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    drawGlow(c, pr.x, pr.y, pr.size*2.4, pr.color, .8);
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(pr.x,pr.y,pr.size*.4,0,7); c.fill();
    // occasional spark shed from the projectile
    if (G.state==='playing' && G.particles.length < 180 && R.chance(.15)) G.particles.push({ x:pr.x, y:pr.y, vx:R.f(-20,20), vy:R.f(-20,20), t:0, dur:R.f(.2,.4), color:pr.color, size:R.f(1,2.5), glow:true, drag:.92 });
  }
  // effects
  for (const e of G.effects){
    const f = e.t/e.dur;
    if (e.type==='slash'){
      c.strokeStyle = e.color; c.lineWidth = 5*(1-f)+1;
      c.beginPath(); c.arc(e.x,e.y,e.reach*.8, e.ang-e.arc/2, e.ang+e.arc/2); c.stroke();
    } else if (e.type==='hand'){
      // Godhand: a giant divine palm slapping down through the arc
      const prog = clamp(f, 0, 1), p2 = prog*prog*(3-2*prog);
      const a = e.ang - e.arc/2 + e.arc*p2;
      const px = e.x + Math.cos(a)*e.reach*.8, py = e.y + Math.sin(a)*e.reach*.8;
      const s = e.reach*.45;
      // radiant trail along the part of the arc already swept
      c.globalAlpha = .4*(1-prog*.7);
      c.strokeStyle = e.color; c.lineWidth = s*.7;
      c.shadowColor = e.color; c.shadowBlur = 16;
      c.beginPath(); c.arc(e.x, e.y, e.reach*.8, e.ang - e.arc/2, Math.max(e.ang - e.arc/2 + .01, a)); c.stroke();
      c.shadowBlur = 0; c.globalAlpha = 1;
      // the palm: fingers lead the slap, thumb on the trailing side
      c.save();
      c.translate(px, py); c.rotate(a);
      c.shadowColor = e.color; c.shadowBlur = 22;
      c.fillStyle = '#fff7dc';
      c.beginPath(); c.ellipse(0, -s*.15, s*.5, s*.55, 0, 0, 7); c.fill();            // palm
      for (let fi=-1.5; fi<=1.5; fi++){
        c.beginPath(); c.ellipse(fi*s*.26, s*.42, s*.12, s*.38, fi*.09, 0, 7); c.fill(); // four fingers
      }
      c.beginPath(); c.ellipse(-s*.52, -s*.2, s*.15, s*.3, -.9, 0, 7); c.fill();      // thumb
      c.shadowBlur = 0;
      c.strokeStyle = e.color; c.lineWidth = 2; c.globalAlpha = .85;
      c.beginPath(); c.ellipse(0, -s*.15, s*.5, s*.55, 0, 0, 7); c.stroke();
      for (let fi=-1.5; fi<=1.5; fi++){
        c.beginPath(); c.ellipse(fi*s*.26, s*.42, s*.12, s*.38, fi*.09, 0, 7); c.stroke();
      }
      c.globalAlpha = 1;
      c.restore();
    } else if (e.type==='comet'){
      // Cometstorm: a meteor wreathed in fire falls slowly from the sky
      const prog = clamp(f, 0, 1), ease = prog*prog;
      const hx = e.x, hy = e.y - 300*(1-ease);
      // landing telegraph on the ground
      c.globalAlpha = .25 + .35*prog;
      c.strokeStyle = e.color; c.lineWidth = 2; c.setLineDash([6,8]);
      c.beginPath(); c.arc(e.x, e.y, 46*(1-prog*.4), 0, 7); c.stroke(); c.setLineDash([]);
      c.globalAlpha = 1;
      // embers shed along the fall
      if (G.state==='playing' && G.particles.length < 220){
        for (let i=0;i<2;i++) G.particles.push({ x:hx+R.f(-7,7), y:hy+R.f(-12,4), vx:R.f(-34,34), vy:R.f(-14,26), t:0, dur:R.f(.3,.7), color:R.pick(['#ffd27a','#ff9a3c','#ff5f2e']), size:R.f(1.5,3.5), glow:true, drag:.94, soft:true });
      }
      // the fire tail: a layered, flickering tapered streak pointing back up to the sky
      c.save();
      c.globalCompositeOperation = 'lighter';
      const tail = 150 + 55*Math.sin(G.time*9 + hx);
      const grad = c.createLinearGradient(hx, hy, hx, hy - tail);
      grad.addColorStop(0, 'rgba(255,240,190,.95)');
      grad.addColorStop(.35, 'rgba(255,150,50,.55)');
      grad.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(hx-9, hy-6);
      c.quadraticCurveTo(hx-26 + R.f(-6,6), hy-tail*.4, hx-4 + R.f(-9,9), hy-tail);
      c.lineTo(hx+4 + R.f(-9,9), hy-tail);
      c.quadraticCurveTo(hx+26 + R.f(-6,6), hy-tail*.4, hx+9, hy-6);
      c.closePath(); c.fill();
      // outer aura of the head
      const aur = c.createRadialGradient(hx, hy, 2, hx, hy, 34);
      aur.addColorStop(0, 'rgba(255,190,90,.5)');
      aur.addColorStop(1, 'rgba(255,80,30,0)');
      c.fillStyle = aur;
      c.beginPath(); c.arc(hx, hy, 34, 0, 7); c.fill();
      c.restore();
      // the meteor head: a dark rock with a molten rim and a white-hot heart
      c.save();
      c.translate(hx, hy); c.rotate(Math.sin(G.time*7 + hx)*.14);
      c.shadowColor = e.color; c.shadowBlur = 24;
      c.fillStyle = '#3a2418';
      c.beginPath(); c.ellipse(0, 0, 13, 16, 0, 0, 7); c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = e.color; c.lineWidth = 3; c.globalAlpha = .9;
      c.beginPath(); c.ellipse(0, 0, 13, 16, 0, 0, 7); c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = '#ff8a3a';
      c.beginPath(); c.ellipse(0, 6, 7, 6, 0, 0, 7); c.fill();
      c.fillStyle = '#fff3d0';
      c.beginPath(); c.arc(0, 8, 3.2, 0, 7); c.fill();
      c.restore();
    } else if (e.type==='firering'){
      // Cometstorm impact: a double flame ring propagating to the edge of the zone
      const prog = clamp(f, 0, 1);
      const rr = 20 + ((e.maxR||380)-20)*prog;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.shadowColor = e.color; c.shadowBlur = 22;
      c.globalAlpha = (1-prog)*.9;
      c.strokeStyle = e.color; c.lineWidth = 14*(1-prog)+3; c.lineCap = 'round';
      c.beginPath();
      for (let a2=0; a2<=7.001; a2+=.3){
        const wr = rr + Math.sin(a2*5 + G.time*14)*6;
        const px2 = e.x+Math.cos(a2)*wr, py2 = e.y+Math.sin(a2)*wr;
        if (a2===0) c.moveTo(px2,py2); else c.lineTo(px2,py2);
      }
      c.stroke();
      c.globalAlpha = (1-prog)*.85;
      c.strokeStyle = '#ffe9a8'; c.lineWidth = 4*(1-prog)+1;
      c.beginPath(); c.arc(e.x, e.y, rr, 0, 7); c.stroke();
      c.globalAlpha = (1-prog)*.22;
      c.fillStyle = e.color;
      c.beginPath(); c.arc(e.x, e.y, rr, 0, 7); c.fill();
      c.shadowBlur = 0;
      c.restore();
    } else if (e.type==='omega'){
      // Omega Point: a golden omega blooms out of the caster, vibrates, then bursts
      const grow = clamp(e.t/.65, 0, 1);
      const vibe = clamp((e.t-.65)/Math.max(.01,(e.dur-.65)), 0, 1);
      const ease = grow*grow*(3-2*grow);
      const R2 = e.radius*(.08 + .92*ease);
      const jit = vibe*vibe*12;
      const jx = R.f(-jit,jit), jy = R.f(-jit,jit);
      if (grow < 1){ // halo ring racing ahead of the symbol while it blooms
        c.globalAlpha = .35*(1-grow*.5);
        c.strokeStyle = e.color; c.lineWidth = 2;
        c.beginPath(); c.arc(e.x, e.y, R2*1.12, 0, 7); c.stroke();
        c.globalAlpha = 1;
      }
      c.save();
      c.translate(e.x+jx, e.y+jy);
      c.globalAlpha = .8 + .2*Math.sin(G.time*(20+40*vibe));
      c.shadowColor = e.color; c.shadowBlur = 18 + 34*vibe;
      c.strokeStyle = e.color;
      c.lineWidth = Math.max(3, R2*.03)*(1+vibe*.6);
      c.lineCap = 'round';
      const r0 = R2*.6, gapA = .5;
      const aL = Math.PI/2 + gapA, aR = Math.PI/2 - gapA;
      const Lx = Math.cos(aL)*r0, Ly = Math.sin(aL)*r0;
      const Rx = Math.cos(aR)*r0, Ry = Math.sin(aR)*r0;
      c.beginPath();
      c.moveTo(Lx - r0*.3, Ly + r0*.14);   // left foot serif
      c.lineTo(Lx, Ly);
      c.arc(0, 0, r0, aL, aR + Math.PI*2); // the omega body, open at the bottom
      c.lineTo(Rx + r0*.3, Ry + r0*.14);   // right foot serif
      c.stroke();
      c.globalAlpha = .45;                  // inner echo of the symbol
      c.lineWidth = Math.max(1.5, R2*.012);
      c.beginPath();
      c.moveTo(Math.cos(aL)*r0*.72, Math.sin(aL)*r0*.72);
      c.arc(0, 0, r0*.72, aL, aR + Math.PI*2);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = '#fff8d8';              // white-hot heart
      c.beginPath(); c.arc(0, 0, Math.max(2, R2*.045)*(1+vibe), 0, 7); c.fill();
      c.restore();
      if (G.state==='playing' && vibe > 0 && G.particles.length < 200 && R.chance(.6)){ // crackle while it strains
        const a = R.f(0, 7);
        G.particles.push({ x:e.x+jx+Math.cos(a)*R2*.65, y:e.y+jy+Math.sin(a)*R2*.65, vx:R.f(-50,50), vy:R.f(-50,50), t:0, dur:R.f(.2,.45), color:R.pick([e.color,'#fff3c0']), size:R.f(1.5,3), glow:true, drag:.92, soft:true });
      }
    } else if (e.type==='nova'){
      c.strokeStyle = e.color; c.lineWidth = 8*(1-f)+2; c.globalAlpha = 1-f;
      c.beginPath(); c.arc(e.x,e.y,e.radius*f,0,7); c.stroke(); c.globalAlpha = 1;
    } else if (e.type==='leap'){
      // arced hop trail: a glowing streak from take-off to landing + landing ring
      c.globalAlpha = (1-f)*.9;
      c.strokeStyle = e.color; c.lineWidth = 7*(1-f)+1.5;
      c.shadowColor = e.color; c.shadowBlur = 12;
      c.beginPath();
      c.moveTo(e.x0, e.y0);
      c.quadraticCurveTo((e.x0+e.x)/2, (e.y0+e.y)/2 - 46, e.x, e.y);
      c.stroke();
      c.globalAlpha = (1-f)*.55;
      c.beginPath(); c.arc(e.x, e.y, (e.radius||110)*(0.25+f*.6), 0, 7); c.stroke();
      c.shadowBlur = 0; c.globalAlpha = 1;
    } else if (e.type==='ring'){
      c.strokeStyle = e.color; c.lineWidth=3; c.globalAlpha=1-f;
      c.beginPath(); c.arc(e.x,e.y,e.radius*(0.5+f*.5),0,7); c.stroke(); c.globalAlpha=1;
    } else if (e.type==='strike'){
      // incoming strike: telegraph circle, then the bolt
      if (e.t < (e.delay||.5)){
        c.strokeStyle = e.color; c.lineWidth = 2;
        c.setLineDash([5,5]); c.globalAlpha = .5 + Math.sin(G.time*12)*.3;
        c.beginPath(); c.arc(e.x, e.y, e.radius*(0.4 + 0.6*(e.t/(e.delay||.5))), 0, 7); c.stroke();
        c.setLineDash([]); c.globalAlpha = 1;
      } else {
        const bf = (e.t-(e.delay||.5))/Math.max(.01,(e.dur-(e.delay||.5)));
        c.globalAlpha = 1-bf;
        c.strokeStyle = e.color; c.lineWidth = 6*(1-bf)+1; c.shadowColor = e.color; c.shadowBlur = 12;
        c.beginPath(); c.moveTo(e.x+R.f(-18,18), e.y-260);
        c.lineTo(e.x+R.f(-10,10), e.y-170); c.lineTo(e.x+R.f(-8,8), e.y-90); c.lineTo(e.x, e.y); c.stroke();
        c.beginPath(); c.arc(e.x, e.y, e.radius*.5*(0.5+bf*.5), 0, 7); c.stroke();
        c.shadowBlur = 0; c.globalAlpha = 1;
      }
    } else if (e.type==='chain'){
      c.strokeStyle = e.color; c.lineWidth = 3*(1-f)+1; c.globalAlpha = 1-f;
      c.shadowColor = e.color; c.shadowBlur = 8;
      c.beginPath();
      for (let i=0;i<e.pts.length-1;i++){
        const a = e.pts[i], b2 = e.pts[i+1];
        c.moveTo(a.x, a.y);
        const mx2 = (a.x+b2.x)/2 + R.f(-12,12), my2 = (a.y+b2.y)/2 + R.f(-12,12);
        c.lineTo(mx2, my2); c.lineTo(b2.x, b2.y);
      }
      c.stroke(); c.shadowBlur = 0; c.globalAlpha = 1;
    } else if (e.type==='wall'){
      c.globalAlpha = (1-f)*.85;
      c.fillStyle = e.color || '#a08a68';
      c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1;
      for (const pt of (e.pts||[])){
        if (e.zoneR){
          c.globalAlpha = (1-f)*.1;
          c.beginPath(); c.arc(pt.x, pt.y, e.zoneR, 0, 7); c.fill();
          c.globalAlpha = (1-f)*.3;
          c.setLineDash([4,7]); c.strokeStyle = e.color || '#a08a68';
          c.beginPath(); c.arc(pt.x, pt.y, e.zoneR, 0, 7); c.stroke();
          c.setLineDash([]);
          c.globalAlpha = (1-f)*.85;
        }
        c.fillRect(pt.x-9, pt.y-13, 18, 26); c.strokeRect(pt.x-9, pt.y-13, 18, 26);
      }
      c.globalAlpha = 1;
    } else if (e.type==='strikeFlash'){
      c.globalAlpha = 1-f;
      c.fillStyle = e.color;
      c.beginPath(); c.arc(e.x, e.y, e.radius*(0.3+f*.7), 0, 7); c.fill();
      c.globalAlpha = 1-f*.7;
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(e.x, e.y, e.radius*.3*(1-f), 0, 7); c.fill();
      c.globalAlpha = 1;
    } else if (e.type==='godray'){
      // judgment beams: a fan of light from the room's top center onto each
      // victim, each beam bursting into a small explosion where it lands
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.shadowColor = e.color; c.shadowBlur = 14;
      c.globalAlpha = (1-f)*.9; c.fillStyle = e.color;
      c.beginPath(); c.arc(e.ox, e.oy, 8+f*6, 0, 7); c.fill();
      for (let i=0;i<e.beams.length;i++){
        const b = e.beams[i], delay = i*.03, bt = (e.t-delay)/.22;
        if (bt <= 0) continue;
        const grow = Math.min(1, bt);
        c.globalAlpha = (1-f)*.85;
        c.strokeStyle = e.color; c.lineWidth = 7*(1-f)+1.5;
        c.beginPath(); c.moveTo(e.ox, e.oy); c.lineTo(e.ox+(b.x-e.ox)*grow, e.oy+(b.y-e.oy)*grow); c.stroke();
        if (bt >= 1){
          const bf = Math.min(1, (e.t-delay-.22)/.3), ba = 1-bf;
          c.globalAlpha = ba*.9; c.fillStyle = e.color;
          c.beginPath(); c.arc(b.x, b.y, 17*(.4+bf), 0, 7); c.fill();
          c.globalAlpha = ba; c.fillStyle = '#fff';
          c.beginPath(); c.arc(b.x, b.y, 7*(.4+bf), 0, 7); c.fill();
        }
      }
      c.restore();
    } else if (e.type==='antimatCharge'){
      // phase 1: a zone of dark antimatter condenses while reality cracks around it
      const prog = e.t/e.dur;
      c.save();
      const g = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius);
      g.addColorStop(0, 'rgba(5,3,12,'+(.55*prog).toFixed(3)+')');
      g.addColorStop(.7, 'rgba(30,18,60,'+(.4*prog).toFixed(3)+')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(e.x, e.y, e.radius, 0, 7); c.fill();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(176,144,255,'+(.45+.35*Math.sin(G.time*20)).toFixed(3)+')';
      c.lineWidth = 1.5;
      for (let i=0;i<7;i++){
        const ca = i*.897 + G.time*1.7, r0 = e.radius*(.45+.3*Math.sin(G.time*13+i*2.1));
        let px = e.x+Math.cos(ca)*r0, py = e.y+Math.sin(ca)*r0;
        c.beginPath(); c.moveTo(px, py);
        for (let s=0;s<3;s++){ px += Math.cos(ca+R.f(-1,1))*e.radius*.12; py += Math.sin(ca+R.f(-1,1))*e.radius*.12; c.lineTo(px, py); }
        c.stroke();
      }
      c.strokeStyle = 'rgba(232,224,255,'+(.6*prog).toFixed(3)+')'; c.lineWidth = 2;
      c.beginPath(); c.arc(e.x, e.y, e.radius*.55*prog + Math.sin(G.time*17)*3, 0, 7); c.stroke();
      c.restore();
    } else if (e.type==='antimatBurst'){
      // phase 2: dark ring blowing outward with a white core
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 1-f;
      c.strokeStyle = '#b090ff'; c.lineWidth = 10*(1-f)+2; c.shadowColor = '#b090ff'; c.shadowBlur = 16;
      c.beginPath(); c.arc(e.x, e.y, e.radius*(.3+f*.9), 0, 7); c.stroke();
      c.fillStyle = '#fff'; c.globalAlpha = (1-f)*.8;
      c.beginPath(); c.arc(e.x, e.y, 26*(1-f), 0, 7); c.fill();
      c.restore();
    }
  }
  // particles — bright sparks & puffs render additively for a glowing look
  for (const pa of G.particles){
    const lf = 1-pa.t/pa.dur;
    if (pa.glow || pa.soft){
      drawGlow(c, pa.x, pa.y, pa.size*2.2, pa.color, lf * (pa.soft ? .3 : .8));
    } else {
      c.globalAlpha = lf;
      c.fillStyle = pa.color;
      c.fillRect(pa.x-pa.size/2, pa.y-pa.size/2, pa.size, pa.size);
      c.globalAlpha = 1;
    }
  }
  // ambient dust motes drifting through the room (only when the air isn't already busy)
  if (G.state==='playing' && G.particles.length < 80 && R.chance(.10)){
    G.particles.push({ x:R.f(CV.wall, CV.w-CV.wall), y:R.f(CV.wall, CV.h-CV.wall),
      vx:R.f(-6,6), vy:R.f(-14,-4), t:0, dur:R.f(2.5,4.5), color:'#8a7aa8', size:R.f(1,2), soft:true, drag:1 });
  }
  // portal prompt auto-cancels when the player steps away or the gate is spent.
  // It checks the feature object the prompt was opened FOR (wandering gate OR the
  // boss-floor exit gate) — in the boss room room.portal is null, and checking it
  // instead used to slam the descend prompt shut one frame after it opened.
  if (G.portalPromptOpen){
    const pt = G.portalPromptPt;
    if (!pt || pt.used || dist(G.player.x, G.player.y, pt.x, pt.y) > 90) closePortalPrompt();
  }
  // lighting & vignette
  drawLighting(c, room);
  // texts
  c.textAlign='center';
  for (const t of G.texts){
    c.globalAlpha = 1-t.t/0.9;
    c.font = (t.bold?'bold ':'')+t.size+'px sans-serif';
    c.fillStyle = t.color;
    c.strokeStyle = '#000'; c.lineWidth=2;
    c.strokeText(t.str, t.x, t.y); c.fillText(t.str, t.x, t.y);
    c.globalAlpha = 1;
  }
  // boss: a big health bar across the top of the screen
  const boss = G.mobs.find(m=>m.isBoss);
  if (boss) drawBossBar(c, boss);
  c.restore();
}

/* ------------------- Boss: big HP bar across the top of the screen ------------------- */
function drawBossBar(c, boss){
  const W = Math.min(640, CV.w-160), H = 22, x = (CV.w-W)/2, y = 18;
  const f = clamp(boss.hp/Math.max(1,boss.maxHp), 0, 1);
  const bc = boss.color || '#c9a227';
  c.save();
  // name + rarity above the bar
  c.font = 'bold 15px sans-serif'; c.textAlign = 'center';
  const title = boss.name + ((boss.rar||0) >= 2 ? '  ·  '+RARITIES[boss.rar].name : '');
  if (boss.archLabel){
    c.font = 'bold 9px sans-serif'; c.strokeStyle = '#000'; c.lineWidth = 2.5; c.fillStyle = '#8878aa';
    c.strokeText(boss.archLabel, CV.w/2, y+H+13); c.fillText(boss.archLabel, CV.w/2, y+H+13);
  }
  c.strokeStyle = '#000'; c.lineWidth = 3; c.fillStyle = '#ffd700';
  c.strokeText(title, CV.w/2, y-5); c.fillText(title, CV.w/2, y-5);
  // frame
  c.fillStyle = 'rgba(0,0,0,.7)';
  if (c.roundRect){ c.beginPath(); c.roundRect(x-3, y-3, W+6, H+6, 6); c.fill(); } else c.fillRect(x-3, y-3, W+6, H+6);
  c.strokeStyle = bc; c.lineWidth = 2;
  if (c.roundRect){ c.beginPath(); c.roundRect(x-3, y-3, W+6, H+6, 6); c.stroke(); } else c.strokeRect(x-3, y-3, W+6, H+6);
  // fill
  if (f > 0){
    const g = c.createLinearGradient(x, y, x, y+H);
    g.addColorStop(0, shade(bc,.35)); g.addColorStop(1, shade(bc,-.3));
    c.fillStyle = g;
    if (c.roundRect){ c.beginPath(); c.roundRect(x, y, Math.max(3, W*f), H, 4); c.fill(); } else c.fillRect(x, y, Math.max(3, W*f), H);
  }
  // hp numbers
  c.font = 'bold 11px sans-serif'; c.strokeStyle = '#000'; c.lineWidth = 2.5; c.fillStyle = '#fff';
  const txt = Math.ceil(Math.max(0,boss.hp))+' / '+Math.ceil(boss.maxHp);
  c.strokeText(txt, CV.w/2, y+H-7); c.fillText(txt, CV.w/2, y+H-7);
  c.restore();
}

function drawPlayer(c, p){
  const br = p.body.rarity||0;
  drawCharacter(c, p.x, p.y, p.r*ENT_SCALE*(1 + br*0.022), charLook(p.body.archetype), p.aim, p.walk||0, { aura: p.soul ? rarColor(p.soul.rarity) : null, swing: p.atkCd>0 ? 1 - p.atkCd/0.45 : 0, rar: br, tags: p.body.archetype.tags||[] });
  if (p.downed){
    const pulse = .45 + Math.sin(G.time*5)*.3;
    c.strokeStyle = 'rgba(255,215,0,'+pulse+')'; c.lineWidth = 3;
    c.beginPath(); c.arc(p.x, p.y, p.r*ENT_SCALE + 10 + Math.sin(G.time*5)*3, 0, 7); c.stroke();
    c.fillStyle = '#ffd700'; c.font = 'bold 13px sans-serif'; c.textAlign = 'center';
    c.fillText('REVIVING '+Math.max(0, Math.ceil(p.reviveT||0))+'s', p.x, p.y - p.r*ENT_SCALE - 16);
  }
}

/* ------------------- Character design system ------------------- */
function drawCharacter(c, x, y, r, look, aim, walk, opts={}){
  const t = opts.time !== undefined ? opts.time : G.time;
  const bob = Math.abs(Math.sin(walk||0))*2.5;
  const skin = '#e8c39a';
  const cloth = look.color || '#8a8a8a';
  const step = Math.sin((walk||0)*2)*3;
  const by = y - bob - r*.15; // torso center
  // shadow
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.beginPath(); c.ellipse(x, y+r*.9, r*.95, r*.35, 0, 0, 7); c.fill();
  // legs
  c.fillStyle = shade(cloth, -.45);
  c.beginPath(); c.ellipse(x-r*.3, y+r*.55, r*.2, r*.28+Math.max(0,step), 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(x+r*.3, y+r*.55, r*.2, r*.28+Math.max(0,-step), 0, 0, 7); c.fill();
  // cape
  if (look.cape){
    c.fillStyle = '#7a2a3a';
    c.beginPath();
    c.moveTo(x-r*.5, by-r*.25);
    c.quadraticCurveTo(x-Math.cos(aim)*r*.85 - r*.2, by+r*.25, x-r*.35, by+r*.8);
    c.lineTo(x+r*.35, by+r*.8);
    c.quadraticCurveTo(x+Math.cos(aim)*r*.45 + r*.2, by+r*.25, x+r*.5, by-r*.25);
    c.fill();
    c.strokeStyle='rgba(0,0,0,.3)'; c.lineWidth=1; c.stroke();
  }
  // torso
  const tg = c.createLinearGradient(x-r*.6, by-r*.5, x+r*.5, by+r*.6);
  tg.addColorStop(0, shade(cloth,.3)); tg.addColorStop(1, shade(cloth,-.25));
  c.fillStyle = tg;
  c.beginPath(); c.ellipse(x, by+r*.12, r*.52, r*.6, 0, 0, 7); c.fill();
  c.strokeStyle='rgba(0,0,0,.35)'; c.lineWidth=1.5; c.stroke();
  // belt + chest emblem
  c.fillStyle = shade(cloth,-.55); c.fillRect(x-r*.45, by+r*.42, r*.9, r*.15);
  c.fillStyle = shade(cloth,.5);
  c.beginPath(); c.arc(x, by, r*.13, 0, 7); c.fill();
  // weapon (swings with attack)
  drawWeapon(c, x, by, r, look.weapon, aim, opts.swing||0, t);
  // head
  const hx = x + Math.cos(aim)*r*.14, hy = by - r*.66;
  const hg = c.createRadialGradient(hx-2, hy-3, 1, hx, hy, r*.5);
  hg.addColorStop(0, shade(skin,.18)); hg.addColorStop(1, shade(skin,-.18));
  c.fillStyle = hg;
  c.beginPath(); c.arc(hx, hy, r*.42, 0, 7); c.fill();
  c.strokeStyle='rgba(0,0,0,.3)'; c.lineWidth=1; c.stroke();
  // eyes
  const exo = Math.cos(aim)*1.8, eyo = Math.sin(aim)*1.8;
  if (look.head!=='mask' && look.head!=='plague'){
    c.fillStyle='#1d2030';
    c.beginPath(); c.arc(hx-2.2+exo, hy+eyo, 1.4, 0, 7); c.arc(hx+2.2+exo, hy+eyo, 1.4, 0, 7); c.fill();
  }
  drawHeadgear(c, hx, hy, r, look.head, cloth, aim);
  // soul aura — soft additive glow + ring
  if (opts.aura){
    drawGlow(c, x, y-bob*.4, r*1.9, opts.aura, .2);
    c.strokeStyle = opts.aura; c.globalAlpha = .7; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x, y-bob*.4, r+4+Math.sin(t*3)*1.5, 0, 7); c.stroke();
    c.globalAlpha = 1;
  }
  // body rarity flair: the rarer the body, the more unique its look,
  // detail and idle animation (theme comes from the body's tags)
  drawBodyFlair(c, x, y, by, hx, hy, r, opts.rar||0, look, aim, t, opts.tags||[]);
}

/* body rarity flair - one visual tier per rarity band, animated to fit the
   body's theme: arcane sparks for magic bodies, spirit wisps for summoners,
   a weapon glint for physical fighters. */
function drawBodyFlair(c, x, y, by, hx, hy, r, rar, look, aim, t, tags){
  if (!rar || rar < 2) return;
  const rc = rarColor(rar);
  const isMagic = tags.includes('magic'), isSummoner = tags.includes('summoner'), isPhys = tags.includes('phys');
  // 'Ok'+: pauldrons tinted with the rarity color
  c.fillStyle = rc; c.globalAlpha = .75;
  c.beginPath(); c.ellipse(x-r*.52, by-r*.34, r*.17, r*.11, -.5, 0, 7); c.fill();
  c.beginPath(); c.ellipse(x+r*.52, by-r*.34, r*.17, r*.11, .5, 0, 7); c.fill();
  c.globalAlpha = 1;
  // 'nb'+: chest emblem pulses with the body's own color
  if (rar >= 3){
    const pulse = .55 + Math.sin(t*3.2)*.25;
    c.fillStyle = look.color; c.globalAlpha = pulse;
    c.beginPath(); c.arc(x, by, r*.16 + Math.sin(t*3.2)*r*.03, 0, 7); c.fill();
    c.globalAlpha = 1;
  }
  // 'cool'+: glowing eyes in the rarity color + a rune circle on the ground
  if (rar >= 4){
    c.fillStyle = rc; c.shadowColor = rc; c.shadowBlur = 5;
    c.beginPath(); c.arc(hx-2.2, hy, 1.6, 0, 7); c.arc(hx+2.2, hy, 1.6, 0, 7); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = rc; c.globalAlpha = .3 + Math.sin(t*2.4)*.12; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(x, y+r*.85, r*1.05, r*.38, 0, 0, 7); c.stroke();
    c.globalAlpha = 1;
  }
  // theme animation - orbiting companions, styled by what the body IS
  const orbs = rar >= 6 ? 3 : (rar >= 5 ? 2 : 0);
  for (let i=0;i<orbs;i++){
    const a = t*1.6 + i*6.283/orbs;
    if (isSummoner){
      const ox = Math.cos(a)*r*1.25, oy = Math.sin(a)*r*.45 + r*.5;
      c.fillStyle = look.color; c.globalAlpha = .4 + Math.sin(t*4+i)*.15;
      c.beginPath(); c.arc(x+ox, by+oy, r*.12, 0, 7); c.fill();
      c.globalAlpha = 1;
    } else if (isMagic){
      const ox = Math.cos(a)*r*1.05, oy = Math.sin(a)*r*.4 - r*.75;
      c.fillStyle = look.color; c.shadowColor = look.color; c.shadowBlur = 6; c.globalAlpha = .8;
      c.beginPath(); c.arc(x+ox, by+oy, r*.06 + Math.sin(t*5+i)*.7, 0, 7); c.fill();
      c.shadowBlur = 0; c.globalAlpha = 1;
    } else {
      const ox = Math.cos(a)*r*1.1, oy = Math.sin(a)*r*.5;
      c.fillStyle = rc; c.globalAlpha = .55;
      c.beginPath(); c.arc(x+ox, by+oy, r*.055, 0, 7); c.fill();
      c.globalAlpha = 1;
    }
  }
  // phys fighters - periodic glint running along the weapon
  if (isPhys && rar >= 3){
    const gl = (t % 2.6) / 2.6;
    if (gl < .22){
      const a = aim, gx = x + Math.cos(a)*r*(.5 + gl*2.6), gy = by + Math.sin(a)*r*(.45 + gl*2.6);
      c.strokeStyle = '#ffffff'; c.globalAlpha = .8*(1 - gl/.22); c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(gx-r*.1, gy-r*.1); c.lineTo(gx+r*.1, gy+r*.1);
      c.moveTo(gx+r*.1, gy-r*.1); c.lineTo(gx-r*.1, gy+r*.1); c.stroke();
      c.globalAlpha = 1;
    }
  }
  // 'amazing'+: halo (amazing+), radiant halo (MF+), and for GODLY!!: a golden crown
  if (rar >= 5){
    c.strokeStyle = rar >= 7 ? '#ffe95a' : rc;
    c.globalAlpha = rar >= 7 ? .85 : .55; c.lineWidth = 2;
    c.beginPath(); c.ellipse(hx, hy-r*.62, r*.34, r*.1 + Math.sin(t*2.8)*r*.02, 0, 0, 7); c.stroke();
    c.globalAlpha = 1;
  }
  if (rar >= 8){
    c.fillStyle = '#ffd700'; c.strokeStyle = '#8a6a1a'; c.lineWidth = 1;
    c.beginPath();
    c.moveTo(hx-r*.26, hy-r*.58);
    c.lineTo(hx-r*.26, hy-r*.82); c.lineTo(hx-r*.13, hy-r*.66); c.lineTo(hx, hy-r*.88);
    c.lineTo(hx+r*.13, hy-r*.66); c.lineTo(hx+r*.26, hy-r*.82); c.lineTo(hx+r*.26, hy-r*.58);
    c.closePath(); c.fill(); c.stroke();
  }
}

function drawWeapon(c, x, by, r, weapon, aim, swing, t){
  const a = aim + Math.sin(Math.min(1,swing)*Math.PI)*0.9;
  const dx = Math.cos(a), dy = Math.sin(a);
  const wx = x + dx*r*.62, wy = by + dy*r*.55; // hand position
  c.save();
  c.translate(wx, wy); c.rotate(a);
  const steel = (len, wid) => {
    const g = c.createLinearGradient(0,-wid,0,wid);
    g.addColorStop(0,'#f0f0f8'); g.addColorStop(.5,'#b8bcd0'); g.addColorStop(1,'#787c94');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0,-wid); c.lineTo(len,-wid*.6); c.lineTo(len,wid*.6); c.lineTo(0,wid); c.closePath(); c.fill();
    c.strokeStyle='#2a2a3a'; c.lineWidth=1; c.stroke();
  };
  if (weapon==='sword'){ steel(r*.95, r*.1); c.fillStyle='#8a6a2a'; c.fillRect(-r*.3,-r*.2,r*.2,r*.4); }
  else if (weapon==='greatsword'){ steel(r*1.2, r*.17); c.fillStyle='#8a6a2a'; c.fillRect(-r*.35,-r*.26,r*.25,r*.52); }
  else if (weapon==='katana'){ c.rotate(.15); steel(r*1.15, r*.07); c.fillStyle='#2a2a3a'; c.fillRect(-r*.3,-r*.14,r*.3,r*.28); }
  else if (weapon==='dagger'){ steel(r*.5, r*.08); c.fillStyle='#4a3a2a'; c.fillRect(-r*.2,-r*.1,r*.16,r*.2); }
  else if (weapon==='axe'){
    c.fillStyle='#6a4a2a'; c.fillRect(-r*.2, -r*.06, r*1.1, r*.12);
    const g=c.createLinearGradient(r*.6,-r*.3,r*1.05,r*.3);
    g.addColorStop(0,'#e8e8f0'); g.addColorStop(1,'#8a8ca0');
    c.fillStyle=g;
    c.beginPath(); c.arc(r*.85, 0, r*.34, -1.2, 1.2); c.fill(); c.strokeStyle='#2a2a3a'; c.stroke();
  }
  else if (weapon==='mace'){
    c.fillStyle='#6a4a2a'; c.fillRect(-r*.2, -r*.06, r*.95, r*.12);
    c.fillStyle='#a8a8b8'; c.beginPath(); c.arc(r*.85, 0, r*.22, 0, 7); c.fill(); c.strokeStyle='#2a2a3a'; c.stroke();
  }
  else if (weapon==='spear'){
    c.fillStyle='#6a4a2a'; c.fillRect(-r*.4, -r*.05, r*1.7, r*.1);
    c.fillStyle='#d8d8e8';
    c.beginPath(); c.moveTo(r*1.3,-r*.12); c.lineTo(r*1.62,0); c.lineTo(r*1.3,r*.12); c.fill();
  }
  else if (weapon==='scythe'){
    c.fillStyle='#3a3a4a'; c.fillRect(-r*.3, -r*.05, r*1.4, r*.1);
    c.strokeStyle='#c8d0e0'; c.lineWidth=r*.1;
    c.beginPath(); c.arc(r*.75, r*.25, r*.55, Math.PI*1.15, Math.PI*1.85); c.stroke();
  }
  else if (weapon==='staff'){
    c.fillStyle='#7a5a3a'; c.fillRect(-r*.35, -r*.06, r*1.6, r*.12);
    c.fillStyle = '#c878ff';
    c.shadowColor = '#c878ff'; c.shadowBlur = 8;
    c.beginPath(); c.arc(r*1.3, 0, r*.16, 0, 7); c.fill();
    c.shadowBlur = 0;
  }
  else if (weapon==='wand'){
    c.fillStyle='#5a4a6a'; c.fillRect(-r*.2, -r*.05, r*.7, r*.1);
    c.fillStyle='#ffe95a'; c.shadowColor='#ffe95a'; c.shadowBlur=6;
    c.beginPath(); c.arc(r*.55, 0, r*.1, 0, 7); c.fill();
    c.shadowBlur = 0;
  }
  else if (weapon==='bow'){
    c.strokeStyle='#8a6a3a'; c.lineWidth=r*.1;
    c.beginPath(); c.arc(0, 0, r*.75, -Math.PI*.42, Math.PI*.42); c.stroke();
    c.strokeStyle='#d8d2c4'; c.lineWidth=1;
    c.beginPath();
    const bx0 = Math.cos(-Math.PI*.42)*r*.75, by0 = Math.sin(-Math.PI*.42)*r*.75;
    const bx1 = Math.cos(Math.PI*.42)*r*.75, by1 = Math.sin(Math.PI*.42)*r*.75;
    c.moveTo(bx0,by0); c.lineTo(bx1,by1); c.stroke();
    c.fillStyle='#d8c88f'; c.fillRect(r*.2,-r*.03,r*.5,r*.06);
  }
  else if (weapon==='gun'){
    c.fillStyle='#3a3a4a'; c.fillRect(0,-r*.09, r*.9, r*.18);
    c.fillStyle='#5a4a2a'; c.fillRect(-r*.15, 0, r*.2, r*.3);
    c.fillStyle='#8a8ca0'; c.fillRect(r*.75,-r*.05, r*.15, r*.1);
  }
  else if (weapon==='book'){
    c.fillStyle='#6a3a8a';
    c.fillRect(-r*.2,-r*.28, r*.45, r*.56);
    c.fillStyle='#e8e3d0'; c.fillRect(-r*.12,-r*.22, r*.3, r*.44);
    c.strokeStyle='#c9a227'; c.lineWidth=1; c.strokeRect(-r*.2,-r*.28, r*.45, r*.56);
  }
  else if (weapon==='fist'){
    c.fillStyle = shade('#e8c39a', -.1);
    c.shadowColor = '#ffd75a'; c.shadowBlur = swing>0 ? 10 : 0;
    c.beginPath(); c.arc(r*.4, 0, r*.22, 0, 7); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle='#0006'; c.stroke();
  }
  c.restore();
}

function drawHeadgear(c, hx, hy, r, head, cloth, aim){
  if (!head || head==='none') return;
  if (head==='helm'){
    c.fillStyle = '#9aa2b8';
    c.beginPath(); c.arc(hx, hy-r*.06, r*.45, Math.PI, 0); c.fill();
    c.fillRect(hx-r*.45, hy-r*.06, r*.9, r*.1);
    c.fillStyle='#6a7288'; c.fillRect(hx-r*.06, hy-r*.1, r*.12, r*.3);
  } else if (head==='kabuto'){
    c.fillStyle='#8a3a3a';
    c.beginPath(); c.arc(hx, hy-r*.04, r*.46, Math.PI*1.05, -Math.PI*.05); c.fill();
    c.fillStyle='#c9a227';
    c.beginPath(); c.moveTo(hx, hy-r*.85); c.lineTo(hx-r*.2, hy-r*.45); c.lineTo(hx+r*.2, hy-r*.45); c.fill();
  } else if (head==='hood'){
    c.fillStyle = shade(cloth,-.15);
    c.beginPath(); c.arc(hx, hy-r*.04, r*.48, Math.PI*.85, Math.PI*.15, false);
    c.quadraticCurveTo(hx+r*.1, hy+r*.4, hx-r*.3, hy+r*.38);
    c.fill();
  } else if (head==='mask'){
    c.fillStyle='#2a2a3a';
    c.beginPath(); c.arc(hx, hy-r*.05, r*.46, Math.PI*.9, Math.PI*.1); c.fill();
    c.fillRect(hx-r*.46, hy-r*.05, r*.92, r*.2);
    c.fillStyle='#ff5050';
    c.beginPath(); c.arc(hx-2, hy+r*.03, 1.2, 0, 7); c.arc(hx+2.5, hy+r*.03, 1.2, 0, 7); c.fill();
  } else if (head==='wizard'){
    c.fillStyle = shade(cloth,.1);
    c.beginPath();
    c.moveTo(hx-r*.5, hy-r*.18);
    c.lineTo(hx+r*.12, hy-r*1.25);
    c.lineTo(hx+r*.5, hy-r*.18);
    c.fill();
    c.fillStyle = shade(cloth,-.2);
    c.fillRect(hx-r*.52, hy-r*.22, r*1.04, r*.12);
    c.fillStyle='#ffe95a';
    c.beginPath(); c.arc(hx+r*.1, hy-r*.7, 1.6, 0, 7); c.fill();
  } else if (head==='hat'){
    c.fillStyle = shade(cloth,-.25);
    c.beginPath(); c.ellipse(hx, hy-r*.3, r*.75, r*.14, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(hx, hy-r*.42, r*.32, r*.22, 0, 0, 7); c.fill();
  } else if (head==='crown' || head==='halo'){
    if (head==='crown'){
      c.fillStyle='#ffd700';
      c.beginPath();
      c.moveTo(hx-r*.4, hy-r*.3); c.lineTo(hx-r*.4, hy-r*.55); c.lineTo(hx-r*.2, hy-r*.4);
      c.lineTo(hx, hy-r*.65); c.lineTo(hx+r*.2, hy-r*.4); c.lineTo(hx+r*.4, hy-r*.55); c.lineTo(hx+r*.4, hy-r*.3);
      c.fill();
    } else {
      c.strokeStyle='#ffe95a'; c.lineWidth=2; c.globalAlpha=.85;
      c.beginPath(); c.ellipse(hx, hy-r*.62, r*.4, r*.12, 0, 0, 7); c.stroke();
      c.globalAlpha=1;
    }
  } else if (head==='horns'){
    c.fillStyle='#d8d2c4';
    c.beginPath(); c.moveTo(hx-r*.32, hy-r*.28); c.quadraticCurveTo(hx-r*.6, hy-r*.62, hx-r*.38, hy-r*.75); c.quadraticCurveTo(hx-r*.38, hy-r*.45, hx-r*.2, hy-r*.3); c.fill();
    c.beginPath(); c.moveTo(hx+r*.32, hy-r*.28); c.quadraticCurveTo(hx+r*.6, hy-r*.62, hx+r*.38, hy-r*.75); c.quadraticCurveTo(hx+r*.38, hy-r*.45, hx+r*.2, hy-r*.3); c.fill();
  } else if (head==='plague'){
    c.fillStyle='#d8d2c4';
    c.beginPath(); c.arc(hx, hy-r*.05, r*.44, 0, 7); c.fill();
    c.fillStyle='#c8c8b8';
    c.beginPath();
    c.moveTo(hx, hy-r*.1);
    c.quadraticCurveTo(hx+Math.cos(aim)*r*.8, hy+Math.sin(aim)*r*.5, hx+Math.cos(aim)*r*1.05, hy+Math.sin(aim)*r*.75 - r*.15);
    c.quadraticCurveTo(hx+Math.cos(aim)*r*.6, hy+r*.1, hx, hy+r*.18);
    c.fill();
    c.fillStyle='#2a2a2a';
    c.beginPath(); c.arc(hx+Math.cos(aim)*r*.35, hy-r*.06, 1.4, 0, 7); c.fill();
  } else if (head==='bandana'){
    c.fillStyle='#8a2a3a';
    c.fillRect(hx-r*.44, hy-r*.22, r*.88, r*.16);
    c.fillStyle='#c9a227';
    c.beginPath(); c.arc(hx, hy-r*.14, 1.2, 0, 7); c.fill();
  } else if (head==='winghelm'){
    c.fillStyle='#d8d8e8';
    c.beginPath(); c.arc(hx, hy-r*.08, r*.44, Math.PI, 0); c.fill();
    c.beginPath();
    c.moveTo(hx-r*.4, hy-r*.2); c.quadraticCurveTo(hx-r*.95, hy-r*.5, hx-r*.55, hy-r*.7);
    c.quadraticCurveTo(hx-r*.5, hy-r*.4, hx-r*.3, hy-r*.28); c.fill();
    c.beginPath();
    c.moveTo(hx+r*.4, hy-r*.2); c.quadraticCurveTo(hx+r*.95, hy-r*.5, hx+r*.55, hy-r*.7);
    c.quadraticCurveTo(hx+r*.5, hy-r*.4, hx+r*.3, hy-r*.28); c.fill();
  }
}

function drawMob(c, m){
  const mat = (m.spawnT||0) > 0;
  const prog = mat ? clamp(1 - m.spawnT/(m.spawnDur||0.8), 0, 1) : 1;
  const fx = m.spawnFx || 'burst';
  const wob = Math.sin(m.wobble)*2;
  const px = m.x;
  const py = m.y + (mat && fx==='rise' ? (1-prog)*m.r*ENT_SCALE*1.5 : 0);
  const r = m.r*ENT_SCALE * (mat ? 0.3 + 0.7*prog : 1);
  // rarity / boss glow behind the body
  if ((m.rar||0) >= 2 || m.isBoss){
    const gc = m.isBoss ? '#ffd700' : rarColor(m.rar);
    drawGlow(c, px, py, r*2.1, gc, .16 + (m.rar||0)*.02);
  }
  // high-tier designs (difficulty 12+) burn with a theme aura
  if ((m.tier||0) >= 12) drawGlow(c, px, py, r*2.6, m.color, .22 + Math.min(.25,((m.tier||12)-12)*.03));
  c.fillStyle = '#0007';
  c.beginPath(); c.ellipse(px, m.y+r*.8, r*.8*Math.max(.4,prog), r*.3, 0, 0, 7); c.fill();
  if (mat){
    // per-design emergence: portal circle, rise-from-the-ground clip, ground burst
    c.save();
    if (fx==='portal'){
      c.strokeStyle = m.color; c.globalAlpha = .3 + .5*prog; c.lineWidth = 2;
      c.beginPath(); c.ellipse(px, m.y+r*.8, r*(.4+prog*1.1), r*(.4+prog*1.1)*.4, 0, 0, 7); c.stroke();
      c.globalAlpha = .3*prog; c.lineWidth = 1;
      c.beginPath(); c.ellipse(px, m.y+r*.8, r*(.2+prog*.9), r*(.2+prog*.9)*.4, 0, 0, 7); c.stroke();
      c.globalAlpha = clamp(prog*1.2, .15, 1);
    } else if (fx==='rise'){
      c.beginPath(); c.rect(px - r*3.5, m.y - r*3.5, r*7, r*3.5 + r*.85); c.clip();
      c.globalAlpha = clamp(prog*1.35, .1, 1);
    } else {
      c.strokeStyle = m.color; c.globalAlpha = .5*prog; c.lineWidth = 2;
      c.beginPath(); c.ellipse(px, m.y+r*.8, r*(1.8-prog*.8), r*(1.8-prog*.8)*.4, 0, 0, 7); c.stroke();
      c.globalAlpha = clamp(prog*1.4, .15, 1);
    }
  }
  const p = G.player;
  // movement ability visuals: wind-up ring, dash streaks, haste speed lines
  if (m.dashWind > 0){
    c.strokeStyle = m.color; c.globalAlpha = .5; c.lineWidth = 2;
    c.beginPath(); c.arc(px, py, r*(1.2 + (1 - m.dashWind/.4)*.5), 0, 7); c.stroke();
    c.globalAlpha = 1;
  } else if (m.dashT > 0){
    const a = m.dashA||0;
    c.strokeStyle = m.color; c.globalAlpha = .45; c.lineWidth = 2;
    for (let i=1;i<=3;i++){
      c.beginPath();
      c.moveTo(px - Math.cos(a)*r*(1+i*.55), py - Math.sin(a)*r*(1+i*.55));
      c.lineTo(px - Math.cos(a)*r*(1.6+i*.55), py - Math.sin(a)*r*(1.6+i*.55));
      c.stroke();
    }
    c.globalAlpha = 1;
  } else if (m.hasteT > 0){
    const fa2 = Math.atan2(p.y-py, p.x-px);
    c.strokeStyle = m.color; c.globalAlpha = .35; c.lineWidth = 1.5;
    for (const s of [-1,1]){
      c.beginPath();
      c.moveTo(px + Math.cos(fa2+s*2.2)*r*.9, py + Math.sin(fa2+s*2.2)*r*.9);
      c.lineTo(px + Math.cos(fa2+s*2.2)*r*1.5, py + Math.sin(fa2+s*2.2)*r*1.5);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  const grad = (col, hi=.35, lo=-.3) => {
    const g = c.createRadialGradient(px-r*.3, py-r*.3, r*.15, px, py, r);
    g.addColorStop(0, shade(col,hi)); g.addColorStop(1, shade(col,lo)); return g;
  };
  const dot = (dx,dy,rr,col) => { c.fillStyle=col; c.beginPath(); c.arc(px+dx, py+dy, rr, 0, 7); c.fill(); };
  const fa = Math.atan2(p.y-py, p.x-px);

  switch(m.def){
    case 'slime': {
      const sq = 1 + Math.sin(m.wobble*1.4)*.12;
      c.fillStyle = grad(m.color,.4,-.2);
      c.beginPath(); c.ellipse(px, py+wob*.5, r*1.05*sq, r*.85/sq, 0, 0, 7); c.fill();
      c.strokeStyle='rgba(0,0,0,.35)'; c.lineWidth=1.5; c.stroke();
      c.fillStyle='rgba(255,255,255,.35)';
      c.beginPath(); c.ellipse(px-r*.3, py-r*.35, r*.22, r*.14, -.5, 0, 7); c.fill();
      dot(-r*.25+Math.cos(fa)*2, py-r*.15+Math.sin(fa)*2, r*.13, '#12300f');
      dot(r*.25+Math.cos(fa)*2, py-r*.15+Math.sin(fa)*2, r*.13, '#12300f');
      break;
    }
    case 'bat': {
      const flap = Math.sin(m.wobble*3);
      c.fillStyle = shade(m.color,-.1);
      for (const s of [-1,1]){
        c.beginPath();
        c.moveTo(px, py);
        c.quadraticCurveTo(px+s*r*1.1, py-r*(.5+flap*.4), px+s*r*1.7, py-r*(.2+flap*.5));
        c.quadraticCurveTo(px+s*r*1.2, py+r*.15, px, py+r*.15);
        c.fill();
      }
      c.fillStyle = grad(m.color);
      c.beginPath(); c.arc(px, py, r*.62, 0, 7); c.fill();
      dot(-2+Math.cos(fa)*2, py-1, 1.5, '#ff5050'); dot(2.5+Math.cos(fa)*2, py-1, 1.5, '#ff5050');
      break;
    }
    case 'skeleton': {
      c.strokeStyle='#c8c4b0'; c.lineWidth=2;
      c.beginPath();
      c.moveTo(px, py); c.lineTo(px-r*.3, py+r*.85);
      c.moveTo(px, py); c.lineTo(px+r*.3, py+r*.85); c.stroke();
      c.fillStyle='#3a3a4a'; c.fillRect(px-r*.28, py-r*.55, r*.56, r*.7);
      c.strokeStyle='#d8d2c4';
      for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(px-r*.24, py-r*.45+i*r*.2); c.lineTo(px+r*.24, py-r*.45+i*r*.2); c.stroke(); }
      c.fillStyle = grad('#e8e3d0',.3,-.15);
      c.beginPath(); c.arc(px, py-r*.75, r*.42, 0, 7); c.fill();
      c.strokeStyle='#0006'; c.stroke();
      dot(-r*.16+Math.cos(fa)*1.5, py-r*.78, r*.1, '#100c14');
      dot(r*.16+Math.cos(fa)*1.5, py-r*.78, r*.1, '#100c14');
      c.fillStyle='#100c14'; c.fillRect(px-r*.14, py-r*.6, r*.28, r*.06);
      break;
    }
    case 'zombie': {
      c.fillStyle = grad(m.color,.2,-.25);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.6, r*.75, .1, 0, 7); c.fill();
      c.strokeStyle='#0006'; c.stroke();
      c.strokeStyle=shade(m.color,-.3); c.lineWidth=3;
      c.beginPath();
      c.moveTo(px-r*.4, py-r*.2); c.lineTo(px-r*.95, py-r*.45);
      c.moveTo(px+r*.4, py-r*.2); c.lineTo(px+r*.95, py-r*.45); c.stroke();
      c.fillStyle = grad(m.color,.3,-.2);
      c.beginPath(); c.arc(px+r*.08, py-r*.7, r*.38, 0, 7); c.fill();
      dot(-r*.14, py-r*.74, r*.09, '#d8e0c0'); dot(r*.18, py-r*.72, r*.09, '#d8e0c0');
      break;
    }
    case 'cultist': {
      c.fillStyle = grad(m.color,.15,-.3);
      c.beginPath();
      c.moveTo(px, py-r*.95); c.lineTo(px+r*.8, py+r*.85); c.lineTo(px-r*.8, py+r*.85); c.fill();
      c.strokeStyle='#0007'; c.stroke();
      c.fillStyle='#1a1220';
      c.beginPath(); c.arc(px, py-r*.55, r*.3, 0, 7); c.fill();
      dot(-r*.1, py-r*.56, r*.06, '#ff7050'); dot(r*.1, py-r*.56, r*.06, '#ff7050');
      c.strokeStyle='#c9a227'; c.lineWidth=1;
      c.beginPath(); c.arc(px, py+r*.15, r*.22, 0, 7); c.stroke();
      break;
    }
    case 'spider': {
      c.strokeStyle = shade(m.color,-.1); c.lineWidth=2;
      for (let i=0;i<4;i++){
        const la = (i-1.5)*.5 + Math.sin(m.wobble*2+i)*.15;
        for (const s of [-1,1]){
          c.beginPath(); c.moveTo(px, py);
          c.lineTo(px+s*Math.cos(la)*r*1.3, py-r*.4+Math.sin(la)*r*.9);
          c.stroke();
        }
      }
      c.fillStyle = grad(m.color,.25,-.25);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.75, r*.6, 0, 0, 7); c.fill();
      c.fillStyle='#2a2a3a';
      c.beginPath(); c.arc(px, py-r*.4, r*.35, 0, 7); c.fill();
      dot(-r*.12, py-r*.44, 2, '#e05050'); dot(r*.12, py-r*.44, 2, '#e05050');
      break;
    }
    case 'wraith': {
      c.globalAlpha = .75;
      c.fillStyle = grad(m.color,.3,-.2);
      c.beginPath();
      c.moveTo(px-r*.6, py-r*.2);
      c.quadraticCurveTo(px-r*.5, py-r*1.1, px, py-r*1.05);
      c.quadraticCurveTo(px+r*.5, py-r*1.1, px+r*.6, py-r*.2);
      c.quadraticCurveTo(px+r*.3+Math.sin(m.wobble*2)*r*.3, py+r*.9, px, py+r*.55);
      c.quadraticCurveTo(px-r*.3+Math.sin(m.wobble*2+1)*r*.3, py+r*.9, px-r*.6, py-r*.2);
      c.fill();
      c.globalAlpha = 1;
      dot(-r*.2, py-r*.6, r*.11, '#e0c0ff'); dot(r*.2, py-r*.6, r*.11, '#e0c0ff');
      break;
    }
    case 'eye': {
      c.fillStyle = grad('#e8e0d0',.3,-.15);
      c.beginPath(); c.arc(px, py, r*.85, 0, 7); c.fill();
      c.strokeStyle='#a04a4a'; c.lineWidth=1;
      for (let i=0;i<5;i++){
        const va = i*1.256 + m.wobble*.3;
        c.beginPath(); c.moveTo(px,py);
        c.lineTo(px+Math.cos(va)*r*.8, py+Math.sin(va)*r*.8); c.stroke();
      }
      dot(Math.cos(fa)*r*.3, Math.sin(fa)*r*.3, r*.3, '#c04040');
      dot(Math.cos(fa)*r*.34, Math.sin(fa)*r*.34, r*.15, '#100c14');
      break;
    }
    case 'ghoul': {
      c.fillStyle = grad(m.color,.2,-.3);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.68, r*.8, -.08, 0, 7); c.fill();
      c.strokeStyle='#0006'; c.stroke();
      c.beginPath(); c.arc(px-r*.1, py-r*.68, r*.36, 0, 7); c.fill();
      dot(-r*.22, py-r*.72, r*.08, '#e0d0a0'); dot(r*.05, py-r*.7, r*.08, '#e0d0a0');
      c.strokeStyle=shade(m.color,-.35); c.lineWidth=2.5;
      c.beginPath(); c.moveTo(px+r*.5, py+r*.2); c.lineTo(px+r*1.0, py+r*.5); c.stroke();
      c.beginPath();
      c.moveTo(px+r*1.0, py+r*.5); c.lineTo(px+r*1.1, py+r*.65);
      c.moveTo(px+r*1.0, py+r*.5); c.lineTo(px+r*.92, py+r*.68); c.stroke();
      break;
    }
    case 'golem': {
      c.fillStyle = grad(m.color,.2,-.2);
      c.beginPath();
      c.moveTo(px-r*.85, py-r*.25); c.lineTo(px-r*.5, py-r*.85); c.lineTo(px+r*.45, py-r*.9);
      c.lineTo(px+r*.9, py-r*.2); c.lineTo(px+r*.6, py+r*.75); c.lineTo(px-r*.55, py+r*.8);
      c.closePath(); c.fill();
      c.strokeStyle='#3a3028'; c.lineWidth=2; c.stroke();
      c.strokeStyle='rgba(0,0,0,.4)'; c.lineWidth=1.5;
      c.beginPath(); c.moveTo(px-r*.4, py-r*.4); c.lineTo(px-r*.1, py); c.lineTo(px-r*.3, py+r*.5); c.stroke();
      dot(0, py-r*.1, r*.18, '#ff9c30');
      break;
    }
    case 'knight': {
      c.fillStyle = grad(m.color,.35,-.2);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.62, r*.72, 0, 0, 7); c.fill();
      c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.fillStyle = grad(m.color,.45,-.1);
      c.beginPath(); c.arc(px, py-r*.68, r*.4, 0, 7); c.fill(); c.stroke();
      c.fillStyle='#100c14'; c.fillRect(px-r*.3, py-r*.74, r*.6, r*.1);
      c.fillStyle = shade(m.color,.3);
      c.beginPath(); c.ellipse(px-r*.75, py+r*.1, r*.3, r*.42, 0, 0, 7); c.fill(); c.stroke();
      c.strokeStyle='#c8d0e0'; c.lineWidth=2;
      c.beginPath(); c.moveTo(px+r*.6, py-r*.6); c.lineTo(px+r*.85, py+r*.6); c.stroke();
      break;
    }
    case 'mage': {
      c.fillStyle = grad(m.color,.15,-.3);
      c.beginPath();
      c.moveTo(px, py-r*.9); c.lineTo(px+r*.75, py+r*.85); c.lineTo(px-r*.75, py+r*.85); c.fill();
      c.strokeStyle='#0006'; c.stroke();
      c.fillStyle=shade(m.color,.2);
      c.beginPath();
      c.moveTo(px-r*.5, py-r*.7); c.lineTo(px+r*.08, py-r*1.6); c.lineTo(px+r*.55, py-r*.7); c.fill();
      dot(r*.28, py-r*.35, r*.12, '#c878ff');
      break;
    }
    case 'brute': {
      c.fillStyle = grad(m.color,.25,-.25);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.85, r*.8, 0, 0, 7); c.fill();
      c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.beginPath(); c.arc(px, py-r*.55, r*.34, 0, 7); c.fill();
      dot(-r*.14, py-r*.58, r*.07, '#ffd0d0'); dot(r*.14, py-r*.58, r*.07, '#ffd0d0');
      c.fillStyle=shade(m.color,-.2);
      c.beginPath(); c.arc(px-r*.85, py+r*.25, r*.3, 0, 7); c.fill();
      c.beginPath(); c.arc(px+r*.85, py+r*.25, r*.3, 0, 7); c.fill();
      break;
    }
    case 'shade': {
      for (let i=3;i>=0;i--){
        c.globalAlpha = .18 + i*.12;
        c.fillStyle = m.color;
        c.beginPath();
        c.arc(px+Math.sin(m.wobble*1.5+i)*3, py-i*3, r*(.55+i*.14), 0, 7); c.fill();
      }
      c.globalAlpha = 1;
      dot(-r*.18, py-r*.2, r*.1, '#fff'); dot(r*.18, py-r*.2, r*.1, '#fff');
      break;
    }
    case 'horror': {
      c.strokeStyle = shade(m.color,-.1); c.lineWidth=3;
      for (let i=0;i<5;i++){
        const ta = i*1.256 + m.wobble*.4;
        c.beginPath(); c.moveTo(px, py);
        c.quadraticCurveTo(px+Math.cos(ta)*r*.9, py+Math.sin(ta)*r*.9+Math.sin(m.wobble*2+i)*6, px+Math.cos(ta)*r*1.35, py+Math.sin(ta)*r*1.35);
        c.stroke();
      }
      c.fillStyle = grad(m.color,.2,-.25);
      c.beginPath(); c.arc(px, py, r*.8, 0, 7); c.fill();
      c.strokeStyle='#0008'; c.stroke();
      dot(-r*.3, py-r*.15, r*.16, '#f0e8c0'); dot(r*.3, py-r*.15, r*.16, '#f0e8c0'); dot(0, py+r*.3, r*.13, '#f0e8c0');
      dot(-r*.3, py-r*.15, r*.07, '#100c14'); dot(r*.3, py-r*.15, r*.07, '#100c14'); dot(0, py+r*.3, r*.06, '#100c14');
      break;
    }
    case 'archer': {
      c.fillStyle = grad(m.color,.15,-.25);
      c.beginPath();
      c.moveTo(px, py-r*.9); c.lineTo(px+r*.6, py+r*.85); c.lineTo(px-r*.6, py+r*.85); c.fill();
      c.fillStyle='#1a1a26';
      c.beginPath(); c.arc(px, py-r*.55, r*.28, 0, 7); c.fill();
      c.strokeStyle='#8a6a3a'; c.lineWidth=2;
      c.beginPath(); c.arc(px+r*.55, py, r*.5, -Math.PI*.4, Math.PI*.4); c.stroke();
      break;
    }
    /* ---- Floor 2: the foamy swamp ---- */
    case 'leech_swarm': {
      for (let i=0;i<5;i++){
        const a = i*1.256 + m.wobble, rr = r*(.4 + (i%2)*.45);
        const lx = px+Math.cos(a)*rr, ly = py+Math.sin(a)*rr*.7;
        c.fillStyle = shade(m.color, (i%2)*.2-.05);
        c.beginPath(); c.ellipse(lx, ly, r*.3, r*.18, a, 0, 7); c.fill();
        c.strokeStyle='#0006'; c.lineWidth=1; c.stroke();
        dot(lx+r*.18, ly, 1, '#100c14');
      }
      break;
    }
    case 'fen_stalker': {
      c.fillStyle = grad(m.color,.2,-.3);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.55, r*.7, .15, 0, 7); c.fill(); c.strokeStyle='#0006'; c.stroke();
      c.strokeStyle = shade(m.color,-.35); c.lineWidth = 2.5; // spindly legs
      for (const s of [-1,1]){
        c.beginPath(); c.moveTo(px+s*r*.3, py+r*.3); c.lineTo(px+s*r*.9, py+r*.75); c.stroke();
        c.beginPath(); c.moveTo(px+s*r*.35, py-r*.1); c.lineTo(px+s*r*1.05, py-r*.35); c.stroke();
      }
      c.beginPath(); c.arc(px+Math.cos(fa)*r*.2, py-r*.55, r*.32, 0, 7); c.fill(); // head lunges at you
      dot(px-r*.12+Math.cos(fa)*2, py-r*.58, r*.09, '#b8ff5a'); dot(px+r*.12+Math.cos(fa)*2, py-r*.58, r*.09, '#b8ff5a');
      break;
    }
    case 'swamp_wisp': {
      drawGlow(c, px, py, r*2, m.color, .3);
      for (let i=3;i>=1;i--){
        c.globalAlpha = .15+i*.1;
        c.fillStyle = m.color;
        c.beginPath(); c.arc(px - Math.cos(fa)*i*4, py - Math.sin(fa)*i*4 - 3, r*(.3+i*.12), 0, 7); c.fill();
      }
      c.globalAlpha = 1;
      c.fillStyle = grad(m.color,.5,-.1);
      c.beginPath(); c.arc(px, py-3, r*.5, 0, 7); c.fill();
      dot(-r*.18, py-5, r*.1, '#0c3a22'); dot(r*.18, py-5, r*.1, '#0c3a22');
      break;
    }
    case 'plague_toad': {
      const sq = 1 + Math.sin(m.wobble*1.2)*.08;
      c.fillStyle = grad(m.color,.3,-.2);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.95*sq, r*.7/sq, 0, 0, 7); c.fill(); c.strokeStyle='#0007'; c.lineWidth=1.5; c.stroke();
      c.fillStyle = shade(m.color,-.3); // blotches
      c.beginPath(); c.arc(px-r*.4, py, r*.14, 0, 7); c.arc(px+r*.3, py+r*.25, r*.11, 0, 7); c.arc(px+r*.05, py-r*.2, r*.1, 0, 7); c.fill();
      // bulging eyes on top
      c.fillStyle = '#e8e3c0';
      c.beginPath(); c.arc(px-r*.32, py-r*.5, r*.2, 0, 7); c.arc(px+r*.32, py-r*.5, r*.2, 0, 7); c.fill();
      dot(-r*.32+Math.cos(fa)*2, py-r*.5, r*.09, '#100c14'); dot(r*.32+Math.cos(fa)*2, py-r*.5, r*.09, '#100c14');
      c.strokeStyle = shade(m.color,-.4); c.lineWidth = 2; // wide mouth
      c.beginPath(); c.arc(px, py+r*.15, r*.55, .3, Math.PI-.3); c.stroke();
      break;
    }
    case 'boglurker': {
      c.fillStyle = grad(m.color,.15,-.3);
      c.beginPath();
      c.moveTo(px-r*.6, py+r*.75); c.quadraticCurveTo(px-r*.75, py-r*.5, px, py-r*.7);
      c.quadraticCurveTo(px+r*.75, py-r*.5, px+r*.6, py+r*.75); c.closePath(); c.fill();
      c.strokeStyle='#0007'; c.lineWidth=2; c.stroke();
      c.strokeStyle = shade(m.color,-.4); c.lineWidth=1.5; // lumpy surface
      c.beginPath(); c.arc(px-r*.25, py, r*.16, 0, 7); c.stroke();
      c.beginPath(); c.arc(px+r*.2, py+r*.2, r*.13, 0, 7); c.stroke();
      dot(-r*.2, py-r*.3, r*.11, '#ffd75a'); dot(r*.2, py-r*.3, r*.11, '#ffd75a');
      break;
    }
    case 'moss_beast': {
      c.fillStyle = grad(m.color,.15,-.25);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.95, r*.75, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.fillStyle = 'rgba(110,180,70,.5)'; // moss patches
      c.beginPath(); c.ellipse(px-r*.35, py-r*.3, r*.3, r*.18, .4, 0, 7); c.fill();
      c.beginPath(); c.ellipse(px+r*.4, py-r*.15, r*.25, r*.15, -.5, 0, 7); c.fill();
      dot(-r*.3, py-r*.1, r*.1, '#ffe95a'); dot(r*.3, py-r*.1, r*.1, '#ffe95a');
      c.fillStyle = shade(m.color,-.35); // stub legs
      c.fillRect(px-r*.6, py+r*.6, r*.25, r*.25); c.fillRect(px+r*.35, py+r*.6, r*.25, r*.25);
      break;
    }
    case 'bone_priest': {
      c.fillStyle = grad(m.color,.1,-.35);
      c.beginPath(); c.moveTo(px, py-r*.95); c.lineTo(px+r*.7, py+r*.85); c.lineTo(px-r*.7, py+r*.85); c.closePath(); c.fill();
      c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = '#e8e3d0'; // skull face
      c.beginPath(); c.arc(px, py-r*.5, r*.26, 0, 7); c.fill();
      c.fillStyle='#100c14'; c.fillRect(px-r*.14, py-r*.54, r*.1, r*.1); c.fillRect(px+r*.05, py-r*.54, r*.1, r*.1); c.fillRect(px-r*.08, py-r*.38, r*.16, r*.05);
      c.strokeStyle = '#8a7a5a'; c.lineWidth = 2; // crooked staff
      c.beginPath(); c.moveTo(px+r*.65, py+r*.7); c.lineTo(px+r*.75, py-r*.9); c.stroke();
      c.fillStyle = '#7ad8ff'; c.beginPath(); c.arc(px+r*.75, py-r*.95, r*.12, 0, 7); c.fill();
      break;
    }
    case 'banshee': {
      c.globalAlpha = .8;
      c.fillStyle = grad(m.color,.3,-.15);
      c.beginPath();
      c.moveTo(px-r*.5, py+r*.7);
      c.quadraticCurveTo(px-r*.65, py-r*.9, px, py-r*.85);
      c.quadraticCurveTo(px+r*.65, py-r*.9, px+r*.5, py+r*.7);
      c.quadraticCurveTo(px, py+r*.4, px-r*.5, py+r*.7);
      c.fill(); c.globalAlpha = 1;
      c.strokeStyle = shade(m.color,-.2); c.lineWidth = 2; // streaming hair
      for (let i=-1;i<=1;i++){ c.beginPath(); c.moveTo(px+i*r*.2, py-r*.8); c.quadraticCurveTo(px+i*r*.4, py-r*.2+Math.sin(m.wobble*2)*3, px+i*r*.3, py+r*.3); c.stroke(); }
      c.fillStyle = '#100c14'; // wailing mouth
      c.beginPath(); c.ellipse(px+Math.cos(fa)*2, py-r*.45, r*.09, r*.16, 0, 0, 7); c.fill();
      dot(-r*.15, py-r*.62, r*.07, '#fff'); dot(r*.15, py-r*.62, r*.07, '#fff');
      break;
    }
    case 'tomb_guard': {
      c.fillStyle = grad(m.color,.3,-.15);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.6, r*.7, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.fillStyle = grad(m.color,.4,-.05);
      c.beginPath(); c.arc(px, py-r*.6, r*.36, 0, 7); c.fill(); c.stroke();
      c.fillStyle='#100c14'; c.fillRect(px-r*.24, py-r*.64, r*.48, r*.09); // visor slit
      c.fillStyle = shade(m.color,.15); // great shield facing you
      c.beginPath(); c.arc(px - Math.cos(fa)*r*.75, py, r*.45, 0, 7); c.fill(); c.strokeStyle='#0009'; c.stroke();
      c.strokeStyle='#c9a227'; c.lineWidth=1.5; c.beginPath(); c.arc(px - Math.cos(fa)*r*.75, py, r*.2, 0, 7); c.stroke();
      break;
    }
    case 'grave_wraith': {
      c.globalAlpha = .7;
      c.fillStyle = grad(m.color,.2,-.3);
      c.beginPath();
      c.moveTo(px-r*.55, py+r*.8);
      c.quadraticCurveTo(px-r*.5, py-r*.9, px, py-r*.9);
      c.quadraticCurveTo(px+r*.5, py-r*.9, px+r*.55, py+r*.8);
      for (let i=0;i<4;i++) c.lineTo(px+r*.55 - i*r*.37, py + r*(.55 - (i%2)*.25));
      c.closePath(); c.fill(); c.globalAlpha = 1;
      dot(-r*.18, py-r*.5, r*.1, '#ff5a5a'); dot(r*.18, py-r*.5, r*.1, '#ff5a5a');
      c.strokeStyle = shade(m.color,.3); c.lineWidth=1.5; // claw hands
      c.beginPath(); c.moveTo(px-r*.5, py); c.lineTo(px-r*.8, py-r*.25); c.stroke();
      c.beginPath(); c.moveTo(px+r*.5, py); c.lineTo(px+r*.8, py-r*.25); c.stroke();
      break;
    }
    case 'crypt_horror': {
      c.fillStyle = grad(m.color,.15,-.3);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.85, r*.8, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      // a writhing mass of eyes
      const eyes = [[-.35,-.3],[.3,-.35],[-.1,-.05],[.42,.1],[-.4,.2],[.05,.3]];
      for (const [ex,ey] of eyes){
        c.fillStyle = '#f0e8c0'; c.beginPath(); c.arc(px+ex*r, py+ey*r, r*.11, 0, 7); c.fill();
        c.fillStyle = '#100c14'; c.beginPath(); c.arc(px+ex*r+Math.cos(fa)*r*.03, py+ey*r, r*.05, 0, 7); c.fill();
      }
      c.strokeStyle = shade(m.color,-.4); c.lineWidth = 3; // dragging knuckled arms
      c.beginPath(); c.moveTo(px-r*.7, py+r*.2); c.quadraticCurveTo(px-r*1.1, py+r*.7, px-r*.6, py+r*.9); c.stroke();
      c.beginPath(); c.moveTo(px+r*.7, py+r*.2); c.quadraticCurveTo(px+r*1.1, py+r*.7, px+r*.6, py+r*.9); c.stroke();
      break;
    }
    /* ---- new floor-1 beasts ---- */
    case 'rat': {
      const ta = Math.atan2(Math.sin(m.wobble*2), Math.cos(m.wobble))*.3;
      c.save(); c.translate(px,py); c.rotate(fa+Math.PI/2+ta); // body points at you
      c.fillStyle = grad(m.color,.2,-.2);
      c.beginPath(); c.ellipse(0, 0, r*.55, r*.8, 0, 0, 7); c.fill(); c.strokeStyle='#0006'; c.lineWidth=1; c.stroke();
      c.fillStyle = shade(m.color,-.15); // ears
      c.beginPath(); c.arc(-r*.3, -r*.6, r*.22, 0, 7); c.arc(r*.3, -r*.6, r*.22, 0, 7); c.fill();
      dot(0, -r*.55, r*.12, '#100c14'); // nose
      c.strokeStyle = shade(m.color,-.3); c.lineWidth = 1.5; // tail
      c.beginPath(); c.moveTo(0, r*.75); c.quadraticCurveTo(r*.5, r*1.2, Math.sin(m.wobble*3)*r*.5, r*1.4); c.stroke();
      c.restore();
      break;
    }
    case 'spitter': {
      c.fillStyle = grad(m.color,.25,-.2);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.75, r*.85, 0, 0, 7); c.fill(); c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = shade(m.color,-.25); // drip sacs
      c.beginPath(); c.arc(px-r*.35, py+r*.35, r*.18, 0, 7); c.arc(px+r*.35, py+r*.35, r*.18, 0, 7); c.fill();
      c.fillStyle = '#d8ff9a'; // glistening maw aimed at you
      c.beginPath(); c.ellipse(px+Math.cos(fa)*r*.35, py+Math.sin(fa)*r*.35, r*.22, r*.15, fa, 0, 7); c.fill();
      dot(px+Math.cos(fa)*r*.35-2, py+Math.sin(fa)*r*.35-2, 1.2, '#3a5a0a');
      break;
    }
    case 'bone_hound': {
      const ta = fa+Math.PI/2;
      c.save(); c.translate(px,py); c.rotate(ta);
      c.strokeStyle = '#cfc8b0'; c.lineWidth = 2; // spine + ribs
      c.beginPath(); c.moveTo(0, -r*.7); c.lineTo(0, r*.8); c.stroke();
      for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(0, -r*.4+i*r*.35); c.lineTo(-r*.4, -r*.2+i*r*.35); c.lineTo(r*.4, -r*.2+i*r*.35); c.stroke(); }
      c.fillStyle = '#e8e3d0'; // skull
      c.beginPath(); c.ellipse(0, -r*.85, r*.3, r*.38, 0, 0, 7); c.fill();
      c.fillStyle='#100c14';
      c.beginPath(); c.arc(-r*.13, -r*.9, r*.08, 0, 7); c.arc(r*.13, -r*.9, r*.08, 0, 7); c.fill();
      c.restore();
      break;
    }
    case 'necromancer': {
      c.fillStyle = grad(m.color,.1,-.35);
      c.beginPath(); c.moveTo(px, py-r*.95); c.lineTo(px+r*.75, py+r*.85); c.lineTo(px-r*.75, py+r*.85); c.closePath(); c.fill();
      c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = '#0c0a14'; // hood shadow
      c.beginPath(); c.arc(px, py-r*.5, r*.28, 0, 7); c.fill();
      dot(-r*.1, py-r*.52, r*.05, '#8a5aff'); dot(r*.1, py-r*.52, r*.05, '#8a5aff');
      // floating tome
      c.fillStyle = '#2a1a4a';
      c.save(); c.translate(px+r*.7, py-r*.1+Math.sin(m.wobble*2)*2); c.rotate(.3);
      c.fillRect(-r*.22, -r*.16, r*.44, r*.32);
      c.strokeStyle='#8a5aff'; c.lineWidth=1; c.strokeRect(-r*.22, -r*.16, r*.44, r*.32);
      c.restore();
      break;
    }
    case 'imp': {
      drawGlow(c, px, py, r*1.6, '#ff7031', .18);
      const flap = Math.sin(m.wobble*3);
      c.fillStyle = shade(m.color,-.2); // bat wings
      for (const s of [-1,1]){
        c.beginPath(); c.moveTo(px, py-r*.1);
        c.quadraticCurveTo(px+s*r*1.1, py-r*(.6+flap*.3), px+s*r*1.4, py-r*(.2+flap*.4));
        c.quadraticCurveTo(px+s*r*.8, py+r*.15, px, py+r*.1); c.fill();
      }
      c.fillStyle = grad(m.color,.3,-.2);
      c.beginPath(); c.arc(px, py, r*.55, 0, 7); c.fill(); c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = shade(m.color,-.35); // horns
      c.beginPath(); c.moveTo(px-r*.25, py-r*.45); c.lineTo(px-r*.4, py-r*.8); c.lineTo(px-r*.1, py-r*.55); c.fill();
      c.beginPath(); c.moveTo(px+r*.25, py-r*.45); c.lineTo(px+r*.4, py-r*.8); c.lineTo(px+r*.1, py-r*.55); c.fill();
      dot(-r*.16, py-r*.08, r*.09, '#ffe95a'); dot(r*.16, py-r*.08, r*.09, '#ffe95a');
      c.strokeStyle = shade(m.color,-.3); c.lineWidth = 1.5; // tail
      c.beginPath(); c.moveTo(px, py+r*.5); c.quadraticCurveTo(Math.sin(m.wobble*2)*r*.6, py+r*.9, Math.sin(m.wobble*2)*r*.4, py+r*.6); c.stroke();
      break;
    }
    case 'skel_champ': {
      c.strokeStyle='#c8c4b0'; c.lineWidth=2.5; // legs
      c.beginPath(); c.moveTo(px, py); c.lineTo(px-r*.35, py+r*.9); c.moveTo(px, py); c.lineTo(px+r*.35, py+r*.9); c.stroke();
      c.fillStyle = grad(m.color,.25,-.2); // armored torso
      c.beginPath(); c.ellipse(px, py-r*.1, r*.5, r*.55, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.stroke();
      c.strokeStyle = shade(m.color,-.3); c.lineWidth=1.5; // chest plate lines
      c.beginPath(); c.moveTo(px-r*.4, py-r*.2); c.lineTo(px+r*.4, py-r*.2); c.stroke();
      c.fillStyle = '#e8e3d0'; // helm
      c.beginPath(); c.arc(px, py-r*.7, r*.34, 0, 7); c.fill(); c.strokeStyle='#0008'; c.stroke();
      c.fillStyle='#100c14'; c.fillRect(px-r*.22, py-r*.74, r*.44, r*.08);
      c.fillStyle = '#ff5050'; // burning eye glow
      c.beginPath(); c.arc(px-r*.1, py-r*.7, 1.6, 0, 7); c.arc(px+r*.1, py-r*.7, 1.6, 0, 7); c.fill();
      c.strokeStyle = '#d8d2c4'; c.lineWidth = 3; // raised sword
      const sa = fa - .8;
      c.beginPath(); c.moveTo(px+Math.cos(sa)*r*.4, py+Math.sin(sa)*r*.4); c.lineTo(px+Math.cos(sa)*r*1.3, py+Math.sin(sa)*r*1.3); c.stroke();
      break;
    }
    case 'jailer': {
      c.fillStyle = grad(m.color,.15,-.25);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.8, r*.85, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2.5; c.stroke();
      c.fillStyle = '#3a3a4a'; // iron mask
      c.beginPath(); c.arc(px, py-r*.65, r*.34, 0, 7); c.fill(); c.stroke();
      c.fillStyle='#100c14'; c.fillRect(px-r*.22, py-r*.7, r*.44, r*.07);
      c.fillStyle = '#ffd75a'; c.beginPath(); c.arc(px-r*.08, py-r*.67, 1.4, 0, 7); c.arc(px+r*.08, py-r*.67, 1.4, 0, 7); c.fill();
      c.strokeStyle = '#6a6a7a'; c.lineWidth = 2; // chains & manacles
      c.beginPath(); c.moveTo(px-r*.8, py+r*.3); c.quadraticCurveTo(px-r*1.2, py+r*.1, px-r*1.15, py-r*.4); c.stroke();
      c.beginPath(); c.moveTo(px+r*.8, py+r*.3); c.quadraticCurveTo(px+r*1.2, py+r*.1, px+r*1.15, py-r*.4); c.stroke();
      c.fillStyle='#6a6a7a'; c.beginPath(); c.arc(px-r*1.15, py-r*.45, r*.12, 0, 7); c.arc(px+r*1.15, py-r*.45, r*.12, 0, 7); c.fill();
      break;
    }
    /* ---- new floor-2 swamp ---- */
    case 'bog_frog': {
      const sq = 1 + Math.sin(m.wobble*1.6)*.1;
      c.fillStyle = grad(m.color,.3,-.2);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.9*sq, r*.65/sq, 0, 0, 7); c.fill(); c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = '#e8f0c0'; // tall eyes
      c.beginPath(); c.arc(px-r*.3, py-r*.45, r*.18, 0, 7); c.arc(px+r*.3, py-r*.45, r*.18, 0, 7); c.fill();
      dot(-r*.3, py-r*.47, r*.08, '#100c14'); dot(r*.3, py-r*.47, r*.08, '#100c14');
      c.strokeStyle = shade(m.color,-.4); c.lineWidth=2; // folded legs
      c.beginPath(); c.arc(px-r*.55, py+r*.35, r*.28, Math.PI*.2, Math.PI*1.1); c.stroke();
      c.beginPath(); c.arc(px+r*.55, py+r*.35, r*.28, Math.PI*.2, Math.PI*1.1); c.stroke();
      break;
    }
    case 'mud_beast': {
      c.fillStyle = grad(m.color,.15,-.3);
      c.beginPath();
      c.moveTo(px-r*.7, py+r*.8); c.quadraticCurveTo(px-r*.85, py-r*.4, px-r*.2, py-r*.65);
      c.quadraticCurveTo(px+r*.4, py-r*.8, px+r*.7, py-r*.2); c.quadraticCurveTo(px+r*.8, py+r*.6, px, py+r*.75);
      c.closePath(); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.fillStyle = shade(m.color,-.3); // dripping lumps
      c.beginPath(); c.arc(px-r*.3, py+r*.4, r*.16, 0, 7); c.arc(px+r*.25, py+r*.5, r*.13, 0, 7); c.fill();
      dot(-r*.18, py-r*.3, r*.1, '#ffb04a'); dot(r*.18, py-r*.3, r*.1, '#ffb04a');
      break;
    }
    case 'fen_witch': {
      c.fillStyle = grad(m.color,.1,-.35);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.5, r*.7, 0, 0, 7); c.fill(); c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = shade(m.color,.1); // crooked hat
      c.beginPath(); c.ellipse(px, py-r*.55, r*.6, r*.12, 0, 0, 7); c.fill();
      c.beginPath(); c.moveTo(px-r*.3, py-r*.55); c.quadraticCurveTo(px, py-r*1.5, px+r*.4, py-r*.6); c.fill();
      dot(-r*.14, py-r*.35, r*.07, '#b05aff'); dot(r*.14, py-r*.35, r*.07, '#b05aff');
      c.strokeStyle = '#4a3a22'; c.lineWidth = 2; // gnarled staff with a bottled light
      c.beginPath(); c.moveTo(px+r*.6, py+r*.7); c.lineTo(px+r*.7, py-r*.8); c.stroke();
      c.fillStyle = '#7ad8a0'; c.beginPath(); c.arc(px+r*.7, py-r*.9, r*.13, 0, 7); c.fill();
      break;
    }
    case 'marsh_drone': {
      const flap = Math.sin(m.wobble*4);
      c.globalAlpha = .55; // double wings
      for (const s of [-1,1]) for (const lay of [0,.5]){
        c.fillStyle = lay ? '#b0e8c0' : m.color;
        c.beginPath(); c.ellipse(px+s*r*.8, py-r*.2-lay*3, r*.75, r*.2, s*(.5+flap*.3), 0, 7); c.fill();
      }
      c.globalAlpha = 1;
      c.fillStyle = grad(m.color,.3,-.15); // slender body aimed at you
      c.save(); c.translate(px,py); c.rotate(fa);
      c.beginPath(); c.ellipse(0, 0, r*.85, r*.3, 0, 0, 7); c.fill(); c.strokeStyle='#0006'; c.stroke();
      dot(-r*.6, 0, r*.14, '#100c14'); // head eye
      c.restore();
      break;
    }
    case 'leech_bloater': {
      c.fillStyle = grad(m.color,.2,-.25);
      c.beginPath(); c.ellipse(px, py, r*.95, r*.8, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.strokeStyle = shade(m.color,-.35); c.lineWidth = 2; // segments
      for (let i=-2;i<=2;i++){ c.beginPath(); c.arc(px+i*r*.3, py, r*.55, -1.2, 1.2); c.stroke(); }
      c.fillStyle = '#ffd0d0'; // sucker maw
      c.beginPath(); c.arc(px+Math.cos(fa)*r*.7, py+Math.sin(fa)*r*.7, r*.2, 0, 7); c.fill();
      dot(px+Math.cos(fa)*r*.7, py+Math.sin(fa)*r*.7, r*.08, '#7a1a2a');
      break;
    }
    case 'drown_ghoul': {
      c.fillStyle = grad(m.color,.15,-.3);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.55, r*.75, .05, 0, 7); c.fill(); c.strokeStyle='#0007'; c.stroke();
      c.strokeStyle = '#3a6a3a'; c.lineWidth = 1.5; // seaweed strands
      c.beginPath(); c.moveTo(px-r*.3, py-r*.4); c.quadraticCurveTo(px-r*.5, py+r*.2, px-r*.3, py+r*.6); c.stroke();
      c.beginPath(); c.moveTo(px+r*.3, py-r*.3); c.quadraticCurveTo(px+r*.5, py+r*.3, px+r*.35, py+r*.65); c.stroke();
      c.beginPath(); c.arc(px, py-r*.6, r*.32, 0, 7); c.fillStyle = grad(m.color,.3,-.1); c.fill();
      dot(-r*.12, py-r*.62, r*.08, '#d8f0ff'); dot(r*.14, py-r*.6, r*.08, '#d8f0ff');
      c.fillStyle = shade(m.color,-.4); // reaching arms
      c.beginPath(); c.ellipse(px+Math.cos(fa)*r*.85, py+Math.sin(fa)*r*.85-r*.2, r*.3, r*.12, fa, 0, 7); c.fill();
      break;
    }
    /* ---- new floor-3 catacombs ---- */
    case 'grave_archer': {
      c.fillStyle = grad(m.color,.12,-.3);
      c.beginPath(); c.moveTo(px, py-r*.9); c.lineTo(px+r*.55, py+r*.85); c.lineTo(px-r*.55, py+r*.85); c.closePath(); c.fill();
      c.fillStyle = '#1a1a26'; // hood
      c.beginPath(); c.arc(px, py-r*.5, r*.26, 0, 7); c.fill();
      dot(-r*.09, py-r*.52, r*.06, '#7ad8ff'); dot(r*.09, py-r*.52, r*.06, '#7ad8ff');
      c.strokeStyle = '#8a6a3a'; c.lineWidth = 2; // drawn bow aimed at you
      c.save(); c.translate(px+Math.cos(fa)*r*.6, py+Math.sin(fa)*r*.6); c.rotate(fa);
      c.beginPath(); c.arc(0, 0, r*.5, -Math.PI*.4, Math.PI*.4); c.stroke();
      c.strokeStyle='#d8d2c4'; c.lineWidth=1; c.beginPath();
      c.moveTo(Math.cos(-Math.PI*.4)*r*.5, Math.sin(-Math.PI*.4)*r*.5); c.lineTo(-r*.15, 0); c.lineTo(Math.cos(Math.PI*.4)*r*.5, Math.sin(Math.PI*.4)*r*.5); c.stroke();
      c.restore();
      break;
    }
    case 'soul_eater': {
      drawGlow(c, px, py, r*2, m.color, .22);
      c.fillStyle = grad(m.color,.2,-.35);
      c.beginPath(); c.arc(px, py, r*.75, 0, 7); c.fill(); c.strokeStyle='#0008'; c.stroke();
      c.fillStyle = '#0c0a14'; // gaping maw
      c.beginPath(); c.arc(px+Math.cos(fa)*r*.2, py+Math.sin(fa)*r*.2, r*.4, 0, 7); c.fill();
      c.fillStyle = '#e8e3d0'; // jagged teeth ring
      for (let i=0;i<7;i++){
        const ta = i/7*Math.PI*2 + m.wobble*.5;
        c.beginPath();
        c.moveTo(px+Math.cos(fa)*r*.2+Math.cos(ta)*r*.38, py+Math.sin(fa)*r*.2+Math.sin(ta)*r*.38);
        c.lineTo(px+Math.cos(fa)*r*.2+Math.cos(ta+.22)*r*.24, py+Math.sin(fa)*r*.2+Math.sin(ta+.22)*r*.24);
        c.lineTo(px+Math.cos(fa)*r*.2+Math.cos(ta+.45)*r*.38, py+Math.sin(fa)*r*.2+Math.sin(ta+.45)*r*.38);
        c.fill();
      }
      c.strokeStyle = shade(m.color,.4); c.lineWidth = 2; // grasping tendrils
      for (let i=0;i<4;i++){
        const ta = i*1.57 + m.wobble;
        c.beginPath(); c.moveTo(px+Math.cos(ta)*r*.7, py+Math.sin(ta)*r*.7);
        c.quadraticCurveTo(px+Math.cos(ta)*r*1.1, py+Math.sin(ta)*r*1.1+Math.sin(m.wobble*2+i)*4, px+Math.cos(ta)*r*1.35, py+Math.sin(ta)*r*1.2);
        c.stroke();
      }
      break;
    }
    case 'cursed_monk': {
      c.fillStyle = grad(m.color,.15,-.25);
      c.beginPath(); c.ellipse(px, py+r*.15, r*.55, r*.7, 0, 0, 7); c.fill(); c.strokeStyle='#0007'; c.stroke();
      c.fillStyle = shade(m.color,.15); // bald head, third eye
      c.beginPath(); c.arc(px, py-r*.6, r*.32, 0, 7); c.fill();
      dot(-r*.12, py-r*.62, r*.06, '#100c14'); dot(r*.12, py-r*.62, r*.06, '#100c14');
      c.fillStyle = '#c05aff'; c.beginPath(); c.arc(px, py-r*.78, r*.07, 0, 7); c.fill();
      c.strokeStyle = '#8a2a2a'; c.lineWidth = 1.5; // prayer beads
      c.beginPath(); c.arc(px, py+r*.1, r*.42, 0, 7); c.stroke();
      for (let i=0;i<8;i++){ const ta = i*.785; dot(px+Math.cos(ta)*r*.42, py+r*.1+Math.sin(ta)*r*.42, 1.5, '#c9a227'); }
      drawGlow(c, px+Math.cos(fa)*r*.8, py+Math.sin(fa)*r*.8, r*.6, '#c05aff', .25); // glowing fist
      c.fillStyle = shade(m.color,-.1); c.beginPath(); c.arc(px+Math.cos(fa)*r*.8, py+Math.sin(fa)*r*.8, r*.2, 0, 7); c.fill();
      break;
    }
    case 'bone_colossus': {
      c.fillStyle = grad(m.color,.2,-.25);
      // massive ribcage bulk
      c.beginPath(); c.ellipse(px, py, r*.9, r*.95, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=3; c.stroke();
      c.strokeStyle = shade(m.color,-.3); c.lineWidth = 2.5; // ribs
      for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(px-r*.7, py-r*.3+i*r*.35); c.quadraticCurveTo(px, py-r*.5+i*r*.35, px+r*.7, py-r*.3+i*r*.35); c.stroke(); }
      c.fillStyle = '#e8e3d0'; // tiny skull head sunk between shoulders
      c.beginPath(); c.arc(px, py-r*.85, r*.3, 0, 7); c.fill(); c.strokeStyle='#0008'; c.stroke();
      c.fillStyle='#100c14'; c.beginPath(); c.arc(px-r*.1, py-r*.87, r*.07, 0, 7); c.arc(px+r*.1, py-r*.87, r*.07, 0, 7); c.fill();
      c.fillStyle = shade(m.color,-.15); // colossal fists
      c.beginPath(); c.arc(px-r*1.0, py+r*.3, r*.35, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.arc(px+r*1.0, py+r*.3, r*.35, 0, 7); c.fill(); c.stroke();
      break;
    }
    case 'specter': {
      c.globalAlpha = .55;
      for (let i=2;i>=0;i--){
        c.fillStyle = shade(m.color, i*.1);
        c.beginPath();
        c.moveTo(px-r*.5+Math.sin(m.wobble+i)*3, py+r*.6);
        c.quadraticCurveTo(px-r*.6, py-r*.7-i*2, px, py-r*.75);
        c.quadraticCurveTo(px+r*.6, py-r*.7-i*2, px+r*.5+Math.sin(m.wobble+i+1)*3, py+r*.6);
        c.quadraticCurveTo(px, py+r*.25, px-r*.5+Math.sin(m.wobble+i)*3, py+r*.6);
        c.fill();
      }
      c.globalAlpha = 1;
      dot(-r*.16, py-r*.4, r*.08, '#fff'); dot(r*.16, py-r*.4, r*.08, '#fff');
      break;
    }
    case 'death_knight': {
      c.fillStyle = grad(m.color,.25,-.2);
      c.beginPath(); c.ellipse(px, py+r*.1, r*.62, r*.72, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=2; c.stroke();
      c.fillStyle = grad(m.color,.4,-.1);
      c.beginPath(); c.arc(px, py-r*.65, r*.36, 0, 7); c.fill(); c.stroke();
      c.fillStyle='#100c14'; c.fillRect(px-r*.24, py-r*.68, r*.48, r*.08);
      c.fillStyle = '#ff5a5a'; c.beginPath(); c.arc(px-r*.09, py-r*.66, 1.5, 0, 7); c.arc(px+r*.09, py-r*.66, 1.5, 0, 7); c.fill();
      c.fillStyle = shade(m.color,-.3); // curved horns
      c.beginPath(); c.moveTo(px-r*.3, py-r*.9); c.quadraticCurveTo(px-r*.65, py-r*1.15, px-r*.5, py-r*1.35); c.lineTo(px-r*.28, py-r*1.05); c.fill();
      c.beginPath(); c.moveTo(px+r*.3, py-r*.9); c.quadraticCurveTo(px+r*.65, py-r*1.15, px+r*.5, py-r*1.35); c.lineTo(px+r*.28, py-r*1.05); c.fill();
      c.strokeStyle = '#8a94b0'; c.lineWidth = 3; // greatsword planted
      c.beginPath(); c.moveTo(px+r*.75, py+r*.6); c.lineTo(px+r*.95, py-r*.9); c.stroke();
      c.strokeStyle = '#c8d0e0'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(px+r*.55, py+r*.2); c.lineTo(px+r*1.15, py+r*.2); c.stroke();
      break;
    }
    case 'dungeon_heart': {
      const pulse = 1 + Math.sin(G.time*4)*.05;
      c.strokeStyle = '#ff5020'; c.globalAlpha = .5+Math.sin(G.time*4)*.3; c.lineWidth = 3;
      for (let i=0;i<7;i++){
        const va = G.time*.5 + i*Math.PI*2/7;
        c.beginPath(); c.moveTo(px, py);
        c.quadraticCurveTo(px+Math.cos(va)*r*.8, py+Math.sin(va)*r*.8, px+Math.cos(va)*r*1.35, py+Math.sin(va)*r*1.35);
        c.stroke();
      }
      c.globalAlpha = 1;
      const g = c.createRadialGradient(px-r*.3, py-r*.35, r*.2, px, py, r*pulse);
      g.addColorStop(0, '#ff9a5a'); g.addColorStop(.6, '#c9443a'); g.addColorStop(1, '#6a1414');
      c.fillStyle = g;
      c.beginPath();
      const rr = r*pulse;
      c.moveTo(px, py+rr*.85);
      c.bezierCurveTo(px-rr*1.3, py+rr*.25, px-rr*.85, py-rr*.75, px, py-rr*.25);
      c.bezierCurveTo(px+rr*.85, py-rr*.75, px+rr*1.3, py+rr*.25, px, py+rr*.85);
      c.fill();
      c.strokeStyle='#3a0a0a'; c.lineWidth=3; c.stroke();
      dot(-rr*.3, py-rr*.1, rr*.12, '#ffe95a'); dot(rr*.3, py-rr*.1, rr*.12, '#ffe95a');
      break;
    }
    default: {
      if (m.isBoss && drawBossArt(c, m, px, py, r, wob)) break;
      if (drawMobArt(c, m, px, py, r, wob)) break;
      // generated enemies: silhouette follows the design's role
      if (m.behavior==='shooter'){
        // caster: floating rhombus with a watching eye and orbiting sparks
        drawGlow(c, px, py, r*1.9, m.color, .25);
        c.fillStyle = grad(m.color,.4,-.25);
        c.beginPath();
        c.moveTo(px, py-r+wob*.4); c.lineTo(px+r*.75, py); c.lineTo(px, py+r+wob*.4); c.lineTo(px-r*.75, py);
        c.closePath(); c.fill(); c.strokeStyle='#0009'; c.lineWidth=1.5; c.stroke();
        dot(Math.cos(fa)*r*.18, Math.sin(fa)*r*.18, r*.22, '#100c14');
        dot(Math.cos(fa)*r*.18, Math.sin(fa)*r*.18, r*.1, m.color);
        for (let i=0;i<3;i++){
          const a = m.wobble*1.5 + i*2.1;
          c.fillStyle = 'rgba(255,255,255,.4)';
          c.beginPath(); c.arc(px+Math.cos(a)*r*1.15, py+Math.sin(a)*r*.7, 1.6, 0, 7); c.fill();
        }
      } else if (m.role==='tank'){
        // bulwark: heavy rocky hexagon with cracks
        c.fillStyle = grad(m.color,.25,-.35);
        c.beginPath();
        for (let i=0;i<6;i++){ const a = i/6*Math.PI*2 + .5; const rr = r*(i%2?.92:1.05); i?c.lineTo(px+Math.cos(a)*rr,py+Math.sin(a)*rr):c.moveTo(px+Math.cos(a)*rr,py+Math.sin(a)*rr); }
        c.closePath(); c.fill(); c.strokeStyle='#0009'; c.lineWidth=2.5; c.stroke();
        c.strokeStyle = shade(m.color,-.45); c.lineWidth=1.5;
        c.beginPath(); c.moveTo(px-r*.4,py-r*.2); c.lineTo(px-r*.1,py); c.lineTo(px-r*.3,py+r*.4); c.stroke();
        dot(-r*.28+Math.cos(fa)*2, py-r*.25, r*.12, '#ff9c4a'); dot(r*.28+Math.cos(fa)*2, py-r*.25, r*.12, '#ff9c4a');
      } else if (m.role==='brute' || m.role==='horror'){
        // brute/horror: hulking torso, long arms, maw
        c.fillStyle = grad(m.color,.3,-.3);
        c.beginPath(); c.ellipse(px, py+r*.1, r*.85, r*.95, 0, 0, 7); c.fill(); c.strokeStyle='#0009'; c.lineWidth=2; c.stroke();
        c.strokeStyle = shade(m.color,-.35); c.lineWidth = r*.22; // arms
        const sw = Math.sin(m.wobble*1.2)*r*.3;
        c.beginPath(); c.moveTo(px-r*.7,py-r*.2); c.lineTo(px-r*1.15,py+r*.5+sw); c.stroke();
        c.beginPath(); c.moveTo(px+r*.7,py-r*.2); c.lineTo(px+r*1.15,py+r*.5-sw); c.stroke();
        c.fillStyle = '#100c14'; // maw
        c.beginPath(); c.arc(px+Math.cos(fa)*r*.25, py-r*.35, r*.28, 0, 7); c.fill();
        c.fillStyle = '#e8e3d0';
        c.fillRect(px-r*.14+Math.cos(fa)*r*.25, py-r*.45, r*.07, r*.14); c.fillRect(px+r*.07+Math.cos(fa)*r*.25, py-r*.45, r*.07, r*.14);
        dot(-r*.2+Math.cos(fa)*2, py-r*.55, r*.09, m.color); dot(r*.2+Math.cos(fa)*2, py-r*.55, r*.09, m.color);
      } else if (m.behavior==='zigzag'){
        // swarm/stalker: small darting body with flap-wings
        const flap = Math.sin(m.wobble*3);
        c.fillStyle = shade(m.color,-.15);
        for (const s of [-1,1]){
          c.beginPath();
          c.moveTo(px, py);
          c.quadraticCurveTo(px+s*r*1.2, py-r*(.4+flap*.35), px+s*r*1.8, py-r*(.1+flap*.45));
          c.quadraticCurveTo(px+s*r*1.1, py+r*.2, px, py+r*.15);
          c.fill();
        }
        c.fillStyle = grad(m.color);
        c.beginPath(); c.ellipse(px, py, r*.6, r*.5, 0, 0, 7); c.fill(); c.strokeStyle='#0008'; c.lineWidth=1.2; c.stroke();
        dot(-r*.16+Math.cos(fa)*2, py-r*.1, r*.1, '#ff5050'); dot(r*.16+Math.cos(fa)*2, py-r*.1, r*.1, '#ff5050');
      } else {
        // hunter: generic prowler blob with a facing highlight
        c.fillStyle = grad(m.color);
        c.beginPath(); c.arc(px, py+wob*.4, r, 0, 7); c.fill();
        c.strokeStyle='#0009'; c.lineWidth=1.5; c.stroke();
        c.fillStyle='rgba(255,255,255,.22)';
        c.beginPath(); c.arc(px-r*.28, py-r*.3+wob*.4, r*.3, 0, 7); c.fill();
        dot(-r*.25+Math.cos(fa)*2, py-r*.15, r*.11, '#ff5050'); dot(r*.25+Math.cos(fa)*2, py-r*.15, r*.11, '#ff5050');
      }
      if (m.isBoss && m.bossSig){
        c.fillStyle = '#100c14';
        c.font = 'bold '+Math.round(r*1.15)+'px sans-serif'; c.textAlign = 'center';
        c.fillText(m.bossSig, px, py+r*.38+wob*.4);
      }
    }
  }
  if (m.flash>0){
    c.globalAlpha = Math.min(1, m.flash*7);
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
    c.globalAlpha = 1;
  }
  if (m.elite){
    c.fillStyle = '#ffd700';
    c.beginPath();
    c.moveTo(px-r*.4, py-r*.95); c.lineTo(px-r*.4, py-r*1.2); c.lineTo(px-r*.2, py-r*1.05);
    c.lineTo(px, py-r*1.3); c.lineTo(px+r*.2, py-r*1.05); c.lineTo(px+r*.4, py-r*1.2); c.lineTo(px+r*.4, py-r*.95);
    c.fill();
  }
  // hp bar (always visible, rounded) — bosses wear theirs at the top of the screen instead
  if (!m.isBoss){
    const w = m.r*2.2, f = clamp(m.hp/m.maxHp,0,1);
    c.fillStyle = 'rgba(0,0,0,.65)';
    c.beginPath();
    if (c.roundRect) c.roundRect(m.x-w/2-1, m.y-m.r-12, w+2, 6, 3); else c.rect(m.x-w/2-1, m.y-m.r-12, w+2, 6);
    c.fill();
    if (f>0){
      c.fillStyle = '#e04040';
      c.beginPath();
      if (c.roundRect) c.roundRect(m.x-w/2, m.y-m.r-11, Math.max(2,w*f), 4, 2); else c.rect(m.x-w/2, m.y-m.r-11, Math.max(2,w*f), 4);
      c.fill();
    }
  }
  if (G.inspected===m){ c.strokeStyle='#fff'; c.lineWidth=1.5; c.beginPath(); c.arc(m.x,m.y,m.r+6,0,7); c.stroke(); }
  // rarity: a very small, thin outline ring in the rarity color
  if ((m.rar||0) > 0){
    c.strokeStyle = rarColor(m.rar);
    c.lineWidth = (m.rar||0) >= 5 ? 1.5 : 1;
    c.globalAlpha = .7;
    c.beginPath(); c.arc(m.x, m.y, m.r+3, 0, 7); c.stroke();
    c.globalAlpha = 1;
  }
  if (mat) c.restore();
}

function drawChest(c, ch){
  c.fillStyle = '#8a5a2a'; c.fillRect(ch.x-16, ch.y-10, 32, 20);
  c.fillStyle = '#5a3a1a'; c.fillRect(ch.x-16, ch.y-10, 32, 6);
  c.strokeStyle = '#c9a227'; c.lineWidth = 2; c.strokeRect(ch.x-16, ch.y-10, 32, 20);
  c.fillStyle = '#ffd700'; c.fillRect(ch.x-3, ch.y-4, 6, 8);
}
function drawChestOpen(c, ch){
  c.fillStyle = '#5a3a1a'; c.fillRect(ch.x-16, ch.y-4, 32, 14);
  c.fillStyle = '#3a2410'; c.fillRect(ch.x-16, ch.y-12, 32, 8);
}
function drawFountain(c, f, used){
  c.fillStyle = used ? '#3a4a5a' : '#2a6a8a';
  c.beginPath(); c.arc(f.x, f.y, 20, 0, 7); c.fill();
  c.strokeStyle = '#8ab8d8'; c.lineWidth=2; c.stroke();
  if (!used){
    c.fillStyle = '#7ad8ff'; c.globalAlpha = .6+Math.sin(G.time*3)*.3;
    c.beginPath(); c.arc(f.x, f.y, 10+Math.sin(G.time*5)*3, 0, 7); c.fill();
    c.globalAlpha = 1;
    c.fillStyle='#a8e8ff'; c.font='10px sans-serif'; c.textAlign='center'; c.fillText('REST', f.x, f.y-26);
  }
}
function drawShrine(c, s, used){
  c.fillStyle = used ? '#3a3a4a' : '#4a3a6a';
  c.fillRect(s.x-12, s.y-18, 24, 30);
  c.beginPath(); c.moveTo(s.x-16, s.y-18); c.lineTo(s.x, s.y-34); c.lineTo(s.x+16, s.y-18); c.fill();
  c.strokeStyle = '#a05ad8'; c.lineWidth = 2;
  if (!used){ c.globalAlpha = .6+Math.sin(G.time*3)*.4; c.strokeRect(s.x-12, s.y-18, 24, 30); c.globalAlpha=1; }
  else { c.strokeRect(s.x-12, s.y-18, 24, 30); }
}

/* ------------------- Room dressing drawing ------------------- */
function drawDecor(c, d){
  c.save(); c.translate(d.x, d.y); c.rotate(d.rot);
  const s = d.s;
  if (d.kind==='bones'){
    c.strokeStyle = '#cfc8b0'; c.lineWidth = 3*s;
    c.beginPath(); c.moveTo(-9*s, 0); c.lineTo(9*s, 0); c.stroke();
    c.beginPath(); c.moveTo(-5*s, -5*s); c.lineTo(-5*s, 5*s); c.moveTo(4*s, -5*s); c.lineTo(4*s, 5*s); c.stroke();
  } else if (d.kind==='skull'){
    c.fillStyle = '#d8d0b8';
    c.beginPath(); c.arc(0, 0, 6*s, 0, 7); c.fill();
    c.fillStyle = '#1a1428';
    c.beginPath(); c.arc(-2.4*s, -1*s, 1.8*s, 0, 7); c.arc(2.4*s, -1*s, 1.8*s, 0, 7); c.fill();
  } else if (d.kind==='rubble'){
    c.fillStyle = '#3a3252';
    for (let i=0;i<3;i++){ c.beginPath(); c.arc((i-1)*5*s, (i%2)*3*s, 3.5*s, 0, 7); c.fill(); }
  } else if (d.kind==='moss'){
    c.fillStyle = 'rgba(70,130,60,.35)';
    c.beginPath(); c.ellipse(0, 0, 12*s, 7*s, 0, 0, 7); c.fill();
  } else if (d.kind==='shroom'){
    c.fillStyle = '#7a4ad8';
    c.beginPath(); c.arc(0, -2*s, 4*s, Math.PI, 0); c.fill();
    c.fillStyle = '#d8cfc0'; c.fillRect(-1.2*s, -2*s, 2.4*s, 4*s);
  } else if (d.kind==='root'){
    c.strokeStyle = '#4a3a22'; c.lineWidth = 3*s;
    c.beginPath(); c.moveTo(-10*s, 0); c.quadraticCurveTo(0, -7*s, 10*s, 2*s); c.stroke();
    c.lineWidth = 2*s;
    c.beginPath(); c.moveTo(-2*s, -3*s); c.lineTo(2*s, -8*s); c.moveTo(3*s, 0); c.lineTo(8*s, -5*s); c.stroke();
  } else if (d.kind==='urn'){
    c.fillStyle = '#6a5a4a';
    c.beginPath(); c.ellipse(0, -2*s, 4.5*s, 6*s, 0, 0, 7); c.fill();
    c.fillStyle = '#4a3f34'; c.fillRect(-2.5*s, -9*s, 5*s, 3*s);
    c.fillStyle = '#2a2230'; c.beginPath(); c.ellipse(0, 3.5*s, 3*s, 1.5*s, 0, 0, 7); c.fill();
  } else if (d.kind==='barrel'){
    c.save(); c.scale(s,s);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(2,11,13,4,0,0,7); c.fill();
    c.fillStyle = '#6a4a28';
    c.beginPath(); c.moveTo(-11,-10); c.bezierCurveTo(-14,-1,-14,3,-11,10);
    c.lineTo(11,10); c.bezierCurveTo(14,3,14,-1,11,-10); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1;
    for (const ox of [-5,0,5]){ c.beginPath(); c.moveTo(ox,-10); c.quadraticCurveTo(ox*1.25,0,ox,10); c.stroke(); }
    c.fillStyle = '#3d3d46'; c.fillRect(-13,-7,26,3); c.fillRect(-13,4,26,3);
    c.fillStyle = '#8a6a3d'; c.beginPath(); c.ellipse(0,-10,11,4,0,0,7); c.fill();
    c.strokeStyle = '#4a3319'; c.lineWidth = 1.5; c.stroke();
    c.restore();
  } else if (d.kind==='crate'){
    c.save(); c.scale(s,s);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-10,9,24,5);
    c.fillStyle = '#7a5a30'; c.fillRect(-12,-12,24,22);
    c.strokeStyle = '#4a3319'; c.lineWidth = 2; c.strokeRect(-12,-12,24,22);
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(-12,-4); c.lineTo(12,-4); c.moveTo(-12,4); c.lineTo(12,4); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.3)';
    c.beginPath(); c.moveTo(-12,-12); c.lineTo(12,10); c.moveTo(12,-12); c.lineTo(-12,10); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(-12,-12,24,4);
    c.restore();
  } else if (d.kind==='weapon_rack'){
    c.save(); c.scale(s,s);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0,10,17,4,0,0,7); c.fill();
    c.fillStyle = '#4a3a22'; c.fillRect(-17,-3,34,4); c.fillRect(-17,7,34,3);
    for (let i=-1;i<=1;i++){
      c.strokeStyle = '#b8bcc8'; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(i*9+3, 7); c.lineTo(i*9-3, -17); c.stroke();
      c.strokeStyle = '#6a5a3a'; c.lineWidth = 3.5;
      c.beginPath(); c.moveTo(i*9-1, -9); c.lineTo(i*9-5, -12); c.stroke();
    }
    c.restore();
  } else if (d.kind==='skull_pile'){
    c.save(); c.scale(s,s);
    c.strokeStyle = '#b8b09a'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(-14, 8); c.lineTo(14, 5); c.stroke();
    for (const [sx,sy,ss] of [[-8,4,1],[5,6,.9],[-2,-5,1.1],[10,-3,.8]]){
      c.fillStyle = '#d8d0b8'; c.beginPath(); c.arc(sx,sy,6*ss,0,7); c.fill();
      c.fillStyle = '#1a1428';
      c.beginPath(); c.arc(sx-2.2*ss, sy-1, 1.7*ss, 0, 7); c.arc(sx+2.2*ss, sy-1, 1.7*ss, 0, 7); c.fill();
    }
    c.restore();
  } else if (d.kind==='brazier'){
    c.save(); c.scale(s,s);
    const fl = .7+.3*Math.sin(G.time*7 + d.x*1.7);
    drawGlow(c, 0, -10, 34*s, '#ff9c30', .2*fl);
    c.fillStyle = '#26262e';
    c.fillRect(-9,4,3,9); c.fillRect(6,4,3,9);
    c.beginPath(); c.moveTo(-13,-4); c.quadraticCurveTo(-10,6,0,7); c.quadraticCurveTo(10,6,13,-4);
    c.quadraticCurveTo(0,0,-13,-4); c.closePath(); c.fill();
    c.strokeStyle = '#4a4a55'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = 'rgba(255,140,40,.95)';
    c.beginPath(); c.moveTo(-6,-4); c.quadraticCurveTo(-7,-12,0,-18-fl*6); c.quadraticCurveTo(7,-12,6,-4); c.closePath(); c.fill();
    c.fillStyle = '#ffe95a';
    c.beginPath(); c.moveTo(-3,-4); c.quadraticCurveTo(0,-12,0,-13-fl*4); c.quadraticCurveTo(3,-11,3,-4); c.closePath(); c.fill();
    c.restore();
  } else if (d.kind==='banner'){
    c.save(); c.scale(s,s);
    c.fillStyle = '#4a3a22'; c.fillRect(-1.5,-24,3,34);
    c.fillStyle = '#5a2a3a'; c.fillRect(-9,-20,18,26);
    c.beginPath(); c.moveTo(-9,6); c.lineTo(-9,12); c.lineTo(-4.5,8); c.lineTo(0,12); c.lineTo(4.5,8); c.lineTo(9,12); c.lineTo(9,6); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1; c.strokeRect(-9,-20,18,26);
    c.fillStyle = '#c9a227'; c.beginPath(); c.arc(0,-8,4,0,7); c.fill();
    c.restore();
  } else if (d.kind==='coinpile'){
    c.save(); c.scale(s,s);
    c.fillStyle = '#8a6a1a';
    c.beginPath(); c.ellipse(0,4,15,7,0,0,7); c.fill();
    for (const [gx,gy] of [[-9,2],[0,0],[8,3],[-4,-3],[5,-2],[-11,-1],[11,0],[1,5]]){
      c.fillStyle = '#ffd700'; c.beginPath(); c.ellipse(gx,gy,3.4,2.2,0,0,7); c.fill();
      c.fillStyle = '#fff8c0'; c.fillRect(gx-1, gy-1.6, 1.6, 1.2);
    }
    c.restore();
  } else if (d.kind==='gem_pile'){
    c.save(); c.scale(s,s);
    const cols = ['#7a5ad8','#4ad88a','#5ad8ff','#ff5a7a'];
    for (let i=0;i<5;i++){
      const gx = (i-2)*5.5, gy = (i%2)*4-1, gc = cols[i%cols.length];
      c.fillStyle = gc;
      c.beginPath(); c.moveTo(gx, gy-6); c.lineTo(gx+4, gy); c.lineTo(gx, gy+5); c.lineTo(gx-4, gy); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(gx-1, gy-3, 1.4, 3);
    }
    c.restore();
  } else if (d.kind==='urn_tall'){
    c.save(); c.scale(s,s);
    c.fillStyle = '#6a5a4a';
    c.beginPath(); c.ellipse(0,-4,6,11,0,0,7); c.fill();
    c.fillStyle = '#4a3f34'; c.fillRect(-4,-17,8,4);
    c.fillStyle = '#2a2230'; c.beginPath(); c.ellipse(0,7,4.5,2.2,0,0,7); c.fill();
    c.strokeStyle = '#8a7a64'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(-4,-10); c.quadraticCurveTo(0,-8,4,-10); c.stroke();
    c.restore();
  } else if (d.kind==='bench'){
    c.save(); c.scale(s,s);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-16,10,34,4);
    c.fillStyle = '#6a4a28'; c.fillRect(-18,-4,36,6);
    c.fillStyle = '#4a3319'; c.fillRect(-14,2,4,9); c.fillRect(10,2,4,9);
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(-18,-4,36,2);
    c.restore();
  } else if (d.kind==='lantern'){
    c.save(); c.scale(s,s);
    const fl = .7+.3*Math.sin(G.time*6 + d.y);
    drawGlow(c, 0, -20, 26*s, '#ffcf70', .25*fl);
    c.fillStyle = '#3a3a42'; c.fillRect(-1.5,-26,3,34); c.fillRect(-6,8,12,3);
    c.fillStyle = '#26262e'; c.fillRect(-5,-26,10,10);
    c.fillStyle = 'rgba(255,220,140,'+(.55+.35*fl).toFixed(2)+')'; c.fillRect(-3.4,-24.4,6.8,6.8);
    c.fillStyle = '#3a3a42'; c.beginPath(); c.moveTo(-6,-26); c.lineTo(0,-31); c.lineTo(6,-26); c.closePath(); c.fill();
    c.restore();
  } else if (d.kind==='plant'){
    c.save(); c.scale(s,s);
    c.fillStyle = '#7a4a2a'; c.fillRect(-6,-2,12,10);
    c.fillStyle = '#5a3620'; c.fillRect(-6,-2,12,3);
    c.strokeStyle = '#4a8a3a'; c.lineWidth = 2;
    for (let i=0;i<5;i++){
      const a = -Math.PI/2 + (i-2)*.5;
      c.beginPath(); c.moveTo(0,-2);
      c.quadraticCurveTo(Math.cos(a)*8, -2+Math.sin(a)*10, Math.cos(a)*13, -2+Math.sin(a)*15);
      c.stroke();
    }
    c.restore();
  } else if (d.kind==='candle'){
    c.save(); c.scale(s,s);
    const fl = .75+.25*Math.sin(G.time*9 + d.x);
    drawGlow(c, 0, -10, 22*s, '#ffcf70', .22*fl);
    for (const [cx2,hgt] of [[-6,9],[1,13],[7,7]]){
      c.fillStyle = '#d8cfc0'; c.fillRect(cx2-2, -hgt, 4, hgt+8);
      c.fillStyle = '#ff9c30';
      c.beginPath(); c.ellipse(cx2, -hgt-3, 1.6, 3.4*fl, 0, 0, 7); c.fill();
      c.fillStyle = '#ffe95a';
      c.beginPath(); c.ellipse(cx2, -hgt-2.4, .8, 1.8*fl, 0, 0, 7); c.fill();
    }
    c.fillStyle = '#4a3f34'; c.fillRect(-10,6,20,3);
    c.restore();
  } else if (d.kind==='censer'){
    c.save(); c.scale(s,s);
    c.strokeStyle = '#8a8a96'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-8,-16); c.lineTo(0,-4); c.lineTo(8,-16); c.stroke();
    c.fillStyle = '#5a5a66';
    c.beginPath(); c.moveTo(-7,-4); c.quadraticCurveTo(0,6,7,-4); c.quadraticCurveTo(0,-1,-7,-4); c.closePath(); c.fill();
    const sm = (G.time*1.4)%1;
    c.strokeStyle = 'rgba(180,180,200,'+(.4*(1-sm)).toFixed(2)+')'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0,-6);
    c.quadraticCurveTo(5*Math.sin(sm*7), -14-sm*12, 3*Math.sin(sm*5+2), -18-sm*16); c.stroke();
    c.restore();
  } else if (d.kind==='chains'){
    c.save(); c.scale(s,s);
    c.fillStyle = '#55505e';
    c.beginPath(); c.ellipse(-6,3,9,4,.3,0,7); c.fill();
    c.beginPath(); c.ellipse(5,6,8,3.5,-.2,0,7); c.fill();
    c.setLineDash([3,2]); c.strokeStyle = '#7a7484'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-14,2); c.quadraticCurveTo(0,-4,13,5); c.stroke();
    c.setLineDash([]);
    c.restore();
  } else if (d.kind==='obelisk'){
    c.save(); c.scale(s,s);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(2,12,8,3,0,0,7); c.fill();
    c.fillStyle = '#4a4458';
    c.beginPath(); c.moveTo(-6,12); c.lineTo(-3,-16); c.lineTo(3,-16); c.lineTo(6,12); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(-6,12); c.lineTo(-3,-16); c.lineTo(0,-16); c.lineTo(-2,12); c.closePath(); c.fill();
    const pulse = .5+.5*Math.sin(G.time*3 + d.y);
    drawGlow(c, 0, -18, 12*s, '#d84aff', .4*pulse);
    c.fillStyle = '#d84aff'; c.beginPath(); c.arc(0,-17,2.4,0,7); c.fill();
    c.restore();
  } else { // crack
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 2*s;
    c.beginPath(); c.moveTo(-8*s, 0); c.lineTo(-2*s, 3*s); c.lineTo(3*s, -2*s); c.lineTo(9*s, 2*s); c.stroke();
  }
  c.restore();
}

function drawTrap(c, tr){
  // completed room: traps are broken — inert, with a wrecked look
  if (G.room.state==='cleared' || G.room.clearedOnce){ drawTrapBroken(c, tr); return; }
  const warn = trapWarning(tr, G.time), act = trapActive(tr, G.time);
  if (tr.type==='spike'){
    c.fillStyle = '#2c2440';
    c.beginPath(); c.arc(tr.x, tr.y, 24, 0, 7); c.fill();
    c.strokeStyle = '#4a3f66'; c.lineWidth = 2; c.stroke();
    if (act){
      c.fillStyle = '#c8cadd';
      for (let i=0;i<5;i++){
        const a = i/5*Math.PI*2 + 0.5;
        const sx = tr.x+Math.cos(a)*10, sy = tr.y+Math.sin(a)*10;
        c.beginPath(); c.moveTo(sx-3, sy+3); c.lineTo(sx, sy-11); c.lineTo(sx+3, sy+3); c.closePath(); c.fill();
      }
    } else if (warn){
      c.strokeStyle = 'rgba(220,120,80,'+(0.25+Math.sin(G.time*10)*0.2)+')'; c.lineWidth = 2;
      c.beginPath(); c.arc(tr.x, tr.y, 20, 0, 7); c.stroke();
    }
  } else if (tr.type==='vent'){
    c.fillStyle = '#241e36';
    c.beginPath(); c.arc(tr.x, tr.y, 14, 0, 7); c.fill();
    c.strokeStyle = '#5a4a30'; c.lineWidth = 2;
    for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(tr.x-9, tr.y-6+i*6); c.lineTo(tr.x+9, tr.y-6+i*6); c.stroke(); }
    if (act){
      const f = Math.sin(G.time*20)*0.5+0.5;
      c.fillStyle = 'rgba(255,'+(120+f*80)+',40,'+(0.55+f*0.3)+')';
      c.beginPath(); c.arc(tr.x, tr.y, 18+f*4, 0, 7); c.fill();
    } else if (warn){
      c.strokeStyle = 'rgba(255,150,60,'+(0.3+Math.sin(G.time*10)*0.2)+')'; c.lineWidth = 2;
      c.beginPath(); c.arc(tr.x, tr.y, 18, 0, 7); c.stroke();
    }
  } else { // pool
    const col = 'rgba(110,50,160,';
    c.fillStyle = col+'0.5)';
    c.beginPath(); c.arc(tr.x, tr.y, 42, 0, 7); c.fill();
    c.strokeStyle = col+'0.85)'; c.lineWidth = 2; c.stroke();
    for (let i=0;i<3;i++){
      const ph = (G.time*0.7 + i*2.1) % 1;
      c.strokeStyle = col+(0.5*(1-ph))+')';
      c.beginPath(); c.arc(tr.x, tr.y, 42*(1-ph), 0, 7); c.stroke();
    }
  }
}

/* broken traps: inert rubble once the room is completed */
function drawTrapBroken(c, tr){
  c.save();
  c.globalAlpha = .75;
  if (tr.type==='spike'){
    c.fillStyle = '#241e30';
    c.beginPath(); c.arc(tr.x, tr.y, 24, 0, 7); c.fill();
    c.strokeStyle = '#3a3248'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#55506a'; c.lineWidth = 2; // bent, useless spikes
    c.beginPath(); c.moveTo(tr.x-10, tr.y+4); c.lineTo(tr.x-4, tr.y-6); c.lineTo(tr.x-9, tr.y-11); c.stroke();
    c.beginPath(); c.moveTo(tr.x+8, tr.y+6); c.lineTo(tr.x+4, tr.y-4); c.lineTo(tr.x+12, tr.y-7); c.stroke();
    c.strokeStyle = '#14101f'; c.lineWidth = 1.5; // cracks
    c.beginPath(); c.moveTo(tr.x-14, tr.y-8); c.lineTo(tr.x-4, tr.y+2); c.lineTo(tr.x+6, tr.y-4); c.lineTo(tr.x+14, tr.y+6); c.stroke();
  } else if (tr.type==='vent'){
    c.fillStyle = '#1d1828';
    c.beginPath(); c.arc(tr.x, tr.y, 14, 0, 7); c.fill();
    c.strokeStyle = '#3a3248'; c.lineWidth = 2;
    for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(tr.x-9, tr.y-6+i*6); c.lineTo(tr.x+9, tr.y-6+i*6); c.stroke(); }
    c.strokeStyle = '#0f0c16'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(tr.x-6, tr.y-10); c.lineTo(tr.x+2, tr.y-2); c.lineTo(tr.x-2, tr.y+8); c.stroke();
  } else { // pool — dried up
    c.fillStyle = 'rgba(40,32,54,.6)';
    c.beginPath(); c.arc(tr.x, tr.y, 42, 0, 7); c.fill();
    c.strokeStyle = '#3a3248'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#221c38'; c.lineWidth = 1.5;
    for (let i=0;i<3;i++){
      const a = i*2.1 + 0.6;
      c.beginPath(); c.moveTo(tr.x+Math.cos(a)*8, tr.y+Math.sin(a)*8);
      c.lineTo(tr.x+Math.cos(a)*26, tr.y+Math.sin(a)*26);
      c.lineTo(tr.x+Math.cos(a+.4)*38, tr.y+Math.sin(a+.4)*38);
      c.stroke();
    }
  }
  c.restore();
}

function drawObstacle(c, o, theme){
  theme = theme || (FLOORS[G.floor-1]||FLOORS[0]).theme;
  const fl = o.flavor||'';
  const isCrystal = fl.includes('crystal');
  const isRock = fl.includes('rock') || fl==='boulder' || fl==='tombstone';
  c.save();
  // drop shadow
  c.fillStyle = 'rgba(0,0,0,.35)';
  if (o.shape==='circle'){ c.beginPath(); c.ellipse(o.x+3, o.y+4, o.r, o.r*0.7, 0, 0, 7); c.fill(); }
  else { c.fillRect(o.x-o.w/2+3, o.y-o.h/2+4, o.w, o.h); }
  if (o.shape==='circle'){
    if (!isRock && !isCrystal){ // pillar / root / ossuary: round stone
      const g = c.createRadialGradient(o.x-o.r*.4, o.y-o.r*.5, 2, o.x, o.y, o.r);
      g.addColorStop(0, theme.stone[0]); g.addColorStop(1, theme.stone[1]);
      c.fillStyle = g; c.beginPath(); c.arc(o.x, o.y, o.r, 0, 7); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2; c.stroke();
      if (fl==='root'){ // gnarled roots crawling over the stone
        c.strokeStyle = 'rgba(30,20,10,.6)'; c.lineWidth = 2.5;
        for (let i=0;i<3;i++){
          const a = o.x*0.1+i*2.1;
          c.beginPath();
          c.moveTo(o.x-Math.cos(a)*o.r, o.y-Math.sin(a)*o.r);
          c.quadraticCurveTo(o.x+Math.cos(a)*o.r*.4, o.y+Math.sin(a)*o.r*.4-6, o.x+Math.cos(a)*o.r, o.y+Math.sin(a)*o.r);
          c.stroke();
        }
      } else if (fl==='ossuary'){ // stacked bone rings
        c.strokeStyle = 'rgba(220,210,180,.5)'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(o.x, o.y, o.r*0.55, 0, 7); c.stroke();
        c.beginPath(); c.arc(o.x, o.y, o.r*0.3, 0, 7); c.stroke();
      } else {
        c.strokeStyle = 'rgba(0,0,0,.3)';
        c.beginPath(); c.arc(o.x, o.y, o.r*0.55, 0, 7); c.stroke();
      }
    } else if (isRock){
      c.fillStyle = shade(theme.stone[1], .18);
      c.beginPath();
      c.moveTo(o.x-o.r, o.y+o.r*0.5); c.lineTo(o.x-o.r*0.6, o.y-o.r*0.7); c.lineTo(o.x+o.r*0.3, o.y-o.r);
      c.lineTo(o.x+o.r, o.y-o.r*0.2); c.lineTo(o.x+o.r*0.6, o.y+o.r*0.7); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2; c.stroke();
      if (fl==='tombstone'){ // a grave marker cross
        c.strokeStyle = 'rgba(220,210,190,.7)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(o.x, o.y-o.r*0.9); c.lineTo(o.x, o.y+o.r*0.6);
        c.moveTo(o.x-o.r*0.45, o.y-o.r*0.3); c.lineTo(o.x+o.r*0.45, o.y-o.r*0.3); c.stroke();
      }
    } else { // crystal
      const pulse = 0.6+Math.sin(G.time*2+o.x)*0.25;
      c.fillStyle = theme.crystal;
      c.globalAlpha = pulse;
      c.beginPath();
      c.moveTo(o.x, o.y-o.r*1.4); c.lineTo(o.x+o.r*0.8, o.y); c.lineTo(o.x, o.y+o.r*1.1); c.lineTo(o.x-o.r*0.8, o.y);
      c.closePath(); c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = shade(theme.crystal, .45); c.lineWidth = 1.5; c.stroke();
    }
  } else {
    // broken wall segment
    c.fillStyle = '#3b3254';
    c.fillRect(o.x-o.w/2, o.y-o.h/2, o.w, o.h);
    c.fillStyle = '#4c4268';
    c.fillRect(o.x-o.w/2, o.y-o.h/2, o.w, Math.min(6, o.h/3));
    c.strokeStyle = '#221c38'; c.lineWidth = 2;
    c.strokeRect(o.x-o.w/2, o.y-o.h/2, o.w, o.h);
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1;
    c.beginPath();
    if (o.w > o.h){ for (let x=o.x-o.w/2+14; x<o.x+o.w/2; x+=14){ c.moveTo(x, o.y-o.h/2); c.lineTo(x, o.y+o.h/2); } }
    else { for (let y=o.y-o.h/2+14; y<o.y+o.h/2; y+=14){ c.moveTo(o.x-o.w/2, y); c.lineTo(o.x+o.w/2, y); } }
    c.stroke();
  }
  c.restore();
}

function drawPortal(c, pt){
  if (pt.used) return;
  const t = G.time;
  // swirling gate
  for (let i=4; i>=0; i--){
    const rr = 30 - i*4.5;
    const a0 = t*(1.4 + i*0.5) * (i%2 ? 1 : -1);
    c.strokeStyle = 'rgba('+(140+i*20)+',60,220,'+(0.16+i*0.12)+')';
    c.lineWidth = 4;
    c.beginPath(); c.arc(pt.x, pt.y, rr, a0, a0+Math.PI*1.5); c.stroke();
  }
  const glow = 0.55+Math.sin(t*3)*0.2;
  const g = c.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, 26);
  g.addColorStop(0, 'rgba(230,200,255,'+glow+')');
  g.addColorStop(1, 'rgba(120,40,200,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(pt.x, pt.y, 26, 0, 7); c.fill();
  // stone frame
  c.strokeStyle = '#5a4a7a'; c.lineWidth = 3;
  c.beginPath(); c.arc(pt.x, pt.y, 33, 0, 7); c.stroke();
}

/* the colossal gate down to the next floor */
function drawExitPortal(c, pt){
  const t = G.time;
  // great stone arch
  c.strokeStyle = '#7a8a5a'; c.lineWidth = 6;
  c.beginPath(); c.arc(pt.x, pt.y, 66, Math.PI*1.05, Math.PI*1.95); c.stroke();
  // swirling energy — much bigger than the wandering gate
  for (let i=6; i>=0; i--){
    const rr = 58 - i*7;
    const a0 = t*(1.1 + i*0.4) * (i%2 ? 1 : -1);
    c.strokeStyle = 'rgba(90,'+(200-i*10)+','+(140+i*8)+','+(0.12+i*0.1)+')';
    c.lineWidth = 5;
    c.beginPath(); c.arc(pt.x, pt.y, rr, a0, a0+Math.PI*1.4); c.stroke();
  }
  const glow = 0.5+Math.sin(t*2.4)*0.2;
  const g = c.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, 52);
  g.addColorStop(0, 'rgba(200,255,220,'+glow+')');
  g.addColorStop(1, 'rgba(40,180,110,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(pt.x, pt.y, 52, 0, 7); c.fill();
  // label
  c.fillStyle = '#a8f0c8'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center';
  c.fillText('DOWN', pt.x, pt.y-76);
}

/* ------------------- Portal prompt (Yes / No) ------------------- */
function showPortalPrompt(text, onConfirm, pt){
  // while the boss-boon modal is up, a gate prompt would open invisibly
  // underneath it (z 40 < 65) and read as "the portal does nothing"
  if (G.portalPromptOpen || G.boonChoiceOpen) return;
  G.portalPromptOpen = true;
  G.portalPromptPt = pt || null;   // the feature object this prompt belongs to
  let el = document.getElementById('portal-prompt');
  if (!el){
    el = document.createElement('div');
    el.id = 'portal-prompt';
    el.style.cssText = 'position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:40;'+
      'background:#1a1430;border:2px solid #8a5ad8;border-radius:10px;padding:18px 26px;text-align:center;'+
      'color:#e8e0f8;font-family:sans-serif;box-shadow:0 0 30px rgba(120,60,220,.5)';
    document.getElementById('game').appendChild(el);
  }
  el.innerHTML = `<div style="font-size:15px;margin-bottom:12px">${text}</div>
    <button id="portal-yes" style="margin:0 8px;padding:7px 20px;cursor:pointer;background:#6a3ab8;color:#fff;border:1px solid #a88ae8;border-radius:6px">Enter</button>
    <button id="portal-no" style="margin:0 8px;padding:7px 20px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px">Stay</button>`;
  el.classList.remove('hidden');
  el.querySelector('#portal-yes').onclick = ()=>{
    closePortalPrompt();
    onConfirm();
  };
  el.querySelector('#portal-no').onclick = closePortalPrompt;
}
function closePortalPrompt(){
  G.portalPromptOpen = false;
  G.portalPromptPt = null;
  const el = document.getElementById('portal-prompt');
  if (el) el.classList.add('hidden');
}

/* ------------------- Tooltips (hover any spell / item) ------------------- */
function ensureTooltipCss(){
  if (document.getElementById('tip-css')) return;
  const st = document.createElement('style');
  st.id = 'tip-css';
  st.textContent = `
    #vibe-tip{position:fixed;z-index:300;pointer-events:none;max-width:260px;background:#0f0c1e;
      border:1px solid #6a5a9a;border-radius:6px;padding:8px 11px;color:#e8e0d0;font-family:sans-serif;
      font-size:12px;line-height:1.5;box-shadow:0 4px 18px rgba(0,0,0,.8);display:none}
    .stat-bars{margin:4px 0}
    .sb-row{display:flex;align-items:center;gap:6px;margin:2.5px 0}
    .sb-l{width:86px;font-size:10.5px;color:#b7aed6;flex:none;text-align:right}
    .sb-track{flex:1;height:7px;background:rgba(0,0,0,.5);border-radius:999px;overflow:hidden}
    .sb-track-sm{width:84px;flex:none}
    .sb-ic{font-size:11px;font-family:'Segoe UI Emoji','Noto Color Emoji',sans-serif}
    .sb-ic svg{filter:drop-shadow(0 0 2px rgba(0,0,0,.7))}
    .sb-fill{height:100%;border-radius:999px}
    .sb-v{width:44px;font-size:10.5px;font-weight:600;color:#f0ecff;flex:none}
    .shrine-card{width:110px;height:150px;border-radius:10px;cursor:pointer;position:relative;
      background:linear-gradient(160deg,#2a2148,#141024);border:2px solid #554a77;display:inline-block;
      margin:0 8px;vertical-align:middle;transition:transform .15s}
    .shrine-card:hover{transform:translateY(-8px)}
    .shrine-card.flipped{cursor:default}
    .shrine-back{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
      font-size:34px;color:#c9a227}
    .shrine-face{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;text-align:center}
    /* effect keywords: dotted underline, hover for explanation */
    [data-eff]{border-bottom:1px dotted #8a6ad8;cursor:help}
    /* GODLY prismatic shine */
    .prism{animation:prism-hue 2.2s linear infinite}
    @keyframes prism-hue{0%{color:#ff5a5a}16%{color:#ffd75a}33%{color:#5aff8a}50%{color:#5ad8ff}66%{color:#8a5aff}83%{color:#ff5ad8}100%{color:#ff5a5a}}
    .prism-border{animation:prism-border 2.2s linear infinite !important}
    @keyframes prism-border{0%{border-color:#ff5a5a;box-shadow:0 0 6px #ff5a5a}16%{border-color:#ffd75a;box-shadow:0 0 6px #ffd75a}33%{border-color:#5aff8a;box-shadow:0 0 6px #5aff8a}50%{border-color:#5ad8ff;box-shadow:0 0 6px #5ad8ff}66%{border-color:#8a5aff;box-shadow:0 0 6px #8a5aff}83%{border-color:#ff5ad8;box-shadow:0 0 6px #ff5ad8}100%{border-color:#ff5a5a;box-shadow:0 0 6px #ff5a5a}}`;
  document.head.appendChild(st);
}

function initTooltip(){
  ensureTooltipCss();
  if (document.getElementById('vibe-tip')) return;
  const tip = document.createElement('div');
  tip.id = 'vibe-tip';
  document.body.appendChild(tip);
  let cur = null, mx = 0, my = 0;
  const render = shift=>{
    if (cur && (cur._tipHtml || cur._tipShift)){
      let html = (shift && cur._tipShift) ? cur._tipShift : cur._tipHtml;
      if (typeof html === 'function') html = html();
      tip.innerHTML = html;
      tip.style.display = 'block';
      const x = Math.min(mx+14, window.innerWidth-280);
      const y = Math.min(my+16, window.innerHeight-140);
      tip.style.left = x+'px'; tip.style.top = y+'px';
    } else tip.style.display = 'none';
  };
  document.addEventListener('mousemove', e=>{
    mx = e.clientX; my = e.clientY;
    const t = e.target.closest ? e.target.closest('.has-tip') : null;
    cur = (t && (t._tipHtml || t._tipShift)) ? t : null;
    render(e.shiftKey);
  });
  // re-render the visible tip when Shift is pressed/released (scaling breakdown)
  window.addEventListener('keydown', e=>{ if (e.key==='Shift') render(true); });
  window.addEventListener('keyup', e=>{ if (e.key==='Shift') render(false); });
}
function attachTip(el, html){ el.classList.add('has-tip'); el._tipHtml = html; }
function attachTip2(el, html, shiftHtml){ el.classList.add('has-tip'); el._tipHtml = html; el._tipShift = shiftHtml; }

/* spell damage math mirror: final numbers with the viewer's current stats.
   In the hub there is no player: still return the scaling factor so the
   Shift view works there too (shows "per point" instead of a personal total). */
function spellFinalNumbers(def){
  const pow = (def.scl && def.scl.pow) || { [def.scale==='force'?'force':'intelligence']: def.kind==='melee' ? def.dmg/10 : .55 };
  const parts = Object.entries(pow).map(([st, coef])=>({ stat:st, label:STAT_LABEL[st]||st, coef }));
  const p = G.player;
  if (!p) return { parts, dmg:null, heal:null, noPlayer:true };
  const scaleBoost = 1 + (statOf(p,'scale')||0)/100; // hidden Scale stat: % stronger scaling
  const stat = parts.reduce((s,pt)=> s + statOf(p, pt.stat)*pt.coef, 0) * scaleBoost;
  const out = { parts, stat, dmg:null, heal:null };
  if (def.dmg) out.dmg = Math.round((def.dmg + stat)*10)/10;
  if (def.heal) out.heal = Math.round((def.heal + stat + p.stats.hp*0.08)*10)/10;
  return out;
}
/* human-readable list of the stats a spell scales with, e.g. "Intelligence + Force" */
function spellPowLabel(def){
  const fin = spellFinalNumbers(def);
  if (!fin.parts || !fin.parts.length) return 'nothing';
  return fin.parts.map(pt=> (fin.noPlayer && pt.coef!==1) ? Math.round(pt.coef*100)/100+' '+pt.label : pt.label).join(' + ');
}
/* plain-language explanations of the effects a spell applies (Shift view) */
const EFFECT_EXPLAIN = {
  burn: 'Burn: target takes fire damage over time',
  chill: 'Chill: target moves 50% slower',
  stun: 'Stun: target cannot move or attack',
  fear: 'Fear: target flees away from you',
  curse: 'Curse: target deals 30% less damage',
  dot: 'Poison: damage per second for 3s',
  pierce: 'Pierce: the projectile passes through enemies',
  knock: 'Knockback: pushes the target away',
  jumps: 'Bounces: recasts the spell from the enemy touched onto another enemy — full effect each time, once per stacked Bounce',
  block: 'Wall: enemies cannot walk through',
  selfHeal: 'Also heals you when it hits',
  healCloud: 'Standing inside regenerates your health',
  leech: 'Heals you for a share of the damage dealt',
  crit: 'Can crit: rolls your Crit stat for critical damage (1.5× at base)',
  rage: 'Rage buff: +30% Force while active',
  blessing: 'Blessing buff: +30% Armor & Magic Armor',
  stoneskin: 'Stoneskin buff: +30% Armor',
  haste: 'Haste buff: +30% movement speed while active',
};
function spellEffectExplain(def){
  const keys = [];
  if (def.burn) keys.push('burn');
  if (def.chill) keys.push('chill');
  if (def.stun) keys.push('stun');
  if (def.fear) keys.push('fear');
  if (def.curse) keys.push('curse');
  if (def.dot) keys.push('dot');
  if (def.pierce) keys.push('pierce');
  if (def.knock) keys.push('knock');
  if (def.jumps) keys.push('jumps');
  if (def.block) keys.push('block');
  if (def.selfHeal) keys.push('selfHeal');
  if (def.healCloud) keys.push('healCloud');
  if (def.leech) keys.push('leech');
  if (def.crit) keys.push('crit');
  if (def.buff) keys.push(def.buff);
  return keys.map(k=>EFFECT_EXPLAIN[k]).filter(Boolean);
}
function spellTipHtml(def, shift){
  const socks = (G.player && G.player.actions) ? G.player.actions.flatMap(a => actionBoonList(a)
    .filter(id => a.spell===def.id && (BOONS_BY_ID[id]||SPELL_BOONS_BY_ID[id]))
    .map(id => BOONS_BY_ID[id]||SPELL_BOONS_BY_ID[id])) : [];
  const cost = def.cost.mana ? def.cost.mana+' mana' : def.cost.endurance+' endurance';
  const fin = spellFinalNumbers(def);
  const bits = [];
  if (fin){
    if (def.dmg) bits.push(shift
      ? (fin.noPlayer
          ? 'Base '+def.dmg+' <span style="color:#7fd4a8">+ '+fin.parts.map(pt=>'+'+pt.coef+' per '+pt.label+' point').join(', ')+'</span>'
          : 'Base '+def.dmg+' <span style="color:#7fd4a8">+ '+Math.round((fin.dmg-def.dmg)*10)/10+' ('+fin.parts.map(pt=>pt.label).join('+')+')</span> = <b>'+fin.dmg+'</b>')
      : 'Damage <b>'+fin.dmg+'</b>');
    if (def.heal && !def.healCloud) bits.push(shift
      ? (fin.noPlayer
          ? 'Base '+def.heal+' <span style="color:#7fd4a8">+ '+fin.parts.map(pt=>'+'+pt.coef+' per '+pt.label+' point').join(', ')+'</span>'
          : 'Base '+def.heal+' <span style="color:#7fd4a8">+ '+Math.round(fin.heal-def.heal)+' ('+fin.parts.map(pt=>pt.label).join('+')+')</span> = <b>'+fin.heal+'</b>')
      : 'Heal <b>'+fin.heal+'</b>');
  } else {
    if (def.dmg) bits.push('Damage '+def.dmg);
    if (def.heal && !def.healCloud) bits.push('Heal '+def.heal);
  }
  if (def.crit) bits.push('✩ Can crit');
  if (def.critBonus) bits.push('✩ Crit +'+def.critBonus+'%');
  if (def.burn) bits.push('Burn ×'+Math.round(def.burn)+' stack'+(Math.round(def.burn)>1?'s':'')+' (stacks on hit)');
  if (def.chill) bits.push('Chill '+def.chill+'s');
  if (def.stun) bits.push('Stun '+def.stun+'s');
  if (def.fear) bits.push('Fear '+def.fear+'s');
  if (def.curse) bits.push('Curse '+def.curse+'s');
  if (def.dot) bits.push('Poison ×'+Math.round(def.dot)+' stack'+(Math.round(def.dot)>1?'s':'')+' (stacks on hit)');
  if (def.pierce) bits.push('Pierce ×'+def.pierce);
  if (def.knock) bits.push('Knockback');
  if (def.jumps) bits.push('Bounces ×'+def.jumps+' (recasts)');
  if (def.count) bits.push('×'+def.count);
  if (def.radius) bits.push('Radius '+def.radius);
  if (def.dashDist || def.leapDist) bits.push('Distance '+(def.dashDist||def.leapDist));
  if (def.block) bits.push('Blocks enemies');
  if (def.wallDur) bits.push('Lasts '+def.wallDur+'s');
  if (def.selfHeal) bits.push('Heals you '+def.selfHeal);
  if (def.healCloud) bits.push('Heals you inside');
  if (def.delay && def.kind==='strike') bits.push('Delay '+def.delay+'s');
  if (def.leech) bits.push('Leech '+Math.round(def.leech*100)+'%');
  if (def.buff) bits.push('Buff: '+def.buff);
  if (def.summon){
    const md = MINIONS[def.summon];
    const hpSw = md.hpScaleWith || md.scaleWith || 'endurance';
    const dmgSw = md.dmgScaleWith || md.scaleWith || 'force';
    const p = G.player;
    const lvl = p ? p.level : 1;
    const hpStat = p ? statOf(p, hpSw) : 0;
    const dmgStat = p ? statOf(p, dmgSw) : 0;
    const sf = summonScaleFactor(def.rar);
    const hp = Math.round((md.hp*(1+lvl*.08) + hpStat*10*sf) * (def.minionHpMult||1));
    const dmg = Math.round((md.dmg*(1+lvl*.06) + dmgStat*1.8*sf) * (def.minionDmgMult||1));
    const atkInt = Math.round(((def.minionAtkInt||md.atkInt)||.8)/((def.minionAtkMult||1))*100)/100;
    const mFx = def.minionEffects ? Object.entries(def.minionEffects).filter(([k])=>k!=='dotDur').map(([k,v])=>k==='burn'?'burn ×'+v:k==='dot'?'poison ×'+v+(def.minionEffects.dotDur?' ('+def.minionEffects.dotDur+'s)':''):k+' '+v+'s').join(' · ') : null;
    const atkDesc = md.attack==='spell' ? 'casts '+(SPELLS[md.spell]?SPELLS[md.spell].name:'a spell')
      : md.attack==='ranged' ? 'ranged attacker' : 'melee attacker';
    const hpF = (sf<1?' ×'+sf+' (spell rarity)':'')+((def.minionHpMult||1)!==1?' ×'+def.minionHpMult+' (boon)':'');
    const dmgF = (sf<1?' ×'+sf+' (spell rarity)':'')+((def.minionDmgMult||1)!==1?' ×'+def.minionDmgMult+' (boon)':'');
    const spdF = ((def.minionAtkMult||1)!==1?' (boon: ×'+def.minionAtkMult+' attack speed)':'');
    const baseCount = (SPELLS[def.id] && SPELLS[def.id].count) || 1;
    const countF = ((def.count||1) > baseCount) ? ' (incl. +'+((def.count||1)-baseCount)+' boon)' : '';
    const lifeF = (def.lifeBonus ? ' (+'+def.lifeBonus+'s boon)' : '');
    if (shift){
      bits.push('Summons ×'+(def.count||1)+countF+' '+md.name+' ('+atkDesc+')');
      bits.push('HP: '+md.hp+' base ×(1+lvl×0.08) + '+hpStat+' '+STAT_LABEL[hpSw]+'×10'+hpF+' = <b>'+hp+'</b>');
      bits.push('Damage: '+md.dmg+' base ×(1+lvl×0.06) + '+dmgStat+' '+STAT_LABEL[dmgSw]+'×1.8'+dmgF+' = <b>'+dmg+'</b>');
      bits.push('Speed '+(def.minionSpeed||md.speed)+' · attacks every '+atkInt+'s'+spdF+' · lasts '+(md.life+(def.lifeBonus||0))+'s'+lifeF);
      if (mFx) bits.push('Attacks apply: '+mFx);
      bits.push('Crit: '+(md.critWith==='crit' ? '= your Crit stat' : 'half your Crit stat (min 5%)'));
      bits.push('Count never scales with stats (future altars may raise it)');
    } else {
      bits.push('Summons ×'+(def.count||1)+countF+' '+md.name+' ('+atkDesc+')');
      bits.push('HP '+hp+' · Damage '+dmg+' · attacks every '+atkInt+'s'+spdF+' · lasts '+(md.life+(def.lifeBonus||0))+'s'+lifeF);
      if (mFx) bits.push('Attacks apply: '+mFx);
      bits.push('Crit '+(md.critWith==='crit' ? 'your crit' : 'half your crit')+' · HP scales with your '+STAT_LABEL[hpSw]+', damage with your '+STAT_LABEL[dmgSw]);
    }
  }
  let tail;
  if (shift && def.summon){
    tail = ''; // the summon breakdown above already shows everything
  } else if (shift && fin && fin.parts && fin.parts.length){
    tail = '<br><span style="color:#7fd4a8">Scaling: '+fin.parts.map(pt=>'+'+(Math.round(pt.coef*100)/100)+' per '+pt.label+' point').join(', ')+'</span>';
    const ex = spellEffectExplain(def);
    if (ex.length) tail += '<br><span style="color:#9a92b5;font-size:11px">'+ex.join('<br>')+'</span>';
  } else {
    tail = '<br><span style="color:#5a5470">Hold Shift: scaling breakdown'+(spellEffectExplain(def).length?' + effect details':'')+'</span>';
  }
  // elements + combo look (two elements bend the spell's identity)
  const els = def.elements||[];
  const combo = elementComboOf(els);
  const elsHtml = els.length
    ? `<br><span style="font-size:11px">${els.map(e=>`<span style="color:${ELEMENT_INFO[e].color}" title="${ELEMENT_INFO[e].desc}">${ELEMENT_INFO[e].icon} ${ELEMENT_INFO[e].name}</span>`).join(' + ')}${combo?` <span style="color:${combo.color}" title="Two elements bend the spell's look and nature.">⟿ ${combo.name}</span>`:''}</span>`
    : `<br><span style="font-size:10px;color:#665a80">Elementless — every body can wield it</span>`;
  // attunement check against the current body (in-game only; the hub shows bodies separately)
  const be = (G.player && G.player.body && G.player.body.elements) || [];
  const missingEls = els.filter(e=>!be.includes(e));
  const lockHtml = (els.length && G.player && missingEls.length)
    ? `<br><span style="color:#d86a6a;font-size:10px">✖ Your body lacks: ${missingEls.map(e=>ELEMENT_INFO[e].name).join(', ')} — you cannot cast this</span>` : '';
  return rarNameHtml(def.rar||0, '<b>'+def.name+'</b>')+' '+
    `<span style="color:${rarColor(def.rar||0)};font-size:10px;letter-spacing:1px">${RARITIES[def.rar||0].name.toUpperCase()} SPELL</span><br>`+
    `<span style="color:#8878aa">${def.kind} · ${cost} · cooldown ${def.cd}s · scales with ${spellPowLabel(def)}</span>`+
    elsHtml + lockHtml +
    (def.desc?`<br><span style="color:#c0b8d0;font-style:italic">${def.desc}</span>`:'')+
    (bits.length?`<br><span style="color:#c8c0b0">${bits.join(' · ')}</span>`:'')+
    (socks.length?`<br>${socks.map(sb=>`<span style="color:${rarColor(sb.rarity)}">⇑ ${sb.name}</span> <span style="color:#c8c0b0">— ${sb.desc}</span>`).join('<br>')}`:'')+tail;
}
/* attach a spell tooltip with the Shift-scaling variant */
function attachSpellTip(el, def){
  el.classList.add('has-tip');
  el._tipHtml = ()=> spellTipHtml(def, false);
  el._tipShift = ()=> spellTipHtml(def, true);
}
function itemTipHtml(it){
  const r = RARITIES[it.rarity||0];
  if (it.kind==='relic'){
    const rel = RELICS[it.relic];
    return `<b style="color:#e8c04a">${rel.icon} ${it.name}</b> <span style="color:#8878aa;font-size:10px">×${it.uses} use${it.uses===1?'':'s'} left</span><br>`+
      `<span style="color:#c8c0b0">${rel.desc}</span><br>`+
      `<span style="color:#665a80">click: activate · shift-click: sell +20g</span>`;
  }
  if (it.kind==='boon'){
    const b = BOONS_BY_ID[it.boon] || SPELL_BOONS_BY_ID[it.boon];
    if (!b) return '<b>Ancient Boon</b>';
    return `<b style="color:${rarColor(b.rarity)}">${b.name}</b> <span style="color:${rarColor(b.rarity)};font-size:10px;letter-spacing:1px">${RARITIES[b.rarity].name.toUpperCase()} BOSS BOON</span><br>`+
      `<span style="color:#c8c0b0">${b.desc}</span><br>`+
      `<span style="color:#8878aa">Fits: ${b.spell ? (SPELLS[b.spell] ? SPELLS[b.spell].name+' only' : 'its spell') : (b.kinds ? b.kinds.join(', ') : 'any action')}</span><br>`+
      `<span style="color:#665a80">click: bless an action slot · shift-click: sell +${Math.round(itemValue(b.rarity)/2)}g</span>`;
  }
  if (it.kind==='scroll'){
    const d = SPELLS[it.spell];
    return `<b style="color:#c9a227">${it.name}</b> <span style="color:${rarColor(it.rarity||0)};font-size:10px;letter-spacing:1px">${RARITIES[it.rarity||0].name.toUpperCase()} SCROLL</span><br><span style="color:#8878aa">Teaches a spell</span><br>${spellTipHtml(d)}`;
  }
  if (it.kind==='potion'){
    return `<b style="color:${it.ptype==='heal'?'#e05555':'#5577e0'}">${it.name}</b><br>`+
      `<span style="color:#8878aa">Potion${it.heal?' · restores '+it.heal+' HP':''}${it.mana?' · restores '+it.mana+' mana':''}</span><br><span style="color:#665a80">Press Q / E to drink</span>`;
  }
  const disc = it.discover ? '<span style="color:#e8c04a">🔍 Discover: reveals one shrine card</span><br>' : '';
  if (it.kind==='item' && it.spell && SPELLS[it.spell]){
    const d = SPELLS[it.spell];
    return `<b>${it.name}</b> <span style="color:${r.color}">(${r.name} ${it.slot})</span><br>`+
      `<span style="color:#c9a227">★ Grants action: <span style="color:${d.color}">${d.name}</span></span><br>`+
      `<span style="color:#c8c0b0">${statLine(it.bonus)}</span><br>${disc}${spellTipHtml(d)}`+
      `<br><span style="color:#665a80">click: equip · shift-click: sell</span>`;
  }
  return `<b>${it.name}</b> <span style="color:${r.color}">(${r.name} ${it.slot})</span><br>`+
    `<span style="color:#c8c0b0">${statLine(it.bonus)}</span><br>${disc}<span style="color:#665a80">click: equip · shift-click: sell</span>`;
}

/* ------------------- Whispering Shrine: three face-down cards ------------------- */
function rollShrineCard(){
  // shrines are only generous now: every card is a blessing — a GRAND stat, a
  // hidden stat, a multi-use relic, or a slice of extra soul survival. Its
  // rarity stays secret unless an item with the Discover trait peeks at it
  const rar = rollRarity(0.4);
  const diff = G.diffScore||0;
  const roll = R.i(0,3);
  if (roll===0){
    // a GRAND stat buff — the deeper (harder) the run, the bigger the gift
    const k = R.pick(ROLLABLE);
    const mult = RARITIES[rar].mult;
    let amt = Math.round(R.f(6,12) * mult * (1 + diff*0.012) * 10)/10;
    if (k==='hp') amt = Math.round(amt*20);
    return { type:'stat', stat:k, good:true, amount:amt, rarity:rar,
      name:'Grand Blessing of '+STAT_LABEL[k],
      desc:'+'+amt+' '+STAT_LABEL[k]+' — for this run' };
  }
  if (roll===1){
    // a HIDDEN stat: these never roll anywhere else, so make them count
    const k = R.pick(['speed','atkSpeed','range','scale','vampirism']);
    const amt = k==='vampirism' ? Math.round(R.f(1.5,4)*(1+diff*0.008)*10)/10
      : k==='speed' ? Math.round(R.f(8,20)*(1+diff*0.006))
      : Math.round(R.f(5,14)*(1+diff*0.008));
    return { type:'stat', stat:k, hidden:true, good:true, amount:amt, rarity:rar,
      name:'Whisper of '+STAT_LABEL[k],
      desc:'+'+amt+' '+STAT_LABEL[k]+' (hidden) — for this run' };
  }
  if (roll===2){
    const rel = genRelic(rar);
    return { type:'relic', item:rel, rarity:rar, name:rel.name,
      desc:RELICS[rel.relic].desc+' '+rel.uses+' use'+(rel.uses>1?'s':'')+'.' };
  }
  // extra soul survival: 5-20%, the harder the run the less fate concedes
  const pct = clamp(R.i(5,20) - Math.floor(diff/15), 5, 20);
  return { type:'survival', pct, rarity:clamp(Math.round((pct-5)/15*8),0,8),
    name:'Echo of Tenacity',
    desc:'+'+pct+'% soul survival chance — forever' };
}
function shrineCardFaceHtml(card){
  const r = RARITIES[card.rarity];
  const col = card.type==='survival' ? '#e8c04a' : (card.good ? '#6fe86f' : '#d86a6a');
  const icon = card.type==='relic' ? '⚱' : card.type==='survival' ? '☽' : '✦';
  return `<div class="rar" style="color:${r.color};font-size:10px;letter-spacing:1px">${r.name.toUpperCase()}</div>`+
    `<div style="font-size:22px;margin:6px 0">${icon}</div>`+
    `<b style="color:${col};font-size:12px">${card.name}</b>`+
    `<div style="font-size:10px;color:#9988aa;margin-top:4px">${card.desc}</div>`;
}
function showShrineCards(isGuest){
  if (G.shrineCardsOpen) return;
  G.shrineCardsOpen = true;
  if (!isGuest && G.room.shrine) G.room.shrine.used = true;
  if (isGuest) G.guestShrineUsed = true;
  initTooltip();
  // each item with the rare Discover trait reveals one card
  const nPeek = Math.min(3, Object.values(G.player.body.equipment).reduce((s,it)=>s+((it&&it.discover)||0),0));
  const cards = [rollShrineCard(), rollShrineCard(), rollShrineCard()];
  const order = R.shuffle([0,1,2]).slice(0, nPeek);
  for (const i of order) cards[i].peeked = true;
  let el = document.getElementById('shrine-modal');
  if (!el){
    el = document.createElement('div');
    el.id = 'shrine-modal';
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:50;'+
      'background:#120e22;border:2px solid #a05ad8;border-radius:12px;padding:20px 26px;text-align:center;'+
      'color:#e8e0f8;font-family:sans-serif;box-shadow:0 0 44px rgba(120,60,220,.55)';
    document.getElementById('game').appendChild(el);
  }
  el.innerHTML = `<div style="font-size:10px;color:#a05ad8;letter-spacing:3px;margin-bottom:4px">WHISPERING SHRINE</div>
    <div style="font-size:14px;margin-bottom:4px">The shrine offers three cards — only blessings now.</div>
    <div style="font-size:11px;color:#8878aa;margin-bottom:12px">But the strength of each blessing is a secret. Only items bearing the <span style="color:#e8c04a">🔍 Discover</span> trait lift the veil.${nPeek?`<br><span style="color:#c9a227">${nPeek} of your treasures reveal ${nPeek===1?'one card':'one card each'}.</span>`:''}</div>
    <div id="shrine-cards-row"></div>`;
  el.classList.remove('hidden');
  const row = el.querySelector('#shrine-cards-row');
  let done = false;
  cards.forEach((card,i)=>{
    const d = document.createElement('div');
    d.className = 'shrine-card';
    // the back keeps every secret: no rarity, no promise of size
    let inner = `<div class="shrine-back">◈</div>`;
    if (card.peeked) inner = `<div class="shrine-face">${shrineCardFaceHtml(card)}</div><div class="shrine-back" style="opacity:.15">◈</div>`;
    d.innerHTML = inner;
    if (card.peeked) d.classList.add('flipped');
    d.onclick = ()=>{
      if (done) return;
      done = true;
      // flip all: reveal what the other two were
      [...row.children].forEach((cd,j)=>{
        cd.classList.add('flipped');
        cd.innerHTML = `<div class="shrine-face" style="${j===i?'':'opacity:.45'}">${shrineCardFaceHtml(cards[j])}</div><div class="shrine-back" style="opacity:.1">◈</div>`;
      });
      applyShrineCard(card);
      // co-op: the chosen card empowers BOTH players — mirror it on the other side
      if (Net.mode==='host') netSend({ t:'shrine', card });
      else if (Net.mode==='guest') netSend({ t:'shrinePick', card });
      const note = document.createElement('div');
      note.style.cssText = 'margin-top:12px';
      const btn = document.createElement('button');
      btn.textContent = 'Leave the shrine';
      btn.style.cssText = 'padding:6px 18px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px';
      btn.onclick = ()=>{ el.classList.add('hidden'); G.shrineCardsOpen = false; };
      note.appendChild(btn);
      el.appendChild(note);
    };
    row.appendChild(d);
  });
}
function applyShrineCard(card){
  const p = G.player;
  if (card.type==='relic'){
    G.inventory.push(card.item);
    toast('The shrine hands you: '+card.item.name+' ('+card.item.uses+' use'+(card.item.uses>1?'s':'')+')', 'good');
    renderInventory();
    return;
  }
  if (card.type==='survival'){
    p.soul.reviveBonus = (p.soul.reviveBonus||0) + card.pct;
    saveGame();
    toast('Your soul clings harder to life: +'+card.pct+'% survival chance', 'good');
    return;
  }
  if (card.type==='potion'){
    const pot = genPotion();
    G.inventory.push(pot);
    toast('The shrine hands you: '+pot.name, 'good');
    renderInventory();
    return;
  }
  const k = card.stat;
  p.stats[k] = Math.max(0, Math.round((p.stats[k] + card.amount)*10)/10);
  addRunBonus(p, k, card.amount);   // keep the blessing/hex across recalcs + visible on the sheet
  if (k==='hp'){
    p.hp = clamp(p.hp, 1, p.stats.hp);
    if (card.good) p.hp = Math.min(p.stats.hp, p.hp + Math.abs(card.amount)); // a blessing tops you up
  }
  if (['healthRegen','manaRegen','enduranceRegen'].includes(k) && !card.good && p.stats[k] < 1) p.stats[k] = 0;
  if (card.good) toast('Blessing! '+STAT_LABEL[k]+' +'+card.amount, 'good');
  else { toast('Hex! '+STAT_LABEL[k]+' '+card.amount, 'bad'); G.shake = 5; spawnParticles(p.x, p.y, '#a05ad8', 20); }
}

/* ------------------- Graphics helpers ------------------- */
function shade(hex, amt){ // amt: -1..1 (darken/lighten a #rrggbb color)
  const n = parseInt(hex.slice(1), 16);
  let r=(n>>16)&255, g=(n>>8)&255, b=n&255;
  if (amt>=0){ r+=(255-r)*amt; g+=(255-g)*amt; b+=(255-b)*amt; }
  else { r*=1+amt; g*=1+amt; b*=1+amt; }
  return 'rgb('+(r|0)+','+(g|0)+','+(b|0)+')';
}
/* ------------------- Baked room textures -------------------
   The floor and walls are painted once per room into an offscreen canvas and
   blitted every frame (cached by floor+room+seed, LRU-capped). Every room rolls
   its own palette drift and one of four floor lays from its seed, so no two
   rooms read the same, and host/guest bake identical rooms from the shared seed. */
const roomTexCache = new Map();

function hexMix(a, b, t){ // blend two #rrggbb colors, returns hex
  const na = parseInt(a.slice(1),16), nb = parseInt(b.slice(1),16);
  const ch = sh => Math.round(((na>>sh)&255) + (((nb>>sh)&255) - ((na>>sh)&255))*t);
  const hx = v => clamp(v,0,255).toString(16).padStart(2,'0');
  return '#'+hx(ch(16))+hx(ch(8))+hx(ch(0));
}

function roomTexture(room, theme){
  const stamp = G.floor+':'+room.key+':'+room.seed+':'+Math.round((CV.k||1)*100);
  let cv = roomTexCache.get(stamp);
  if (cv) return cv;
  cv = document.createElement('canvas');
  const k = CV.k||1;
  cv.width = Math.round(CV.w*k); cv.height = Math.round(CV.h*k);
  const tc = cv.getContext('2d');
  tc.setTransform(k,0,0,k,0,0);
  const rng = mulberry32((Math.floor(room.seed*1e9) ^ (room.x*19349663) ^ (room.y*73856093) ^ 0x9E3779B9) >>> 0);
  const cols = roomPalette(theme, rng);
  bakeWalls(tc, theme, rng, cols);
  bakeFloor(tc, room, theme, rng, cols);
  roomTexCache.set(stamp, cv);
  if (roomTexCache.size > 12) roomTexCache.delete(roomTexCache.keys().next().value);
  return cv;
}

// Each room drifts the floor/wall colors toward the floor's stone tints by a
// seed-rolled amount, so neighboring rooms share a mood but never match exactly.
function roomPalette(theme, rng){
  const floor = hexMix(theme.floor, theme.stone[1], (rng()-.5)*.34);
  const wall  = hexMix(theme.wall,  theme.stone[0], (rng()-.5)*.28);
  return {
    floor, wall,
    floorLo: shade(floor, -.2),
    grout:   shade(floor, -.45),
    wallHi:  shade(wall, .14),
    mortar:  shade(wall, -.45),
  };
}

function bakeFloor(tc, room, theme, rng, cols){
  const L = CV.wall, T = CV.wall, W = CV.w-2*CV.wall, H = CV.h-2*CV.wall;
  const rf = (a,b)=>a+rng()*(b-a);
  const ri = (a,b)=>a+Math.floor(rng()*(b-a+1));
  tc.save();
  tc.beginPath(); tc.rect(L,T,W,H); tc.clip();
  // base + faint vertical light falloff
  tc.fillStyle = cols.floor; tc.fillRect(L,T,W,H);
  const lg = tc.createLinearGradient(0,T,0,T+H);
  lg.addColorStop(0,'rgba(255,255,255,.05)'); lg.addColorStop(1,'rgba(0,0,0,.12)');
  tc.fillStyle = lg; tc.fillRect(L,T,W,H);
  // large mottling patches — uneven mineral discoloration
  for (let i=0;i<14;i++){
    const x = rf(L,L+W), y = rf(T,T+H), r = rf(60,180);
    const g = tc.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0, rng()<.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)');
    g.addColorStop(1,'rgba(0,0,0,0)');
    tc.fillStyle = g; tc.beginPath(); tc.arc(x,y,r,0,7); tc.fill();
  }
  // stonework — each room lays its floor one of four ways
  const style = ri(0,3);
  if (style===0) bakeFloorFlag(tc, L,T,W,H, cols);
  else if (style===1) bakeFloorCobble(tc, L,T,W,H, cols);
  else if (style===2) bakeFloorSlabs(tc, L,T,W,H, cols);
  else bakeFloorRough(tc, L,T,W,H, cols);
  // fine grain speckle
  for (let i=0;i<700;i++){
    tc.fillStyle = rng()<.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.06)';
    tc.fillRect(rf(L,L+W), rf(T,T+H), 1.5, 1.5);
  }
  // cracks with branches
  for (let i=0,n=ri(3,8); i<n; i++) bakeCrack(tc, rf(L,L+W), rf(T,T+H), rf(40,130), rng);
  // moss/lichen — heavier where the floor is wetter (swamp & verdant floors)
  const mossy = [.5, 1.6, .7, .15, 1.0, .4, 1.7, .5, .3, .6][G.floor-1] ?? 1;
  for (let i=0,n=ri(3,7); i<n; i++){
    const x = rf(L+20,L+W-20), y = rf(T+20,T+H-20);
    for (let j=0;j<3;j++){
      tc.fillStyle = 'rgba(64,110,58,'+(rf(.05,.14)*mossy).toFixed(3)+')';
      tc.beginPath(); tc.ellipse(x+rf(-14,14), y+rf(-10,10), rf(8,26), rf(5,16), rf(0,3), 0, 7); tc.fill();
    }
  }
  // damp stains & scattered pebbles
  for (let i=0,n=ri(2,5); i<n; i++){
    tc.fillStyle = 'rgba(10,6,20,'+rf(.06,.14).toFixed(3)+')';
    tc.beginPath(); tc.ellipse(rf(L,L+W), rf(T,T+H), rf(20,60), rf(14,40), rf(0,3), 0, 7); tc.fill();
  }
  for (let i=0,n=ri(10,22); i<n; i++){
    const x = rf(L,L+W), y = rf(T,T+H), r = rf(1.5,4);
    tc.fillStyle = cols.floorLo; tc.beginPath(); tc.arc(x,y,r,0,7); tc.fill();
    tc.fillStyle = 'rgba(255,255,255,.14)'; tc.beginPath(); tc.arc(x-r*.3, y-r*.35, r*.4, 0, 7); tc.fill();
  }
  bakeRoomFlourish(tc, room, theme, rf, ri);
  tc.restore();
}

/* four floor lays: running-bond flags, rounded cobbles, great slabs, rough quads */
function bakeFloorFlag(tc, L,T,W,H, cols){
  const ts = 64, rh = 32;
  tc.fillStyle = cols.grout; tc.fillRect(L,T,W,H);
  for (let ry=0, y=T; y<T+H; y+=rh, ry++){
    const off = (ry%2)*ts/2;
    for (let x=L-off; x<L+W; x+=ts){
      const h = tileHash(Math.round(x), Math.round(y), 12345);
      tc.fillStyle = shade(cols.floor, (h-.5)*.26);
      tc.fillRect(x, y, ts-1, rh-1);
      tc.fillStyle = 'rgba(255,255,255,.05)'; tc.fillRect(x, y, ts-1, 2);
      tc.fillStyle = 'rgba(0,0,0,.16)'; tc.fillRect(x, y+rh-3, ts-1, 2);
      if (h < .08){ // chipped corner
        tc.fillStyle = cols.grout;
        tc.beginPath(); tc.moveTo(x+ts-1, y); tc.lineTo(x+ts-9, y); tc.lineTo(x+ts-1, y+8); tc.closePath(); tc.fill();
      }
    }
  }
}
function bakeFloorCobble(tc, L,T,W,H, cols){
  const rh = 20;
  tc.fillStyle = cols.grout; tc.fillRect(L,T,W,H);
  for (let ry=0, y=T; y<T+H; y+=rh, ry++){
    const off = (ry%2)*13;
    for (let x=L-off; x<L+W; x+=26){
      const h = tileHash(Math.round(x), Math.round(y), 777);
      tc.fillStyle = shade(cols.floor, (h-.5)*.3);
      tc.beginPath(); tc.ellipse(x+12, y+rh/2, 11.5, rh/2-1, (h-.5)*.2, 0, 7); tc.fill();
      tc.fillStyle = 'rgba(255,255,255,.05)';
      tc.beginPath(); tc.ellipse(x+10, y+rh/2-2, 7, 3, 0, 0, 7); tc.fill();
    }
  }
}
function bakeFloorSlabs(tc, L,T,W,H, cols){
  const ts = 120;
  tc.fillStyle = cols.grout; tc.fillRect(L,T,W,H);
  for (let ry=0, y=T; y<T+H; y+=ts, ry++){
    const off = (ry%2)*ts/2;
    for (let x=L-off; x<L+W; x+=ts){
      const h = tileHash(Math.round(x), Math.round(y), 555);
      tc.fillStyle = shade(cols.floor, (h-.5)*.2);
      tc.fillRect(x+1, y+1, ts-2, ts-2);
      tc.strokeStyle = 'rgba(255,255,255,.06)'; tc.lineWidth = 1;
      tc.strokeRect(x+4.5, y+4.5, ts-9, ts-9);
      tc.strokeStyle = 'rgba(0,0,0,.22)'; tc.strokeRect(x+1.5, y+1.5, ts-3, ts-3);
      // faint veining across the slab
      tc.strokeStyle = 'rgba(0,0,0,.12)';
      tc.beginPath(); tc.moveTo(x+ts*(h*.6+.1), y+6);
      tc.quadraticCurveTo(x+ts*.5, y+ts*.5, x+6, y+ts*(.4+h*.5)); tc.stroke();
    }
  }
}
function bakeFloorRough(tc, L,T,W,H, cols){
  const cs = 76, j = 12;
  tc.fillStyle = cols.grout; tc.fillRect(L,T,W,H);
  const pt = (gx,gy)=>[
    L+gx*cs + (tileHash(gx,gy,999)-.5)*2*j,
    T+gy*cs + (tileHash(gx,gy,321)-.5)*2*j,
  ];
  const gw = Math.ceil(W/cs)+1, gh = Math.ceil(H/cs)+1;
  for (let gy=0; gy<gh; gy++) for (let gx=0; gx<gw; gx++){
    const p1=pt(gx,gy), p2=pt(gx+1,gy), p3=pt(gx+1,gy+1), p4=pt(gx,gy+1);
    tc.fillStyle = shade(cols.floor, (tileHash(gx*7,gy*13,444)-.5)*.24);
    tc.beginPath(); tc.moveTo(p1[0],p1[1]); tc.lineTo(p2[0],p2[1]); tc.lineTo(p3[0],p3[1]); tc.lineTo(p4[0],p4[1]);
    tc.closePath(); tc.fill();
    tc.strokeStyle = 'rgba(0,0,0,.18)'; tc.lineWidth = 1; tc.stroke();
  }
}

function bakeCrack(tc, x, y, len, rng){
  let a = rng()*6.283, px = x, py = y;
  tc.strokeStyle = 'rgba(0,0,0,.35)'; tc.lineWidth = 1.4;
  tc.beginPath(); tc.moveTo(px,py);
  const segs = 4+Math.floor(rng()*5);
  for (let i=0;i<segs;i++){
    a += (rng()-.5)*1.2;
    px += Math.cos(a)*len/segs; py += Math.sin(a)*len/segs;
    tc.lineTo(px,py);
    if (rng()<.3){ // short branch
      let ba = a + (rng()<.5?-1:1)*.9, bx = px, by = py;
      tc.moveTo(bx,by);
      for (let k=0;k<2;k++){ ba += (rng()-.5)*.8; bx += Math.cos(ba)*9; by += Math.sin(ba)*9; tc.lineTo(bx,by); }
      tc.moveTo(px,py);
    }
  }
  tc.stroke();
}

/* special rooms score their purpose into the very stone */
function bakeRoomFlourish(tc, room, theme, rf, ri){
  const cx = CV.w/2, cy = CV.h/2;
  if (room.type===RoomType.BOSS){
    tc.fillStyle = 'rgba(60,15,15,.28)'; tc.fillRect(CV.wall,CV.wall,CV.w-2*CV.wall,CV.h-2*CV.wall);
    tc.strokeStyle = 'rgba(200,40,40,.3)'; tc.lineWidth = 3;
    tc.beginPath(); tc.arc(cx,cy,124,0,7); tc.stroke();
    tc.beginPath(); tc.arc(cx,cy,98,0,7); tc.stroke();
    tc.lineWidth = 2;
    for (let i=0;i<8;i++){
      const a = i/8*6.283 + .2;
      tc.beginPath(); tc.moveTo(cx+Math.cos(a)*98, cy+Math.sin(a)*98);
      tc.lineTo(cx+Math.cos(a)*124, cy+Math.sin(a)*124); tc.stroke();
    }
    tc.fillStyle = 'rgba(255,120,60,.22)';
    for (let i=0;i<8;i++){
      const a = i/8*6.283 + .6;
      tc.fillRect(cx+Math.cos(a)*111-3, cy+Math.sin(a)*111-3, 6, 6);
    }
  } else if (room.type===RoomType.SHRINE){
    tc.strokeStyle = 'rgba(160,90,216,.16)'; tc.lineWidth = 2;
    tc.beginPath(); tc.arc(cx,cy,72,0,7); tc.stroke();
    tc.beginPath(); tc.arc(cx,cy,54,0,7); tc.stroke();
    for (let i=0;i<12;i++){
      const a = i/12*6.283;
      tc.beginPath(); tc.moveTo(cx+Math.cos(a)*54, cy+Math.sin(a)*54);
      tc.lineTo(cx+Math.cos(a)*72, cy+Math.sin(a)*72); tc.stroke();
    }
  } else if (room.type===RoomType.PORTAL){
    tc.fillStyle = 'rgba(80,30,140,.2)'; tc.fillRect(CV.wall,CV.wall,CV.w-2*CV.wall,CV.h-2*CV.wall);
    tc.strokeStyle = 'rgba(190,120,255,.18)'; tc.lineWidth = 2;
    tc.beginPath(); tc.arc(cx,cy,86,0,7); tc.stroke();
    for (let i=0;i<6;i++){
      const a = i/6*6.283;
      tc.beginPath(); tc.moveTo(cx,cy);
      tc.lineTo(cx+Math.cos(a)*86, cy+Math.sin(a)*86); tc.stroke();
    }
  } else if (room.type===RoomType.TREASURE){
    tc.fillStyle = 'rgba(60,50,15,.18)'; tc.fillRect(CV.wall,CV.wall,CV.w-2*CV.wall,CV.h-2*CV.wall);
    for (let i=0;i<46;i++){ // gold dust worked into the stone
      tc.fillStyle = 'rgba(255,215,80,'+rf(.08,.26).toFixed(2)+')';
      tc.fillRect(rf(CV.wall,CV.w-CV.wall), rf(CV.wall,CV.h-CV.wall), rf(1,2.5), rf(1,2.5));
    }
  } else if (room.type===RoomType.REST){
    tc.fillStyle = 'rgba(20,60,35,.18)'; tc.fillRect(CV.wall,CV.wall,CV.w-2*CV.wall,CV.h-2*CV.wall);
    for (let i=0;i<5;i++){ // pools of warm light, baked in
      const x = rf(CV.wall+80, CV.w-CV.wall-80), y = rf(CV.wall+80, CV.h-CV.wall-80);
      const g = tc.createRadialGradient(x,y,0,x,y,90);
      g.addColorStop(0,'rgba(255,220,140,.10)'); g.addColorStop(1,'rgba(255,220,140,0)');
      tc.fillStyle = g; tc.beginPath(); tc.arc(x,y,90,0,7); tc.fill();
    }
  } else if (room.type===RoomType.FORTUNE){
    tc.strokeStyle = 'rgba(179,58,138,.2)'; tc.lineWidth = 2;
    for (let i=0;i<3;i++){ tc.beginPath(); tc.arc(cx,cy,60+i*26,0,7); tc.stroke(); }
  } else if (room.type===RoomType.GATE){
    // worn paved lanes trampled toward each open door
    tc.fillStyle = 'rgba(0,0,0,.16)';
    const cxw = (CV.w/2-CV.wall);
    for (const [dn,[dx,dy]] of Object.entries(DIRS)){
      if (!room.doors[dn]) continue;
      if (dx) tc.fillRect(dx>0 ? CV.w/2 : CV.wall, cy-46, cxw, 92);
      else    tc.fillRect(cx-46, dy>0 ? CV.h/2 : CV.wall, 92, CV.h/2-CV.wall);
    }
  } else if (room.type===RoomType.START){
    tc.strokeStyle = 'rgba(255,255,255,.06)'; tc.lineWidth = 6;
    tc.beginPath(); tc.arc(cx,cy,110,0,7); tc.stroke();
  }
}

function bakeWalls(tc, theme, rng, cols){
  const bh = 14, bw = 30;
  const rects = [
    [0,0,CV.w,CV.wall], [0,CV.h-CV.wall,CV.w,CV.wall],
    [0,0,CV.wall,CV.h], [CV.w-CV.wall,0,CV.wall,CV.h],
  ];
  for (const [x,y,w,h] of rects){
    tc.save();
    tc.beginPath(); tc.rect(x,y,w,h); tc.clip();
    tc.fillStyle = cols.mortar; tc.fillRect(x,y,w,h);
    let row = 0;
    for (let by=y; by<y+h; by+=bh, row++){
      const off = (row%2)*bw/2;
      for (let bx=x-off; bx<x+w; bx+=bw){
        const hh = tileHash(Math.round(bx), Math.round(by), 888);
        tc.fillStyle = shade(cols.wall, (hh-.5)*.3);
        tc.fillRect(bx+1, by+1, bw-2, bh-2);
        tc.fillStyle = 'rgba(255,255,255,.06)'; tc.fillRect(bx+1, by+1, bw-2, 2);
        tc.fillStyle = 'rgba(0,0,0,.18)'; tc.fillRect(bx+1, by+bh-3, bw-2, 2);
        if (hh > .9){ // cracked brick
          tc.strokeStyle = 'rgba(0,0,0,.4)'; tc.lineWidth = 1;
          tc.beginPath(); tc.moveTo(bx+bw*.3, by+2); tc.lineTo(bx+bw*.5, by+bh*.5); tc.lineTo(bx+bw*.35, by+bh-2); tc.stroke();
        } else if (hh < .07){ // mossy brick
          tc.fillStyle = 'rgba(60,110,55,.3)'; tc.fillRect(bx+1, by+1, bw-2, bh-2);
        }
      }
    }
    tc.restore();
  }
  // corner quoin stones
  tc.fillStyle = shade(cols.wall, .1);
  for (const [qx,qy] of [[0,0],[CV.w-26,0],[0,CV.h-26],[CV.w-26,CV.h-26]]){
    tc.fillRect(qx,qy,26,26);
    tc.strokeStyle = 'rgba(0,0,0,.4)'; tc.lineWidth = 1.5;
    tc.strokeRect(qx+.5,qy+.5,25,25);
  }
  // lit lip where wall meets floor + dark outer frame
  tc.fillStyle = theme.edge;
  tc.fillRect(CV.wall-3, CV.wall-3, CV.w-2*CV.wall+6, 3);
  tc.fillRect(CV.wall-3, CV.h-CV.wall, CV.w-2*CV.wall+6, 3);
  tc.fillRect(CV.wall-3, CV.wall-3, 3, CV.h-2*CV.wall+6);
  tc.fillRect(CV.w-CV.wall, CV.wall-3, 3, CV.h-2*CV.wall+6);
  tc.strokeStyle = 'rgba(0,0,0,.55)'; tc.lineWidth = 2;
  tc.strokeRect(1,1,CV.w-2,CV.h-2);
}

function tileHash(x,y,s){
  let h = (x*374761393 + y*668265263 + s*974711) >>> 0;
  h = ((h ^ (h>>13)) * 1274126177) >>> 0;
  return ((h>>>8) % 1000) / 1000;
}
const TORCH_POS = [
  [240, CV.wall], [720, CV.wall], [240, CV.h-CV.wall], [720, CV.h-CV.wall],
  [CV.wall, 190], [CV.wall, 450], [CV.w-CV.wall, 190], [CV.w-CV.wall, 450],
];
function drawTorch(c, tx, ty, torchCol){
  const tc = torchCol || 'rgba(255,170,60,';
  const fl = .75 + .25*Math.sin(G.time*9 + tx*3.7 + ty*1.3);
  const g = c.createRadialGradient(tx,ty,4,tx,ty,90);
  g.addColorStop(0, tc+(0.22*fl).toFixed(3)+')');
  g.addColorStop(1, tc+'0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(tx,ty,90,0,7); c.fill();
  c.fillStyle = '#5a4a2a'; c.fillRect(tx-3, ty-6, 6, 10);
  c.fillStyle = '#ff9c30';
  c.beginPath(); c.ellipse(tx, ty-12, 4, 8*fl, 0, 0, 7); c.fill();
  c.fillStyle = '#ffe95a';
  c.beginPath(); c.ellipse(tx, ty-10, 2, 4*fl, 0, 0, 7); c.fill();
}
let lightCv = null, vigGrad = null;
function drawLighting(c, room){
  if (!lightCv){ lightCv = document.createElement('canvas'); lightCv.width = CV.w; lightCv.height = CV.h; }
  const lc = lightCv.getContext('2d');
  lc.globalCompositeOperation = 'source-over';
  lc.clearRect(0,0,CV.w,CV.h);
  const theme = (FLOORS[G.floor-1]||FLOORS[0]).theme;
  const amb = room.type===RoomType.BOSS ? 'rgba(26,4,4,0.66)'
    : room.type===RoomType.REST ? 'rgba(6,18,12,0.38)'
    : theme.amb;
  lc.fillStyle = amb; lc.fillRect(0,0,CV.w,CV.h);
  lc.globalCompositeOperation = 'destination-out';
  const punch = (x,y,r)=>{
    const g = lc.createRadialGradient(x,y,r*.2,x,y,r);
    g.addColorStop(0,'rgba(0,0,0,1)'); g.addColorStop(1,'rgba(0,0,0,0)');
    lc.fillStyle = g; lc.beginPath(); lc.arc(x,y,r,0,7); lc.fill();
  };
  punch(G.player.x, G.player.y, 235);
  for (const [tx,ty] of TORCH_POS) punch(tx, ty, 120);
  lc.globalCompositeOperation = 'source-over';
  c.drawImage(lightCv, 0, 0);
  if (!vigGrad){
    vigGrad = c.createRadialGradient(CV.w/2, CV.h/2, 280, CV.w/2, CV.h/2, 640);
    vigGrad.addColorStop(0,'rgba(0,0,0,0)'); vigGrad.addColorStop(1,'rgba(0,0,0,.45)');
  }
  c.fillStyle = vigGrad; c.fillRect(0,0,CV.w,CV.h);
}

/* ------------------- Minion HUD (right of screen): one row per unit ------------------- */
function ensureMinionPanel(){
  let el = document.getElementById('minion-panel');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'minion-panel';
  el.style.cssText = 'position:absolute;right:10px;top:70px;z-index:20;display:none;flex-direction:column;gap:5px;pointer-events:none;max-height:72%;overflow:hidden';
  document.getElementById('game').appendChild(el);
  return el;
}
function drawMinionIcon(cv, mn){
  if (drawMinionIconArt(cv, mn)) return;
  const c = cv.getContext('2d');
  c.clearRect(0,0,cv.width,cv.height);
  const r = cv.width*0.30, x = cv.width/2, y = cv.height/2;
  drawGlow(c, x, y, r*1.8, mn.color, .3);
  const g = c.createRadialGradient(x-r*.3, y-r*.3, 1, x, y, r);
  g.addColorStop(0, shade(mn.color,.4)); g.addColorStop(1, shade(mn.color,-.3));
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.strokeStyle='rgba(0,0,0,.5)'; c.lineWidth=1.5; c.stroke();
  c.fillStyle='#100c14';
  c.beginPath(); c.arc(x-r*.35, y-r*.1, r*.15, 0, 7); c.arc(x+r*.35, y-r*.1, r*.15, 0, 7); c.fill();
  if (mn.def.attack==='spell'){ // tiny sparkle marks a spell-caster
    c.fillStyle = '#ffe95a';
    c.fillRect(x+r*.55, y-r*.9, 2.5, 2.5);
  }
}
function minionTipHtml(mn){
  const md = mn.def;
  const atk = md.attack==='spell' ? 'casts '+(SPELLS[md.spell]?SPELLS[md.spell].name:'a spell')
    : md.attack==='ranged' ? 'ranged attacker' : 'melee attacker';
  return '<b>'+mn.name+'</b><br>'+
    '<span style="color:#c8c0b0">HP '+Math.ceil(mn.hp)+'/'+mn.maxHp+' · Damage '+mn.dmg+'</span><br>'+
    '<span style="color:#c8c0b0">'+atk+' · attacks every '+(md.atkInt||.8)+'s · speed '+md.speed+'</span><br>'+
    '<span style="color:#c8c0b0">Crit '+(md.critWith==='crit' ? 'your crit' : 'half your crit')+' · '+Math.ceil(mn.life)+'s left</span><br>'+
    '<span style="color:#7fd4a8">HP scales with your '+STAT_LABEL[mn.hpScaleWith||mn.scaleWith]+', damage with your '+STAT_LABEL[mn.dmgScaleWith||mn.scaleWith]+'</span>';
}
let minionSig = '';
function updateMinionPanel(){
  const panel = ensureMinionPanel();
  if (G.state!=='playing' || !G.minions.length){
    if (panel.style.display!=='none'){ panel.style.display='none'; panel.innerHTML=''; minionSig=''; }
    return;
  }
  panel.style.display = 'flex';
  const sig = G.minions.map(m=>m.id).join(',');
  if (sig !== minionSig){
    minionSig = sig;
    panel.innerHTML = '';
    for (const mn of G.minions){
      const row = document.createElement('div');
      row.className = 'has-tip';
      row.style.cssText = 'display:flex;align-items:center;gap:6px;background:rgba(10,8,20,.75);border:1px solid #3a3252;border-radius:8px;padding:4px;pointer-events:auto';
      const cv = document.createElement('canvas');
      cv.width = 38; cv.height = 38;
      cv.style.cssText = 'flex:none;border-radius:6px;background:#141024';
      const bars = document.createElement('div');
      bars.style.cssText = 'width:84px';
      bars.innerHTML =
        '<div style="height:7px;background:#221c38;border-radius:3px;overflow:hidden"><div class="mhp-f" style="height:100%;background:#e04040;border-radius:3px"></div></div>'+
        '<div style="height:4px;background:#221c38;border-radius:3px;overflow:hidden;margin-top:3px"><div class="mlife-f" style="height:100%;background:#c9a227;border-radius:3px"></div></div>'+
        '<div class="mtxt" style="font-size:9px;color:#9a92b5;margin-top:2px;font-family:sans-serif;white-space:nowrap"></div>';
      row.appendChild(cv); row.appendChild(bars);
      row._mn = mn;
      drawMinionIcon(cv, mn);
      panel.appendChild(row);
    }
  }
  for (const row of panel.children){
    const mn = row._mn;
    if (!mn) continue;
    row.querySelector('.mhp-f').style.width = clamp(mn.hp/Math.max(1,mn.maxHp)*100,0,100)+'%';
    row.querySelector('.mlife-f').style.width = clamp(mn.life/Math.max(0.01,mn.maxLife)*100,0,100)+'%';
    row.querySelector('.mtxt').textContent = mn.name+' · '+Math.ceil(mn.life)+'s';
    attachTip(row, minionTipHtml(mn));
  }
}

/* ------------------- Boss gate room: the huge door + shop ------------------- */
function gateDir(room){
  if (room.y > CENTER.y) return 'N';
  if (room.y < CENTER.y) return 'S';
  if (room.x > CENTER.x) return 'W';
  return 'E';
}
function drawGateDoor(c, room){
  const fl = FLOORS[G.floor-1] || FLOORS[0];
  const boss = bossOf(), bc = boss.color;
  const open = (G.floorCleared||0) >= (G.floorRoll||0);
  const t = G.time;
  const dir = gateDir(room);
  let dx = CV.w/2, dy = CV.wall, vertical = true;
  if (dir==='S'){ dy = CV.h-CV.wall; }
  else if (dir==='W'){ dx = CV.wall; dy = CV.h/2; vertical = false; }
  else if (dir==='E'){ dx = CV.w-CV.wall; dy = CV.h/2; vertical = false; }
  c.save();
  c.translate(dx, dy);
  if (!vertical) c.rotate(Math.PI/2);
  const W = 150, H = 100;
  // stone arch frame
  c.fillStyle = '#241c30';
  c.beginPath();
  c.moveTo(-W/2, 2); c.lineTo(-W/2, -H*0.55);
  c.arc(0, -H*0.55, W/2, Math.PI, 0);
  c.lineTo(W/2, 2); c.closePath(); c.fill();
  c.strokeStyle = bc; c.lineWidth = 4; c.stroke();
  // double doors
  const gap = open ? 14 + Math.sin(t*2)*5 : 2;
  c.fillStyle = open ? shade(bc,-.3) : '#1a1422';
  c.fillRect(-W/2+8, -H*0.82, W/2-8-gap/2, H*0.82);
  c.fillRect(gap/2, -H*0.82, W/2-8-gap/2, H*0.82);
  c.strokeStyle = '#0009'; c.lineWidth = 2;
  c.strokeRect(-W/2+8, -H*0.82, W/2-8-gap/2, H*0.82); c.strokeRect(gap/2, -H*0.82, W/2-8-gap/2, H*0.82);
  // boss emblem between the doors
  c.fillStyle = open ? bc : '#55506a';
  c.beginPath(); c.arc(0, -H*0.42, 10, 0, 7); c.fill();
  c.fillStyle = '#100c14'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
  c.fillText(boss.sig || '☠', 0, -H*0.37);
  if (open) drawGlow(c, 0, -H*0.4, 80, bc, .25+Math.sin(t*3)*.1);
  else {
    // chains across the sealed door
    c.strokeStyle = '#6a6a7a'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-W/2, -H*0.62); c.lineTo(W/2, -H*0.28); c.stroke();
    c.beginPath(); c.moveTo(-W/2, -H*0.28); c.lineTo(W/2, -H*0.62); c.stroke();
    c.fillStyle = '#8a8a9a'; c.beginPath(); c.arc(0, -H*0.45, 7, 0, 7); c.fill();
  }
  c.restore();
  // label inside the room
  c.fillStyle = open ? bc : '#8878aa';
  c.font = 'bold 11px sans-serif'; c.textAlign = 'center';
  let lx = CV.w/2, ly = CV.wall+H+18;
  if (dir==='S') ly = CV.h-CV.wall-H-10;
  if (dir==='W'){ lx = CV.wall+H+18; ly = CV.h/2; }
  if (dir==='E'){ lx = CV.w-CV.wall-H-18; ly = CV.h/2; }
  c.fillText(open ? boss.name+' AWAITS' : 'SEALED — rooms '+Math.min(G.floorCleared||0,G.floorRoll||0)+'/'+(G.floorRoll||0), lx, ly);
}
/* the sealed heart before the dice quota is met */
function drawBossSeal(c){
  const t = G.time, cx = CV.w/2, cy = CV.h/2;
  drawGlow(c, cx, cy, 90, '#c9a227', .1+Math.sin(t*2)*.05);
  c.strokeStyle = '#c9a227'; c.globalAlpha = .7; c.lineWidth = 3;
  c.beginPath(); c.arc(cx, cy, 60, 0, 7); c.stroke();
  c.globalAlpha = .4; c.lineWidth = 1.5;
  for (let i=0;i<6;i++){
    const a = i*Math.PI/3 + t*.3;
    c.beginPath(); c.moveTo(cx+Math.cos(a)*30, cy+Math.sin(a)*30); c.lineTo(cx+Math.cos(a)*60, cy+Math.sin(a)*60); c.stroke();
  }
  c.globalAlpha = 1;
  c.fillStyle = '#c9a227'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
  c.fillText('SEALED BY THE DICE', cx, cy-72);
  c.font = '10px sans-serif'; c.fillStyle = '#9a92b5';
  c.fillText('clear '+(G.floorRoll||0)+' rooms to break the seal ('+Math.min(G.floorCleared||0,G.floorRoll||0)+')', cx, cy-58);
}
function drawGateShopNpc(c, s){
  const t = G.time;
  c.fillStyle = 'rgba(0,0,0,.4)';
  c.beginPath(); c.ellipse(s.x, s.y+16, 40, 12, 0, 0, 7); c.fill();
  // the hooded merchant, watching whoever approaches his stall
  const look = charLook({ name:'Merchant', color:'#6a4a8a' });
  drawCharacter(c, s.x, s.y-16, 13, look, Math.atan2(G.player.y-(s.y-16), G.player.x-s.x), 0, { aura:'#c9a227' });
  // wooden counter in front of him
  c.fillStyle = '#5a4226';
  c.fillRect(s.x-34, s.y+2, 68, 14);
  c.fillStyle = '#6f5330';
  c.fillRect(s.x-34, s.y-2, 68, 6);
  c.strokeStyle = '#3a2a16'; c.lineWidth = 1.5; c.strokeRect(s.x-34, s.y+2, 68, 14);
  // his wares: a glowing flask, a blade and a small coin stack
  drawGlow(c, s.x-20, s.y-5, 9, '#7fd4a8', .5+Math.sin(t*3)*.15);
  c.fillStyle = '#7fd4a8'; c.fillRect(s.x-23, s.y-9, 6, 8);
  c.fillStyle = '#b8bcc8';
  c.beginPath(); c.moveTo(s.x+14, s.y-2); c.lineTo(s.x+23, s.y-2); c.lineTo(s.x+20, s.y+2); c.lineTo(s.x+16, s.y+2); c.closePath(); c.fill();
  c.fillStyle = '#c9a227';
  c.beginPath(); c.arc(s.x-2, s.y-5, 3, 0, 7); c.fill();
  c.beginPath(); c.arc(s.x+3, s.y-3, 3, 0, 7); c.fill();
  c.fillStyle = '#c9a227'; c.font = '9px sans-serif'; c.textAlign = 'center';
  c.fillText('BAZAAR', s.x, s.y+30);
}
function modalShell(id, width){
  let el = document.getElementById(id);
  if (!el){
    el = document.createElement('div');
    el.id = id;
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:65;'+
      'background:#12101f;border:2px solid #c9a227;border-radius:12px;padding:18px 22px;color:#e8e0d0;'+
      'font-family:sans-serif;width:'+width+'px;max-height:86%;overflow-y:auto;box-shadow:0 0 50px rgba(0,0,0,.85)';
    document.getElementById('game').appendChild(el);
  }
  return el;
}
function openBoonSocketDialog(boonItem){
  if (!G.player) return;
  const b = BOONS_BY_ID[boonItem.boon] || SPELL_BOONS_BY_ID[boonItem.boon];
  if (!b) return;
  const moveFrom = (boonItem.moveFrom !== undefined && boonItem.moveFrom >= 0 && boonItem.moveFrom < G.player.actions.length) ? boonItem.moveFrom : -1;
  if (!Net.mode && G.state==='playing'){ G.socketPaused = true; G.state = 'paused'; }
  const closeBoonSocket = ()=>{
    el.classList.add('hidden');
    if (G.socketPaused){ G.socketPaused = false; if (G.state==='paused') G.state = 'playing'; }
  };
  const el = modalShell('boon-dialog', 400);
  let rows = '';
  let fitsCount = 0;
  G.player.actions.forEach((a,i)=>{
    if (!a.spell) return;
    const def = SPELLS[a.spell];
    const fits = boonFitsSpell(boonItem.boon, def);
    if (fits) fitsCount++;
    const curBoons = actionBoonList(a).map(id => BOONS_BY_ID[id] || SPELL_BOONS_BY_ID[id]).filter(Boolean);
    const slotTag = 'SLOT '+(i+1)+' · '+def.kind+(a.bonus?' · <span style="color:#c9a227">from item</span>':'');
    if (i===moveFrom){
      rows += `<div style="display:flex;align-items:center;gap:8px;margin:5px 0;padding:6px 10px;background:#241f30;border:1px dashed #554a77;border-radius:6px;opacity:.6">
        <canvas width="52" height="52" style="width:26px;height:26px;border-radius:4px"></canvas>
        <div style="flex:1"><div style="font-size:9px;color:#8878aa">${slotTag}</div>${rarNameHtml(def.rar||0,'<b>'+def.name+'</b>')}</div>
        <span style="color:#8878aa;font-size:11px">socketed here</span></div>`;
      return;
    }
    rows += `<div class="boon-slot" data-i="${i}" style="display:flex;align-items:center;gap:8px;margin:5px 0;padding:6px 10px;background:${fits?'#1a2432':'#241a20'};border:1px solid ${fits?'#3a5f66':'#5a3a3a'};border-radius:6px;${fits?'cursor:pointer':'opacity:.55'}">
      <canvas width="52" height="52" style="width:26px;height:26px;border-radius:4px"></canvas>
      <div style="flex:1"><div style="font-size:9px;color:#8878aa">${slotTag}</div>${rarNameHtml(def.rar||0,'<b>'+def.name+'</b>')}
      ${curBoons.length?`<span style="color:${rarColor(curBoons[0].rarity)};font-size:10px">⟡ ${curBoons.map(x=>x.name).join(' · ')}${curBoons.length>1?' (stacked)':''}</span>`:''}</div>
      <span style="color:${fits?'#6ad88a':'#d86a6a'};font-size:11px">${fits?(curBoons.length?'stack':'bless'):'no fit'}</span></div>`;
  });
  el.innerHTML = `<div style="text-align:center;margin-bottom:10px;position:relative">
      <div id="boon-dialog-close" title="close" style="position:absolute;top:-4px;right:-6px;font-size:16px;color:#8878aa;cursor:pointer;line-height:1">✕</div>
      <div style="font-size:10px;color:#c9a227;letter-spacing:2px">SOCKET BOON</div>
      <div style="font-size:17px"><b style="color:${rarColor(b.rarity)}">${b.name}</b></div>
      <div style="font-size:11px;color:#c8c0b0">${b.desc}</div>
      <div style="font-size:10px;color:#8878aa;margin-top:2px">Fits: ${b.spell ? (SPELLS[b.spell] ? SPELLS[b.spell].name+' only' : 'its spell') : (b.kinds ? b.kinds.join(', ') : 'any action')}</div>
      <div style="font-size:10px;color:#6ad88a;margin-top:2px">Boons stack — different keywords combine, the same keyword twice stacks its value.</div>
    </div>${rows}
    ${(!fitsCount && b.spell && SPELLS[b.spell]) ? '<div style="text-align:center;color:#d86a6a;font-size:10px;margin-top:6px">This boon is married to '+SPELLS[b.spell].name+' — learn that spell first (spell scrolls drop from elites or are sold at the bazaar).</div>' : ''}
    <div style="text-align:center;margin-top:10px"><button id="boon-cancel" style="padding:5px 16px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px">Not yet</button></div>`;
  el.classList.remove('hidden');
  raiseDialog(el);
  el.querySelectorAll('.boon-slot').forEach(row=>{
    const i = +row.dataset.i;
    const def = SPELLS[G.player.actions[i].spell];
    drawSpellIcon(row.querySelector('canvas'), def);
    attachSpellTip(row, def);
    row.onmouseenter = ()=>{ if (boonFitsSpell(boonItem.boon, def)) row.style.outline = '1px solid #c9a227'; };
    row.onmouseleave = ()=>{ row.style.outline = 'none'; };
    row.onclick = ()=>{
      if (!boonFitsSpell(boonItem.boon, def)){ toast('This boon does not fit '+def.name, 'bad'); return; }
      if (moveFrom >= 0){
        const src = G.player.actions[moveFrom];
        src.boons = actionBoonList(src);
        const si = src.boons.indexOf(boonItem.boon);
        if (si >= 0) src.boons.splice(si, 1);
        src.boon = src.boons[0]||null;
        if (src.bonus && SPELLS[src.spell]){
          G.player.body.bonusBoons = G.player.body.bonusBoons || {};
          if (src.boons.length) G.player.body.bonusBoons[src.spell] = src.boons.slice();
          else delete G.player.body.bonusBoons[src.spell];
        } else if (G.player.body.boons){
          if (src.boons.length) G.player.body.boons[moveFrom] = src.boons.slice();
          else delete G.player.body.boons[moveFrom];
        }
      }
      const act = G.player.actions[i];
      act.boons = actionBoonList(act);
      act.boons.push(boonItem.boon);
      act.boon = act.boons[0]||null;
      if (act.bonus){
        G.player.body.bonusBoons = G.player.body.bonusBoons || {};
        G.player.body.bonusBoons[act.spell] = act.boons.slice();
      } else {
        G.player.body.boons = G.player.body.boons || {};
        G.player.body.boons[i] = act.boons.slice();
      }
      const inv = G.inventory.indexOf(boonItem);
      if (inv >= 0) G.inventory.splice(inv, 1);
      refreshSlotCosts(); renderInventory(); saveGame();
      closeBoonSocket();
      renderBoonHud();
      toast(moveFrom>=0 ? b.name+' moved to '+def.name+'!' : def.name+' is blessed with '+b.name+'!', 'good');
      flushPendingLevelUp();
    };
  });
  el.querySelector('#boon-cancel').onclick = ()=>{ closeBoonSocket(); flushPendingLevelUp(); };
  el.querySelector('#boon-dialog-close').onclick = ()=>{ closeBoonSocket(); flushPendingLevelUp(); };
}

/* the next queued reward (another elite/boss boon) or level-up takes the stage */
function flushPendingLevelUp(){
  if (G.boonQueue && G.boonQueue.length){ const m = G.boonQueue.shift(); showBoonChoice(m); return; }
  if (G.pendingLevelUp){ const p = G.pendingLevelUp; G.pendingLevelUp = null; openLevelUpDialog(p); }
}

/* ------------------- Boon choices (elite kills & bosses) ------------------- */
/* Spell boons are married to ONE spell and only proposed for actions you
   currently own. Elite kills offer 3 ELITE-tier spell boons; bosses offer
   BOSS-tier spell boons plus soul passives and element attunements. */
function ownedSpellIds(){
  const out = [];
  const p = G.player;
  ((p && p.actions)||[]).forEach(a=>{ if (a.spell && SPELLS[a.spell] && !out.includes(a.spell)) out.push(a.spell); });
  return out;
}
function rollSpellBoonOffers(tier, n){
  const owned = ownedSpellIds();
  const target = Math.min(8, rollRarity(1 + G.floor*0.8));
  let pool = [];
  for (const sid of owned) for (const b of (SPELL_BOONS_BY_SPELL[sid]||[]))
    if (b.tier===tier && b.rarity>=Math.max(0,target-2) && b.rarity<=target+1) pool.push(b);
  if (pool.length < n) for (const sid of owned) for (const b of (SPELL_BOONS_BY_SPELL[sid]||[]))
    if (b.tier===tier && !pool.includes(b)) pool.push(b);
  pool = R.shuffle(pool);
  const offers = []; const used = {};
  for (const b of pool){ if (offers.length>=n) break; if (used[b.spell]) continue; used[b.spell]=1; offers.push({ type:'spell', boon:b }); }
  for (const b of pool){ if (offers.length>=n) break; if (offers.some(o=>o.boon===b)) continue; offers.push({ type:'spell', boon:b }); }
  return offers;
}
function rollEliteBoonOffers(){
  const offers = rollSpellBoonOffers('elite', 3);
  while (offers.length < 3){
    const p = R.pick(SOUL_PASSIVES);
    if (!offers.some(o=>o.passive===p)) offers.push({ type:'soul', passive:p });
    else break;
  }
  return offers;
}
function rollBossBoonOffers(){
  const offers = rollSpellBoonOffers('boss', 1 + (R.chance(.5)?1:0));
  const body = G.player && G.player.body;
  const elPool = body && body.elements ? ELEMENTS.filter(e=>!body.elements.includes(e)) : ELEMENTS.slice();
  const bag = [];
  if (elPool.length) for (const e of R.shuffle(elPool)) bag.push({ type:'element', el: ELEMENT_BOONS.find(b=>b.element===e) });
  bag.push({ type:'soul', passive: R.pick(SOUL_PASSIVES) });
  bag.push({ type:'soul', passive: R.pick(SOUL_PASSIVES) });
  R.shuffle(bag);
  while (offers.length < 3 && bag.length){
    const o = bag.pop();
    if (o.type==='soul' && offers.some(x=>x.type==='soul' && x.passive===o.passive)) continue;
    offers.push(o);
  }
  return offers.slice(0,3);
}
function showBoonChoice(mode){
  mode = mode||'boss';
  // one boon modal at a time: extra kills (another elite, a boss) queue behind
  if (G.boonChoiceOpen){ (G.boonQueue = G.boonQueue||[]).push(mode); return; }
  let socketOpen = false;
  try { const bd = document.getElementById('boon-dialog'); socketOpen = !!(bd && !bd.classList.contains('hidden')); } catch(e){}
  if (socketOpen){ (G.boonQueue = G.boonQueue||[]).push(mode); return; }
  // roll the offers BEFORE opening anything: modalShell's element is created
  // visible-but-empty, so a throw here used to leave an empty, unescapable
  // modal that also buried the descend-gate prompt behind it
  let offers = null;
  try { offers = mode==='elite' ? rollEliteBoonOffers() : rollBossBoonOffers(); }
  catch(e){ console.error('boon offer roll failed:', e); }
  if (!offers || offers.length < 3){
    // guaranteed fallback: three distinct spell boons straight from the pool
    offers = [];
    const pool = (typeof BOONS !== 'undefined' && BOONS.length) ? BOONS.slice() : [];
    while (offers.length < 3 && pool.length){
      const b = pool.splice(Math.floor(Math.random()*pool.length), 1)[0];
      offers.push({ type:'spell', boon:b });
    }
    while (offers.length < 3) offers.push({ type:'spell', boon:{ id:'wanderer_t'+offers.length, name:'Wanderer\u2019s Boon', rarity:2, desc:'A plain blessing scraped from the dungeon floor.' } });
  }
  G.boonChoiceOpen = true;
  // if a level-up dialog is already open (a level landed just before the boon
  // flag was set), bury it cleanly: close it and queue it behind the boon
  try {
    const lu = document.getElementById('lvlup-dialog');
    if (lu && !lu.classList.contains('hidden')){
      G.pendingLevelUp = G.player;
      closeLevelUpDialog();
    }
  } catch(e){ console.error('burying level-up dialog failed:', e); }
  // solo: freeze the fight while the gift is on screen (same contract as the
  // level-up dialog). Co-op keeps running: the host's world is shared.
  if (!Net.mode && G.state==='playing'){ G.boonPaused = true; G.state = 'paused'; }
  try { initTooltip(); } catch(e){ console.error('tooltip init failed:', e); }
  let el = document.getElementById('boon-choice');
  if (!el) el = modalShell('boon-choice', 560);
  el.classList.add('hidden');   // never show a half-built modal
  const cardHtml = (o)=>{
    const b = o.type==='spell' ? o.boon : o.type==='element' ? o.el : o.passive;
    const r = RARITIES[clamp((b && b.rarity)||0, 0, 8)] || RARITIES[0];
    const kind = o.type==='spell' ? 'SPELL BOON' : o.type==='element' ? 'ELEMENT ATTUNEMENT' : 'SOUL PASSIVE';
    const foot = o.type==='spell'
      ? (o.boon.spell && SPELLS[o.boon.spell] ? 'socket it on '+SPELLS[o.boon.spell].name : 'socket it on an action slot')
      : o.type==='element' ? 'attunes your current body' : 'written into your soul now';
    return `<div style="font-size:9px;color:${r.color};letter-spacing:1px">${r.name.toUpperCase()} ${kind}</div>
      <div style="font-size:15px;margin:6px 0;color:${r.color}"><b>${(b && b.name)||'Ancient Boon'}</b></div>
      <div style="font-size:11px;color:#c8c0b0;min-height:34px">${(b && b.desc)||''}</div>
      <div style="font-size:9px;color:#8878aa;margin-top:6px">${foot}</div>`;
  };
  const isElite = mode==='elite';
  el.innerHTML = `<div style="text-align:center;margin-bottom:4px">
      <div style="font-size:10px;color:#c9a227;letter-spacing:3px">${isElite?'ELITE SLAIN':'BOSS SLAIN'}</div>
      <div style="font-size:16px;margin-bottom:2px"><b>Claim your ${isElite?'Elite':'Boss'} Boon</b></div>
      <div style="font-size:11px;color:#9988aa">${isElite?'One gift from the fallen elite.':'One gift from the corpse of '+bossOf().name.replace('THE ','')+'.'}</div>
      <div id="boon-close" title="close" style="position:absolute;top:6px;right:10px;font-size:16px;color:#8878aa;cursor:pointer;line-height:1">✕</div>
    </div><div id="boon-cards" style="display:flex;gap:12px;justify-content:center;margin:12px 0"></div>
    <div id="boon-after" style="text-align:center"></div>
    <div id="boon-skip" style="text-align:center;margin-top:8px;font-size:10px;color:#665a80;border-bottom:1px dotted #665a80;display:inline-block;cursor:pointer">walk away (skip the boon)</div>`;
  const row = el.querySelector('#boon-cards');
  let done = false;
  // one shared finish path for picking a card or skipping — the Continue button
  // (and the flag reset) must appear even if applying the reward throws
  let picked = null;
  // writes the taken boon into the SOUL (so it survives body death) and shows it
  // in the HUD strip at the top of the screen
  const recordBoon = (b, kind)=>{
    try {
      const p = G.player;
      if (p && p.soul){
        p.soul.boons = p.soul.boons || [];
        p.soul.boons.push({ name:(b&&b.name)||'Boon', rarity:(b&&b.rarity)||0, desc:(b&&b.desc)||'', kind });
        saveGame();
      }
      renderBoonHud();
    } catch(e){ console.error('boon record failed:', e); }
  };
  const resumeAfterBoon = ()=>{
    if (G.boonPaused){ G.boonPaused = false; if (G.state==='paused') G.state = 'playing'; }
  };
  const closeForSkip = ()=>{
    el.classList.add('hidden'); G.boonChoiceOpen = false;
    resumeAfterBoon();
    flushPendingLevelUp();
  };
  // the ✕ and "walk away" close immediately — no extra Continue click
  const forceSkip = ()=>{ if (done) return; done = true; picked = null; closeForSkip(); };
  const finish = (i, offer, apply)=>{
    if (done) return;
    done = true;
    picked = offer || null;
    try { if (apply) apply(G.player); }
    catch(e){ console.error('boon apply failed:', e); }
    [...row.children].forEach((cd,j)=>{ cd.style.opacity = (j===i && i>=0) ? '1' : '.35'; });
    const btn = document.createElement('button');
    btn.textContent = 'Continue';
    btn.style.cssText = 'margin-top:10px;padding:6px 18px;cursor:pointer;background:#6a3ab8;color:#fff;border:1px solid #a88ae8;border-radius:6px';
    btn.onclick = ()=>{
      el.classList.add('hidden'); G.boonChoiceOpen = false;
      resumeAfterBoon();
      // a picked spell boon goes straight to the socket picker; queued rewards
      // (another elite, a boss) and level-ups wait behind it
      if (picked && picked.type==='spell'){
        G.inventory.push({ kind:'boon', boon:picked.boon.id, name:picked.boon.name, rarity:picked.boon.rarity });
        renderInventory();
        toast(picked.boon.name+' added — choose the action slot to bless', 'good');
        try { openBoonSocketDialog(G.inventory[G.inventory.length-1]); }
        catch(e){ console.error('boon socket dialog failed:', e); flushPendingLevelUp(); }
      }
      else flushPendingLevelUp();
    };
    el.querySelector('#boon-after').appendChild(btn);
  };
  el.querySelector('#boon-skip').onclick = forceSkip;
  el.querySelector('#boon-close').onclick = forceSkip;
  offers.forEach((o,i)=>{
    const d = document.createElement('div');
    // self-contained inline styling: the cards never depend on injected .shrine-card CSS,
    // so they can never render as empty, unclickable boxes
    d.style.cssText = 'position:relative;width:150px;min-height:150px;border-radius:10px;cursor:pointer;'+
      'display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px;text-align:center;'+
      'background:linear-gradient(160deg,#2a2148,#141024);border:2px solid #554a77;transition:transform .15s';
    d.onmouseenter = ()=>{ d.style.transform = 'translateY(-8px)'; };
    d.onmouseleave = ()=>{ d.style.transform = 'none'; };
    try { d.innerHTML = cardHtml(o); }
    catch(e){ console.error('boon card render failed:', e); d.innerHTML = '<div style="font-size:11px;color:#c8c0b0">???</div>'; }
    try { d.style.borderColor = o.type==='spell' ? rarColor(o.boon.rarity) : rarColor((o.type==='element'?o.el:o.passive).rarity); }
    catch(e){ console.error('boon card color failed:', e); }
    d.onclick = ()=>{
      if (o.type==='spell'){
        finish(i, o, (p)=>{ recordBoon(o.boon, 'spell'); toast(o.boon.name+' claimed — pick its action slot', 'good'); });
      } else if (o.type==='element'){
        finish(i, null, (p)=>{
          p.body.elements = p.body.elements||[];
          if (!p.body.elements.includes(o.el.element)) p.body.elements.push(o.el.element);
          recalcPlayer(p); saveGame();
          recordBoon(o.el, 'element');
          toast(o.el.name+' — '+o.el.desc, 'good');
        });
      } else {
        finish(i, null, (p)=>{
          o.passive.apply(p.soul);
          recordBoon(o.passive, 'soul');
          recalcPlayer(p); saveGame();
          toast(o.passive.name+' — '+o.passive.desc, 'good');
        });
      }
    };
    row.appendChild(d);
  });
  el.classList.remove('hidden');
}

/* ------------------- Boon menu -------------------
   A small counter button at the top of the screen; clicking it or pressing B
   opens a panel listing every boon the soul has taken this run, with the effect
   and the action slot the boon is tied to. Lives on the soul: survives body death. */
function ensureBoonMenu(){
  let btn = document.getElementById('boon-menu-btn');
  if (!btn){
    btn = document.createElement('div');
    btn.id = 'boon-menu-btn';
    btn.style.cssText = 'position:absolute;top:52px;left:50%;transform:translateX(-50%);z-index:31;'+
      'pointer-events:auto;cursor:pointer;font-size:10px;letter-spacing:1px;color:#c9a227;'+
      'background:rgba(11,9,22,.85);border:1px solid #554a77;border-radius:6px;padding:2px 9px;'+
      'font-family:sans-serif;display:none;user-select:none';
    btn.onclick = toggleBoonMenu;
    document.getElementById('game').appendChild(btn);
  }
  let el = document.getElementById('boon-menu');
  if (!el){
    el = document.createElement('div');
    el.id = 'boon-menu';
    el.classList.add('hidden');
    el.style.cssText = 'position:absolute;top:76px;left:50%;transform:translateX(-50%);z-index:30;'+
      'pointer-events:auto;width:330px;max-height:60%;overflow-y:auto;font-family:sans-serif;'+
      'background:rgba(11,9,22,.95);border:1px solid #554a77;border-radius:10px;padding:10px 12px;'+
      'color:#e8e0d0;font-size:11px;box-shadow:0 0 30px rgba(0,0,0,.8)';
    document.getElementById('game').appendChild(el);
  }
  return { btn, el };
}
function toggleBoonMenu(){
  const { el } = ensureBoonMenu();
  if (el.classList.contains('hidden')){ renderBoonMenu(); el.classList.remove('hidden'); }
  else el.classList.add('hidden');
}
function renderBoonMenu(){
  const el = document.getElementById('boon-menu');
  if (!el) return;
  const p = G.player;
  const boons = (p && p.soul && p.soul.boons) || [];
  const byName = {};
  Object.keys(BOONS_BY_ID).forEach(k=>{ byName[BOONS_BY_ID[k].name] = BOONS_BY_ID[k]; });
  Object.keys(SPELL_BOONS_BY_ID).forEach(k=>{ byName[SPELL_BOONS_BY_ID[k].name] = SPELL_BOONS_BY_ID[k]; });
  const rows = boons.map(b=>{
    const r = RARITIES[clamp(b.rarity||0,0,8)] || RARITIES[0];
    let tie = b.kind==='spell' ? 'not socketed on any action yet' : 'soul passive — always active';
    let btn = '';
    if (b.kind==='spell' && p){
      const a = p.actions.find(a => a.spell && actionBoonList(a).some(id => (BOONS_BY_ID[id]||SPELL_BOONS_BY_ID[id]) && (BOONS_BY_ID[id]||SPELL_BOONS_BY_ID[id]).name===b.name));
      if (a){
        const slot = p.actions.indexOf(a);
        const bid = actionBoonList(a).find(id => (BOONS_BY_ID[id]||SPELL_BOONS_BY_ID[id]) && (BOONS_BY_ID[id]||SPELL_BOONS_BY_ID[id]).name===b.name);
        tie = 'tied to '+SPELLS[a.spell].name+' (slot '+(slot+1)+')';
        btn = "<button class='bm-move' data-id='"+bid+"' data-from='"+slot+"' style='margin-top:5px;padding:2px 10px;cursor:pointer;background:#2a2344;color:#e8c04a;border:1px solid #554a77;border-radius:6px;font-size:10px'>\u21c9 change socket</button>";
      } else {
        const inv = G.inventory ? G.inventory.find(it=>it.kind==='boon' && ((BOONS_BY_ID[it.boon]||SPELL_BOONS_BY_ID[it.boon])||{}).name===b.name) : null;
        if (inv){
          const sb = SPELL_BOONS_BY_ID[inv.boon];
          const spn = (sb && SPELLS[sb.spell]) ? SPELLS[sb.spell].name : null;
          const owns = spn ? p.actions.some(a=>a.spell && SPELLS[a.spell] && SPELLS[a.spell].name===spn) : true;
          if (spn && !owns) tie += ' — married to '+spn+', which you don’t wield yet (learn it from a spell scroll or the bazaar)';
          btn = "<button class='bm-socket' data-inv='"+G.inventory.indexOf(inv)+"' style='margin-top:5px;padding:2px 10px;cursor:pointer;background:#2a2344;color:#e8c04a;border:1px solid #554a77;border-radius:6px;font-size:10px'>\u2b21 socket</button>";
        }
      }
    }
    return '<div style="padding:7px 8px;margin:4px 0;background:#141024;border:1px solid #332b52;border-left:3px solid '+r.color+';border-radius:6px">'+
      '<b style="color:'+r.color+'">⟡ '+b.name+'</b> <span style="color:'+r.color+';font-size:9px;letter-spacing:1px">'+r.name.toUpperCase()+'</span><br>'+
      '<span style="color:#c8c0b0">'+(b.desc||'')+'</span><br>'+
      '<span style="color:#8878aa;font-size:10px">'+tie+'</span>'+
      (btn?'<br>'+btn:'')+'</div>';
  }).join('');
  el.innerHTML = '<div style="font-size:10px;color:#c9a227;letter-spacing:2px;margin-bottom:4px">BOONS OF THIS RUN <span style="color:#665a80;letter-spacing:0">(B or click ⟡ Boons to close)</span></div>'+rows;
  el.querySelectorAll('.bm-socket').forEach(bt=>{
    bt.onclick = ()=>{
      const it = G.inventory[+bt.dataset.inv];
      el.classList.add('hidden');
      if (it) openBoonSocketDialog(it);
    };
  });
  el.querySelectorAll('.bm-move').forEach(bt=>{
    bt.onclick = ()=>{
      el.classList.add('hidden');
      openBoonSocketDialog({ boon:bt.dataset.id, moveFrom:+bt.dataset.from });
    };
  });
}
function renderBoonHud(){
  const { btn, el } = ensureBoonMenu();
  const p = G.player;
  const boons = (p && p.soul && p.soul.boons) || [];
  btn.textContent = '⟡ Boons '+boons.length;
  btn.style.display = boons.length ? 'block' : 'none';
  if (!boons.length) el.classList.add('hidden');
  else if (!el.classList.contains('hidden')) renderBoonMenu();
}

/* ------------------- Gate Bazaar: the merchant before the boss ------------------- */
function gateShopState(){
  const k = G.room.key;
  G.gateShopState = G.gateShopState || {};
  if (!G.gateShopState[k]){
    // rarities and prices adapt to how deep into the run you are: the more rooms
    // already uncovered, the finer the wares and the steeper the prices — but the
    // merchant asks far less than the old pedestal did
    const rv = G.roomsVisited||0;
    const bias = 0.3 + rv*0.05;          // rarity bias grows with exploration
    const price = (1 + rv*0.025) * 0.6;  // ~40% under the old counter
    const weapons = [];
    for (let i=0;i<3;i++){
      const item = R.chance(.22) ? genScroll() : genItem(rollRarity(bias));
      weapons.push({ item, cost: Math.max(8, Math.round((30 + (item.rarity||0)*45) * price * (item.kind==='scroll'?1.5:1))), bought:false });
    }
    const potions = [];
    for (let i=0;i<3;i++){
      const pot = genPotion();
      potions.push({ item:pot, cost: Math.max(5, Math.round((pot.ptype==='heal'?22:28) * price)), bought:false });
    }
    const cards = [];
    for (let i=0;i<3;i++){
      const rar = rollRarity(bias);
      const mult = RARITIES[rar].mult;
      const nStats = 1 + (rar>=4?1:0) + (rar>=6?1:0);
      const boosts = [];
      for (let j=0;j<nStats;j++){
        const k2 = R.pick(ROLLABLE);
        let amt = Math.round(R.f(1.5,4)*mult*10)/10;
        if (k2==='hp') amt = Math.round(amt*20);
        boosts.push({ k:k2, amt });
      }
      cards.push({ rarity:rar, boosts, cost: Math.max(10, Math.round((45 + rar*55) * (1 + rv*0.02) * 0.6)), bought:false });
    }
    G.gateShopState[k] = { rv, weapons, potions, cards, category:null };
    if (Net.mode==='host') netSend({ t:'shop', stock: gateStockMsg(G.gateShopState[k]) });
  }
  return G.gateShopState[k];
}
function gateStockMsg(st){
  return { rv:st.rv, weapons:st.weapons, potions:st.potions, cards:st.cards };
}
function gateBroadcastStock(){
  if (Net.mode!=='host') return;
  netSend({ t:'shop', stock: gateStockMsg(gateShopState()) });
}
// the shelf you browse: the host owns it, the guest mirrors the host's stock
function gateStockOf(){
  if (Net.mode==='guest') return Net.shopStock || null;
  return gateShopState();
}
function grantShopSlot(cat, o){
  if (cat==='potions'){ G.potions[o.item.ptype] = (G.potions[o.item.ptype]||0)+1; return; }
  if (cat==='cards'){
    const p = G.player;
    for (const b of o.boosts){ p.soul.stats[b.k] = Math.round(((p.soul.stats[b.k]||0)+b.amt)*10)/10; }
    recalcPlayer(p);
    return;
  }
  G.inventory.push(o.item);
}
function revokeShopSlot(cat, o){
  if (cat==='potions'){ G.potions[o.item.ptype] = Math.max(0, (G.potions[o.item.ptype]||0)-1); return; }
  if (cat==='cards'){
    const p = G.player;
    for (const b of o.boosts){ p.soul.stats[b.k] = Math.max(0, Math.round(((p.soul.stats[b.k]||0)-b.amt)*10)/10); }
    recalcPlayer(p);
    return;
  }
  const i = G.inventory.indexOf(o.item);
  if (i>=0) G.inventory.splice(i,1);
}
function showGateShop(){
  if (G.gateShopOpen) return;
  G.gateShopOpen = true;
  initTooltip();
  const el = modalShell('gate-shop', 620);
  const render = ()=>{
    const st = gateStockOf();
    const head = `<div style="text-align:center;margin-bottom:10px">
        <div style="font-size:10px;color:#c9a227;letter-spacing:3px">THE GATE BAZAAR</div>
        <div style="font-size:11px;color:#9988aa">A hooded merchant waits behind his counter, on the way to ${bossOf().name.replace('THE ','')}.<br>${Net.mode?'<span style="color:#7fd4a8">One shelf, shared — whatever your friend buys is gone.</span>':'Every ware can be bought once.'}</div>
        <div style="font-size:12px;color:#c9a227;margin-top:4px">Gold: ${G.gold}${st?' · wares tuned to '+st.rv+' rooms uncovered':''}</div>
      </div>`;
    const leave = `<div style="text-align:center;margin-top:12px"><button id="gs-close" style="padding:5px 18px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px">Leave the bazaar</button></div>`;
    if (!st){
      // guest at the counter before the host generated the stock — ask for it once
      el.innerHTML = head + `<div style="text-align:center;font-size:12px;color:#8878aa;padding:20px 0">The merchant is unwrapping his wares…</div>` + leave;
      if (Net.shopReqKey !== G.room.key){
        Net.shopReqKey = G.room.key;
        netSend({ t:'shopReq' });
      }
    }
    // PHASE 1 — choose your counter: weapons, potions or stat cards
    else if (!st.category){
      el.innerHTML = head + `<div style="display:flex;gap:14px;justify-content:center">
        <div class="gs-cat" data-c="weapons" style="width:170px;padding:16px 10px;text-align:center;background:#0f0c1e;border:2px solid #332b52;border-radius:10px;cursor:pointer">
          <div style="font-size:30px">⚔</div>
          <div style="font-size:12px;color:#8ab8d8;margin-top:6px"><b>ARMORY</b></div>
          <div style="font-size:10px;color:#8878aa;margin-top:4px">Three weapons &amp; relics — hover to inspect, each buyable once</div>
        </div>
        <div class="gs-cat" data-c="potions" style="width:170px;padding:16px 10px;text-align:center;background:#0f0c1e;border:2px solid #332b52;border-radius:10px;cursor:pointer">
          <div style="font-size:30px">🧪</div>
          <div style="font-size:12px;color:#7fd4a8;margin-top:6px"><b>APOTHECARY</b></div>
          <div style="font-size:10px;color:#8878aa;margin-top:4px">Three draughts on the shelf — each buyable once</div>
        </div>
        <div class="gs-cat" data-c="cards" style="width:170px;padding:16px 10px;text-align:center;background:#0f0c1e;border:2px solid #332b52;border-radius:10px;cursor:pointer">
          <div style="font-size:30px">✦</div>
          <div style="font-size:12px;color:#a05ad8;margin-top:6px"><b>WHISPERS</b></div>
          <div style="font-size:10px;color:#8878aa;margin-top:4px">Three blessing cards of unknown strength — each buyable once</div>
        </div>
      </div>` + leave;
      el.querySelectorAll('.gs-cat').forEach(cd=>{
        cd.onmouseenter = ()=>{ cd.style.borderColor = '#c9a227'; };
        cd.onmouseleave = ()=>{ cd.style.borderColor = '#332b52'; };
        cd.onclick = ()=>{ st.category = cd.dataset.c; render(); };
      });
    }
    // PHASE 2 — every counter shares one shape: three slots, each sold exactly once
    else {
      const rows = st[st.category] || [];
      const isCards = st.category==='cards';
      const title = st.category==='weapons' ? '⚔ ARMORY — hover an item to inspect it'
        : st.category==='potions' ? '🧪 APOTHECARY — potions go straight to your belt (Q / E to drink)'
        : "✦ WHISPERS — a card's blessing is written into your soul";
      const back = `<div style="text-align:center;margin-top:8px"><button id="gs-back" style="padding:3px 14px;cursor:pointer;background:#2a2344;color:#999;border:1px solid #554a77;border-radius:5px;font-size:10px">← back</button></div>`;
      const html = rows.map((o,i)=>{
        const sold = o.bought;
        const col = isCards ? RARITIES[o.rarity].color : rarColor(o.item.rarity||0);
        const label = isCards
          ? `<div style="font-size:9px;color:${col};letter-spacing:1px">${RARITIES[o.rarity].name.toUpperCase()}</div><div style="font-size:11px;margin-top:3px">${o.boosts.map(b=>`<span style="color:#7fd4a8">+${b.amt} ${STAT_LABEL[b.k]}</span>`).join(' · ')}</div>`
          : rarNameHtml(o.item.rarity||0, '<b>'+o.item.name+'</b>');
        return `<div class="gs-item" data-i="${i}" style="margin:8px 0;padding:8px 10px;background:#141024;border:1px solid ${sold?'#2a2344':col};border-radius:8px;${sold?'opacity:.4':''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div style="font-size:12px">${label}</div>
            <div style="white-space:nowrap">${sold?'<span style="color:#665a80;font-size:11px">✓ sold</span>':`<span style="color:#c9a227;font-size:12px">${o.cost}g</span>
            <button class="gs-buy" data-i="${i}" ${G.gold<o.cost?'disabled':''} style="margin-left:8px;padding:3px 12px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:5px;font-size:10px">Buy</button>`}</div>
          </div>
        </div>`;
      }).join('');
      el.innerHTML = head + `<div style="font-size:10px;letter-spacing:1px;margin-bottom:6px">${title}</div>${html}${back}` + leave;
      el.querySelector('#gs-back').onclick = ()=>{ st.category = null; render(); };
      el.querySelectorAll('.gs-item').forEach(row=>{
        const o = rows[+row.dataset.i];
        if (!o.bought && !isCards) attachTip(row, itemTipHtml(o.item));   // hover to see the stats
      });
      el.querySelectorAll('.gs-buy').forEach(btn=>{
        btn.onclick = ()=>{
          const i = +btn.dataset.i;
          const o = rows[i];
          if (!o || o.bought || G.gold < o.cost) return;
          G.gold -= o.cost; o.bought = true;
          grantShopSlot(st.category, o);
          toast(st.category==='cards' ? 'The whispers accept your gold' : 'Bought '+o.item.name, 'good');
          renderInventory(); saveGame();
          if (Net.mode==='guest') netSend({ t:'shopBuy', cat:st.category, i });
          else gateBroadcastStock(); // the shared shelf loses this ware for everyone
          render();
        };
      });
    }
    el.querySelector('#gs-close').onclick = ()=>{ el.classList.add('hidden'); G.gateShopOpen = false; };
    G.gateShopRender = render;
  };
  render();
}

/* ------------------- The Devil's Roue de la Fortuna ------------------- */
// 8 segments: one EXCEPTIONAL blessing, three GREAT blessings, two minor and
// two medium hexes. The Devil spins; the pointer decides.
const FORTUNE_SECTORS = [
  { id:'exceptional', label:'✦ EXCEPTIONAL', color:'#ffd700' },
  { id:'great',       label:'✦ GREAT',       color:'#9a4ad8' },
  { id:'minor',       label:'☠ MINOR HEX',   color:'#4fa0b8' },
  { id:'great',       label:'✦ GREAT',       color:'#9a4ad8' },
  { id:'medium',      label:'☠ HEX',         color:'#c33' },
  { id:'great',       label:'✦ GREAT',       color:'#9a4ad8' },
  { id:'minor',       label:'☠ MINOR HEX',   color:'#4fa0b8' },
  { id:'medium',      label:'☠ HEX',         color:'#c33' },
];
function drawWheelFace(c, cx, cy, rad, rot){
  const seg = Math.PI*2/FORTUNE_SECTORS.length;
  c.save();
  c.translate(cx, cy);
  c.rotate(rot);
  FORTUNE_SECTORS.forEach((s,i)=>{
    c.fillStyle = s.color;
    c.globalAlpha = s.id==='exceptional' ? .9 : .75;
    c.beginPath(); c.moveTo(0,0); c.arc(0,0,rad, i*seg, (i+1)*seg); c.closePath(); c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = '#120e22'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0,0); c.lineTo(Math.cos(i*seg)*rad, Math.sin(i*seg)*rad); c.stroke();
    // spoke labels
    c.save();
    c.rotate(i*seg + seg/2);
    c.fillStyle = '#120e22';
    c.font = 'bold 9px sans-serif'; c.textAlign = 'right';
    c.fillText(s.label, rad-8, 3);
    c.restore();
  });
  c.restore();
  // hub + pointer (pointer points up)
  c.fillStyle = '#1a1422';
  c.beginPath(); c.arc(cx, cy, rad*.18, 0, 7); c.fill();
  c.strokeStyle = '#c9a227'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, rad*.18, 0, 7); c.stroke();
  c.fillStyle = '#c9a227';
  c.beginPath(); c.moveTo(cx, cy-rad-10); c.lineTo(cx-8, cy-rad+8); c.lineTo(cx+8, cy-rad+8); c.closePath(); c.fill();
}
function drawFortuneWheelMap(c, f, used){
  const t = G.time;
  c.fillStyle = 'rgba(0,0,0,.4)';
  c.beginPath(); c.ellipse(f.x, f.y+22, 30, 11, 0, 0, 7); c.fill();
  drawGlow(c, f.x, f.y, 40, '#c33', used ? .05 : .2+Math.sin(t*2.5)*.08);
  drawWheelFace(c, f.x, f.y, 26, used ? 0 : t*.8);
  c.fillStyle = used ? '#665a80' : '#e8c04a';
  c.font = '9px sans-serif'; c.textAlign = 'center';
  c.fillText(used ? 'the wheel is spent' : 'SPIN — if you dare', f.x, f.y+36);
}
function showFortuneWheel(){
  if (G.fortuneOpen) return;
  G.fortuneOpen = true;
  initTooltip();
  let el = document.getElementById('fortune-modal');
  if (!el){
    el = document.createElement('div');
    el.id = 'fortune-modal';
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:50;'+
      'background:#160e1c;border:2px solid #c33;border-radius:12px;padding:18px 24px;text-align:center;'+
      'color:#f0dce0;font-family:sans-serif;box-shadow:0 0 44px rgba(220,60,60,.5)';
    document.getElementById('game').appendChild(el);
  }
  const rad = 110;
  el.innerHTML = `<div style="font-size:10px;color:#c33;letter-spacing:3px;margin-bottom:2px">THE DEVIL'S ROUE DE LA FORTUNA</div>
    <div style="font-size:11px;color:#9988aa;margin-bottom:8px">Exceptional fortune… or the Devil's due. One spin, no refunds.</div>
    <canvas id="fortune-cv" width="${rad*2+20}" height="${rad*2+20}" style="display:block;margin:0 auto"></canvas>
    <div id="fortune-result" style="min-height:38px;font-size:12px;margin-top:6px"></div>
    <button id="fortune-spin" style="margin-top:4px;padding:7px 26px;cursor:pointer;background:#3a1420;color:#ffd;border:1px solid #c33;border-radius:6px;letter-spacing:1px">SPIN THE WHEEL</button>
    <div><button id="fortune-leave" style="margin-top:8px;padding:4px 14px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px;font-size:11px">Walk away</button></div>`;
  el.classList.remove('hidden');
  const cv = el.querySelector('#fortune-cv'), cc = cv.getContext('2d');
  const cx = cv.width/2, cy = cv.height/2;
  let rot = -Math.PI/2, spinning = false, raf = null;
  const paint = ()=>{ cc.clearRect(0,0,cv.width,cv.height); drawWheelFace(cc, cx, cy, rad, rot); };
  paint();
  el.querySelector('#fortune-leave').onclick = ()=>{ if (raf) cancelAnimationFrame(raf); el.classList.add('hidden'); G.fortuneOpen = false; };
  el.querySelector('#fortune-spin').onclick = ()=>{
    if (spinning) return;
    spinning = true;
    el.querySelector('#fortune-spin').disabled = true;
    el.querySelector('#fortune-result').innerHTML = '<span style="color:#8878aa">The wheel turns…</span>';
    // pick the outcome first, then land the wheel on it (weights: 1 exceptional / 3 great / 2 minor / 2 medium)
    const res = R.weighted([['exceptional',1],['great',3],['minor',2],['medium',2]]);
    const seg = Math.PI*2/FORTUNE_SECTORS.length;
    const candidates = FORTUNE_SECTORS.map((s,i)=>({ s, i })).filter(o=>o.s.id===res);
    const pick = R.pick(candidates);
    const segMid = pick.i*seg + seg/2;
    // the pointer sits at the top (-90°): bring the chosen segment's middle there
    const rotF = (((-Math.PI/2 - segMid) % (Math.PI*2)) + Math.PI*2) % (Math.PI*2);
    const start = rot;
    const startN = ((start % (Math.PI*2)) + Math.PI*2) % (Math.PI*2);
    const delta = Math.PI*2*5 + (((rotF - startN) % (Math.PI*2)) + Math.PI*2) % (Math.PI*2);   // 5 full turns + reach
    const dur = 2600, t0 = performance.now();
    const step = now=>{
      const k = clamp((now-t0)/dur, 0, 1);
      const ease = 1 - Math.pow(1-k, 3);
      rot = start + delta*ease;
      paint();
      if (k < 1){ raf = requestAnimationFrame(step); }
      else {
        raf = null;
        applyFortune(res, el);
        const btn = document.createElement('button');
        btn.textContent = 'Leave the wheel';
        btn.style.cssText = 'margin-top:4px;padding:5px 18px;cursor:pointer;background:#2a2344;color:#ccc;border:1px solid #554a77;border-radius:6px';
        btn.onclick = ()=>{ el.classList.add('hidden'); G.fortuneOpen = false; };
        el.querySelector('#fortune-result').appendChild(document.createElement('br'));
        el.querySelector('#fortune-result').appendChild(btn);
        el.querySelector('#fortune-spin').style.display = 'none';
      }
    };
    raf = requestAnimationFrame(step);
  };
}
function applyFortune(res, el){
  const p = G.player;
  const out = el.querySelector('#fortune-result');
  const boost = (k, amt, good)=>{
    p.stats[k] = Math.max(0, Math.round((p.stats[k]+amt)*10)/10);
    addRunBonus(p, k, amt);   // keep the wheel's gift/curse across recalcs + visible on the sheet
    if (k==='hp'){
      p.hp = clamp(p.hp, 1, p.stats.hp);
      if (good) p.hp = Math.min(p.stats.hp, p.hp + Math.abs(amt));  // blessings top you up
    }
    return (good?'+':'')+Math.round(amt*10)/10+' '+STAT_LABEL[k];
  };
  if (res==='exceptional'){
    let txt;
    if (R.chance(.5)){
      const k = R.pick(['speed','atkSpeed','range','scale','vampirism','luck']);
      const amt = Math.round(R.f(3,8)*10)/10;
      p.soul.stats[k] = Math.round(((p.soul.stats[k]||0)+amt)*10)/10;   // hidden stats are permanent soul traits
      recalcPlayer(p);
      txt = '⭐ EXCEPTIONAL: '+STAT_LABEL[k]+' +'+amt+' — written into your SOUL, forever';
    } else {
      const k = R.pick(ROLLABLE);
      const amt = k==='hp' ? R.i(2000,3200) : Math.round(R.f(25,50)*10)/10;
      p.stats[k] = Math.round((p.stats[k]+amt)*10)/10;
      addRunBonus(p, k, amt);
      if (k==='hp') p.hp = p.stats.hp;
      txt = '⭐ EXCEPTIONAL: +'+amt+' '+STAT_LABEL[k]+' for this run';
    }
    p.hp = p.stats.hp; p.mana = p.stats.mana; p.endurance = p.stats.endurance;
    out.innerHTML = `<span style="color:#ffd700;font-size:14px">${txt}</span>`;
    toast('The Devil pays in gold tonight!', 'good');
    saveGame();
  } else if (res==='great'){
    const k = R.pick(ROLLABLE);
    const amt = k==='hp' ? R.i(800,1600) : Math.round(R.f(8,15)*10)/10;
    out.innerHTML = `<span style="color:#c88ae8">${boost(k, amt, true)} — a great fortune</span>`;
    toast('Great fortune! '+STAT_LABEL[k]+' +'+amt, 'good');
  } else {
    const k = R.pick(ROLLABLE);
    const amt = res==='minor' ? (k==='hp' ? -R.i(200,400) : -Math.round(R.f(2,5)*10)/10)
                              : (k==='hp' ? -R.i(600,1000) : -Math.round(R.f(8,15)*10)/10);
    out.innerHTML = `<span style="color:#d86a6a">${boost(k, amt, false)} — the Devil smiles</span>`;
    G.shake = 6; spawnParticles(p.x, p.y, '#c33', 18);
    toast('The Devil collects: '+STAT_LABEL[k]+' '+amt, 'bad');
  }
}
