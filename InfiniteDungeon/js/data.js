/* ============================================================
   DATA — rarities, spells, bodies (54), mobs, items, souls
   ============================================================ */
'use strict';

/* ------------------- Rarities ------------------- */
const RARITIES = [
  { name:'lame',           color:'#6b6b6b', mult:0.55, weight:24 },
  { name:'Ok',             color:'#8f8f6b', mult:0.75, weight:22 },
  { name:'nearly good',    color:'#5fa860', mult:0.95, weight:17 },
  { name:'not bad',        color:'#4fa0b8', mult:1.15, weight:12 },
  { name:'cool',           color:'#4a72d8', mult:1.4,  weight:8.5 },
  { name:'amazing',        color:'#9a4ad8', mult:1.7,  weight:5 },
  { name:'crazy',          color:'#d84ab8', mult:2.1,  weight:3 },
  { name:'MOTHERFUCKER',   color:'#e8781e', mult:2.6,  weight:1.8 },
  { name:'GODLY!!',        color:'#ffd700', mult:3.4,  weight:1  },
];
const rollRarity = (bias=0) => R.weighted(RARITIES.map((r,i)=>[i, r.weight * (bias>0 ? 1+bias*i*0.35 : 1)]));
/* rarity odds (bias 0) in percent — shown in the gacha tab */
const RARITY_ODDS = (()=>{ const tot = RARITIES.reduce((s,r)=>s+r.weight,0); return RARITIES.map(r=>Math.round(r.weight/tot*1000)/10); })();

/* gacha pulls use their OWN weight table (mob rarity still uses RARITIES weights):
   lame gets the biggest boost, nearly good and not bad are up too, and everything
   above not bad is noticeably harder. The premium/mythic boxes add a hard
   guaranteed-GODLY chance on top (gachaRarity). */
const GACHA_WEIGHTS = [40, 22, 24, 18, 5, 2.6, 1.4, 0.7, 0.35];
/* mythic-box table: no lame/Ok/nearly good at all, a trickle of not bad,
   low cool, middle amazing, high crazy, very high MOTHERFUCKER — and GODLY
   comes solely from the box's hard 10% guaranteed pull */
const MYTHIC_GACHA_WEIGHTS = [0, 0, 0, 2, 7, 21, 30, 40, 0];
function gachaRarity(bias, godChance, weights){
  if (godChance && R.chance(godChance)) return 8; // guaranteed GODLY!! pull
  const W = weights || GACHA_WEIGHTS;
  return R.weighted(RARITIES.map((r,i)=>[i, W[i] * (bias>0 ? 1+bias*i*0.35 : 1)]));
}

/* enemy rarity: deeper rooms, luck and uncovered rooms tilt the roll; rare mobs hit harder and loot better */
function rollMobRarity(depth, luck, rooms){
  // tuned DOWN: rare bloodlines should be genuinely uncommon — depth, luck and
  // exploration still push the roll, but at a much gentler slope than before
  const d = Math.max(0, depth||0);
  let rar = rollRarity(0.05 + d*0.028 + (luck||0)*0.05 + (rooms||0)*0.007);
  // rare gate: every bloodline 'cool' or better must pass an extra roll, so truly
  // rare enemies stay rare (elite spawns re-floor their rarity afterwards, and
  // deeper floors pass the gate a bit more easily)
  while (rar >= 4 && !R.chance(0.35 + Math.min(0.2, d*0.02))) rar--;
  return rar;
}

/* ------------------- Spells -------------------
   kind: melee | projectile | nova | cloud | heal | buff | dash | blink | summon | drain
   scale: force | intelligence                                  */
const SPELLS = {};
function S(def){ SPELLS[def.id] = def; }

S({ id:'slash',       name:'Slash',        kind:'melee', cd:0.55, cost:{endurance:4},  dmg:8,  scale:'force',         arc:1.9, reach:74, color:'#e8e3d0', desc:'A melee sweep that strikes every enemy in a 74px arc for 8 base damage.' });
S({ id:'cleave',      name:'Cleave',       kind:'melee', cd:0.9,  cost:{endurance:9},  dmg:16, scale:'force',         arc:3.1, reach:86, color:'#ff9c4a', desc:'A melee sweep that strikes every enemy in a 86px arc for 16 base damage.' });
S({ id:'stab',        name:'Stab',         kind:'melee', cd:0.3,  cost:{endurance:3},  dmg:6,  scale:'force',         arc:1.1, reach:66, color:'#cfd8e8', critBonus:15, desc:'A melee sweep that strikes every enemy in a 66px arc for 6 base damage. +15% crit chance.' });
S({ id:'whirlwind',   name:'Whirlwind',    kind:'melee', cd:1.2,  cost:{endurance:14}, dmg:20, scale:'force',         arc:6.4, reach:96, color:'#9adcff', desc:'A melee sweep that strikes every enemy in a 96px arc for 20 base damage.' });
S({ id:'shieldbash',  name:'Shield Bash',  kind:'melee', cd:1.4,  cost:{endurance:10}, dmg:10, scale:'force',         arc:1.5, reach:70, color:'#8fb0c8', stun:0.9, desc:'A melee sweep that strikes every enemy in a 70px arc for 10 base damage. Stuns 0.9s.' });
S({ id:'execution',   name:'Execution',    kind:'melee', cd:2.2,  cost:{endurance:16}, dmg:34, scale:'force',         arc:1.3, reach:80, color:'#ff3355', execBonus:1, crit:true, desc:'A melee sweep that strikes every enemy in a 80px arc for 34 base damage.' });
S({ id:'bladestorm',  name:'Blade Storm',  kind:'cloud', cd:3.5,  cost:{mana:22},      dmg:12, scale:'force',         radius:110, ticks:6, duration:2.2, color:'#9adcff', desc:'A zone at the cursor: 6 pulses of 12 base damage over 2.2s.' });
S({ id:'charge',      name:'Charge',       kind:'dash',  cd:2.0,  cost:{endurance:12}, dmg:14, scale:'force',         color:'#ff9c4a', dashDist:260, desc:'Dashes 260px forward. Hits enemies you pass for 14 base.' });

S({ id:'fireball',    name:'Fireball',     kind:'projectile', cd:0.7, cost:{mana:9},  dmg:14, scale:'intelligence', speed:340, size:9, color:'#ff7031', burn:3, desc:'Fires a projectile for 14 base damage. Applies burn stacks.' });
S({ id:'iceshard',    name:'Ice Shard',    kind:'projectile', cd:0.6, cost:{mana:8},  dmg:10, scale:'intelligence', speed:380, size:7, color:'#7ad8ff', chill:1.4, desc:'Fires a projectile for 10 base damage. Applies chill 1.4s.' });
S({ id:'poisonbolt',  name:'Poison Bolt',  kind:'projectile', cd:0.8, cost:{mana:10}, dmg:7,  scale:'intelligence', speed:300, size:8, color:'#7fc832', dot:5, dotDur:4, desc:'Fires a projectile for 7 base damage. Applies poison stacks.' });
S({ id:'shadowbolt',  name:'Shadow Bolt',  kind:'projectile', cd:0.75,cost:{mana:11}, dmg:13, scale:'intelligence', speed:360, size:9, color:'#a05ad8', desc:'Fires a projectile for 13 base damage.' });
S({ id:'voidlance',   name:'Void Lance',   kind:'projectile', cd:1.6, cost:{mana:20}, dmg:30, scale:'intelligence', speed:520, size:12, pierce:3, trail:true, rar:5, color:'#d84aff', crit:true, desc:'Fires a fast projectile for 30 base damage. Pierces 3 enemies. Guaranteed critical hits.' });
S({ id:'lightning',   name:'Lightning',    kind:'projectile', cd:0.9, cost:{mana:13}, dmg:17, scale:'intelligence', speed:700, size:6, color:'#ffe95a', pierce:2, desc:'Fires a projectile for 17 base damage. Pierces 2 enemies.' });
S({ id:'arcanemissile',name:'Arcane Missiles',kind:'projectile',cd:1.1,cost:{mana:14}, dmg:7, scale:'intelligence', speed:400, size:6, color:'#c878ff', count:3, spread:0.35, desc:'Fires 3 projectiles (7 base each) in a spread.' });
S({ id:'rockthrow',   name:'Rock Throw',   kind:'projectile', cd:1.0, cost:{mana:9},  dmg:16, scale:'force',        speed:320, size:11, color:'#a08a68', stun:0.5, desc:'Fires a projectile for 16 base damage. Applies stun 0.5s.' });
S({ id:'bullet',      name:'Quick Shot',   kind:'projectile', cd:0.35,cost:{mana:3},  dmg:7,  scale:'force',        speed:520, size:5, color:'#ffe9b0', crit:true, desc:'Fires a projectile for 7 base damage. Guaranteed critical hits.' });
S({ id:'powerbolt',   name:'Power Bolt',   kind:'projectile', cd:0.8, cost:{mana:10}, dmg:13, scale:'intelligence', speed:380, size:9, color:'#ffd75a', desc:'Fires a projectile for 13 base damage.' });
S({ id:'venomspit',   name:'Venom Spit',   kind:'projectile', cd:0.7, cost:{mana:8},  dmg:6,  scale:'intelligence', speed:330, size:8, color:'#8fd832', dot:7, dotDur:3, desc:'Fires a projectile for 6 base damage. Applies poison stacks.' });
S({ id:'holybolt',    name:'Holy Bolt',    kind:'projectile', cd:0.6, cost:{mana:8},  dmg:11, scale:'intelligence', speed:420, size:8, color:'#fff2b0', desc:'Fires a projectile for 11 base damage.' });
S({ id:'meteor',      name:'Meteor',       kind:'cloud', cd:5,    cost:{mana:34},      dmg:45, scale:'intelligence', radius:130, ticks:1, duration:0.7, delay:0.8, boom:8, trail:true, rar:6, color:'#ff5020', desc:'A zone at the cursor: 1 pulse of 45 base damage over 0.7s. Ends in a shockwave.' });
S({ id:'arrowrain',   name:'Arrow Rain',   kind:'cloud', cd:3,    cost:{mana:20},      dmg:9,  scale:'force',        radius:100, ticks:5, duration:1.8, color:'#d8c88f', desc:'A zone at the cursor: 5 pulses of 9 base damage over 1.8s.' });
S({ id:'plaguecloud', name:'Plague Cloud', kind:'cloud', cd:4,    cost:{mana:24},      dmg:6,  scale:'intelligence', radius:120, ticks:8, duration:3.2, color:'#7fc832', dot:4, dotDur:2, desc:'A zone at the cursor: 8 pulses of 6 base damage over 3.2s. Applies poison stacks.' });

S({ id:'frostnova',   name:'Frost Nova',   kind:'nova', cd:3.2, cost:{mana:22}, dmg:18, scale:'intelligence', radius:150, chill:2.2, color:'#7ad8ff', desc:'Detonates around you: 18 base damage in a 150px radius. Applies chill 2.3s.' });
S({ id:'firenova',    name:'Flame Ring',   kind:'nova', cd:3.6, cost:{mana:26}, dmg:26, scale:'intelligence', radius:160, burn:4, color:'#ff7031', desc:'Detonates around you: 26 base damage in a 160px radius. Applies burn stacks.' });
S({ id:'holyburst',   name:'Holy Burst',   kind:'nova', cd:3.0, cost:{mana:20}, dmg:20, scale:'intelligence', radius:150, color:'#fff2b0', desc:'Detonates around you: 20 base damage in a 150px radius.' });
S({ id:'shockwave',   name:'Shockwave',    kind:'nova', cd:3.4, cost:{endurance:18}, dmg:24, scale:'force', radius:160, stun:0.7, color:'#c8b088', desc:'Detonates around you: 24 base damage in a 160px radius. Applies stun 0.9s.' });
S({ id:'wail',        name:'Dread Wail',   kind:'nova', cd:3.8, cost:{mana:22}, dmg:12, scale:'intelligence', radius:170, fear:2.5, color:'#a05ad8', desc:'Detonates around you: 12 base damage in a 170px radius. Applies fear 2.5s.' });

S({ id:'heal',        name:'Heal',         kind:'heal', cd:3.0, cost:{mana:16}, heal:330, scale:'intelligence', color:'#6fe86f', desc:'Restores 330 HP instantly.' });
S({ id:'greaterheal', name:'Greater Heal', kind:'heal', cd:5.0, cost:{mana:32}, heal:770, scale:'intelligence', color:'#6fe86f', desc:'Restores 770 HP instantly.' });
S({ id:'regen',       name:'Regeneration', kind:'heal', cd:6.0, cost:{mana:20}, heal:66,  scale:'intelligence', hot:8, hotDur:8, color:'#a8f0a8', desc:'Restores 66 HP instantly, then 8/s for 8s.' });
S({ id:'pray',        name:'Prayer',       kind:'heal', cd:4.5, cost:{mana:24}, heal:440, scale:'intelligence', color:'#fff2b0', buff:'blessing', buffDur:6, desc:'Restores 440 HP instantly. Grants Blessing for 6s.' });
S({ id:'lifedrain',   name:'Life Drain',   kind:'drain',cd:1.4, cost:{mana:12}, dmg:12, scale:'intelligence', speed:260, size:10, color:'#c03090', leech:0.8, desc:'Fires a draining bolt for 12 base that heals you for 80% of the damage dealt.' });
S({ id:'vampiretouch',name:'Vampiric Touch',kind:'melee',cd:1.0, cost:{mana:10}, dmg:16, scale:'intelligence', arc:1.6, reach:70, color:'#c03090', leech:0.6, desc:'A melee sweep that strikes every enemy in a 70px arc for 16 base damage.' });

S({ id:'rage',        name:'Rage',         kind:'buff', cd:8, cost:{endurance:12}, buff:'rage',    dur:8, amount:0.45, color:'#ff5533', desc:'Grants Rage: +45% force for 8s.' });
S({ id:'blessing',    name:'Blessing',     kind:'buff', cd:8, cost:{mana:18},      buff:'blessing',dur:10, amount:0.4, color:'#ffe95a', desc:'Grants Blessing: +40% armor and magic armor for 10s.' });
S({ id:'haste',       name:'Haste',        kind:'buff', cd:8, cost:{mana:16},      buff:'haste',   dur:6, amount:0.5,  color:'#7ad8ff', desc:'Grants Haste: +50% movement speed for 6s.' });
S({ id:'stoneskin',   name:'Stoneskin',    kind:'buff', cd:9, cost:{mana:20},      buff:'stoneskin',dur:8, amount:0.5, color:'#c8b088', desc:'Grants Stoneskin: +50% armor for 8s.' });
S({ id:'warcry',      name:'War Cry',      kind:'buff', cd:9, cost:{endurance:14}, buff:'rage',    dur:6, amount:0.35, color:'#ff9c4a', novaStun:0.6, radius:170, desc:'Grants Rage: +35% force for 6s. Also stuns nearby enemies for 0.6s.' });
S({ id:'curse',       name:'Curse',        kind:'nova', cd:5, cost:{mana:18}, dmg:0, scale:'intelligence', radius:180, curse:5, color:'#a05ad8', desc:'Detonates around you: 0 base damage in a 180px radius. Applies curse 5s.' });

S({ id:'dash',        name:'Dash',         kind:'dash',  cd:1.2, cost:{endurance:8},  color:'#d8d2c4', dashDist:200, desc:'Dashes 200px forward.' });
S({ id:'shadowstep',  name:'Shadow Step',  kind:'dash',  cd:2.0, cost:{mana:12},      color:'#a05ad8', dashDist:260, invuln:0.5, desc:'Dashes 260px forward. Untouchable for 0.5s.' });
S({ id:'blink',       name:'Blink',        kind:'blink', cd:2.5, cost:{mana:14},      color:'#c878ff', blinkDist:280, desc:'Teleports 280px forward.' });

S({ id:'summon_skel', name:'Raise Skeleton', kind:'summon', cd:6, cost:{mana:26}, summon:'skel_minion', count:1, color:'#d8d2c4', desc:'Summons 1× Skeleton that fights for you.' });
S({ id:'summon_wolf', name:'Spirit Wolf',    kind:'summon', cd:7, cost:{mana:28}, summon:'wolf_minion', count:1, color:'#8fa8c8', desc:'Summons 1× Spirit Wolf that fights for you.' });
S({ id:'summon_golem',name:'Stone Golem',    kind:'summon', cd:10,cost:{mana:40}, summon:'golem_minion',count:1, color:'#a08a68', desc:'Summons 1× Golem that fights for you.' });
S({ id:'summon_imp',  name:'Call Imp',       kind:'summon', cd:6, cost:{mana:24}, summon:'imp_minion',  count:1, color:'#ff7031', desc:'Summons 1× Imp that fights for you.' });
S({ id:'summon_bat',  name:'Swarm Bats',     kind:'summon', cd:7, cost:{mana:26}, summon:'bat_minion',  count:3, color:'#6b5a7a', desc:'Summons 3× Bat that fight for you.' });

/* ------------------- New-generation spells -------------------
   New kinds: strike (delayed AOE at cursor) · wall (a line that burns/blocks)
   leap (jump + slam) · chain (bounces between mobs) · orbit (spinning blades)
   mine (armed trap) · wave is a projectile with knock + pierce.
   Higher rarity = more effect stats, and cost scales in the rarity pass below. */

/* melee */
S({ id:'riposte',      name:'Riposte',        kind:'melee', cd:0.8,  cost:{endurance:7},  dmg:12, scale:'force', arc:1.2, reach:72,  color:'#cfd8e8', critBonus:25, desc:'A melee sweep that strikes every enemy in a 72px arc for 12 base damage. +25% crit chance.' });
S({ id:'crushingblow', name:'Crushing Blow',  kind:'melee', cd:1.8,  cost:{endurance:15}, dmg:22, scale:'force', arc:1.4, reach:76,  color:'#c8b088', stun:1.2, shake:3, desc:'A melee sweep that strikes every enemy in a 76px arc for 22 base damage. Stuns 1.2s.' });
S({ id:'reap',         name:'Reap',           kind:'melee', cd:1.2,  cost:{endurance:12}, dmg:15, scale:'force', arc:2.4, reach:84,  color:'#c03090', leech:.35, crit:true, desc:'A melee sweep that strikes every enemy in a 84px arc for 15 base damage.' });
S({ id:'skewer',       name:'Skewer',         kind:'melee', cd:0.9,  cost:{endurance:8},  dmg:11, scale:'force', arc:0.5, reach:112, color:'#d8d2c4', crit:true, desc:'A melee sweep that strikes every enemy in a 112px arc for 11 base damage.' });
S({ id:'mooncleave',   name:'Moon Cleave',    kind:'melee', cd:1.1,  cost:{endurance:11}, dmg:14, scale:'force', arc:2.8, reach:90,  color:'#bfe8ff', burn:2.5, desc:'A melee sweep that strikes every enemy in a 90px arc for 14 base damage. Applies burn stacks.' });
S({ id:'frostedge',    name:'Frost Edge',     kind:'melee', cd:1.0,  cost:{endurance:10}, dmg:12, scale:'force', arc:1.8, reach:78,  color:'#7ad8ff', chill:1.8, desc:'A melee sweep that strikes every enemy in a 78px arc for 12 base damage.' });
S({ id:'bloodboil',    name:'Blood Boil',     kind:'melee', cd:1.2,  cost:{mana:12},      dmg:18, scale:'intelligence', arc:1.5, reach:74, color:'#c03090', leech:.5, desc:'A melee sweep that strikes every enemy in a 74px arc for 18 base damage.' });

/* strikes — delayed AOE at the cursor */
S({ id:'skyfall',       name:'Skyfall Bolt',   kind:'strike', cd:2.2, cost:{mana:16}, dmg:34, scale:'intelligence', radius:80,  delay:.5,  stun:.4, rar:5, color:'#ffe95a', desc:'A blast crashes on the cursor after 0.5s for 34 base damage. Applies stun 2.7s.' });
S({ id:'icecomet',      name:'Ice Comet',      kind:'strike', cd:2.4, cost:{mana:18}, dmg:28, scale:'intelligence', radius:95,  delay:.7,  chill:2.5, color:'#7ad8ff', desc:'A blast crashes on the cursor after 0.7s for 28 base damage. Applies chill 2.5s.' });
S({ id:'holypillar',    name:'Holy Pillar',    kind:'strike', cd:2.6, cost:{mana:20}, dmg:30, scale:'intelligence', radius:100, delay:.8,  selfHeal:260, rar:5, color:'#fff2b0', desc:'A blast crashes on the cursor after 0.8s for 30 base damage. Heals you 260 per blast.' });
S({ id:'rockfall',      name:'Rockfall',       kind:'strike', cd:2.0, cost:{mana:14}, dmg:26, scale:'intelligence', radius:90,  delay:.6,  stun:.6, color:'#a08a68', desc:'A blast crashes on the cursor after 0.6s for 26 base damage. Applies stun 0.8s.' });
S({ id:'shadowrift',    name:'Shadow Rift',    kind:'strike', cd:2.8, cost:{mana:22}, dmg:24, scale:'intelligence', radius:110, delay:.7,  fear:2.5, color:'#a05ad8', desc:'A blast crashes on the cursor after 0.7s for 24 base damage. Applies fear 2.5s.' });
S({ id:'poisongeyser',  name:'Poison Geyser',  kind:'strike', cd:2.2, cost:{mana:16}, dmg:14, scale:'intelligence', radius:90,  delay:.6,  dot:9, dotDur:4, color:'#7fc832', desc:'A blast crashes on the cursor after 0.6s for 14 base damage. Applies poison stacks.' });
S({ id:'embercrash',    name:'Ember Crash',    kind:'strike', cd:1.8, cost:{mana:14}, dmg:24, scale:'intelligence', radius:85,  delay:.55, burn:4, color:'#ff7031', desc:'A blast crashes on the cursor after 0.55s for 24 base damage. Applies burn stacks.' });
S({ id:'voidimplosion', name:'Void Implosion', kind:'strike', cd:3.0, cost:{mana:26}, dmg:44, scale:'intelligence', radius:115, delay:.9,  rar:6, shake:5, color:'#d84aff', desc:'A blast crashes on the cursor after 0.9s for 44 base damage.' });
S({ id:'stormcall',     name:'Storm Call',     kind:'strike', cd:3.2, cost:{mana:24}, dmg:20, scale:'intelligence', radius:80,  delay:.8,  count:3, stun:1, rar:5, color:'#9adcff', desc:'11 delayed blasts strike the cursor area (20 base each). Applies stun 3.4s.' });

/* walls */
/* Every wall radiates an element-linked AURA in a zone around each segment:
   earth/water/time chill, fire ignites, death terrifies, void curses, air
   shoves enemies back, life mends the caster. Base magnitudes below; the
   zone's reach, the magnitudes and the wall's duration all scale with the
   caster's Scale stat. */
