/* ============================================================
   COMBAT — real-time top-down: player, mobs, spells, boss
   Uses global G (defined in game.js)
   ============================================================ */
'use strict';

const CV = { w:960, h:640, wall:42, k:1 };  // k: viewport zoom set by fitScreen

/* effect check: effects live on the BODY now (old souls may still carry traits) */
function hasPow(p, id){
  return (p.soul && p.soul.traits && p.soul.traits.includes(id)) || (p.body && p.body.effects && p.body.effects.includes(id));
}

/* bodies no longer give stats: guarantee a soul can afford its own actions */
function applySpellFloors(p){
  // the mana/endurance minimums themselves come from computeStats (body guarantee);
  // here we just keep the current pools in sync with the stats
  p.mana = Math.min(p.mana, p.stats.mana);
  p.endurance = Math.min(p.endurance, p.stats.endurance);
}

/* The SOUL holds all minimums: binding a body permanently raises the soul's
   mana/endurance to what the body's actions require, and regen floors
   (mana/endurance 1, health 5) always apply. Written into the saved soul. */
function ensureSoulMinimums(bodyInst, soul){
  if (!soul || !soul.stats) return;
  // minimums belong to the SOUL alone — bodies add nothing. Mana and endurance
  // follow the rarity tables; the regens never drop below 0.5/s (+ 5/s health).
  soul.stats.healthRegen = Math.max(soul.stats.healthRegen||0, 5);
  soul.stats.manaRegen = Math.max(soul.stats.manaRegen||0, 0.5);
  soul.stats.enduranceRegen = Math.max(soul.stats.enduranceRegen||0, 0.5);
}

/* Boss Boons: socketed onto an action slot, they warp the spell.
   Mod keys are consumed wherever spell defs are used (castSpell, summons, projectiles). */
function applyBoonToDef(def, boonId){
  const b = BOONS_BY_ID[boonId] || SPELL_BOONS_BY_ID[boonId];
  if (!b) return def;
  const d = { ...def, cost:{ ...def.cost } };
  const m = b.mods||{};
  if (m.dmgMult) d.dmg = Math.round((d.dmg||0)*m.dmgMult*10)/10;
  if (m.dmgAdd) d.dmg = (d.dmg||0) + m.dmgAdd;
  if (m.cdMult) d.cd = Math.max(.1, Math.round(d.cd*m.cdMult*100)/100);
  if (m.costMult){
    if (d.cost.mana) d.cost.mana = Math.max(1, Math.round(d.cost.mana*m.costMult));
    if (d.cost.endurance) d.cost.endurance = Math.max(1, Math.round(d.cost.endurance*m.costMult));
  }
  if (m.rangeMult) ['reach','radius','dashDist','blinkDist','leapDist','speed'].forEach(k=>{ if (d[k]) d[k] = Math.round(d[k]*m.rangeMult); });
  if (m.radiusMult && d.radius) d.radius = Math.round(d.radius*m.radiusMult);
  if (m.pierceAdd) d.pierce = (d.pierce||0) + m.pierceAdd;
  if (m.knock) d.knock = Math.max(d.knock||0, m.knock);
  if (m.burnAdd) d.burn = (d.burn||0) + m.burnAdd;
  if (m.chillAdd) d.chill = (d.chill||0) + m.chillAdd;
  if (m.dotAdd) d.dot = (d.dot||0) + m.dotAdd;
  if (m.stunAdd) d.stun = (d.stun||0) + m.stunAdd;
  if (m.curseAdd) d.curse = (d.curse||0) + m.curseAdd;
  if (m.fearAdd) d.fear = (d.fear||0) + m.fearAdd;
  if (m.jumpsAdd) d.jumps = (d.jumps||0) + m.jumpsAdd;
  if (m.countAdd) d.count = (d.count||1) + m.countAdd;
  if (m.lifeAdd) d.lifeBonus = (d.lifeBonus||0) + m.lifeAdd;
  if (m.minionDmgMult) d.minionDmgMult = (d.minionDmgMult||1) * m.minionDmgMult;
  if (m.minionHpMult) d.minionHpMult = (d.minionHpMult||1) * m.minionHpMult;
  if (m.minionAtkMult) d.minionAtkMult = (d.minionAtkMult||1) * m.minionAtkMult;
  if (m.projSpeedMult && d.speed) d.speed = Math.round(d.speed*m.projSpeedMult);
  if (m.leechAdd) d.leech = (d.leech||0) + m.leechAdd;
  if (m.selfHealAdd) d.selfHeal = (d.selfHeal||0) + m.selfHealAdd;
  if (m.healMult && d.heal) d.heal = Math.round(d.heal*m.healMult*10)/10;
  if (m.wallDurAdd) d.wallDur = (d.wallDur||0) + m.wallDurAdd;
  if (m.critAdd) d.critBonus = (d.critBonus||0) + m.critAdd;
  if (m.critDmgAdd) d.critDmgAdd = (d.critDmgAdd||0) + m.critDmgAdd;
  if (m.delayMult && d.delay) d.delay = Math.max(.05, Math.round(d.delay*m.delayMult*100)/100);
  return d;
}
function boonFitsSpell(boonId, def){
  const b = BOONS_BY_ID[boonId] || SPELL_BOONS_BY_ID[boonId];
  if (!b || !def) return false;
  if (b.spell) return def.id === b.spell;   // spell boons fit ONLY their spell
  return !b.kinds || b.kinds.includes(def.kind);
}

/* A slot carries a STACK of boons: different keywords coexist (Vampiric +
   Piercing both apply) and the same keyword twice stacks its numbers.
   a.boons is the source of truth; a.boon mirrors the first entry. */
function actionBoonList(a){
  if (!a) return [];
  if (a.boons) return a.boons.filter(Boolean);
  return a.boon ? [a.boon] : [];
}
function applyActionBoons(def, a){
  for (const bid of actionBoonList(a)) def = applyBoonToDef(def, bid);
  return def;
}

/* ------------------- Player ------------------- */
function makePlayer(bodyInst, soul){
  ensureSoulMinimums(bodyInst, soul);
  const stats = computeStats(bodyInst, soul, bodyInst.level);
  const slots = 3 + (bodyInst.archetype.slotsBonus||0) + (hasPow({soul: soul||{traits:[]}, body: bodyInst||{}}, 'action_slot') ? 1 : 0) + Math.floor((bodyInst.rarity||0)/3);
  const p = {
    isPlayer:true, x:480, y:480, r:20, aim:0,
    body: bodyInst, soul,
    stats, slots,
    runBonus:{},
    hp: stats.hp, mana: stats.mana, endurance: stats.endurance,
    level: (soul && soul.level) || bodyInst.level || 1, xp: (soul && soul.xp) || 0,
    atkCd:0, alive:true, moveSpeed:170,
    actions: [],
    buffs:{}, statuses:{}, // buffs: rage/blessing/haste/stoneskin ; statuses: chill/burn/dot/stun
    phoenixUsed:false, secondWindUsed:false, roomKills:0,
    invulnT:0,
  };
  // fill actions from archetype spells (and any saved extra actions); re-attach socketed boons
  const learned = bodyInst.extraActions || [];
  for (let i=0;i<slots;i++){
    const sid = i < bodyInst.archetype.spells.length ? bodyInst.archetype.spells[i] : learned[i - bodyInst.archetype.spells.length];
    const bvs = (bodyInst.boons||{})[i];
    const blist = Array.isArray(bvs) ? bvs.filter(Boolean) : (bvs ? [bvs] : []);
    p.actions.push({ spell: sid||null, cd:0, boons: blist, boon: blist[0]||null });
  }
  applyBonusSpellActions(p);
  applySpellFloors(p);
  p.hp = Math.min(p.hp, p.stats.hp);
  return p;
}

function statOf(p, k){
  let v = (k==='critDmg' ? 0.5 : 0) + (p.stats[k]||0); // crit damage starts at 0.5: crits deal 150%
  for (const [b,d] of Object.entries(p.buffs)){
    if (b==='rage' && (k==='force')) v *= (1+d.amount);
    if (b==='blessing' && (k==='armor'||k==='magicArmor')) v *= (1+d.amount);
    if (b==='stoneskin' && (k==='armor')) v *= (1+d.amount);
  }
  return v;
}
/* crit chance above 100% converts into crit damage: each % grants +0.7% crit
   damage and the rate halves every further 250% - the gains keep shrinking, so
   the total creeps toward +350% and crits grow toward (never past) 500% */
function critOverflowBonus(crit){
  let o = Math.max(0, (crit||0) - 100), b = 0, rate = 0.007;
  while (o > 0){ const step = Math.min(250, o); b += rate*step; o -= step; rate /= 2; }
  return b;
}
/* total crit multiplier: 1 + crit damage (0.5 base) + spell bonus + overflow,
   hard-capped at 5x — crits never deal more than 500% of normal damage */
const CRIT_MULT_CAP = 5;
function effCritMult(p, critChance, extra){
  return Math.min(CRIT_MULT_CAP, 1 + statOf(p,'critDmg') + (extra||0) + critOverflowBonus(critChance !== undefined ? critChance : statOf(p,'crit')));
}
function effMoveSpeed(p){
  let s = p.moveSpeed;
  if (p.buffs.haste) s *= 1+p.buffs.haste.amount;
  s *= 1 + (statOf(p,'speed')||0)/100;   // hidden Speed stat: % movement speed
  if (hasPow(p,'swift')) s *= 1.18;
  if (p.statuses.chill>0) s *= .5;
  if (p.statuses.fear>0) s *= .6;
  return s;
}

function recalcPlayer(p){
  const s = computeStats(p.body, p.soul, p.level);
  // shrine/fortune run bonuses ride on top of soul+equipment and survive recalcs
  for (const [k,v] of Object.entries(p.runBonus||{})) s[k] = (s[k]||0)+v;
  const hpRatio = p.hp / Math.max(1,p.stats.hp), manaRatio = p.mana / Math.max(1,p.stats.mana);
  p.stats = s;
  applySpellFloors(p);
  p.hp = Math.min(s.hp, Math.max(p.hp, s.hp*hpRatio));
  p.mana = Math.min(p.stats.mana, Math.max(p.mana, p.stats.mana*manaRatio));
  applyBonusSpellActions(p);
}

/* Spellwoven equipment (top rarities) grants an extra action slot at the end.
   Item spells can carry socketed boons too — they persist per SPELL id in
   body.bonusBoons, so they survive recalc and re-equipping the item. */
function applyBonusSpellActions(p){
  p.actions = p.actions.filter(a=>!a.bonus);
  const bb = (p.body && p.body.bonusBoons) || {};
  for (const it of Object.values(p.body.equipment)){
    if (it && it.spell && SPELLS[it.spell]){
      const blist = (bb[it.spell]||[]).filter(Boolean);
      p.actions.push({ spell:it.spell, cd:0, bonus:true, boons: blist, boon: blist[0]||null });
    }
  }
  while (p.actions.length > 8) p.actions.pop();
}

/* ------------------- XP / leveling -------------------
   The BODY defines only the xp curve (xpMult). Level-ups upgrade the SOUL's
   stats through a random stat set offered on screen (openLevelUpDialog). */
function xpNext(level, body){
  const mult = (body && body.archetype && body.archetype.xpMult) || 1;
  return Math.round(18 * Math.pow(level, 1.55) * mult);
}

/* the automatic per-level body growth (see LEVEL_AUTO_BONUS in data.js) */
function levelAutoBonusFor(p){
  const rar = (p.body && p.body.rarity)||0;
  const k = rar/8;
  const mult = 1 + ((p.level||1)-1)*0.05;   // grows slowly with soul level
  const out = {};
  for (const [s,lv] of Object.entries(LEVEL_AUTO_BONUS)) out[s] = Math.round((lv[0] + (lv[1]-lv[0])*k)*mult*100)/100;
  return out;
}
function applyLevelAutoBonus(p){
  if (!p.soul || !p.soul.stats) return;
  for (const [s,v] of Object.entries(levelAutoBonusFor(p))) p.soul.stats[s] = Math.round(((p.soul.stats[s]||0)+v)*100)/100;
}

function gainXp(p, amount){
  p.xp += amount;
  if (p.soul) p.soul.xp = p.xp; // level & xp belong to the soul, not the body
  // Tiny chance to upgrade the soul
  if (p.soul && R.chance(0.004)){
    const keys = Object.keys(p.soul.stats);
    if (keys.length){
      const k = R.pick(keys);
      p.soul.stats[k] = Math.round((p.soul.stats[k] + R.f(1,4))*10)/10;
      toast(`Your soul stirs... ${STAT_LABEL[k]} +${p.soul.stats[k]}`, 'good');
      recalcPlayer(p);
    }
  }
  let leveled = 0;
  while (p.xp >= xpNext(p.level, p.body)){
    p.xp -= xpNext(p.level, p.body); p.level++;
    if (p.soul) p.soul.level = p.level;   // the level is carried by the soul
    applyLevelAutoBonus(p);               // the body feeds the soul a little on its own
    leveled++;
  }
  if (leveled){
    recalcPlayer(p);
    p.hp = Math.min(p.stats.hp, p.hp + p.stats.hp*0.1);
    p.mana = p.stats.mana;
    // multi-level gains queue their pick sessions: the first opens now, the
    // rest open one after another as each session is completed
    p.pendingLevelUps = (p.pendingLevelUps||0) + leveled - 1;
    toast(`LEVEL UP! ${p.body.archetype.name} is now level ${p.level} — spend 10 soul upgrades${leveled>1?` (${leveled} levels gained)`:''}`, 'good');
    openLevelUpDialog(p);
  }
}

/* ------------------- Damage ------------------- */
function reduction(armor, pen){ return (armor/(armor+130)) * (1 - clamp(penEff(pen),0,100)/100); }

const DOT_STACK_CAP = 25, BURN_DUR = 3, BURN_DPS = 2, POISON_DPS = 1;
function addBurn(mob, stacks){
  const b = mob.statuses.burn || (mob.statuses.burn = { stacks:0, t:0 });
  b.stacks = Math.min(DOT_STACK_CAP, b.stacks + Math.max(1, Math.round(stacks)));
  b.t = BURN_DUR;
}
function addPoison(mob, stacks, dur){
  const d = mob.statuses.dot || (mob.statuses.dot = { stacks:0, t:0 });
  d.stacks = Math.min(DOT_STACK_CAP, d.stacks + Math.max(1, Math.round(stacks)));
  d.t = Math.max(d.t, dur||3);
}
function damageMob(mob, raw, type, opts={}){
  const p = G.player;
  let dmg = raw;
  const critRaw = opts.critChance !== undefined ? opts.critChance : statOf(p,'crit') + (opts.critBonus||0);
  const crit = opts.crit !== undefined ? opts.crit : R.chance(Math.min(critRaw,100)/100);
  if (crit) dmg *= effCritMult(p, critRaw, opts.critDmgAdd);
  if (p.soul){
    if (hasPow(p,'executioner') && mob.hp/mob.maxHp < .3) dmg *= 1.35;
    if (p.buffs && p.roomKills) {} // bloodlust handled below
  }
  if (hasPow(p,'bloodlust')) dmg *= 1 + Math.min(.30, p.roomKills*.03);
  const armor = type==='magic' ? mob.marmor||0 : mob.armor||0;
  const pen = type==='magic' ? statOf(p,'magicPen') : statOf(p,'armorPen');
  dmg *= (1 - reduction(armor, pen));
  if (mob.resist){
    if (type==='phys' && mob.resist.phys) dmg *= (1-mob.resist.phys);
    if (type==='magic' && mob.resist.magic) dmg *= (1-mob.resist.magic);
  }
  dmg = Math.max(1, Math.round(dmg));
  if (opts.execBonus && mob.maxHp && mob.hp/mob.maxHp < .3) dmg = Math.round(dmg * (1 + opts.execBonus)); // execution: wounds the wounded
  if (Net.mode==='guest'){
    // guests are remote controllers: report the hit, host applies it
    netSend({ t:'hit', sid:mob.sid, dmg, type:type==='magic'?'magic':'phys' });
    addText(mob.x, mob.y-mob.r-6, (crit?'✩ ':'')+dmg+(crit?'!':''), crit ? '#ffd700' : '#fff', crit?17:12, crit);
    spawnParticles(mob.x, mob.y, opts.color||'#ff6b6b', crit?10:5);
    spark(mob.x, mob.y, opts.color||'#ffd8a0', crit?8:4);
    if (statOf(p,'vampirism')) healPlayer(p, dmg*statOf(p,'vampirism')/100); // hidden Vampirism
    return dmg;
  }
  mob.hp -= dmg;
  mob.flash = .12;
  // void: a share of the raw damage is TRUE — it ignores armor entirely
  if (opts.trueDmg){
    const tv = Math.max(1, Math.round(raw * opts.trueDmg));
    mob.hp -= tv;
    addText(mob.x, mob.y-mob.r-22, tv, '#d84aff', 11);
  }
  addText(mob.x, mob.y-mob.r-6, (crit?'✩ ':'')+dmg+(crit?'!':''), crit ? '#ffd700' : '#fff', crit?17:12, crit);
  spark(mob.x, mob.y, opts.color||'#ffd8a0', crit?8:4);
  const immune = mob.immune||[];
  if (opts.burn && !immune.includes('burn')) addBurn(mob, opts.burn);
  if (opts.chill && !immune.includes('chill')) mob.statuses.chill = Math.max(mob.statuses.chill||0, opts.chill);
  if (opts.stun && !immune.includes('stun')) mob.statuses.stun = Math.max(mob.statuses.stun||0, opts.stun);
  if (opts.fear && !immune.includes('fear')) mob.statuses.fear = Math.max(mob.statuses.fear||0, opts.fear);
  if (opts.dot && !immune.includes('dot')) addPoison(mob, opts.dot, opts.dotDur||3);
  if (opts.bleed && !immune.includes('dot')){ mob.statuses.bleed = { dps: mob.maxHp*opts.bleed, t: opts.bleedDur||3 }; } // bleed: a cut that scales with max HP
  if (opts.curse && !immune.includes('fear')) mob.statuses.curse = Math.max(mob.statuses.curse||0, opts.curse);
  if (opts.knock){ // push the mob away from the caster (waves, leaps, mines)
    const kb = opts.knock, a = Math.atan2(mob.y-p.y, mob.x-p.x);
    mob.x = clamp(mob.x + Math.cos(a)*kb, CV.wall+mob.r, CV.w-CV.wall-mob.r);
    mob.y = clamp(mob.y + Math.sin(a)*kb, CV.wall+mob.r, CV.h-CV.wall-mob.r);
  }
  if (hasPow(p,'lifesteal')) healPlayer(p, dmg*.06);
  if (statOf(p,'vampirism')) healPlayer(p, dmg*statOf(p,'vampirism')/100); // hidden Vampirism: % of damage dealt
  if (opts.leech) healPlayer(p, dmg*opts.leech);
  if (opts.selfHeal) healPlayer(p, opts.selfHeal);
  spawnParticles(mob.x, mob.y, opts.color||'#ff6b6b', crit?10:5);
  if (mob.hp <= 0) killMob(mob);
  return dmg;
}

