/* ============================================================
   GAME — state machine, input, main loop
   ============================================================ */
'use strict';

const G = {
  state:'hub', time:0, shake:0,
  ctx:null, room:null,
  player:null,
  mobs:[], projectiles:[], fxProjectiles:[], clouds:[], effects:[], texts:[], particles:[], drops:[], minions:[], decals:[],
  strikes:[], walls:[], orbits:[], mines:[], blinkstorms:[], antimats:[],
  keys:{}, mouse:{ x:0, y:0, worldX:0, worldY:0, down:false },
  gold:0, inventory:[], potions:{},
  difficulty:1, diffGoldMult:1, deepest:0, inspected:null,
  floorRoll:0, floorCleared:0, roomsVisited:0, diffScore:0, bossPhase:null,
  floor:1,   // 1-indexed: which dungeon floor the run is on
  netSid:0, targets:[], viewFeats:null, netRoomKey:null, guestFountainUsed:false,
  mpLvlPause:false,
  slotEls:[],
};

/* ------------------- Boot ------------------- */
window.addEventListener('load', ()=>{
  loadSave();
  preloadSpellIcons();
  grantStartersIfEmpty();
  migrateSave();
  initTooltip();
  G.ctx = document.getElementById('canvas').getContext('2d');
  fitScreen();
  window.addEventListener('resize', fitScreen);
  document.getElementById('toast-wrap') || document.getElementById('game').appendChild(Object.assign(document.createElement('div'),{id:'toast-wrap'}));
  bindInput();
  bindHubTabs();
  bindResetButton();
  renderHub();
  requestAnimationFrame(loop);
});

function grantStartersIfEmpty(){
  if (SAVE.souls.length || SAVE.bodies.length) return;
  // beginners start poor: 4 random lame souls and 4 random lame bodies, nothing else
  for (let i=0;i<4;i++){ SAVE.souls.push(genSoul(0)); SAVE.bodies.push(rollBody(0)); }
  saveGame();
}

/* migration: old souls carried weak stats (bodies used to add to them) and old
   bodies had no effects / no upgrade rules on their archetype copy. */
