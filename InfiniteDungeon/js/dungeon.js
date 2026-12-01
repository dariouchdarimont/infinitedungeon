/* ============================================================
   DUNGEON — infinite procedural room map
   Rooms keyed "x,y". Start at (0,0). The Dungeon Heart at (0,-60).
   ============================================================ */
'use strict';

const CENTER = { x:0, y:-60 };
const ROOM_SIZE = 640;         // interior px (canvas 960 wide -> walls each side)
const WALL = 42;

const RoomType = {
  START:'start', COMBAT:'combat', ELITE:'elite', TREASURE:'treasure',
  REST:'rest', SHRINE:'shrine', BOSS:'boss', PORTAL:'portal', GATE:'gate', FORTUNE:'fortune',
};
const ROOM_LABEL = {
  start:'The Threshold', combat:'Haunted Chamber', elite:'Guarded Vault',
  treasure:'Forgotten Cache', rest:'Rest Sanctuary', shrine:'Whispering Shrine', boss:'THE HEART OF THE DUNGEON',
  portal:'The Wandering Gate', gate:'THE GATE OF THE BOSS', fortune:'The Devil\'s Roue de la Fortuna',
};

const D = {
  rooms: {},           // "x,y" -> room object
  current: null,       // current room key
};

const key = (x,y) => x+','+y;
const roomDepth = (x,y) => Math.round(Math.hypot(x - CENTER.x, y - CENTER.y) - Math.hypot(0 - CENTER.x, 0 - CENTER.y));
const DIRS = { N:[0,-1], S:[0,1], E:[1,0], W:[-1,0] };
const dirName = (dx,dy) => dx===0 ? (dy<0?'north':'south') : (dx<0?'west':'east');

function getRoom(x,y){
  const k = key(x,y);
  if (D.rooms[k]) return D.rooms[k];
  const room = genRoom(x,y);
  D.rooms[k] = room;
  return room;
}

function genRoom(x,y){
  const depth = roomDepth(x,y);
  const isCenter = (x===CENTER.x && y===CENTER.y);
  const isStart = (x===0 && y===0);
  // rooms adjacent to the boss heart are its GATE: no enemies, a shop and a huge boss door
  const gateDir = Object.entries(DIRS).find(([d,[dx,dy]]) => x+dx===CENTER.x && y+dy===CENTER.y);
  const isGate = !isStart && !isCenter && !!gateDir;
  let type;
  if (isStart) type = RoomType.START;
  else if (isCenter) type = RoomType.BOSS;
  else if (isGate) type = RoomType.GATE;
  else {
    type = R.weighted([
      [RoomType.COMBAT, 70],
      [RoomType.TREASURE, 8],
      [RoomType.ELITE, depth>4 ? 11 : 0],
      [RoomType.REST, 3],
      [RoomType.SHRINE, 5],
      [RoomType.FORTUNE, 2.5],              // the Devil's wheel — rare, risky
      [RoomType.PORTAL, depth>2 ? 3 : 0],   // rare gate room, only deeper in
    ]);
  }
  const room = {
    key: key(x,y), x, y, depth, type,
    visited:false, cleared: type===RoomType.START || type===RoomType.REST || type===RoomType.TREASURE || type===RoomType.SHRINE || type===RoomType.PORTAL || type===RoomType.GATE || type===RoomType.FORTUNE,
    state:'idle',            // idle | fighting | cleared
    mobs:[], clearedOnce:false,
    hint: null,
    doors: doorMask(x,y, isGate ? gateDir[0] : null),
    seed: Math.random(),
  };
  return room;
}

// Door mask: mostly open, ~12% walls for maze feel (never wall off the way back).
// Gate rooms: the door toward the boss heart is ALWAYS open.
function doorMask(x,y, forceOpen){
  const m = { N:true, S:true, E:true, W:true };
  if (x===0 && y===0) return m; // start room: fully open
  for (const d of ['N','S','E','W']){
    if (forceOpen && d===forceOpen) continue;
    // keep at least one door back toward start/center axis
    if (R.chance(.12)){
      // never block movement toward the center line
      if (d==='N' && y>0) continue;
      if (d==='S' && y<0) continue;
      if (d==='E' && x<0) continue;
      if (d==='W' && x>0) continue;
      m[d] = false;
    }
  }
  return m;
}