function damageMobFrom(mob, raw, type, src, opts){ // src = minion or environment
  let dmg = Math.max(1, Math.round(raw));
  const crit = !!(opts && opts.crit);
  if (Net.mode==='guest'){
    netSend({ t:'hit', sid:mob.sid, dmg });
    addText(mob.x, mob.y-mob.r-6, (crit?'✩ ':'')+dmg+(crit?'!':''), crit ? '#ffd700' : '#b0e0ff', crit?17:11, crit);
    return;
  }
  mob.hp -= dmg;
  const immune = mob.immune||[], fx = opts||{};
  if (fx.burn && !immune.includes('burn')) addBurn(mob, fx.burn);
  if (fx.dot && !immune.includes('dot')) addPoison(mob, fx.dot, fx.dotDur||3);
  if (fx.fear && !immune.includes('fear')) mob.statuses.fear = Math.max(mob.statuses.fear||0, fx.fear);
  if (fx.curse && !immune.includes('fear')) mob.statuses.curse = Math.max(mob.statuses.curse||0, fx.curse);
  addText(mob.x, mob.y-mob.r-6, (crit?'✩ ':'')+dmg+(crit?'!':''), crit ? '#ffd700' : '#b0e0ff', crit?17:11, crit);
  spawnParticles(mob.x, mob.y, crit?'#ffd8a0':'#b0e0ff', crit?8:4);
  if (mob.hp <= 0) killMob(mob);
}

function healPlayer(p, amount){
  const before = p.hp;
  p.hp = Math.min(p.stats.hp, p.hp + amount);
  if (p.hp - before >= 1) addText(p.x, p.y-20, '+'+Math.round(p.hp-before), '#6fe86f', 12);
}

function applyPlayerDamage(raw, type, src){
  const p = G.player;
  if (!p.alive || p.downed || p.invulnT > 0) return;
  let dmg = raw;
  if (hasPow(p,'mana_shield') && p.mana > 0){
    const toMana = dmg*.25;
    const absorbed = Math.min(p.mana, toMana);
    p.mana -= absorbed; dmg -= absorbed;
  }
  if (hasPow(p,'thorns') && src && !src.isPlayer){
    src.hp -= raw*.2; addText(src.x, src.y-14, Math.round(raw*.2), '#7fd4a8', 10);
    if (src.hp<=0 && !src.isPlayer && !src.isMinion) killMob(src);
  }
  const armor = type==='magic' ? statOf(p,'magicArmor') : statOf(p,'armor');
  let effArmor = armor;
  if (hasPow(p,'iron_hide')) effArmor *= 1.15;
  dmg *= (1 - reduction(effArmor, 0));
  dmg = Math.max(1, Math.round(dmg));
  p.hp -= dmg;
  addText(p.x, p.y-22, '-'+dmg, '#ff5555', 13);
  G.shake = Math.min(8, G.shake+3);
  if (p.hp <= 0){
    if (hasPow(p,'second_wind') && !p.secondWindUsed){
      p.secondWindUsed = true; p.hp = p.stats.hp*.4;
      toast('SECOND WIND! Your soul refuses to fade.', 'good');
    } else if (hasPow(p,'phoenix') && !p.phoenixUsed){
      p.phoenixUsed = true; p.hp = p.stats.hp;
      toast('PHOENIX EMBER! You are reborn in flame.', 'good');
      spawnParticles(p.x, p.y, '#ff7031', 40);
    } else if (Net.mode && !allyDownOrDead()) {
      goDowned(); // co-op: knocked DOWN, not out — the ally can still save the run
    } else {
      playerDie();
    }
  }
}

/* ------------------- Kills & drops ------------------- */
function killMob(mob){
  const p = G.player;
  const i = G.mobs.indexOf(mob);
  if (i>=0) G.mobs.splice(i,1);
  p.roomKills++;
  SAVE.kills++;
  spawnParticles(mob.x, mob.y, mob.color, 18);
  puff(mob.x, mob.y, mob.color, 10);
  spark(mob.x, mob.y, '#fff2c0', 6);
  G.effects.push({ type:'ring', x:mob.x, y:mob.y, radius:20+(mob.rar||0)*4, t:0, dur:.35, color:mob.color });
  G.decals.push({ x:mob.x+R.f(-8,8), y:mob.y+R.f(0,10), r:R.f(6,14), a:R.f(.25,.5) });
  if (G.decals.length>50) G.decals.shift();
  let gold = Math.round(R.i(mob.goldBase[0], mob.goldBase[1]) * (1 + (mob.rar||0)*0.45) * G.diffGoldMult);
  const xp = mob.xpGain;
  const killerGuest = (mob.lastHitGuest && Net.guests[mob.lastHitGuest]) ? mob.lastHitGuest : null;
  // co-op: the whole party shares the xp so everyone levels together; gold goes to the killer
  const guests = Object.keys(Net.guests).filter(id=>!Net.guests[id].dead);
  for (const id of guests) netSendTo(id, { t:'kill', xp, gold: id===killerGuest ? gold : 0 });
  // boss death FIRST: the boon modal opens (and sets its flag) before anything
  // else can level you up — the level-up then queues behind it instead of
  // stacking under the boon modal and freezing the screen
  if (mob.isBoss) bossDefeated();
  if (mob.isBoss){
    // the boss's death throes annihilate every remaining mob in the room;
    // their xp flows in while the boon flag is already set, so any level-ups
    // queue politely behind the boon choice
    for (const m of [...G.mobs]) killMob(m);
  }
  // elite enemies grant their own (weaker) boon; boss adds never do
  if (mob.elite && !mob.isBoss && !mob.isAdd) eliteDefeated(mob);
  gainXp(p, xp);
  if (!killerGuest){
    if (hasPow(p,'greed')) gold = Math.round(gold*1.6);
    G.gold += gold;
    addText(mob.x, mob.y-26, '+'+gold+'g', '#c9a227', 12);
    if (hasPow(p,'vampiric')) healPlayer(p, Math.round((G.diffScore||0) + statOf(p,'intelligence')*.2 + statOf(p,'force')*.2)); // Crimson Thirst: dungeon difficulty + 20% Intelligence + 20% Force
  }
  // drops — one roll per player, each a bit leaner than a solo roll; each drop belongs to one player
  const lk = statOf(p,'luck')||0;
  let dropChance = (1 + lk*0.06) * (1 + (mob.rar||0)*0.28);
  const lootBias = (mob.rar||0)*0.2 + lk*0.25;
  // puny tier-0.2/0.5 critters are barely worth looting: much leaner drop
  // rolls, and their item rarity lands a step or two lower
  const lean = (mob.tier||1) < 0.35 ? 0.3 : (mob.tier||1) < 1 ? 0.6 : 1;
  dropChance *= lean;
  if (hasPow(p,'scavenger')) dropChance *= 1.4;
  const coop = guests.length > 0;
  // co-op is NOT leaner anymore: the party faces the same dungeon together and
  // needs the loot — each player rolls full solo chances, plus a bonus scroll
  const ch = 1;
  const owners = coop ? ['host'].concat(guests) : [null];
  for (const own of owners){
    if (R.chance(.18*dropChance*ch)) G.drops.push(makeDrop(mob.x, mob.y, genPotion(), own));
    let irar = rollRarity(lootBias + (mob.elite?1.2:0));
    if (lean < 1) irar = Math.max(0, irar - (lean < 0.5 ? 2 : 1));
    if (R.chance(.13*dropChance*ch)) G.drops.push(makeDrop(mob.x, mob.y, genItem(irar), own));
    if (R.chance(.05*dropChance*ch)) G.drops.push(makeDrop(mob.x, mob.y, genScroll(lk), own));
    // multiplayer bonus: an extra scroll roll per player, so spell scrolls flow in co-op
    if (coop && R.chance(.10*dropChance)) G.drops.push(makeDrop(mob.x, mob.y, genScroll(lk), own));
  }
}

function makeDrop(x,y,item,owner){ return { id:uid(), x:x+R.f(-14,14), y:y+R.f(-14,14), item, owner:owner||null, t:0 }; }

// host-side: damage reported by a guest (trusted — co-op with friends)
function applyRawMobDamage(mob, dmg, type, guestId){
  if (!mob || !G.mobs.includes(mob)) return;
  dmg = Math.max(1, Math.round(dmg));
  mob.hp -= dmg;
  mob.flash = .12;
  if (guestId) mob.lastHitGuest = guestId;
  addText(mob.x, mob.y-mob.r-6, dmg, '#fff', 12);
  spawnParticles(mob.x, mob.y, '#ff9c9c', 4);
  if (!(mob.hp > 0)) killMob(mob);
}

/* ------------------- Actions ------------------- */
function tryBasicAttack(p){
  if (p.downed || p.atkCd > 0 || p.statuses.stun > 0) return;
  const atk = p.body.archetype.atk;
  const aspd = 1 + (statOf(p,'atkSpeed')||0)/100;   // hidden Attack Speed stat: % faster attacks/casts
  const rrange = 1 + (statOf(p,'range')||0)/100;    // hidden Range stat: % longer reach
  // basic attack is always usable — no resource cost, only a cooldown
  if (atk.kind==='melee'){
    p.atkCd = .45/aspd;
    meleeHit(p, { dmg: 6 + statOf(p,'force')*.8, scale:1, arc:1.6, reach:Math.round(70*rrange), color:'#e8e3d0', kind:'melee' });
  } else {
    p.atkCd = .45/aspd;
    fireProjectile(p, { dmg: 4 + statOf(p,'intelligence')*.7 + statOf(p,'force')*.4, speed:atk.speed, size:atk.size, color:atk.color, kind:'projectile', type:'magic' });
  }
}

function tryAction(p, i){
  const a = p.actions[i];
  if (!a || !a.spell || a.cd > 0 || p.downed || p.statuses.stun > 0) return;
  let def = SPELLS[a.spell];
  if (!def) return;
  def = applyActionBoons(def, a); // boon stack socketed on this slot (values stack)
  // elemental attunement: a body can only wield spells whose elements it shares
  // (elementless lame spells are usable by everyone)
  const be = (p.body && p.body.elements) || [];
  const missing = (def.elements||[]).filter(e=>!be.includes(e));
  if (missing.length){ toast('Your body lacks the '+missing.map(e=>ELEMENT_INFO[e].name).join(' & ')+' element', 'bad'); return; }
  if (def.cost.mana){ if (p.mana < def.cost.mana) { toast('Not enough mana', 'bad'); return; } }
  if (def.cost.endurance){ if (p.endurance < def.cost.endurance) { toast('Not enough endurance', 'bad'); return; } }
  if (def.cost.mana) p.mana -= def.cost.mana;
  if (def.cost.endurance) p.endurance -= def.cost.endurance;
  a.cd = def.cd / (1 + (statOf(p,'atkSpeed')||0)/100);
  castSpell(p, def);
}

/* elements bend a spell's behaviour: water chills, fire burns, air knocks back,
   earth staggers, life mends, death leeches, void pierces armor, time paralyses */
function applyElementEffects(p, def){
  const els = def.elements||[];
  if (!els.length) return;
  if (els.includes('fire') && !def.burn) def.burn = 3;
  if (els.includes('water') && !def.chill) def.chill = 1.6;
  if (els.includes('air') && !def.knock) def.knock = 26;
  if (els.includes('earth') && !def.stun) def.stun = .3;
  if (els.includes('time')){
    if (!def.stun) def.stun = .5;                       // paralysis
    p.invulnT = Math.max(p.invulnT||0, .6);             // a moment outside time
  }
  if (els.includes('void')){ def.trueDmg = def.trueDmg || .2; if (def.kind==='melee' && !def.execBonus) def.execBonus = 1; }
  if (els.includes('death')) def.leech = def.leech || .16;
  if (els.includes('life')) def.leech = def.leech || .1;
}

/* spawns one player minion of the given MINIONS key at (x,y) — used by summon
   spells and by living zones (the lava rift births its own imps) */
function spawnPlayerMinion(key, x, y, hpMult, dmgMult, lifeBonus, rar, sd){
  const md = MINIONS[key]; if (!md) return;
  const p = G.player;
  const hpSw = md.hpScaleWith || md.scaleWith || 'endurance';
  const dmgSw = md.dmgScaleWith || md.scaleWith || 'force';
  const sf = summonScaleFactor(rar||0);
  const maxHp = Math.round((md.hp*(1+p.level*.08) + statOf(p, hpSw)*10*sf) * (hpMult||1));
  G.minions.push({ id:uid(), isMinion:true, def:md, name:md.name,
    x, y, hp:maxHp, maxHp,
    dmg:Math.round((md.dmg*(1+p.level*.06) + statOf(p, dmgSw)*1.8*sf) * (dmgMult||1)),
    speed:(sd && sd.minionSpeed) || md.speed, r:md.r, color:md.color,
    maxLife:md.life + (lifeBonus||0), life:md.life + (lifeBonus||0),
    atkInt:(sd && sd.minionAtkInt) || (md.atkInt||.8), atkCd:0,
    fx:(sd && sd.minionEffects) || null,
    crit: md.critWith==='crit' ? statOf(p,'crit') : Math.max(5, Math.round(statOf(p,'crit')*0.5)),
    scaleWith:hpSw, dmgScaleWith:dmgSw, statuses:{} });
}

/* spell scaling: def.scl (built in the data pass) says which stats feed the
   spell and how hard — a weighted sum becomes the spell's power stat, so a
   storm spell can draw on Intelligence AND Force at once. The hidden Scale
   stat strengthens every contribution. */
function spellPowerStat(p, def){
  const boost = 1 + (statOf(p,'scale')||0)/100;
  const pow = (def.scl && def.scl.pow) || { [def.scale==='force'?'force':'intelligence']: def.kind==='melee' ? def.dmg/10 : .55 };
  let total = 0;
  for (const st in pow) total += statOf(p, st) * (pow[st]||0);
  return total * boost;
}
/* effect-field scaling: burn/chill/stun/... durations and potencies each ride
   their own coherent stat (Crit for durations, Luck for fear/stun, Vampirism
   for leech...). Duration-style fields scale multiplicatively, potency fields
   (poison dps, knockback, self-heal) add. */
function applySpellEffScale(p, def){
  const eff = def.scl && def.scl.eff; if (!eff) return;
  for (const field in eff){
    if (!def[field]) continue;
    const [st, coef] = eff[field];
    const v = statOf(p, st);
    if (field==='dot'||field==='knock'||field==='selfHeal'||field==='healCloud')
      def[field] = Math.round((def[field] + v*coef)*10)/10;
    else
      def[field] = Math.round(def[field]*(1 + v/100*coef)*100)/100;
  }
}