const WALL_AURA = {
  earth: { chill: 1.5 },
  water: { chill: 1.5 },
  time:  { chill: 1.5 },
  fire:  { burn: 1 },
  death: { fear: 1 },
  void:  { curse: 2 },
  air:   { push: 34 },
  life:  { mend: .01 },
};
S({ id:'firewall',  name:'Wall of Fire',   kind:'wall', cd:5, cost:{mana:20}, dmg:10, scale:'intelligence', segs:7, wallDur:5, burn:3, color:'#ff7031', desc:'A wall of 7 segments at the cursor, lasting 5s. Deals 10 to anything touching it. Applies burn stacks. The air around it ignites: enemies near each segment gain burn stacks. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'stonewall', name:'Wall of Stone',  kind:'wall', cd:6, cost:{mana:16}, dmg:0,  scale:'force', segs:5, wallDur:7, block:true, rar:5, color:'#a08a68', desc:'A wall of 5 segments at the cursor, lasting 7s. Blocks passage. The ground around it is bog-slow: enemies near each segment are chilled. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'thornwall', name:'Wall of Thorns', kind:'wall', cd:5, cost:{mana:18}, dmg:8,  scale:'intelligence', segs:6, wallDur:5, dot:6, dotDur:3, color:'#5a8f3a', desc:'A wall of 6 segments at the cursor, lasting 5s. Deals 8 to anything touching it. Applies poison stacks. Its presence mends you while you stand near it. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'frostwall', name:'Frost Wall',     kind:'wall', cd:5, cost:{mana:18}, dmg:8,  scale:'intelligence', segs:6, wallDur:5, chill:2, color:'#7ad8ff', desc:'A wall of 6 segments at the cursor, lasting 5s. Deals 8 to anything touching it. Applies chill. Enemies near each segment are chilled by the cold it radiates. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'voidwall',  name:'Void Wall',      kind:'wall', cd:6, cost:{mana:24}, dmg:14, scale:'intelligence', segs:7, wallDur:5, rar:5, color:'#a05ad8', desc:'A wall of 7 segments at the cursor, lasting 5s. Deals 14 to anything touching it. Enemies near each segment are cursed. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'lightwall', name:'Wall of Dawn',   kind:'wall', cd:6, cost:{mana:22}, dmg:12, scale:'intelligence', segs:7, wallDur:6, rar:5, color:'#ffe9b0', desc:'A wall of 7 segments at the cursor, lasting 6s. Deals 12 to anything touching it. Its presence mends you while you stand near it. Lasting, aura reach and aura strength grow with Scale.' });

/* leaps — a forward jump that slams down */
S({ id:'swordjump',   name:'Sword Leap',    kind:'leap', cd:2.4, cost:{endurance:14}, dmg:26, scale:'force', radius:100, leapDist:260, shake:3, blade:true, rar:1, color:'#e8e3d0', desc:'Leaps 260px forward and slams: 26 base damage in a 100px radius. The landing sweeps the blade in a wide arc.' });
S({ id:'seismicleap', name:'Seismic Leap',  kind:'leap', cd:3.0, cost:{endurance:18}, dmg:32, scale:'force', radius:130, leapDist:240, stun:.8, shake:5, rar:5, color:'#c8b088', desc:'Leaps 240px forward and slams: 32 base damage in a 130px radius. Stuns 3.4s. Shakes the screen.' });
S({ id:'shadowpounce',name:'Shadow Pounce', kind:'leap', cd:2.6, cost:{mana:16}, dmg:22, scale:'intelligence', radius:100, leapDist:280, fear:2, color:'#a05ad8', desc:'Leaps 280px forward and slams: 22 base damage in a 100px radius. Applies fear.' });
S({ id:'cometdive',   name:'Comet Dive',    kind:'leap', cd:3.2, cost:{mana:20}, dmg:30, scale:'intelligence', radius:120, leapDist:300, burn:4, shake:4, rar:5, color:'#ff5020', desc:'Leaps 300px forward and slams: 30 base damage in a 120px radius. Applies burn stacks. Shakes the screen.' });

/* waves — short-range piercing knockback projectiles */
S({ id:'flamewave', name:'Flame Wave', kind:'projectile', cd:2.2, cost:{mana:16}, dmg:18, scale:'intelligence', speed:300, size:26, pierce:99, projLife:.55, knock:40, burn:3, color:'#ff7031', desc:'Fires a projectile for 18 base damage. Pierces everything in its path. Applies burn stacks. Knocks back.' });
S({ id:'tidalwave', name:'Tidal Wave', kind:'projectile', cd:2.4, cost:{mana:18}, dmg:16, scale:'intelligence', speed:280, size:30, pierce:99, projLife:.6,  knock:70, chill:2.5, color:'#4a8fd8', desc:'Fires a projectile for 16 base damage. Pierces everything in its path. Applies chill 2.5s. Knocks back.' });
S({ id:'sandwave',  name:'Sand Wave',  kind:'projectile', cd:2.0, cost:{endurance:12}, dmg:14, scale:'force', speed:320, size:24, pierce:99, projLife:.5, knock:30, stun:.5, color:'#c8b088', desc:'Fires a projectile for 14 base damage. Pierces everything in its path. Applies stun 1.1s. Knocks back.' });
S({ id:'sonicwave', name:'Sonic Wave', kind:'projectile', cd:1.8, cost:{endurance:10}, dmg:16, scale:'force', speed:380, size:22, pierce:99, projLife:.45, knock:45, color:'#d8d2c4', desc:'Fires a projectile for 16 base damage. Pierces everything in its path. Knocks back.' });
S({ id:'soulwave',  name:'Soul Wave',  kind:'projectile', cd:2.6, cost:{mana:20}, dmg:20, scale:'intelligence', speed:260, size:28, pierce:99, projLife:.6, knock:50, fear:1.5, rar:5, color:'#a05ad8', desc:'Fires a fast projectile for 20 base damage. Pierces everything in its path. Applies fear 2.6s. Knocks back.' });

/* chains — bounces from mob to mob */
S({ id:'chainlightning', name:'Chain Lightning', kind:'chain', cd:2.0, cost:{mana:15}, dmg:22, scale:'intelligence', jumps:4, rar:4, color:'#ffe95a', desc:'Lightning arcs from you to up to 4 enemies, dealing 22 base on the first hit and −15% per bounce.' });
S({ id:'chainfrost',     name:'Chain Frost',     kind:'chain', cd:2.2, cost:{mana:16}, dmg:14, scale:'intelligence', jumps:4, chill:2, color:'#7ad8ff', desc:'Lightning arcs from you to up to 4 enemies, dealing 14 base on the first hit and −15% per bounce. Applies chill 2s.' });
S({ id:'chaincurse',     name:'Chain Curse',     kind:'chain', cd:2.8, cost:{mana:18}, dmg:6,  scale:'intelligence', jumps:5, curse:4, color:'#a05ad8', desc:'Lightning arcs from you to up to 5 enemies, dealing 6 base on the first hit and −15% per bounce. Applies curse 4s.' });
S({ id:'chainvenom',     name:'Chain Venom',     kind:'chain', cd:2.2, cost:{mana:15}, dmg:10, scale:'intelligence', jumps:4, dot:8, dotDur:3, color:'#7fc832', desc:'Lightning arcs from you to up to 4 enemies, dealing 10 base on the first hit and −15% per bounce. Applies poison stacks.' });

/* orbits — blades spinning around you */
S({ id:'bladeorbit',  name:'Blade Orbit',  kind:'orbit', cd:6, cost:{endurance:16}, dmg:12, scale:'force',         count:3, radius:74, duration:6, color:'#9adcff', desc:'3 blades orbit you for 6s, hitting anything close for 12 base per touch.' });
S({ id:'frostorbit',  name:'Frost Orbit',  kind:'orbit', cd:6, cost:{mana:18},      dmg:9,  scale:'intelligence', count:4, radius:80, duration:6, chill:1.5, color:'#7ad8ff', desc:'4 blades orbit you for 6s, hitting anything close for 9 base per touch. Applies chill 2.8s.' });
S({ id:'fireorbit',   name:'Fire Orbit',   kind:'orbit', cd:7, cost:{mana:20},      dmg:11, scale:'intelligence', count:4, radius:78, duration:6, burn:2, rar:5, color:'#ff7031', desc:'11 blades orbit you for 6s, hitting anything close for 11 base per touch. Applies burn stacks.' });
S({ id:'spiritorbit', name:'Spirit Orbit', kind:'orbit', cd:7, cost:{mana:22},      dmg:13, scale:'intelligence', count:5, radius:86, duration:7, rar:5, color:'#c878ff', desc:'11 blades orbit you for 7s, hitting anything close for 13 base per touch.' });

/* mines — armed traps at the cursor */
S({ id:'firemine',   name:'Fire Mine',   kind:'mine', cd:3,   cost:{mana:12},     dmg:30, scale:'intelligence', radius:100, burn:4, color:'#ff7031', desc:'Plants a mine at the cursor; it erupts for 30 base in a 100px radius when an enemy nears it (or after 12s). Applies burn stacks.' });
S({ id:'frostmine',  name:'Frost Mine',  kind:'mine', cd:3,   cost:{mana:12},     dmg:22, scale:'intelligence', radius:100, chill:3, color:'#7ad8ff', desc:'Plants a mine at the cursor; it erupts for 22 base in a 100px radius when an enemy nears it (or after 12s). Applies chill 3s.' });
S({ id:'shockmine',  name:'Shock Mine',  kind:'mine', cd:3.4, cost:{endurance:14},dmg:26, scale:'force',        radius:110, stun:1, color:'#ffe95a', desc:'Plants a mine at the cursor; it erupts for 26 base in a 110px radius when an enemy nears it (or after 12s). Applies stun 1s.' });
S({ id:'plaguemine', name:'Plague Mine', kind:'mine', cd:3,   cost:{mana:14},     dmg:14, scale:'intelligence', radius:110, dot:10, dotDur:4, color:'#7fc832', desc:'Plants a mine at the cursor; it erupts for 14 base in a 110px radius when an enemy nears it (or after 12s). Applies poison stacks.' });

/* summons — they have HP and a lifetime, and follow you room to room */
S({ id:'summon_archer',  name:'Raise Archers',   kind:'summon', cd:7,  cost:{mana:24}, summon:'skel_archer', count:1, color:'#d8c8a8', desc:'Summons 1× Bone Archer that fights for you.' });
S({ id:'summon_wisp',    name:'Call Marsh Wisps',kind:'summon', cd:8,  cost:{mana:26}, summon:'fen_wisp',    count:2, color:'#7ad8a0', desc:'Summons 2× Marsh Wisp that fight for you.' });
S({ id:'summon_brute',   name:'Raise Brute',     kind:'summon', cd:10, cost:{mana:36}, summon:'grave_brute', count:1, rar:5, color:'#8a7a9a', desc:'Summons 1× Grave Brute that fights for you. Their hits apply fear.' });
S({ id:'summon_voidling',name:'Summon Voidlings',kind:'summon', cd:8,  cost:{mana:28}, summon:'void_bat',    count:3, rar:5, color:'#6b4a9a', desc:'Summons 3× Voidling that fight for you. Their hits apply curse.' });

/* buffs (reuse the four buff engines with new identities) */
S({ id:'berserk',   name:'Berserk',    kind:'buff', cd:10, cost:{endurance:16}, buff:'rage',    dur:6,  amount:.6,  color:'#ff2233', desc:'Grants Rage: +60% force for 6s.' });
S({ id:'swiftness', name:'Swiftness',  kind:'buff', cd:9,  cost:{mana:14},      buff:'haste',   dur:8,  amount:.45, color:'#7ad8ff', desc:'Grants Haste: +45% movement speed for 8s.' });
S({ id:'aegis',     name:'Aegis',      kind:'buff', cd:10, cost:{mana:20},      buff:'blessing',dur:10, amount:.5,  color:'#ffe95a', desc:'Grants Blessing: +50% armor and magic armor for 10s.' });

/* novas */
S({ id:'blizzard',    name:'Blizzard',    kind:'nova', cd:4,   cost:{mana:26}, dmg:16, scale:'intelligence', radius:180, chill:3, color:'#bfe8ff', desc:'Detonates around you: 16 base damage in a 180px radius. Applies chill 3s.' });
S({ id:'emberstorm',  name:'Ember Storm', kind:'nova', cd:4,   cost:{mana:26}, dmg:22, scale:'intelligence', radius:170, burn:4, color:'#ff7031', desc:'Detonates around you: 22 base damage in a 170px radius. Applies burn stacks.' });
S({ id:'thunderclap', name:'Thunder Clap',kind:'nova', cd:3.8, cost:{endurance:20}, dmg:20, scale:'force', radius:170, stun:1.1, shake:3, color:'#ffe95a', desc:'Detonates around you: 20 base damage in a 170px radius. Applies stun 1.1s.' });
S({ id:'voidnova',    name:'Void Nova',   kind:'nova', cd:4.4, cost:{mana:30}, dmg:34, scale:'intelligence', radius:175, rar:5, color:'#d84aff', desc:'Detonates around you: 34 base damage in a 175px radius.' });
S({ id:'hallow',      name:'Hallow',      kind:'nova', cd:4,   cost:{mana:22}, dmg:14, scale:'intelligence', radius:160, selfHeal:300, color:'#fff2b0', desc:'Detonates around you: 14 base damage in a 160px radius. Heals you 300.' });

/* projectiles */
S({ id:'frostlance', name:'Frost Lance',  kind:'projectile', cd:1.4, cost:{mana:14}, dmg:20, scale:'intelligence', speed:420, size:10, chill:2.5, color:'#7ad8ff', crit:true, desc:'Fires a projectile for 20 base damage. Guaranteed critical hits. Applies chill 2.5s.' });
S({ id:'magmaball',  name:'Magma Ball',   kind:'projectile', cd:1.6, cost:{mana:15}, dmg:22, scale:'intelligence', speed:300, size:13, burn:4, color:'#ff5020', desc:'Fires a projectile for 22 base damage. Applies burn stacks.' });
S({ id:'stormarrow', name:'Storm Arrow',  kind:'projectile', cd:0.8, cost:{mana:9},  dmg:12, scale:'intelligence', speed:560, size:6,  pierce:2, color:'#ffe95a', crit:true, desc:'Fires a projectile for 12 base damage. Pierces 2 enemies. Guaranteed critical hits.' });
S({ id:'skullshot',  name:'Skull Shot',   kind:'projectile', cd:1.5, cost:{mana:13}, dmg:16, scale:'intelligence', speed:340, size:10, fear:2, color:'#a8b0d8', crit:true, desc:'Fires a projectile for 16 base damage. Guaranteed critical hits. Applies fear 2s.' });
S({ id:'sunlance',   name:'Sun Lance',    kind:'projectile', cd:1.8, cost:{mana:18}, dmg:30, scale:'intelligence', speed:480, size:11, rar:5, trail:true, color:'#fff2b0', crit:true, desc:'Fires a fast projectile for 30 base damage. Guaranteed critical hits.' });
S({ id:'shrapnel',   name:'Shrapnel',     kind:'projectile', cd:1.2, cost:{mana:12}, dmg:8,  scale:'force', speed:440, size:5,  count:5, spread:.5, color:'#c8c0b0', desc:'Fires 5 projectiles (8 base each) in a spread.' });
S({ id:'darkorb',    name:'Dark Orb',     kind:'projectile', cd:1.9, cost:{mana:16}, dmg:14, scale:'intelligence', speed:220, size:15, dot:7, dotDur:4, color:'#5a3a8a', desc:'Fires a projectile for 14 base damage. Applies poison stacks.' });
S({ id:'deadeye',    name:'Deadeye Shot', kind:'projectile', cd:2.4, cost:{mana:12}, dmg:30, scale:'force', speed:640, size:7,  critBonus:30, rar:5, color:'#ffd75a', desc:'Fires a fast projectile for 30 base damage. +30% crit chance.' });

/* heals */
S({ id:'mending',     name:'Mending',      kind:'heal', cd:1.6, cost:{mana:10}, heal:180, scale:'intelligence', color:'#6fe86f', desc:'Restores 180 HP instantly.' });
S({ id:'regenfield',  name:'Regen Field',  kind:'cloud', cd:8, cost:{mana:26}, heal:70, scale:'intelligence', radius:110, ticks:6, duration:3, healCloud:true, rar:5, color:'#a8f0a8', desc:'A 3s zone that heals you 70 per pulse while you stand in it.' });
S({ id:'sanctuary',   name:'Sanctuary',    kind:'heal', cd:7,  cost:{mana:24}, heal:350, scale:'intelligence', buff:'blessing', buffDur:6, color:'#fff2b0', desc:'Restores 350 HP instantly. Grants Blessing for 6s.' });

/* dashes & blinks */
S({ id:'flamestride', name:'Flame Stride', kind:'dash', cd:2.2, cost:{endurance:10}, dmg:18, scale:'force', dashDist:240, burn:3, color:'#ff7031', desc:'Dashes 240px forward. Hits enemies you pass for 18 base. Applies burn stacks.' });
S({ id:'phasedash',   name:'Phase Dash',   kind:'dash', cd:2.4, cost:{mana:12}, dashDist:250, invuln:.8, color:'#c8e8ff', desc:'Dashes 250px forward. Untouchable for 0.8s.' });
S({ id:'riftblink',   name:'Rift Blink',   kind:'blink', cd:3,  cost:{mana:16}, blinkDist:340, dmg:28, radius:120, rar:5, color:'#d84aff', desc:'Tear a rift and reappear far ahead \u2014 space detonates at both ends of the tear.' });

/* drains */
S({ id:'soulrip',     name:'Soul Rip',     kind:'drain', cd:1.6, cost:{mana:14}, dmg:18, scale:'intelligence', speed:280, size:11, leech:.9, color:'#c03090', desc:'Fires a draining bolt for 18 base that heals you for 90% of the damage dealt.' });

/* ------------------- Expanded grimoire (v47) -------------------
   48 new spells. Every effect below uses existing combat machinery, so all of
   them genuinely work; rare ones stack several effects for crazy results. */
S({ id:'spark',       name:'Spark',        kind:'projectile', cd:0.5, cost:{mana:5},   dmg:7,  scale:'intelligence', speed:460, size:5, color:'#ffe9a0', rar:0, desc:'Fires a projectile for 7 base damage.' });
S({ id:'javelin',     name:'Javelin',      kind:'projectile', cd:0.8, cost:{endurance:5}, dmg:13, scale:'force', speed:430, size:6, knock:30, color:'#cfd8e8', desc:'Fires a projectile for 13 base damage. Knocks back.' });
S({ id:'stonefist',   name:'Stone Fist',   kind:'melee',      cd:0.8, cost:{endurance:6}, dmg:13, scale:'force', arc:1.3, reach:70, knock:44, color:'#a89878', desc:'A melee sweep that strikes every enemy in a 70px arc for 13 base damage. Knocks back.' });
S({ id:'backstep',    name:'Backstep',     kind:'dash',       cd:1.4, cost:{endurance:6}, dmg:5,  scale:'force', dashDist:190, color:'#9aa8c8', rar:0, desc:'Dashes 190px forward. Hits enemies you pass for 5 base.' });
S({ id:'emberfist',   name:'Ember Fist',   kind:'melee',      cd:0.9, cost:{endurance:7}, dmg:11, scale:'force', arc:1.7, reach:78, burn:2, color:'#ff8a4a', rar:1, desc:'A melee sweep that strikes every enemy in a 78px arc for 11 base damage. Applies burn stacks.' });
S({ id:'chilltouch',  name:'Chill Touch',  kind:'projectile', cd:0.7, cost:{mana:7},   dmg:9,  scale:'intelligence', speed:350, size:7, chill:1.2, color:'#9ad8ff', rar:1, desc:'Fires a projectile for 9 base damage. Applies chill 1.2s.' });
S({ id:'mendwort',    name:'Mendwort',     kind:'heal',       cd:2.6, cost:{mana:10},  heal:170, scale:'intelligence', color:'#8fe88f', rar:1, desc:'Restores 170 HP instantly.' });
S({ id:'splashtide',  name:'Splash Tide',  kind:'nova',       cd:2.6, cost:{mana:13},  dmg:15, scale:'intelligence', radius:135, knock:50, color:'#5aa8d8', rar:2, desc:'Detonates around you: 15 base damage in a 135px radius. Hurls enemies back.' });
S({ id:'emberwake',   name:'Ember Wake',   kind:'cloud',      cd:3.0, cost:{mana:14},  dmg:8,  scale:'intelligence', radius:95, ticks:5, duration:2.6, burn:3, color:'#ff9a4a', rar:2, desc:'A zone at the cursor: 5 pulses of 8 base damage over 2.6s. Applies burn stacks.' });
S({ id:'thornwhip',   name:'Thorn Whip',   kind:'chain',      cd:1.8, cost:{mana:11},  dmg:13, scale:'intelligence', jumps:3, color:'#7fc832', rar:2, desc:'Lightning arcs from you to up to 3 enemies, dealing 13 base on the first hit and −15% per bounce.' });
S({ id:'gravemine',   name:'Grave Mine',   kind:'mine',       cd:3.0, cost:{mana:12},  dmg:24, scale:'intelligence', radius:95, chill:1.5, color:'#8a9ab8', rar:2, desc:'Plants a mine at the cursor; it erupts for 24 base in a 95px radius when an enemy nears it (or after 12s). Applies chill 1.5s.' });
S({ id:'bulwark',     name:'Bulwark',      kind:'buff',       cd:9,   cost:{endurance:10}, buff:'stoneskin', dur:6, amount:0.4, color:'#b8c8d8', rar:2, desc:'Grants Stoneskin: +40% armor for 6s.' });
S({ id:'quicken',     name:'Quicken',      kind:'buff',       cd:9,   cost:{endurance:10}, buff:'haste', dur:5, amount:0.35, color:'#ffe95a', rar:2, desc:'Grants Haste: +35% movement speed for 5s.' });
S({ id:'stonebolt',   name:'Stone Bolt',   kind:'projectile', cd:0.9, cost:{mana:9},   dmg:17, scale:'intelligence', speed:310, size:9, stun:0.5, color:'#b8a888', rar:2, desc:'Fires a projectile for 17 base damage. Applies stun 0.7s.' });
S({ id:'riftstep',    name:'Rift Step',    kind:'blink',      cd:2.2, cost:{mana:12},  blinkDist:360, color:'#a08ad8', rar:2, desc:'Teleports 360px forward.' });
S({ id:'stormlance',  name:'Storm Lance',  kind:'projectile', cd:1.1, cost:{mana:13},  dmg:22, scale:'intelligence', speed:500, size:9, pierce:1, jumps:1, critBonus:10, color:'#ffe95a', rar:3, desc:'Fires a projectile for 22 base damage. Pierces 1 enemies. Bounces to 1 more enemies. +10% crit chance.' });
S({ id:'hexburst',    name:'Hex Burst',    kind:'nova',       cd:3.0, cost:{mana:15},  dmg:15, scale:'intelligence', radius:125, curse:4, fear:1, color:'#c04ad8', rar:3, desc:'Detonates around you: 15 base damage in a 125px radius. Applies fear 1.6s, curse 4s.' });
S({ id:'blightwall',  name:'Blight Wall',  kind:'wall',       cd:5,   cost:{mana:18},  dmg:8,  scale:'intelligence', segs:8, wallDur:6, dot:6, dotDur:3, block:true, color:'#7fc832', rar:3, desc:'A wall of 8 segments at the cursor, lasting 6s. Deals 8 to anything touching it. Applies poison stacks. Blocks passage. Enemies near each segment are stricken with fear. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'phantomleap', name:'Phantom Leap', kind:'leap',       cd:2.4, cost:{endurance:13}, dmg:20, scale:'force', radius:105, leapDist:300, fear:1.5, color:'#b08ae8', rar:3, desc:'Leaps 300px forward and slams: 20 base damage in a 105px radius. Applies fear.' });
S({ id:'soulrend',    name:'Soul Rend',    kind:'drain',      cd:1.5, cost:{mana:13},  dmg:19, scale:'intelligence', speed:300, size:11, leech:1.0, color:'#c03090', rar:3, desc:'Fires a draining bolt for 19 base that heals you for 100% of the damage dealt.' });
S({ id:'rimetrap',     name:'Rime Trap',    kind:'mine',       cd:3.0, cost:{mana:14},  dmg:20, scale:'intelligence', radius:115, chill:2, stun:1, color:'#7ad8ff', rar:3, desc:'Plants a mine at the cursor; it erupts for 20 base in a 115px radius when an enemy nears it (or after 12s). Applies chill 2s, stun 1.3s.' });
S({ id:'holynova',    name:'Holy Nova',    kind:'nova',       cd:4.0, cost:{mana:20},  dmg:24, scale:'intelligence', radius:150, selfHeal:15, color:'#ffe9a0', rar:3, desc:'Detonates around you: 24 base damage in a 150px radius. Heals you 15.' });
S({ id:'twinfangs',   name:'Twin Fangs',   kind:'projectile', cd:0.9, cost:{mana:12},  dmg:11, scale:'intelligence', speed:390, size:7, count:2, spread:0.18, color:'#d86a9a', rar:3, desc:'Fires 3 projectiles (11 base each) in a spread.' });
S({ id:'rimechain',    name:'Rime Chain',   kind:'chain',      cd:2.2, cost:{mana:17},  dmg:24, scale:'intelligence', jumps:5, chill:2, color:'#7ad8ff', rar:4, desc:'Lightning arcs from you to up to 5 enemies, dealing 24 base on the first hit and −15% per bounce. Applies chill 2.9s.' });
S({ id:'meteorshower',name:'Meteor Shower',kind:'strike',     cd:3.4, cost:{mana:22},  dmg:26, scale:'intelligence', radius:95, count:3, delay:0.6, burn:4, color:'#ff8a3a', rar:4, desc:'6 delayed blasts strike the cursor area (26 base each). Applies burn stacks.' });
S({ id:'voidmaelstrom',name:'Void Maelstrom',kind:'cloud',    cd:4.5, cost:{mana:24},  dmg:14, scale:'intelligence', radius:130, ticks:8, duration:3.5, curse:3, dot:8, dotDur:4, color:'#d84aff', rar:4, desc:'A zone at the cursor: 8 pulses of 14 base damage over 3.5s. Applies poison stacks. Applies curse 4s.' });
S({ id:'aegiswall',   name:'Aegis Wall',   kind:'wall',       cd:6,   cost:{mana:20},  dmg:5,  scale:'intelligence', segs:10, wallDur:8, block:true, color:'#8fb0c8', rar:4, desc:'A wall of 10 segments at the cursor, lasting 8s. Deals 5 to anything touching it. Blocks passage. The ground around it is bog-slow: enemies near each segment are chilled. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'spectralarchers',name:'Spectral Archers',kind:'summon',cd:10,  cost:{mana:34},  summon:'skel_archer', count:2, color:'#d8c8a8', rar:4, desc:'Summons 2× Bone Archer that fight for you.' });
S({ id:'tempest',     name:'Tempest',      kind:'nova',       cd:5,   cost:{mana:24},  dmg:30, scale:'intelligence', radius:175, stun:1, knock:70, color:'#9adcff', rar:4, desc:'Detonates around you: 30 base damage in a 175px radius. Applies stun 1.7s. Hurls enemies back.' });
S({ id:'vampiricblade',name:'Vampiric Blade',kind:'melee',     cd:1.4, cost:{endurance:15}, dmg:24, scale:'force', arc:2.1, reach:84, leech:0.5, selfHeal:8, crit:true, color:'#c03090', rar:4, desc:'A melee sweep that strikes every enemy in a 84px arc for 24 base damage.' });
S({ id:'fenmire',     name:'Fen Mire',     kind:'cloud',      cd:4,   cost:{mana:20},  dmg:10, scale:'intelligence', radius:140, ticks:7, duration:3, chill:2.5, color:'#6a9a6a', rar:4, desc:'A zone at the cursor: 7 pulses of 10 base damage over 3s. Applies chill 3s.' });
S({ id:'dragonbreath',name:'Dragon Breath',kind:'nova',       cd:6,   cost:{mana:28},  dmg:34, scale:'intelligence', radius:195, burn:6, fear:2, color:'#ff7031', rar:5, desc:'Detonates around you: 34 base damage in a 195px radius. Applies burn stacks, fear 2.2s.' });
S({ id:'stormcaller', name:'Storm Caller', kind:'strike',     cd:4,   cost:{mana:26},  dmg:40, scale:'intelligence', radius:110, count:3, stun:0.8, delay:0.4, color:'#ffe95a', rar:5, desc:'9 delayed blasts strike the cursor area (40 base each). Applies stun 2.7s.' });
S({ id:'voidreaver',  name:'Void Reaver',  kind:'projectile', cd:1.8, cost:{mana:24},  dmg:36, scale:'intelligence', speed:560, size:12, pierce:4, jumps:2, crit:true, trail:true, color:'#d84aff', rar:5, desc:'Fires a fast projectile for 36 base damage. Pierces 4 enemies. Bounces to 2 more enemies. Guaranteed critical hits.' });
S({ id:'plaguewind',  name:'Plague Wind',  kind:'cloud',      cd:5,   cost:{mana:28},  dmg:16, scale:'intelligence', radius:155, ticks:10, duration:4, dot:12, dotDur:5, curse:4, color:'#9ad84a', rar:5, desc:'A zone at the cursor: 10 pulses of 16 base damage over 4s. Applies poison stacks, curse 5s.' });
S({ id:'wolfpack',    name:'Wolf Pack',    kind:'summon',     cd:11,  cost:{mana:36},  summon:'wolf_minion', count:2, color:'#8fa8c8', rar:5, desc:'Summons 2× Spirit Wolf that fight for you. Their hits apply poison.' });
S({ id:'timewarp',    name:'Time Warp',    kind:'buff',       cd:12,  cost:{endurance:16}, buff:'haste', dur:8, amount:0.5, color:'#c8e8ff', rar:5, desc:'Grants Haste: +50% movement speed for 8s.' });
S({ id:'apocalypse', name:'Apocalypse',   kind:'nova',       cd:14,  cost:{mana:60},  dmg:55, scale:'intelligence', radius:240, burn:8, stun:1.5, fear:3, curse:5, shake:8, color:'#ff4a2a', rar:6, desc:'Detonates around you: 55 base damage in a 240px radius. Applies burn stacks, stun 4.8s, fear 3.1s, curse 6s.' });
S({ id:'pandemonium', name:'Pandemonium',  kind:'chain',      cd:4,   cost:{mana:32},  dmg:45, scale:'intelligence', jumps:8, stun:1, fear:2, curse:4, color:'#e84a8a', rar:6, desc:'Lightning arcs from you to up to 8 enemies, dealing 45 base on the first hit and −15% per bounce. Applies stun 4.3s, fear 3.5s, curse 6s.' });
S({ id:'cataclysmwall',name:'Cataclysm Wall',kind:'wall',      cd:7,   cost:{mana:30},  dmg:20, scale:'intelligence', segs:14, wallDur:10, burn:6, block:true, color:'#ff5a2a', rar:6, desc:'A wall of 14 segments at the cursor, lasting 10s. Deals 20 to anything touching it. Applies burn stacks. Blocks passage. The ground around it is bog-slow: enemies near each segment are chilled. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'phoenixmend', name:'Phoenix Mend', kind:'heal',       cd:12,  cost:{mana:40},  heal:900, scale:'intelligence', hot:60, hotDur:5, color:'#ff9a4a', rar:6, desc:'Restores 900 HP instantly, then 60/s for 5s.' });
S({ id:'soulstorm',   name:'Soul Storm',   kind:'orbit',      cd:9,   cost:{mana:30},  dmg:22, scale:'intelligence', count:6, radius:95, duration:8, color:'#b06aff', rar:6, desc:'13 blades orbit you for 8s, hitting anything close for 22 base per touch.' });
S({ id:'wormhole',    name:'Wormhole',     kind:'blink',      cd:1.6, cost:{mana:18},  blinkDist:520, dmg:42, radius:140, color:'#8a6aff', rar:6, desc:'Cross the arena in a thought; the wormhole’s mouths detonate on arrival and departure.' });
S({ id:'godlance',    name:'Godlance',     kind:'projectile', cd:3,   cost:{mana:40},  dmg:60, scale:'intelligence', speed:700, size:14, pierce:8, jumps:3, crit:true, execBonus:1, trueDmg:0.25, spear:1, trail:true, projLife:3, color:'#ffd700', rar:7, desc:'Hurls a golden spear for 60 base damage. Pierces 8 enemies. Bounces to 3 more enemies. Guaranteed critical hits. 25% of the damage ignores armor. Doubles damage against foes below 30% HP.' });
S({ id:'legiondoom',  name:'Legion of Doom',kind:'summon',    cd:16,  cost:{mana:55},  summon:'grave_brute', count:2, minionDmgMult:1.3, color:'#9a5ad8', rar:7, desc:'Summons 2× Grave Brute that fight for you. +30% damage. Their hits apply fear.' });
S({ id:'chronozeal',  name:'Chrono Zeal',  kind:'dash',       cd:10,  cost:{mana:30},  dashDist:300, invuln:2.5, dmg:20, stun:1.5, scale:'force', color:'#c8e8ff', rar:7, desc:'Dashes 300px forward. Hits enemies you pass for 20 base. Untouchable for 2.5s. Applies stun 6.1s.' });
S({ id:'armageddon',  name:'Armageddon',   kind:'cloud',      cd:8,   cost:{mana:45},  dmg:70, scale:'intelligence', count:40, radius:0, duration:10, boomR:100, burn:8, comet:1, mapRain:1, color:'#ff3a1a', rar:8, desc:'The sky burns for 10s: 40 meteors crash everywhere on the map in staggered volleys, each impact detonating a 100px explosion for 70 base damage and piling burn stacks on everything caught in the blast.' });
S({ id:'genesis',     name:'Genesis',      kind:'heal',       cd:20,  cost:{mana:70},  heal:1500, scale:'intelligence', hot:120, hotDur:8, buff:'blessing', buffDur:8, color:'#7dffb0', rar:8, desc:'Restores 1500 HP instantly, then 120/s for 8s. Grants Blessing for 8s.' });

/* ------------------- Expanded grimoire II (v47b): 20 per rarity, 10 godly ------------------- */
/* ---- Ok (rar 1) ---- */
S({ id:'glint',       name:'Glint',        kind:'projectile', cd:0.5, cost:{mana:4},   dmg:8,  scale:'intelligence', speed:520, size:4, color:'#dff2ff', rar:0, desc:'Fires a projectile for 8 base damage.' });
S({ id:'dustdevil',   name:'Dust Devil',   kind:'cloud',      cd:2.6, cost:{mana:8},   dmg:4,  scale:'intelligence', radius:80, ticks:4, duration:2, color:'#cbb88a', rar:0, desc:'A zone at the cursor: 4 pulses of 4 base damage over 2s.' });
S({ id:'pebbletoss',  name:'Pebble Toss',  kind:'projectile', cd:0.7, cost:{endurance:4}, dmg:9, scale:'force', speed:360, size:6, knock:20, color:'#a89f8a', rar:0, desc:'Fires a projectile for 9 base damage. Knocks back.' });
S({ id:'cinder',      name:'Cinder',       kind:'projectile', cd:0.7, cost:{mana:6},   dmg:8,  scale:'intelligence', speed:400, size:6, burn:1, color:'#ff9a5a', rar:1, desc:'Fires a projectile for 8 base damage. Applies burn stacks.' });
S({ id:'dewdrop',     name:'Dewdrop',      kind:'heal',       cd:2.4, cost:{mana:8},   heal:120, scale:'intelligence', color:'#9fe8d8', rar:0, desc:'Restores 120 HP instantly.' });
S({ id:'splint',      name:'Splint',       kind:'buff',       cd:8,   cost:{endurance:7}, buff:'stoneskin', dur:3, amount:.15, color:'#b8a888', rar:0, desc:'Grants Stoneskin: +15% armor for 3s.' });
S({ id:'jog',         name:'Jog',          kind:'buff',       cd:8,   cost:{endurance:7}, buff:'haste', dur:3, amount:.2, color:'#c8e8a0', rar:0, desc:'Grants Haste: +20% movement speed for 3s.' });
S({ id:'chinup',      name:'Chin Up',      kind:'buff',       cd:9,   cost:{mana:7},   buff:'blessing', dur:4, amount:.1, color:'#ffe9a0', rar:0, desc:'Grants Blessing: +10% armor and magic armor for 4s.' });
S({ id:'slap',        name:'Slap',         kind:'melee',      cd:0.6, cost:{endurance:4}, dmg:8,  scale:'force', arc:1.4, reach:60, knock:30, color:'#e8c8a0', rar:0, desc:'A melee sweep that strikes every enemy in a 60px arc for 8 base damage. Knocks back.' });
S({ id:'headbutt',    name:'Headbutt',     kind:'melee',      cd:1.0, cost:{endurance:6}, dmg:10, scale:'force', arc:1.1, reach:58, stun:.3, color:'#c8a888', rar:0, desc:'A melee sweep that strikes every enemy in a 58px arc for 10 base damage. Stuns 0.3s.' });
S({ id:'sidestep',    name:'Sidestep',     kind:'dash',       cd:1.5, cost:{endurance:5}, dashDist:170, color:'#a8c8d8', rar:0, desc:'Dashes 170px forward.' });
S({ id:'vent',        name:'Vent',         kind:'nova',       cd:2.4, cost:{mana:9},   dmg:10, scale:'intelligence', radius:100, knock:30, color:'#ffb060', rar:0, desc:'Detonates around you: 10 base damage in a 100px radius. Hurls enemies back.' });
S({ id:'ripple',      name:'Ripple',       kind:'nova',       cd:2.4, cost:{mana:9},   dmg:9,  scale:'intelligence', radius:105, chill:.6, color:'#8ac8e8', rar:0, desc:'Detonates around you: 9 base damage in a 105px radius. Applies chill 0.6s.' });
S({ id:'prod',        name:'Prod',         kind:'strike',     cd:1.6, cost:{mana:8},   dmg:9,  scale:'intelligence', count:1, radius:55, delay:.15, color:'#e8e0b0', rar:0, desc:'A blast crashes on the cursor after 0.15s for 9 base damage.' });
S({ id:'trapjaw',     name:'Trapjaw',      kind:'mine',       cd:2.8, cost:{mana:8},   dmg:16, scale:'intelligence', radius:70, color:'#8a7a6a', rar:1, desc:'Plants a mine at the cursor; it erupts for 16 base in a 70px radius when an enemy nears it (or after 12s).' });
S({ id:'wispbolt',    name:'Wisp Bolt',    kind:'projectile', cd:0.8, cost:{mana:7},   dmg:10, scale:'intelligence', speed:400, size:6, color:'#b0ffd8', rar:1, desc:'Fires a projectile for 10 base damage.' });
S({ id:'hexnail',     name:'Hex Nail',     kind:'projectile', cd:0.9, cost:{mana:7},   dmg:9,  scale:'intelligence', speed:380, size:6, curse:2, color:'#a07ac8', rar:1, desc:'Fires a projectile for 9 base damage. Applies curse 2s.' });
S({ id:'briarpatch',  name:'Briar Patch',  kind:'wall',       cd:3.4, cost:{mana:9},   segs:3, wallDur:4, dot:3, color:'#7aa84a', rar:1, desc:'A wall of 3 segments at the cursor, lasting 4s. Applies poison stacks. Its presence mends you while you stand near it. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'tithe',       name:'Tithe',        kind:'drain',      cd:1.8, cost:{mana:9},   dmg:10, scale:'intelligence', speed:300, size:8, leech:.7, color:'#c86a9a', rar:1, desc:'Fires a draining bolt for 10 base that heals you for 70% of the damage dealt.' });
S({ id:'hop',         name:'Hop',          kind:'leap',       cd:2.2, cost:{endurance:6}, leapDist:180, radius:60, dmg:8, scale:'force', color:'#c8d8a8', rar:0, desc:'Leaps 180px forward and slams: 8 base damage in a 60px radius.' });
/* ---- nearly good (rar 2) ---- */
S({ id:'geyser',      name:'Geyser',       kind:'nova',       cd:2.8, cost:{mana:12},  dmg:18, scale:'intelligence', radius:130, knock:40, chill:1, color:'#6ac8e8', rar:2, desc:'Detonates around you: 18 base damage in a 130px radius. Applies chill 1.3s. Hurls enemies back.' });
S({ id:'bonfire',     name:'Bonfire',      kind:'cloud',      cd:3.0, cost:{mana:12},  dmg:9,  scale:'intelligence', radius:100, ticks:6, duration:3, burn:3, color:'#ff8a3a', rar:2, desc:'A zone at the cursor: 6 pulses of 9 base damage over 3s. Applies burn stacks.' });
S({ id:'gustslam',    name:'Gust Slam',    kind:'strike',     cd:2.2, cost:{mana:11},  dmg:18, scale:'intelligence', count:1, radius:80, delay:.2, knock:60, color:'#b8e8ff', rar:2, desc:'2 delayed blasts strike the cursor area (18 base each).' });
S({ id:'oakskin',     name:'Oakskin',      kind:'buff',       cd:9,   cost:{endurance:9}, buff:'stoneskin', dur:5, amount:.3, color:'#9aB88a', rar:2, desc:'Grants Stoneskin: +30% armor for 5s.' });
S({ id:'adrenaline',  name:'Adrenaline',   kind:'buff',       cd:9,   cost:{endurance:9}, buff:'rage', dur:4, amount:.25, color:'#ff6a5a', rar:2, desc:'Grants Rage: +25% force for 4s.' });
S({ id:'shardvolley', name:'Shard Volley', kind:'projectile', cd:1.3, cost:{mana:12},  dmg:8,  scale:'intelligence', count:3, spread:.25, speed:380, size:5, color:'#a8e0ff', rar:2, desc:'Fires 3 projectiles (8 base each) in a spread.' });
S({ id:'cindervolley',name:'Cinder Volley',kind:'projectile', cd:1.3, cost:{mana:12},  dmg:7,  scale:'intelligence', count:3, spread:.3, speed:380, size:5, burn:1, color:'#ff9a5a', rar:2, desc:'Fires 3 projectiles (7 base each) in a spread. Applies burn stacks.' });
S({ id:'bonestake',   name:'Bone Stake',   kind:'melee',      cd:1.1, cost:{endurance:8}, dmg:18, scale:'force', arc:1.2, reach:80, curse:2, color:'#d8d0c0', rar:2, desc:'A melee sweep that strikes every enemy in a 80px arc for 18 base damage.' });
S({ id:'sweepkick',   name:'Sweep Kick',   kind:'melee',      cd:1.0, cost:{endurance:8}, dmg:14, scale:'force', arc:2.4, reach:70, knock:50, color:'#c8d8e8', rar:2, desc:'A melee sweep that strikes every enemy in a 70px arc for 14 base damage. Knocks back.' });
S({ id:'rolldodge',   name:'Roll Dodge',   kind:'dash',       cd:1.6, cost:{endurance:8}, dashDist:230, invuln:.3, color:'#c8c8b8', rar:2, desc:'Dashes 230px forward. Untouchable for 0.3s.' });
S({ id:'shadowmist',  name:'Shadow Mist',  kind:'blink',      cd:2.4, cost:{mana:11},  blinkDist:300, color:'#8a7aa8', rar:2, desc:'Teleports 300px forward.' });
S({ id:'gravechill',  name:'Grave Chill',  kind:'cloud',      cd:3.0, cost:{mana:12},  dmg:6,  scale:'intelligence', radius:95, ticks:5, duration:2.5, chill:1.5, color:'#9aa8c8', rar:2, desc:'A zone at the cursor: 5 pulses of 6 base damage over 2.5s. Applies chill 1.5s.' });
S({ id:'thornmine',   name:'Thorn Mine',   kind:'mine',       cd:3.0, cost:{mana:11},  dmg:22, scale:'intelligence', radius:85, dot:4, color:'#8ac84a', rar:2, desc:'Plants a mine at the cursor; it erupts for 22 base in a 85px radius when an enemy nears it (or after 12s). Applies poison stacks.' });
S({ id:'sparkwall',   name:'Spark Wall',   kind:'wall',       cd:3.6, cost:{mana:13},  segs:4, wallDur:5, burn:2, color:'#ffd85a', rar:2, desc:'A wall of 4 segments at the cursor, lasting 5s. Applies burn stacks. The air around it ignites: enemies near each segment gain burn stacks. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'mudwall',     name:'Mud Wall',     kind:'wall',       cd:3.6, cost:{mana:11},  segs:5, wallDur:6, color:'#9a8058', rar:2, desc:'A wall of 5 segments at the cursor, lasting 6s. The ground around it is bog-slow: enemies near each segment are chilled. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'spiritsnap',  name:'Spirit Snap',  kind:'chain',      cd:2.0, cost:{mana:12},  dmg:12, scale:'intelligence', jumps:3, color:'#b0a8d8', rar:2, desc:'Lightning arcs from you to up to 3 enemies, dealing 12 base on the first hit and −15% per bounce.' });
S({ id:'staticleap',  name:'Static Leap',  kind:'leap',       cd:2.6, cost:{mana:12},  leapDist:220, radius:70, dmg:14, scale:'intelligence', stun:.4, color:'#ffe95a', rar:2, desc:'Leaps 220px forward and slams: 14 base damage in a 70px radius. Stuns 0.7s.' });
S({ id:'soulpull',    name:'Soul Pull',    kind:'drain',      cd:2.0, cost:{mana:12},  dmg:14, scale:'intelligence', speed:320, size:9, leech:.8, color:'#9a6ac8', rar:2, desc:'Fires a draining bolt for 14 base that heals you for 80% of the damage dealt.' });
S({ id:'aegisring',   name:'Aegis Ring',   kind:'nova',       cd:3.0, cost:{endurance:11}, dmg:12, scale:'force', radius:120, knock:70, color:'#b8c8d8', rar:2, desc:'Detonates around you: 12 base damage in a 120px radius. Hurls enemies back.' });
S({ id:'windstep',    name:'Windstep',     kind:'dash',       cd:1.8, cost:{endurance:8}, dashDist:260, dmg:6, scale:'force', color:'#d8f0ff', rar:2, desc:'Dashes 260px forward. Hits enemies you pass for 6 base.' });
/* ---- not bad (rar 3) ---- */
S({ id:'thunderpike', name:'Thunder Pike', kind:'projectile', cd:1.2, cost:{mana:14},  dmg:26, scale:'intelligence', speed:520, size:9, pierce:1, stun:.4, color:'#ffe95a', rar:3, desc:'Fires a projectile for 26 base damage. Pierces 1 enemies. Applies stun 1s.' });
S({ id:'lavaburst',   name:'Lava Burst',   kind:'nova',       cd:3.0, cost:{mana:15},  dmg:24, scale:'intelligence', radius:135, burn:4, color:'#ff7031', rar:3, desc:'Detonates around you: 24 base damage in a 135px radius. Applies burn stacks.' });
S({ id:'avalanche',   name:'Avalanche',    kind:'strike',     cd:3.2, cost:{mana:16},  dmg:16, scale:'intelligence', count:3, radius:75, delay:.3, stun:.5, color:'#c8c8d8', rar:3, desc:'4 delayed blasts strike the cursor area (16 base each). Applies stun 0.9s.' });
S({ id:'bonewall',    name:'Bone Wall',    kind:'wall',       cd:3.8, cost:{mana:14},  segs:6, wallDur:7, color:'#e0d8c8', rar:3, desc:'A wall of 6 segments at the cursor, lasting 7s. Enemies near each segment are stricken with fear. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'mirrormist',  name:'Mirror Mist',  kind:'cloud',      cd:3.2, cost:{mana:14},  dmg:8,  scale:'intelligence', radius:100, ticks:6, duration:3, curse:3, color:'#b8c8e8', rar:3, desc:'A zone at the cursor: 6 pulses of 8 base damage over 3s. Applies curse 3s.' });
S({ id:'bloodritual', name:'Blood Ritual', kind:'buff',       cd:10,  cost:{endurance:12}, buff:'rage', dur:6, amount:.4, color:'#d84a5a', rar:3, desc:'Grants Rage: +40% force for 6s.' });
S({ id:'cryptcall',   name:'Crypt Call',   kind:'summon',     cd:8,   cost:{mana:18},  summon:'grave_brute', count:1, color:'#8a7a9a', rar:3, desc:'Summons 1× Grave Brute that fights for you.' });
S({ id:'fenpipers',   name:'Fen Pipers',   kind:'summon',     cd:8,   cost:{mana:17},  summon:'fen_wisp', count:2, color:'#7ad8a0', rar:3, desc:'Summons 2× Marsh Wisp that fight for you.' });
S({ id:'soulcleave',  name:'Soul Cleave',  kind:'melee',      cd:1.4, cost:{endurance:11}, dmg:28, scale:'force', arc:2.0, reach:92, color:'#c090d8', rar:3, desc:'A melee sweep that strikes every enemy in a 92px arc for 28 base damage.' });
S({ id:'glacierspike',name:'Glacier Spike',kind:'projectile', cd:1.3, cost:{mana:14},  dmg:24, scale:'intelligence', speed:380, size:10, chill:2.5, color:'#9ad8ff', rar:3, desc:'Fires a projectile for 24 base damage. Applies chill 2.5s.' });
S({ id:'staticfield', name:'Static Field', kind:'cloud',      cd:3.4, cost:{mana:15},  dmg:7,  scale:'intelligence', radius:110, ticks:6, duration:2.5, color:'#f2e88a', rar:3, desc:'A zone at the cursor: 6 pulses of 7 base damage over 2.5s.' });
S({ id:'warhorn',     name:'Warhorn',      kind:'buff',       cd:11,  cost:{endurance:12}, buff:'rage', dur:5, amount:.3, color:'#e8a04a', rar:3, desc:'Grants Rage: +30% force for 5s.' });
S({ id:'gravewalk',   name:'Gravewalk',    kind:'dash',       cd:2.4, cost:{mana:13},  dashDist:280, dmg:18, scale:'intelligence', curse:2, color:'#a8b8d8', rar:3, desc:'Dashes 280px forward. Hits enemies you pass for 18 base. Applies curse 3s.' });
S({ id:'sunflare',    name:'Sunflare',     kind:'strike',     cd:2.8, cost:{mana:15},  dmg:18, scale:'intelligence', count:2, radius:70, delay:.25, burn:3, color:'#ffcf4a', rar:3, desc:'4 delayed blasts strike the cursor area (18 base each). Applies burn stacks.' });
S({ id:'venomring',   name:'Venom Ring',   kind:'nova',       cd:3.0, cost:{mana:14},  dmg:18, scale:'intelligence', radius:125, dot:5, color:'#9ac83a', rar:3, desc:'Detonates around you: 18 base damage in a 125px radius. Applies poison stacks.' });
S({ id:'icepivot',    name:'Ice Pivot',    kind:'leap',       cd:2.6, cost:{mana:13},  leapDist:240, radius:80, dmg:16, scale:'intelligence', chill:1.5, color:'#a8e0ff', rar:3, desc:'Leaps 240px forward and slams: 16 base damage in a 80px radius.' });
S({ id:'hexchain',    name:'Hex Chain',    kind:'chain',      cd:2.4, cost:{mana:15},  dmg:14, scale:'intelligence', jumps:4, curse:2, color:'#b86ad8', rar:3, desc:'Lightning arcs from you to up to 4 enemies, dealing 14 base on the first hit and −15% per bounce. Applies curse 3s.' });
S({ id:'bastion',     name:'Bastion',      kind:'wall',       cd:4.0, cost:{mana:16},  segs:6, wallDur:8, block:1, color:'#c8b088', rar:3, desc:'A wall of 6 segments at the cursor, lasting 8s. Blocks passage. The ground around it is bog-slow: enemies near each segment are chilled. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'nightmare',   name:'Nightmare',    kind:'projectile', cd:1.5, cost:{mana:14},  dmg:20, scale:'intelligence', speed:340, size:11, fear:2, curse:2, color:'#7a5ac8', rar:3, desc:'Fires a projectile for 20 base damage. Applies fear 2s, curse 3s.' });
S({ id:'mendfield',   name:'Mendfield',    kind:'cloud',      cd:3.6, cost:{mana:16},  healCloud:60, radius:100, duration:3, ticks:5, color:'#8fe89f', rar:3, desc:'A 3s zone that heals you undefined per pulse while you stand in it.' });
/* ---- cool (rar 4) ---- */
S({ id:'sawstorm',    name:'Saw Storm',    kind:'orbit',      cd:6,   cost:{mana:20},  dmg:14, scale:'force', count:4, radius:95, duration:5, color:'#c8d8e8', rar:4, desc:'4 blades orbit you for 5s, hitting anything close for 14 base per touch.' });
S({ id:'wyrmfire',    name:'Wyrmfire',     kind:'projectile', cd:1.4, cost:{mana:18},  dmg:30, scale:'intelligence', speed:420, size:11, burn:5, pierce:1, color:'#ff8a2a', rar:4, desc:'Fires a projectile for 30 base damage. Pierces 1 enemies. Applies burn stacks.' });
S({ id:'glaciersurge',name:'Glacier Surge',kind:'nova',       cd:3.4, cost:{mana:20},  dmg:30, scale:'intelligence', radius:150, chill:2.5, stun:.6, color:'#8ad8ff', rar:4, desc:'Detonates around you: 30 base damage in a 150px radius. Applies chill 2.6s, stun 1.3s.' });
S({ id:'quakestamp',  name:'Quake Stamp',  kind:'strike',     cd:3.4, cost:{mana:20},  dmg:20, scale:'force', count:4, radius:80, delay:.25, knock:40, color:'#b8a888', rar:4, desc:'5 delayed blasts strike the cursor area (20 base each).' });
S({ id:'thornprison', name:'Thorn Prison', kind:'wall',       cd:4.2, cost:{mana:19},  segs:8, wallDur:6, dot:6, color:'#6ab84a', rar:4, desc:'A wall of 8 segments at the cursor, lasting 6s. Applies poison stacks. Its presence mends you while you stand near it. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'ravenousmist',name:'Ravenous Mist',kind:'cloud',      cd:3.8, cost:{mana:19},  dmg:10, scale:'intelligence', radius:105, ticks:7, duration:3, dot:6, color:'#8a6a9a', rar:4, desc:'A zone at the cursor: 7 pulses of 10 base damage over 3s. Applies poison stacks.' });
S({ id:'ghoulpack',   name:'Ghoul Pack',   kind:'summon',     cd:9,   cost:{mana:22},  summon:'skel_minion', count:3, minionDmgMult:.9, color:'#c8c0b0', rar:4, desc:'Summons 3× Skeleton that fight for you.' });
S({ id:'stormbrand',  name:'Storm Brand',  kind:'chain',      cd:2.6, cost:{mana:18},  dmg:18, scale:'intelligence', jumps:5, stun:.3, color:'#ffe95a', rar:4, desc:'Lightning arcs from you to up to 5 enemies, dealing 18 base on the first hit and −15% per bounce. Applies stun 1.9s.' });
S({ id:'voidstep',    name:'Voidstep',     kind:'blink',      cd:3.0, cost:{mana:18},  blinkDist:400, color:'#8a5ad8', rar:4, desc:'Teleports 400px forward.' });
S({ id:'crimsonedge', name:'Crimson Edge', kind:'melee',      cd:1.5, cost:{endurance:13}, dmg:34, scale:'force', arc:1.8, reach:95, critBonus:15, color:'#e03a5a', rar:4, desc:'A melee sweep that strikes every enemy in a 95px arc for 34 base damage. +15% crit chance.' });
S({ id:'cyclonelance',name:'Cyclone Lance',kind:'projectile', cd:1.5, cost:{mana:19},  dmg:26, scale:'intelligence', count:2, spread:.15, speed:500, knock:50, color:'#a8e8ff', rar:4, desc:'Fires 5 projectiles (26 base each) in a spread. Knocks back.' });
S({ id:'sanctifiedground', name:'Sanctified Ground', kind:'cloud', cd:4.0, cost:{mana:21}, healCloud:90, radius:110, duration:4, ticks:6, color:'#ffe9a0', rar:4, desc:'A 4s zone that heals you undefined per pulse while you stand in it.' });
S({ id:'runeshield',  name:'Runeshield',   kind:'buff',       cd:12,  cost:{endurance:14}, buff:'stoneskin', dur:7, amount:.5, color:'#a8c8d8', rar:4, desc:'Grants Stoneskin: +50% armor for 7s.' });
S({ id:'frenzy',      name:'Frenzy',       kind:'buff',       cd:12,  cost:{endurance:14}, buff:'rage', dur:6, amount:.45, color:'#ff5a4a', rar:4, desc:'Grants Rage: +45% force for 6s.' });
S({ id:'cometfall',   name:'Cometfall',    kind:'strike',     cd:4.0, cost:{mana:22},  dmg:45, scale:'intelligence', count:1, radius:110, delay:.5, burn:4, shake:.3, color:'#ffb04a', rar:4, desc:'5 delayed blasts strike the cursor area (45 base each). Applies burn stacks.' });
S({ id:'webveil',     name:'Webveil',      kind:'cloud',      cd:3.8, cost:{mana:18},  dmg:6,  scale:'intelligence', radius:115, ticks:6, duration:3, chill:2, color:'#d8d8e8', rar:4, desc:'A zone at the cursor: 6 pulses of 6 base damage over 3s. Applies chill 2.8s.' });
S({ id:'spectrallance',name:'Spectral Lance',kind:'projectile',cd:1.5, cost:{mana:20},  dmg:30, scale:'intelligence', speed:460, size:10, pierce:2, color:'#b8a8ff', rar:4, desc:'Fires a projectile for 30 base damage. Pierces 2 enemies.' });
S({ id:'ironmaiden',  name:'Iron Maiden',  kind:'mine',       cd:4.0, cost:{mana:20},  dmg:40, scale:'intelligence', radius:100, dot:8, stun:.8, color:'#8a8a9a', rar:4, desc:'Plants a mine at the cursor; it erupts for 40 base in a 100px radius when an enemy nears it (or after 12s). Applies poison stacks, stun 1.6s.' });
S({ id:'maelstromcage',name:'Maelstrom Cage',kind:'wall',      cd:4.2, cost:{mana:20},  segs:7, wallDur:7, chill:2, color:'#5a9ad8', rar:4, desc:'A wall of 7 segments at the cursor, lasting 7s. Applies chill. Enemies near each segment are chilled by the cold it radiates. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'ashenleap',   name:'Ashen Leap',   kind:'leap',       cd:3.2, cost:{mana:18},  leapDist:280, radius:95, dmg:26, scale:'intelligence', burn:4, color:'#c8785a', rar:4, desc:'Leaps 280px forward and slams: 26 base damage in a 95px radius. Applies burn stacks.' });
/* ---- amazing (rar 5) ---- */
S({ id:'drakonid',    name:'Drakonid',     kind:'summon',     cd:10,  cost:{mana:26},  summon:'imp_minion', count:3, minionDmgMult:1.2, color:'#ff7031', rar:5, desc:'Summons 3× Imp that fight for you. +20% damage. Their hits apply burn.' });
S({ id:'judgment',    name:'Judgment',     kind:'strike',     cd:4.2, cost:{mana:26},  dmg:35, scale:'intelligence', count:3, radius:90, delay:.3, burn:3, shake:.3, color:'#ffd85a', rar:5, desc:'10 delayed blasts strike the cursor area (35 base each). Applies burn stacks.' });
S({ id:'oblivionlance',name:'Oblivion Lance',kind:'projectile',cd:1.7, cost:{mana:25},  dmg:42, scale:'intelligence', speed:520, size:12, pierce:3, trueDmg:.15, color:'#7a4ad8', rar:5, desc:'Fires a fast projectile for 42 base damage. Pierces 3 enemies. 15% of the damage ignores armor.' });
S({ id:'bloodnova',   name:'Blood Nova',   kind:'nova',       cd:3.8, cost:{mana:24},  dmg:38, scale:'intelligence', radius:160, selfHeal:150, color:'#d82a4a', rar:5, desc:'Detonates around you: 38 base damage in a 160px radius. Heals you 150.' });
S({ id:'tempestcage', name:'Tempest Cage', kind:'wall',       cd:4.4, cost:{mana:25},  segs:9, wallDur:8, dot:5, color:'#8ad8e8', rar:5, desc:'A wall of 9 segments at the cursor, lasting 8s. Applies poison stacks. Gusts shove enemies away from each segment. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'winternight', name:'Winternight',  kind:'cloud',      cd:4.4, cost:{mana:25},  dmg:12, scale:'intelligence', radius:130, ticks:8, duration:4, chill:3, color:'#a8c8f0', rar:5, desc:'A zone at the cursor: 8 pulses of 12 base damage over 4s. Applies chill 3.8s.' });
S({ id:'wildhunt',    name:'Wild Hunt',    kind:'summon',     cd:11,  cost:{mana:27},  summon:'wolf_minion', count:3, minionDmgMult:1.1, color:'#8fa8c8', rar:5, desc:'Summons 3× Spirit Wolf that fight for you. +10% damage. Their hits apply poison.' });
S({ id:'stormcrown',  name:'Storm Crown',  kind:'orbit',      cd:7,   cost:{mana:26},  dmg:18, scale:'intelligence', count:5, radius:105, duration:6, chill:1, color:'#ffe95a', rar:5, desc:'11 blades orbit you for 6s, hitting anything close for 18 base per touch. Applies chill 3.8s.' });
S({ id:'risenlegion', name:'Risen Legion', kind:'summon',     cd:11,  cost:{mana:28},  summon:'skel_minion', count:4, minionHpMult:1.2, color:'#d8d0c0', rar:5, desc:'Summons 4× Skeleton that fight for you. +20% HP. Their hits apply fear.' });
S({ id:'godfist',     name:'Godfist',      kind:'melee',      cd:1.8, cost:{endurance:16}, dmg:45, scale:'force', arc:2.0, reach:100, knock:90, stun:.7, color:'#ffd85a', rar:5, desc:'A melee sweep that strikes every enemy in a 100px arc for 45 base damage. Stuns 2.8s. Knocks back hard.' });
S({ id:'eclipse',     name:'Eclipse',      kind:'nova',       cd:4.2, cost:{mana:26},  dmg:35, scale:'intelligence', radius:170, curse:4, fear:2, color:'#5a4a8a', rar:5, desc:'Detonates around you: 35 base damage in a 170px radius. Applies fear 2.5s, curse 4s.' });
S({ id:'infernogate', name:'Inferno Gate', kind:'wall',       cd:4.6, cost:{mana:27},  segs:10, wallDur:9, burn:6, color:'#ff5a2a', rar:5, desc:'A wall of 10 segments at the cursor, lasting 9s. Applies burn stacks. The air around it ignites: enemies near each segment gain burn stacks. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'timestutter', name:'Timestutter',  kind:'buff',       cd:13,  cost:{mana:26},  buff:'haste', dur:8, amount:.5, color:'#a8e8d8', rar:5, desc:'Grants Haste: +50% movement speed for 8s.' });
S({ id:'lifebloom',   name:'Lifebloom',    kind:'heal',       cd:4.0, cost:{mana:24},  heal:500, scale:'intelligence', hot:60, hotDur:5, color:'#8fe89f', rar:5, desc:'Restores 500 HP instantly, then 60/s for 5s.' });
S({ id:'soulpyre',    name:'Soulpyre',     kind:'cloud',      cd:4.4, cost:{mana:26},  dmg:14, scale:'intelligence', radius:120, ticks:7, duration:3.5, dot:7, boom:60, color:'#c86aff', rar:5, desc:'A zone at the cursor: 7 pulses of 14 base damage over 3.5s. Applies poison stacks. Ends in a shockwave.' });
S({ id:'gravitywell', name:'Gravity Well', kind:'mine',       cd:4.4, cost:{mana:25},  dmg:45, scale:'intelligence', radius:130, stun:1.2, color:'#6a5a9a', rar:5, desc:'Plants a mine at the cursor; it erupts for 45 base in a 130px radius when an enemy nears it (or after 12s). Applies stun 2.5s.' });
S({ id:'trollblood',  name:'Trollblood',   kind:'heal',       cd:5.0, cost:{mana:22},  heal:350, scale:'intelligence', hot:50, hotDur:6, color:'#9ac86a', rar:5, desc:'Restores 350 HP instantly, then 50/s for 6s.' });
S({ id:'voidrain',    name:'Voidrain',     kind:'projectile', cd:1.9, cost:{mana:25},  dmg:16, scale:'intelligence', count:6, spread:.5, speed:400, size:7, curse:2, color:'#8a6ad8', rar:5, desc:'Fires 11 projectiles (16 base each) in a spread. Applies curse 4s.' });
S({ id:'miragestep',  name:'Miragestep',   kind:'dash',       cd:2.8, cost:{mana:22},  dashDist:340, dmg:24, scale:'intelligence', invuln:.8, color:'#c8a8e8', rar:5, desc:'Dashes 340px forward. Hits enemies you pass for 24 base. Untouchable for 0.8s.' });
S({ id:'crusade',     name:'Crusade',      kind:'buff',       cd:13,  cost:{mana:26},  buff:'blessing', dur:8, amount:.5, color:'#ffe9a0', rar:5, desc:'Grants Blessing: +50% armor and magic armor for 8s.' });
/* ---- crazy (rar 6) ---- */
S({ id:'sunwrath',    name:'Sunwrath',     kind:'strike',     cd:4.6, cost:{mana:32},  dmg:38, scale:'intelligence', count:5, radius:100, delay:.2, burn:6, shake:.4, color:'#ffcf4a', rar:6, desc:'13 delayed blasts strike the cursor area (38 base each). Applies burn stacks.' });
S({ id:'voidtide',    name:'Voidtide',     kind:'nova',       cd:4.6, cost:{mana:32},  dmg:48, scale:'intelligence', radius:200, curse:5, knock:80, color:'#6a4ad8', rar:6, desc:'Detonates around you: 48 base damage in a 200px radius. Applies curse 5s. Hurls enemies back.' });
S({ id:'bedlam',      name:'Bedlam',       kind:'chain',      cd:3.2, cost:{mana:30},  dmg:26, scale:'intelligence', jumps:6, fear:2, color:'#b86ad8', rar:6, desc:'Lightning arcs from you to up to 6 enemies, dealing 26 base on the first hit and −15% per bounce. Applies fear 3.1s.' });
S({ id:'worldtree',   name:'Worldtree',    kind:'summon',     cd:12,  cost:{mana:34},  summon:'golem_minion', count:2, minionHpMult:1.5, color:'#8ac88a', rar:6, desc:'Summons 2× Golem that fight for you. +50% HP. Their hits apply poison.' });
S({ id:'frostrequiem',name:'Frost Requiem',kind:'nova',       cd:4.8, cost:{mana:33},  dmg:44, scale:'intelligence', radius:180, chill:4, stun:1, color:'#9ad8ff', rar:6, desc:'Detonates around you: 44 base damage in a 180px radius. Applies chill 4.3s, stun 4.3s.' });
S({ id:'infernalswarm',name:'Infernal Swarm',kind:'summon',    cd:11,  cost:{mana:32},  summon:'bat_minion', count:6, minionDmgMult:1.2, color:'#ff8a4a', rar:6, desc:'Summons 6× Bat that fight for you. +20% damage. Their hits apply burn.' });
S({ id:'chronoclasm', name:'Chronoclasm',  kind:'nova',       cd:4.8, cost:{mana:33},  dmg:40, scale:'intelligence', radius:190, chill:3, stun:1.5, color:'#a8ffd8', rar:6, desc:'Detonates around you: 40 base damage in a 190px radius. Applies chill 4.5s, stun 3.9s.' });
S({ id:'divinewall',  name:'Divine Wall',  kind:'wall',       cd:5.0, cost:{mana:34},  segs:12, wallDur:10, dmg:16, burn:10, block:1, color:'#ffe9a0', rar:6, desc:'A long rampart of scripture that blocks the way and sears holy fire into anything that touches it. Its presence mends you while you stand near it. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'soulforge',   name:'Soulforge',    kind:'orbit',      cd:8,   cost:{mana:33},  dmg:22, scale:'intelligence', count:6, radius:110, duration:8, color:'#c86aff', rar:6, desc:'14 blades orbit you for 8s, hitting anything close for 22 base per touch.' });
S({ id:'bloodfeast',  name:'Bloodfeast',   kind:'drain',      cd:2.6, cost:{mana:28},  dmg:55, scale:'intelligence', speed:360, size:13, leech:1.2, color:'#e02a5a', rar:6, desc:'Fires a draining bolt for 55 base that heals you for 120% of the damage dealt.' });
S({ id:'entropyveil', name:'Entropyveil',  kind:'cloud',      cd:4.8, cost:{mana:32},  dmg:16, scale:'intelligence', radius:140, ticks:9, duration:4, dot:9, curse:3, color:'#7a5a9a', rar:6, desc:'A zone at the cursor: 9 pulses of 16 base damage over 4s. Applies poison stacks, curse 6s.' });
S({ id:'titanleap',   name:'Titanleap',    kind:'leap',       cd:4.2, cost:{mana:30},  leapDist:340, radius:120, dmg:45, scale:'force', knock:100, shake:.4, color:'#c8b088', rar:6, desc:'Leaps 340px forward and slams: 45 base damage in a 120px radius. Knocks back. Shakes the screen.' });
S({ id:'lightningcrown',name:'Lightning Crown',kind:'orbit',    cd:7.5, cost:{mana:32},  dmg:20, scale:'intelligence', count:7, radius:115, duration:6, burn:3, color:'#ffe95a', rar:6, desc:'16 blades orbit you for 6s, hitting anything close for 20 base per touch. Applies burn stacks.' });
S({ id:'plaguespreader',name:'Plaguespreader',kind:'summon',   cd:11,  cost:{mana:33},  summon:'void_bat', count:5, minionDmgMult:1.3, color:'#6b4a9a', rar:6, desc:'Summons 5× Voidling that fight for you. +30% damage. Their hits apply fear.' });
S({ id:'eternalflame',name:'Eternal Flame',kind:'cloud',      cd:5.0, cost:{mana:34},  dmg:18, scale:'intelligence', radius:130, ticks:10, duration:5, burn:8, color:'#ff9a2a', rar:6, desc:'A zone at the cursor: 10 pulses of 18 base damage over 5s. Applies burn stacks. Applies burn stacks.' });
S({ id:'lastjudgment',name:'Last Judgment',kind:'strike',     cd:4.8, cost:{mana:34},  dmg:40, scale:'intelligence', count:6, radius:110, delay:.25, curse:4, fear:2, color:'#d8c8ff', rar:6, desc:'14 delayed blasts strike the cursor area (40 base each). Applies fear 4s, curse 6s.' });
S({ id:'mirrorblade', name:'Mirrorblade',  kind:'summon',     cd:11,  cost:{mana:33},  summon:'skel_archer', count:3, minionDmgMult:1.4, color:'#b8c8e8', rar:6, desc:'Summons 3× Bone Archer that fight for you. +40% damage. Their hits apply curse.' });
S({ id:'voidmaw',     name:'Voidmaw',      kind:'mine',       cd:4.8, cost:{mana:32},  dmg:60, scale:'intelligence', radius:150, stun:1.2, fear:2, color:'#4a3a8a', rar:6, desc:'Plants a mine at the cursor; it erupts for 60 base in a 150px radius when an enemy nears it (or after 12s). Applies stun 4.3s, fear 3.8s.' });
S({ id:'angelsbreath',name:'Angel\u2019s Breath', kind:'heal', cd:5.0, cost:{mana:34},  heal:800, scale:'intelligence', hot:100, hotDur:6, color:'#fff2c8', rar:6, desc:'Restores 800 HP instantly, then 100/s for 6s.' });
S({ id:'timestrike',  name:'Timestrike',   kind:'dash',       cd:3.6, cost:{mana:30},  dashDist:400, dmg:50, scale:'force', invuln:1, chill:2, color:'#a8ffd8', rar:6, desc:'Dashes 400px forward. Hits enemies you pass for 50 base. Untouchable for 1s. Applies chill 4.3s.' });
/* ---- MOTHERFUCKER (rar 7) ---- */
S({ id:'olympus',     name:'Olympus',      kind:'strike',     cd:5.2, cost:{mana:40},  dmg:55, scale:'intelligence', count:8, radius:120, delay:.2, burn:5, shake:.5, color:'#ffe95a', rar:7, desc:'18 delayed blasts strike the cursor area (55 base each). Applies burn stacks.' });
S({ id:'voiddevourer',name:'Void Devourer',kind:'nova',       cd:5.2, cost:{mana:42},  dmg:65, scale:'intelligence', radius:230, trueDmg:.25, curse:5, color:'#5a3a9a', rar:7, desc:'Detonates around you: 65 base damage in a 230px radius. 25% ignores armor. Applies curse 6s.' });
S({ id:'bloodlegion', name:'Blood Legion', kind:'summon',     cd:13,  cost:{mana:42},  summon:'skel_minion', count:6, minionDmgMult:1.5, minionHpMult:1.3, color:'#e0c8c8', rar:7, desc:'Summons 6× Skeleton that fight for you. +30% HP. +50% damage. Their hits apply fear.' });
S({ id:'glacialera',  name:'Glacial Era',  kind:'cloud',      cd:5.4, cost:{mana:40},  dmg:20, scale:'intelligence', radius:160, ticks:12, duration:6, chill:5, color:'#b8e0ff', rar:7, desc:'A zone at the cursor: 12 pulses of 20 base damage over 6s. Applies chill 5.7s.' });
S({ id:'sunscourge',  name:'Sunscourge',   kind:'nova',       cd:5.2, cost:{mana:42},  dmg:60, scale:'intelligence', radius:210, burn:10, stun:1, color:'#ffb02a', rar:7, desc:'Detonates around you: 60 base damage in a 210px radius. Applies burn stacks, stun 4.9s.' });
S({ id:'wyrmtail',    name:'Wyrmtail',     kind:'melee',      cd:2.0, cost:{endurance:18}, dmg:65, scale:'force', arc:3.4, reach:120, burn:6, knock:120, color:'#ff8a2a', rar:7, desc:'A melee sweep that strikes every enemy in a 120px arc for 65 base damage. Knocks back hard. Applies burn stacks.' });
S({ id:'doomherald',  name:'Doom Herald',  kind:'chain',      cd:3.4, cost:{mana:38},  dmg:32, scale:'intelligence', jumps:7, curse:5, fear:2, color:'#a84ad8', rar:7, desc:'Lightning arcs from you to up to 7 enemies, dealing 32 base on the first hit and −15% per bounce. Applies fear 5.5s, curse 7s.' });
S({ id:'aeonprison',  name:'Aeon Prison',  kind:'wall',       cd:5.4, cost:{mana:42},  segs:12, wallDur:12, chill:3, block:1, color:'#a8e8d8', rar:7, desc:'A wall of 12 segments at the cursor, lasting 12s. Applies chill. Blocks passage. Time drags near it: enemies close to each segment are chilled. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'reaperharvest',name:'Reaper Harvest',kind:'orbit',     cd:8.5, cost:{mana:40},  dmg:26, scale:'intelligence', count:8, radius:120, duration:9, color:'#d8c8e8', rar:7, desc:'17 blades orbit you for 9s, hitting anything close for 26 base per touch.' });
S({ id:'godhand',     name:'Godhand',      kind:'melee',      cd:2.2, cost:{endurance:20}, dmg:70, scale:'force', slap:1, arc:2.4, reach:110, knock:100, stun:.8, color:'#ffe9a0', rar:7, desc:'A giant divine hand slaps down through a 110px arc, striking every enemy its palm touches for 70 base damage. Stuns 5.9s. Knocks back hard.' });
S({ id:'nightfall',   name:'Nightfall',    kind:'nova',       cd:5.2, cost:{mana:40},  dmg:58, scale:'intelligence', radius:220, fear:4, curse:5, chill:2, color:'#3a2a6a', rar:7, desc:'Detonates around you: 58 base damage in a 220px radius. Applies chill 5.5s, fear 4.6s, curse 7s.' });
S({ id:'titansblood', name:'Titanblood',   kind:'buff',       cd:15,  cost:{endurance:20}, buff:'stoneskin', dur:10, amount:.8, color:'#c8a878', rar:7, desc:'Grants Stoneskin: +80% armor for 10s.' });
S({ id:'angelchoir',  name:'Angel Choir',  kind:'heal',       cd:6.0, cost:{mana:42},  heal:1200, scale:'intelligence', hot:150, hotDur:8, color:'#fff8d8', rar:7, desc:'Restores 1200 HP instantly, then 150/s for 8s.' });
S({ id:'voidrift',    name:'Voidrift',     kind:'blink',      cd:3.6, cost:{mana:36},  blinkDist:520, dmg:58, radius:150, curse:7, color:'#6a4ad8', rar:7, desc:'Rip through the void: both mouths of the rift erupt for heavy damage and curse everything caught in them.' });
S({ id:'stormborn',   name:'Stormborn',    kind:'summon',     cd:12,  cost:{mana:40},  summon:'fen_wisp', count:5, minionDmgMult:1.5, color:'#7ad8ff', rar:7, desc:'Summons 5× Marsh Wisp that fight for you. +50% damage. Their hits apply poison.' });
S({ id:'hellrift',    name:'Hellrift',     kind:'wall',       cd:5.4, cost:{mana:42},  segs:14, wallDur:10, burn:10, color:'#ff3a2a', rar:7, desc:'A wall of 14 segments at the cursor, lasting 10s. Applies burn stacks. The air around it ignites: enemies near each segment gain burn stacks. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'bonereaper',  name:'Bonereaper',   kind:'strike',     cd:5.0, cost:{mana:40},  dmg:50, scale:'intelligence', count:7, radius:115, delay:.2, curse:4, color:'#e8e0d0', rar:7, desc:'18 delayed blasts strike the cursor area (50 base each). Applies curse 7s.' });
S({ id:'gravitycrush',name:'Gravity Crush',kind:'mine',       cd:5.2, cost:{mana:40},  dmg:75, scale:'intelligence', radius:170, stun:2, fear:2, color:'#5a4a8a', rar:7, desc:'Plants a mine at the cursor; it erupts for 75 base in a 170px radius when an enemy nears it (or after 12s). Applies stun 5.1s, fear 4s.' });
S({ id:'timewraiths', name:'Timewraiths',  kind:'summon',     cd:12,  cost:{mana:40},  summon:'void_bat', count:6, minionDmgMult:1.4, color:'#8a6ad8', rar:7, desc:'Summons 6× Voidling that fight for you. +40% damage. Their hits apply poison.' });
S({ id:'executioner', name:'Executioner',  kind:'dash',       cd:4.0, cost:{endurance:20}, dashDist:420, dmg:70, scale:'force', invuln:1.2, curse:3, color:'#e02a4a', rar:7, desc:'Dashes 420px forward. Hits enemies you pass for 70 base. Untouchable for 1.2s. Applies curse 8s.' });
/* ---- GODLY!! (rar 8) ---- */
S({ id:'omegapoint',  name:'Omega Point',  kind:'nova',       cd:6.0, cost:{mana:50},  dmg:80, scale:'intelligence', radius:700, trueDmg:.3, curse:6, fear:3, stun:1.5, omega:1, color:'#ffd700', rar:8, desc:'Time freezes across the whole map while a golden Omega symbol blooms out of you, swelling fast to cover everything and vibrating until it bursts: every enemy takes 80 base damage (30% ignores armor), stunned, fearful and cursed.' });
S({ id:'ragnarok',    name:'Ragnarok',     kind:'strike',     cd:6.0, cost:{mana:52},  dmg:60, scale:'intelligence', count:10, radius:260, delay:.2, stagger:1.0, spread:400, burn:12, stun:1.5, color:'#ff9a2a', rar:8, desc:'24 implosions hammer a huge area around the cursor, landing one second apart from the sky (60 base each, huge blast radius). Applies burn stacks, stun 7.7s.' });
S({ id:'worldserpent',name:'Worldserpent', kind:'summon',     cd:15,  cost:{mana:55},  summon:'golem_minion', count:3, minionHpMult:2, minionDmgMult:1.8, lifeBonus:36, color:'#7ac8b8', rar:8, desc:'Summons 3× Golem that fight for you. +100% HP. +80% damage. Their hits apply poison. Lasts 36s longer.' });
S({ id:'eternity',    name:'Eternity',     kind:'heal',       cd:8.0, cost:{mana:55},  heal:2500, scale:'intelligence', hot:250, hotDur:20, buff:'blessing', buffDur:20, color:'#7dffb0', rar:8, desc:'Restores 2500 HP instantly, then 250/s for 20s. Grants Blessing for 20s.' });
S({ id:'lightyears',  name:'Lightyears',   kind:'dash',       cd:4.5, cost:{mana:48},  dashDist:600, dmg:100, scale:'force', invuln:2.5, chill:3, color:'#d8ffff', rar:8, desc:'Dashes 600px forward. Hits enemies you pass for 100 base. Untouchable for 2.5s. Applies chill 5.5s.' });
S({ id:'blackhole',   name:'Black Hole',   kind:'mine',       cd:6.0, cost:{mana:52},  dmg:90, scale:'intelligence', radius:560, stun:3, fear:4, color:'#2a1a4a', rar:8, desc:'Plants a mine at the cursor; it erupts for 90 base in a 560px radius when an enemy nears it (or after 12s). Applies stun 5.4s, fear 4.1s.' });
S({ id:'heavenfall',  name:'Heavenfall',   kind:'cloud',      cd:6.5, cost:{mana:52},  dmg:25, scale:'intelligence', healCloud:200, radius:560, duration:30, ticks:30, color:'#fff2c8', rar:8, desc:'A 30s zone that heals you undefined per pulse while you stand in it. Also burns enemies (25 per pulse).' });
S({ id:'godwrath',    name:'Godwrath',     kind:'judgment',   cd:4.0, cost:{mana:48},  dmg:2500, scale:'intelligence', sclPow:5, cdOverride:40, targets:20, healBase:100, healOnDmg:1, color:'#ffe95a', rar:8, desc:'Beams of judgment light fall from the top of the room onto the 20 nearest enemies, each hit for 2500 base damage, and burst on impact. Heals you 100 plus 5× your Intelligence plus every point of damage dealt.' });
S({ id:'antimat',     name:'Antimatter',   kind:'antimat',    cd:2.2, cost:{mana:50},  dmg:45, scale:'intelligence', count:24, charge:1.1, zigAmp:.55, zigFreq:11, speed:460, size:9, pierce:6, trueDmg:.25, radius:150, color:'#2a2440', rar:8, desc:'Charges a zone of dark antimatter around you for 1.1s while reality cracks, then erupts: 24 zig-zagging black shining missiles burst in all directions, 45 base each. Pierces 6 enemies. 25% of the damage ignores armor.' });
S({ id:'finalword',   name:'Final Word',   kind:'melee',      cd:2.6, cost:{endurance:40}, dmg:110, scale:'force', arc:6.3, reach:200, knock:200, stun:1.2, color:'#ffd700', rar:8, desc:'A melee sweep that strikes every enemy in a 200px arc for 110 base damage. Stuns 6.4s. Knocks back hard.' });
S({ id:'aeonstorm',    name:'Aeonstorm',     kind:'cloud',      cd:7.0, cost:{mana:55},  dmg:40, scale:'intelligence', radius:460, duration:25, ticks:25, stun:.4, chill:1, color:'#9adcff', rar:7, desc:'A zone at the cursor: 25 pulses of 40 base damage over 25s. Applies chill 5.1s, stun 6.1s.' });
S({ id:'singularity',  name:'Singularity',   kind:'cloud',      cd:8.0, cost:{mana:65},  dmg:25, scale:'intelligence', radius:480, duration:12, ticks:12, pull:240, maxHpDmg:.045, color:'#4a2a7a', rar:8, desc:'A zone at the cursor: 12 pulses of 25 base damage over 12s.' });
S({ id:'bladetempest', name:'Bladetempest',  kind:'orbit',      cd:8.0, cost:{mana:55},  dmg:30, scale:'force', count:8, radius:140, duration:20, bleed:.01, bleedDur:4, color:'#c8d8e8', rar:7, desc:'17 blades orbit you for 20s, hitting anything close for 30 base per touch.' });
S({ id:'phasefrenzy',  name:'Phase Frenzy',  kind:'blinkstorm', cd:9.0, cost:{mana:50},  dmg:55, scale:'intelligence', count:6, interval:.8, radius:130, burn:4, color:'#b88aff', rar:7, desc:'Phase frenzy: you flash 17 times, and every departure AND arrival detonates for 55 base in a 130px radius.' });
S({ id:'thornspire',   name:'Thorn Spire',   kind:'summon',     cd:10,  cost:{mana:26},  summon:'thorn_spire', count:2, lifeBonus:10, color:'#6ab84a', rar:5, desc:'Summons 2× Thorn Spire that fight for you. Their hits apply poison. Lasts 10s longer.' });
S({ id:'wallofsouls',  name:'Wall of Souls', kind:'wall',       cd:9.0, cost:{mana:40},  dmg:16, scale:'intelligence', segs:12, wallDur:18, pull:170, dot:8, color:'#a88ad8', rar:6, desc:'A wall of 12 segments at the cursor, lasting 18s. Deals 16 to anything touching it. Applies poison stacks. Enemies near each segment are stricken with fear. Lasting, aura reach and aura strength grow with Scale.' });
S({ id:'lavarift',     name:'Lava Rift',     kind:'cloud',      cd:8.0, cost:{mana:42},  dmg:20, scale:'intelligence', radius:150, duration:20, ticks:20, burn:6, minion:'imp_minion', minionEvery:5, color:'#ff5a2a', rar:6, desc:'A zone at the cursor: 20 pulses of 20 base damage over 20s. Applies burn stacks. Applies burn stacks.' });
S({ id:'cometstorm',   name:'Cometstorm',    kind:'cloud',      cd:10,  cost:{mana:70},  dmg:110, scale:'intelligence', radius:380, duration:30, burn:8, boom:5, comet:1, color:'#ff8a3a', rar:8, desc:'Comets rain over a huge zone for 30s: every 1-4s a meteor falls slowly from the sky, and on impact a big ring of fire spreads all the way to the edge of the zone, dealing 110 base damage and piling burn stacks on every enemy it touches. Ends in a shockwave.' });
S({ id:'leviathanwave',name:'Leviathan Wave',kind:'projectile', cd:7.0, cost:{mana:38},  dmg:60, scale:'intelligence', size:46, speed:250, pierce:99, knock:150, chill:2, selfHeal:250, color:'#5aa8d8', rar:6, desc:'Fires a fast projectile for 60 base damage. Pierces everything in its path. Applies chill 4s. Knocks back.' });
S({ id:'windingroot',  name:'Winding Root',  kind:'projectile', cd:8.0, cost:{mana:28},  dmg:8, scale:'intelligence', speed:300, size:14, pierce:99, stun:3.5, dot:8, trail:1, color:'#7fc832', rar:5, desc:'Fires a fast projectile for 8 base damage. Pierces everything in its path. Applies poison stacks, stun 3.5s.' });
S({ id:'cindercone',   name:'Cindercone',    kind:'projectile', cd:4.5, cost:{mana:26},  dmg:16, scale:'intelligence', count:8, spread:.5, speed:430, size:8, pierce:1, burn:7, color:'#ff8a4a', rar:5, desc:'Fires 10 projectiles (16 base each) in a spread. Pierces 1 enemies. Applies burn stacks.' });

/* ------------------- Spell descriptions (shown in every tooltip) -------------------
   One short line per spell. Only used when the def itself has no desc. */
const SPELL_DESC = {
  /* melee */
  slash:'A quick sword arc in front of you.',
  cleave:'A wide, heavy swing that hits everything around.',
  stab:'A fast, precise thrust. Crits more often.',
  whirlwind:'Spin, blades out — hits all around you.',
  shieldbash:'Slam with your shield, stunning the target.',
  execution:'A brutal blow that hits far harder on wounded enemies.',
  riposte:'A swift counter-cut with a high crit chance.',
  crushingblow:'An armor-cracking smash that staggers.',
  reap:'A scything cut that drinks a share of the damage as health.',
  skewer:'A long, narrow thrust reaching far in front.',
  mooncleave:'A cold crescent slash that sets enemies burning.',
  frostedge:'A chilled blade arc that slows whoever it touches.',
  bloodboil:'A burning magic strike that leeches life.',
  vampiretouch:'A grasping melee touch that drains the target\'s life.',
  /* clouds */
  bladestorm:'Blades rain around you, cutting everything inside for a few seconds.',
  meteor:'Calls a meteor after a short delay — one huge impact that shakes the screen.',
  arrowrain:'Arrows pepper an area, striking several times.',
  plaguecloud:'A poisonous haze lingers, poisoning everything inside.',
  /* dashes & blinks */
  charge:'Rush forward, trampling enemies in your path.',
  dash:'A quick burst of speed forward.',
  shadowstep:'Melt through the shadows, briefly untouchable.',
  flamestride:'Dash wreathed in fire, burning everything you pass.',
  phasedash:'Shift out of phase — you cannot be hurt while dashing.',
  riftblink:'Tear a rift and reappear a long distance ahead.',
  blink:'Teleport a short distance toward the cursor.',
  /* projectiles */
  fireball:'A burning bolt that sets enemies on fire.',
  iceshard:'A razor of ice that chills the target.',
  poisonbolt:'Injects a venom that keeps eating at the target.',
  shadowbolt:'A bolt of condensed darkness.',
  voidlance:'A piercing spear of void that passes through ranks of enemies.',
  lightning:'A lightning-fast jolt that pierces the line.',
  arcanemissile:'Three arcane darts fan out toward the cursor.',
  rockthrow:'Hurls a heavy rock, knocking the target senseless.',
  bullet:'A cheap, very quick shot.',
  powerbolt:'A dense bolt of raw power.',
  venomspit:'Spits toxic bile that poisons badly.',
  holybolt:'A searing dart of holy light.',
  frostlance:'A heavy ice lance that chills deeply.',
  magmaball:'A slow blob of magma that burns fiercely.',
  stormarrow:'An electrified arrow that pierces two enemies.',
  skullshot:'A screaming skull that terrifies the target.',
  sunlance:'A lance of dawnlight, fast and punishing.',
  shrapnel:'A burst of five fragments scattering forward.',
  darkorb:'A creeping orb of decay that poisons on contact.',
  deadeye:'A aimed shot with a huge crit bonus.',
  flamewave:'A wall of fire rolling forward, shoving and burning.',
  tidalwave:'A surge of water that pushes enemies back, chilled.',
  sandwave:'A grinding wave of grit that knocks and staggers.',
  sonicwave:'A pressure wave that hurls enemies away.',
  soulwave:'A wave of screaming souls that frightens everything it touches.',
  /* novas */
  frostnova:'An icy blast freezing all nearby enemies.',
  firenova:'A ring of flame erupts around you, igniting everything.',
  holyburst:'A burst of radiance sears the area around you.',
  shockwave:'Slam the ground — a shock stuns everything near.',
  wail:'A dreadful howl that sends enemies fleeing.',
  curse:'Curses all nearby enemies: they deal far less damage.',
  blizzard:'A freezing storm chills everything in a wide ring.',
  emberstorm:'A storm of embers ignites the area around you.',
  thunderclap:'A thunderclap stuns all enemies around you.',
  voidnova:'A devastating implosion of void energy.',
  hallow:'Consecrated ground — the blast heals you as it burns them.',
  /* heals */
  heal:'Mends your wounds on the spot.',
  greaterheal:'A powerful burst of restoration.',
  regen:'A blessing that keeps healing you for several seconds.',
  pray:'Pray — a large heal wrapped in a blessing.',
  mending:'A small, quick patch-up.',
  regenfield:'A field of light that regenerates you while you stand in it.',
  sanctuary:'A strong heal and a blessing of protection.',
  /* drains */
  lifedrain:'A tether that siphons the target\'s life into yours.',
  soulrip:'Rip the soul out of a target — most of the damage comes back as health.',
  /* buffs */
  rage:'Fury floods you: +45% Force for a while.',
  blessing:'A protective ward: +40% Armor and Magic Armor.',
  haste:'The air carries you: +50% movement speed.',
  stoneskin:'Your skin hardens: +50% Armor.',
  warcry:'A rallying cry that stuns foes and hardens your body.',
  berserk:'Total slaughter mode: +60% Force for a short, dangerous while.',
  swiftness:'A lasting tailwind: +45% movement speed for 8s.',
  aegis:'A grand ward: +50% Armor and Magic Armor for 10s.',
  /* summons */
  summon_skel:'Raises a skeleton that fights beside you.',
  summon_wolf:'A spirit wolf hunts at your side.',
  summon_golem:'A stone golem tanks and smashes for you.',
  summon_imp:'A little imp that flings fire.',
  summon_bat:'A swarm of bats harries your enemies.',
  summon_archer:'A skeletal archer picks off foes from afar.',
  summon_wisp:'Marsh wisps spit at whatever comes close.',
  summon_brute:'A grave brute — a massive undead bodyguard.',
  summon_voidling:'Void bats that swarm and bite.',
  /* strikes */
  skyfall:'A bolt of heaven crashes on the spot after a delay.',
  icecomet:'A comet of ice lands after a delay, chilling hard.',
  holypillar:'A pillar of light descends — the blast heals you.',
  rockfall:'A chunk of ceiling drops on the marked spot.',
  shadowrift:'The shadow splits open, terrifying what stands there.',
  poisongeyser:'A geyser of venom erupts, leaving a strong poison.',
  embercrash:'Embers crash down and set the area burning.',
  voidimplosion:'A void pocket collapses — massive damage after a delay.',
  stormcall:'Three lightning bolts strike in succession.',
  /* walls */
  firewall:'A wall of fire that burns everything trying to pass.',
  stonewall:'Raises a solid wall that enemies cannot cross.',
  thornwall:'A hedge of thorns that poisons whoever pushes through.',
  frostwall:'A frozen barrier that chills anyone near it.',
  voidwall:'A curtain of void that sears the touch.',
  lightwall:'A wall of dawnlight that scorching-photos everything passing.',
  /* leaps */
  swordjump:'Leap forward and land blade-first.',
  seismicleap:'A massive leap that stuns everything on landing.',
  shadowpounce:'Pounce from the shadows, spreading fear on landing.',
  cometdive:'Dive like a comet — the impact sets everything burning.',
  /* chains */
  chainlightning:'Lightning arcs between up to four enemies.',
  chainfrost:'Cold jumps from foe to foe, chilling each one.',
  chaincurse:'A curse that leaps between five enemies.',
  chainvenom:'Venom that hops from body to body.',
  /* orbits */
  bladeorbit:'Blades circle you for 6 seconds, cutting what comes close.',
  frostorbit:'Ice shards orbit you, chilling whatever they touch.',
  fireorbit:'Flames circle you, igniting everything near.',
  spiritorbit:'Spirits wheel around you, striking again and again.',
  /* mines */
  firemine:'Plants a mine that erupts in fire when an enemy nears.',
  frostmine:'Plants a mine that freezes in a burst of cold.',
  shockmine:'Plants a mine that detonates with a stunning shock.',
  plaguemine:'Plants a mine that bursts into a poisoned cloud.',
};
for (const id in SPELLS){ const d = SPELLS[id]; if (!d.desc && SPELL_DESC[id]) d.desc = SPELL_DESC[id]; }

/* ------------------- Spell rarity pass (applied once to all spells) -------------------
   A spell's rarity is intrinsic: the more effect stats it has (burn, stun, pierce,
   summons, big raw power...), the rarer it is. Rarer spells also cost more.
   Scrolls inherit their spell's rarity, so rarity shows everywhere a spell does. */
const SPELL_EFFECT_KEYS = ['burn','chill','stun','fear','curse','dot','hot','pierce','count','leech','buff','summon','invuln','execBonus','critBonus','critDmgAdd','novaStun','blinkDist','radius','duration','jumps','knock','wallDur','segs','selfHeal','healCloud','block','trail','pull','maxHpDmg','bleed','minion','interval'];
for (const id in SPELLS){
  const d = SPELLS[id];
  if (d.rar === undefined){
    let score = 0;
    for (const k of SPELL_EFFECT_KEYS) if (d[k]) score++;
    if (d.buff) score++;   // buffs carry amount + duration
    if (d.dmg >= 30 || (d.heal||0) >= 700) score += 2;      // raw power counts too
    else if (d.dmg >= 18 || (d.heal||0) >= 400) score += 1;
    d.rar = clamp(score, 0, RARITIES.length-1);
  }
}

/* ------------------- Elements -------------------
   Eight elements: water, fire, air, earth, life, death, void, time.
   ONLY lame spells are elementless (usable by every body). Every other spell
   carries one or more elements, and a body can only wield spells whose
   elements are all among its own. Elements also bend the spell's behaviour:
   water chills, fire burns, air knocks back, earth staggers, life mends the
   caster, death steals life, void ignores armor (true damage + executes),
   time paralyses and briefly makes the caster untouchable. */
const ELEMENTS = ['water','fire','air','earth','life','death','void','time'];
const ELEMENT_INFO = {
  water:{ name:'Water', icon:'💧', color:'#4a8fd8', desc:'Water: chills enemies, slowing them down.' },
  fire: { name:'Fire',  icon:'🔥', color:'#ff7031', desc:'Fire: sets enemies ablaze.' },
  air:  { name:'Air',   icon:'🌬️', color:'#9adcf0', desc:'Air: hurls enemies backwards.' },
  earth:{ name:'Earth', icon:'🪨', color:'#a08a68', desc:'Earth: staggers enemies with crushing weight.' },
  life: { name:'Life',  icon:'🌿', color:'#7fd48a', desc:'Life: mends you as you strike.' },
  death:{ name:'Death', icon:'💀', color:'#9a5ad8', desc:'Death: steals life from your victims.' },
  void: { name:'Void',  icon:'🕳️', color:'#d84aff', desc:'Void: a share of the damage is true — it ignores armor. Wounds low-health enemies deeply.' },
  time: { name:'Time',  icon:'⏳', color:'#ffe95a', desc:'Time: paralyses enemies for a heartbeat; casting makes you briefly untouchable.' },
};
const ELEMENT_COMBO = {
  'air+fire':  { name:'Storm',        color:'#ffe95a' },
  'earth+water':{ name:'Overgrowth',  color:'#6fae3a' },
  'earth+fire':{ name:'Magma',        color:'#ff5020' },
  'air+water': { name:'Tempest',      color:'#9adcf0' },
  'death+life':{ name:'Equilibrium',  color:'#c86bc8' },
  'time+void': { name:'Collapsed Moment', color:'#b090ff' },
  'death+fire':{ name:'Hellfire',     color:'#ff3366' },
  'life+water':{ name:'Springbloom',  color:'#58c8a0' },
  'air+earth': { name:'Duststorm',    color:'#c8b088' },
  'death+void':{ name:'Necrovoid',    color:'#8a4ad8' },
};
/* elementless lame spells: pure technique and raw energy — usable by all */
const SPELL_ELEMENTS = {
  slash:[], cleave:[], stab:[], whirlwind:[], shieldbash:[], execution:[], charge:[],
  bullet:[], arcanemissile:[], powerbolt:[], arrowrain:[], rage:[], warcry:[], dash:[],
  riposte:[], skewer:[], swordjump:[], bladeorbit:[], berserk:[], bladestorm:[],
  spark:[], backstep:[], glint:[], pebbletoss:[], dewdrop:[], slap:[], headbutt:[], sidestep:[], ripple:[], prod:[], hop:[],
  voidlance:['void'], sunlance:['life','fire'],
  fireball:['fire'], iceshard:['water'], poisonbolt:['death'], shadowbolt:['void'],
  lightning:['air','fire'], rockthrow:['earth'], venomspit:['death'], holybolt:['life'],
  meteor:['fire','earth'], plaguecloud:['death'], frostnova:['water'], firenova:['fire'],
  holyburst:['life'], shockwave:['air','earth'], wail:['air'], heal:['life'],
  greaterheal:['life'], regen:['life'], pray:['life'], lifedrain:['death'],
  vampiretouch:['death'], blessing:['life'], haste:['time'], stoneskin:['earth'],
  curse:['death'], shadowstep:['void'], blink:['void'],
  summon_skel:['death'], summon_wolf:['life'], summon_golem:['earth'], summon_imp:['fire'],
  summon_bat:['death'], crushingblow:['earth'], reap:['death'], mooncleave:['void'],
  frostedge:['water'], bloodboil:['death','fire'], skyfall:['air','earth'],
  icecomet:['water','air'], holypillar:['life','fire'], rockfall:['earth'],
  shadowrift:['void'], poisongeyser:['death','water'], embercrash:['fire','earth'],
  voidimplosion:['void'], stormcall:['air','water'], firewall:['fire'], stonewall:['earth'],
  thornwall:['life'], frostwall:['water'], voidwall:['void'], lightwall:['life','fire'],
  seismicleap:['earth'], shadowpounce:['void'], cometdive:['water','earth'],
  flamewave:['fire'], tidalwave:['water'], sandwave:['earth','air'], sonicwave:['air'],
  soulwave:['death'], chainlightning:['air','fire'], chainfrost:['water'],
  chaincurse:['death'], chainvenom:['death'], frostorbit:['water'], fireorbit:['fire'],
  spiritorbit:['death'], firemine:['fire'], frostmine:['water'], shockmine:['air','earth'],
  plaguemine:['death'], summon_archer:['death'], summon_wisp:['water','life'],
  summon_brute:['death'], summon_voidling:['void'], swiftness:['air'], aegis:['earth'],
  blizzard:['water','air'], emberstorm:['fire','air'], thunderclap:['air','fire'],
  voidnova:['void'], hallow:['life'], frostlance:['water'], magmaball:['fire','earth'],
  stormarrow:['air','water'], skullshot:['death'], shrapnel:['earth'], darkorb:['void'],
  deadeye:['air'], mending:['life'], regenfield:['life'], sanctuary:['life'],
  flamestride:['fire'], phasedash:['time'], riftblink:['void','time'], soulrip:['death'],
  javelin:['air'], stonefist:['earth'],
  emberfist:['fire'], chilltouch:['water'], mendwort:['life'], splashtide:['water'],
  emberwake:['fire'], thornwhip:['life'], gravemine:['death'], bulwark:['earth'],
  quicken:['time'], stonebolt:['earth'], riftstep:['void'],
  stormlance:['air','fire'], hexburst:['death','void'], blightwall:['death'],
  phantomleap:['void'], soulrend:['death'], rimetrap:['water'], holynova:['life','fire'],
  twinfangs:['death'], rimechain:['water','air'], meteorshower:['fire','earth'],
  voidmaelstrom:['void'], aegiswall:['earth','life'], spectralarchers:['death'],
  tempest:['air','water'], vampiricblade:['death'], fenmire:['water','death'],
  dragonbreath:['fire'], stormcaller:['air'], voidreaver:['void'], plaguewind:['death','air'],
  wolfpack:['life'], timewarp:['time'], apocalypse:['fire','death'],
  pandemonium:['void','air'], cataclysmwall:['earth','fire'], phoenixmend:['life','fire'],
  soulstorm:['death','void'], wormhole:['void','time'], godlance:['void','time'],
  legiondoom:['death'], chronozeal:['time'], armageddon:['fire','earth'], genesis:['life'],
  cinder:['fire'],

  trapjaw:['death'], wispbolt:['life'],
  hexnail:['death'], briarpatch:['life'], tithe:['death'],
  geyser:['water'], bonfire:['fire'], gustslam:['air'], oakskin:['earth'],
  adrenaline:['life'], shardvolley:['water'], cindervolley:['fire'], bonestake:['death'],
  sweepkick:['air'], rolldodge:['earth'], shadowmist:['void'], gravechill:['death'],
  thornmine:['life'], sparkwall:['fire'], mudwall:['earth'], spiritsnap:['death'],
  staticleap:['air'], soulpull:['death'], aegisring:['earth'], windstep:['air'],
  thunderpike:['air'], lavaburst:['fire'], avalanche:['earth'], bonewall:['death'],
  mirrormist:['void'], bloodritual:['death'], cryptcall:['death'], fenpipers:['water'],
  soulcleave:['death'], glacierspike:['water'], staticfield:['air'], warhorn:['air'],
  gravewalk:['death'], sunflare:['fire'], venomring:['death'], icepivot:['water'],
  hexchain:['death'], bastion:['earth'], nightmare:['void'], mendfield:['life'],
  sawstorm:['air'], wyrmfire:['fire'], glaciersurge:['water'], quakestamp:['earth'],
  thornprison:['life'], ravenousmist:['death'], ghoulpack:['death'], stormbrand:['air'],
  voidstep:['void'], crimsonedge:['death'], cyclonelance:['air'], sanctifiedground:['life'],
  runeshield:['earth'], frenzy:['fire'], cometfall:['fire'], webveil:['death'],
  spectrallance:['void'], ironmaiden:['death'], maelstromcage:['water'], ashenleap:['fire'],
  drakonid:['fire'], judgment:['life'], oblivionlance:['void'], bloodnova:['death'],
  tempestcage:['air'], winternight:['water'], wildhunt:['life'], stormcrown:['air'],
  risenlegion:['death'], godfist:['earth'], eclipse:['void'], infernogate:['fire'],
  timestutter:['time'], lifebloom:['life'], soulpyre:['death'], gravitywell:['void'],
  trollblood:['life'], voidrain:['void'], miragestep:['void'], crusade:['life'],
  sunwrath:['fire'], voidtide:['void'], bedlam:['void'], worldtree:['life'],
  frostrequiem:['water'], infernalswarm:['fire'], chronoclasm:['time'], divinewall:['life'],
  soulforge:['death'], bloodfeast:['death'], entropyveil:['void'], titanleap:['earth'],
  lightningcrown:['air'], plaguespreader:['death'], eternalflame:['fire'], lastjudgment:['death'],
  mirrorblade:['void'], voidmaw:['void'], angelsbreath:['life'], timestrike:['time'],
  olympus:['life'], voiddevourer:['void'], bloodlegion:['death'], glacialera:['water'],
  sunscourge:['fire'], wyrmtail:['fire'], doomherald:['death'], aeonprison:['time'],
  reaperharvest:['death'], godhand:['life'], nightfall:['void'], titansblood:['earth'],
  angelchoir:['life'], voidrift:['void'], stormborn:['air'], hellrift:['fire'],
  bonereaper:['death'], gravitycrush:['void'], timewraiths:['time'], executioner:['death'],
  omegapoint:['void'], ragnarok:['fire'], worldserpent:['earth'], eternity:['life'],
  lightyears:['time'], blackhole:['void'], heavenfall:['life'], godwrath:['life'],
  antimat:['void'], finalword:['void'],
  aeonstorm:['air','water'], singularity:['void'], bladetempest:['air','death'],
  phasefrenzy:['void','fire'], thornspire:['life'], wallofsouls:['death'],
  lavarift:['fire'], cometstorm:['fire','air'], leviathanwave:['water','life'],
  windingroot:['life','earth'], cindercone:['fire'],
};
function elementComboOf(els){
  if (!els || els.length < 2) return null;
  const key = [...els].sort().join('+');
  return ELEMENT_COMBO[key] || null;
}
/* element pass: assign elements, promote elemental lame spells to Ok, and
   retune the cheap tiers — low-rarity spells are cheap (2-20) and cast quickly. */
for (const id in SPELLS){
  const d = SPELLS[id];
  d.elements = SPELL_ELEMENTS[id] || [];
  if (d.elements.length === 0) d.rar = 0;          // elementless ⇒ lame (mundane technique)
  else if ((d.rar||0) === 0) d.rar = 1;            // elemental spells are never lame
  if ((d.rar||0) <= 1){
    if (d.cost.mana) d.cost.mana = Math.round(clamp(d.cost.mana, 3, 15));
    if (d.cost.endurance) d.cost.endurance = Math.round(clamp(d.cost.endurance, 3, 15));
    const combo = elementComboOf(d.elements);
    if (combo) d.color = combo.color;   // two elements bend the spell's look
  }
}

/* final cost banding: every spell's mana is clamped into its rarity's band,
   keeping each spell's relative position within its tier (cheapest in tier
   lands at the bottom of the band, priciest at the top) */
const RAR_COST_BANDS = [[2,10],[10,20],[20,30],[30,50],[50,80],[80,120],[120,200],[200,300],[300,500]];
const _costSnap = {};
for (const id in SPELLS) _costSnap[id] = { m: SPELLS[id].cost.mana||0, e: SPELLS[id].cost.endurance||0 };
const _tiers = {};
for (const id in SPELLS){
  const sn = _costSnap[id];
  if (!sn.m) continue;
  const r = clamp(SPELLS[id].rar||0,0,8);
  if (!_tiers[r]) _tiers[r] = [Infinity, -Infinity];
  _tiers[r][0] = Math.min(_tiers[r][0], sn.m);
  _tiers[r][1] = Math.max(_tiers[r][1], sn.m);
}
for (const id in SPELLS){
  const d = SPELLS[id], sn = _costSnap[id];
  const band = RAR_COST_BANDS[clamp(d.rar||0,0,8)];
  const tier = _tiers[clamp(d.rar||0,0,8)] || [sn.m || 1, sn.m || 1];
  const map = (v) => { const t = tier[1] > tier[0] ? clamp((v - tier[0]) / (tier[1] - tier[0]), 0, 1) : .5; return Math.round(band[0] + t * (band[1] - band[0])); };
  if (d.cost.mana) d.cost.mana = map(sn.m);
  if (d.cost.endurance) d.cost.endurance = map(sn.e);
}

/* ------------------- Minions -------------------
   Minions have their own HP pool and a lifetime (life, in seconds); they follow
   the player from room to room until they die or their time runs out. */
const MINIONS = {
  skel_minion:  { name:'Skeleton',     hp:150, dmg:30, speed:150, r:9,  color:'#d8d2c4', life:20, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'force',        atkInt:.8 },
  wolf_minion:  { name:'Spirit Wolf',  hp:125, dmg:38, speed:230, r:9,  color:'#8fa8c8', life:18, scaleWith:'endurance',   hpScaleWith:'endurance', dmgScaleWith:'force',        atkInt:.7 },
  golem_minion: { name:'Golem',        hp:400, dmg:48, speed:90,  r:14, color:'#a08a68', life:24, scaleWith:'endurance',   hpScaleWith:'endurance', dmgScaleWith:'force',        atkInt:1.2 },
  imp_minion:   { name:'Imp',          hp:95,  dmg:34, speed:200, r:8,  color:'#ff7031', life:16, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'intelligence', atkInt:1.5, attack:'spell',  spell:'fireball' },
  bat_minion:   { name:'Bat',          hp:55,  dmg:17, speed:260, r:6,  color:'#6b5a7a', life:12, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'force',        atkInt:.5 },
  skel_archer:  { name:'Bone Archer',  hp:115, dmg:27, speed:160, r:9,  color:'#d8c8a8', life:22, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'force',        atkInt:1.3, attack:'ranged', critWith:'crit' },
  fen_wisp:     { name:'Marsh Wisp',   hp:85,  dmg:31, speed:190, r:8,  color:'#7ad8a0', life:20, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'intelligence', atkInt:1.4, attack:'spell',  spell:'iceshard' },
  grave_brute:  { name:'Grave Brute',  hp:500, dmg:50, speed:85,  r:15, color:'#8a7a9a', life:26, scaleWith:'endurance',   hpScaleWith:'endurance', dmgScaleWith:'force',        atkInt:1.1 },
  void_bat:     { name:'Voidling',     hp:70,  dmg:22, speed:270, r:6,  color:'#6b4a9a', life:14, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'intelligence', atkInt:.6,  attack:'spell',  spell:'shadowbolt' },
  thorn_spire:  { name:'Thorn Spire',   hp:200, dmg:24, speed:0,   r:12, color:'#6ab84a', life:30, scaleWith:'intelligence', hpScaleWith:'endurance', dmgScaleWith:'intelligence', atkInt:1.2, attack:'ranged', stationary:true },
};
/* stat-scaling strength of a summon spell by its rarity: low-rarity summon
   spells scale less with the caster's stat, godly summons scale past fully */
const SUMMON_SCALE_BY_RARITY = [.5,.55,.62,.7,.8,.95,1.1,1.25,1.45];
function summonScaleFactor(rar){ return SUMMON_SCALE_BY_RARITY[clamp(rar||0,0,8)]; }

/* ------------------- Spell scaling pass -------------------
   Every spell gets a `scl` map saying WHICH player stats feed it and HOW HARD:
     pow: stats that add raw power (damage / heal). One primary stat — Force for
          earthly/physical work, Intelligence for magic — plus, for multi-element
          spells of cool rarity and above, a secondary stat drawn from the second
          element's nature (earth and air bend toward Force, the rest toward
          Intelligence), so a storm spell genuinely mixes both.
     eff: effect fields that scale, paired coherently — burn/chill/poison-time and
          zone duration ride Crit, fear/stun ride Luck, curse rides Magic Pen,
          lifesteal rides Vampirism, knockback rides Force, walls endure with
          Endurance, phase invulnerability rides Speed.
   Magnitude is tier-driven: lame and Ok spells scale a little (roughly 0.1-0.3
   per point), every rarity above scales noticeably more, and inside a rarity a
   spell's role nudges the factor — control-heavy spells hit a touch softer,
   pure nukes a touch harder. The hidden Scale stat strengthens all of it. */
const SCL_RARITY_BASE = [.14,.22,.34,.46,.60,.78,.98,1.20,4.0];
const SCL_KIND_WEIGHT = { melee:1.25, projectile:1, antimat:1, drain:.95, strike:.95, leap:1, mine:.95, chain:.8, judgment:.8, nova:.75, orbit:.65, cloud:.6, wall:.5, dash:.7, blink:0, heal:1.15, buff:0, summon:0, blinkstorm:.7 };
const SCL_ELEMENT_STAT = { earth:'force', air:'force', fire:'intelligence', water:'intelligence', life:'intelligence', death:'intelligence', void:'intelligence', time:'intelligence' };
const SCL_EFFECT_GROWTH = [0,0,.06,.09,.13,.18,.24,.3,.38];
const r2 = v => Math.round(v*100)/100;
function spellSclFor(d){
  const r = clamp(d.rar||0,0,8), k = d.kind||'projectile';
  let f = SCL_RARITY_BASE[r] * (SCL_KIND_WEIGHT[k]||0);
  const ctrl = (d.stun?1:0)+(d.fear?1:0)+(d.curse?1:0)+(d.chill?1:0);
  if (ctrl>=2) f*=.88; else if (ctrl===1) f*=.95;
  if (d.dot) f*=.85;
  if (d.pierce) f*=.92;
  if ((d.count||1)>1) f*=.9;
  if (d.trueDmg) f*=.9;
  if (d.boom) f*=.92;
  if ((d.dmg||0)>=45) f*=.92; else if ((d.dmg||0)>=25) f*=.96;
  const pow = {};
  const prim = d.scale==='force' ? 'force' : 'intelligence';
  if (d.sclPow) pow[prim] = d.sclPow; // hand-tuned godly: exact scaling, bypasses kind/role modifiers
  else if (f>0) pow[prim] = r2(f);
  const els = d.elements||[];
  if (els.length>=2 && r>=4 && f>0){
    const second = SCL_ELEMENT_STAT[els[1]] || 'intelligence';
    if (second !== prim) pow[second] = r2(f*.4);
  }
  const g = SCL_EFFECT_GROWTH[r], eff = {};
  const addEff = (field, stat, mult)=>{ const v = r2(g*mult); if (v>0) eff[field] = [stat, v]; };
  addEff('burn','crit',1);       addEff('chill','crit',1);
  addEff('stun','luck',.8);      addEff('fear','luck',1);
  addEff('curse','magicPen',.8);
  addEff('dotDur','crit',1);     addEff('dot',prim,.3);
  addEff('duration','crit',.7);  addEff('wallDur','endurance',.6);
  addEff('hotDur','crit',.6);    addEff('buffDur','crit',.6);
  addEff('dur','crit',.5);
  addEff('leech','vampirism',.5);
  addEff('knock','force',.6);
  addEff('selfHeal',prim,.5);    addEff('healCloud',prim,.4);
  addEff('invuln','speed',.4);
  if (!Object.keys(pow).length && !Object.keys(eff).length) return null;
  return { pow, eff };
}
for (const id in SPELLS){ const s = spellSclFor(SPELLS[id]); if (s) SPELLS[id].scl = s; }

/* ------------------- Apex effect pass -------------------
   Effect keywords ride one rising curve from nearly good to GODLY (floors
   only, in-band variance seeded by spell id): godly stun 5-8s, burn 15-20
   stacks, 20+ projectiles, fear 3-6s. Summon overrides stay apex-tier. */
function apexHash(seed){ let h = 2166136261; for (let i=0;i<seed.length;i++){ h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return (h>>>0)/4294967296; }
const APEX_FLOORS = {
  stun:  { 1:[0.4,0.6], 2:[0.6,0.9], 3:[0.8,1.3], 4:[1.2,1.9], 5:[2.5,3.5], 6:[3.5,5],   7:[4.5,6.5], 8:[5,8] },
  fear:  { 1:[1,1.5],   2:[1.2,1.8], 3:[1.5,2.2], 4:[1.8,2.6], 5:[2,3],     6:[3,4],     7:[3,5.5],   8:[3,6] },
  burn:  { 1:[1,2],     2:[2,3],     3:[3,5],     4:[5,7],     5:[8,10],    6:[10,14],   7:[12,16],   8:[15,20] },
  dot:   { 1:[2,3],     2:[3,4],     3:[4,6],     4:[6,8],     5:[8,12],    6:[10,14],   7:[14,18],   8:[16,22] },
  chill: { 1:[0.8,1.2], 2:[1.2,1.8], 3:[1.8,2.4], 4:[2.4,3],   5:[3,4],     6:[4,5],     7:[5,6],     8:[5,7] },
  curse: { 1:[1.5,2],   2:[2,3],     3:[2.5,3.5], 4:[3,4],     5:[4,5],     6:[5,7],     7:[6,8],     8:[7,10] },
};
const APEX_COUNT = { 1:[1,2], 2:[2,3], 3:[3,4], 4:[4,6], 5:[8,12], 6:[12,16], 7:[16,20], 8:[20,26] };
const APEX_COUNT_KINDS = ['projectile','nova','orbit','strike','blinkstorm'];
for (const id in SPELLS){
  const d = SPELLS[id], rar = d.rar||0;
  if (rar < 1) continue; // lame stays mundane by design
  for (const f in APEX_FLOORS){
    const band = APEX_FLOORS[f][rar];
    if (!band || !d[f]) continue;
    const v = band[0] + apexHash(id+':'+f)*(band[1]-band[0]);
    d[f] = Math.max(d[f], (f==='stun'||f==='fear'||f==='chill') ? Math.round(v*10)/10 : Math.round(v));
  }
  if (d.count && APEX_COUNT_KINDS.includes(d.kind)){
    const band = APEX_COUNT[rar];
    d.count = Math.max(d.count, Math.round(band[0] + apexHash(id+':n')*(band[1]-band[0])));
  }
  if (d.mapRain && d.count){ // meteor rains: upgrades widen the bombardment instead of retargeting it
    d.count += Math.round(apexHash(id+':rain')*12);
  }
  if (d.summon && rar >= 5){
    d.minionSpeed = 150 + Math.round(apexHash(id+':spd')*50);
    d.minionAtkInt = Math.round((0.4 + Math.round(apexHash(id+':atk')*2)*0.05)*100)/100;
    const els = d.elements||[], fx = {};
    if (els.includes('fire')) fx.burn = 6 + Math.round(apexHash(id+':fx')*5);
    if (els.includes('water')||els.includes('earth')){ fx.dot = 8 + Math.round(apexHash(id+':fx')*6); fx.dotDur = 3; }
    if (els.includes('death')) fx.fear = 2 + Math.round(apexHash(id+':fx')*2);
    if (els.includes('void')) fx.curse = 3 + Math.round(apexHash(id+':fx')*2);
    if (!Object.keys(fx).length){ fx.dot = 6 + Math.round(apexHash(id+':fx')*5); fx.dotDur = 3; }
    d.minionEffects = fx;
  }
}

/* ------------------- Cooldown pass -------------------
   One rule set for every spell, so cooldowns are earned, not hand-picked:
   - a KIND base: point effects (melee, projectiles, dashes) cycle fast, rituals
     (novas, strikes, leaps) mid, sustained zones (clouds, walls, orbits) and
     summons slowest;
   - multiplied by RARITY power: higher tiers cast slower — but power inside the
     tier matters too, big hitters pay extra while puny pokes cycle fast, so a
     weak godly bolt stays quicker than a godly cataclysm;
   - surcharges for long zone/wall durations, hard control and big heals;
   - the result is clamped into a per-rarity BAND: lame and Ok live in the
     0.3-3s range, every tier above opens a longer range, GODLY!! reaches 2.5-12s
     (summons and buffs may stretch 40% past their band — their payload is time). */
const CD_KIND = { melee:1.0, projectile:.85, antimat:2.2, drain:1.3, strike:2.0, leap:2.0, dash:1.2, blink:2.0, nova:2.8, cloud:3.0, wall:3.4, orbit:4.5, mine:2.4, chain:1.8, judgment:2.8, heal:2.6, buff:7.5, summon:6.5, blinkstorm:4.5 };
const CD_RARITY = [.55,.7,.85,1,1.12,1.22,1.32,1.42,6.5];
const CD_BAND = [[.3,3],[.4,3],[.5,4.5],[.8,6],[1,7],[1.2,8],[1.5,9],[2,10],[20,60]];
for (const id in SPELLS){
  const d = SPELLS[id], r = clamp(d.rar||0,0,8), k = d.kind;
  if (d.cdOverride){ d.cd = d.cdOverride; continue; } // hand-tuned godly cooldown
  let cd;
  if (k==='buff'){ cd = (d.dur||8) + 4 + r*.5; }
  else if (k==='summon'){
    const md = MINIONS[d.summon]||{};
    cd = CD_KIND.summon*CD_RARITY[r]*(1+(d.count||1)*.06) + ((md.life||20)+(d.lifeBonus||0))*.12;
  } else {
    cd = (CD_KIND[k]||1.5)*CD_RARITY[r];
    const zone = d.wallDur||d.duration||0;
    if (zone>=12) cd*=1.35; else if (zone>=6) cd*=1.18; else if (zone>=3) cd*=1.08;
    if ((d.hotDur||0)>=8) cd*=1.15;
    if ((d.stun||0)>=1||(d.fear||0)>=3||(d.curse||0)>=4) cd*=1.12;
    if ((d.dmg||0)>=50) cd*=1.2; else if ((d.dmg||0)>=28) cd*=1.1;
    if ((d.heal||0)>=800) cd*=1.3; else if ((d.heal||0)>=400) cd*=1.15;
    if ((d.dmg||0)>0 && (d.dmg||0)<=9 && !d.dot && !d.burn) cd*=.85;
    if ((d.pierce||0)>=3) cd*=1.08;
  }
  const band = CD_BAND[r], bandMax = band[1] * ((k==='summon'||k==='buff')?1.4:1);
  d.cd = Math.round(clamp(cd, band[0], bandMax)*100)/100;
}

/* ------------------- Body archetypes (54) -------------------
   B(name, rarityFloor, atk, stats, growth, spells, color, desc)
   atk: {kind:'melee'} or {kind:'projectile', speed, size, color}             */
const BODIES = [];
function B(name, atk, stats, growth, spells, color, desc, tags){
  BODIES.push({ name, atk, stats, growth, spells, color, desc, tags: tags||[] });
}
const st = (o) => Object.assign({hp:0,force:0,mana:0,intelligence:0,endurance:0,armor:0,magicArmor:0,crit:0,critDmg:0,armorPen:0,magicPen:0,manaRegen:0,healthRegen:0,enduranceRegen:0,luck:0}, o);
const gr = (o) => st(o);

B('Warrior',       {kind:'melee'}, st({hp:120,force:14,endurance:12,armor:8,crit:5,manaRegen:1,healthRegen:.5,enduranceRegen:6}), gr({hp:9,force:1.8,armor:.8,endurance:.5}), ['slash','shieldbash'], '#c88a4a', 'A honest blade and a thick skull.', ['phys']);
B('Assassin',      {kind:'melee'}, st({hp:80,force:12,endurance:10,crit:22,armorPen:15,manaRegen:1,healthRegen:.3,enduranceRegen:8}), gr({hp:5,force:1.6,crit:.9,armorPen:.6}), ['stab','dash'], '#5a6b8f', 'You will not hear the second cut.', ['phys']);
B('Mage',          {kind:'projectile',speed:340,size:8,color:'#c878ff'}, st({hp:60,mana:60,intelligence:16,manaRegen:4,magicPen:10}), gr({hp:3,mana:4,intelligence:2.2,manaRegen:.35}), ['fireball','blink'], '#8f5ad8', 'Squishy, but the squishing goes both ways.', ['magic']);
B('Priest',        {kind:'projectile',speed:380,size:7,color:'#fff2b0'}, st({hp:75,mana:50,intelligence:12,armor:3,magicArmor:8,manaRegen:4,healthRegen:1}), gr({hp:4,mana:3.5,intelligence:1.6,healthRegen:.12}), ['holybolt','heal'], '#e8d9a0', 'Keeps you alive out of professional habit.', ['magic']);
B('Necromancer',   {kind:'projectile',speed:300,size:9,color:'#a05ad8'}, st({hp:70,mana:55,intelligence:14,manaRegen:3.5,healthRegen:.4}), gr({hp:4,mana:4,intelligence:2,manaRegen:.3}), ['shadowbolt','summon_skel'], '#6b5a8f', 'Death is a staffing solution.', ['magic','summoner']);
B('Paladin',       {kind:'melee'}, st({hp:110,force:11,mana:30,intelligence:6,armor:12,magicArmor:8,manaRegen:2.5,healthRegen:.8,enduranceRegen:5}), gr({hp:8,force:1.3,armor:.9,mana:2}), ['slash','pray'], '#d8c88f', 'Heavy armor, heavier convictions.', ['phys','magic']);
B('Ranger',        {kind:'projectile',speed:520,size:5,color:'#d8c88f'}, st({hp:85,force:10,endurance:10,crit:14,manaRegen:2,healthRegen:.4,enduranceRegen:7}), gr({hp:6,force:1.5,crit:.6}), ['bullet','arrowrain'], '#7a8f5a', 'The forest sent a bill.', ['phys']);
B('Rogue',         {kind:'melee'}, st({hp:82,force:11,endurance:12,crit:18,armorPen:10,manaRegen:1.5,enduranceRegen:9}), gr({hp:5,force:1.5,crit:.8,endurance:.4}), ['stab','shadowstep'], '#4a6b6b', 'Loves locked chests more than people.', ['phys']);
B('Monk',          {kind:'melee'}, st({hp:95,force:12,endurance:16,armor:4,magicArmor:6,crit:10,manaRegen:2,healthRegen:1,enduranceRegen:10}), gr({hp:6,force:1.4,endurance:.8}), ['stab','haste'], '#d8a860', 'Punches with inner peace. Mostly.', ['phys']);
B('Barbarian',     {kind:'melee'}, st({hp:140,force:17,endurance:14,armor:6,crit:8,enduranceRegen:7,healthRegen:.7}), gr({hp:11,force:2.1,endurance:.4}), ['cleave','rage'], '#b85a3a', 'Plan A: hit it. No plan B.', ['phys']);
B('Druid',         {kind:'projectile',speed:330,size:8,color:'#7fc832'}, st({hp:85,mana:45,intelligence:13,armor:3,manaRegen:3.5,healthRegen:.9}), gr({hp:5,mana:3.5,intelligence:1.8,healthRegen:.1}), ['venomspit','summon_wolf'], '#5a8f3a', 'Speaks for the trees. The trees bite.', ['magic','summoner']);
B('Warlock',       {kind:'projectile',speed:320,size:10,color:'#c03090'}, st({hp:75,mana:55,intelligence:15,manaRegen:3.5,magicPen:12}), gr({hp:4,mana:4,intelligence:2.1,magicPen:.5}), ['lifedrain','summon_imp'], '#8f3a6b', 'Borrowed power, crushing interest rates.', ['magic','summoner']);
B('Bard',          {kind:'projectile',speed:360,size:7,color:'#ff9cc8'}, st({hp:78,mana:42,intelligence:11,charm:0,armor:2,crit:8,manaRegen:3.5}), gr({hp:5,mana:3,intelligence:1.5}), ['holybolt','blessing'], '#c86b9a', 'Buffs the party and annoys the boss.', ['magic']);
B('Knight',        {kind:'melee'}, st({hp:125,force:12,armor:15,magicArmor:6,endurance:10,manaRegen:1,healthRegen:.6,enduranceRegen:5}), gr({hp:9,force:1.4,armor:1.1}), ['slash','stoneskin'], '#8f9bb8', 'A wall that walks.', ['phys']);
B('Samurai',       {kind:'melee'}, st({hp:100,force:15,endurance:12,crit:14,armor:7,manaRegen:1,healthRegen:.5,enduranceRegen:7}), gr({hp:7,force:1.9,crit:.7}), ['slash','execution'], '#c84a5a', 'One cut, one poem.', ['phys']);
B('Ninja',         {kind:'melee'}, st({hp:75,force:12,endurance:12,crit:24,armorPen:18,enduranceRegen:10,manaRegen:1.5}), gr({hp:4,force:1.5,crit:1,armorPen:.8}), ['stab','shadowstep'], '#3a3a4a', 'Shadows with a salary.', ['phys']);
B('Pirate',        {kind:'melee'}, st({hp:105,force:14,endurance:12,crit:10,armor:5,healthRegen:.6,enduranceRegen:7}), gr({hp:8,force:1.7,armor:.5}), ['cleave','pistolshot' in SPELLS?'pistolshot':'bullet'], '#a8783a', 'Takes what it wants, mostly rum.', ['phys']);
B('Alchemist',     {kind:'projectile',speed:300,size:9,color:'#7fc832'}, st({hp:80,mana:48,intelligence:13,manaRegen:3.5,healthRegen:.8}), gr({hp:5,mana:3.5,intelligence:1.8,healthRegen:.1}), ['poisonbolt','plaguecloud'], '#6b8f3a', 'Do not drink the purple one.', ['magic']);
B('Summoner',      {kind:'projectile',speed:310,size:8,color:'#a05ad8'}, st({hp:70,mana:60,intelligence:14,manaRegen:4}), gr({hp:4,mana:4.5,intelligence:2}), ['summon_skel','summon_bat'], '#7a5a9a', 'Never fights alone. Never fights, really.', ['magic','summoner']);
B('Witch Hunter',  {kind:'projectile',speed:480,size:6,color:'#ffe9b0'}, st({hp:88,force:11,intelligence:8,crit:15,armorPen:12,manaRegen:2.5}), gr({hp:6,force:1.3,intelligence:.7,crit:.7}), ['bullet','fireball'], '#8f6b4a', 'Hates magic. Uses fireball. Irony noted.', ['phys','magic']);
B('Gladiator',     {kind:'melee'}, st({hp:115,force:15,endurance:13,armor:9,crit:9,enduranceRegen:7}), gr({hp:8,force:1.8,armor:.7}), ['cleave','whirlwind'], '#c89a4a', 'Crowd favorite in a dead arena.', ['phys']);
B('Duelist',       {kind:'melee'}, st({hp:90,force:13,endurance:12,crit:20,armorPen:14,armor:4,enduranceRegen:9}), gr({hp:6,force:1.7,crit:.9,armorPen:.7}), ['stab','riposte' in SPELLS?'riposte':'slash'], '#5a7a9a', 'Fights one at a time, politely.', ['phys']);
B('Vampire',       {kind:'melee'}, st({hp:95,force:13,intelligence:10,crit:12,manaRegen:2.5,healthRegen:1.2}), gr({hp:7,force:1.5,intelligence:1,healthRegen:.15}), ['vampiretouch','lifedrain'], '#8f2a3a', 'The dungeon is a buffet.', ['phys','magic']);
B('Golemancer',    {kind:'projectile',speed:300,size:10,color:'#a08a68'}, st({hp:90,mana:50,intelligence:13,armor:5,manaRegen:3}), gr({hp:6,mana:3.5,intelligence:1.8,armor:.4}), ['rockthrow','summon_golem'], '#8a7a5a', 'Prefers rocky relationships.', ['magic','summoner']);
B('Time Mage',     {kind:'projectile',speed:380,size:8,color:'#7ad8ff'}, st({hp:68,mana:58,intelligence:15,manaRegen:4}), gr({hp:3,mana:4.5,intelligence:2.1}), ['iceshard','haste'], '#4a8fb8', 'Already knows how this fight ends.', ['magic']);
B('Blood Mage',    {kind:'projectile',speed:340,size:10,color:'#c03050'}, st({hp:110,mana:40,intelligence:15,magicPen:15,healthRegen:0}), gr({hp:7,mana:3,intelligence:2.2,magicPen:.6}), ['lifedrain','firenova'], '#8f1a3a', 'Fuel: self. Warranty: void.', ['magic']);
B('Frost Mage',    {kind:'projectile',speed:360,size:8,color:'#7ad8ff'}, st({hp:70,mana:55,intelligence:15,manaRegen:4}), gr({hp:3,mana:4.5,intelligence:2.1}), ['iceshard','frostnova'], '#3a7ab8', 'Chills out. You do not.', ['magic']);
B('Pyromancer',    {kind:'projectile',speed:340,size:10,color:'#ff7031'}, st({hp:75,mana:52,intelligence:16,manaRegen:3.5}), gr({hp:4,mana:4,intelligence:2.3}), ['fireball','meteor'], '#b84a1a', 'Solution: fire. Problem: irrelevant.', ['magic']);
B('Storm Caller',  {kind:'projectile',speed:650,size:6,color:'#ffe95a'}, st({hp:72,mana:54,intelligence:15,magicPen:10,manaRegen:4}), gr({hp:4,mana:4,intelligence:2.2,magicPen:.4}), ['lightning','shockwave'], '#b8a83a', 'Speaks softly, calls lightning.', ['magic']);
B('Shaman',        {kind:'projectile',speed:320,size:9,color:'#4ad8b8'}, st({hp:85,mana:48,intelligence:12,armor:4,manaRegen:3.5,healthRegen:.7}), gr({hp:6,mana:3.5,intelligence:1.7,healthRegen:.1}), ['lightning','summon_wolf'], '#3a8f7a', 'Listens to spirits. They gossip.', ['magic','summoner']);
B('Beast Tamer',   {kind:'projectile',speed:440,size:6,color:'#c8a86b'}, st({hp:92,force:10,intelligence:9,crit:10,manaRegen:3}), gr({hp:7,force:1.2,intelligence:.8}), ['bullet','summon_wolf'], '#8f7a4a', 'Has friends. They have teeth.', ['phys','summoner']);
B('Gunslinger',    {kind:'projectile',speed:560,size:5,color:'#ffe9b0'}, st({hp:82,force:12,crit:20,armorPen:18,endurance:8,manaRegen:2}), gr({hp:5,force:1.5,crit:.9,armorPen:.9}), ['bullet','dash'], '#a87a3a', 'Solves dungeons at 600 m/s.', ['phys']);
B('Illusionist',   {kind:'projectile',speed:350,size:8,color:'#c878ff'}, st({hp:70,mana:55,intelligence:14,manaRegen:4}), gr({hp:3,mana:4.5,intelligence:2}), ['arcanemissile','blink'], '#8f5ab8', 'Was never here in the first place.', ['magic']);
B('Reaper',        {kind:'melee'}, st({hp:95,force:16,intelligence:8,crit:15,armorPen:15,manaRegen:2}), gr({hp:7,force:1.9,crit:.8,armorPen:.5}), ['execution','wail'], '#4a3a5a', 'Freelance mortality auditor.', ['phys','magic']);
B('Valkyrie',      {kind:'melee'}, st({hp:105,force:14,armor:10,magicArmor:8,crit:10,manaRegen:2.5,healthRegen:.6}), gr({hp:7,force:1.6,armor:.8}), ['slash','holyburst'], '#d8d8e8', 'Choses the slain. You are preferred alive.', ['phys','magic']);
B('Berserker',     {kind:'melee'}, st({hp:130,force:18,endurance:15,crit:12,armor:3,enduranceRegen:8}), gr({hp:10,force:2.3,crit:.6}), ['whirlwind','rage'], '#a83a2a', 'Anger management: failed, weaponized.', ['phys']);
B('Crusader',      {kind:'melee'}, st({hp:120,force:13,armor:13,magicArmor:10,endurance:10,manaRegen:2,healthRegen:.7}), gr({hp:8,force:1.4,armor:1}), ['cleave','blessing'], '#b8b89a', 'A very slow, very loud blessing.', ['phys','magic']);
B('Shadow Dancer', {kind:'melee'}, st({hp:80,force:13,endurance:14,crit:22,armorPen:12,enduranceRegen:10}), gr({hp:5,force:1.6,crit:1,endurance:.5}), ['stab','blink'], '#2a2a3a', 'Fights like a bad omen.', ['phys']);
B('Plague Doctor', {kind:'projectile',speed:310,size:9,color:'#7fc832'}, st({hp:85,mana:48,intelligence:13,armor:3,manaRegen:3.5,healthRegen:.6}), gr({hp:6,mana:3.5,intelligence:1.8}), ['poisonbolt','plaguecloud'], '#5a6b5a', 'The cure is worse. Much worse.', ['magic']);
B('Rune Knight',   {kind:'melee'}, st({hp:115,force:13,mana:35,intelligence:8,armor:12,magicArmor:8,manaRegen:2.5}), gr({hp:8,force:1.5,armor:.9,mana:2}), ['slash','stoneskin'], '#5a6b9a', 'Armor with a subscription plan.', ['phys','magic']);
B('Spellblade',    {kind:'melee'}, st({hp:95,force:12,mana:38,intelligence:12,armor:7,crit:10,manaRegen:3}), gr({hp:6,force:1.4,intelligence:1.4,mana:2}), ['slash','arcanemissile'], '#6b8fb8', 'Sword in one hand, homework in the other.', ['phys','magic']);
B('Dragoon',       {kind:'melee'}, st({hp:110,force:16,endurance:12,armor:9,crit:12,armorPen:10}), gr({hp:8,force:1.8,armor:.6}), ['charge','execution'], '#4a6b4a', 'Jumps first, asks never.', ['phys']);
B('Inquisitor',    {kind:'projectile',speed:400,size:8,color:'#fff2b0'}, st({hp:92,force:10,intelligence:13,armor:5,magicArmor:8,manaRegen:3}), gr({hp:6,force:1.2,intelligence:1.8}), ['holybolt','curse'], '#9a8f6b', 'Everyone is guilty of something.', ['magic']);
B('Oracle',        {kind:'projectile',speed:360,size:8,color:'#c8e8ff'}, st({hp:72,mana:56,intelligence:14,magicArmor:10,manaRegen:4.5}), gr({hp:4,mana:4.5,intelligence:2}), ['holybolt','regen'], '#8fb8c8', 'Saw your death. Did not warn you.', ['magic']);
B('Geomancer',     {kind:'projectile',speed:320,size:11,color:'#a08a68'}, st({hp:95,mana:46,intelligence:13,armor:6,manaRegen:3}), gr({hp:7,mana:3.5,intelligence:1.8,armor:.4}), ['rockthrow','shockwave'], '#8f7a4a', 'Grounds the argument. Literally.', ['magic']);
B('Death Knight',  {kind:'melee'}, st({hp:120,force:15,armor:11,magicArmor:6,intelligence:6,manaRegen:2,healthRegen:.3}), gr({hp:9,force:1.7,armor:.9}), ['cleave','curse'], '#3a4a5a', 'HR said no. Necromancy said yes.', ['phys','magic']);
B('Battle Monk',   {kind:'melee'}, st({hp:100,force:14,endurance:15,crit:12,armor:5,enduranceRegen:10}), gr({hp:7,force:1.6,endurance:.7}), ['whirlwind','haste'], '#c89a5a', 'Martial arts, minus the art school.', ['phys']);
B('Beastheart',    {kind:'melee'}, st({hp:105,force:15,endurance:13,crit:10,healthRegen:1,enduranceRegen:8}), gr({hp:8,force:1.7,healthRegen:.12}), ['cleave','summon_bat'], '#8f6b3a', 'Half hero, half kennel.', ['phys','summoner']);
B('Occultist',     {kind:'projectile',speed:330,size:9,color:'#a05ad8'}, st({hp:72,mana:58,intelligence:15,magicPen:12,manaRegen:4}), gr({hp:4,mana:4.5,intelligence:2.1,magicPen:.5}), ['voidlance','curse'], '#5a3a7a', 'Read the forbidden appendix.', ['magic']);
B('Warden',        {kind:'melee'}, st({hp:118,force:12,armor:14,endurance:12,manaRegen:1.5,healthRegen:.8}), gr({hp:9,force:1.3,armor:1,endurance:.4}), ['shieldbash','shockwave'], '#6b7a8f', 'The dungeon is an escaped inmate.', ['phys']);
B('Trickster',     {kind:'projectile',speed:380,size:7,color:'#4ad8b8'}, st({hp:78,force:9,intelligence:11,crit:18,endurance:10,enduranceRegen:9,manaRegen:2.5}), gr({hp:5,force:1,intelligence:1.2,crit:.9}), ['arcanemissile','dash'], '#3a8f7a', 'Rules are a suggestion with good PR.', ['phys','magic']);
B('Warlord',       {kind:'melee'}, st({hp:135,force:16,armor:11,endurance:12,enduranceRegen:6,healthRegen:.6}), gr({hp:10,force:1.9,armor:.7}), ['cleave','warcry'], '#9a5a2a', 'Promotes himself with every corpse.', ['phys']);
B('Star Caller',   {kind:'projectile',speed:420,size:9,color:'#c8e8ff'}, st({hp:70,mana:58,intelligence:16,magicPen:14,manaRegen:4.5}), gr({hp:3,mana:4.5,intelligence:2.3,magicPen:.5}), ['meteor','lightning'], '#7a8fd8', 'Books appointments with meteors.', ['magic']);
B('Grave Warden',  {kind:'melee'}, st({hp:110,force:14,intelligence:8,armor:10,magicArmor:8,manaRegen:2.5}), gr({hp:8,force:1.5,armor:.8}), ['shieldbash','summon_skel'], '#5a6b5a', 'Evicts the living from the dead\'s home.', ['phys','magic']);
B('Feral Shifter', {kind:'melee'}, st({hp:105,force:16,endurance:14,crit:14,enduranceRegen:9,healthRegen:.7}), gr({hp:7,force:1.9,crit:.7}), ['stab','rage'], '#7a5a3a', 'The leash is on the inside.', ['phys']);
B('Hollow Saint',  {kind:'projectile',speed:390,size:8,color:'#fff2b0'}, st({hp:80,mana:54,intelligence:14,magicArmor:12,manaRegen:4.5,healthRegen:.6}), gr({hp:5,mana:4,intelligence:2,magicArmor:.5}), ['pray','holyburst'], '#c8c8a8', 'Empty inside, full of light.', ['magic']);
B('Wretch',        {kind:'melee'}, st({hp:70,force:9,endurance:8,crit:6,enduranceRegen:6,healthRegen:.3}), gr({hp:5,force:1.3}), ['stab','dash'], '#6b6b5a', 'The dungeon gives everyone a chance. This was yours.', []);
B('Dungeon Floozy',{kind:'projectile',speed:350,size:7,color:'#ff9cc8'}, st({hp:76,mana:44,intelligence:12,crit:12,armor:2,manaRegen:3.5}), gr({hp:5,mana:3.5,intelligence:1.7}), ['holybolt','blessing'], '#c86b7a', 'Charms monsters before melting them.', ['magic']);
B('Iron Monk',     {kind:'melee'}, st({hp:110,force:13,armor:10,magicArmor:8,endurance:16,enduranceRegen:9}), gr({hp:7,force:1.4,armor:.8,endurance:.8}), ['whirlwind','stoneskin'], '#8f8f7a', 'Prays with his fists. Loudly.', ['phys']);
B('Void Herald',   {kind:'projectile',speed:480,size:10,color:'#d84aff'}, st({hp:68,mana:60,intelligence:17,magicPen:18,manaRegen:4}), gr({hp:3,mana:4.5,intelligence:2.4,magicPen:.7}), ['voidlance','wail'], '#8f3ab8', 'Speaks for the space between rooms.', ['magic']);

/* ------------------- Body rules pass (applied once to all archetypes) -------------------
   Souls now define ALL stats. A body only defines:
   - its base spells/actions and attack kind
   - its xp curve multiplier (how fast it levels)
   - its effects: rolled at creation, affinity-filtered, more on rarer bodies
   Level-up upgrades are NOT body-defined anymore: every level-up offers a random
   set of stats on screen (openLevelUpDialog in ui.js) with 10 upgrades to spend. */
const LEVELUP_VALUES = { hp:70, force:0.8, mana:3.5, intelligence:0.8, endurance:0.8, armor:0.5, magicArmor:0.45, crit:0.7, armorPen:0.6, magicPen:0.6, manaRegen:0.2, healthRegen:0.9, enduranceRegen:0.35 };

/* Automatic body growth: every soul level-up ALSO grants a small bump to every
   regular stat, on top of the player's chosen upgrades. Sized by the BODY's
   rarity (values below are [lame .. GODLY], interpolated linearly) and it grows
   slowly with soul level. Balanced by design: lame lvl1 = +20 HP, +2 mana and
   endurance, +0.2 regens; GODLY lvl1 = +100 HP, +10 mana and endurance, +2 regens. */
const LEVEL_AUTO_BONUS = {
  hp:[20,100], mana:[2,10], endurance:[2,10],
  force:[.4,2], intelligence:[.4,2], armor:[.3,1.5], magicArmor:[.3,1.5],
  crit:[.2,1], armorPen:[.2,1], magicPen:[.2,1],
  healthRegen:[.3,1.5], manaRegen:[.2,2], enduranceRegen:[.2,2],
};
/* how many distinct stats the level-up screen offers, and how many upgrades can be spent per level */
const LEVELUP_OFFERS = 3, LEVELUP_PICKS = 5;
/* UPGRADE QUALITY — every offered stat rolls one of the game's own RARITIES;
   the rarity names and colors the button and adds a small multiplier: x1 for
   lame up to x2 for GODLY!! The base value also grows with your level (gently),
   so late picks stay meaningful. Rare rolls are genuinely rare: high rarities
   have a much steeper weight falloff than loot rolls, and Luck tilts the odds. */
const PICK_LEVEL_GROWTH = 0.02;
function pickValueFor(k, level, rarIdx){
  const raw = LEVELUP_VALUES[k] * (1 + PICK_LEVEL_GROWTH*level) * (1 + rarIdx/8);
  return k==='hp' ? Math.round(raw) : Math.round(raw*10)/10;
}
function pickRarityRoll(luck){
  const b = Math.max(0, luck||0) * 0.12;
  return R.weighted(RARITIES.map((r,i)=>[i, Math.pow(r.weight * (1 + b*i*0.35), 1.7)]));
}
/* Armor & Magic Penetration follow a soft curve: effective% = 100*pen/(pen+PEN_SOFT).
   Each point helps less than the last and 100% is never reached. */
const PEN_SOFT = 85;
function penEff(v){ v = Math.max(0, v||0); return 100*v/(v+PEN_SOFT); }

/* souls now define ALL stats — scale factors for the soul stat roll */
const SOUL_STAT_SCALE = { force:1.5, mana:7, intelligence:1.5, endurance:1.5, armor:1.0, magicArmor:0.9, crit:1.8, armorPen:1.4, magicPen:1.4, manaRegen:0.4, healthRegen:2.4, enduranceRegen:0.8 };
/* offense/defense stats roll from a POINT BUDGET: each rarity rolls a random
   budget from SOUL_POINT_RANGES (one range per rarity, lame .. GODLY!!), the
   points are split randomly across the offense/defense stats, and 1 point is
   worth SOUL_STAT_SCALE units of that stat. A few random "signature" stats take
   a bigger share of the budget so every soul keeps a combat identity. */
const OFFDEF_KEYS = ['force','intelligence','armor','magicArmor','crit','armorPen','magicPen'];
const SOUL_POINT_RANGES = [
  [5,20],       // lame
  [10,60],      // Ok
  [30,150],     // nearly good
  [90,380],     // not bad
  [220,950],    // cool
  [550,2300],   // amazing
  [1300,5500],  // crazy
  [3200,13000], // MOTHERFUCKER
  [8000,32000], // GODLY!!
];
const ROLLABLE = STAT_KEYS.filter(k => !['hp','luck','speed','atkSpeed','range','scale','vampirism','critDmg'].includes(k)); // hidden stats are NOT rolled normally: very rare
const LAME_BODIES = ['Wretch'];
for (const a of BODIES){
  a.xpMult = 0.9 + ((a.name.length*7) % 25)/100;             // 0.90 - 1.14 xp curve
}

/* ------------------- Soul generation ------------------- */
/* ------------------- Body effects -------------------
   Effects are a body property (NOT the soul): rolled when a body is created.
   `only`/`not` are body-tag affinities — some bodies can never get some effects.
   The rarer the body, the more effects it can carry. */
const SOUL_TRAITS = [
  { id:'action_slot',  name:'Extra Action Slot',  desc:'+1 action slot' },
  { id:'lifesteal',    name:'Leeching Essence',   desc:'Heal 6% of damage dealt' },
  { id:'thorns',       name:'Vengeful Spirit',    desc:'Reflect 20% of melee damage', not:['magic'] },
  { id:'second_wind',  name:'Second Wind',        desc:'Revive once per room at 40% HP' },
  { id:'mana_shield',  name:'Mana Ward',          desc:'25% of damage taken goes to mana', only:['magic'] },
  { id:'executioner',  name:'Executioner',        desc:'Dashes 420px forward. Hits enemies you pass for 70 base. Untouchable for 1.2s. Applies curse 8s.' },
  { id:'bloodlust',    name:'Bloodlust',          desc:'+3% damage per kill this room (max +30%)', not:['magic'] },
  { id:'greed',        name:'Gilded Soul',        desc:'+60% gold from kills' },
  { id:'scavenger',    name:'Scavenger',          desc:'+40% drop chance' },
  { id:'phoenix',      name:'Phoenix Ember',      desc:'Revive at full HP once per run' },
  { id:'vampiric',     name:'Crimson Thirst',     desc:'On kill: heal the dungeon difficulty + 20% Intelligence + 20% Force' },
  { id:'swift',        name:'Fleet Soul',         desc:'+18% movement speed' },
  { id:'iron_hide',    name:'Iron Hide',          desc:'+15% effective armor', not:['magic'] },
  { id:'arcane_mind',  name:'Arcane Mind',        desc:'+50% mana regeneration', only:['magic'] },
  { id:'giant',        name:'Titan Blood',        desc:'+25% max HP', not:['magic'] },
];
/* LEVELUP_VALUES, SOUL_STAT_SCALE and ROLLABLE are declared above,
   before the body rules pass that uses them */

/* per-rarity pools (mana & endurance share one table) and HP for souls AND items:
   items roll small slices of these ranges so they never redefine the stat scale */
const SOUL_MANA_RANGES = [[2,5],[5,10],[8,20],[20,40],[30,50],[40,50],[50,100],[100,500],[250,1000]];
const SOUL_HP_RANGES   = [[600,1300],[800,1550],[1000,1800],[1200,2000],[1400,2300],[1600,2600],[1500,3000],[2500,5000],[3000,10000]];
function genSoul(rarIdx){
  const rar = RARITIES[rarIdx];
  const stats = {};
  // souls define EVERY stat now — bodies give none.
  // t: 0 for lame souls, 1 for GODLY souls — used to blend stat ranges by rarity
  const t = clamp((rar.mult - 0.55) / (3.4 - 0.55), 0, 1);
  const mix = (lo0, lo1, hi0, hi1) => { const lo = R.f(lo0, lo1), hi = R.f(hi0, hi1); return lo + (hi-lo)*t; };
  // mana/endurance/health use explicit per-rarity tables
  // offense & defense: roll the rarity's point budget, then split it randomly
  // across the offense/defense stats (signature stats take a bigger share)
  const [plo, phi] = SOUL_POINT_RANGES[clamp(rarIdx, 0, 8)];
  const budget = R.f(plo, phi);
  const sig = R.shuffle(OFFDEF_KEYS).slice(0, 2 + Math.floor(rarIdx/3));
  const weights = {};
  for (const k of OFFDEF_KEYS) weights[k] = sig.includes(k) ? R.f(2, 3.5) : R.f(.25, 1);
  const wsum = OFFDEF_KEYS.reduce((s,k)=>s+weights[k], 0);
  for (const k of STAT_KEYS){
    if (['hp','luck','speed','atkSpeed','range','scale','vampirism'].includes(k)) continue;
    if (OFFDEF_KEYS.includes(k)){ stats[k] = Math.max(1, Math.round(budget * weights[k] / wsum * (SOUL_STAT_SCALE[k]||1) * 10)/10); continue; }
    if (k==='mana' || k==='endurance'){ const [lo,hi] = SOUL_MANA_RANGES[clamp(rarIdx,0,8)]; stats[k] = Math.round(R.f(lo,hi)*10)/10; continue; }
    // regen minimums live on the soul: always "minimum + random"
    if (k==='healthRegen'){ stats[k] = Math.round((5 + mix(1,3,40,60))*10)/10; continue; }
    if (k==='manaRegen' || k==='enduranceRegen'){ stats[k] = Math.round((0.5 + mix(0,.2,0,4))*10)/10; continue; }
  }
  stats.hp = R.i(SOUL_HP_RANGES[clamp(rarIdx,0,8)][0], SOUL_HP_RANGES[clamp(rarIdx,0,8)][1]);
  // hidden stats: very rare rolls, shown on the character page when present
  if (R.chance(.015 + rarIdx*.012)) stats.luck = Math.round(R.f(1, 2.5)*10)/10;
  if (R.chance(.02 + rarIdx*.015)) stats.speed = Math.round(R.f(4, 9)*10)/10;      // % movement speed
  if (R.chance(.02 + rarIdx*.015)) stats.atkSpeed = Math.round(R.f(4, 9)*10)/10;   // % attack/cast speed
  if (R.chance(.015 + rarIdx*.012)) stats.range = Math.round(R.f(4, 9)*10)/10;     // % attack/spell range
  if (R.chance(.015 + rarIdx*.012)) stats.scale = Math.round(R.f(4, 9)*10)/10;     // % spell scaling factor
  if (R.chance(.015 + rarIdx*.012)) stats.vampirism = Math.round(R.f(2, 5)*10)/10; // % of damage dealt healed
  const traits = []; // traits are a BODY property now
  const survival = clamp(1.0 - rarIdx*0.1 - R.f(0, .1), 0.05, 1);
  return {
    id: uid(), rarity: rarIdx,
    name: soulName(rarIdx),
    stats, traits,
    level: 1, xp: 0, // the level is carried by the soul, body to body
    deaths: 0, // survival chance: rolled per rarity band, -10% each death
    survival,
  };
}
const SOUL_A = ['Ashen','Whispering','Starved','Gilded','Broken','Radiant','Howling','Frostbitten','Weeping','Crimson','Hollow','Thundertouched','Rotten','Silent','Burning'];
const SOUL_B = ['Wanderer','King','Beggar','Child','Beast','Choir','Doubt','Vow','Remnant','Echo','Regret','Hunter','Oracle','Fool','Titan'];
function soulName(rarIdx){
  let base = R.pick(SOUL_A)+' '+R.pick(SOUL_B);
  if (rarIdx >= 6) base = R.pick(['Ancient','Primeval','Unchained','Deathless'])+' '+base;
  return base;
}
function soulSurvivalChance(soul){
  // lower-rarity souls start safer: lame 90-100%, each rarity tier -10%.
  // Older saves predate the field — roll it lazily on first read.
  if (soul.survival === undefined){
    const base = 1.0 - (soul.rarity||0)*0.1;
    soul.survival = clamp(base - R.f(0, .1), 0.05, 1);
  }
  return clamp(soul.survival - soul.deaths*0.1 + (soul.reviveBonus||0)/100, 0.05, 1);
}
function rollDice(n){ let s=0; for (let i=0;i<n;i++) s += R.i(1,6); return s; }

/* ------------------- Items ------------------- */
const ITEM_SLOTS = ['weapon','armor','trinket'];
const ITEM_NAMES = {
  weapon: ['Rusty Sword','Iron Blade','Bone Axe','Runed Dagger','Warhammer','Soul Reaver','Cursed Falchion','Starforged Edge','Witherbrand','Kingslayer'],
  armor:  ['Torn Tunic','Leather Vest','Chainmail','Plate Cuirass','Shadowweave','Dragonplate','Ward of Whispers','Bloodwrought Mail','Aegis of the Deep'],
  trinket:['Cracked Ring','Bone Charm','Lucky Coin','Mana Locket','Eye Pendant','Voidstone','Heart of Ember','Idol of the Dungeon','Compass Shard'],
};
const ITEM_PREFIX = ['Cracked','Plain','Sturdy','Fine','Enchanted','Runed','Accursed','Godforged','Doomtouched'];
/* spells that high-rarity "spellwoven" items can carry as a bonus action */
const BONUS_SPELL_POOL = ['cleave','whirlwind','execution','charge','fireball','iceshard','lightning','shadowbolt','voidlance','arcanemissile','rockthrow','meteor','arrowrain','plaguecloud','frostnova','firenova','holyburst','shockwave','wail','greaterheal','regen','lifedrain','rage','haste','stoneskin','warcry','blink','shadowstep','summon_wolf','summon_imp','summon_golem','skyfall','icecomet','holypillar','chainlightning','bladeorbit','firemine','flamewave','tidalwave','swordjump','seismicleap','firewall','voidnova','blizzard','emberstorm','sunlance','deadeye','riftblink','soulrip','spiritorbit',
  'spark','javelin','stonefist','backstep','emberfist','chilltouch','mendwort','splashtide','emberwake','thornwhip','gravemine','bulwark','quicken','stonebolt','riftstep','stormlance','hexburst','blightwall','phantomleap','soulrend','rimetrap','holynova','twinfangs','rimechain','meteorshower','voidmaelstrom','aegiswall','spectralarchers','tempest','vampiricblade','fenmire','dragonbreath','stormcaller','voidreaver','plaguewind','wolfpack','timewarp','apocalypse','pandemonium','cataclysmwall','phoenixmend','soulstorm','wormhole','godlance','legiondoom','chronozeal','armageddon','genesis',
  'glint','dustdevil','pebbletoss','cinder','dewdrop','splint','jog','chinup','slap','headbutt','sidestep','vent','ripple','prod','trapjaw','wispbolt','hexnail','briarpatch','tithe','hop','geyser','bonfire','gustslam','oakskin','adrenaline','shardvolley','cindervolley','bonestake','sweepkick','rolldodge','shadowmist','gravechill','thornmine','sparkwall','mudwall','spiritsnap','staticleap','soulpull','aegisring','windstep','thunderpike','lavaburst','avalanche','bonewall','mirrormist','bloodritual','cryptcall','fenpipers','soulcleave','glacierspike','staticfield','warhorn','gravewalk','sunflare','venomring','icepivot','hexchain','bastion','nightmare','mendfield','sawstorm','wyrmfire','glaciersurge','quakestamp','thornprison','ravenousmist','ghoulpack','stormbrand','voidstep','crimsonedge','cyclonelance','sanctifiedground','runeshield','frenzy','cometfall','webveil','spectrallance','ironmaiden','maelstromcage','ashenleap','drakonid','judgment','oblivionlance','bloodnova','tempestcage','winternight','wildhunt','stormcrown','risenlegion','godfist','eclipse','infernogate','timestutter','lifebloom','soulpyre','gravitywell','trollblood','voidrain','miragestep','crusade','sunwrath','voidtide','bedlam','worldtree','frostrequiem','infernalswarm','chronoclasm','divinewall','soulforge','bloodfeast','entropyveil','titanleap','lightningcrown','plaguespreader','eternalflame','lastjudgment','mirrorblade','voidmaw','angelsbreath','timestrike','olympus','voiddevourer','bloodlegion','glacialera','sunscourge','wyrmtail','doomherald','aeonprison','reaperharvest','godhand','nightfall','titansblood','angelchoir','voidrift','stormborn','hellrift','bonereaper','gravitycrush','timewraiths','executioner','omegapoint','ragnarok','worldserpent','eternity','lightyears','blackhole','heavenfall','godwrath','antimat','finalword',
  'aeonstorm','singularity','bladetempest','phasefrenzy','thornspire',
  'wallofsouls','lavarift','cometstorm','leviathanwave','windingroot','cindercone'];
/* ITEMS share the souls' economy: each item rolls a POINT BUDGET from
   ITEM_POINT_RANGES (roughly a quarter of the soul's budget at the same tier,
   concentrated on 1-5 stats instead of the soul's 7), and one point buys
   SOUL_STAT_SCALE units of that stat — so a godly item's signature stat is a
   real addition next to a godly soul instead of a rounding error. Signature
   stats take a bigger share, exactly like on souls. Crit and penetration ride
   their own capped ladders (ITEM_CRIT_RANGES / ITEM_PEN_RANGES) instead of the
   budget. Pools, regens and HP roll as small slices of the souls' own
   per-rarity ranges (SOUL_MANA_RANGES / SOUL_HP_RANGES) so items never redefine
   the stat scale. */
const ITEM_POINT_RANGES = [
  [1,6],        // lame
  [3,15],       // Ok
  [8,45],       // nearly good
  [25,110],     // not bad
  [60,280],     // cool
  [160,700],    // amazing
  [400,1650],   // crazy
  [1000,4000],  // MOTHERFUCKER
  [2400,9600],  // GODLY!!
];
/* crit and penetration on items DON'T ride the point budget (scale 1.8-1.4
   would push them into the thousands): they roll from their own per-rarity
   ladders. Crit chance caps at 600% (MOTHERFUCKER tops at 480); penetration
   caps where penEff() lands just under 60% effective (PEN_SOFT = 85):
   lame ~1-4.5% ... MOTHERFUCKER ~31-51% ... GODLY ~39-60% effective. */
const ITEM_CRIT_RANGES = [[4,18],[9,35],[15,55],[25,85],[42,130],[70,200],[110,300],[180,480],[260,600]];
const ITEM_PEN_RANGES  = [[1,4],[2,8],[4,14],[7,22],[11,32],[17,45],[26,62],[38,88],[55,127]];
/* the point budget only spreads over the raw stats — crit/pen use the ladders above */
const ITEM_BUDGET_KEYS = ['force','intelligence','armor','magicArmor'];
function genItem(rarIdx){
  if (G.testMode) rarIdx = Math.max(rarIdx||0, 5); // test descent: nothing below amazing
  const ri = clamp(rarIdx, 0, 8);
  const rar = RARITIES[ri];
  const slot = R.pick(ITEM_SLOTS);
  const bonus = {};
  const n = 1 + Math.floor(ri/2) + (R.chance(.3)?1:0);
  const pool = R.shuffle(ITEM_BUDGET_KEYS).slice(0, Math.min(n, 4));
  const [plo, phi] = ITEM_POINT_RANGES[ri];
  const budget = R.f(plo, phi);
  const sig = R.shuffle(pool).slice(0, Math.max(1, Math.floor(ri/3)));
  const weights = {};
  for (const k of pool) weights[k] = sig.includes(k) ? R.f(2, 3.5) : R.f(.25, 1);
  const wsum = pool.reduce((s,k)=>s+weights[k], 0);
  for (const k of pool){
    bonus[k] = Math.max(1, Math.round(budget * weights[k] / wsum * (SOUL_STAT_SCALE[k]||1) * 10)/10);
  }
  if (R.chance(.35 + ri*.06)){ // crit: coherent ladder, never the budget's thousands
    const [lo,hi] = ITEM_CRIT_RANGES[ri];
    bonus.crit = Math.round(R.f(lo,hi)*10)/10;
  }
  for (const k of ['armorPen','magicPen']){
    if (R.chance(.25 + ri*.05)){
      const [lo,hi] = ITEM_PEN_RANGES[ri];
      bonus[k] = Math.round(R.f(lo,hi)*10)/10;
    }
  }
  // t: 0 for lame items, 1 for GODLY items — sizes the pool/regen/HP slices
  const t = clamp((rar.mult - 0.55) / (3.4 - 0.55), 0, 1);
  if (R.chance(.3)){ // one pool stat: a slice of the soul's own mana/endurance range
    const [lo,hi] = SOUL_MANA_RANGES[ri];
    bonus[R.chance(.5)?'mana':'endurance'] = Math.max(2, Math.round(R.f(lo,hi)*.12));
  }
  if (R.chance(.25)) bonus.healthRegen = Math.round((1 + t*R.f(4,14))*10)/10;
  if (R.chance(.25)) bonus[R.chance(.5)?'manaRegen':'enduranceRegen'] = Math.max(.1, Math.round((0.1 + t*R.f(.2,1.2))*10)/10);
  if (R.chance(.12 + ri*.02)){ // HP: an 8-14% slice of the soul's HP range
    const [lo,hi] = SOUL_HP_RANGES[ri];
    bonus.hp = Math.max(10, Math.round(R.i(lo,hi) * R.f(.08,.14)));
  }
  const it = {
    id: uid(), kind:'item', slot, rarity: ri,
    name: (ri>=4 ? R.pick(ITEM_PREFIX.slice(2)) : R.pick(ITEM_PREFIX.slice(0,4)))+' '+R.pick(ITEM_NAMES[slot]),
    bonus,
  };
  if (R.chance(.02 + ri*.01)) it.bonus.luck = Math.round(R.f(1,2.5)*10)/10; // hidden Luck: very rare on items
  // hidden stats on items are vanishingly rare — they stack on top of the soul's base
  const HIDDEN_ITEM = { speed:.012, atkSpeed:.012, range:.012, scale:.012, vampirism:.008 };
  for (const k in HIDDEN_ITEM){
    if (R.chance(HIDDEN_ITEM[k]*(1 + ri*.5))) it.bonus[k] = Math.round(R.f(2,5)*10)/10;
  }
  // the rare DISCOVER trait: each item holding it reveals one shrine card
  if (ri >= 4 && R.chance(.05 + ri*.015)){ it.discover = 1; it.name = 'All-Seeing ' + it.name; }
  if (ri >= 6 && R.chance(.5)){ // top rarities can weave a spell into the item — a bonus action slot
    it.spell = R.pick(BONUS_SPELL_POOL);
    it.name = 'Spellwoven ' + it.name;
  }
  return it;
}
function genPotion(){
  const t = R.chance(.6) ? 'heal' : 'mana';
  return { id: uid(), kind:'potion', ptype:t, rarity:0, name: t==='heal'?'Healing Draught':'Mana Philtre', heal: t==='heal'? 520 : 0, mana: t==='mana'? 560 : 0 };
}
/* scroll rarity distribution is driven by difficulty, not luck: a fresh run
   sees mostly lame/Ok with zero apex spells, and deeper difficulty shifts the
   whole curve up until MF/GODLY are live. Anchors at difficulty 0 / 100 / 200,
   linear between them, clamped outside. */
const SCROLL_RAR_ANCHORS = [
  { d: 0,   w: [60, 15,  7, 12,  6,  0,  0,  0,  0] },
  { d: 100, w: [ 0,  5, 30, 20, 15, 10,  5, 10,  5] },
  { d: 200, w: [ 0,  0,  5, 10, 15, 25, 20, 15, 10] },
];
function scrollRarityWeights(diff){
  const d = Math.max(0, diff||0);
  let a = SCROLL_RAR_ANCHORS[0], b = SCROLL_RAR_ANCHORS[SCROLL_RAR_ANCHORS.length-1];
  for (let i=0;i<SCROLL_RAR_ANCHORS.length-1;i++){
    if (d >= SCROLL_RAR_ANCHORS[i].d && d <= SCROLL_RAR_ANCHORS[i+1].d){ a = SCROLL_RAR_ANCHORS[i]; b = SCROLL_RAR_ANCHORS[i+1]; break; }
  }
  const t = b.d===a.d ? 0 : clamp((d-a.d)/(b.d-a.d), 0, 1);
  return a.w.map((v,i)=> v + (b.w[i]-v)*t);
}
function genScroll(luck){
  const w = scrollRarityWeights(G.diffScore);
  if (G.testMode){ w[0] = 0; w[1] = 0; } // test descent: never lame/Ok, whatever the difficulty
  const lk = Math.max(0, (luck===undefined ? (G.player ? statOf(G.player,'luck')||0 : 0) : luck));
  for (let i=1;i<9;i++) w[i] *= 1 + lk*0.08*i; // luck slightly bends the curve toward rarer tiers; zero tiers stay zero
  const byRar = [[],[],[],[],[],[],[],[],[]];
  for (const id in SPELLS) byRar[SPELLS[id].rar||0].push(id);
  const entries = [];
  for (let r=0;r<9;r++){
    if (!byRar[r].length || w[r]<=0) continue;
    const share = w[r]/byRar[r].length; // each spell of a tier shares its tier's slice
    for (const id of byRar[r]) entries.push([id, share]);
  }
  const spell = entries.length ? R.weighted(entries) : R.pick(Object.keys(SPELLS));
  return { id: uid(), kind:'scroll', rarity: SPELLS[spell] ? (SPELLS[spell].rar||0) : 0, spell, name:'Spell Scroll' };
}

/* ------------------- Shrine relics: activatable charms with 1-5 uses -------------------
   Fifty activatable charms. Each declares its effect as one or more steps (eff):
   steps touching the mobs (RELIC_MOB_ACTS in combat.js) are host-authoritative in
   co-op, the rest apply to whoever activates the relic. */
const RELICS = {
  stopwatch:  { name:'Zodiac Stopwatch',   icon:'⌛', desc:'Freezes every enemy in the room for 5 seconds.',
    eff:[{ act:'stunAll', t:5, ring:520, color:'#8ad8e8', txt:'TIME STOPS' }] },
  pyre:       { name:'Chamber Pyre',       icon:'🔥', desc:'A fire nova engulfs the entire arena, burning everything it touches.',
    eff:[{ act:'dmgAll', burn:4, ring:560, shake:10, color:'#ff7031' }] },
  colossus:   { name:'Colossus Idol',      icon:'🗿', desc:'Summons a gigantic stone ally that fights at your side for 1-3 minutes.',
    eff:[{ act:'colossus' }] },
  titanwall:  { name:'Titan Tablet',       icon:'🧱', desc:'Raises a colossal wall that splits the arena in two for 12 seconds.',
    eff:[{ act:'wall', dir:'v', life:12, block:true, color:'#a08a68' }] },
  veil:       { name:'Phantom Veil',       icon:'👻', desc:'You become untouchable for 4 seconds.',
    eff:[{ act:'invuln', t:4, color:'#b8a8e8', txt:'UNTOUCHABLE' }] },
  storm:      { name:'Storm Sigil',        icon:'⚡', desc:'Lightning strikes every enemy in the room.',
    eff:[{ act:'storm', color:'#e8e86a' }] },
  chalice:    { name:'Silver Chalice',     icon:'🏆', desc:'Fully restores your health, mana and endurance.',
    eff:[{ act:'restore', hp:1, mana:1, end:1, color:'#7fd4a8', txt:'RENEWED' }] },
  frostheart: { name:'Heart of Winter',    icon:'❄️', desc:'A wave of killing frost chills every enemy for 4 seconds.',
    eff:[{ act:'dmgAll', chill:4, color:'#7ad8ff', ring:560 }] },
  quake:      { name:'Quake Totem',        icon:'🌋', desc:'The floor erupts: every enemy is hurled away and battered.',
    eff:[{ act:'knock', dist:170, dmg:true, color:'#c88a4a' }] },
  banshee:    { name:'Banshee Wail',       icon:'😱', desc:'A dreadful scream fills the arena; every enemy flees for 3 seconds.',
    eff:[{ act:'dmgAll', fear:3, dmgMult:.5, color:'#b8a8e8' }] },
  hexcloth:   { name:'Witch’s Hexcloth',   icon:'🕯️', desc:'Curses every enemy: they deal 30% less damage for 4 seconds.',
    eff:[{ act:'dmgAll', curse:4, dmgMult:.3, color:'#c878ff' }] },
  plague:     { name:'Plague Jar',         icon:'☠️', desc:'Shatters into miasma that poisons every enemy for 4 seconds.',
    eff:[{ act:'dmgAll', dot:12, dotDur:4, dmgMult:.3, color:'#8fd86a' }] },
  gale:       { name:'Gale Horn',          icon:'🌪️', desc:'A hurricane gust hurls every enemy across the arena.',
    eff:[{ act:'knock', dist:260, dmg:false, color:'#9ad8e8' }] },
  sunburst:   { name:'Sunburst Lens',      icon:'☀️', desc:'Focused sunlight scorches the entire arena.',
    eff:[{ act:'dmgAll', dmgMult:1.4, shake:8, color:'#fff2b0' }] },
  moonveil:   { name:'Moonlight Aegis',    icon:'🌙', desc:'Untouchable for 2.5 seconds, and moonlight mends 30% of your health.',
    eff:[{ act:'invuln', t:2.5, color:'#c8d8ff' }, { act:'restore', hp:.3, color:'#c8d8ff' }] },
  hearth:     { name:'Traveler’s Hearth',  icon:'🏕️', desc:'The warmth of a distant home restores 60% of your health.',
    eff:[{ act:'restore', hp:.6, color:'#e8a86a' }] },
  spring:     { name:'Crystal Spring',     icon:'💧', desc:'Living water refills your mana completely.',
    eff:[{ act:'restore', mana:1, color:'#5a8fd8' }] },
  feast:      { name:'Goblin Feast',       icon:'🍗', desc:'A phantom banquet: endurance fully restored, 30% health back.',
    eff:[{ act:'restore', end:1, hp:.3, color:'#c8d86a' }] },
  chrono:     { name:'Chrono Glass',       icon:'⏳', desc:'Time bends around you: +30% movement speed for 8 seconds.',
    eff:[{ act:'buff', buffs:[{ b:'haste', t:8, a:.3 }], color:'#ffe95a' }] },
  bloodfang:  { name:'Bloodfang Idol',     icon:'🐺', desc:'Bestial fury: +30% Force for 8 seconds.',
    eff:[{ act:'buff', buffs:[{ b:'rage', t:8, a:.3 }], color:'#d85a5a' }] },
  bulwark:    { name:'Bulwark Rune',       icon:'🛡️', desc:'Stone-skin: +30% Armor for 8 seconds.',
    eff:[{ act:'buff', buffs:[{ b:'stoneskin', t:8, a:.3 }], color:'#8a9ab8' }] },
  aegis:      { name:'High Aegis',         icon:'✨', desc:'A holy ward: +30% Armor and Magic Armor for 8 seconds.',
    eff:[{ act:'buff', buffs:[{ b:'blessing', t:8, a:.3 }], color:'#fff2b0' }] },
  drum:       { name:'Drum of Tempo',      icon:'🥁', desc:'A warbeat: +30% speed for 5 seconds, endurance fully restored.',
    eff:[{ act:'buff', buffs:[{ b:'haste', t:5, a:.3 }], end:1, color:'#e8c04a' }] },
  wolfpack:   { name:'Wolf Pack Totem',    icon:'🐾', desc:'Two spirit wolves fight beside you for 30 seconds.',
    eff:[{ act:'summon', key:'wolf_minion', n:2, life:30, hpMult:2.2, dmgMult:2, color:'#8fa8c8' }] },
  voidswarm:  { name:'Voidling Swarm',     icon:'🕸️', desc:'Three voidlings slip out of the shard and hunt for 25 seconds.',
    eff:[{ act:'summon', key:'void_bat', n:3, life:25, hpMult:2, dmgMult:2, color:'#6b4a9a' }] },
  trumpet:    { name:'Bone Trumpet',       icon:'🎺', desc:'Two skeleton archers rise from the ground and fight for 30 seconds.',
    eff:[{ act:'summon', key:'skel_archer', n:2, life:30, hpMult:2.2, dmgMult:2, color:'#d8c8a8' }] },
  golemcore:  { name:'Golem Core',         icon:'🪨', desc:'A mighty golem rises to guard you for 60 seconds.',
    eff:[{ act:'summon', key:'golem_minion', n:1, life:60, hpMult:3, dmgMult:2.2, r:26, color:'#a08a68' }] },
  comet:      { name:'Falling Comet',      icon:'☄️', desc:'A comet levels the arena and stuns everything for 1 second.',
    eff:[{ act:'dmgAll', dmgMult:1.8, stun:1, shake:12, color:'#ffb04a' }] },
  voidwell:   { name:'Void Well',          icon:'🕳️', desc:'Tears the void open: every enemy loses 25% of its maximum health.',
    eff:[{ act:'execute', pct:.25, color:'#d84aff' }] },
  guillotine: { name:'Phantom Guillotine', icon:'⚔️', desc:'Executes the wounded: 40% max health to anything below half.',
    eff:[{ act:'execute', pct:.4, belowHalf:true, color:'#ff3355' }] },
  earthsplit: { name:'Earthsplitter',      icon:'🌍', desc:'A fissure crosses the arena, walling it in half for 10 seconds.',
    eff:[{ act:'wall', dir:'h', life:10, block:true, color:'#a08a68' }] },
  labyrinth:  { name:'Labyrinth Stone',    icon:'🧩', desc:'Twin walls rise, carving the arena into three lanes for 10 seconds.',
    eff:[{ act:'wall', dir:'two', life:10, block:true, color:'#8a7a9a' }] },
  mirror:     { name:'Mirror Shard',       icon:'🪞', desc:'Untouchable for 1.5 seconds, then the shard explodes around you.',
    eff:[{ act:'invuln', t:1.5, color:'#b8e8e8' }, { act:'novaAround', radius:280, dmgMult:1.2, color:'#b8e8e8' }] },
  beacon:     { name:'Warden’s Beacon',    icon:'🚨', desc:'A piercing light stuns every enemy for 2 seconds.',
    eff:[{ act:'stunAll', t:2, ring:480, color:'#ffe95a' }, { act:'dmgAll', dmgMult:.4, color:'#ffe95a' }] },
  warhorn:    { name:'War Horn',           icon:'📢', desc:'Your force swells (+25% for 6s) and enemies are thrown back.',
    eff:[{ act:'buff', buffs:[{ b:'rage', t:6, a:.25 }] }, { act:'knock', dist:110, dmg:false, color:'#c88a4a' }] },
  sanguine:   { name:'Sanguine Cup',       icon:'🩸', desc:'Drinks deep: restores 50% of your health.',
    eff:[{ act:'restore', hp:.5, color:'#d85a6a' }] },
  phoenix:    { name:'Phoenix Ash',        icon:'🕊️', desc:'Flames scour the arena while the ash mends 40% of your health.',
    eff:[{ act:'dmgAll', burn:3, color:'#ff9a4a' }, { act:'restore', hp:.4, color:'#ff9a4a' }] },
  glacier:    { name:'Glacier Seed',       icon:'🧊', desc:'Plants a glacier: every enemy is chilled for 6 seconds.',
    eff:[{ act:'statusAll', chill:6, color:'#7ad8ff', ring:560 }] },
  bramble:    { name:'Bramble Crown',      icon:'🌵', desc:'Thorns erupt beneath every enemy, wounding and slowing them.',
    eff:[{ act:'dmgAll', dmgMult:.6, chill:2, color:'#8fd86a' }] },
  lamp:       { name:'Ember Lamp',         icon:'🪔', desc:'Sets every enemy ablaze for 6 seconds.',
    eff:[{ act:'statusAll', burn:6, color:'#ff7031', ring:560 }] },
  cyclone:    { name:'Twin Cyclone',       icon:'💠', desc:'Two cyclones sweep the arena, tossing and chilling enemies.',
    eff:[{ act:'knock', dist:150, dmg:false, color:'#9ad8e8' }, { act:'statusAll', chill:2, color:'#7ad8ff' }] },
  starfall:   { name:'Starfall Chart',     icon:'⭐', desc:'Stars fall on every enemy in the room.',
    eff:[{ act:'storm', dmgMult:1.3, color:'#fff2b0' }] },
  eclipse:    { name:'Eclipse Seal',       icon:'🌑', desc:'Untouchable for 3 seconds while every enemy cowers in fear for 2.',
    eff:[{ act:'invuln', t:3, color:'#6b5a7a' }, { act:'statusAll', fear:2, color:'#6b5a7a' }] },
  ledger:     { name:'Bandit’s Ledger',    icon:'💰', desc:'A settled debt: a pouch of gold rains into your purse.',
    eff:[{ act:'gold', base:40, scale:.06 }] },
  anchor:     { name:'Kraken Anchor',      icon:'⚓', desc:'The anchor drops: every enemy is stunned for 3 seconds and dragged.',
    eff:[{ act:'stunAll', t:3, ring:480, color:'#5a8fd8' }, { act:'knock', dist:90, dmg:false, color:'#5a8fd8' }] },
  crown:      { name:'Tyrant’s Crown',     icon:'👑', desc:'Commanding presence: +25% Force and +25% speed for 6 seconds.',
    eff:[{ act:'buff', buffs:[{ b:'rage', t:6, a:.25 }, { b:'haste', t:6, a:.25 }], color:'#e8c04a' }] },
  fairy:      { name:'Fairy Dust',         icon:'🧚', desc:'You shimmer with otherworldly speed for 10 seconds.',
    eff:[{ act:'buff', buffs:[{ b:'haste', t:10, a:.35 }], color:'#ffb0d8' }] },
  powder:     { name:'Powder Keg',         icon:'🧨', desc:'A deafening blast ravages the entire arena.',
    eff:[{ act:'dmgAll', dmgMult:1.6, shake:12, color:'#ff8a4a' }] },
  toadstool:  { name:'Spore Crown',        icon:'🍄', desc:'Toxic spores poison (8/s for 4s) and chill every enemy.',
    eff:[{ act:'dmgAll', dot:8, dotDur:4, chill:2, dmgMult:.4, color:'#a8d86a' }] },
  tome:       { name:'Grimoire of Echoes', icon:'📕', desc:'Restores all mana and lashes every enemy with arcane force.',
    eff:[{ act:'restore', mana:1 }, { act:'dmgAll', dmgMult:.8, color:'#8ad8ff' }] },
};
function genRelic(rarIdx){
  const key = R.pick(Object.keys(RELICS));
  const uses = Math.min(5, 1 + R.i(0, 1 + Math.floor(rarIdx*0.8))); // higher rarity charms hold more charges
  const d = RELICS[key];
  return { id: uid(), kind:'relic', relic:key, rarity:rarIdx, uses, name:d.name };
}
/* ============================================================
   MOBS — difficulty score, thematic categories, enemy catalog
   ============================================================

   ENEMY APPARITION — the dungeon keeps a difficulty SCORE: a plain
   number (not a coefficient) that grows every time you uncover a room.
   Each floor hands out a bigger random chunk per room: floor 1 gives
   +0..3, floor 2 +2..6, floor 3 +4..9, and so on. The score maps onto
   the enemy DIFFICULTY TIER (1-20). There are 100 distinct enemy designs
   at tier 1, 95 at tier 2, … down to 5 at tier 20 (count = 105 - 5·tier).

   ENEMY DESIGN — every enemy's stats are GENERATED from its difficulty
   tier and role, then boosted by a rolled rarity (rollMobRarity, same as
   before). Designs are grouped into thematic categories; each category
   lives inside a difficulty band and the highest bands (void, draconic,
   celestial) deliberately only contain high-tier mobs. A room draws 1-3
   themes and spends its budget on enemies from those themes. */

/* ------------------- Difficulty score ------------------- */
const DIFF_ROOM_GAIN = {
  1:[0,3], 2:[2,6], 3:[4,9], 4:[6,12], 5:[8,15], 6:[10,17],
  7:[12,19], 8:[14,22], 9:[16,24], 10:[18,26],
};
/* every newly uncovered room grants this much difficulty score on the current floor */
function rollDiffGain(floor){
  const [lo,hi] = DIFF_ROOM_GAIN[clamp(floor,1,10)];
  return R.i(lo,hi);
}
/* difficulty score → enemy tier (1-50). A sqrt curve: stronger designs arrive
   FAST (tier ~7 by score 50, ~11 by 130, ~17 by 300) so mid floors never grind
   on the same low-tier mobs; the 50 cap is hit around score ~2400, near the
   end of floor 10. */
function diffTierFor(score){
  const s = score||0;
  if (s < 4) return 0.2;
  if (s < 9) return 0.5;
  return clamp(Math.floor(Math.sqrt(s)), 1, 50);
}
/* distinct designs per tier: 100 at tier 1 … 5 at tier 20 */
function enemyCountForTier(t){ return 105 - 5*t; }
/* elite rooms multiply the room's difficulty-score budget by this */
const ELITE_BUDGET_MULT = 2.3;

/* ------------------- Roles -------------------
   Every design fills one role; the role shapes the generated stats,
   the budget cost (swarm vermin are cheap, horrors are expensive),
   the AI behavior and whether the enemy casts magic. */
/* small roles retire as tiers climb: past tier 10 swarms stop spawning,
   past 20 stalkers, past 30 hunters, past 40 casters — so big-budget rooms
   trend toward fewer, tougher monsters instead of endless small fry */
const ROLE_MAX_TIER = { swarm:10, stalker:20, hunter:30, caster:40 };
const MOB_ROLES = {
  swarm:   { label:'Swarm',   hp:.4,  dmg:.65, speed:205, cost:1, behavior:'zigzag' },
  stalker: { label:'Stalker', hp:.7,  dmg:1.0, speed:180, cost:2, behavior:'zigzag' },
  hunter:  { label:'Hunter',  hp:1.0, dmg:1.1, speed:140, cost:3, behavior:'chase' },
  caster:  { label:'Caster',  hp:.6,  dmg:1.25,speed:95,  cost:4, behavior:'shooter', magic:true },
  brute:   { label:'Brute',   hp:1.9, dmg:1.4, speed:80,  cost:5, behavior:'chase' },
  tank:    { label:'Bulwark', hp:2.8, dmg:.8,  speed:55,  cost:6, behavior:'chase' },
  horror:  { label:'Horror',  hp:1.5, dmg:1.6, speed:95,  cost:7, behavior:'chase' },
};

/* ------------------- Movement abilities -------------------
   From tier 2 up, some designs gain a signature movement trick — the
   chance rises with the design's tier, and the ability fits its role:
   stalkers and hunters dash, brutes lunge behind a heavy wind-up, swarms
   burst into haste, casters sidestep out of trouble. Bulwarks stay put:
   their identity is being an unmoving wall. */
const MOB_MOVE_DEFS = {
  dash:     { cd:5.5, wind:.28, dur:.32, mult:3.4 },
  lunge:    { cd:8,   wind:.4,  dur:.42, mult:2.6 },
  haste:    { cd:9,   wind:0,   dur:2,   mult:1.75 },
  sidestep: { cd:6,   wind:.15, dur:.22, mult:2.8 },
};
const MOB_ROLE_MOVES = {
  swarm:   [ ['haste',3], ['dash',1] ],
  stalker: [ ['dash',3], ['haste',2] ],
  hunter:  [ ['dash',3], ['lunge',1] ],
  caster:  [ ['sidestep',3], ['haste',1] ],
  brute:   [ ['lunge',3], ['dash',1] ],
  tank:    [],
  horror:  [ ['dash',2], ['lunge',2] ],
};
function mobMoveChance(tier, elite){
  if (!tier || tier < 2) return 0;
  const c = Math.min(.72, .32 + (tier-2)*.045);
  return elite ? Math.min(.9, c*1.8) : c;
}
function rollMobMove(role, tier, elite){
  const pool = MOB_ROLE_MOVES[role] || [];
  if (!pool.length || !R.chance(mobMoveChance(tier, elite))) return null;
  let tot = 0; for (const p of pool) tot += p[1];
  let r = R.f(0, tot);
  for (const p of pool){
    if ((r -= p[1]) <= 0){
      const d = MOB_MOVE_DEFS[p[0]];
      return { id:p[0], t:d.cd * Math.max(.65, 1 - (tier-2)*.04) * R.f(.8, 1.3) };
    }
  }
  return null;
}

/* ------------------- Thematic categories -------------------
   lo/hi: the difficulty tiers this theme's designs live in. Themes with a
   high `lo` are end-game-only. Each theme carries its visual identity
   (palette, size), the resistances / immunities / special attack its
   designs grow into (unlocked at their tier), and its name vocabulary. */
const MOB_THEMES = [
  { id:'vermin', name:'Vermin & Rodents', lo:1, hi:8, size:.75,
    colors:['#8a7a6a','#9a8a5a','#7a6a5a','#a89a6a','#6b5f4a'],
    bases:[ {n:'Rat',role:'swarm',s:.8}, {n:'Bat',role:'swarm',s:.65}, {n:'Roach',role:'swarm',s:.6},
            {n:'Weasel',role:'stalker',s:.7}, {n:'Spider',role:'stalker',s:.8}, {n:'Beetle',role:'hunter',s:.95},
            {n:'Centipede',role:'stalker',s:.85}, {n:'Plague Rat',role:'hunter',s:1} ],
    epithets:['Sewer','Gutter','Starved','Gnawing','Feral','Bloated','Rabid','Dungeon'],
    resist:{ type:'phys', tier:5 },
    immune:[ ['fear',4], ['stun',8] ],
    special:{ kind:'summon', tier:6, cd:8 },
    desc:'Cheap vermin — they swarm, they bite, they die. Mostly.' },

  { id:'swamp', name:'The Drowned Fen', lo:1, hi:12, size:1,
    colors:['#7fc832','#4a7a5a','#7ad8a0','#5a9f4a','#3a5a4a'],
    bases:[ {n:'Leech',role:'swarm',s:.7}, {n:'Bog Frog',role:'swarm',s:.9}, {n:'Marsh Wisp',role:'caster',s:.9},
            {n:'Slime',role:'swarm',s:1}, {n:'Fen Stalker',role:'stalker',s:1}, {n:'Plague Toad',role:'hunter',s:1.15},
            {n:'Leech Bloater',role:'brute',s:1.3}, {n:'The Drowned',role:'hunter',s:1.05} ],
    epithets:['Fen','Bog','Murky','Drowned','Foaming','Sodden','Pox-ridden','Putrid'],
    resist:{ type:'magic', tier:6 },
    immune:[ ['burn',5], ['stun',10] ],
    special:{ kind:'volley', tier:4, cd:5 },
    desc:'Rot taken root in standing water. Everything here spits.' },

  { id:'undead', name:'The Restless Dead', lo:1, hi:15, size:1.05,
    colors:['#d8d2c4','#8f8f6b','#a05ad8','#5a3a8a','#c8c8a8'],
    bases:[ {n:'Skeleton',role:'hunter',s:.95}, {n:'Zombie',role:'hunter',s:1}, {n:'Ghoul',role:'stalker',s:1},
            {n:'Wraith',role:'caster',s:.95}, {n:'Bone Archer',role:'caster',s:.9}, {n:'Banshee',role:'stalker',s:.95},
            {n:'Crypt Horror',role:'horror',s:1.35}, {n:'Death Knight',role:'brute',s:1.3} ],
    epithets:['Restless','Grave-bound','Mouldering','Wailing','Consecrated','Ossified','Revenant','Cathedral'],
    resist:{ type:'phys', tier:4 },
    immune:[ ['fear',1], ['chill',9], ['curse',12] ],
    special:{ kind:'summon', tier:5, cd:9 },
    desc:'What the dungeon buries, it keeps. Death here is a career.' },

  { id:'nature', name:'The Verdant Rot', lo:2, hi:13, size:1.1,
    colors:['#4a7a3a','#5a8f3a','#7fd48a','#3a5a2a','#6fae3a'],
    bases:[ {n:'Moss Beast',role:'tank',s:1.3}, {n:'Thorn Stalker',role:'stalker',s:1}, {n:'Pollen Wisp',role:'caster',s:.9},
            {n:'Vine Lurker',role:'hunter',s:1.05}, {n:'Sporeling',role:'swarm',s:.7}, {n:'Root Horror',role:'horror',s:1.3},
            {n:'Bark Bulwark',role:'tank',s:1.35}, {n:'Grove Tyrant',role:'brute',s:1.4} ],
    epithets:['Blooming','Overgrown','Sap-fed','Choking','Photosynthetic','Rusted','Primordial','World'],
    resist:{ type:'phys', tier:5 },
    immune:[ ['burn',6], ['dot',9] ],
    special:{ kind:'heal', tier:7, cd:8 },
    desc:'The dungeon garden grows. You are the compost.' },

  { id:'arcane', name:'Arcane Aberrations', lo:2, hi:17, size:.95,
    colors:['#8f5ad8','#c878ff','#4a8fb8','#a05ad8','#6b5ab8'],
    bases:[ {n:'Mad Mage',role:'caster',s:.95}, {n:'Watchful Eye',role:'caster',s:.85}, {n:'Mimic',role:'hunter',s:1},
            {n:'Rune Horror',role:'horror',s:1.25}, {n:'Floating Tome',role:'caster',s:.85}, {n:'Prism Wisp',role:'swarm',s:.65},
            {n:'Spell Eater',role:'stalker',s:1}, {n:'Aether Brute',role:'brute',s:1.3} ],
    epithets:['Unbound','Glyph-wrought','Resonant','Distorted','Forbidden','Ninth-circle','Non-Euclidean','Eldritch'],
    resist:{ type:'magic', tier:5 },
    immune:[ ['curse',7], ['fear',13] ],
    special:{ kind:'blink', tier:6, cd:6 },
    desc:'Magic that stopped needing a wielder. It remembers being cast.' },

  { id:'construct', name:'Dungeon Constructs', lo:3, hi:16, size:1.2,
    colors:['#a08a68','#8f9bb8','#6a5a4a','#b0b0c0','#7a6a5a'],
    bases:[ {n:'Stone Golem',role:'tank',s:1.4}, {n:'Dungeon Jailer',role:'brute',s:1.3}, {n:'Sentry',role:'caster',s:.9},
            {n:'Crusher',role:'brute',s:1.35}, {n:'Pillar Horror',role:'horror',s:1.35}, {n:'Chainsworn',role:'hunter',s:1.05},
            {n:'Vault Warden',role:'tank',s:1.45}, {n:'Lockwork',role:'stalker',s:.95} ],
    epithets:['Rusted','Runed','Load-bearing','Oiled','Counterweighted','Torqued','Monolithic','Foundational'],
    resist:{ type:'phys', tier:3 },
    immune:[ ['fear',1], ['chill',8], ['dot',9], ['stun',13] ],
    special:{ kind:'nova', tier:8, cd:7 },
    desc:'The dungeon builds its own staff. Nobody signed for them.' },

  { id:'fire', name:'The Cinder Cult', lo:4, hi:19, size:1,
    colors:['#ff7031','#ff5020','#ffb05a','#d84a2a','#a83a1a'],
    bases:[ {n:'Cinder Imp',role:'caster',s:.85}, {n:'Flame Cultist',role:'caster',s:1}, {n:'Magma Hound',role:'stalker',s:1},
            {n:'Ash Revenant',role:'hunter',s:1.05}, {n:'Forge Brute',role:'brute',s:1.35}, {n:'Ember Wisp',role:'swarm',s:.65},
            {n:'Pyre Horror',role:'horror',s:1.3}, {n:'Slag Titan',role:'tank',s:1.45} ],
    epithets:['Smoldering','Blistered','Furnace-fed','Kindled','Molten','Scorched','White-hot','Solar'],
    resist:{ type:'magic', tier:7 },
    immune:[ ['burn',1], ['chill',15] ],
    special:{ kind:'nova', tier:5, cd:6 },
    desc:'Everything down here burns on purpose.' },

  { id:'beast', name:'Mythical Beasts', lo:5, hi:20, size:1.2,
    colors:['#c88a4a','#4a6b4a','#a84a5a','#8f7a3a','#5a7a9a'],
    bases:[ {n:'Dire Wolf',role:'stalker',s:1.05}, {n:'Griffon',role:'hunter',s:1.2}, {n:'Basilisk',role:'hunter',s:1.15},
            {n:'Chimera',role:'brute',s:1.4}, {n:'Manticore',role:'caster',s:1.1}, {n:'Roc',role:'hunter',s:1.25},
            {n:'Behemoth',role:'tank',s:1.5}, {n:'Kirin',role:'caster',s:1.1} ],
    epithets:['Elder','Primeval','Sovereign','Maneless','Ashmane','Stormmane','Gods-born','Apocryphal'],
    resist:{ type:'phys', tier:8 },
    immune:[ ['fear',9], ['curse',16] ],
    special:{ kind:'volley', tier:7, cd:5 },
    desc:'Beasts that outgrew their legends.' },

  { id:'corruption', name:'The Flesh Warrens', lo:6, hi:18, size:1.15,
    colors:['#c03090','#8f2a3a','#ff5a7a','#7a3a5a','#a84a5a'],
    bases:[ {n:'Flesh Blob',role:'swarm',s:.8}, {n:'Gutter Abomination',role:'hunter',s:1.15}, {n:'Bone Flute',role:'caster',s:.95},
            {n:'Goremaw',role:'brute',s:1.35}, {n:'Sinew Stalker',role:'stalker',s:1}, {n:'The Molar',role:'horror',s:1.3},
            {n:'Womb Spawn',role:'swarm',s:.7}, {n:'Devourer',role:'tank',s:1.45} ],
    epithets:['Weeping','Pulsating','Stitched','Glistening','Perfected','Extra-jointed','Famished','Gravid'],
    resist:{ type:'phys', tier:9 },
    immune:[ ['dot',8], ['chill',11] ],
    special:{ kind:'heal', tier:8, cd:7 },
    desc:'Meat that refuses its place in the food chain.' },

  { id:'void', name:'The Void', lo:8, hi:20, size:1,
    colors:['#d84aff','#5a3a8a','#a05ad8','#2a1a4a','#8a4ad8'],
    bases:[ {n:'Voidling',role:'swarm',s:.65}, {n:'Shade',role:'stalker',s:.95}, {n:'Rift Horror',role:'horror',s:1.3},
            {n:'Null Knight',role:'brute',s:1.3}, {n:'Entropy Maw',role:'horror',s:1.4}, {n:'Star Devourer',role:'tank',s:1.5},
            {n:'The Unnamed',role:'caster',s:1.05}, {n:'Silence',role:'stalker',s:1} ],
    epithets:['Hollow','Unlit','Negative','Absent','Outside','Unwritten','Null','Final'],
    resist:{ type:'magic', tier:10 },
    immune:[ ['burn',9], ['stun',14], ['fear',17] ],
    special:{ kind:'blink', tier:8, cd:5 },
    desc:'Where the dungeon ends, this begins.' },

  { id:'draconic', name:'Draconic Echoes', lo:10, hi:20, size:1.25,
    colors:['#d84a2a','#ffb05a','#c9a227','#8f2a1a','#ffd75a'],
    bases:[ {n:'Drake Hatchling',role:'stalker',s:1}, {n:'Wyvern',role:'hunter',s:1.25}, {n:'Drake',role:'brute',s:1.4},
            {n:'Ancient Wyrm',role:'tank',s:1.55}, {n:'Elder Dragon',role:'horror',s:1.5}, {n:'Dragonspawn',role:'swarm',s:.75},
            {n:'Dragon Cultist',role:'caster',s:1.05}, {n:'Dragon Knight',role:'brute',s:1.35} ],
    epithets:['Sootscale','Emberthroat','Aurum','Worldscorch','Six-winged','Oathflame','Hoarded','Heir of Ash'],
    resist:{ type:'magic', tier:12 },
    immune:[ ['burn',10], ['fear',16] ],
    special:{ kind:'volley', tier:10, cd:5 },
    desc:'Dragons are not born down here. These are what is left of them.' },

  { id:'celestial', name:'The Hourglass Court', lo:12, hi:20, size:1.1,
    colors:['#ffe95a','#e8e0b0','#fff2b0','#c8a84a','#d8e8f0'],
    bases:[ {n:'Chrono Wisp',role:'caster',s:.9}, {n:'Hourglass Sentinel',role:'tank',s:1.45}, {n:'Moment Stalker',role:'stalker',s:1},
            {n:'Time Eater',role:'horror',s:1.4}, {n:'Paradox Twin',role:'hunter',s:1.15}, {n:'Sand Brute',role:'brute',s:1.35},
            {n:'Eternity Warden',role:'brute',s:1.4}, {n:'Clockwork Seraph',role:'caster',s:1.1} ],
    epithets:['Unwinding','Second-drawn','Half-past','Greenwich','Recursive','Ticking','Terminal','Zeroth'],
    resist:{ type:'magic', tier:13 },
    immune:[ ['stun',12], ['chill',15], ['curse',16] ],
    special:{ kind:'nova', tier:12, cd:6 },
    desc:'The last court. Time files every grievance eventually.' },
];
/* tier-16+ designs wear a mythic prefix in their name */
const MOB_MYTHIC_PREFIX = ['Ancient','Deathless','Primeval','Unchained','Absolute'];

/* ------------------- Enemy catalog generation -------------------
   Deterministic (fixed-seed RNG) so co-op partners generate the exact
   same 1,050 designs. Stats are GENERATED from the difficulty tier —
   HP and damage grow super-linearly, so tier-20 designs are genuinely
   apocalyptic next to tier-1 vermin — then rarity rolls boost spawns. */
function catalogRng(seed){
  let s = seed>>>0;
  return function(){ s = (Math.imul(s,1664525) + 1013904223)>>>0; return s/4294967296; };
}
function genEnemyCatalog(){
  const crng = catalogRng(0x1D006E01);
  const cf = (a,b)=>a+crng()*(b-a);
  const defs = [];
  for (let t=1; t<=20; t++){
    const elig = MOB_THEMES.filter(th=>t>=th.lo && t<=th.hi);
    // spread the tier's design count over the eligible themes; themes whose
    // band center is close to this tier carry more of its designs
    const need = enemyCountForTier(t);
    const weights = elig.map(th=>1/(1+Math.abs(t-(th.lo+th.hi)/2)));
    const W = weights.reduce((a,b)=>a+b,0);
    const counts = elig.map((th,i)=>Math.floor(need*weights[i]/W));
    let left = need - counts.reduce((a,b)=>a+b,0), k=0;
    while (left>0){ counts[k%counts.length]++; left--; k++; }
    elig.forEach((th,ti)=>{
      for (let i=0;i<counts[ti];i++){
        const base = th.bases[i % th.bases.length];
        const epi = th.epithets[Math.floor(i/th.bases.length) % th.epithets.length];
        const role = MOB_ROLES[base.role];
        const slug = base.n.toLowerCase().replace(/[^a-z0-9]+/g,'_');
        const id = th.id+'_'+slug+'_'+t+'_'+i;
        const size = (base.s||1) * th.size * (1 + (t-1)*0.025);
        // generated stats — the difficulty tier is the engine, the role is the shape
        const hp = Math.max(15, Math.round((110 + (t-1)*130 + 77*Math.pow(t-1,1.5)) * role.hp * cf(.9,1.1)));
        const dmg = Math.max(3, Math.round((30 + (t-1)*19 + 14*Math.pow(t-1,1.4)) * role.dmg * cf(.9,1.1)));
        const speed = Math.round(role.speed * cf(.9,1.1));
        const r = Math.round(clamp(9*size, 6, 26)*10)/10;
        const xp = Math.max(2, Math.round(8 * (1 + (t-1)*.9 + 0.22*Math.pow(t-1,1.3)) * (.6+role.cost*.25) * cf(.9,1.1)));
        const resist = (th.resist && t>=th.resist.tier)
          ? { [th.resist.type]: Math.round(Math.min(.5,.12+t*.018)*100)/100 } : null;
        const immune = th.immune.filter(([,tr])=>t>=tr).map(([s])=>s);
        const special = th.special && t>=th.special.tier
          ? { kind:th.special.kind, cd:th.special.cd, color:th.colors[i%th.colors.length] } : null;
        let name = epi+' '+base.n;
        if (t>=16) name = MOB_MYTHIC_PREFIX[(t+i)%MOB_MYTHIC_PREFIX.length]+' '+name;
        defs.push({ id, name, theme:th.id, themeName:th.name, themeDesc:th.desc, base:base.n,
          diff:t, role:base.role, hp, dmg, speed, r, color:th.colors[i%th.colors.length],
          behavior:role.behavior, magic:!!role.magic,
          resist, immune:immune.length?immune:null, special,
          projSpeed: role.behavior==='shooter' ? 250+t*8 : null,
          projColor: role.behavior==='shooter' ? th.colors[i%th.colors.length] : null,
          xp, gold:[Math.max(1,Math.round(xp*.6)), Math.max(2,Math.round(xp*1.3))],
          aura: t>=12, desc: th.name+' · difficulty '+t+' · '+role.label });
      }
    });
  }
  [[0.2, .12, .16, 6], [0.5, .3, .36, 8]].forEach(([t, hpF, dmgF, need]) => {
    const th = MOB_THEMES[0];
    for (let i=0;i<need;i++){
      const base = th.bases[i % th.bases.length];
      const epi = th.epithets[Math.floor(i/th.bases.length) % th.epithets.length];
      const role = MOB_ROLES[base.role];
      const slug = base.n.toLowerCase().replace(/[^a-z0-9]+/g,'_');
      const id = th.id+'_'+slug+'_'+t+'_'+i;
      const size = (base.s||1) * th.size;
      const hp = Math.max(6, Math.round(110 * hpF * role.hp * cf(.9,1.1)));
      const dmg = Math.max(1, Math.round(30 * dmgF * role.dmg * cf(.9,1.1)));
      const speed = Math.round(role.speed * 1.15 * cf(.9,1.1));
      const r = Math.round(clamp(9*size, 6, 26)*10)/10;
      const xp = t < 0.5 ? 2 : 3;
      defs.push({ id, name: epi+' '+base.n, theme:th.id, themeName:th.name, themeDesc:th.desc, base:base.n,
        diff:t, role:base.role, hp, dmg, speed, r, color:th.colors[i%th.colors.length],
        behavior:role.behavior, magic:!!role.magic, resist:null, immune:null, special:null,
        projSpeed: role.behavior==='shooter' ? 250+t*8 : null,
        projColor: role.behavior==='shooter' ? th.colors[i%th.colors.length] : null,
        xp, gold:[1,2], aura:false, desc: th.name+' \u00b7 difficulty '+t+' \u00b7 '+role.label });
    }
  });
  /* extended tier system: deep tiers 21-50 plus a half-tier step between every
     pair of integer tiers, so the climb to tier 50 is smooth and low tiers
     linger in the spawn pool as difficulty grows */
  const endgameElig = () => MOB_THEMES.filter(th=>['beast','void','draconic','celestial'].includes(th.id));
  const extraTiers = [];
  for (let t=1; t<50; t++){
    const v = t + 0.5;
    extraTiers.push({ t:v, need:8, elig: v<=20 ? MOB_THEMES.filter(th=>v>=th.lo && v<=th.hi) : endgameElig() });
  }
  for (let t=21; t<=50; t++) extraTiers.push({ t, need:12, elig:endgameElig() });
  extraTiers.forEach(({t:v, need, elig})=>{
    const weights = elig.map(th=>1/(1+Math.abs(v-(th.lo+th.hi)/2)));
    const W = weights.reduce((a,b)=>a+b,0);
    const counts = elig.map((th,i)=>Math.floor(need*weights[i]/W));
    let left = need - counts.reduce((a,b)=>a+b,0), k=0;
    while (left>0){ counts[k%counts.length]++; left--; k++; }
    elig.forEach((th,ti)=>{
      for (let i=0;i<counts[ti];i++){
        const bi = (i + Math.floor(v)) % th.bases.length;
        const base = th.bases[bi];
        const epi = th.epithets[Math.floor(i/th.bases.length) % th.epithets.length];
        const role = MOB_ROLES[base.role];
        const slug = base.n.toLowerCase().replace(/[^a-z0-9]+/g,'_');
        const id = th.id+'_'+slug+'_'+v+'_'+i;
        const size = (base.s||1) * th.size * (1 + (v-1)*0.025);
        const hp = Math.max(15, Math.round((110 + (v-1)*130 + 77*Math.pow(v-1,1.5)) * role.hp * cf(.9,1.1)));
        const dmg = Math.max(3, Math.round((30 + (v-1)*19 + 14*Math.pow(v-1,1.4)) * role.dmg * cf(.9,1.1)));
        const speed = Math.round(role.speed * cf(.9,1.1));
        const r = Math.round(clamp(9*size, 6, 26)*10)/10;
        const xp = Math.max(2, Math.round(8 * (1 + (v-1)*.9 + 0.22*Math.pow(v-1,1.3)) * (.6+role.cost*.25) * cf(.9,1.1)));
        const resist = (th.resist && Math.floor(v)>=th.resist.tier)
          ? { [th.resist.type]: Math.round(Math.min(.5,.12+v*.018)*100)/100 } : null;
        const immune = th.immune.filter(([,tr])=>Math.floor(v)>=tr).map(([s])=>s);
        const special = th.special && Math.floor(v)>=th.special.tier
          ? { kind:th.special.kind, cd:th.special.cd, color:th.colors[i%th.colors.length] } : null;
        let name = epi+' '+base.n;
        if (v>=16) name = MOB_MYTHIC_PREFIX[(Math.floor(v)+i)%MOB_MYTHIC_PREFIX.length]+' '+name;
        defs.push({ id, name, theme:th.id, themeName:th.name, themeDesc:th.desc, base:base.n,
          diff:v, role:base.role, hp, dmg, speed, r, color:th.colors[i%th.colors.length],
          behavior:role.behavior, magic:!!role.magic,
          resist, immune:immune.length?immune:null, special,
          projSpeed: role.behavior==='shooter' ? 250+v*8 : null,
          projColor: role.behavior==='shooter' ? th.colors[i%th.colors.length] : null,
          xp, gold:[Math.max(1,Math.round(xp*.6)), Math.max(2,Math.round(xp*1.3))],
          aura: v>=12, desc: th.name+' \u00b7 difficulty '+v+' \u00b7 '+role.label });
      }
    });
  });
  return defs;
}
const MOBS = genEnemyCatalog();
const MOBS_BY_ID = {};
MOBS.forEach(m => MOBS_BY_ID[m.id] = m);
/* base difficulty of a mob type: its catalog difficulty tier */
function mobDifficulty(d){ return d.diff || 1; }
/* budget cost of an enemy: its role's cost, slightly pricier at high tiers —
   low-tier rooms swarm with vermin, high-tier rooms field a few monsters */
function mobCost(m){ return Math.max(1, Math.round((MOB_ROLES[m.role]?.cost||3) * (1 + (m.diff-1)*0.40))); }
/* themes that can appear at a tier, and a weighted draw of 1-3 of them */
/* deep tiers (21-50) reuse the endgame themes — their bands end at 20 */
function themesForTier(t){ const tt = Math.min(t, 20); return MOB_THEMES.filter(th=>tt>=th.lo && tt<=th.hi); }
function pickThemes(tier, n){
  const pool = themesForTier(tier).slice();
  const picked = [];
  for (let i=0;i<n && pool.length;i++){
    const weights = pool.map(th=>1/(1+Math.abs(tier-(th.lo+th.hi)/2)));
    const idx = R.weighted(pool.map((th,j)=>[j, weights[j]]));
    picked.push(pool.splice(idx,1)[0]);
  }
  return picked;
}

/* ------------------- Boss Boons -------------------
   Defeating a boss offers a choice of Boons. Two kinds:
   - spell boons: socketed onto an action slot, they warp that spell
     (mods are consumed by applyBoonToDef in combat.js);
   - soul passives: written permanently into the soul (stats, hidden stats,
     soul revivability).
   kinds:null fits any spell; some boons are useless on some spells. */
const BOON_TIERS = [
  { pre:'Lesser',   rar:1, ix:0 },
  { pre:'Greater',  rar:3, ix:1 },
  { pre:'Grand',    rar:6, ix:2 },
];
const BOON_BASES = [
  { key:'honed',   n:'Honed',      kinds:['melee','projectile','strike','chain','leap','dash','nova','drain','mine'], m:'dmgMult', tv:[1.25,1.5,1.9], d:v=>'Damage ×'+v },
  { key:'swift',   n:'Swiftcast',  kinds:null, m:'cdMult', tv:[.8,.6,.45], d:v=>'Cooldown ×'+v },
  { key:'thrifty', n:'Thrifty',    kinds:null, m:'costMult', tv:[.75,.55,.35], d:v=>'Cost ×'+v },
  { key:'echo',    n:'Echoing',    kinds:['projectile','nova','strike','melee','chain','cloud','drain'], m:'rangeMult', tv:[1.35,1.7,2.1], d:v=>'Range ×'+v },
  { key:'vast',    n:'Vast',       kinds:['nova','cloud','strike','mine','wall','heal'], m:'radiusMult', tv:[1.3,1.6,2], d:v=>'Radius ×'+v },
  { key:'piercing',n:'Piercing',   kinds:['projectile','drain'], m:'pierceAdd', tv:[1,2,4], d:v=>'Pierce +'+v },
  { key:'bash',    n:'Bulwark',    kinds:['melee','strike','leap','dash'], m:'knock', tv:[1,1,1], d:()=>'Knockback on hit' },
  { key:'ember',   n:'Embered',    kinds:['melee','projectile','strike','chain','nova','drain','mine'], m:'burnAdd', tv:[2,3,5], d:v=>'Burn '+v+'s on hit' },
  { key:'frost',   n:'Frostbound', kinds:['melee','projectile','strike','chain','nova','drain','mine'], m:'chillAdd', tv:[1,2,3], d:v=>'Chill '+v+'s on hit' },
  { key:'concuss', n:'Concussive', kinds:['melee','strike','leap','dash'], m:'stunAdd', tv:[.5,.8,1.2], d:v=>'Stun '+v+'s on hit' },
  { key:'venom',   n:'Venomed',    kinds:['melee','projectile','chain','cloud','mine'], m:'dotAdd', tv:[4,8,14], d:v=>'Poison +'+v+'/s on hit' },
  { key:'arcing',  n:'Arcing',     kinds:['projectile','chain'], m:'jumpsAdd', tv:[1,2,3], d:v=>'Bounces +'+v },
  { key:'legion',  n:'Legion',     kinds:['summon'], m:'countAdd', tv:[1,2,3], d:v=>'Summons +'+v+' extra unit' },
  { key:'pactlife',n:'Deathless Pact', kinds:['summon'], m:'lifeAdd', tv:[8,16,30], d:v=>'Minions last +'+v+'s' },
  { key:'pactdmg', n:'Bloodlust Pact', kinds:['summon'], m:'minionDmgMult', tv:[1.3,1.6,2.1], d:v=>'Minion damage ×'+v },
  { key:'pacthp',  n:'Stout Pact',     kinds:['summon'], m:'minionHpMult', tv:[1.4,1.9,2.6], d:v=>'Minion HP ×'+v },
  { key:'pactspd', n:'Alacrity Pact',  kinds:['summon'], m:'minionAtkMult', tv:[1.25,1.5,1.8], d:v=>'Minions attack ×'+v+' faster' },
  { key:'haste',   n:'Accelerated', kinds:['projectile','drain'], m:'projSpeedMult', tv:[1.4,1.8,2.4], d:v=>'Projectile speed ×'+v },
  { key:'vamp',    n:'Vampiric',    kinds:['melee','projectile','strike','chain','nova','drain'], m:'leechAdd', tv:[.05,.1,.18], d:v=>'Heals '+Math.round(v*100)+'% of damage dealt' },
  { key:'mend',    n:'Mending',     kinds:['melee','projectile','strike','chain','nova'], m:'selfHealAdd', tv:[6,14,26], d:v=>'Heals you '+v+' on hit' },
  { key:'sacred',  n:'Sacred',      kinds:['heal'], m:'healMult', tv:[1.4,1.9,2.6], d:v=>'Healing ×'+v },
  { key:'endure',  n:'Enduring',    kinds:['wall'], m:'wallDurAdd', tv:[3,6,10], d:v=>'Wall lasts +'+v+'s' },
  { key:'overload',n:'Overload',    kinds:['melee','projectile','strike','nova','chain'], m:'dmgMult', tv:[2,2.75,3.75], d:v=>'Damage ×'+v, extra:{ costMult:1.6 }, warn:'cost ×1.6' },
  { key:'frenzy',  n:'Frenzied',    kinds:['melee','projectile','strike','chain'], m:'cdMult', tv:[.55,.4,.28], d:v=>'Cooldown ×'+v, extra:{ dmgMult:.7 }, warn:'damage ×0.7' },
  { key:'keen',    n:'Sundering',   kinds:['projectile','drain','chain'], m:'critAdd', tv:[10,20,35], d:v=>'+ '+v+'% crit chance (grants crit)' },
  { key:'hex',     n:'Hexbrand',    kinds:['melee','projectile','strike','chain','nova'], m:'curseAdd', tv:[2,3,5], d:v=>'Curses: target deals 30% less dmg for '+v+'s' },
  { key:'dread',   n:'Terrifying',  kinds:['melee','nova','strike','leap'], m:'fearAdd', tv:[1,1.5,2.5], d:v=>'Fears the target for '+v+'s' },
  { key:'delay',   n:'Swift Judgment', kinds:['strike'], m:'delayMult', tv:[.6,.4,.25], d:v=>'Strike delay ×'+v },
  { key:'crush',   n:'Crushing',    kinds:['melee','leap'], m:'dmgMult', tv:[1.6,2.1,2.8], d:v=>'Damage ×'+v, extra:{ cdMult:1.3 }, warn:'cooldown ×1.3' },
  { key:'twin',    n:'TwinStrike',  kinds:['melee','projectile'], m:'countAdd', tv:[1,1,2], d:v=>'+ '+v+' extra projectile/hit', extra:{ costMult:1.4 }, warn:'cost ×1.4' },
  { key:'glacial', n:'Glacial',     kinds:['cloud'], m:'dotAdd', tv:[6,12,20], d:v=>'Cloud damage +'+v+'/tick' },
  { key:'thorn',   n:'Thorned',     kinds:['wall'], m:'dotAdd', tv:[6,12,22], d:v=>'Wall damage +'+v+'/tick' },
  { key:'reach',   n:'Longarm',     kinds:['melee'], m:'rangeMult', tv:[1.5,2,2.8], d:v=>'Reach ×'+v },
  { key:'blinkfar',n:'Farslip',     kinds:['blink','dash','leap'], m:'rangeMult', tv:[1.45,1.9,2.5], d:v=>'Distance ×'+v },
  { key:'mobius',  n:'Mobius',      kinds:['nova','mine'], m:'radiusMult', tv:[1.45,1.9,2.5], d:v=>'Radius ×'+v, extra:{ dmgMult:1.25 }, warn:'damage ×1.25' },
];
const BOONS = [];
BOON_BASES.forEach(b => {
  BOON_TIERS.forEach((t,ti) => {
    const mods = {};
    mods[b.m] = b.tv[ti];
    if (b.extra) for (const [k,v] of Object.entries(b.extra)) mods[k] = v;
    // rarity comes from the TIER (bases carry none): Lesser 1, Greater 4, Grand 8.
    // (b.rar used to be read here, but BOON_BASES have no rar field — every boon
    // got rarity NaN and every card rendered as '???'.)
    BOONS.push({ id:b.key+'_t'+ti, name:t.pre+' '+b.n, rarity:Math.min(8,t.rar+ti), kinds:b.kinds,
      mods, desc:b.d(b.tv[ti]) + (b.warn?' (but '+b.warn+')':'') });
  });
});
const BOONS_BY_ID = {};
BOONS.forEach(b => BOONS_BY_ID[b.id] = b);

/* Soul-passive boons: written straight into the soul on pick */
const SOUL_PASSIVES = [
  { id:'sp_luck1',   name:'Gambler\u2019s Whisper',  rarity:4, desc:'Soul: +2 Luck',                      apply:s=>{ s.stats.luck = (s.stats.luck||0)+2; } },
  { id:'sp_luck2',   name:'Fortune\u2019s Darling',  rarity:6, desc:'Soul: +4 Luck',                      apply:s=>{ s.stats.luck = (s.stats.luck||0)+4; } },
  { id:'sp_speed1',  name:'Fleet Spirit',            rarity:3, desc:'Soul: +6% Speed (hidden)',           apply:s=>{ s.stats.speed = (s.stats.speed||0)+6; } },
  { id:'sp_speed2',  name:'Windborn Spirit',         rarity:6, desc:'Soul: +12% Speed (hidden)',          apply:s=>{ s.stats.speed = (s.stats.speed||0)+12; } },
  { id:'sp_aspd1',   name:'Quickened Soul',          rarity:3, desc:'Soul: +8% Attack Speed (hidden)',    apply:s=>{ s.stats.atkSpeed = (s.stats.atkSpeed||0)+8; } },
  { id:'sp_aspd2',   name:'Tempest Soul',            rarity:6, desc:'Soul: +15% Attack Speed (hidden)',   apply:s=>{ s.stats.atkSpeed = (s.stats.atkSpeed||0)+15; } },
  { id:'sp_range1',  name:'Far Sight',               rarity:3, desc:'Soul: +6% Range (hidden)',           apply:s=>{ s.stats.range = (s.stats.range||0)+6; } },
  { id:'sp_scale1',  name:'Titan Formula',           rarity:4, desc:'Soul: +8% Scale (hidden)',           apply:s=>{ s.stats.scale = (s.stats.scale||0)+8; } },
  { id:'sp_vamp1',   name:'Red Thirst',              rarity:4, desc:'Soul: +3% Vampirism (hidden)',       apply:s=>{ s.stats.vampirism = (s.stats.vampirism||0)+3; } },
  { id:'sp_rev1',    name:'Tenacious Echo',          rarity:3, desc:'Soul revivability +10%',             apply:s=>{ s.reviveBonus = (s.reviveBonus||0)+10; } },
  { id:'sp_rev2',    name:'Undying Echo',            rarity:5, desc:'Soul revivability +20%',             apply:s=>{ s.reviveBonus = (s.reviveBonus||0)+20; } },
  { id:'sp_rev3',    name:'Deathless Echo',          rarity:7, desc:'Soul revivability +25%',             apply:s=>{ s.reviveBonus = (s.reviveBonus||0)+25; } },
  { id:'sp_hp1',     name:'Titan\u2019s Breath',     rarity:2, desc:'Soul: +250 HP',                      apply:s=>{ s.stats.hp += 250; } },
  { id:'sp_hp2',     name:'Colossus\u2019s Breath',  rarity:5, desc:'Soul: +500 HP',                      apply:s=>{ s.stats.hp += 500; } },
  { id:'sp_force',   name:'Warcry',                  rarity:3, desc:'Soul: +6 Force, +2 HP Regen',        apply:s=>{ s.stats.force += 6; s.stats.healthRegen += 2; } },
  { id:'sp_int',     name:'Awakened Mind',           rarity:3, desc:'Soul: +6 Intelligence, +2 Mana Regen', apply:s=>{ s.stats.intelligence += 6; s.stats.manaRegen += 2; } },
  { id:'sp_end',     name:'Runner\u2019s Lungs',     rarity:3, desc:'Soul: +6 Endurance, +2 Endurance Regen', apply:s=>{ s.stats.endurance += 6; s.stats.enduranceRegen += 2; } },
  { id:'sp_armors',  name:'Blessed Scales',          rarity:4, desc:'Soul: +5 Armor, +5 Magic Armor',     apply:s=>{ s.stats.armor += 5; s.stats.magicArmor += 5; } },
  { id:'sp_critpen', name:'Executioner\u2019s Eye',  rarity:4, desc:'Soul: +8% Crit, +6% Armor Pen, +6% Magic Pen', apply:s=>{ s.stats.crit += 8; s.stats.armorPen += 6; s.stats.magicPen += 6; } },
  { id:'sp_mana',    name:'Deep Well',               rarity:2, desc:'Soul: +15 Mana, +10 Endurance',      apply:s=>{ s.stats.mana += 15; s.stats.endurance += 10; } },
  { id:'sp_all',     name:'Ascension',               rarity:7, desc:'Soul: +3 to Force, Intelligence, Endurance and Armor', apply:s=>{ s.stats.force += 3; s.stats.intelligence += 3; s.stats.endurance += 3; s.stats.armor += 3; } },
  { id:'sp_regs',    name:'Everflow',                rarity:5, desc:'Soul: +4 HP Regen, +2 Mana Regen, +2 Endurance Regen', apply:s=>{ s.stats.healthRegen += 4; s.stats.manaRegen += 2; s.stats.enduranceRegen += 2; } },
  { id:'sp_hp3',     name:'Worldshell',              rarity:6, desc:'Soul: +750 HP',                      apply:s=>{ s.stats.hp += 750; } },
  { id:'sp_mana2',   name:'Welled Mind',             rarity:4, desc:'Soul: +25 Mana',                     apply:s=>{ s.stats.mana += 25; } },
  { id:'sp_mana3',   name:'Oceanic Mind',            rarity:6, desc:'Soul: +40 Mana',                     apply:s=>{ s.stats.mana += 40; } },
  { id:'sp_force2',  name:'Titanfist',               rarity:5, desc:'Soul: +10 Force',                    apply:s=>{ s.stats.force += 10; } },
  { id:'sp_int2',    name:'Archmind',                rarity:5, desc:'Soul: +10 Intelligence',             apply:s=>{ s.stats.intelligence += 10; } },
  { id:'sp_end2',    name:'Marathon Soul',           rarity:5, desc:'Soul: +10 Endurance',                apply:s=>{ s.stats.endurance += 10; } },
  { id:'sp_armor1',  name:'Iron Habit',              rarity:4, desc:'Soul: +8 Armor',                     apply:s=>{ s.stats.armor += 8; } },
  { id:'sp_marmor1', name:'Warded Soul',             rarity:4, desc:'Soul: +8 Magic Armor',               apply:s=>{ s.stats.magicArmor += 8; } },
  { id:'sp_crit1',   name:'Killer Instinct',         rarity:5, desc:'Soul: +10% Crit',                    apply:s=>{ s.stats.crit += 10; } },
  { id:'sp_crit2',   name:'Assassin’s Certainty', rarity:7, desc:'Soul: +18% Crit',                   apply:s=>{ s.stats.crit += 18; } },
  { id:'sp_apen1',   name:'Armorrender',             rarity:4, desc:'Soul: +10% Armor Pen',               apply:s=>{ s.stats.armorPen += 10; } },
  { id:'sp_mpen1',   name:'Spellrender',             rarity:4, desc:'Soul: +10% Magic Pen',               apply:s=>{ s.stats.magicPen += 10; } },
  { id:'sp_hregen1', name:'Slow Spring',             rarity:4, desc:'Soul: +5 HP Regen',                  apply:s=>{ s.stats.healthRegen += 5; } },
  { id:'sp_mregen1', name:'Clear Springs',           rarity:4, desc:'Soul: +3 Mana Regen',                apply:s=>{ s.stats.manaRegen += 3; } },
  { id:'sp_eregen1', name:'Second Wind',             rarity:4, desc:'Soul: +3 Endurance Regen',           apply:s=>{ s.stats.enduranceRegen += 3; } },
  { id:'sp_luck3',   name:'Chosen of the Dice',      rarity:7, desc:'Soul: +7 Luck',                      apply:s=>{ s.stats.luck = (s.stats.luck||0)+7; } },
  { id:'sp_speed3',  name:'Untouchable',             rarity:8, desc:'Soul: +20% Speed (hidden)',          apply:s=>{ s.stats.speed = (s.stats.speed||0)+20; } },
  { id:'sp_aspd3',   name:'Thunderhands',            rarity:8, desc:'Soul: +22% Attack Speed (hidden)',   apply:s=>{ s.stats.atkSpeed = (s.stats.atkSpeed||0)+22; } },
  { id:'sp_range2',  name:'Horizon Sense',           rarity:6, desc:'Soul: +12% Range (hidden)',          apply:s=>{ s.stats.range = (s.stats.range||0)+12; } },
  { id:'sp_scale2',  name:'Giant’s Arithmetic',  rarity:7, desc:'Soul: +15% Scale (hidden)',          apply:s=>{ s.stats.scale = (s.stats.scale||0)+15; } },
  { id:'sp_vamp2',   name:'Crimson Ledger',          rarity:6, desc:'Soul: +6% Vampirism (hidden)',       apply:s=>{ s.stats.vampirism = (s.stats.vampirism||0)+6; } },
  { id:'sp_rev4',    name:'Refusing Echo',           rarity:8, desc:'Soul revivability +40%',             apply:s=>{ s.reviveBonus = (s.reviveBonus||0)+40; } },
  { id:'sp_all2',    name:'Transcendence',           rarity:8, desc:'Soul: +5 to Force, Intelligence, Endurance and Armor', apply:s=>{ s.stats.force += 5; s.stats.intelligence += 5; s.stats.endurance += 5; s.stats.armor += 5; } },
  { id:'sp_regs2',   name:'River of Life',           rarity:7, desc:'Soul: +7 HP Regen, +4 Mana Regen, +3 Endurance Regen', apply:s=>{ s.stats.healthRegen += 7; s.stats.manaRegen += 4; s.stats.enduranceRegen += 3; } },
  { id:'sp_battle',  name:'Warborn',                 rarity:5, desc:'Soul: +8 Force, +5 Armor',           apply:s=>{ s.stats.force += 8; s.stats.armor += 5; } },
  { id:'sp_arcane',  name:'Leybound',                rarity:5, desc:'Soul: +8 Intelligence, +10 Mana',    apply:s=>{ s.stats.intelligence += 8; s.stats.mana += 10; } },
  { id:'sp_swift',   name:'Stormrunner',             rarity:5, desc:'Soul: +6 Endurance, +8% Attack Speed', apply:s=>{ s.stats.endurance += 6; s.stats.atkSpeed = (s.stats.atkSpeed||0)+8; } },
  { id:'sp_fortune', name:'Dice Friend',             rarity:5, desc:'Soul: +3 Luck, +5% Speed',           apply:s=>{ s.stats.luck = (s.stats.luck||0)+3; s.stats.speed = (s.stats.speed||0)+5; } },
];

const SOUL_PASSIVES_BY_ID = {};
SOUL_PASSIVES.forEach(p => SOUL_PASSIVES_BY_ID[p.id] = p);

/* ------------------- Spell boons (~1000+) -------------------
   Every spell in the game x every modifier that fits its kind, in two strengths:
   ELITE tier (dropped by elite enemies; modest) and BOSS tier (from bosses;
   strong). A boon is married to ONE spell: it can only ever be socketed on that
   spell, and offers only propose boons for actions you currently own. */
const SPELL_BOON_MODS = [
  { key:'dmg',    pre:'Empowered',      kinds:['melee','projectile','strike','chain','leap','dash','nova','drain','mine','cloud'], ev:1.3,  bv:1.8,  m:'dmgMult',       d:v=>'Damage ×'+v },
  { key:'cd',     pre:'Swiftcast',      kinds:null, ev:.8,   bv:.62, m:'cdMult',        d:v=>'Cooldown ×'+v },
  { key:'cost',   pre:'Thrifty',        kinds:null, ev:.75,  bv:.5,  m:'costMult',      d:v=>'Cost ×'+v },
  { key:'range',  pre:'Echoing',        kinds:['projectile','nova','strike','melee','chain','cloud','drain','blink','dash','leap'], ev:1.3, bv:1.6, m:'rangeMult', d:v=>'Range/distance ×'+v },
  { key:'radius', pre:'Vast',           kinds:['nova','cloud','strike','mine','wall','heal'], ev:1.35, bv:1.75, m:'radiusMult', d:v=>'Radius ×'+v },
  { key:'pierce', pre:'Piercing',       kinds:['projectile','drain'], ev:1,  bv:3,  m:'pierceAdd',     d:v=>'Pierce +'+v },
  { key:'burn',   pre:'Embered',        kinds:['melee','projectile','strike','chain','nova','drain','mine'], ev:2, bv:4, m:'burnAdd', d:v=>'Burn +'+v+'s on hit' },
  { key:'chill',  pre:'Frostbound',     kinds:['melee','projectile','strike','chain','nova','drain','mine'], ev:1.5, bv:3, m:'chillAdd', d:v=>'Chill +'+v+'s on hit' },
  { key:'dot',    pre:'Venomed',        kinds:['melee','projectile','chain','cloud','mine'], ev:5,  bv:10, m:'dotAdd',        d:v=>'Poison +'+v+'/s on hit' },
  { key:'stun',   pre:'Concussive',     kinds:['melee','strike','leap','dash'], ev:.5, bv:1, m:'stunAdd',       d:v=>'Stun +'+v+'s on hit' },
  { key:'leech',  pre:'Vampiric',       kinds:['melee','projectile','strike','chain','nova','drain'], ev:.05, bv:.12, m:'leechAdd', d:v=>'Heals '+Math.round(v*100)+'% of damage dealt' },
  { key:'mend',   pre:'Mending',        kinds:['melee','projectile','strike','chain','nova'], ev:6,  bv:14, m:'selfHealAdd',   d:v=>'Heals you '+v+' on hit' },
  { key:'jump',   pre:'Arcing',         kinds:['projectile','chain'], ev:1,  bv:2,  m:'jumpsAdd',      d:v=>'Bounces +'+v },
  { key:'speed',  pre:'Accelerated',    kinds:['projectile','drain'], ev:1.4, bv:2, m:'projSpeedMult', d:v=>'Projectile speed ×'+v },
  { key:'crit',   pre:'Sundering',      kinds:['projectile','drain','chain'], ev:10, bv:22, m:'critAdd',       d:v=>'+'+v+'% crit chance (grants crit)' },
  { key:'critdmg', pre:'Cruel',         kinds:['melee','projectile','strike','chain','nova','drain','mine'], ev:.04, bv:.1, m:'critDmgAdd', d:v=>'+'+Math.round(v*100)+'% crit damage (grants crit)' },
  { key:'mncount',pre:'Legion',         kinds:['summon'], ev:0, bv:1, m:'countAdd',       d:v=>'Summons +'+v+' extra unit' },
  { key:'mndmg',  pre:'Bloodlust Pact', kinds:['summon'], ev:1.35, bv:1.8,  m:'minionDmgMult', d:v=>'Minion damage ×'+v },
  { key:'mnhp',   pre:'Stout Pact',     kinds:['summon'], ev:1.4,  bv:2,    m:'minionHpMult',  d:v=>'Minion HP ×'+v },
  { key:'mnatk',  pre:'Alacrity Pact',  kinds:['summon'], ev:1.25, bv:1.55, m:'minionAtkMult', d:v=>'Minions attack ×'+v+' faster' },
  { key:'mnlife', pre:'Deathless Pact', kinds:['summon'], ev:10,   bv:22,   m:'lifeAdd',       d:v=>'Minions last +'+v+'s' },
  { key:'heal',   pre:'Sacred',         kinds:['heal'], ev:1.4,  bv:2,  m:'healMult',      d:v=>'Healing ×'+v },
  { key:'curse',  pre:'Hexbrand',       kinds:['melee','projectile','strike','chain','nova'], ev:2, bv:4, m:'curseAdd', d:v=>'Curses: target deals 30% less dmg for '+v+'s' },
  { key:'fear',   pre:'Terrifying',     kinds:['melee','nova','strike','leap'], ev:1, bv:2, m:'fearAdd', d:v=>'Fears the target for '+v+'s' },
  { key:'wall',   pre:'Enduring',       kinds:['wall'], ev:4,    bv:9,  m:'wallDurAdd',    d:v=>'Wall lasts +'+v+'s' },
];
const SPELL_BOONS = [];
Object.keys(SPELLS).forEach(sid => {
  const sp = SPELLS[sid];
  SPELL_BOON_MODS.forEach(md => {
    if (md.kinds && !md.kinds.includes(sp.kind)) return;
    [['elite', md.ev], ['boss', md.bv]].forEach(([tier, v]) => {
      if (!v) return;
      const rarity = tier==='elite'
        ? clamp(1 + Math.floor((sp.rar||0)*.8), 1, 5)
        : clamp(4 + Math.floor((sp.rar||0)*.8), 3, 8);
      SPELL_BOONS.push({ id:'sb_'+sid+'_'+md.key+'_'+tier, spell:sid, tier,
        name:(tier==='boss'?'Grand ':'')+md.pre+' '+sp.name, rarity,
        kinds:md.kinds, mods:{ [md.m]: v }, desc:sp.name+': '+md.d(v) });
    });
  });
});
const SPELL_BOONS_BY_ID = {};
SPELL_BOONS.forEach(b => SPELL_BOONS_BY_ID[b.id] = b);
const SPELL_BOONS_BY_SPELL = {};
SPELL_BOONS.forEach(b => { (SPELL_BOONS_BY_SPELL[b.spell] = SPELL_BOONS_BY_SPELL[b.spell]||[]).push(b); });

/* Element boons: a boss may grant your body an attunement it lacks, opening
   that element's spells for the rest of the run. */
const ELEMENT_BOONS = ELEMENTS.map(e => ({
  id:'el_'+e, element:e, rarity:5,
  name:'Attunement: '+ELEMENT_INFO[e].name,
  desc:'Your body gains '+ELEMENT_INFO[e].name+' attunement — you can now wield '+ELEMENT_INFO[e].name+' spells.'+((ELEMENT_INFO[e].desc&&ELEMENT_INFO[e].desc.startsWith(e))?' '+ELEMENT_INFO[e].desc.split(':')[1].trim():''),
}));
const ELEMENT_BOONS_BY_ID = {};
ELEMENT_BOONS.forEach(b => ELEMENT_BOONS_BY_ID[b.id] = b);

/* ------------------- Floors & bosses -------------------
   10 floors, 10 designed bosses each — every run picks one at random per floor.
   A boss's real stats are generated at spawn from: its base line, the floor
   level, the number of rooms uncovered, and a rolled rarity modifier. */
function FB(id,name,hp,dmg,speed,r,color,sig){ return { id,name,hp,dmg,speed,r,color,sig }; }
const FLOOR_BOSSES = {
  /* Floor 1 — The Dungeon: deliberately gentle first champions */
  gutter_monarch:  FB('gutter_monarch','THE GUTTER MONARCH', 3000,120,60,44,'#9a8a6a','♛'),
  pit_warden:      FB('pit_warden','THE PIT WARDEN',        3300,130,55,46,'#7a6a5a','⛓'),
  rusted_colossus: FB('rusted_colossus','THE RUSTED COLOSSUS',3800,115,45,50,'#a06a3a','⚙'),
  cellar_tyrant:   FB('cellar_tyrant','THE CELLAR TYRANT',  3400,140,65,42,'#6fd86f','👑'),
  chain_warden:    FB('chain_warden','THE CHAIN WARDEN',    3600,125,58,44,'#8fa8b8','⛓'),
  iron_mask:       FB('iron_mask','THE IRON MASK',          4000,135,52,45,'#b0b0c0','☠'),
  ooze_patriarch:  FB('ooze_patriarch','THE OOZE PATRIARCH',3200,110,48,48,'#4ad86a','◉'),
  gloam_knight:    FB('gloam_knight','THE GLOAM KNIGHT',    4200,150,62,44,'#5a6b8f','⚔'),
  rat_king:        FB('rat_king','THE RAT KING',            3100,145,72,40,'#8a7a6a','🐀'),
  warden_twin:     FB('warden_twin','THE WARDEN TWIN',      3500,130,68,42,'#7a8a9a','⚔'),
  /* Floor 2 — The Foamy Swamp */
  toad_mother:     FB('toad_mother','THE TOAD MOTHER',      6200,190,50,48,'#5a8f3a','◉'),
  bog_hydra:       FB('bog_hydra','THE BOG HYDRA',          7000,180,52,50,'#3a7a5a','♆'),
  leech_matriarch: FB('leech_matriarch','THE LEECH MATRIARCH',6400,200,58,44,'#8a3a5a','✷'),
  fen_widow:       FB('fen_widow','THE FEN WIDOW',          6800,210,62,42,'#4a3a5a','🕷'),
  murk_colossus:   FB('murk_colossus','THE MURK COLOSSUS',  7800,170,42,52,'#5a6a4a','⚙'),
  plaguefather:    FB('plaguefather','THE PLAGUEFATHER',    6600,195,55,46,'#7a9a3a','☣'),
  root_of_rot:     FB('root_of_rot','THE ROOT OF ROT',      7400,175,40,50,'#6a5a3a','🌿'),
  swamp_sovereign: FB('swamp_sovereign','THE SWAMP SOVEREIGN',7200,205,60,46,'#4ad88a','👑'),
  the_drowned_one: FB('the_drowned_one','THE DROWNED ONE',  7000,185,56,46,'#3a6a8a','☂'),
  moss_behemoth:   FB('moss_behemoth','THE MOSS BEHEMOTH',  8000,165,38,54,'#5a8a4a','🪨'),
  /* Floor 3 — The Haunted Catacombs */
  catacomb_king:   FB('catacomb_king','THE CATACOMB KING',  9500,240,60,46,'#a05ad8','☠'),
  bone_cathedral:  FB('bone_cathedral','THE BONE CATHEDRAL',10500,225,48,52,'#d8d2c4','⛪'),
  hollow_bride:    FB('hollow_bride','THE HOLLOW BRIDE',    9800,260,66,42,'#c8a8d8','♥'),
  gravedigger:     FB('gravedigger','THE GRAVEDIGGER',      10200,235,54,48,'#8a7a5a','⛏'),
  revenant_judge:  FB('revenant_judge','THE REVENANT JUDGE',11000,250,58,44,'#7a5a9a','⚖'),
  choir_of_worms:  FB('choir_of_worms','THE CHOIR OF WORMS',9600,230,50,50,'#9a8a6a','✷'),
  pale_shepherd:   FB('pale_shepherd','THE PALE SHEPHERD',  10800,245,56,46,'#d8e0e8','⚰'),
  ossuary_titan:   FB('ossuary_titan','THE OSSUARY TITAN',  12000,215,40,54,'#b0a890','💀'),
  wraith_lord:     FB('wraith_lord','THE WRAITH LORD',      10000,265,70,42,'#5a4a8a','👻'),
  saint_of_nails:  FB('saint_of_nails','THE SAINT OF NAILS',11200,255,52,44,'#c05a5a','✝'),
  /* Floor 4 — The Ember Forge */
  forge_heart:     FB('forge_heart','THE FORGE HEART',      13500,300,52,50,'#ff7031','⚙'),
  magma_tyrant:    FB('magma_tyrant','THE MAGMA TYRANT',    14200,285,48,52,'#ff5020','🌋'),
  cinder_queen:    FB('cinder_queen','THE CINDER QUEEN',    13000,320,64,42,'#ffb05a','♛'),
  slag_golem:      FB('slag_golem','THE SLAG GOLEM',        15500,270,40,54,'#8a5a3a','🪨'),
  ash_saint:       FB('ash_saint','THE ASH SAINT',          13800,310,58,44,'#c8b8a8','✝'),
  furnace_wraith:  FB('furnace_wraith','THE FURNACE WRAITH',13400,330,68,42,'#ff8844','👻'),
  hammerfall:      FB('hammerfall','THE HAMMERFALL',        14800,295,50,48,'#b06a2a','⚒'),
  pyre_knight:     FB('pyre_knight','THE PYRE KNIGHT',      14000,315,60,44,'#d84a2a','⚔'),
  ember_matron:    FB('ember_matron','THE EMBER MATRON',    13600,305,56,46,'#ff9a5a','🔥'),
  the_anvil:       FB('the_anvil','THE ANVIL',              16000,280,38,56,'#6a5a5a','⚒'),
  /* Floor 5 — The Drowned Temple */
  tide_sovereign:  FB('tide_sovereign','THE TIDE SOVEREIGN',17500,350,54,48,'#4a8fd8','♆'),
  pearl_idol:      FB('pearl_idol','THE PEARL IDOL',        16800,365,58,44,'#c8e8f0','◉'),
  depths_maw:      FB('depths_maw','THE MAW BELOW',         18500,340,46,54,'#2a4a6a','👄'),
  coral_bishop:    FB('coral_bishop','THE CORAL BISHOP',    17200,355,56,46,'#ff9ac8','✝'),
  drowned_court:   FB('drowned_court','THE DROWNED COURT',  18000,345,50,50,'#3a6a7a','⚰'),
  leviathan_fry:   FB('leviathan_fry','THE LEVIATHAN FRY',  17600,375,66,42,'#5a9ad8','🐟'),
  brine_mother:    FB('brine_mother','THE BRINE MOTHER',    18200,350,52,48,'#7ad8c8','✷'),
  sunken_king:     FB('sunken_king','THE SUNKEN KING',      19000,360,48,52,'#8a9ab0','👑'),
  temple_storm:    FB('temple_storm','THE TEMPLE STORM',    17000,380,62,44,'#9adcf0','⚡'),
  abyss_warden:    FB('abyss_warden','THE ABYSS WARDEN',    19500,355,44,54,'#1a3a5a','⛓'),
  /* Floor 6 — The Storm Spire */
  thunder_throne:  FB('thunder_throne','THE THUNDER THRONE',22000,410,58,48,'#ffe95a','⚡'),
  squall_dance:    FB('squall_dance','THE SQUALL DANCER',   21000,430,72,42,'#c8e8ff','🌬'),
  volt_executioner:FB('volt_executioner','THE VOLT EXECUTIONER',22500,420,62,46,'#f0f0a0','⚔'),
  cyclone_queen:   FB('cyclone_queen','THE CYCLONE QUEEN',  21500,440,68,44,'#a8d8f0','🌀'),
  sky_leviathan:   FB('sky_leviathan','THE SKY LEVIATHAN',  24000,395,44,56,'#7a9ab8','🐲'),
  static_monk:     FB('static_monk','THE STATIC MONK',      21800,425,60,44,'#e8e888','☯'),
  gale_herald:     FB('gale_herald','THE GALE HERALD',      21200,435,74,40,'#d8f0ff','📯'),
  stormcrown:      FB('stormcrown','THE STORMCROWN',        23500,415,54,50,'#ffd700','👑'),
  thunderstruck:   FB('thunderstruck','THE THUNDERSTRUCK',  22800,405,50,52,'#b8a8f0','⚒'),
  horizon_breaker: FB('horizon_breaker','THE HORIZON BREAKER',24500,400,46,54,'#88a8c8','⚙'),
  /* Floor 7 — The Verdant Maw */
  world_root:      FB('world_root','THE WORLD ROOT',        28000,450,42,56,'#6fae3a','🌿'),
  bloom_tyrant:    FB('bloom_tyrant','THE BLOOM TYRANT',    27000,470,54,48,'#ff9ac8','🌸'),
  thorn_king:      FB('thorn_king','THE THORN KING',        28500,455,50,52,'#4a7a2a','⚔'),
  pollen_choir:    FB('pollen_choir','THE POLLEN CHOIR',    26500,480,62,44,'#e8e07a','✷'),
  grove_guardian:  FB('grove_guardian','THE GROVE GUARDIAN',29000,445,46,54,'#3a7a4a','🛡'),
  sap_titan:       FB('sap_titan','THE SAP TITAN',          30000,430,38,58,'#8a6a3a','🪵'),
  vine_matriarch:  FB('vine_matriarch','THE VINE MATRIARCH',27500,465,58,46,'#5a9a4a','🐍'),
  seed_of_ruin:    FB('seed_of_ruin','THE SEED OF RUIN',    26800,485,60,42,'#c8d84a','◉'),
  the_green_man:   FB('the_green_man','THE GREEN MAN',      28200,460,52,50,'#4ad86a','🍀'),
  hungry_garden:   FB('hungry_garden','THE HUNGRY GARDEN',  29500,440,44,56,'#7a8a3a','👄'),
  /* Floor 8 — The Flesh Warrens */
  meat_king:       FB('meat_king','THE MEAT KING',          34000,510,46,54,'#c85a5a','👑'),
  bone_flute:      FB('bone_flute','THE BONE FLUTE',        33000,530,58,44,'#e8dcc8','🎶'),
  the_molar:       FB('the_molar','THE MOLAR',              36000,495,40,58,'#d8c8b8','🦷'),
  sinew_weaver:    FB('sinew_weaver','THE SINEW WEAVER',    33500,540,60,46,'#a85a7a','🕸'),
  heartbeat:       FB('heartbeat','THE HEARTBEAT',          34500,520,52,50,'#ff3a5a','♥'),
  flesh_sculptor:  FB('flesh_sculptor','THE FLESH SCULPTOR',33800,535,56,48,'#b87a8a','🔪'),
  womb_of_teeth:   FB('womb_of_teeth','THE WOMB OF TEETH',  37000,505,42,56,'#c8a8a0','👄'),
  gore_herald:     FB('gore_herald','THE GORE HERALD',      33200,545,64,44,'#d84a4a','📯'),
  the_patient:     FB('the_patient','THE PATIENT',          35500,515,48,52,'#9a8a9a','⏳'),
  devourer_womb:   FB('devourer_womb','THE DEVOURER WOMB',  38000,500,38,60,'#8a5a5a','◉'),
  /* Floor 9 — The Void Rift */
  void_sovereign:  FB('void_sovereign','THE VOID SOVEREIGN',42000,570,52,52,'#d84aff','👑'),
  null_knight:     FB('null_knight','THE NULL KNIGHT',      41000,590,60,48,'#8a4ad8','⚔'),
  entropy_maw:     FB('entropy_maw','THE ENTROPY MAW',      44000,555,44,58,'#5a2a8a','🕳'),
  star_devourer:   FB('star_devourer','THE STAR DEVOURER',  42500,580,56,50,'#2a1a4a','✦'),
  the_unnamed:     FB('the_unnamed','THE UNNAMED',          41500,600,58,46,'#6a5a9a','◌'),
  rift_architect:  FB('rift_architect','THE RIFT ARCHITECT',43000,575,54,50,'#b090ff','⚒'),
  silence_incarnate:FB('silence_incarnate','THE SILENCE INCARNATE',41800,595,62,44,'#1a1430','✖'),
  voidling_nest:   FB('voidling_nest','THE VOIDLING NEST',  44500,560,46,56,'#7a4ad8','◉'),
  event_horizon:   FB('event_horizon','THE EVENT HORIZON',  43500,585,50,52,'#4a3a7a','🌀'),
  last_mathematician:FB('last_mathematician','THE LAST MATHEMATICIAN',45000,565,48,54,'#e8d8ff','∑'),
  /* Floor 10 — The Hourglass Sanctum */
  chronarch:       FB('chronarch','THE CHRONARCH',          52000,640,54,54,'#ffe95a','⏳'),
  hourglass_tyrant:FB('hourglass_tyrant','THE HOURGLASS TYRANT',54000,620,48,56,'#c8a84a','👑'),
  yesterday_king:  FB('yesterday_king','THE YESTERDAY KING',53000,630,58,50,'#a89a5a','♻'),
  frozen_moment:   FB('frozen_moment','THE FROZEN MOMENT',  55000,610,44,58,'#d8e8f0','❄'),
  time_eater:      FB('time_eater','THE TIME EATER',        54500,635,56,52,'#8a7a3a','🕐'),
  paradox_twin:    FB('paradox_twin','THE PARADOX TWIN',    52500,650,62,46,'#e8e0b0','⚔'),
  sand_widow:      FB('sand_widow','THE SAND WIDOW',        53500,640,60,48,'#d8b05a','⌛'),
  the_last_minute: FB('the_last_minute','THE LAST MINUTE',  56000,615,46,58,'#b8a86a','⏱'),
  deja_vu:         FB('deja_vu','THE DÉJÀ VU',              52800,655,64,44,'#c8c8a8','👁'),
  end_of_all_clocks:FB('end_of_all_clocks','THE END OF ALL CLOCKS',58000,625,50,60,'#ffd700','⚙'),
};
/* boss base rebase: the raw FB lines above are legacy-scale. Champions now start
   SMALL — floor-1 bases land at 150-300 hp / 20-50 dmg — and grow per floor;
   spawning applies only a small rooms-opened modifier and the rarity boost. */
/* ------------------- Boss identity engine -------------------
   Every champion draws a deterministic ARCHETYPE from its id: a fighting
   style (juggernaut, sorcerer, nightblade...) that fixes its skill pool,
   movement style and pace. Deeper floors field fuller kits: the first boss
   has 2 skills and 1 movement spell, floor-2 bosses 3 skills and 2 moves,
   and end-game champions carry 5 skills and 3 moves. Kits are stable per
   boss, so the same champion always fights the same way. */
function hashStr(s){
  let h = 2166136261;
  for (let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const BOSS_SKILL_DEFS = {
  nova:   { name:'Slam',              cd:7    },
  ring:   { name:'Bullet Ring',       cd:6.5  },
  fan:    { name:'Fan of Blades',     cd:5.5  },
  snipe:  { name:'Piercing Shot',     cd:4.5  },
  summon: { name:'Call of the Brood', cd:12   },
  heal:   { name:'Dark Mending',      cd:15   },
  meteor: { name:'Skyfall',           cd:11   },
  spikes: { name:'Ground Eruption',   cd:9    },
  drain:  { name:'Life Drain',        cd:9    },
};
const BOSS_MOVE_DEFS = {
  dash:  { name:'Dash',  cd:5 },
  blink: { name:'Blink', cd:8 },
  stomp: { name:'Stomp', cd:7 },
};
const BOSS_ARCHETYPES = {
  tank:        { label:'JUGGERNAUT',   speedMult:0.65, style:'chase',  skills:['nova','spikes','ring'],  moves:['stomp'] },
  warmonger:   { label:'WARMONGER',    speedMult:1.0,  style:'chase',  skills:['nova','fan','drain'],    moves:['dash'] },
  assassin:    { label:'NIGHTBLADE',   speedMult:1.45, style:'zigzag', skills:['drain','fan','snipe'],   moves:['dash','blink'] },
  sorcerer:    { label:'SORCERER',     speedMult:0.9,  style:'kite',   skills:['ring','meteor','fan'],   moves:['blink'] },
  invoker:     { label:'INVOKER',      speedMult:0.8,  style:'chase',  skills:['summon','heal','ring'],  moves:['blink','dash'] },
  artillery:   { label:'ARTILLERY',    speedMult:0.75, style:'kite',   skills:['snipe','meteor','fan'],  moves:['dash'] },
  bloodpriest: { label:'BLOOD PRIEST', speedMult:0.9,  style:'chase',  skills:['drain','heal','spikes'], moves:['blink'] },
  stormdancer: { label:'STORM DANCER', speedMult:1.3,  style:'zigzag', skills:['ring','fan','nova'],     moves:['dash','blink'] },
  warden:      { label:'WARDEN',       speedMult:0.5,  style:'still',  skills:['summon','spikes','heal'],moves:['dash'] },
  devourer:    { label:'DEVOURER',     speedMult:1.1,  style:'chase',  skills:['drain','nova','summon'], moves:['dash'] },
};
const BOSS_ARCH_LIST = Object.keys(BOSS_ARCHETYPES);
const BOSS_SKILLS_PER_FLOOR = [2,3,3,4,4,5,5,5,5,5];
const BOSS_MOVES_PER_FLOOR  = [1,2,2,2,3,3,3,3,3,3];
function bossKitFor(id, floor){
  const f = Math.max(0, Math.min(9, (floor||1)-1));
  // round-robin across the floor's roster (step 7 is coprime with 10), so every
  // floor fields ALL ten archetypes exactly once — no archetype clumping
  const seed = hashStr(id);
  const roster = (typeof FLOORS!=='undefined' && FLOORS[f] && FLOORS[f].bosses) ? FLOORS[f].bosses : null;
  const pos = roster ? roster.indexOf(id) : -1;
  const arch = BOSS_ARCH_LIST[(pos >= 0 ? pos*7 + f*3 : seed) % BOSS_ARCH_LIST.length];
  const A = BOSS_ARCHETYPES[arch];
  const pickDistinct = (pool, n, extra) => {
    const out = [], rot = seed % pool.length;
    for (let i=0;i<pool.length && out.length<n;i++) out.push(pool[(rot+i)%pool.length]);
    for (const k of (extra||[])){ if (out.length<n && !out.includes(k)) out.push(k); }
    return out;
  };
  const skills = pickDistinct(A.skills, BOSS_SKILLS_PER_FLOOR[f], ['ring','fan','nova','snipe','drain'])
    .map(k => ({ id:k, t: 1.5 + (seed % 100)/40 }));
  const moves = pickDistinct(A.moves, BOSS_MOVES_PER_FLOOR[f], ['dash','blink','stomp'])
    .map(k => ({ id:k, t: 3 + (seed % 70)/25 }));
  return { arch, label:A.label, style:A.style, speedMult:A.speedMult, skills, moves, seed };
}
/* boss HP/damage are scaled to the run's difficulty score inside spawnBoss() */
/* theme: floor/wall/edge colors, torch flame tint, crystal & stone tints, ambient darkness */
const FLOORS = [
  { id:1, name:'The Dungeon', bosses:['gutter_monarch','pit_warden','rusted_colossus','cellar_tyrant','chain_warden','iron_mask','ooze_patriarch','gloam_knight','rat_king','warden_twin'],
    bands: [ ['slime','bat','skeleton'], ['skeleton','zombie','bat','spider','cultist'], ['zombie','spider','wraith','cultist','eye','ghoul','bone_hound','necromancer','imp','skel_champ','jailer'] ],
    circles: ['pillar','rock','crystal'], decor: ['bones','skull','rubble','moss','shroom','crack'],
    theme: { floor:'#1e1832', wall:'#262040', edge:'#3d3260', torch:'rgba(255,170,60,', stone:['#6a5f8a','#332b52'], crystal:'#785adc', amb:'rgba(5,3,14,0.56)' } },
  { id:2, name:'The Foamy Swamp', bosses:['toad_mother','bog_hydra','leech_matriarch','fen_widow','murk_colossus','plaguefather','root_of_rot','swamp_sovereign','the_drowned_one','moss_behemoth'],
    bands: [ ['leech_swarm','swamp_wisp','fen_stalker'], ['fen_stalker','plague_toad','swamp_wisp','leech_swarm','bog_frog','marsh_drone'], ['boglurker','plague_toad','moss_beast','fen_stalker','fen_witch','mud_beast','leech_bloater','drown_ghoul'] ],
    circles: ['root','boulder','bog_crystal'], decor: ['shroom','moss','rubble','root','root','skull'],
    theme: { floor:'#16231a', wall:'#22301f', edge:'#3d5a35', torch:'rgba(140,255,120,', stone:['#5a7a4a','#24361f'], crystal:'#4ad88a', amb:'rgba(4,16,8,0.6)' } },
  { id:3, name:'The Haunted Catacombs', bosses:['catacomb_king','bone_cathedral','hollow_bride','gravedigger','revenant_judge','choir_of_worms','pale_shepherd','ossuary_titan','wraith_lord','saint_of_nails'],
    bands: [ ['bone_priest','banshee'], ['banshee','tomb_guard','grave_wraith','bone_priest','grave_archer','specter'], ['tomb_guard','grave_wraith','crypt_horror','banshee','soul_eater','cursed_monk','bone_colossus','death_knight'] ],
    circles: ['ossuary','tombstone','soul_crystal'], decor: ['bones','skull','crack','urn','urn','rubble'],
    theme: { floor:'#141020', wall:'#2a1a30', edge:'#4a2a50', torch:'rgba(160,90,255,', stone:['#6a5a7a','#2a2038'], crystal:'#5ad8ff', amb:'rgba(10,2,16,0.66)' } },
  { id:4, name:'The Ember Forge', bosses:['forge_heart','magma_tyrant','cinder_queen','slag_golem','ash_saint','furnace_wraith','hammerfall','pyre_knight','ember_matron','the_anvil'],
    bands: [ ['imp','skeleton','cultist'], ['cultist','imp','zombie','skel_champ','jailer'], ['skel_champ','jailer','necromancer','wraith','cultist','bone_hound','death_knight','imp'] ],
    circles: ['pillar','rock','crystal'], decor: ['rubble','crack','bones','skull','rubble','crack'],
    theme: { floor:'#241410', wall:'#361a12', edge:'#5a2a1a', torch:'rgba(255,120,40,', stone:['#8a5a3a','#3a1a10'], crystal:'#ff7031', amb:'rgba(20,4,0,0.6)' } },
  { id:5, name:'The Drowned Temple', bosses:['tide_sovereign','pearl_idol','depths_maw','coral_bishop','drowned_court','leviathan_fry','brine_mother','sunken_king','temple_storm','abyss_warden'],
    bands: [ ['leech_swarm','swamp_wisp','drown_ghoul'], ['drown_ghoul','bog_frog','swamp_wisp','fen_stalker','leech_bloater'], ['mud_beast','drown_ghoul','fen_witch','leech_bloater','boglurker','marsh_drone','soul_eater'] ],
    circles: ['pillar','bog_crystal','ossuary'], decor: ['urn','rubble','moss','crack','root','skull'],
    theme: { floor:'#101c28', wall:'#182838', edge:'#2a4a5a', torch:'rgba(90,180,255,', stone:['#4a6a7a','#1a2a38'], crystal:'#5ad8ff', amb:'rgba(2,8,16,0.62)' } },
  { id:6, name:'The Storm Spire', bosses:['thunder_throne','squall_dance','volt_executioner','cyclone_queen','sky_leviathan','static_monk','gale_herald','stormcrown','thunderstruck','horizon_breaker'],
    bands: [ ['bat','wraith','cultist'], ['wraith','eye','cultist','specter','bat'], ['specter','eye','wraith','cursed_monk','grave_archer','cultist','soul_eater'] ],
    circles: ['crystal','pillar','rock'], decor: ['crack','rubble','bones','shroom','moss','crack'],
    theme: { floor:'#141826', wall:'#1e2438', edge:'#36405a', torch:'rgba(180,220,255,', stone:['#5a6a8a','#222a44'], crystal:'#ffe95a', amb:'rgba(6,8,18,0.58)' } },
  { id:7, name:'The Verdant Maw', bosses:['world_root','bloom_tyrant','thorn_king','pollen_choir','grove_guardian','sap_titan','vine_matriarch','seed_of_ruin','the_green_man','hungry_garden'],
    bands: [ ['moss_beast','swamp_wisp','plague_toad'], ['moss_beast','plague_toad','boglurker','fen_witch','moss_beast'], ['fen_witch','mud_beast','moss_beast','boglurker','plague_toad','leech_bloater','soul_eater'] ],
    circles: ['root','boulder','bog_crystal'], decor: ['moss','shroom','root','moss','root','rubble'],
    theme: { floor:'#122014', wall:'#1a2e1c', edge:'#2e4a2c', torch:'rgba(120,255,140,', stone:['#4a7a4a','#1c341e'], crystal:'#7fd48a', amb:'rgba(3,14,6,0.6)' } },
  { id:8, name:'The Flesh Warrens', bosses:['meat_king','bone_flute','the_molar','sinew_weaver','heartbeat','flesh_sculptor','womb_of_teeth','gore_herald','the_patient','devourer_womb'],
    bands: [ ['ghoul','zombie','slime'], ['ghoul','crypt_horror','zombie','soul_eater','slime'], ['crypt_horror','soul_eater','ghoul','cursed_monk','bone_colossus','death_knight'] ],
    circles: ['rock','ossuary','pillar'], decor: ['bones','skull','crack','bones','rubble','skull'],
    theme: { floor:'#201216', wall:'#301820', edge:'#4a2a34', torch:'rgba(255,110,110,', stone:['#7a4a5a','#2a141c'], crystal:'#ff5a7a', amb:'rgba(16,2,6,0.62)' } },
  { id:9, name:'The Void Rift', bosses:['void_sovereign','null_knight','entropy_maw','star_devourer','the_unnamed','rift_architect','silence_incarnate','voidling_nest','event_horizon','last_mathematician'],
    bands: [ ['specter','wraith','bat'], ['wraith','specter','eye','soul_eater','bat'], ['specter','soul_eater','wraith','cursed_monk','eye','grave_wraith','banshee'] ],
    circles: ['crystal','ossuary','rock'], decor: ['crack','bones','crack','skull','rubble','crack'],
    theme: { floor:'#0e0a1a', wall:'#181030', edge:'#2a1a4a', torch:'rgba(190,120,255,', stone:['#4a3a6a','#140d28'], crystal:'#d84aff', amb:'rgba(4,0,12,0.68)' } },
  { id:10, name:'The Hourglass Sanctum', bosses:['chronarch','hourglass_tyrant','yesterday_king','frozen_moment','time_eater','paradox_twin','sand_widow','the_last_minute','deja_vu','end_of_all_clocks'],
    bands: [ ['specter','bone_priest','eye'], ['specter','bone_priest','tomb_guard','cursed_monk','eye'], ['bone_colossus','death_knight','soul_eater','cursed_monk','specter','tomb_guard','crypt_horror'] ],
    circles: ['pillar','crystal','ossuary'], decor: ['urn','crack','bones','rubble','urn','skull'],
    theme: { floor:'#1c1a10', wall:'#2a2618', edge:'#46402a', torch:'rgba(255,230,140,', stone:['#7a6a4a','#2a2414'], crystal:'#ffe95a', amb:'rgba(12,10,2,0.6)' } },
];
/* pick this floor's champion at random — every run meets a different boss */
function pickBoss(fl){
  const f = FLOORS[clamp(fl,1,10)-1];
  return FLOOR_BOSSES[R.pick(f.bosses)] || FLOOR_BOSSES[f.bosses[0]];
}
/* the champion of the current floor this run (G.boss is set per floor) */
function bossOf(){
  if (G.boss) return G.boss;
  const f = FLOORS[(G.floor||1)-1] || FLOORS[0];
  return FLOOR_BOSSES[f.bosses[0]];
}

/* ------------------- Character looks (per body design) ------------------- */
const LOOKS = {};
function LK(name, weapon, head, cape){ LOOKS[name] = { weapon, head, cape:!!cape }; }
LK('Warrior','sword','helm');
LK('Assassin','dagger','hood');
LK('Mage','staff','wizard');
LK('Priest','mace','halo',true);
LK('Necromancer','scythe','hood');
LK('Paladin','mace','helm',true);
LK('Ranger','bow','hood');
LK('Rogue','dagger','bandana');
LK('Monk','fist','none');
LK('Barbarian','axe','horns');
LK('Druid','staff','hood');
LK('Warlock','wand','horns');
LK('Bard','wand','hat');
LK('Knight','sword','helm',true);
LK('Samurai','katana','kabuto',true);
LK('Ninja','dagger','mask');
LK('Pirate','sword','bandana');
LK('Alchemist','wand','hat');
LK('Summoner','staff','hat');
LK('Witch Hunter','gun','hat');
LK('Gladiator','spear','helm');
LK('Duelist','sword','hat');
LK('Vampire','sword','none');
LK('Golemancer','staff','helm');
LK('Time Mage','staff','wizard');
LK('Blood Mage','wand','horns');
LK('Frost Mage','staff','wizard');
LK('Pyromancer','staff','wizard');
LK('Storm Caller','staff','wizard');
LK('Shaman','staff','horns');
LK('Beast Tamer','spear','none');
LK('Gunslinger','gun','hat');
LK('Illusionist','wand','hat');
LK('Reaper','scythe','hood');
LK('Valkyrie','spear','winghelm',true);
LK('Berserker','axe','horns');
LK('Crusader','greatsword','helm',true);
LK('Shadow Dancer','dagger','hood');
LK('Plague Doctor','dagger','plague');
LK('Rune Knight','sword','helm',true);
LK('Spellblade','sword','hat');
LK('Dragoon','spear','helm',true);
LK('Inquisitor','mace','hat',true);
LK('Oracle','staff','halo');
LK('Geomancer','staff','none');
LK('Death Knight','greatsword','helm',true);
LK('Battle Monk','fist','bandana');
LK('Beastheart','axe','none');
LK('Occultist','book','hood');
LK('Warden','spear','helm');
LK('Trickster','dagger','hat');
LK('Warlord','greatsword','helm',true);
LK('Star Caller','staff','wizard');
LK('Grave Warden','mace','helm');
LK('Feral Shifter','fist','horns');
LK('Hollow Saint','mace','halo',true);
LK('Wretch','dagger','none');
LK('Dungeon Floozy','wand','hat');
LK('Iron Monk','fist','bandana');
LK('Void Herald','staff','horns');
const BODIES_BY_NAME = {};
BODIES.forEach(b => BODIES_BY_NAME[b.name] = b);
function charLook(arch){
  return Object.assign({ color: arch.color }, LOOKS[arch.name] || { weapon:'sword', head:'none', cape:false });
}