function mobPoolFor(depth){
  // boss adds: enemies near the current difficulty tier, drawn from 1-2 themes
  const tier = diffTierFor(G.diffScore);
  const themes = pickThemes(tier, R.i(1,2));
  const ids = MOBS.filter(m => themes.includes(m.theme) && Math.abs(m.diff-tier)<=1
    && (!ROLE_MAX_TIER[m.role] || m.diff <= ROLE_MAX_TIER[m.role])).map(m=>m.id);
  return ids.length ? ids : MOBS.filter(m=>Math.abs(m.diff-tier)<=1).map(m=>m.id);
}

/* how many seconds until the next wave floods in: shorter as difficulty rises,
   with a random variance so the pace never becomes a metronome */
function waveIntervalFor(room){
  const tier = room.tier || 0;
  return clamp(15 - tier*1.1, 7, 15) * R.f(0.85, 1.2);
}

function buildRoomContent(room){
  room.spawnQueue = [];
  if (room.type===RoomType.COMBAT || room.type===RoomType.ELITE){
    // The first rooms of the first floor are noticeably gentler
    const gentle = G.floor===1 && room.depth < 3;
    // the room's enemy tier comes straight from the difficulty score
    const tier = gentle ? Math.min(1, diffTierFor(G.diffScore)) : diffTierFor(G.diffScore);
    room.tier = tier;
    // rooms draw 1-3 thematic categories and field enemies from those themes
    const nThemes = gentle ? 1 : (R.chance(.3) ? 3 : (R.chance(.55) ? 2 : 1));
    const themes = (gentle || tier < 1) ? [MOB_THEMES[0]] : pickThemes(tier, nThemes);
    room.themeKeys = themes.map(t=>t.id);
    room.packName = themes.map(t=>t.name).join(' · ');
    // budget: the room spends the run's total difficulty score; elite rooms
    // multiply it. Each enemy costs by role, pricier at high tiers.
    let budget = Math.max(3, Math.round(G.diffScore||0));
    if (room.type===RoomType.ELITE) budget = Math.round(budget*ELITE_BUDGET_MULT);
    if (gentle) budget = Math.min(budget, 6);
    const lo = tier < 1 ? 0 : Math.max(1, tier-1), hi = tier + (R.chance(.25)?1:0);
    // roster: themed designs in the tier window, small roles retired by tier;
    // if a theme has nothing eligible, widen to all themes before giving up
    const capOk = m => !ROLE_MAX_TIER[m.role] || m.diff <= ROLE_MAX_TIER[m.role];
    let roster = MOBS.filter(m => room.themeKeys.includes(m.theme) && m.diff>=lo && m.diff<=hi && capOk(m));
    if (!roster.length) roster = MOBS.filter(m => m.diff>=lo && m.diff<=hi && capOk(m));
    if (!roster.length) roster = MOBS.filter(m => m.diff>=lo && m.diff<=hi);
    roster.sort((a,b)=>mobCost(a)-mobCost(b));
    // taste: the room randomly fields a horde of small fry, a few big monsters,
    // or a mix of the two — always spending up to the budget
    const strat = R.pick(['horde','big','mixed']);
    const chosen = [];
    let spend = 0, guard = 0;
    const countOf = c => chosen.filter(x=>x===c).length;
    while (spend < budget && guard++ < budget*4+100){
      const remaining = budget - spend;
      let pool;
      if (strat==='horde') pool = roster.slice(0, Math.max(1, Math.ceil(roster.length/2)));
      else if (strat==='big') pool = roster.slice(Math.floor(roster.length/2));
      else pool = roster;
      const fits = pool.filter(m=>mobCost(m) <= remaining);
      if (!fits.length) break;
      let pick = fits[Math.floor(R.f(0,fits.length))];
      // variety: repeat a design only when alternatives are exhausted (hordes loosen this)
      const cap = strat==='horde' ? 6 : 3;
      if (countOf(pick) >= cap){
        const alt = fits.find(m=>countOf(m) < cap);
        if (alt) pick = alt; // else repeat the pick: the budget must be spent
      }
      chosen.push(pick);
      spend += mobCost(pick);
    }
    if (!chosen.length) chosen.push(roster[0] || MOBS_BY_ID[MOBS[0].id]);
    // waves: the roster is split into waves; the next one arrives on a
    // difficulty-scaled timer (or early if the room is cleared first).
    // Waves take BIG bites: hard-capped at ~3-4 pushes per room so rich
    // rosters fatten each wave instead of trickling in as 6-7 mini-waves.
    const marked = chosen.map((md,i)=>({ def:md,
      elite: room.type===RoomType.ELITE && !gentle && (i===chosen.length-1 || R.chance(.3)) }));
    const maxWaves = room.type===RoomType.ELITE ? 3 : 4;
    const waveSize = Math.max(Math.max(2, Math.round(G.floor*3.5)), Math.ceil(marked.length/maxWaves));
    room.waveTotal = Math.ceil(marked.length/waveSize);
    room.waveNum = 1;
    room.nextWaveT = waveIntervalFor(room);
    room.pendingWaves = [];
    for (let i=waveSize;i<marked.length;i+=waveSize) room.pendingWaves.push(marked.slice(i,i+waveSize));
    marked.slice(0, waveSize).forEach(s=>room.spawnQueue.push(s));
  } else if (room.type===RoomType.TREASURE){
    room.chest = { x:480, y:320, opened:false };
  } else if (room.type===RoomType.REST){
    room.fountain = { x:480, y:320, used:false };
  } else if (room.type===RoomType.SHRINE){
    room.shrine = { x:480, y:320, used:false };
    const dirs = ['north','south','east','west'].filter(d=>room.doors[{north:'N',south:'S',east:'E',west:'W'}[d]]);
    room.hint = R.pick(dirs);
  } else if (room.type===RoomType.PORTAL){
    room.portal = { x:480, y:320, used:false };
  } else if (room.type===RoomType.FORTUNE){
    room.fortune = { x:480, y:320, used:false };
  } else if (room.type===RoomType.BOSS){
    // the dice decide how many rooms must fall before the heart can be challenged
    if ((G.floorCleared||0) < (G.floorRoll||0)){
      room.sealed = true;
      room.spawnQueue = [];
    } else {
      room.spawnQueue = [{ def:'BOSS' }];
    }
  } else if (room.type===RoomType.GATE){
    room.gateShop = { x:480, y:360 };
  }
  room.state = room.spawnQueue.length ? 'fighting' : 'cleared';
  room.clearedOnce = room.state==='cleared';
}