function castSpell(p, def){
  // hidden Scale stat boosts every spell's scaling factor; hidden Range extends reaches
  const stat = spellPowerStat(p, def);
  const type = def.scale==='force' ? 'phys' : 'magic';
  const rr = 1 + (statOf(p,'range')||0)/100;
  def = { ...def };
  applySpellEffScale(p, def);
  // crit keyword: only spells with crit:true (or a crit-granting boon such as
  // Sundering) can crit — everything else rolls no crit at all
  def.critChance = (def.crit || def.critBonus || def.critDmgAdd) ? statOf(p,'crit') + (def.critBonus||0) : 0;
  applyElementEffects(p, def);
  if (def.reach) def.reach = Math.round(def.reach*rr);
  if (def.radius) def.radius = Math.round(def.radius*rr);
  if (def.dashDist) def.dashDist = Math.round(def.dashDist*rr);
  if (def.blinkDist) def.blinkDist = Math.round(def.blinkDist*rr);
  if (def.leapDist) def.leapDist = Math.round(def.leapDist*rr);
  if (def.speed) def.speed = Math.round(def.speed*rr);
  // high-rarity spells announce themselves
  if ((def.rar||0) >= 5){ G.shake = Math.max(G.shake, 2); spawnParticles(p.x, p.y, def.color, 12); }
  switch(def.kind){
    case 'melee':
      if (def.slap){
        // Godhand: a giant divine palm sweeps down through the arc and slaps
        // every enemy it touches \u2014 damage lands on contact during the swing
        G.shake = Math.max(G.shake, 4);
        G.effects.push({ type:'hand', x:p.x, y:p.y, ang:p.aim, arc:def.arc||2.4, reach:def.reach||110,
          t:0, dur:.55, color:def.color, dmg:def.dmg + stat, dtype:type, stun:def.stun, knock:def.knock,
          critChance:def.critChance, critDmgAdd:def.critDmgAdd, hit:[] });
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'hand', x:Math.round(p.x), y:Math.round(p.y),
          ang:Math.round(p.aim*100)/100, arc:def.arc||2.4, reach:def.reach||110, dur:.55, color:def.color, mir:1 } });
      } else meleeHit(p, { ...def, dmg: def.dmg + stat, type, color:def.color });
      break;
    case 'projectile': {
      const n = def.count||1;
      for (let i=0;i<n;i++){
        const spread = n>1 ? (i-(n-1)/2)*(def.spread||.3) : 0;
        fireProjectile(p, { ...def, dmg: def.dmg + stat, type, angOff: spread });
      }
      break;
    }
    case 'strike': {
      // delayed AOE at the cursor (or spread around it when count > 1)
      const n = def.count||1;
      for (let i=0;i<n;i++){
        let ox = 0, oy = 0, dl = def.delay||.5;
        if (n>1){
          if (def.spread){
            // wide-area volley: golden-angle disc so the blasts spread evenly
            // over a huge circle instead of piling up on the cursor
            const dr = def.spread*Math.sqrt((i+.5)/n), da = i*2.39996;
            ox = Math.cos(da)*dr; oy = Math.sin(da)*dr;
          } else { ox = R.f(-70,70); oy = R.f(-70,70); }
          dl += (def.stagger||0)*i; // successive blasts land one after another
        }
        const sx = clamp(G.mouse.worldX+ox, CV.wall+20, CV.w-CV.wall-20);
        const sy = clamp(G.mouse.worldY+oy, CV.wall+20, CV.h-CV.wall-20);
        G.strikes.push({ x:sx, y:sy, radius:def.radius, delay:dl, t:0,
          dmg:def.dmg + stat, type, color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, curse:def.curse, dot:def.dot, dotDur:def.dotDur, leech:def.leech, critBonus:def.critBonus, critDmgAdd:def.critDmgAdd, critChance:def.critChance, selfHeal:def.selfHeal, shake:def.shake, done:false });
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'strike', x:Math.round(sx), y:Math.round(sy), radius:def.radius, delay:dl, dur:dl+.25, color:def.color } });
      }
      break;
    }
    case 'wall': {
      // a line of segments perpendicular to the aim, centered on the cursor
      const mx = clamp(G.mouse.worldX, CV.wall+30, CV.w-CV.wall-30);
      const my = clamp(G.mouse.worldY, CV.wall+30, CV.h-CV.wall-30);
      const ang = p.aim + Math.PI/2, segs = def.segs||5, spacing = 26;
      const pts = [];
      for (let i=0;i<segs;i++){
        const off = (i-(segs-1)/2)*spacing;
        pts.push({ x: clamp(mx+Math.cos(ang)*off, CV.wall+16, CV.w-CV.wall-16), y: clamp(my+Math.sin(ang)*off, CV.wall+16, CV.h-CV.wall-16) });
      }
      // Scale stat: stretches the wall's lifetime, widens each segment's aura
      // zone and strengthens the aura effect (WALL_AURA in data.js)
      const sc = 1 + (statOf(p,'scale')||0)/100;
      const wa = WALL_AURA[(def.elements||[])[0]];
      const aura = {};
      if (wa) for (const k in wa) aura[k] = wa[k]*sc;
      G.walls.push({ pts, t:0, life:(def.wallDur||5)*sc, tickT:0, dmg:(def.dmg||0) + stat, type, color:def.color, burn:def.burn, chill:def.chill, dot:def.dot, dotDur:def.dotDur, critChance:def.critChance, critDmgAdd:def.critDmgAdd, block:!!def.block, pull:def.pull||0, zoneR:72*sc, aura });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'wall', pts:pts.map(pt=>({x:Math.round(pt.x), y:Math.round(pt.y)})), dur:(def.wallDur||5)*sc, color:def.color, block:!!def.block, zoneR:Math.round(72*sc) } });
      break;
    }
    case 'leap': {
      // forward jump, then a slam — an arced trail traces the hop
      const lx0 = p.x, ly0 = p.y;
      dashMove(p, p.aim, def.leapDist||240);
      G.effects.push({ type:'leap', x0:lx0, y0:ly0, x:p.x, y:p.y, radius:def.radius||110, t:0, dur:.34, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'leap', x0:Math.round(lx0), y0:Math.round(ly0), x:Math.round(p.x), y:Math.round(p.y), radius:def.radius||110, dur:.34, color:def.color } });
      if (def.blade){ // sword-style leaps finish with a wide blade sweep
        G.effects.push({ type:'slash', x:p.x, y:p.y, ang:p.aim, arc:3.4, reach:(def.radius||110)*1.4, t:0, dur:.22, color:def.color });
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'slash', x:Math.round(p.x), y:Math.round(p.y), ang:Math.round(p.aim*100)/100, arc:3.4, reach:(def.radius||110)*1.4, dur:.22, color:def.color } });
      }
      G.effects.push({ type:'nova', x:p.x, y:p.y, radius:def.radius||110, t:0, dur:.4, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(p.x), y:Math.round(p.y), radius:def.radius||110, dur:.4, color:def.color } });
      for (const m of [...G.mobs]){
        if (dist(p.x,p.y,m.x,m.y) <= (def.radius||110) + m.r)
          damageMob(m, def.dmg + stat, type, { color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, knock:def.knock||36, critChance:def.critChance, critDmgAdd:def.critDmgAdd });
      }
      if (def.shake) G.shake = Math.min(10, G.shake + def.shake);
      spawnParticles(p.x, p.y, def.color, 16);
      break;
    }
    case 'chain': {
      // bounces from the nearest mob to its neighbours
      const pts = [{ x:p.x, y:p.y }];
      const hit = [];
      let cur = null, cd = 1e9;
      for (const m of G.mobs){ const d = dist(p.x,p.y,m.x,m.y); if (d < 360 && d < cd){ cd = d; cur = m; } }
      let jumps = def.jumps||3, decay = 1;
      while (cur && jumps-- > 0){
        pts.push({ x:cur.x, y:cur.y });
        hit.push(cur);
        damageMob(cur, (def.dmg + stat)*decay, type, { color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, curse:def.curse, dot:def.dot, dotDur:def.dotDur, leech:def.leech, critBonus:def.critBonus, critDmgAdd:def.critDmgAdd, critChance:def.critChance, selfHeal:def.selfHeal });
        decay *= .85;
        let nxt = null, nd = 190;
        for (const m of G.mobs){ if (hit.includes(m)) continue; const d = dist(cur.x,cur.y,m.x,m.y); if (d < nd){ nd = d; nxt = m; } }
        cur = nxt;
      }
      if (pts.length > 1){
        G.effects.push({ type:'chain', pts, t:0, dur:.28, color:def.color });
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'chain', pts:pts.map(pt=>({x:Math.round(pt.x), y:Math.round(pt.y)})), dur:.28, color:def.color } });
      }
      break;
    }
    case 'judgment': {
      // godwrath: beams of light from the room's top center smite the nearest
      // enemies at full power each, and the caster drinks in the carnage
      const targets = [...G.mobs]
        .sort((a,b)=>dist(p.x,p.y,a.x,a.y)-dist(p.x,p.y,b.x,b.y))
        .slice(0, def.targets||10);
      let total = 0;
      for (const m of targets)
        total += damageMob(m, def.dmg + stat, type, { color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, curse:def.curse, dot:def.dot, dotDur:def.dotDur, leech:def.leech, critBonus:def.critBonus, critDmgAdd:def.critDmgAdd, critChance:def.critChance });
      if (def.healBase || def.healOnDmg) healPlayer(p, (def.healBase||0) + (def.healOnDmg ? stat + total : 0));
      if (targets.length){
        const beams = targets.map(m=>({ x:Math.round(m.x), y:Math.round(m.y) }));
        G.effects.push({ type:'godray', ox:CV.w/2, oy:CV.wall, beams, t:0, dur:1.0, color:def.color });
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'godray', ox:CV.w/2, oy:CV.wall, beams, dur:1.0, color:def.color } });
        G.shake = Math.min(10, G.shake + 4);
      }
      break;
    }
    case 'antimat': {
      // phase 1: dark antimatter condenses around the caster while reality cracks
      G.antimats.push({ t:0, dur:def.charge||1.1, x:p.x, y:p.y, def:{ ...def, dmg:def.dmg + stat }, type });
      G.effects.push({ type:'antimatCharge', x:p.x, y:p.y, radius:def.radius||150, t:0, dur:def.charge||1.1, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'antimatCharge', x:Math.round(p.x), y:Math.round(p.y), radius:def.radius||150, dur:def.charge||1.1, color:def.color } });
      break;
    }
    case 'orbit': {
      G.orbits.push({ ang:R.f(0,6.28), radius:def.radius||74, blades:def.count||3, dmg:def.dmg + stat, type,
        color:def.color, burn:def.burn, chill:def.chill, dot:def.dot, dotDur:def.dotDur, bleed:def.bleed, bleedDur:def.bleedDur, critChance:def.critChance, critDmgAdd:def.critDmgAdd, life:def.duration||6, t:0 });
      break;
    }
    case 'mine': {
      const mx = clamp(G.mouse.worldX, CV.wall+20, CV.w-CV.wall-20);
      const my = clamp(G.mouse.worldY, CV.wall+20, CV.h-CV.wall-20);
      G.mines.push({ x:mx, y:my, t:0, arm:.5, radius:def.radius||100,
        dmg:def.dmg + stat, type, color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, curse:def.curse, dot:def.dot, dotDur:def.dotDur, critChance:def.critChance, critDmgAdd:def.critDmgAdd, life:12 });
      break;
    }
    case 'nova': {
      if (def.omega){ // Omega Point: freeze the whole map while the symbol blooms, then detonate
        G.effects.push({ type:'omega', x:p.x, y:p.y, t:0, dur:1.5, radius:def.radius, color:def.color, dmg:def.dmg + stat, dtype:type, trueDmg:def.trueDmg, curse:def.curse, fear:def.fear, stun:def.stun, critChance:def.critChance, critDmgAdd:def.critDmgAdd });
        for (const m of G.mobs) m.statuses.stun = Math.max(m.statuses.stun||0, 1.7); // everything on the map is frozen while it blooms
        spawnParticles(p.x, p.y, def.color, 12);
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'omega', x:Math.round(p.x), y:Math.round(p.y), dur:1.5, radius:def.radius, color:def.color, mir:1 } });
        break;
      }
      G.effects.push({ type:'nova', x:p.x, y:p.y, radius:def.radius, t:0, dur:.4, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(p.x), y:Math.round(p.y), radius:def.radius, dur:.4, color:def.color } });
      if (def.novaStun) {} // warcry handled in buff
      for (const m of [...G.mobs]){
        if (dist(p.x,p.y,m.x,m.y) <= def.radius + m.r && def.dmg>0)
          damageMob(m, def.dmg + stat, type, { color:def.color, chill:def.chill, burn:def.burn, stun:def.stun, fear:def.fear, curse:def.curse, dot:def.dot, dotDur:def.dotDur, leech:def.leech, selfHeal:def.selfHeal, critDmgAdd:def.critDmgAdd, critChance:def.critChance, knock:def.knock });
        else if (def.curse || def.fear) applyMobStatus(m, def);
      }
      if (def.selfHeal) healPlayer(p, def.selfHeal);
      if (def.novaStun){ for (const m of G.mobs) if (dist(p.x,p.y,m.x,m.y)<def.radius+m.r) m.statuses.stun = Math.max(m.statuses.stun||0, def.novaStun); }
      if (def.shake) G.shake = Math.min(10, G.shake + def.shake);
      break;
    }
    case 'cloud': {
      const mx = G.mouse.worldX, my = G.mouse.worldY;
      G.clouds.push({ x:mx, y:my, radius:def.radius, duration:def.duration, t:-1*(def.delay||0), tickT:0, ticks:def.ticks, comet:def.comet||0, mapRain:def.mapRain||0, boomR:def.boomR||0, left:def.comet?(def.count||40):0, nextComet:def.comet?(def.mapRain?R.f(.2,.5):R.f(1,4)):0, burn:def.burn||0, dmg: def.dmg + stat, type, color:def.color, dot:def.dot, dotDur:def.dotDur, fear:def.fear, curse:def.curse, ticked:0, boom:def.boom, healCloud:def.healCloud, heal:def.heal, critChance:def.critChance, critDmgAdd:def.critDmgAdd, pull:def.pull||0, maxHpDmg:def.maxHpDmg||0, stun:def.stun||0, minion:def.minion||null, minionEvery:def.minionEvery||5, spawnT:0, rar:def.rar||0 });
      if (Net.mode) netSend({ t:'fx', k:'cloud', x:Math.round(mx), y:Math.round(my), radius:def.radius, duration:def.duration, delay:def.delay||0, color:def.color, comet:def.comet||0, mapRain:def.mapRain||0 });
      break;
    }
    case 'heal': {
      healPlayer(p, (def.heal||0) + stat + p.stats.hp*0.08);
      if (def.hot) p.statuses.hot = { hps: (def.heal||0)/2 + stat*.2 + p.stats.hp*0.01, t: def.hotDur };
      G.effects.push({ type:'ring', x:p.x, y:p.y, radius:44, t:0, dur:.5, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'ring', x:Math.round(p.x), y:Math.round(p.y), radius:44, dur:.5, color:def.color } });
      if (def.buff) p.buffs[def.buff] = { t:def.buffDur, amount:.3 };
      break;
    }
    case 'buff': {
      p.buffs[def.buff] = { t:def.dur, amount:def.amount };
      G.effects.push({ type:'ring', x:p.x, y:p.y, radius:50, t:0, dur:.5, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'ring', x:Math.round(p.x), y:Math.round(p.y), radius:50, dur:.5, color:def.color } });
      if (def.novaStun){ for (const m of G.mobs) if (dist(p.x,p.y,m.x,m.y)<(def.radius||160)+m.r) m.statuses.stun = Math.max(m.statuses.stun||0, def.novaStun); }
      break;
    }
    case 'dash': {
      const d = def.dashDist||200;
      const ang = p.aim;
      dashMove(p, ang, d);
      if (def.dmg){
        for (const m of G.mobs) if (dist(p.x,p.y,m.x,m.y) < 60+m.r) damageMob(m, def.dmg + stat, type, { color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, curse:def.curse, dot:def.dot, dotDur:def.dotDur, critChance:def.critChance, critDmgAdd:def.critDmgAdd });
      }
      if (def.invuln) p.invulnT = Math.max(p.invulnT, def.invuln);
      break;
    }
    case 'blink': {
      const d = def.blinkDist||260;
      const ox = p.x, oy = p.y;
      const nx = clamp(p.x + Math.cos(p.aim)*d, CV.wall+10, CV.w-CV.wall-10);
      const ny = clamp(p.y + Math.sin(p.aim)*d, CV.wall+10, CV.h-CV.wall-10);
      spawnParticles(p.x,p.y,def.color,14);
      p.x = nx; p.y = ny; p.invulnT = Math.max(p.invulnT,.3);
      spawnParticles(nx,ny,def.color,14);
      if (def.dmg){ // combat blink: space tears and detonates at BOTH ends
        const radius = def.radius||130;
        for (const [bx,by] of [[ox,oy],[nx,ny]]){
          G.effects.push({ type:'nova', x:bx, y:by, radius, t:0, dur:.4, color:def.color });
          if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(bx), y:Math.round(by), radius, dur:.4, color:def.color } });
          for (const m of [...G.mobs]){
            if (dist(bx,by,m.x,m.y) <= radius + m.r)
              damageMob(m, def.dmg + stat, type, { color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, fear:def.fear, curse:def.curse, knock:def.knock||40, critChance:def.critChance, critDmgAdd:def.critDmgAdd });
          }
        }
        if (def.shake) G.shake = Math.min(10, G.shake + def.shake);
      }
      break;
    }
    case 'summon': {
      const md = MINIONS[def.summon];
      // each summon stat can scale with a DIFFERENT player stat: HP follows
      // hpScaleWith (endurance), damage follows dmgScaleWith (force for melee
      // minions, intelligence for caster minions)
      const hpSw = md.hpScaleWith || md.scaleWith || 'endurance';
      const dmgSw = md.dmgScaleWith || md.scaleWith || 'force';
      const hpStat = statOf(p, hpSw);
      const dmgStat = statOf(p, dmgSw);
      const sf = summonScaleFactor(def.rar);
      const count = def.count || 1; // count NEVER scales with stats
      for (let i=0;i<count;i++) spawnPlayerMinion(def.summon, p.x+R.f(-30,30), p.y+R.f(-30,30), def.minionHpMult||1, def.minionDmgMult||1, def.lifeBonus||0, def.rar||0, def);
      G.effects.push({ type:'ring', x:p.x, y:p.y, radius:40, t:0, dur:.5, color:def.color });
      break;
    }
    case 'blinkstorm': {
      // automatic wild flashing: each departure AND arrival detonates
      const radius = def.radius||130;
      G.effects.push({ type:'nova', x:p.x, y:p.y, radius, t:0, dur:.4, color:def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(p.x), y:Math.round(p.y), radius, dur:.4, color:def.color } });
      for (const m of [...G.mobs]){
        if (dist(p.x,p.y,m.x,m.y) <= radius + m.r)
          damageMob(m, def.dmg + stat, type, { color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, critChance:def.critChance, critDmgAdd:def.critDmgAdd });
      }
      G.blinkstorms.push({ t:0, tickT:0, left:def.count||5, interval:def.interval||.8, dmg:def.dmg + stat, radius, type,
        color:def.color, burn:def.burn, chill:def.chill, stun:def.stun, critChance:def.critChance, critDmgAdd:def.critDmgAdd });
      break;
    }
    case 'drain': {
      fireProjectile(p, { ...def, dmg: def.dmg + stat, type:'magic', leech:def.leech });
      break;
    }
  }
}

function applyMobStatus(m, def){
  if (def.curse) m.statuses.curse = Math.max(m.statuses.curse||0, def.curse);
  if (def.fear) m.statuses.fear = Math.max(m.statuses.fear||0, def.fear);
}

function meleeHit(p, def){
  const ang = p.aim;
  G.effects.push({ type:'slash', x:p.x, y:p.y, ang, arc:def.arc, reach:def.reach, t:0, dur:.16, color:def.color });
  if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'slash', x:Math.round(p.x), y:Math.round(p.y), ang:Math.round(ang*100)/100, arc:def.arc, reach:def.reach, dur:.16, color:def.color } });
  for (const m of [...G.mobs]){
    const d = dist(p.x,p.y,m.x,m.y);
    if (d <= def.reach + m.r){
      const a = Math.atan2(m.y-p.y, m.x-p.x);
      let diff = Math.abs(((a-ang) % (Math.PI*2) + Math.PI*3) % (Math.PI*2) - Math.PI);
      if (diff <= def.arc/2) damageMob(m, def.dmg, 'phys', def);
    }
  }
}

function fireProjectile(p, def){
  const ang = def.absAng !== undefined ? def.absAng : p.aim + (def.angOff||0);
  const speed = def.speed||340;
  const pr = {
    x:p.x+Math.cos(ang)*16, y:p.y+Math.sin(ang)*16,
    vx:Math.cos(ang)*speed, vy:Math.sin(ang)*speed,
    dmg:def.dmg, type:def.type||'magic', color:def.color||'#fff', size:def.size||8,
    pierce:def.pierce||0, hits:new Set(),
    payload:{ burn:def.burn, chill:def.chill, dot:def.dot, dotDur:def.dotDur, stun:def.stun, fear:def.fear, curse:def.curse, leech:def.leech, knock:def.knock, critBonus:def.critBonus, critDmgAdd:def.critDmgAdd, trueDmg:def.trueDmg, execBonus:def.execBonus, selfHeal:def.selfHeal, jumps:def.jumps, critChance:def.critChance, color:def.color },
    from:'player', life:def.projLife||2.2, trail:!!def.trail,
    spear:!!def.spear, antimat:def.kind==='antimat',
    zig: def.zig ? { ang, amp:def.zigAmp||.5, freq:def.zigFreq||10, sp:speed, t:R.f(0,6.283) } : null,
  };
  G.projectiles.push(pr);
  if (Net.mode) netSend({ t:'fx', k:'proj', spear:pr.spear?1:0, antimat:pr.antimat?1:0, x:Math.round(pr.x), y:Math.round(pr.y),
    vx:Math.round(pr.vx), vy:Math.round(pr.vy), color:pr.color, size:pr.size, life:pr.life });
}