function migrateSave(){
  let changed = false;
  for (const s of (SAVE.souls||[])){
    if (!s.__v2){
      if (!s.traits) s.traits = [];
      const r = s.rarity||0;
      if (!s.stats) s.stats = {};
      if (!s.stats.hp || s.stats.hp < 500) s.stats.hp = 700 + r*180;
      for (const k of Object.keys(s.stats)){
        if (k==='hp' || k==='luck') continue;
        s.stats[k] = Math.round((s.stats[k]||0)*3*10)/10;
      }
      s.__v2 = true; changed = true;
    }
    if (!s.__v3){
      // v3: mana/endurance and health regen rebalance (rarity-blended ranges)
      if (!s.stats) s.stats = {};
      const t = clamp(((RARITIES[s.rarity||0]||RARITIES[0]).mult - 0.55) / (3.4 - 0.55), 0, 1);
      const mix = (lo0, lo1, hi0, hi1) => { const lo = R.f(lo0, lo1), hi = R.f(hi0, hi1); return lo + (hi-lo)*t; };
      s.stats.mana = Math.round(mix(1,3,20,30)*10)/10;
      s.stats.endurance = Math.round(mix(1,3,20,30)*10)/10;
      s.stats.healthRegen = Math.round((5 + mix(1,3,40,60))*10)/10;
      s.__v3 = true; changed = true;
    }
    if (s.__v4 === undefined){
      // v4: level & xp now live on the SOUL (carried across bodies).
      // Existing souls inherit the level of the body they are bound to (or 1).
      if (s.level == null){
        const bound = (SAVE.bodies||[]).find(b=>b.soulId===s.id);
        s.level = (bound && bound.level) || 1;
        s.xp = (bound && bound.xp) || 0;
      }
      // minimums belong to the soul: regen floors + action-cost minimums are
      // raised on binding (ensureSoulMinimums); regen floors here for old souls
      if (!s.stats) s.stats = {};
      s.stats.healthRegen = Math.max(s.stats.healthRegen||0, 5);
      s.stats.manaRegen = Math.max(s.stats.manaRegen||0, 1);
      s.stats.enduranceRegen = Math.max(s.stats.enduranceRegen||0, 1);
      s.__v4 = true; changed = true;
    }
  }
  for (const b of (SAVE.bodies||[])){
    // re-link to the live archetype so upgrades/xpMult exist on old saves
    const live = BODIES.find(a=>a.name === (b.archetype && b.archetype.name));
    if (live) b.archetype = live;
    if (!b.effects){ b.effects = []; changed = true; }
  }
  // v5: elemental attunement + new soul minimums (10 mana, 0.5 regens).
  for (const s of (SAVE.souls||[])){
    if (s.__v5 === undefined){
      if (!s.stats) s.stats = {};
      s.stats.mana = Math.max(s.stats.mana||0, 10);
      s.stats.manaRegen = Math.max(s.stats.manaRegen||0, 0.5);
      s.stats.enduranceRegen = Math.max(s.stats.enduranceRegen||0, 0.5);
      s.__v5 = true; changed = true;
    }
  }
  // v6: mana/endurance/hp now roll from explicit per-rarity tables — re-roll
  // old souls' mana, endurance and health into the new ranges
  const MANA_RANGES = [[2,5],[5,10],[8,20],[20,40],[30,50],[40,50],[50,100],[100,500],[250,1000]];
  const HP_RANGES   = [[600,1300],[800,1550],[1000,1800],[1200,2000],[1400,2300],[1600,2600],[1500,3000],[2500,5000],[3000,10000]];
  for (const s of (SAVE.souls||[])){
    if (s.__v6 === undefined){
      if (!s.stats) s.stats = {};
      const r = clamp(s.rarity||0, 0, 8);
      s.stats.mana = Math.round(R.f(MANA_RANGES[r][0], MANA_RANGES[r][1])*10)/10;
      s.stats.endurance = Math.round(R.f(MANA_RANGES[r][0], MANA_RANGES[r][1])*10)/10;
      s.stats.hp = R.i(HP_RANGES[r][0], HP_RANGES[r][1]);
      s.__v6 = true; changed = true;
    }
  }
  for (const b of (SAVE.bodies||[])){
    if (b.elements === undefined){
      // old bodies: roll attunement from their archetype's spells (+ rarity extras)
      const tmp = makeBodyInstance(b.archetype, b.rarity||0);
      b.elements = tmp.elements;
      changed = true;
    }
  }
  if (changed) saveGame();
}

let resetArmed = false, resetTimer = null;
function bindResetButton(){
  const btn = document.getElementById('btn-reset');
  const label = btn.textContent;
  btn.onclick = ()=>{
    if (!resetArmed){
      resetArmed = true;
      btn.textContent = 'Really wipe ALL souls, bodies and gold?';
      btn.classList.add('armed');
      clearTimeout(resetTimer);
      resetTimer = setTimeout(()=>{ resetArmed = false; btn.textContent = label; btn.classList.remove('armed'); }, 4000);
      return;
    }
    clearTimeout(resetTimer);
    resetArmed = false;
    btn.textContent = label; btn.classList.remove('armed');
    try { localStorage.removeItem(SAVE_KEY); } catch(e){}
    SAVE = defaultSave();
    hubSel.soulId = null; hubSel.bodyId = null;
    grantStartersIfEmpty();
    saveGame();
    renderHub();
    toast('A new dungeon stirs. Everything starts anew.', 'good');
  };
}

function bindHubTabs(){
  document.querySelectorAll('.tab').forEach(btn=>{
    btn.onclick = ()=>{
      document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tab-page').forEach(p=>p.classList.add('hidden'));
      document.getElementById('tab-'+btn.dataset.tab).classList.remove('hidden');
    };
  });
}