/* ------------------- Room dressing (deterministic from seed) -------------------
   Obstacles (collide), traps (host-authoritative damage) and decor (visual) are
   generated from the room's seed, so host and guest see identical layouts with
   no extra network traffic. */
function mulberry32(a){
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a>>>15), 1 | a);
    t = (t + Math.imul(t ^ (t>>>7), 61 | t)) ^ t;
    return ((t ^ (t>>>14)) >>> 0) / 4294967296;
  };
}

/* set-piece props each room type scatters around (visual only, drawn as decor) */
const PROPS_BY_TYPE = {
  start:   ['crate','plant'],
  combat:  ['barrel','crate','weapon_rack','skull_pile'],
  elite:   ['brazier','banner','gem_pile','barrel'],
  treasure:['coinpile','gem_pile','urn_tall'],
  rest:    ['bench','lantern','plant','candle'],
  shrine:  ['candle','censer','plant'],
  boss:    ['brazier','skull_pile','chains'],
  portal:  ['gem_pile','candle','obelisk'],
  gate:    ['crate','barrel','lantern'],
  fortune: ['candle','urn_tall'],
};

function roomDressing(room){
  if (room.dressing) return room.dressing;
  const rng = mulberry32((Math.floor(room.seed*1e9) ^ (room.x*73856093) ^ (room.y*19349663)) >>> 0);
  const ri = (a,b)=>a+Math.floor(rng()*(b-a+1));
  const obstacles=[], traps=[], decor=[];

  // door lanes (center strips in front of each open door) and the feature center must stay clear
  const lanes = [];
  if (room.doors.N) lanes.push({x:480,y:CV.wall+70, w:150, h:150});
  if (room.doors.S) lanes.push({x:480,y:CV.h-CV.wall-70, w:150, h:150});
  if (room.doors.W) lanes.push({x:CV.wall+70,y:320, w:150, h:150});
  if (room.doors.E) lanes.push({x:CV.w-CV.wall-70,y:320, w:150, h:150});
  const freeSpot = (r)=>{
    for (let tries=0; tries<40; tries++){
      const x = ri(CV.wall+80, CV.w-CV.wall-80), y = ri(CV.wall+80, CV.h-CV.wall-80);
      if (Math.hypot(x-480, y-320) < 105+r) continue;                 // feature area (chest/gate/…)
      if (lanes.some(l => x>l.x-l.w/2-r && x<l.x+l.w/2+r && y>l.y-l.h/2-r && y<l.y+l.h/2+r)) continue;
      if (obstacles.some(o => Math.hypot(x-o.x,y-o.y) < o.r+r+26)) continue;
      return { x, y };
    }
    return null;
  };

  const isCombat = room.type===RoomType.COMBAT || room.type===RoomType.ELITE;
  const fl = FLOORS[G.floor-1] || FLOORS[0];
  const nObs = room.type===RoomType.BOSS ? (rng()<.5?1:0)
    : room.type===RoomType.COMBAT ? ri(1,3)
    : room.type===RoomType.ELITE ? ri(2,3)
    : (rng()<.35 ? 1 : 0);
  for (let i=0;i<nObs;i++){
    const spot = freeSpot(ri(12,20)); if (!spot) break;
    const kind = rng()<.6 ? 'circle' : 'rect';
    if (kind==='circle'){
      const flavor = fl.circles[ri(0, fl.circles.length-1)];
      obstacles.push({ shape:'circle', x:spot.x, y:spot.y, r:ri(13,20), flavor });
    } else {
      const horiz = rng()<.5;
      obstacles.push({ shape:'rect', x:spot.x, y:spot.y, w:horiz?ri(60,100):ri(18,24), h:horiz?ri(18,24):ri(60,100), flavor:'wall' });
    }
  }

  // traps only where the fighting happens
  if (room.type===RoomType.COMBAT) { const n=ri(1,2); for(let i=0;i<n;i++) makeTrap(); }
  else if (room.type===RoomType.ELITE) { makeTrap(); makeTrap(); }
  function makeTrap(){
    const spot = freeSpot(24); if (!spot) return;
    const type = ['spike','vent','pool'][ri(0,2)];
    traps.push({ type, x:spot.x, y:spot.y,
      offset:rng()*4, period: type==='pool' ? 0 : (type==='spike' ? 3.2 : 4.2) });
  }

  // decor: visual only, may sit anywhere sane (kinds themed per floor)
  const nDecor = room.type===RoomType.BOSS ? ri(2,4) : ri(4,9);
  for (let i=0;i<nDecor;i++){
    const x = ri(CV.wall+30, CV.w-CV.wall-30), y = ri(CV.wall+30, CV.h-CV.wall-30);
    if (Math.hypot(x-480,y-320) < 70) continue;
    decor.push({ x, y, kind: fl.decor[ri(0, fl.decor.length-1)], s:.7+rng()*.7, rot:rng()*6.28 });
  }

  // set-piece props: a few larger objects flavored by the room's type, so each
  // kind of room reads differently the moment you step in
  const propKinds = PROPS_BY_TYPE[room.type];
  if (propKinds){
    const nProps = room.type===RoomType.BOSS ? ri(2,3) : ri(1,3);
    for (let i=0;i<nProps;i++){
      const spot = freeSpot(18);
      if (!spot) break;
      decor.push({ x:spot.x, y:spot.y, kind: propKinds[ri(0, propKinds.length-1)], s:.9+rng()*.4, rot:(rng()-.5)*.5 });
    }
  }

  room.dressing = { obstacles, traps, decor };
  return room.dressing;
}