function dashMove(p, ang, d){
  const steps = 8, step = d/steps;
  for (let i=0;i<steps;i++){
    const nx = clamp(p.x + Math.cos(ang)*step, CV.wall+10, CV.w-CV.wall-10);
    const ny = clamp(p.y + Math.sin(ang)*step, CV.wall+10, CV.h-CV.wall-10);
    p.x = nx; p.y = ny;
  }
  spawnParticles(p.x,p.y,'#d8d2c4',8);
}

/* ------------------- Mob spawning ------------------- */
function spawnMob(room, def, elite, area){
  // Enemy stats are GENERATED from the design's difficulty tier (baked into the
  // def at catalog time); the rolled rarity is the random boost on top of that.
  const d = Math.max(0, room.depth||0); // depth can be negative near the start
  // test descent: the run starts at difficulty 200 while rooms are still depth 0,
  // so the difficulty score reads as extra depth (score 200 ~ depth 20+) and the
  // rarity roll/cap stay coherent with what a normal run at that score would spawn
  const ed = d + (G.testMode ? (G.diffScore||0)*0.1 : 0);
  const rv = (G.roomsVisited||0) + (G.testMode ? (G.diffScore||0)*0.5 : 0);
  // enemy rarity: every mob rolls one; forced-elite spawns floor it at 'cool'
  const lk = G.player ? (statOf(G.player,'luck')||0) : 0;
  let rar = elite ? Math.max(4, rollMobRarity(ed, lk, rv)) : rollMobRarity(ed, lk, rv);
  // shallow rooms breed only vermin: rarity is capped by depth — but exploring
  // unlocks tougher bloodlines even in the shallow halls (every 12 rooms = +1 cap)
  const rarCap = 1 + Math.floor(ed*0.8) + Math.floor(rv/20);
  rar = Math.min(rar, elite ? Math.max(4, rarCap) : rarCap);
  const rm = RARITIES[rar];
  const eMult = elite ? 1.6 : 1;
  const hpMult = (1 + rar*0.32) * eMult, dmgMult = (1 + rar*0.24) * eMult, xpMult = 1 + rar*0.55;
  const m = {
    sid:'m'+(++G.netSid),
    def: def.id, name: def.name, rar,
    tier: def.diff, theme: def.theme, role: def.role,
    x: area ? clamp(area.x + R.f(-30,30), CV.wall+40, CV.w-CV.wall-40) : R.f(CV.wall+60, CV.w-CV.wall-60),
    y: area ? clamp(area.y + R.f(-30,30), CV.wall+40, CV.h-CV.wall-40) : R.f(CV.wall+60, CV.h-CV.wall-60),
    r: def.r * 1.7 * (1 + rar*0.05),
    maxHp: Math.max(1, Math.round(def.hp*hpMult)), hp: Math.max(1, Math.round(def.hp*hpMult)),
    dmg: Math.max(1, Math.round(def.dmg*dmgMult)),
    // beginners stay slow: mob speed is capped near the start, opening up with depth
    speed: Math.min(def.speed*(1 + rar*0.02), 150 + ed*10 + (def.diff < 1 ? 20 : 0)),
    armor: Math.round(((def.role==='tank'?8:def.behavior==='chase'?4:2) + def.diff*1.2) * hpMult * 0.7),
    marmor: Math.round(((def.magic?8:3) + def.diff*1.2) * hpMult * 0.7),
    color: def.color, elite: rar>=4,
    behavior: def.behavior, magic:!!def.magic,
    resist: def.resist||null, immune: def.immune||null,
    special: def.special||null, spCd: 2.5 + R.f(0,2),
    projSpeed: def.projSpeed, projColor: def.projColor,
    xpGain: Math.round(def.xp * xpMult), goldBase: def.gold,
    atkCd: R.f(0,1), statuses:{}, wobble: R.f(0,6.28),
  };
  // materialising: each design emerges in its own way — vermin burst from the
  // ground, casters open a portal, the rest claw their way up out of the floor.
  // Small fry (low-tier designs) materialise noticeably faster than big brutes.
  m.spawnDur = (def.role==='swarm') ? 0.4
    : (def.magic||def.behavior==='shooter') ? (def.diff<=1 ? 0.7 : 1.0)
    : (def.diff<=1 ? 0.55 : 0.8);
  m.spawnT = m.spawnDur * R.f(0.9, 1.15);
  m.spawnFx = (def.magic||def.behavior==='shooter') ? 'portal' : (def.role==='swarm') ? 'burst' : 'rise';
  // movement ability: from tier 2 some designs dash, lunge, hasten or sidestep
  m.moveKit = rollMobMove(def.role, def.diff, rar>=4);
  m.dashT = 0; m.dashWind = 0; m.hasteT = 0; m.dashA = 0; m.dashMult = 3;
  if (rar >= 2) m.name = rm.name+' '+m.name;   // rare enemies wear their rarity in their name
  if (!isFinite(m.maxHp) || m.maxHp <= 0){ m.maxHp = def.hp; m.hp = def.hp; } // never spawn a dead mob
  G.mobs.push(m);
  return m;
}

function spawnBoss(room){
  const b = G.boss || FLOOR_BOSSES[FLOORS[G.floor-1].bosses[0]];
  // boss stats scale with the run's DIFFICULTY SCORE so champions stay relevant
  // deep into a run: HP grows ~linearly with the score (a first-floor champion
  // lands around 1000-2500 hp), damage keeps pace with late-game HP pools
  const s = Math.max(0, G.diffScore||0);
  const lk = G.player ? (statOf(G.player,'luck')||0) : 0;
  // boss rarity: rolls soft (depth and rooms count only at a fraction) and is
  // hard-capped by floor — a first-floor champion is never more than 'nearly good'
  let rar = rollMobRarity(Math.max(0, room.depth||0)*0.5 + (G.testMode ? (G.diffScore||0)*0.05 : 0), lk, (G.roomsVisited||0)*0.4);
  rar = Math.min(rar, 2 + Math.floor((G.floor-1)/2) + (G.testMode ? Math.min(6, Math.floor((G.diffScore||0)/50)) : 0));
  const rm = RARITIES[rar];
  const roomsHp = 1 + Math.min(0.35, (G.roomsVisited||0)*0.004);
  const roomsDmg = 1 + Math.min(0.25, (G.roomsVisited||0)*0.003);
  const hpMult = (1 + s/35) * (1 + rar*0.14);
  const dmgMult = (2.2 + s*s/120000) * (1 + rar*0.12);
  const maxHp = Math.max(1, Math.round(b.hp/3 * roomsHp * hpMult));
  const m = {
    isBoss:true, sid:'m'+(++G.netSid), def:b.id, rar,
    name:(rar>=2 ? rm.name+' ' : '')+b.name,
    x:480, y:200, r:Math.round(b.r*(1+rar*0.03)),
    maxHp, hp:maxHp,
    dmg:Math.max(1, Math.round(b.dmg*roomsDmg*dmgMult)),
    speed:Math.min(b.speed*(1+rar*0.02), 150+G.floor*15),
    armor:Math.round((5+G.floor*3)*(1+rar*0.12)),
    marmor:Math.round((5+G.floor*3)*(1+rar*0.12)),
    color:b.color, bossSig:b.sig||'☠',
    behavior:'boss',
    xpGain:Math.round(500*G.floor*(1+s/40)*(1+rar*0.5)),
    goldBase:[Math.round(250*G.floor*(1+s/40)*(1+rar*0.4)), Math.round(450*G.floor*(1+s/40)*(1+rar*0.4))],
    atkCd:2, statuses:{}, phase:1, patternT:0, wobble:0,
    // summoning reserves: pattern-summons are paid from these and refill slowly;
    // a boss that is out of juice cannot call its children
    maxMana: 30 + 10*G.floor, mana: 30 + 10*G.floor,
    maxEndurance: 40 + 12*G.floor, endurance: 40 + 12*G.floor,
    manaRegen: 1 + G.floor*0.25, endRegen: 1.5 + G.floor*0.3,
  };
  // archetype kit: identity, skills, movement spells — stable per boss
  const kit = bossKitFor(b.id, G.floor);
  m.arch = kit.arch; m.archLabel = kit.label; m.moveStyle = kit.style;
  m.skills = kit.skills; m.moves = kit.moves; m.pending = []; m.dashT = 0; m.dashA = 0;
  m.bossSeed = kit.seed;
  m.speed = Math.round(m.speed * kit.speedMult);
  m.spawnDur = 1.2; m.spawnT = 1.2; m.spawnFx = 'rise';
  G.mobs.push(m);
  return m;
}

/* ------------------- Combat update ------------------- */
function updateCombat(dt){
  const p = G.player;
  const room = G.room;
  tickDowned(dt);
  // co-op: keep the downed ally's countdown ticking for the host's HUD
  for (const id in Net.guests){ const g = Net.guests[id]; if (g.dead && g.reviveT) g.reviveT = Math.max(0, g.reviveT - dt); }
  // timers
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.invulnT = Math.max(0, p.invulnT - dt);
  for (const a of p.actions) a.cd = Math.max(0, a.cd - dt);
  for (const k of Object.keys(p.buffs)){ p.buffs[k].t -= dt; if (p.buffs[k].t<=0) delete p.buffs[k]; }
  for (const k of ['chill','fear','stun']) p.statuses[k] = Math.max(0, (p.statuses[k]||0)-dt);
  if (p.statuses.hot){ p.statuses.hot.t -= dt; healPlayer(p, p.statuses.hot.hps*dt); if (p.statuses.hot.t<=0) delete p.statuses.hot; }
  // regen — only while facing enemies: a cleared room regenerates nothing
  if (room.state==='fighting'){
    let mreg = statOf(p,'manaRegen'); if (hasPow(p,'arcane_mind')) mreg *= 1.5;
    p.mana = Math.min(p.stats.mana, p.mana + mreg*dt);
    p.hp = Math.min(p.stats.hp, p.hp + statOf(p,'healthRegen')*dt);
    const eReg = statOf(p,'enduranceRegen');
    p.endurance = Math.min(p.stats.endurance, p.endurance + eReg*dt);
  }
  G.targets = combatTargets();

  // player movement
  let mx = (G.keys.d||G.keys.arrowright?1:0) - (G.keys.a||G.keys.arrowleft?1:0);
  let my = (G.keys.s||G.keys.arrowdown?1:0) - (G.keys.w||G.keys.arrowup?1:0);
  if (p.statuses.stun>0 || p.downed){ mx=0; my=0; }
  const len = Math.hypot(mx,my)||1;
  let spd = effMoveSpeed(p);
  if (G.keys.shift && p.endurance>1 && (mx||my)){ spd *= 1.55; p.endurance = Math.max(0, p.endurance - 18*dt); }
  p.x = clamp(p.x + mx/len*spd*dt, CV.wall+p.r, CV.w-CV.wall-p.r);
  p.y = clamp(p.y + my/len*spd*dt, CV.wall+p.r, CV.h-CV.wall-p.r);
  resolveRoomCollision(p);
  if (mx||my){
    p.walk = (p.walk||0) + dt*12;
    // footstep dust
    if (R.chance(.25)) G.particles.push({ x:p.x+R.f(-4,4), y:p.y+p.r*.7, vx:R.f(-8,8), vy:R.f(-18,-6), t:0, dur:R.f(.3,.6), color:'#6a5f80', size:R.f(2,3.5), soft:true, drag:.93 });
  }

  // aim
  p.aim = Math.atan2(G.mouse.worldY - p.y, G.mouse.worldX - p.x);

  // interactions (fountain / chest / shrine / portal)
  handleInteractions(dt);
  updateTraps(dt);

  // mobs
  for (const m of [...G.mobs]){
    updateMob(m, dt);
    resolveRoomCollision(m);
    // contact damage against its current target (host player, a guest or a summon)
    if (!(m.spawnT>0) && m.behavior!=='shooter' && m.behavior!=='boss' && m.tgt){
      const t = m.tgt;
      if (dist(m.x,m.y,t.x,t.y) < m.r + t.r + 2){
        m.atkCd -= dt;
        if (m.atkCd <= 0){
          m.atkCd = .8;
          const dmg = Math.round(m.dmg * (m.statuses.curse? .7:1));
          if (t.minion){
            t.minion.hp -= dmg;
            if (t.minion.hp <= 0){ spawnParticles(t.minion.x,t.minion.y,t.minion.color,8); G.minions.splice(G.minions.indexOf(t.minion),1); }
          }
          else if (t.guestId) netSendTo(t.guestId, { t:'dmg', amount:dmg, type:m.magic?'magic':'phys' });
          else applyPlayerDamage(dmg, m.magic?'magic':'phys', m);
        }
      }
    }
  }
  // minions
  for (const mn of [...G.minions]){
    mn.life -= dt;
    if (mn.life<=0){ spawnParticles(mn.x,mn.y,mn.color,8); G.minions.splice(G.minions.indexOf(mn),1); continue; }
    updateMinion(mn, dt);
  }
  updateSpellEntities(dt, Net.mode!=='guest');
  // antimatter charges: condense with crack sparks, then erupt into missiles
  for (const am of [...G.antimats]){
    am.t += dt;
    const rad = am.def.radius||150;
    if (G.state==='playing' && G.particles.length < 180 && R.chance(.55)){
      const ca = R.f(0,6.283), cr = rad*(.55+R.f(0,.45));
      G.particles.push({ x:am.x+Math.cos(ca)*cr, y:am.y+Math.sin(ca)*cr, vx:Math.cos(ca+2.6)*R.f(30,90), vy:Math.sin(ca+2.6)*R.f(30,90), t:0, dur:R.f(.12,.28), color:'#c8b8ff', size:R.f(1,2.2), glow:true, drag:.9 });
    }
    if (am.t >= am.dur){
      G.antimats.splice(G.antimats.indexOf(am),1);
      G.effects.push({ type:'antimatBurst', x:am.x, y:am.y, radius:rad, t:0, dur:.5, color:am.def.color });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'antimatBurst', x:Math.round(am.x), y:Math.round(am.y), radius:Math.round(rad), dur:.5, color:am.def.color } });
      G.shake = Math.min(10, G.shake+5);
      const n = am.def.count||24;
      for (let i=0;i<n;i++){
        fireProjectile(G.player, { ...am.def, type:am.type, absAng:(i/n)*Math.PI*2 + R.f(-.06,.06), zig:1 });
      }
    }
  }
  // projectiles
  for (const pr of [...G.projectiles]){
    pr.life -= dt;
    if (pr.zig){
      pr.zig.t += dt;
      const za = pr.zig.ang + Math.sin(pr.zig.t*pr.zig.freq)*pr.zig.amp;
      pr.vx = Math.cos(za)*pr.zig.sp; pr.vy = Math.sin(za)*pr.zig.sp;
    }
    pr.x += pr.vx*dt; pr.y += pr.vy*dt;
    if (pr.trail && R.chance(.5)) spawnParticles(pr.x, pr.y, pr.color, 1);
    if (pr.life<=0 || pr.x<CV.wall||pr.x>CV.w-CV.wall||pr.y<CV.wall||pr.y>CV.h-CV.wall){
      G.projectiles.splice(G.projectiles.indexOf(pr),1); continue;
    }
    if (projHitsObstacle(pr.x, pr.y, pr.size)){ spawnParticles(pr.x,pr.y,pr.color,4); G.projectiles.splice(G.projectiles.indexOf(pr),1); continue; }
    if (pr.from==='player'){
      for (const m of G.mobs){
        if (pr.hits.has(m)) continue;
        if (dist(pr.x,pr.y,m.x,m.y) < m.r + pr.size){
          damageMob(m, pr.dmg, pr.type, { ...pr.payload, color:pr.color });
          pr.hits.add(m);
          if (pr.pierce>0){ pr.pierce--; }
          else G.projectiles.splice(G.projectiles.indexOf(pr),1);
          // Bounce: recast the spell from the touched enemy onto the nearest other
          // enemy — full damage and payload per recast, once per stacked Bounce
          const j = (pr.payload && pr.payload.jumps)||0;
          if (j > 0){
            pr.payload = { ...pr.payload, jumps: 0 };
            const arcs = [{ x:m.x, y:m.y }];
            let from = m;
            for (let b=0; b<j; b++){
              let nxt = null, nd = 280;
              for (const m2 of G.mobs){ if (pr.hits.has(m2)) continue; const dd = dist(from.x,from.y,m2.x,m2.y); if (dd < nd){ nd = dd; nxt = m2; } }
              if (!nxt) break;
              pr.hits.add(nxt);
              damageMob(nxt, pr.dmg, pr.type, { ...pr.payload, color:pr.color });
              arcs.push({ x:nxt.x, y:nxt.y });
              from = nxt;
            }
            if (arcs.length > 1){
              G.effects.push({ type:'chain', pts:arcs, t:0, dur:.28, color:pr.color });
              if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'chain', pts:arcs.map(pt=>({x:Math.round(pt.x), y:Math.round(pt.y)})), dur:.28, color:pr.color } });
            }
          }
          break;
        }
      }
      // minions can't be hit by player projectiles
    } else {
      if (dist(pr.x,pr.y,p.x,p.y) < p.r + pr.size){
        applyPlayerDamage(pr.dmg, pr.magic?'magic':'phys', null);
        G.projectiles.splice(G.projectiles.indexOf(pr),1); continue;
      }
      for (const id in Net.guests){
        const g = Net.guests[id];
        if (g.dead) continue;
        if (dist(pr.x,pr.y,g.x,g.y) < 17 + pr.size){
          netSendTo(id, { t:'dmg', amount:Math.round(pr.dmg), type:pr.magic?'magic':'phys' });
          G.projectiles.splice(G.projectiles.indexOf(pr),1); break;
        }
      }
      for (const mn of G.minions){
        if (dist(pr.x,pr.y,mn.x,mn.y) < mn.r + pr.size){
          mn.hp -= pr.dmg;
          if (mn.hp<=0){ spawnParticles(mn.x,mn.y,mn.color,8); G.minions.splice(G.minions.indexOf(mn),1); }
          G.projectiles.splice(G.projectiles.indexOf(pr),1); break;
        }
      }
    }
  }
  // clouds
  for (const cl of [...G.clouds]){
    cl.t += dt;
    if (cl.t < 0) continue;
    cl.tickT += dt;
    if (cl.comet && !cl.mirror) cometTick(cl, dt);
    if (cl.pull && !cl.mirror){ // vortex zones drag everything toward the heart
      for (const m of G.mobs){
        const d = dist(cl.x,cl.y,m.x,m.y);
        if (d < cl.radius + m.r && d > 2){
          const stp = Math.min(cl.pull*dt, d-2);
          m.x = clamp(m.x + (cl.x-m.x)/d*stp, CV.wall+m.r, CV.w-CV.wall-m.r);
          m.y = clamp(m.y + (cl.y-m.y)/d*stp, CV.wall+m.r, CV.h-CV.wall-m.r);
        }
      }
    }
    const tickEvery = cl.duration/cl.ticks;
    if (!cl.comet && cl.tickT >= tickEvery && cl.ticked < cl.ticks && !cl.mirror){
      cl.tickT = 0; cl.ticked++;
      if (cl.boom){ // big one-shot clouds (Meteor): shake the screen and bloom
        G.shake = Math.min(12, G.shake + cl.boom);
        G.effects.push({ type:'nova', x:cl.x, y:cl.y, radius:cl.radius, t:0, dur:.5, color:cl.color });
        spawnParticles(cl.x, cl.y, cl.color, 24);
      }
      if (cl.healCloud){ // regeneration field: heals whoever stands in it
        if (dist(cl.x,cl.y,p.x,p.y) <= cl.radius + p.r) healPlayer(p, cl.heal);
      } else for (const m of [...G.mobs]){
        if (dist(cl.x,cl.y,m.x,m.y) <= cl.radius + m.r){
          damageMob(m, cl.dmg, cl.type, { color:cl.color, dot:cl.dot, dotDur:cl.dotDur, stun:cl.stun, fear:cl.fear, curse:cl.curse, critChance:cl.critChance, critDmgAdd:cl.critDmgAdd });
          if (cl.maxHpDmg && m.hp > 0){ // singularity: a share of max HP, unarmored
            const tv = Math.max(1, Math.round(m.maxHp*cl.maxHpDmg));
            m.hp -= tv;
            addText(m.x, m.y-m.r-22, tv, '#d84aff', 11);
          }
        }
      }
      if (cl.minion){ // living zones: the zone itself births minions
        cl.spawnT += tickEvery;
        if (cl.spawnT >= cl.minionEvery){ cl.spawnT = 0; spawnPlayerMinion(cl.minion, cl.x, cl.y, 1, 1, 0, cl.rar); }
      }
    }
    if (cl.t >= cl.duration){
      if (cl.comet && !cl.mirror && cl.boom){ // the storm ends in a final shockwave
        G.shake = Math.min(12, G.shake + cl.boom);
        G.effects.push({ type:'nova', x:cl.x, y:cl.y, radius:cl.radius, t:0, dur:.5, color:cl.color });
        spawnParticles(cl.x, cl.y, cl.color, 24);
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(cl.x), y:Math.round(cl.y), radius:cl.radius, dur:.5, color:cl.color, mir:1 } });
      }
      G.clouds.splice(G.clouds.indexOf(cl),1);
    }
  }
  // mob status dots
  for (const m of G.mobs){
    m.flash = Math.max(0, (m.flash||0) - dt);
    for (const k of ['chill','fear','stun']) m.statuses[k] = Math.max(0, (m.statuses[k]||0)-dt);
    if (m.statuses.burn){ const b = m.statuses.burn; b.t -= dt; m.hp -= b.stacks*BURN_DPS*dt*G.difficulty; if (R.chance(.1)) addText(m.x,m.y-10,'~','#ff9c4a',10); if (b.t<=0) delete m.statuses.burn; }
    if (m.statuses.dot){ const d = m.statuses.dot; d.t -= dt; m.hp -= d.stacks*POISON_DPS*dt*G.difficulty; if (d.t<=0) delete m.statuses.dot; }
    if (m.statuses.bleed){ m.statuses.bleed.t -= dt; m.hp -= m.statuses.bleed.dps*dt; if (m.statuses.bleed.t<=0) delete m.statuses.bleed; }
    if (!(m.hp > 0)) killMob(m); // also catches NaN hp, which would otherwise never die
  }
  // effects & texts & particles
  for (const e of [...G.effects]){ e.t += dt; if (e.type==='comet' && !e.mir && e.t>=e.dur) cometImpact(e); if (e.type==='omega' && !e.mir && e.t>=e.dur) omegaDetonate(e); if (e.t>=e.dur || e.t>10) G.effects.splice(G.effects.indexOf(e),1); }
  for (const t of [...G.texts]){ t.t += dt; t.y -= 24*dt; if (t.t>0.9) G.texts.splice(G.texts.indexOf(t),1); }
  G.particles = G.particles.filter(pa=>{
    pa.t += dt;
    if (pa.t > pa.dur) return false;
    if (pa.drag){ const f = Math.pow(pa.drag, dt*60); pa.vx *= f; pa.vy *= f; }
    pa.x += pa.vx*dt; pa.y += pa.vy*dt;
    if (!pa.soft) pa.vy += 160*dt;
    return true;
  });
  G.shake = Math.max(0, G.shake - 30*dt);
  updateFxProjectiles(dt);

  // drops pickup
  for (const dr of [...G.drops]){
    if (dr.owner && dr.owner!=='host') continue; // another player's drop
    dr.t += dt;
    if (dist(dr.x,dr.y,p.x,p.y) < p.r+14){
      pickupItem(dr.item);
      G.drops.splice(G.drops.indexOf(dr),1);
    }
  }

  // staggered spawn queue: groups materialise one after another
  processSpawnQueue(room, dt);
  // waves: a difficulty-scaled countdown calls the next wave; clearing the
  // room early summons it ahead of schedule
  if (room.state==='fighting' && room.pendingWaves && room.pendingWaves.length){
    if (G.mobs.length===0 && room.spawnQueue && room.spawnQueue.every(s=>s.spawned))
      room.nextWaveT = Math.min(room.nextWaveT||0, 0.8);
    room.nextWaveT = (room.nextWaveT||0) - dt;
    if (room.nextWaveT <= 0){
      const wave = room.pendingWaves.shift();
      room.waveNum = (room.waveNum||1)+1;
      room.nextWaveT = waveIntervalFor(room);
      banner('⚔ WAVE '+room.waveNum+' / '+(room.waveTotal||room.waveNum), 4200);
      for (const w of wave) room.spawnQueue.push(w);
      scheduleWaveSpawn(room, wave);
    }
  }
  // room cleared? (never while waves remain or spawns are pending)
  if (room.state==='fighting' && !(room.pendingWaves && room.pendingWaves.length) && G.mobs.length===0 && room.spawnQueue && room.spawnQueue.every(s=>s.spawned)){
    room.state='cleared'; room.clearedOnce = true; room.cleared = true;
    // the dice count only real fights toward the boss quota
    if (room.type===RoomType.COMBAT || room.type===RoomType.ELITE) G.floorCleared = (G.floorCleared||0)+1;
    if (room.type===RoomType.ELITE){ G.drops.push(makeDrop(480,320, genItem(rollRarity(1.5 + (statOf(p,'luck')||0)*0.25)))); }
    toast('Room cleared', 'good');
  }
}