/* ------------------- Run lifecycle ------------------- */
function startRun(soul, body, opts){
  SAVE.crateItems = SAVE.crateItems || [];
  body.soulId = soul.id;
  body.dead = false;
  G.state = 'playing';
  G.player = makePlayer(body, soul);
  G.gold = 0;
  G.inventory = SAVE.crateItems.slice(); SAVE.crateItems = [];
  G.potions = {};
  G.deepest = 0;
  G.floor = 1;
  G.floorCleared = 0; G.roomsVisited = 0; G.bossPhase = null;
  G.testMode = !!(opts && opts.test); // test descent: difficulty 200, apex-only drops
  G.diffScore = G.testMode ? 200 : 0; // a new run, a fresh difficulty score
  G.floorRoll = rollDice(2); // 2d6: rooms to clear before the floor's boss can be challenged
  G.boss = pickBoss(1);      // roll this floor's champion now, so host & guests meet the same one
  G.minions=[];
  G.mobs=[]; G.projectiles=[]; G.fxProjectiles=[]; G.clouds=[]; G.effects=[]; G.texts=[]; G.particles=[]; G.drops=[]; G.minions=[]; G.decals=[]; G.strikes=[]; G.walls=[]; G.orbits=[]; G.mines=[]; G.antimats=[];
  G.inspected = null;
  document.getElementById('hub').classList.add('hidden');
  document.getElementById('game').classList.remove('hidden');
  document.getElementById('endscreen').classList.add('hidden');
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('inventory').classList.add('hidden');
  // never carry an open bazaar (or its stuck flag) into a new run
  G.gateShopOpen = false;
  G.gateShopState = {};
  Net.shopStock = null; Net.shopReqKey = null;
  G.pendingLevelUp = null;
  G.boonChoiceOpen = false;
  G.mpLvlPause = false; G.levelupPaused = false;
  const gsEl = document.getElementById('gate-shop');
  if (gsEl) gsEl.classList.add('hidden');
  buildActionSlots();
  renderInventory();
  drawPortrait();
  // boons are a per-run record kept on the soul — a new run starts with an empty strip
  if (soul) soul.boons = [];
  renderBoonHud();
  const ns = document.getElementById('net-status');
  if (Net.mode){ ns.textContent = Net.mode==='host' ? ('CO-OP HOST · '+Net.code) : 'CO-OP GUEST'; ns.classList.remove('hidden'); }
  else ns.classList.add('hidden');
  saveGame();
  if (Net.mode==='guest'){
    // the host's dungeon is the truth — build a view room and wait for snapshots
    G.netRoomKey = null; G.guestFountainUsed = false; G.viewFeats = null;
    G.room = { key:'0,0', x:0, y:0, depth:0, type:'start',
      doors:{N:true,S:true,E:true,W:true}, state:'idle', visited:true, cleared:true, seed:R.f(0,1) };
    banner('Soul bound. Waiting for the host to wake you…');
    return;
  }
  D.rooms = {};                      // fresh dungeon every run
  D.floorDicts = {};                 // one room map per floor
  G.netSid = 0;
  if (Net.mode==='host'){
    for (const id in Net.guests){ const g = Net.guests[id]; g.dead = false; g.x = 540; g.y = 480; netSendTo(id, { t:'start' }); }
    netSend({ t:'roll', n:G.floorRoll, b:G.boss.id });
  }
  banner('🎲 The dice decree: '+G.floorRoll+' rooms before '+G.boss.name);
  const room = enterRoom(0,0,G);
  G.room = room;
  spawnRoomMobs(room);
  G.player.x = 480; G.player.y = 480;
  banner('You wake up in the dungeon. Find the Heart. '+(SAVE.hasCompass?'Your compass hums.':'Nobody knows the way.'));
}

function spawnRoomMobs(room){
  if (!room.spawnQueue) return;
  const pending = room.spawnQueue.filter(s=>!s.spawned);
  if (!pending.length) return;
  // combat/elite waves enter through spawn areas, in staggered groups
  if ((room.type===RoomType.COMBAT || room.type===RoomType.ELITE) && pending.some(s=>s.def!=='BOSS')){
    scheduleWaveSpawn(room, pending);
    return;
  }
  for (const s of room.spawnQueue){
    if (s.spawned) continue;
    s.spawned = true;
    if (s.def==='BOSS') spawnBoss(room);
    else spawnMob(room, s.def, s.elite);
  }
}

/* pick n spawn areas inside the room: away from the player, clear of obstacles
   and of each other; re-picked for every wave so the ground always changes */