// trap phase helpers — pure functions of run time so both clients render the same beat
function trapActive(t, time){   // damaging window
  if (t.type==='pool') return true;
  const ph = (time + t.offset) % t.period;
  return t.type==='spike' ? ph > t.period-0.8 : ph > t.period-0.9;
}
function trapWarning(t, time){  // pre-damage tell
  if (t.type==='pool') return false;
  const ph = (time + t.offset) % t.period;
  return ph > t.period-1.5 && !trapActive(t, time);
}
function trapHazardDist(t, x, y){ // distance from a point to the trap's damage zone
  if (t.type==='pool') return Math.hypot(x-t.x, y-t.y) - 42;
  return Math.hypot(x-t.x, y-t.y) - 26;
}

function enterRoom(x,y,game){
  const room = getRoom(x,y);
  const prevKey = D.current;   // the room we just came from (gate detection)
  D.current = room.key;
  const wasNew = !room.visited;
  if (!room.visited){
    room.visited = true;
    SAVE.stats_roomcount = (SAVE.stats_roomcount||0)+1;
    G.roomsVisited = (G.roomsVisited||0)+1; // every new room raises the dungeon's difficulty
    // difficulty SCORE: a plain number that grows every uncovered room, faster
    // on deeper floors (guests inherit it from the host's state sync)
    if (typeof Net === 'undefined' || Net.mode !== 'guest'){
      const gain = rollDiffGain(G.floor);
      G.diffScore = (G.diffScore||0) + gain;
      room.diffGain = gain;
    }
  }
  // SEQUENTIAL BOSS FLOW: when the dice quota of cleared rooms is met, the next
  // fresh room becomes the GATE bazaar (one huge themed door), and the fresh
  // room beyond the gate is the boss lair itself.
  const quotaMet = (G.floorRoll||0) > 0 && (G.floorCleared||0) >= G.floorRoll;
  if (quotaMet && !G.bossPhase){
    if (room.type===RoomType.GATE) G.bossPhase = 'gate';
    else if (room.type===RoomType.BOSS) G.bossPhase = 'boss';
    else if (wasNew && room.type!==RoomType.START){
      // convert this fresh room into the gate: no enemies, the bazaar, the huge door
      room.type = RoomType.GATE;
      room.cleared = true; room.clearedOnce = true; room.state = 'cleared';
      room.spawnQueue = []; room.sealed = false; room.packName = null;
      room.gateShop = { x:480, y:360 };
      room.chest = null; room.shrine = null; room.fountain = null; room.fortune = null; room.portal = null;
      G.bossPhase = 'gate';
    }
  } else if (G.bossPhase==='gate' && room.type!==RoomType.GATE && room.type!==RoomType.BOSS){
    // beyond the gate lies only the boss: the room entered through the huge
    // gate door becomes the lair — visited or not (it is rebuilt fresh).
    // Fallback: any other fresh room also triggers, so the flow can't stall.
    const prevRoom = prevKey && D.rooms[prevKey];
    if ((prevRoom && prevRoom.type===RoomType.GATE) || wasNew){
      room.type = RoomType.BOSS;
      room.cleared = false; room.clearedOnce = false; room.spawnQueue = [];
      room.gateShop = null; room.packName = null; room.sealed = false;
      room.chest = null; room.shrine = null; room.fountain = null; room.fortune = null; room.portal = null;
      G.bossPhase = 'boss';
    }
  }
  // the sealed boss heart (map center) wakes once the dice quota of cleared rooms is met
  if (room.type===RoomType.BOSS && room.sealed && (G.floorCleared||0) >= (G.floorRoll||0)){
    room.sealed = false; room.clearedOnce = false; room.state = 'idle';
  }
  if (!room.clearedOnce){
    buildRoomContent(room); // fresh spawn if needed
  }
  return room;
}