/* ------------------- Targets (host: local player + guests) ------------------- */
function combatTargets(){
  const list = [{ x:G.player.x, y:G.player.y, r:G.player.r }];
  for (const id in Net.guests){
    const g = Net.guests[id];
    if (!g.dead) list.push({ x:g.x, y:g.y, r:20, guestId:id });
  }
  for (const mn of G.minions) list.push({ x:mn.x, y:mn.y, r:mn.r, minion:mn });
  return list;
}
function nearestTarget(m){
  // summons are fair game, but tougher mobs single out the summoner: the higher
  // a mob's tier, the farther away a summon must be before the mob settles for
  // it (bosses always hunt players first unless a summon is right on top of them)
  const tier = m.behavior==='boss' ? 12 : (m.tier||1);
  const bias = Math.min(0.5, (tier - 1) * 0.04);
  let best = null, bd = 1e9;
  for (const t of G.targets){
    let d = dist(m.x,m.y,t.x,t.y);
    if (t.minion) d *= 1 + bias;
    if (d < bd){ bd = d; best = t; }
  }
  return best || { x:480, y:320, r:13 };
}

function updateMob(m, dt){
  if (m.spawnT > 0){
    m.spawnT -= dt;
    if (R.chance(dt*22)) spawnParticles(m.x, m.y, m.color, 1);
    if (m.spawnT <= 0){
      m.spawnT = 0;
      spawnParticles(m.x, m.y, m.color, 12);
      G.effects.push({ type:'ring', x:Math.round(m.x), y:Math.round(m.y), radius:16+Math.round(m.r), t:0, dur:.4, color:m.color });
    }
    return;
  }
  if (m.statuses.stun>0) return;
  const tgt = nearestTarget(m);
  m.tgt = tgt;
  let spd = m.speed * (m.statuses.chill>0?.5:1) * (m.statuses.fear>0?-0.6:1);
  const d = dist(m.x,m.y,tgt.x,tgt.y);
  const ang = Math.atan2(tgt.y-m.y, tgt.x-m.x);
  m.wobble += dt*6;
  mobMoveTick(m, dt, d, ang);
  if (m.hasteT > 0) spd *= (m.moveKit && MOB_MOVE_DEFS[m.moveKit.id]) ? MOB_MOVE_DEFS[m.moveKit.id].mult : 1.75;
  if (m.behavior==='boss'){ bossAI(m, dt, d, ang); }
  else if (m.dashWind > 0){
    m.dashWind -= dt; // braced mid wind-up: rooted in place, easy to read
  } else if (m.dashT > 0){
    m.dashT -= dt;
    const dsp = m.speed * (m.dashMult||3) * (m.statuses.chill>0?.5:1);
    m.x += Math.cos(m.dashA)*dsp*dt; m.y += Math.sin(m.dashA)*dsp*dt;
    if (R.chance(dt*24)) spawnParticles(m.x, m.y, m.color, 1);
  } else if (m.behavior==='shooter'){
    // keep distance 200-300
    let move = 0;
    if (d > 300) move = 1; else if (d < 180) move = -1;
    m.x += Math.cos(ang)*spd*move*dt; m.y += Math.sin(ang)*spd*move*dt;
    m.atkCd -= dt;
    if (m.atkCd<=0 && d < 460){
      m.atkCd = 1.6 + R.f(0,.8);
      G.projectiles.push({ x:m.x, y:m.y, vx:Math.cos(ang)*m.projSpeed, vy:Math.sin(ang)*m.projSpeed,
        dmg:m.dmg, type:m.magic?'magic':'phys', color:m.projColor, size:7, pierce:0, hits:new Set(), from:'mob', life:3, magic:m.magic, payload:{} });
    }
  } else {
    // chase / zigzag
    let a = ang;
    if (m.behavior==='zigzag') a += Math.sin(m.wobble)*0.8;
    m.x += Math.cos(a)*spd*dt; m.y += Math.sin(a)*spd*dt;
  }
  // special attacks: high-tier designs unload their signature move on a cooldown
  // (host-side only — guests mirror the mob and receive synced projectiles/effects)
  if (m.special && !m.remote){
    m.spCd -= dt;
    if (m.spCd <= 0 && d < 440){
      m.spCd = m.special.cd * R.f(.9,1.25);
      mobSpecialAttack(m, tgt);
    }
  }
  m.x = clamp(m.x, CV.wall+m.r, CV.w-CV.wall-m.r);
  m.y = clamp(m.y, CV.wall+m.r, CV.h-CV.wall-m.r);
  separateEntity(m);
}

/* movement abilities — host-side ticks: wind-up, burst, haste, cooldowns.
   Guests see the dash itself through position sync plus a one-shot fx. */
function mobMoveTick(m, dt, d, ang){
  if (m.hasteT > 0) m.hasteT -= dt;
  if (!m.moveKit) return;
  m.moveKit.t -= dt;
  if (m.remote || m.dashWind > 0 || m.dashT > 0 || m.moveKit.t > 0) return;
  const def = MOB_MOVE_DEFS[m.moveKit.id];
  if (!def) return;
  const id = m.moveKit.id;
  if (id === 'haste'){
    if (d < 90) return;
    m.hasteT = def.dur;
    m.moveKit.t = def.cd * R.f(.9, 1.2);
    spawnParticles(m.x, m.y, m.color, 8);
    if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'ring', x:Math.round(m.x), y:Math.round(m.y), radius:26, dur:.4, color:m.color } });
  } else if (id === 'sidestep'){
    if (d < 90 || d > 420) return;
    m.dashA = ang + (R.chance(.5) ? 1.57 : -1.57) + R.f(-.3,.3);
    m.dashWind = def.wind; m.dashT = def.dur; m.dashMult = def.mult;
    m.moveKit.t = def.cd * R.f(.9, 1.2);
    spawnParticles(m.x, m.y, m.color, 6);
    if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(m.x), y:Math.round(m.y), radius:22, dur:.3, color:m.color } });
  } else {
    if (d < 120 || d > 480) return;
    m.dashA = ang + R.f(-.08,.08);
    m.dashWind = def.wind; m.dashT = def.dur; m.dashMult = def.mult;
    m.moveKit.t = def.cd * R.f(.9, 1.2);
    spawnParticles(m.x, m.y, m.color, 4);
  }
}
/* special attacks — unlocked by an enemy design's difficulty tier.
   kinds: nova (area blast) · volley (projectile fan) · blink (teleport to you)
          heal (mends nearby allies) · summon (calls lesser kin of its theme) */
function mobSpecialAttack(m, tgt){
  const kind = m.special.kind;
  const dtype = m.magic?'magic':'phys';
  if (kind==='nova'){
    const radius = 130 + (m.tier||1)*3;
    G.effects.push({ type:'nova', x:m.x, y:m.y, radius, t:0, dur:.5, color:m.color });
    spawnParticles(m.x,m.y,m.color,18);
    for (const t of combatTargets()){
      if (dist(m.x,m.y,t.x,t.y) < radius + (t.r||17)){
        if (t.guestId) netSendTo(t.guestId, { t:'dmg', amount:Math.round(m.dmg*1.2), type:dtype });
        else applyPlayerDamage(m.dmg*1.2, dtype, m);
      }
    }
  } else if (kind==='volley'){
    const n = 3 + Math.min(3, Math.floor((m.tier||1)/6));
    for (let i=0;i<n;i++){
      const a = Math.atan2(tgt.y-m.y, tgt.x-m.x) + R.f(-.3,.3);
      G.projectiles.push({ x:m.x, y:m.y, vx:Math.cos(a)*300, vy:Math.sin(a)*300, dmg:m.dmg*.7,
        type:dtype, color:m.projColor||m.color, size:7, pierce:0, hits:new Set(), from:'mob', life:3, magic:m.magic, payload:{} });
    }
  } else if (kind==='blink'){
    spawnParticles(m.x,m.y,m.color,10);
    const a = R.f(0,6.28), rr = 90 + R.f(0,60);
    m.x = clamp(tgt.x + Math.cos(a)*rr, CV.wall+m.r, CV.w-CV.wall-m.r);
    m.y = clamp(tgt.y + Math.sin(a)*rr, CV.wall+m.r, CV.h-CV.wall-m.r);
    spawnParticles(m.x,m.y,m.color,10);
  } else if (kind==='heal'){
    for (const o of G.mobs){
      if (o!==m && dist(m.x,m.y,o.x,o.y) < 220 && o.hp < o.maxHp){
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp*.2);
        addText(o.x,o.y-12,'+','#6fe86f',10);
      }
    }
    m.hp = Math.min(m.maxHp, m.hp + m.maxHp*.1);
    addText(m.x,m.y-12,'+','#6fe86f',10);
  } else if (kind==='summon'){
    if (G.mobs.length >= 14) return;
    const tier = Math.max(1, (m.tier||2)-2);
    const spawns = MOBS.filter(x=>x.theme===m.theme && x.diff===tier && x.role==='swarm');
    const n = R.i(1,2);
    for (let i=0;i<n;i++){
      if (!spawns.length) break;
      const baby = spawnMob(G.room, R.pick(spawns), false);
      baby.x = clamp(m.x+R.f(-50,50), CV.wall+baby.r, CV.w-CV.wall-baby.r);
      baby.y = clamp(m.y+R.f(-50,50), CV.wall+baby.r, CV.h-CV.wall-baby.r);
    }
    addText(m.x,m.y-14,'!!',m.color,12);
  }
}

/* physical separation: every entity has a radius (its size). A mob may never
   overlap another mob or a player — resolve contact by pushing them apart. */
function separateEntity(m){
  for (const o of G.mobs){
    if (o===m) continue;
    const minD = m.r + o.r;
    let dx = m.x-o.x, dy = m.y-o.y;
    let dd = Math.hypot(dx,dy);
    if (dd >= minD) continue;
    if (dd < 0.01){ dx = R.f(-1,1); dy = R.f(-1,1); dd = Math.hypot(dx,dy)||1; }
    const push = minD-dd, nx = dx/dd, ny = dy/dd;
    m.x += nx*push*.5; m.y += ny*push*.5;
    if (!o.remote){ o.x -= nx*push*.5; o.y -= ny*push*.5; }
  }
  // players (host + co-op guests) — the mob is the one that yields
  for (const t of combatTargets()){
    const minD = m.r + (t.r||17);
    let dx = m.x-t.x, dy = m.y-t.y;
    let dd = Math.hypot(dx,dy);
    if (dd >= minD) continue;
    if (dd < 0.01){ dx = 1; dy = 0; dd = 1; }
    const push = minD-dd, nx = dx/dd, ny = dy/dd;
    m.x += nx*push; m.y += ny*push;
  }
}