function pickSpawnAreas(room, n){
  const dr = (typeof roomDressing==='function') ? roomDressing(room) : { obstacles: [] };
  const areas = [];
  let guard = 0;
  while (areas.length < n && guard++ < 300){
    const x = R.f(CV.wall+70, CV.w-CV.wall-70), y = R.f(CV.wall+70, CV.h-CV.wall-70);
    if (G.player && Math.hypot(x-G.player.x, y-G.player.y) < 170) continue;
    if (dr.obstacles && dr.obstacles.some(o => o.shape==='circle'
      ? Math.hypot(x-o.x, y-o.y) < o.r+55
      : Math.abs(x-o.x) < o.w/2+55 && Math.abs(y-o.y) < o.h/2+55)) continue;
    if (areas.some(a => Math.hypot(a.x-x, a.y-y) < 150)) continue;
    areas.push({ x, y });
  }
  while (areas.length < n) areas.push({ x: R.f(CV.wall+70, CV.w-CV.wall-70), y: R.f(CV.wall+70, CV.h-CV.wall-70) });
  return areas;
}

/* assign a wave its spawn areas, groups and staggered delays; group size grows
   with difficulty: 1-3 vermin packs early, 4-5-strong packs deep in the run */
function scheduleWaveSpawn(room, wave){
  if (!room || !wave || !wave.length) return;
  const tier = room.tier || 0;
  const mobs = wave.filter(w => w.def !== 'BOSS');
  const bosses = wave.filter(w => w.def === 'BOSS');
  const nAreas = clamp(2 + Math.floor(tier/2) + (mobs.length > 8 ? 1 : 0), 2, 4);
  room.spawnAreas = pickSpawnAreas(room, nAreas);
  const gMax = tier >= 4 ? 5 : tier >= 2 ? 4 : 3;
  const groups = [];
  let i = 0;
  while (i < mobs.length){
    const size = Math.min(mobs.length - i, R.i(Math.max(1, gMax-2), gMax));
    groups.push(mobs.slice(i, i+size));
    i += size;
  }
  let delay = 0.35;
  groups.forEach((g, gi) => {
    const area = room.spawnAreas[gi % room.spawnAreas.length];
    g.forEach((w, j) => {
      w.area = area;
      w.delay = Math.round((delay + j*0.12 + R.f(0, 0.1))*100)/100;
    });
    delay += R.f(0.6, 1.1) + tier*0.04;
  });
  bosses.forEach(w => { w.delay = undefined; });
}

/* per-frame: count each queued entry down and materialise it when due */
function processSpawnQueue(room, dt){
  if (!room || room.state!=='fighting' || !room.spawnQueue) return;
  for (const s of room.spawnQueue){
    if (s.spawned) continue;
    if (s.delay !== undefined && s.delay > 0){ s.delay -= dt; if (s.delay > 0) continue; }
    s.spawned = true;
    if (s.def==='BOSS') spawnBoss(room);
    else spawnMob(room, s.def, s.elite, s.area);
  }
}

function enterRoomWrap(x,y){
  const room = enterRoom(x,y,G);
  G.room = room;
  // minions survive room changes: keep them alive, just herd them into the new room
  G.mobs=[]; G.projectiles=[]; G.fxProjectiles=[]; G.clouds=[]; G.effects=[]; G.texts=[]; G.particles=[]; G.drops=[]; G.decals=[];
  G.strikes=[]; G.walls=[]; G.orbits=[]; G.mines=[]; G.antimats=[];
  for (const mn of G.minions){ mn.x = clamp(G.player.x+R.f(-50,50), CV.wall+mn.r, CV.w-CV.wall-mn.r); mn.y = clamp(G.player.y+R.f(-50,50), CV.wall+mn.r, CV.h-CV.wall-mn.r); }
  closeInspect();
  G.player.roomKills = 0; G.player.secondWindUsed = false;
  spawnRoomMobs(room);
  G.deepest = Math.max(G.deepest, room.depth);
  toast((room.type===RoomType.BOSS ? bossOf().name : ROOM_LABEL[room.type]) + (room.packName ? ' · '+room.packName : '') + (room.depth>0 ? ' · depth '+room.depth : ''));
  if (room.type===RoomType.ELITE && room.state==='fighting') banner('\u2694 ELITE ROOM \u2014 the budget doubles');
}