/* ------------------- Minimap ------------------- */
function drawMinimap(ctx, curRoom){
  const c = document.getElementById('minimap');
  const m = c.getContext('2d');
  m.clearRect(0,0,190,190);
  const cell = 13, cx = 95, cy = 95;
  const ox = curRoom ? curRoom.x : 0, oy = curRoom ? curRoom.y : 0; // minimap centered on current room
  for (const k in D.rooms){
    const r = D.rooms[k];
    if (!r.visited && !isNeighborVisited(r)) continue;
    if (Math.abs(r.x-ox)>7 || Math.abs(r.y-oy)>7) continue;
    const px = cx + (r.x-ox)*cell - cell/2, py = cy + (r.y-oy)*cell - cell/2;
    m.fillStyle = r===curRoom ? '#c9a227' : r.cleared ? '#2a4a2a' : '#6b3a3a';
    if (r.type===RoomType.BOSS) m.fillStyle = '#c33';
    if (r.type===RoomType.GATE) m.fillStyle = '#c9a227';
    if (r.type===RoomType.FORTUNE) m.fillStyle = '#b33a8a';
    if (r.type===RoomType.REST) m.fillStyle = '#3a7a5a';
    if (r.type===RoomType.TREASURE) m.fillStyle = '#8a7a2a';
    if (r.type===RoomType.PORTAL) m.fillStyle = '#8a4ad8';
    m.fillRect(px, py, cell-2, cell-2);
  }
  function isNeighborVisited(r){
    return Object.values(DIRS).some(([dx,dy]) => D.rooms[key(r.x+dx,r.y+dy)]?.visited);
  }
  // player marker
  if (curRoom){
    const px = cx - cell/2, py = cy - cell/2;
    m.strokeStyle = '#fff'; m.strokeRect(px-1, py-1, cell, cell);
  }
  // compass toward center
  if (SAVE.hasCompass && curRoom){
    const ang = Math.atan2(CENTER.y - curRoom.y, CENTER.x - curRoom.x);
    m.save(); m.translate(172,172); m.rotate(ang);
    m.fillStyle = '#c9a227'; m.beginPath(); m.moveTo(7,0); m.lineTo(-4,-4); m.lineTo(-4,4); m.fill();
    m.restore();
  }
}