function bossAI(b, dt, d, ang){
  const p = G.player;
  const hpFrac = b.hp/b.maxHp;
  // summoning reserves refill slowly over the course of the fight
  b.mana = Math.min(b.maxMana, (b.mana||0) + (b.manaRegen||1)*dt);
  b.endurance = Math.min(b.maxEndurance, (b.endurance||0) + (b.endRegen||1.5)*dt);
  const newPhase = hpFrac>.66?1:hpFrac>.33?2:3;
  if (newPhase!==b.phase){
    b.phase=newPhase; banner(b.name+' PHASE '+b.phase); b.patternT = 0;
    // enrage: a weakening champion shortens every cooldown it owns
    for (const s of b.skills||[]) s.t = Math.min(s.t, 1.2);
    for (const mv of b.moves||[]) mv.t = Math.min(mv.t, 1);
    // life-threshold call: crossing into a new phase may raise a small, capped
    // burst of adds — this one is free, but never more than the room allows
    const cap = G.floor===1 ? 2 : 4;
    const n = Math.min(G.floor===1 ? 1 : 2, cap - addsAlive());
    if (n > 0){
      const pool = mobPoolFor(Math.max(10, G.room.depth));
      for (let i=0;i<n;i++){ const am = spawnMob(G.room, MOBS_BY_ID[R.pick(pool)], false); if (am) am.isAdd = true; }
      addText(b.x, b.y-24, '!!', b.color, 14);
    }
  }
  // delayed telegraphed attacks (skyfall, eruptions) land here
  for (const a of [...(b.pending||[])]){
    a.t -= dt;
    if (a.t<=0){ b.pending.splice(b.pending.indexOf(a),1); runBossPending(b, a); }
  }
  bossMovement(b, dt, d, ang);
  // contact damage (all players)
  if (d < b.r + 13 + 2){
    b.touchT = (b.touchT||0) - dt;
    if (b.touchT <= 0){
      b.touchT = .9;
      for (const id in Net.guests){
        const g = Net.guests[id];
        if (!g.dead && dist(b.x,b.y,g.x,g.y) < b.r+13+2) netSendTo(id, { t:'dmg', amount:Math.round(b.dmg), type:'phys' });
      }
      if (dist(b.x,b.y,p.x,p.y) < b.r + p.r + 2) applyPlayerDamage(b.dmg, 'phys', b);
    }
  }
  // archetype kit: every skill and movement spell ticks its own cooldown;
  // weakening phases squeeze those cooldowns (1 / .85 / .7)
  const cdMult = b.phase===1?1:b.phase===2?.85:.7;
  for (const s of b.skills||[]){
    s.t -= dt;
    if (s.t<=0 && bossSkillReady(b, s.id, d, hpFrac)){
      s.t = BOSS_SKILL_DEFS[s.id].cd * cdMult * R.f(.9,1.15);
      bossCastSkill(b, s.id, p, d);
    }
  }
  for (const mv of b.moves||[]){
    mv.t -= dt;
    if (mv.t<=0 && b.dashT<=0){
      mv.t = BOSS_MOVE_DEFS[mv.id].cd * cdMult * R.f(.85,1.2);
      bossUseMove(b, mv.id, p);
    }
  }
}
// movement personality: chasers run you down, nightblades weave, sorcerers
// keep their distance, wardens hold ground and artillery backs away
function bossMovement(b, dt, d, ang){
  if (b.dashT > 0){
    b.dashT -= dt;
    b.x += Math.cos(b.dashA)*b.speed*4.2*dt;
    b.y += Math.sin(b.dashA)*b.speed*4.2*dt;
    if (R.chance(.6)) spawnParticles(b.x, b.y, b.color, 1);
    return;
  }
  const spd = b.speed * (b.statuses.chill>0?.5:1);
  let a = ang;
  if (b.moveStyle==='zigzag') a += Math.sin(b.wobble*1.6)*.7;
  else if (b.moveStyle==='kite'){
    if (d < 200) a += Math.PI;
    else if (d < 300) a += Math.PI/2;
  } else if (b.moveStyle==='orbit'){
    a += d > 240 ? .5 : -.5;
  } else if (b.moveStyle==='still'){
    if (d < 140) a += Math.PI;
    else if (d <= 360) return;
  }
  b.x += Math.cos(a)*spd*dt;
  b.y += Math.sin(a)*spd*dt;
}
function bossUseMove(b, id, p){
  if (id==='dash' || id==='stomp'){
    const away = b.moveStyle==='kite' && dist(b.x,b.y,p.x,p.y) < 260;
    b.dashA = Math.atan2(p.y-b.y, p.x-b.x) + (away ? Math.PI : 0);
    b.dashT = id==='stomp' ? .2 : .3;
    if (id==='stomp') G.shake = Math.max(G.shake||0, 5);
    bossSay(b, '—');
  } else if (id==='blink'){
    spawnParticles(b.x, b.y, b.color, 14);
    const ba = R.f(0, Math.PI*2), bd = 110 + R.f(0,60);
    b.x = clamp(p.x + Math.cos(ba)*bd, CV.wall+b.r, CV.w-CV.wall-b.r);
    b.y = clamp(p.y + Math.sin(ba)*bd, CV.wall+b.r, CV.h-CV.wall-b.r);
    spawnParticles(b.x, b.y, b.color, 14);
    G.effects.push({ type:'ring', x:b.x, y:b.y, radius:b.r+8, t:0, dur:.35, color:b.color });
    bossSay(b, String.fromCharCode(10022));
  }
}
function bossSay(b, txt){ addText(b.x, b.y-b.r-14, txt, b.color, 12); }
function bossSkillReady(b, id, d, hpFrac){
  if (id==='nova' || id==='spikes') return d < 320;
  if (id==='drain') return d < 250;
  if (id==='heal') return hpFrac < 0.8;
  if (id==='summon') return addsAlive() < (G.floor===1?2:4);
  return true;
}
function bossCastSkill(b, id, p, d){
  const col = b.color, dmg = b.dmg;
  bossSay(b, BOSS_SKILL_DEFS[id].name.toUpperCase());
  if (id==='nova'){ bossSlam(b, p); return; }
  if (id==='ring'){
    const n = 10 + G.floor*2 + (b.phase-1)*3;
    for (let i=0;i<n;i++){
      const a = (i/n)*Math.PI*2 + b.wobble*.3;
      G.projectiles.push({ x:b.x, y:b.y, vx:Math.cos(a)*215, vy:Math.sin(a)*215, dmg:dmg*.75, type:'magic', color:col, size:8, pierce:0, hits:new Set(), from:'mob', life:3.2, magic:true, payload:{} });
    }
    G.effects.push({ type:'ring', x:b.x, y:b.y, radius:b.r+14, t:0, dur:.3, color:col });
    return;
  }
  if (id==='fan'){
    const base = Math.atan2(p.y-b.y, p.x-b.x);
    for (let i=-2;i<=2;i++){
      const a = base + i*.19;
      G.projectiles.push({ x:b.x, y:b.y, vx:Math.cos(a)*300, vy:Math.sin(a)*300, dmg:dmg*.7, type:'magic', color:col, size:7, pierce:0, hits:new Set(), from:'mob', life:2.4, magic:true, payload:{} });
    }
    return;
  }
  if (id==='snipe'){
    const base = Math.atan2(p.y-b.y, p.x-b.x);
    G.projectiles.push({ x:b.x, y:b.y, vx:Math.cos(base)*520, vy:Math.sin(base)*520, dmg:dmg*1.5, type:'magic', color:'#fff2c0', size:12, pierce:0, hits:new Set(), from:'mob', life:2, magic:true, payload:{} });
    G.effects.push({ type:'ring', x:b.x, y:b.y, radius:26, t:0, dur:.25, color:'#fff2c0' });
    return;
  }
  if (id==='summon'){
    const cap = G.floor===1 ? 2 : 4;
    const n = Math.min(b.phase, 2, cap - addsAlive());
    const endCost = 16*n, manaCost = 10*n;
    if (n > 0 && G.floor>1 && b.endurance >= endCost && b.mana >= manaCost){
      b.endurance -= endCost; b.mana -= manaCost;
      const pool = mobPoolFor(Math.max(10, G.room.depth));
      for (let i=0;i<n;i++){ const am = spawnMob(G.room, MOBS_BY_ID[R.pick(pool)], false); if (am) am.isAdd = true; }
      banner(b.name+' calls its children');
      addText(b.x, b.y-24, '!!', b.color, 14);
    } else bossCastSkill(b, 'fan', p, d);
    return;
  }
  if (id==='heal'){
    const amt = Math.round(b.maxHp*.06);
    b.hp = Math.min(b.maxHp, b.hp + amt);
    for (const m of G.mobs){ if (!m.isBoss) m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp*.25)); }
    G.effects.push({ type:'nova', x:b.x, y:b.y, radius:120, t:0, dur:.5, color:'#7dff9a' });
    addText(b.x, b.y-b.r-24, '+'+amt, '#7dff9a', 13);
    return;
  }
  if (id==='meteor'){
    let slots = bossHazardSlots(false);
    if (slots <= 0){ bossCastSkill(b, 'fan', p, d); return; }
    for (let i=0;i<2+(b.phase>1?1:0) && slots>0;i++, slots--){
      const sx = p.x + R.f(-130,130), sy = p.y + R.f(-130,130);
      bossTelegraph(b, { type:'strike', x:Math.round(sx), y:Math.round(sy), radius:70, delay:.9, dur:1.3, color:col });
      b.pending.push({ t:.9, kind:'boom', x:sx, y:sy, r:70, dmg:dmg*1.25, type:'magic' });
    }
    return;
  }
  if (id==='spikes'){
    if (bossHazardSlots(true) <= 0){ bossCastSkill(b, 'ring', p, d); return; }
    bossTelegraph(b, { type:'strike', x:Math.round(b.x), y:Math.round(b.y), radius:200, delay:.75, dur:1.15, color:col });
    b.pending.push({ t:.75, kind:'boom', x:b.x, y:b.y, r:200, dmg:dmg*1.2, type:'phys', shake:12 });
    return;
  }
  if (id==='drain'){
    G.effects.push({ type:'chain', pts:[{x:Math.round(b.x),y:Math.round(b.y)},{x:Math.round(p.x),y:Math.round(p.y)}], dur:.4, color:col });
    if (dist(b.x,b.y,p.x,p.y) < 260 + p.r){
      applyPlayerDamage(dmg*1.1, 'magic', b);
      b.hp = Math.min(b.maxHp, b.hp + dmg*.6);
      addText(b.x, b.y-b.r-24, '+'+Math.round(dmg*.6), '#7dff9a', 11);
    }
    for (const id2 in Net.guests){
      const g = Net.guests[id2];
      if (!g.dead && dist(b.x,b.y,g.x,g.y) < 260+17){
        netSendTo(id2, { t:'dmg', amount:Math.round(dmg*1.1), type:'magic' });
        b.hp = Math.min(b.maxHp, b.hp + dmg*.4);
      }
    }
    return;
  }
}
/* boss ground hazards (Skyfall, Ground Eruption) must never flood the arena:
   at most 2 LARGE zones (radius 100+) or 4 small ones may exist at once */
const BOSS_HAZARD_CAP = { big:2, small:4 };
function bossHazardSlots(big){
  let nBig = 0, nSmall = 0;
  for (const e of G.effects){
    if (e.type!=='strike' || !e.fromBoss) continue;
    if ((e.radius||0) >= 100) nBig++; else nSmall++;
  }
  for (const b2 of G.mobs){
    if (!b2.isBoss) continue;
    for (const a of (b2.pending||[])){ if ((a.r||0) >= 100) nBig++; else nSmall++; }
  }
  return big ? Math.max(0, BOSS_HAZARD_CAP.big - nBig) : Math.max(0, BOSS_HAZARD_CAP.small - nSmall);
}
function bossTelegraph(b, e){
  e.fromBoss = true;
  G.effects.push(Object.assign({ t:0 }, e));
  if (Net.mode) netSend({ t:'fx', k:'fx', e:e });
}
function runBossPending(b, a){
  if (a.kind!=='boom') return;
  G.effects.push({ type:'nova', x:a.x, y:a.y, radius:a.r, t:0, dur:.45, color:b.color });
  if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(a.x), y:Math.round(a.y), radius:a.r, dur:.45, color:b.color } });
  const p = G.player;
  if (dist(a.x,a.y,p.x,p.y) < a.r + p.r) applyPlayerDamage(a.dmg, a.type, b);
  for (const id in Net.guests){
    const g = Net.guests[id];
    if (!g.dead && dist(a.x,a.y,g.x,g.y) < a.r + 17) netSendTo(id, { t:'dmg', amount:Math.round(a.dmg), type:a.type });
  }
  if (a.shake) G.shake = Math.max(G.shake||0, a.shake);
}
// how many non-boss mobs are up right now (the boss's add cap reads this)
function addsAlive(){
  return G.mobs.filter(o=>!o.isBoss).length;
}
function bossSlam(b, p){
  G.effects.push({ type:'nova', x:b.x, y:b.y, radius:170, t:0, dur:.5, color:'#ff5030' });
  if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(b.x), y:Math.round(b.y), radius:170, dur:.5, color:'#ff5030' } });
  if (dist(b.x,b.y,p.x,p.y) < 170+p.r) applyPlayerDamage(b.dmg*1.4, 'phys', b);
  for (const id in Net.guests){
    const g = Net.guests[id];
    if (!g.dead && dist(b.x,b.y,g.x,g.y) < 170+13) netSendTo(id, { t:'dmg', amount:Math.round(b.dmg*1.4), type:'phys' });
  }
  G.shake = 10;
}

function updateMinion(mn, dt){
  // find target
  let tgt = null, best = 1e9;
  for (const m of G.mobs){ const d = dist(mn.x,mn.y,m.x,m.y); if (d<best){ best=d; tgt=m; } }
  const atkType = mn.def.attack || 'melee';
  if (tgt){
    const ang = Math.atan2(tgt.y-mn.y, tgt.x-mn.x);
    if (atkType==='ranged' || atkType==='spell'){
      const range = atkType==='spell' ? 340 : 300;
      if (best > 200 && !mn.def.stationary){ mn.x += Math.cos(ang)*mn.speed*dt; mn.y += Math.sin(ang)*mn.speed*dt; }
      mn.atkCd -= dt;
      if (mn.atkCd<=0 && best<range){
        mn.atkCd = mn.atkInt || 1.4;
        if (atkType==='spell'){
          // the minion casts a real spell projectile (with its effects) at the mob
          const sd = SPELLS[mn.def.spell];
          if (sd){
            G.projectiles.push({ x:mn.x, y:mn.y, vx:Math.cos(ang)*(sd.speed||340), vy:Math.sin(ang)*(sd.speed||340),
              dmg:mn.dmg, type:'magic', color:sd.color, size:sd.size||7, pierce:sd.pierce||0,
              hits:new Set(), from:'player', life:2,
              payload:{ burn:sd.burn, chill:sd.chill, dot:sd.dot, dotDur:sd.dotDur, stun:sd.stun, knock:sd.knock, critChance:mn.crit, color:sd.color, ...(mn.fx||{}) } });
            G.effects.push({ type:'cast', x:mn.x, y:mn.y, t:0, dur:.25, color:sd.color });
          }
        } else {
          G.projectiles.push({ x:mn.x,y:mn.y, vx:Math.cos(ang)*320, vy:Math.sin(ang)*320, dmg:mn.dmg, type:'magic', color:mn.color, size:6, pierce:0, hits:new Set(), from:'player', life:2, payload:{ critChance:mn.crit, ...(mn.fx||{}) } });
        }
      }
    } else {
      if (best > mn.r+tgt.r+2 && !mn.def.stationary){ mn.x += Math.cos(ang)*mn.speed*dt; mn.y += Math.sin(ang)*mn.speed*dt; }
      else {
        mn.atkCd -= dt;
        if (mn.atkCd<=0){
          mn.atkCd = mn.atkInt || .8;
          const crit = R.chance(Math.min(.9, (mn.crit||5)/100));
          damageMobFrom(tgt, crit ? mn.dmg*effCritMult(p, statOf(p,'crit')) : mn.dmg, 'phys', mn, Object.assign({}, mn.fx||{}, crit ? { crit:true } : null));
        }
      }
    }
  } else {
    const p = G.player;
    const ang = Math.atan2(p.y-mn.y, p.x-mn.x);
    if (dist(mn.x,mn.y,p.x,p.y) > 60 && !mn.def.stationary){ mn.x += Math.cos(ang)*mn.speed*dt; mn.y += Math.sin(ang)*mn.speed*dt; }
  }
}

/* wall auras: an element-linked zone around every segment — earth/water/time
   chill, fire ignites, death terrifies, void curses, air shoves, life mends
   the caster. Strengths were scaled by the Scale stat at cast time. */
function applyWallAura(w){
  const a = w.aura;
  if (!a) return;
  const p = G.player, zr = w.zoneR||70;
  for (const m of [...G.mobs]){
    let nd = 1e9, np = null;
    for (const pt of w.pts){ const d = dist(pt.x,pt.y,m.x,m.y); if (d < nd){ nd = d; np = pt; } }
    if (!np || nd > zr + m.r) continue;
    const immune = m.immune||[];
    if (a.chill && !immune.includes('chill')) m.statuses.chill = Math.max(m.statuses.chill||0, a.chill);
    if (a.burn && !immune.includes('burn')) addBurn(m, a.burn);
    if (a.fear && !immune.includes('fear')) m.statuses.fear = Math.max(m.statuses.fear||0, a.fear);
    if (a.curse && !immune.includes('fear')) m.statuses.curse = Math.max(m.statuses.curse||0, a.curse);
    if (a.push && nd > 1){
      m.x = clamp(m.x + (m.x-np.x)/nd*a.push, CV.wall+m.r, CV.w-CV.wall-m.r);
      m.y = clamp(m.y + (m.y-np.y)/nd*a.push, CV.wall+m.r, CV.h-CV.wall-m.r);
    }
  }
  if (a.mend){
    for (const pt of w.pts){
      if (dist(pt.x,pt.y,p.x,p.y) <= zr + p.r){ healPlayer(p, p.stats.hp*a.mend); break; }
    }
  }
}
/* ------------------- Spell entities: strikes, walls, orbits, mines -------------------
   These run on BOTH sides (each side damages its own view of the mobs and reports
   hits in co-op), but walls only physically block mobs on the host. */