/* ------------------- Co-op downed & revive -------------------
   In co-op a lethal hit knocks a player DOWN instead of out: they revive after
   a timer that grows with every death this run, and the run only truly ends
   when BOTH players are down at once. The revive is a golden burst that hurls
   nearby enemies back and chills them for 2 seconds. */
function allyDownOrDead(){
  if (Net.mode==='host'){
    const ids = Object.keys(Net.guests);
    return ids.length > 0 && ids.every(id=>Net.guests[id].dead);
  }
  if (Net.mode==='guest') return !!(Net.remotePlayer && Net.remotePlayer.dead);
  return false;
}
function goDowned(){
  const p = G.player;
  if (p.downed) return;
  p.downed = true;
  p.hp = 0;
  p.runDeaths = (p.runDeaths||0) + 1;
  p.reviveT = Math.min(60, 20 + 12*(p.runDeaths-1)); // each fall this run takes longer to recover from
  banner('YOU HAVE FALLEN — your soul rekindles in '+Math.ceil(p.reviveT)+'s', 4000);
  spawnParticles(p.x, p.y, '#c9a227', 26);
  G.effects.push({ type:'ring', x:p.x, y:p.y, radius:54, t:0, dur:.7, color:'#c9a227' });
  G.shake = 6;
  if (Net.mode) netSend({ t:'down', secs:Math.ceil(p.reviveT) });
}
function reviveBurst(x, y, authoritative){
  G.effects.push({ type:'nova', x:Math.round(x), y:Math.round(y), radius:240, t:0, dur:.7, color:'#ffd700' });
  spawnParticles(x, y, '#ffd700', 40);
  G.shake = 6;
  if (authoritative){
    for (const m of G.mobs){
      const d = dist(x,y,m.x,m.y);
      if (d < 240){
        const ang = Math.atan2(m.y-y, m.x-x);
        m.x = clamp(m.x + Math.cos(ang)*140, CV.wall+m.r, CV.w-CV.wall-m.r);
        m.y = clamp(m.y + Math.sin(ang)*140, CV.wall+m.r, CV.h-CV.wall-m.r);
        m.statuses.chill = 2; // slow the scattered pack while you regroup
      }
    }
  }
}
function revivePlayer(){
  const p = G.player;
  p.downed = false;
  p.hp = Math.max(1, Math.round(p.stats.hp*.6));
  p.invulnT = 1.5;
  addText(p.x, p.y-34, 'REVIVED!', '#ffd700', 16, true);
  banner('You rise again!', 2500);
  reviveBurst(p.x, p.y, Net.mode!=='guest');
  if (Net.mode==='host') netSend({ t:'up' });
  else if (Net.mode==='guest') netSend({ t:'revive' }); // host applies the knockback around our body
}
function tickDowned(dt){
  const p = G.player;
  if (!p || !p.downed) return;
  if (Net.mode && allyDownOrDead()){ playerDie(); return; } // both down: the run truly ends
  p.reviveT -= dt;
  if (R.chance(dt*10)) spawnParticles(p.x+R.f(-p.r,p.r), p.y+R.f(-4,4), '#ffd700', 1);
  if (p.reviveT <= 0) revivePlayer();
}

function playerDie(abandoned){
  const p = G.player;
  if (!p || !p.alive) return;
  p.alive = false;
  const body = p.body, soul = p.soul;
  body.dead = true;
  body.deepest = Math.max(body.deepest, G.deepest);
  body.soulId = null;
  SAVE.deaths++; SAVE.runs++;
  SAVE.gold += G.gold;
  const chance = soulSurvivalChance(soul);
  let msg;
  if (R.chance(chance)){
    soul.deaths++;
    msg = `Your soul “${soul.name}” tore itself free of the corpse and fled back to the surface.\nIt can be bound again — but its grip weakens. Next survival chance: ${Math.round(soulSurvivalChance(soul)*100)}%.`;
  } else {
    const i = SAVE.souls.indexOf(soul);
    if (i>=0) SAVE.souls.splice(i,1);
    msg = `Your soul “${soul.name}” was devoured by the dungeon.\nIt is gone. Forever.`;
  }
  saveGame();
  if (Net.mode==='host') netSend({ t:'dead', reason:'Your host has fallen. The dungeon claims another body.' });
  if (Net.mode==='guest') netSend({ t:'dead' });
  G.state = 'over';
  showEndScreen('death', abandoned ? 'RUN ABANDONED' : 'YOU DIED',
    `${body.archetype.name} (level ${p.level}, ${RARITIES[body.rarity].name}) perished at depth ${G.deepest}.\n\n${msg}\n\nBanked: ${G.gold} gold`);
}