function cometTick(cl, dt){
  cl.nextComet -= dt;
  if (cl.nextComet > 0) return;
  if (cl.mapRain){ // armageddon: staggered volleys of meteors crashing everywhere on the map
    const volley = Math.min(cl.left, R.i(2, 4));
    for (let i=0;i<volley;i++){
      const ix = R.f(CV.wall+50, CV.w-CV.wall-50), iy = R.f(CV.wall+50, CV.h-CV.wall-50);
      const fallDur = R.f(1.0, 1.4);
      G.effects.push({ type:'comet', x:ix, y:iy, t:-R.f(0,.35), dur:fallDur, color:cl.color, boomR:cl.boomR||100, dmg:cl.dmg, dtype:cl.type, burn:cl.burn, critChance:cl.critChance, critDmgAdd:cl.critDmgAdd });
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'comet', x:Math.round(ix), y:Math.round(iy), dur:fallDur, color:cl.color, boomR:cl.boomR||100, mir:1 } });
    }
    cl.left -= volley;
    // keep the bombardment on schedule: tighten the gaps if the budget risks outliving the duration
    const remainT = Math.max(.3, cl.duration - cl.t);
    cl.nextComet = cl.left > 0 ? clamp(remainT / Math.max(1, Math.ceil(cl.left/3)) * R.f(.7, 1.2), .12, 1.2) : 99;
    return;
  }
  cl.nextComet = R.f(1, 4); // the next comet always falls 1-4s later
  const a = R.f(0, Math.PI*2), d = cl.radius*Math.sqrt(R.f(0,1));
  const ix = cl.x + Math.cos(a)*d, iy = cl.y + Math.sin(a)*d;
  const fallDur = R.f(1.1, 1.5), maxR = cl.radius + d; // the fire spreads exactly to the far edge of the zone
  const zx = cl.x, zy = cl.y, zr = cl.radius;
  G.effects.push({ type:'comet', x:ix, y:iy, t:0, dur:fallDur, color:cl.color, maxR, zx, zy, zr, dmg:cl.dmg, dtype:cl.type, burn:cl.burn, critChance:cl.critChance, critDmgAdd:cl.critDmgAdd });
  if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'comet', x:Math.round(ix), y:Math.round(iy), dur:fallDur, color:cl.color, maxR, zx, zy, zr, mir:1 } });
}
function cometImpact(e){
  if (e.boomR){ // meteor rain: a small explosion where the meteor lands
    G.effects.push({ type:'strikeFlash', x:e.x, y:e.y, radius:e.boomR, t:0, dur:.28, color:e.color });
    spawnParticles(e.x, e.y, e.color, 16);
    G.shake = Math.min(12, G.shake + 2);
    for (const m of [...G.mobs]){
      if (dist(e.x,e.y,m.x,m.y) <= e.boomR + m.r)
        damageMob(m, e.dmg, e.dtype||'fire', { color:e.color, burn:e.burn, critChance:e.critChance, critDmgAdd:e.critDmgAdd });
    }
    if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'strikeFlash', x:Math.round(e.x), y:Math.round(e.y), radius:e.boomR, dur:.28, color:e.color, mir:1 } });
    return;
  }
  G.effects.push({ type:'strikeFlash', x:e.x, y:e.y, radius:70, t:0, dur:.25, color:e.color });
  G.effects.push({ type:'firering', x:e.x, y:e.y, t:0, dur:.65, maxR:e.maxR||380, zx:e.zx, zy:e.zy, zr:e.zr, color:e.color, dmg:e.dmg, dtype:e.dtype||'fire', burn:e.burn, critChance:e.critChance, critDmgAdd:e.critDmgAdd, hit:[] });
  G.shake = Math.min(12, G.shake + 4);
  spawnParticles(e.x, e.y, e.color, 26);
  if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'firering', x:Math.round(e.x), y:Math.round(e.y), dur:.65, maxR:e.maxR||380, zx:e.zx, zy:e.zy, zr:e.zr, color:e.color, mir:1 } });
}
function omegaDetonate(e){
  G.effects.push({ type:'nova', x:e.x, y:e.y, radius:e.radius, t:0, dur:.6, color:e.color });
  G.effects.push({ type:'strikeFlash', x:e.x, y:e.y, radius:130, t:0, dur:.3, color:e.color });
  G.shake = Math.min(12, G.shake + 8);
  spawnParticles(e.x, e.y, e.color, 30);
  for (const m of [...G.mobs]){
    if (dist(e.x,e.y,m.x,m.y) <= e.radius + m.r)
      damageMob(m, e.dmg, e.dtype||'magic', { color:e.color, trueDmg:e.trueDmg, curse:e.curse, fear:e.fear, stun:e.stun, critChance:e.critChance, critDmgAdd:e.critDmgAdd });
  }
  if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(e.x), y:Math.round(e.y), radius:e.radius, dur:.6, color:e.color, mir:1 } });
}
function updateSpellEntities(dt, isHost){
  const p = G.player;
  // godhand: the palm hurts enemies on contact as it sweeps down the arc
  for (const e of G.effects){
    if (e.type!=='hand' || e.mir || !e.dmg) continue;
    const prog = clamp(e.t/e.dur, 0, 1), p2 = prog*prog*(3-2*prog);
    const a = e.ang - e.arc/2 + e.arc*p2;
    const px = e.x + Math.cos(a)*e.reach*.8, py = e.y + Math.sin(a)*e.reach*.8;
    for (const m of G.mobs){
      if (e.hit.includes(m)) continue;
      if (dist(px,py,m.x,m.y) <= e.reach*.45 + m.r){
        e.hit.push(m);
        damageMob(m, e.dmg, e.dtype||'phys', { color:e.color, stun:e.stun, knock:e.knock, critChance:e.critChance, critDmgAdd:e.critDmgAdd });
        G.effects.push({ type:'ring', x:m.x, y:m.y, radius:m.r+12, t:0, dur:.3, color:e.color });
        spawnParticles(m.x, m.y, e.color, 8);
      }
    }
  }
  // the fire ring burns every enemy it touches as it sweeps to the edge of the zone
  for (const e of G.effects){
    if (e.type!=='firering' || e.mir || !e.dmg) continue;
    const rr = 20 + ((e.maxR||380)-20) * clamp(e.t/e.dur, 0, 1);
    for (const m of G.mobs){
      if (e.hit.includes(m)) continue;
      if (e.zr && dist(m.x,m.y,e.zx,e.zy) > e.zr + m.r) continue; // the storm's fire stays inside its zone
      if (dist(e.x,e.y,m.x,m.y) <= rr + 26 + m.r){
        e.hit.push(m);
        damageMob(m, e.dmg, e.dtype||'fire', { color:e.color, burn:e.burn, critChance:e.critChance, critDmgAdd:e.critDmgAdd });
      }
    }
  }
  for (const st of [...G.strikes]){
    st.t += dt;
    if (!st.done && st.t >= st.delay){
      st.done = true;
      G.effects.push({ type:'strikeFlash', x:st.x, y:st.y, radius:st.radius, t:0, dur:.22, color:st.color });
      spawnParticles(st.x, st.y, st.color, 14);
      if (st.shake) G.shake = Math.min(12, G.shake + st.shake);
      if (st.selfHeal) healPlayer(p, st.selfHeal);
      for (const m of [...G.mobs]){
        if (dist(st.x,st.y,m.x,m.y) <= st.radius + m.r)
          damageMob(m, st.dmg, st.type, { color:st.color, burn:st.burn, chill:st.chill, stun:st.stun, fear:st.fear, curse:st.curse, dot:st.dot, dotDur:st.dotDur, leech:st.leech, selfHeal:st.selfHeal, critBonus:st.critBonus, critDmgAdd:st.critDmgAdd, critChance:st.critChance, knock:st.knock });
      }
    }
    if (st.t >= st.delay + .15) G.strikes.splice(G.strikes.indexOf(st),1);
  }
  for (const w of [...G.walls]){
    w.t += dt; w.tickT += dt;
    if (w.tickT >= .8){
      w.tickT = 0;
      for (const m of [...G.mobs]){
        for (const pt of w.pts){
          if (dist(pt.x,pt.y,m.x,m.y) <= 24 + m.r){
            if (w.dmg > 0) damageMob(m, w.dmg, w.type, { color:w.color, burn:w.burn, chill:w.chill, dot:w.dot, dotDur:w.dotDur, critChance:w.critChance, critDmgAdd:w.critDmgAdd });
            break;
          }
        }
      }
      applyWallAura(w);
    }
    if (w.pull){ // wall of souls: drags enemies in and holds them
      for (const m of G.mobs){
        let bd = 1e9, bp = null;
        for (const pt of w.pts){ const d = dist(pt.x,pt.y,m.x,m.y); if (d < bd){ bd = d; bp = pt; } }
        if (bp && bd < 220 && bd > 4){
          const stp = Math.min(w.pull*dt, bd-3);
          m.x = clamp(m.x + (bp.x-m.x)/bd*stp, CV.wall+m.r, CV.w-CV.wall-m.r);
          m.y = clamp(m.y + (bp.y-m.y)/bd*stp, CV.wall+m.r, CV.h-CV.wall-m.r);
        }
      }
    }
    if (isHost && w.block){ // stone wall: mobs cannot pass
      for (const m of G.mobs){
        for (const pt of w.pts){
          const d = dist(pt.x,pt.y,m.x,m.y);
          if (d < 22 + m.r && d > 0.001){
            m.x = pt.x + (m.x-pt.x)/d*(22+m.r);
            m.y = pt.y + (m.y-pt.y)/d*(22+m.r);
          }
        }
      }
    }
    if (w.t >= w.life) G.walls.splice(G.walls.indexOf(w),1);
  }
  for (const o of [...G.orbits]){
    o.t += dt; o.ang += 3.2*dt;
    for (let b=0;b<o.blades;b++){
      const a = o.ang + b*Math.PI*2/o.blades;
      const bx = p.x+Math.cos(a)*o.radius, by = p.y+Math.sin(a)*o.radius;
      for (const m of [...G.mobs]){
        if ((m._orbT||0) > G.time) continue;
        if (dist(bx,by,m.x,m.y) <= 14 + m.r){
          m._orbT = G.time + .5;
          damageMob(m, o.dmg, o.type, { color:o.color, burn:o.burn, chill:o.chill, dot:o.dot, dotDur:o.dotDur, bleed:o.bleed, bleedDur:o.bleedDur, critChance:o.critChance, critDmgAdd:o.critDmgAdd });
        }
      }
    }
    if (o.t >= o.life) G.orbits.splice(G.orbits.indexOf(o),1);
  }
  for (const bs of [...G.blinkstorms]){
    bs.t += dt; bs.tickT += dt;
    if (bs.left > 0 && bs.tickT >= bs.interval){
      bs.tickT = 0; bs.left--;
      const nx = R.f(CV.wall+50, CV.w-CV.wall-50), ny = R.f(CV.wall+50, CV.h-CV.wall-50);
      for (const [fx,fy] of [[p.x,p.y],[nx,ny]]){
        G.effects.push({ type:'nova', x:fx, y:fy, radius:bs.radius, t:0, dur:.4, color:bs.color });
        if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(fx), y:Math.round(fy), radius:bs.radius, dur:.4, color:bs.color } });
        for (const m of [...G.mobs]) if (dist(fx,fy,m.x,m.y) <= bs.radius + m.r)
          damageMob(m, bs.dmg, bs.type, { color:bs.color, burn:bs.burn, chill:bs.chill, stun:bs.stun, critChance:bs.critChance, critDmgAdd:bs.critDmgAdd });
        spawnParticles(fx, fy, bs.color, 12);
      }
      p.x = nx; p.y = ny; p.invulnT = Math.max(p.invulnT, .25);
    }
    if (bs.left <= 0) G.blinkstorms.splice(G.blinkstorms.indexOf(bs),1);
  }
  for (const mi of [...G.mines]){
    mi.t += dt;
    let trigger = mi.t >= mi.life;
    if (mi.t >= mi.arm && !trigger){
      for (const m of G.mobs){ if (dist(mi.x,mi.y,m.x,m.y) <= 34 + m.r){ trigger = true; break; } }
    }
    if (trigger){
      G.effects.push({ type:'nova', x:mi.x, y:mi.y, radius:mi.radius, t:0, dur:.45, color:mi.color });
      spawnParticles(mi.x, mi.y, mi.color, 18);
      if (Net.mode) netSend({ t:'fx', k:'fx', e:{ type:'nova', x:Math.round(mi.x), y:Math.round(mi.y), radius:mi.radius, dur:.45, color:mi.color } });
      for (const m of [...G.mobs]){
        if (dist(mi.x,mi.y,m.x,m.y) <= mi.radius + m.r)
          damageMob(m, mi.dmg, mi.type, { color:mi.color, burn:mi.burn, chill:mi.chill, stun:mi.stun, fear:mi.fear, curse:mi.curse, dot:mi.dot, dotDur:mi.dotDur, knock:30, critChance:mi.critChance, critDmgAdd:mi.critDmgAdd });
      }
      G.mines.splice(G.mines.indexOf(mi),1);
    }
  }
}

/* ------------------- Interactions ------------------- */
function handleInteractions(dt){
  const p = G.player, room = G.room;
  if (room.fountain && !room.fountain.used && dist(p.x,p.y,room.fountain.x,room.fountain.y) < 40){
    room.fountain.used = true;
    p.hp = p.stats.hp; p.mana = p.stats.mana; p.endurance = p.stats.endurance;
    banner('Rest Sanctuary — fully restored');
    sanctuaryCritBlessing(p);
    G.effects.push({ type:'ring', x:p.x, y:p.y, radius:60, t:0, dur:.8, color:'#6fe86f' });
    if (Net.mode==='host') netSend({ t:'fountain' }); // the sanctuary restores the whole party
  }
  if (room.chest && !room.chest.opened && dist(p.x,p.y,room.chest.x,room.chest.y) < 40){
    openChestNow(room);
  }
  // the gate bazaar opens when you step onto its pedestal; a flag left set with
  // no visible bazaar (death / pause edge cases) must not lock the shop forever
  if (room.type===RoomType.GATE && room.gateShop && dist(p.x,p.y,room.gateShop.x,room.gateShop.y) < 60){
    const gsEl = document.getElementById('gate-shop');
    if (G.gateShopOpen && (!gsEl || gsEl.classList.contains('hidden'))) G.gateShopOpen = false;
    if (!G.gateShopOpen) showGateShop();
  }
  if (room.bossChest && !room.bossChest.opened && dist(p.x,p.y,room.bossChest.x,room.bossChest.y) < 44){
    openBossChest(room);
  }
  if (room.shrine && !room.shrine.used && dist(p.x,p.y,room.shrine.x,room.shrine.y) < 44){
    showShrineCards(); // three face-down cards: only blessings, rarity unknown
  }
  // the Devil's wheel: one spin per room — great fortune or a devil's price
  if (room.fortune && !room.fortune.used && dist(p.x,p.y,room.fortune.x,room.fortune.y) < 50 && !G.fortuneOpen){
    room.fortune.used = true;
    showFortuneWheel();
  }
  // portal: never automatic — asks first
  if (room.portal && !room.portal.used && dist(p.x,p.y,room.portal.x,room.portal.y) < 52){
    showPortalPrompt('The Wandering Gate hums with violet light.<br>Step through into the unknown?', ()=>{ usePortalHost(); }, room.portal);
  }
  // boss-floor exit: a giant gate to the next floor, once the boss chest is claimed
  if (room.exitPortal && !room.exitPortal.used && dist(p.x,p.y,room.exitPortal.x,room.exitPortal.y) < 60){
    const nxt = FLOORS[G.floor]; // FLOORS[G.floor] === next floor (1-indexed G.floor)
    showPortalPrompt('A colossal gate churns open onto <b style="color:#7fd4a8">'+(nxt?nxt.name:'deeper dark')+'</b>.<br>Descend?', ()=>{ beginFloorTransition(); }, room.exitPortal);
  }
}

/* host (or solo) steps through the gate — host picks the destination for everyone */
function usePortalHost(){
  const room = G.room;
  if (!room.portal || room.portal.used) return;
  room.portal.used = true;
  const spot = rollPortalTarget();
  netSend({ t:'portalTaken' });   // guests: mark the gate used (they transition via snapshot)
  banner('The gate hurls you across the dungeon…');
  G.effects.push({ type:'ring', x:480, y:320, radius:120, t:0, dur:.7, color:'#7a5ad8' });
  G.shake = 6;
  enterRoomWrap(spot.x, spot.y);
  G.player.x = 480; G.player.y = 320;
  toast('The Wandering Gate — depth '+G.room.depth);
}
function rollPortalTarget(){
  for (let tries=0; tries<40; tries++){
    const ang = R.f(0, Math.PI*2), d = R.i(3,6);
    const x = Math.round(G.room.x + Math.cos(ang)*d), y = Math.round(G.room.y + Math.sin(ang)*d);
    const r = D.rooms[key(x,y)];
    if (!r || !r.visited) return { x, y };   // prefer somewhere unexplored
  }
  return { x: G.room.x + R.i(-6,6), y: G.room.y + R.i(-6,6) };
}

/* ------------------- Obstacles & traps ------------------- */
function resolveRoomCollision(e){
  const room = G.room;
  if (!room) return;
  const dr = roomDressing(room);
  for (const o of dr.obstacles){
    if (o.shape==='circle'){
      const dx = e.x-o.x, dy = e.y-o.y, d = Math.hypot(dx,dy), min = o.r+e.r;
      if (d < min && d > 0.001){ e.x = o.x + dx/d*min; e.y = o.y + dy/d*min; }
    } else {
      const cx = clamp(e.x, o.x-o.w/2, o.x+o.w/2), cy = clamp(e.y, o.y-o.h/2, o.y+o.h/2);
      const dx = e.x-cx, dy = e.y-cy, d = Math.hypot(dx,dy);
      if (d < e.r){
        if (d < 0.001){ // center inside the rect: push out along the nearest edge
          const l = e.x-(o.x-o.w/2), r2 = (o.x+o.w/2)-e.x, tp = e.y-(o.y-o.h/2), bt = (o.y+o.h/2)-e.y;
          const m = Math.min(l,r2,tp,bt);
          if (m===l) e.x = o.x-o.w/2-e.r; else if (m===r2) e.x = o.x+o.w/2+e.r;
          else if (m===tp) e.y = o.y-o.h/2-e.r; else e.y = o.y+o.h/2+e.r;
        } else { e.x = cx + dx/d*e.r; e.y = cy + dy/d*e.r; }
      }
    }
  }
  e.x = clamp(e.x, CV.wall+e.r, CV.w-CV.wall-e.r);
  e.y = clamp(e.y, CV.wall+e.r, CV.h-CV.wall-e.r);
}

function projHitsObstacle(x, y, size){
  const dr = roomDressing(G.room);
  for (const o of dr.obstacles){
    if (o.shape==='circle'){ if (Math.hypot(x-o.x,y-o.y) < o.r+size) return true; }
    else if (x > o.x-o.w/2-size && x < o.x+o.w/2+size && y > o.y-o.h/2-size && y < o.y+o.h/2+size) return true;
  }
  return false;
}

/* host-only: traps hurt the host and every guest (guests see visuals from their own clock) */
function updateTraps(dt){
  // once a room is completed its traps are broken — they never fire again
  if (G.room.state==='cleared' || G.room.clearedOnce) return;
  const p = G.player;
  const dr = roomDressing(G.room);
  for (const t of dr.traps){
    if (t.type==='pool'){
      if (trapHazardDist(t,p.x,p.y) <= 0){
        t.tickT = (t.tickT||0) + dt;
        if (t.tickT >= 0.7){ t.tickT = 0; applyPlayerDamage(40+Math.round(G.room.depth*8), 'phys', null); }
      }
      for (const id in Net.guests){
        const g = Net.guests[id]; if (g.dead) continue;
        if (trapHazardDist(t,g.x,g.y) <= 0){
          t.gTick = (t.gTick||0) + dt;
          if (t.gTick >= 0.7){ t.gTick = 0; netSendTo(id, { t:'dmg', amount:40+Math.round(G.room.depth*8), type:'phys' }); }
        }
      }
      continue;
    }
    const wasActive = t.active;
    t.active = trapActive(t, G.time);
    if (t.active && !wasActive){   // just sprang — one hit per cycle
      if (trapHazardDist(t,p.x,p.y) <= 0){
        if (t.type==='spike'){ applyPlayerDamage(Math.round(150+G.room.depth*25), 'phys', null); G.shake = Math.min(8,G.shake+2); }
        else { applyPlayerDamage(Math.round(140+G.room.depth*25), 'magic', null); p.statuses.burn = { stacks:2, t:3 }; }
      }
      for (const id in Net.guests){
        const g = Net.guests[id]; if (g.dead) continue;
        if (trapHazardDist(t,g.x,g.y) <= 0){
          const amount = t.type==='spike' ? Math.round(150+G.room.depth*25) : Math.round(140+G.room.depth*25);
          netSendTo(id, { t:'dmg', amount, type: t.type==='spike'?'phys':'magic' });
        }
      }
    }
  }
}

/* ------------------- Shrine relics: activatable charms ------------------- */
function canStun(m){ return !(m.immune && m.immune.includes('stun')); }
function titanWallPts(){
  const pts = [];
  for (let y = CV.wall+14; y <= CV.h-CV.wall-14; y += 26) pts.push({ x:480, y });
  return pts;
}
function wallPtsFor(dir){
  if (dir==='h'){ const pts = []; for (let x = CV.wall+14; x <= CV.w-CV.wall-14; x += 26) pts.push({ x, y:320 }); return pts; }
  if (dir==='two'){ const pts = []; for (const wx of [320,640]) for (let y = CV.wall+14; y <= CV.h-CV.wall-14; y += 26) pts.push({ x:wx, y }); return pts; }
  return titanWallPts();
}
const RELIC_MOB_ACTS = ['stunAll','statusAll','dmgAll','storm','execute','knock','novaAround','summon','colossus','wall'];
function relicDmg(){ return Math.round(80 + (G.diffScore||0)*3 + G.player.level*6); }
function relicStatuses(e){
  return { burn:e.burn, chill:e.chill, stun:e.stun, fear:e.fear, curse:e.curse, dot:e.dot, dotDur:e.dotDur, color:e.color||'#ff7031' };
}
/* the dungeon-side truth of a relic — host-authoritative in co-op */
function relicMobEffect(id){
  const rel = RELICS[id];
  if (!rel) return;
  const base = relicDmg();
  for (const e of (Array.isArray(rel.eff)?rel.eff:[rel.eff])) relicApplyEff(e, G.player, base);
}
function relicApplyEff(e, p, base){
  const dmg = Math.round(base*(e.dmgMult||1));
  if (e.act==='stunAll'){
    for (const m of G.mobs){ if (canStun(m)) m.statuses.stun = e.t; }
    G.effects.push({ type:'ring', x:480, y:320, radius:e.ring||460, t:0, dur:1, color:e.color||'#8ad8e8' });
    if (e.txt) addText(480, 250, e.txt, e.color||'#8ad8e8', 16, true);
  } else if (e.act==='statusAll'){
    G.effects.push({ type:'ring', x:480, y:320, radius:e.ring||540, t:0, dur:1, color:e.color||'#8ad8e8' });
    for (const m of G.mobs){
      const immune = m.immune||[];
      if (e.burn && !immune.includes('burn')) addBurn(m, e.burn);
      if (e.chill && !immune.includes('chill')) m.statuses.chill = Math.max(m.statuses.chill||0, e.chill);
      if (e.stun && !immune.includes('stun')) m.statuses.stun = Math.max(m.statuses.stun||0, e.stun);
      if (e.fear && !immune.includes('fear')) m.statuses.fear = Math.max(m.statuses.fear||0, e.fear);
      if (e.curse && !immune.includes('fear')) m.statuses.curse = Math.max(m.statuses.curse||0, e.curse);
      if (e.dot && !immune.includes('dot')) addPoison(m, e.dot, e.dotDur||3);
      m.flash = .12;
    }
  } else if (e.act==='dmgAll'){
    G.effects.push({ type:'nova', x:480, y:320, radius:e.ring||560, t:0, dur:1.1, color:e.color||'#ff7031' });
    if (e.shake) G.shake = e.shake;
    for (const m of [...G.mobs]) damageMob(m, dmg, 'magic', relicStatuses(e));
    if (e.heal) healPlayer(p, p.stats.hp*e.heal);
  } else if (e.act==='storm'){
    for (const m of [...G.mobs]){
      G.effects.push({ type:'nova', x:m.x, y:m.y, radius:34, t:0, dur:.35, color:e.color||'#e8e86a' });
      if (canStun(m)) m.statuses.stun = Math.max(m.statuses.stun||0, .4);
      damageMob(m, dmg, 'magic', { color:e.color||'#e8e86a' });
    }
    G.shake = 6;
  } else if (e.act==='execute'){
    for (const m of [...G.mobs]){
      const d = (!e.belowHalf || m.hp/m.maxHp <= .5) ? Math.max(1, Math.round(m.maxHp*(e.pct||.25))) : dmg;
      G.effects.push({ type:'nova', x:m.x, y:m.y, radius:40, t:0, dur:.4, color:e.color||'#d84aff' });
      damageMob(m, d, 'magic', { color:e.color||'#d84aff' });
    }
    G.shake = 8;
  } else if (e.act==='knock'){
    G.effects.push({ type:'nova', x:p.x, y:p.y, radius:320, t:0, dur:.6, color:e.color||'#9ad8e8' });
    G.shake = 6;
    for (const m of G.mobs){
      const d = dist(p.x,p.y,m.x,m.y) || 1;
      const push = e.dist||150;
      m.x = clamp(m.x + (m.x-p.x)/d*push, CV.wall+m.r, CV.w-CV.wall-m.r);
      m.y = clamp(m.y + (m.y-p.y)/d*push, CV.wall+m.r, CV.h-CV.wall-m.r);
      if (e.dmg) damageMob(m, dmg, 'phys', { color:e.color||'#c88a4a' });
    }
  } else if (e.act==='novaAround'){
    G.effects.push({ type:'nova', x:p.x, y:p.y, radius:e.radius||280, t:0, dur:.6, color:e.color||'#b8e8e8' });
    for (const m of [...G.mobs]) if (dist(p.x,p.y,m.x,m.y) <= (e.radius||280)+m.r) damageMob(m, dmg, 'magic', { color:e.color||'#b8e8e8' });
  } else if (e.act==='summon'){
    const md = MINIONS[e.key];
    if (!md) return;
    for (let i=0;i<(e.n||1);i++){
      const maxHp = Math.round((md.hp*(1+p.level*.08) + statOf(p,'endurance')*8) * (e.hpMult||1));
      G.minions.push({ id:uid(), isMinion:true, def:md, name:md.name,
        x:p.x+R.f(-50,50), y:p.y+R.f(-50,50), hp:maxHp, maxHp,
        dmg:Math.round((md.dmg*(1+p.level*.06) + statOf(p,'force')*1.5) * (e.dmgMult||1)),
        speed:md.speed, r:e.r||md.r, color:e.color||md.color,
        maxLife:e.life, life:e.life, atkInt:md.atkInt||.8, atkCd:0,
        crit:Math.max(5, Math.round(statOf(p,'crit')*.5)), statuses:{} });
    }
    G.effects.push({ type:'ring', x:p.x, y:p.y, radius:90, t:0, dur:.8, color:e.color||'#c9a227' });
    G.shake = 8;
  } else if (e.act==='colossus'){
    const life = R.i(60,180); // the idol stands between 1 and 3 minutes
    const maxHp = Math.round(300 + p.level*40 + (G.diffScore||0)*3);
    G.minions.push({ id:uid(), isMinion:true, def:{ name:'Colossus', hp:1, dmg:1, speed:80, r:34, color:'#a08a68', life, atkInt:1.3 },
      name:'Colossus', x:p.x+R.f(-40,40), y:p.y+R.f(-40,40),
      hp:maxHp, maxHp, dmg:Math.round(50 + p.level*8 + (G.diffScore||0)*.8),
      speed:80, r:34, color:'#a08a68', maxLife:life, life, atkInt:1.3, atkCd:0,
      crit:Math.max(5, Math.round(statOf(p,'crit')*.5)), statuses:{} });
    G.effects.push({ type:'ring', x:p.x, y:p.y, radius:90, t:0, dur:.8, color:'#c9a227' });
    G.shake = 8;
  } else if (e.act==='invuln'){
    p.invulnT = Math.max(p.invulnT||0, e.t);
    G.effects.push({ type:'ring', x:p.x, y:p.y, radius:60, t:0, dur:.7, color:e.color||'#b8a8e8' });
    spawnParticles(p.x, p.y, e.color||'#b8a8e8', 16);
    if (e.txt) addText(p.x, p.y-30, e.txt, e.color||'#b8a8e8', 14, true);
    if (e.heal) healPlayer(p, p.stats.hp*e.heal);
  } else if (e.act==='buff'){
    for (const b of e.buffs) p.buffs[b.b] = { t:b.t, amount:b.a };
    if (e.end) p.endurance = p.stats.endurance;
    G.effects.push({ type:'ring', x:p.x, y:p.y, radius:56, t:0, dur:.7, color:e.color||'#e8c04a' });
    spawnParticles(p.x, p.y, e.color||'#e8c04a', 16);
    if (e.txt) addText(p.x, p.y-30, e.txt, e.color||'#e8c04a', 14, true);
  } else if (e.act==='restore'){
    if (e.hp) p.hp = Math.min(p.stats.hp, p.hp + p.stats.hp*e.hp);
    if (e.mana) p.mana = Math.min(p.stats.mana, p.mana + p.stats.mana*e.mana);
    if (e.end) p.endurance = Math.min(p.stats.endurance, p.endurance + p.stats.endurance*e.end);
    G.effects.push({ type:'ring', x:p.x, y:p.y, radius:66, t:0, dur:.8, color:e.color||'#7fd4a8' });
    spawnParticles(p.x, p.y, e.color||'#7fd4a8', 20);
    if (e.txt) addText(p.x, p.y-30, e.txt, e.color||'#7fd4a8', 14, true);
  } else if (e.act==='wall'){
    G.walls.push({ pts:wallPtsFor(e.dir), t:0, life:e.life||12, tickT:0, dmg:0, type:'stone', color:e.color||'#a08a68', block:!!e.block });
    G.shake = 8;
    G.effects.push({ type:'ring', x:480, y:320, radius:200, t:0, dur:.8, color:e.color||'#a08a68' });
  } else if (e.act==='gold'){
    const g = Math.round((e.base||30) + (G.diffScore||0)*(e.scale||0));
    G.gold += g;
    toast('+'+g+' gold', 'good');
  }
}
/* what the other side sees when a relic goes off */
function relicFxMsg(id, x, y){
  const rel = RELICS[id];
  if (!rel) return null;
  for (const e of (Array.isArray(rel.eff)?rel.eff:[rel.eff])){
    if (e.act==='wall') return { type:'wall', pts:wallPtsFor(e.dir), dur:e.life||12, color:e.color||'#a08a68' };
    if (e.act==='dmgAll') return { type:'nova', x:480, y:320, radius:e.ring||560, dur:1.1, color:e.color||'#ff7031' };
    if (e.act==='storm') return { type:'ring', x:480, y:320, radius:400, dur:.8, color:e.color||'#e8e86a' };
    if (e.act==='knock') return { type:'nova', x:Math.round(x), y:Math.round(y), radius:300, dur:.6, color:e.color||'#9ad8e8' };
    if (e.act==='novaAround') return { type:'nova', x:Math.round(x), y:Math.round(y), radius:e.radius||280, dur:.6, color:e.color||'#b8e8e8' };
    if (e.act==='stunAll') return { type:'ring', x:480, y:320, radius:e.ring||460, dur:1, color:e.color||'#8ad8e8' };
  }
  return { type:'ring', x:Math.round(x), y:Math.round(y), radius:90, dur:.8, color:'#c9a227' };
}
/* guest-side cosmetic echo: the mirrored mobs shake, freeze and flash */
function relicGuestVisual(id, p){
  const rel = RELICS[id];
  if (!rel) return;
  for (const e of (Array.isArray(rel.eff)?rel.eff:[rel.eff])){
    if (e.act==='stunAll'){
      for (const m of G.mobs){ if (canStun(m)) m.statuses.stun = e.t; }
      G.effects.push({ type:'ring', x:480, y:320, radius:e.ring||460, t:0, dur:1, color:e.color||'#8ad8e8' });
    } else if (e.act==='dmgAll'){
      G.effects.push({ type:'nova', x:480, y:320, radius:e.ring||560, t:0, dur:1.1, color:e.color||'#ff7031' });
      for (const m of G.mobs) m.flash = .15;
    } else if (e.act==='storm'){
      for (const m of G.mobs){ G.effects.push({ type:'nova', x:m.x, y:m.y, radius:34, t:0, dur:.35, color:e.color||'#e8e86a' }); m.flash = .15; }
    } else if (e.act==='execute'){
      for (const m of G.mobs){ G.effects.push({ type:'nova', x:m.x, y:m.y, radius:40, t:0, dur:.4, color:e.color||'#d84aff' }); m.flash = .15; }
    } else if (e.act==='knock'){
      G.effects.push({ type:'nova', x:p.x, y:p.y, radius:300, t:0, dur:.6, color:e.color||'#9ad8e8' });
    } else if (e.act==='novaAround'){
      G.effects.push({ type:'nova', x:p.x, y:p.y, radius:e.radius||280, t:0, dur:.6, color:e.color||'#b8e8e8' });
    } else if (e.act==='wall'){
      G.effects.push({ type:'wall', pts:wallPtsFor(e.dir), t:0, dur:e.life||12, color:e.color||'#a08a68' });
    } else {
      G.effects.push({ type:'ring', x:p.x, y:p.y, radius:80, t:0, dur:.8, color:e.color||'#c9a227' });
    }
  }
}
function activateRelic(it){
  const rel = RELICS[it.relic];
  if (!rel) return;
  const p = G.player, id = it.relic;
  const steps = Array.isArray(rel.eff) ? rel.eff : [rel.eff];
  const hasMobSteps = steps.some(e => RELIC_MOB_ACTS.includes(e.act));
  if (Net.mode==='guest'){
    // player-side steps are the guest's own; mob-side steps are the host's truth
    for (const e of steps) if (!RELIC_MOB_ACTS.includes(e.act)) relicApplyEff(e, p, relicDmg());
    if (hasMobSteps){ relicGuestVisual(id, p); netSend({ t:'relic', relic:id }); }
  } else {
    relicMobEffect(id);
    if (Net.mode==='host' && hasMobSteps){
      const e = relicFxMsg(id, p.x, p.y);
      if (e) netSend({ t:'fx', k:'fx', e });
    }
  }
  it.uses--;
  if (it.uses <= 0){
    G.inventory.splice(G.inventory.indexOf(it),1);
    toast(rel.name+' crumbles to dust', 'bad');
  } else {
    toast(rel.name+' — '+it.uses+' use'+(it.uses===1?'':'s')+' left', 'good');
  }
  renderInventory(); refreshBackpackBig();
}

function pickupItem(item){
  if (item.kind==='potion'){ G.potions[item.ptype] = (G.potions[item.ptype]||0)+1; toast('Picked up '+item.name, 'good'); return; }
  if (item.kind==='scroll'){
    // scrolls are never auto-learned: they wait in the backpack until you choose a slot
    G.inventory.push(item);
    toast('Spell Scroll: '+SPELLS[item.spell].name+' — press Tab to study it', 'good');
    return;
  }
  if (item.kind==='item'){
    G.inventory.push(item);
    toast('Picked up '+item.name+' ('+RARITIES[item.rarity].name+')', 'good');
  }
}

function openChestNow(room){
  room.chest.opened = true;
  const lk = statOf(G.player,'luck')||0;
  const n = R.i(2,4);
  for (let i=0;i<n;i++) G.drops.push(makeDrop(room.chest.x, room.chest.y, genItem(rollRarity(0.5 + lk*0.25))));
  G.drops.push(makeDrop(room.chest.x, room.chest.y, genPotion()));
  if (R.chance(.4)) G.drops.push(makeDrop(room.chest.x, room.chest.y, genScroll(lk)));
  const gold = R.i(15,40) * G.diffGoldMult;
  G.gold += gold; addText(room.chest.x, room.chest.y-20, '+'+gold+'g', '#c9a227', 14);
  banner('Treasure! The chest spills its guts.');
  if (R.chance(.25) && !SAVE.hasCompass){ SAVE.hasCompass = true; toast('Found the ANCIENT COMPASS! Your minimap now points to the Heart.', 'good'); }
}

/* the boss's own chest — noticeably better loot for the floor */
function openBossChest(room){
  room.bossChest.opened = true;
  const x = room.bossChest.x, y = room.bossChest.y;
  const lk = statOf(G.player,'luck')||0;
  for (let i=0;i<2;i++) G.drops.push(makeDrop(x, y, genItem(rollRarity(2.5 + lk*0.25))));
  G.drops.push(makeDrop(x, y, genScroll(lk)));
  G.drops.push(makeDrop(x, y, genPotion()));
  G.drops.push(makeDrop(x, y, genPotion()));
  const gold = R.i(200, 400) * G.floor * G.diffGoldMult;
  G.gold += gold; addText(x, y-24, '+'+gold+'g', '#ffd700', 16);
  banner('The boss hoard is yours!');
  if (R.chance(.5) && !SAVE.hasCompass){ SAVE.hasCompass = true; toast('Found the ANCIENT COMPASS! Your minimap now points to the Heart.', 'good'); }
}

function usePotion(type){
  const p = G.player;
  if (!G.potions[type]) { toast('No '+(type==='heal'?'healing':'mana')+' potions', 'bad'); return; }
  G.potions[type]--;
  const healAmt = type==='heal' ? Math.max(520 + p.level*40, Math.round(p.stats.hp*0.25)) : 0;
  const manaAmt = type==='mana' ? Math.max(560, Math.round(p.stats.mana*0.25)) : 0;
  drinkPotionEffect(healAmt, manaAmt, type==='heal'?'#6fe86f':'#46f');
}
/* apply a potion's effect right now (Q/E stored potions and click-to-drink backpack potions) */
function drinkPotionEffect(healAmt, manaAmt, color){
  const p = G.player;
  if (healAmt) healPlayer(p, healAmt);
  if (manaAmt){ p.mana = Math.min(p.stats.mana, p.mana + manaAmt); addText(p.x, p.y-20, '+'+manaAmt+' mana', '#5a8fd8', 12); }
  G.effects.push({ type:'ring', x:p.x, y:p.y, radius:34, t:0, dur:.4, color });
}