function eliteDefeated(mob){
  if (Net.mode==='host') netSend({ t:'eliteboon' });
  showBoonChoice('elite');
}

function bossDefeated(){
  const p = G.player;
  const room = G.room;
  room.state = 'cleared'; room.cleared = true; room.clearedOnce = true;
  if (G.floor >= FLOORS.length){
    // last floor: the run is won
    SAVE.beaten = true;
    SAVE.gold += 1000; G.gold += 1000;
    saveGame();
    if (Net.mode==='host') netSend({ t:'victory' });
    if (Net.mode==='guest') netSend({ t:'dead', reason:bossOf().name+' is dust. Your host returns to the surface — follow them.' });
    G.state = 'over';
    const el = document.getElementById('endscreen');
    el.innerHTML = `<h1 class="victory">${bossOf().name} IS DUST</h1>
      <div class="sub">Ten floors of dark, and you walked out of all of them.\nThe dungeon will grow another. It always does.\n+1000 gold\n\n${p.body.archetype.name} reached level ${p.level}.</div>
      <div style="display:flex;gap:12px">
        <button id="btn-keep">Keep diving (endless)</button>
        <button id="btn-leave">Return to the surface</button>
      </div>`;
    el.classList.remove('hidden');
    document.getElementById('btn-keep').onclick = ()=>{
      el.classList.add('hidden'); G.state = 'playing';
    };
    document.getElementById('btn-leave').onclick = ()=>{
      el.classList.add('hidden');
      saveGame();
      backToHub();
    };
    return;
  }
  // mid-run boss: reward chest + a giant gate down to the next floor
  const gold = 300 + 300*G.floor;
  G.gold += gold;
  saveGame();
  room.bossChest = { x:480, y:320, opened:false };
  room.exitPortal = { x:480, y:160, used:false };
  banner(bossOf().name.replace('THE ','')+' is slain! A hoard chest and a colossal gate appear.');
  toast('+'+gold+'g — claim the chest, then take the gate down', 'good');
  G.effects.push({ type:'ring', x:480, y:160, radius:150, t:0, dur:1, color:'#7fd4a8' });
  // Boss Boon: every player chooses one — a spell boon or a soul passive
  if (Net.mode==='host') netSend({ t:'bossdead' });
  try { showBoonChoice(); }
  catch(e){ console.error('boon choice failed:', e); G.boonChoiceOpen = false; }  // never soft-lock the run
}

/* ------------------- Floors ------------------- */
function setFloorRooms(n){
  D.floorDicts = D.floorDicts || {};
  if (!D.floorDicts[n]) D.floorDicts[n] = {};
  D.rooms = D.floorDicts[n];
}
function beginFloorTransition(){
  const next = G.floor+1;
  if (next > FLOORS.length) return;
  if (Net.mode==='guest'){ netSend({ t:'exit' }); return; } // guests ask the host to descend everyone
  if (G.room.exitPortal) G.room.exitPortal.used = true;
  if (Net.mode==='host') netSend({ t:'floor', floor:next });
  enterFloor(next);
}
function enterFloor(n){
  G.floor = n;
  G.floorCleared = 0; G.bossPhase = null;
  G.floorRoll = rollDice(Math.min(n+1, 8)); // each floor deeper adds another D6, up to 8d6
  G.boss = pickBoss(n);        // every floor rolls its own champion
  if (Net.mode==='host') netSend({ t:'roll', n:G.floorRoll, b:G.boss.id });
  setFloorRooms(n);
  G.mobs=[]; G.projectiles=[]; G.fxProjectiles=[]; G.clouds=[]; G.effects=[]; G.texts=[]; G.particles=[]; G.drops=[]; G.decals=[];
  G.strikes=[]; G.walls=[]; G.orbits=[]; G.mines=[]; G.antimats=[]; // minions survive the descent if still alive
  closeInspect(); closePortalPrompt();
  // leaving a room closes the bazaar if it was somehow left open
  G.gateShopOpen = false;
  const gsEl = document.getElementById('gate-shop');
  if (gsEl) gsEl.classList.add('hidden');
  const room = enterRoom(0,0,G);
  G.room = room;
  spawnRoomMobs(room);
  G.player.x = 480; G.player.y = 480;
  G.deepest = 0;
  banner('FLOOR '+n+' — '+FLOORS[n-1].name);
  toast('🎲 The dice decree: '+G.floorRoll+' rooms before '+bossOf().name);
}

function backToHub(){
  G.state = 'hub';
  Net.lastStateAt = 0; Net.hostStaleT = 0; Net.hostLeftT = 0; Net.guestStale = false;
  if (G.player && G.player.alive){
    SAVE.gold += G.gold;
    SAVE.crateItems = SAVE.crateItems||[];
    saveGame();
  }
  document.getElementById('game').classList.add('hidden');
  document.getElementById('hub').classList.remove('hidden');
  document.getElementById('inventory').classList.add('hidden');
  document.getElementById('pause').classList.add('hidden');
  G.player = null;
  renderHub();
}

function endRun(){ backToHub(); }

/* ------------------- Room transitions ------------------- */
const DOOR_GAP = 55;
function checkTransitions(){
  const p = G.player, room = G.room;
  if (room.state==='fighting') return; // doors locked
  // the edge trigger scales with the body's radius: the wall clamp stops the
  // center at exactly p.r from the wall, so the zone must reach at least that far
  const edge = p.r + 2;
  if (room.doors.E && p.x > CV.w-CV.wall-edge && Math.abs(p.y-CV.h/2)<DOOR_GAP){ enterRoomWrap(room.x+1, room.y); p.x = CV.wall+26; p.y = CV.h/2; }
  else if (room.doors.W && p.x < CV.wall+edge && Math.abs(p.y-CV.h/2)<DOOR_GAP){ enterRoomWrap(room.x-1, room.y); p.x = CV.w-CV.wall-26; p.y = CV.h/2; }
  else if (room.doors.N && p.y < CV.wall+edge && Math.abs(p.x-CV.w/2)<DOOR_GAP){ enterRoomWrap(room.x, room.y-1); p.y = CV.h-CV.wall-26; p.x = CV.w/2; }
  else if (room.doors.S && p.y > CV.h-CV.wall-edge && Math.abs(p.x-CV.w/2)<DOOR_GAP){ enterRoomWrap(room.x, room.y+1); p.y = CV.wall+26; p.x = CV.w/2; }
}

/* A modal flag left set with no visible modal (a throw mid-build, a reload edge
   case) must not block re-opening it — heal the flag instead of honoring it. */
function healStuckModals(){
  if (G.boonChoiceOpen){
    const be = document.getElementById('boon-choice');
    if (!be || be.classList.contains('hidden')) G.boonChoiceOpen = false;
  }
  if (G.portalPromptOpen){
    const pe = document.getElementById('portal-prompt');
    if (!pe || pe.classList.contains('hidden')) G.portalPromptOpen = false;
  }
  if (G.boonPaused){
    const be = document.getElementById('boon-choice');
    if (!be || be.classList.contains('hidden')){
      G.boonPaused = false;
      if (G.state==='paused') G.state = 'playing';
    }
  }
  if (G.socketPaused){
    const se = document.getElementById('boon-dialog');
    if (!se || se.classList.contains('hidden')){
      G.socketPaused = false;
      if (G.state==='paused') G.state = 'playing';
    }
  }
}

/* scale the game screen to fill the viewport and render at that resolution */
function fitScreen(){
  const scr = document.getElementById('game'), cv = document.getElementById('canvas');
  const k = Math.max(.35, Math.min(3, Math.min(window.innerWidth/CV.w, window.innerHeight/CV.h)));
  CV.k = k;
  scr.style.transform = 'scale('+k+')';
  cv.width = Math.round(CV.w*k); cv.height = Math.round(CV.h*k);
}

/* ------------------- Input ------------------- */
function bindInput(){
  const canvas = document.getElementById('canvas');
  window.addEventListener('keydown', e=>{
    const k = e.key.toLowerCase();
    if (k==='tab'){ e.preventDefault(); if (G.state==='playing'||G.state==='paused') toggleInventory(); return; }
    if (k==='c'){ if (G.state==='playing'||G.state==='paused') toggleCharSheet(); return; }
    if (k==='b'){ if (G.state==='playing'||G.state==='paused') toggleBoonMenu(); return; }
    if (k==='i'){ if (G.state==='playing'||G.state==='paused') toggleBackpackBig(); return; }
    if (k==='escape'){ if (G.state==='playing') togglePause(); else if (G.state==='paused') togglePause(); return; }
    if (G.state!=='playing') return;
    G.keys[k] = true;
    if (k>='1' && k<='8') tryAction(G.player, +k-1);
    if (k==='q') usePotion('heal');
    if (k==='e') usePotion('mana');
    if (k===' ') e.preventDefault();
  });
  window.addEventListener('keyup', e=>{ G.keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener('mousemove', e=>{
    const rect = canvas.getBoundingClientRect();
    G.mouse.x = (e.clientX-rect.left)*(CV.w/rect.width);
    G.mouse.y = (e.clientY-rect.top)*(CV.h/rect.height);
    G.mouse.worldX = G.mouse.x; G.mouse.worldY = G.mouse.y;
  });
  canvas.addEventListener('mousedown', e=>{
    if (e.button!==0) return;
    G.mouse.down = true; // clicking always attacks
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX-rect.left)*(CV.w/rect.width), my = (e.clientY-rect.top)*(CV.h/rect.height);
    const hit = G.mobs.find(m => dist(mx,my,m.x,m.y) <= m.r+6);
    if (hit){
      if (G.inspected === hit) closeInspect();      // same enemy again: close
      else { G.inspected = hit; showInspect(hit); } // new enemy: show its stats
    }
    // clicking elsewhere: keep the panel open
  });
  window.addEventListener('mouseup', ()=>{ G.mouse.down = false; });
  canvas.addEventListener('contextmenu', e=>e.preventDefault());

  const hb = document.getElementById('hud-backpack');
  if (hb) hb.onclick = toggleBackpackBig;
  document.getElementById('btn-resume').onclick = togglePause;
  document.getElementById('btn-abandon').onclick = ()=>{
    document.getElementById('pause').classList.add('hidden');
    playerDie(true);
  };
}
function toggleInventory(){
  const inv = document.getElementById('inventory');
  inv.classList.toggle('hidden');
  if (!inv.classList.contains('hidden')) renderInventory();
}
function togglePause(){
  if (G.state==='playing'){
    G.state = 'paused';
    document.getElementById('pause').classList.remove('hidden');
  } else if (G.state==='paused'){
    G.state = 'playing';
    document.getElementById('pause').classList.add('hidden');
  }
}

/* ------------------- Main loop ------------------- */
let lastTs = 0;
function loop(ts){
  const dt = Math.min(0.05, (ts-lastTs)/1000 || 0);
  lastTs = ts;
  // the three subsystems below are deliberately isolated: an exception in one
  // must never take down the others. Most critically, the host's state stream
  // (netHostTick) has to keep publishing even when combat throws, the game is
  // paused on a modal, or rendering fails — the moment it stops, every guest
  // sees a frozen boss and the run looks dead.
  try {
    if (G.state==='playing' && G.player){
      G.time += dt;
      healStuckModals();
      if ((G.keys[' '] || G.mouse.down)) tryBasicAttack(G.player);
      if (Net.mode==='guest'){
        netGuestWatchdog();
        if (!Net.guestStale){
          updateCombatGuest(dt);
          guestCheckTransitions();
        }
      } else {
        updateCombat(dt);
        checkTransitions();
      }
    }
  } catch(e){
    // never let one bad frame kill the rAF loop — an uncaught throw here used
    // to freeze the whole game permanently
    console.error('loop error:', e);
  }
  try {
    if (G.state==='playing' && G.player){ updateHUD(); render(); }
  } catch(e){ console.error('render error:', e); }
  try {
    // heartbeat for the guests: runs while paused (boon choices, level-ups,
    // end screens) too — a paused host must not look like a dead host
    if (Net.mode==='host' && G.player && G.room) netHostTick();
  } catch(e){ console.error('netHostTick error:', e); }
  requestAnimationFrame(loop);
}
