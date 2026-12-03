/* ============================================================
   NET — online co-op multiplayer over MQTT (WebSocket relay)
   Host is authoritative: its dungeon and mobs are the truth.
   Guest sends inputs/hits, receives world snapshots.

   Why MQTT instead of WebRTC/PeerJS: WebRTC needs a working TURN
   relay to connect players on different networks, and every free
   public TURN service kept dying (openrelay.metered.ca removed
   from DNS, its replacement rejects the old credentials). An
   outbound wss:// connection to a public broker needs no relay,
   no port forwarding and survives every NAT we can test.
   ============================================================ */
'use strict';

const Net = {
  mode: null,            // null | 'host' | 'guest'
  client: null, code: null, myId: null, remotePlayer: null,
  guests: {},            // host: guestId -> guest view {x,y,aim,walk,hp,level,name,bodyName,dead}
  hostState: null,       // guest: last world snapshot
  shopStock: null,       // guest: mirror of the host's bazaar shelf
  shopReqKey: null,      // guest: room we last asked for bazaar stock in
  lastSent: 0, lastPos: 0,
  // guest watchdog: the state stream itself is the host's heartbeat. If it
  // stalls we freeze the guest's world with a warning instead of letting it
  // silently desync, and we only give up after a long grace - a broker blip
  // or a throttled host tab (mqtt keepalive timers stop ticking in background
  // tabs) must NOT destroy the run, and a hostleft will is usually followed
  // by the host's automatic reconnect a few seconds later.
  lastStateAt: 0,        // guest: when the last host state snapshot arrived
  hostStaleT: 0,         // guest: when the stream was first noticed as stalled
  hostLeftT: 0,          // guest: when the host's last-will message arrived
  guestStale: false,     // guest: true while the local sim is frozen waiting for the host
};

// Public brokers, tried in order; anonymous MQTT over TLS WebSocket.
const NET_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
function netAvailable(){ return typeof mqtt !== 'undefined'; }
function netCode(){ let s=''; for (let i=0;i<5;i++) s += 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[R.i(0,31)]; return s; }
function netTopicBase(code){ return 'idungeon9/' + String(code).toLowerCase(); }
function netRandId(pfx){ return pfx + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

function netConnect(clientId, willTopic, willMsg, onConnected){
  let i = 0;
  const tryNext = ()=>{
    if (i >= NET_BROKERS.length){ onConnected(null, new Error('No relay reachable')); return; }
    const url = NET_BROKERS[i++];
    let client;
    try {
      client = mqtt.connect(url, {
        clientId: clientId + '-' + netRandId(''),
        keepalive: 60,
        reconnectPeriod: 3000,
        connectTimeout: 8000,
        clean: true,
        will: willTopic ? { topic: willTopic, payload: willMsg, qos: 0, retain: false } : undefined,
      });
    } catch(e){ tryNext(); return; }
    let settled = false;
    client.on('connect', ()=>{ if (!settled){ settled = true; onConnected(client); } });
    client.on('error', ()=>{ if (!settled){ settled = true; try{ client.end(true); }catch(e){} tryNext(); } });
  };
  tryNext();
}

function netSend(msg){
  if (Net.mode==='host'){
    const base = netTopicBase(Net.code);
    for (const id in Net.guests){ try{ Net.client.publish(base+'/guest/'+id, JSON.stringify(msg)); }catch(e){} }
  }
  else if (Net.client && Net.mode==='guest'){
    try{ Net.client.publish(netTopicBase(Net.code)+'/host', JSON.stringify(Object.assign({ from: Net.myId }, msg))); }catch(e){}
  }
}
function netSendTo(id, msg){
  if (Net.mode!=='host' || !Net.client) return;
  try{ Net.client.publish(netTopicBase(Net.code)+'/guest/'+id, JSON.stringify(msg)); }catch(e){}
}

/* ------------------- HOST ------------------- */
function netHost(onStatus){
  if (!netAvailable()){ onStatus('Multiplayer needs internet (the relay library failed to load).'); return; }
  if (Net.client){ try{ Net.client.end(true); }catch(e){} Net.client = null; }
  Net.mode = 'host';
  const code = netCode();
  Net.code = code;
  const base = netTopicBase(code);
  onStatus('Creating room…');
  netConnect('idun9-h-'+code.toLowerCase(), base+'/hostleft', JSON.stringify({ t:'hostleft' }), (client)=>{
    if (!client){ Net.mode = null; onStatus('Could not reach any relay server — check your internet.'); return; }
    Net.client = client;
    client.subscribe([base+'/host', base+'/lwt/guest/+']);
    onStatus('ROOM CODE: '+code+' — share it with your friend.');
    client.on('message', (topic, payload)=>{
      let d; try{ d = JSON.parse(new TextDecoder().decode(payload)); }catch(e){ return; }
      if (!d || typeof d !== 'object') return;
      if (topic.indexOf(base+'/lwt/guest/') === 0){
        const id = topic.split('/').pop();
        if (Net.guests[id]){ delete Net.guests[id]; toast('Your friend left the dungeon.'); onStatus('Guest left. Code: '+code); netHostRefreshGuests(); }
        return;
      }
      if (topic === base+'/host') netHostData(d.from, d);
    });
    client.on('close', ()=>{ if (Net.mode==='host') onStatus('Relay connection lost — reconnecting…'); });
    client.on('disconnect', ()=>{ if (Net.mode==='host') onStatus('Relay disconnected (rate limit or broker restart) — reconnecting…'); });
    client.on('error', ()=>{});
  });
}

function netHostData(peerId, d){
  if (!d || typeof d !== 'object') return;
  if (d.t==='ready'){
    if (Net.guests[peerId]){
      Net.guests[peerId].name = d.name||Net.guests[peerId].name;
      Net.guests[peerId].bodyName = d.bodyName||Net.guests[peerId].bodyName;
      Net.guests[peerId].dead = false;
    } else {
      Net.guests[peerId] = Object.assign({ x:540, y:480, aim:0, walk:0, hp:1, maxHp:1, level:1,
        name:d.name||'Ally', bodyName:d.bodyName||'Wretch', dead:false }, d);
      toast('Your friend joined the room.');
    }
    netSendTo(peerId, { t:'ack' });
    netHostRefreshGuests();
  }
  else if (d.t==='left'){ if (Net.guests[peerId]){ delete Net.guests[peerId]; netHostRefreshGuests(); } }
  else if (d.t==='pos'){ const g = Net.guests[peerId]; if (g){ g.x=d.x; g.y=d.y; g.aim=d.aim; g.walk=d.walk; } }
  else if (d.t==='portal'){
    const g = Net.guests[peerId], room = G.room;
    if (g && !g.dead && room && room.portal && !room.portal.used && dist(g.x,g.y,480,320) < 80) usePortalHost();
  }
  else if (d.t==='portalTaken'){ const room = G.room; if (room && room.portal) room.portal.used = true; }
  else if (d.t==='hit'){ const mob = G.mobs.find(m=>m.sid===d.sid); applyRawMobDamage(mob, d.dmg, d.type, peerId); }
  else if (d.t==='move'){ netHostMove(d); }
  else if (d.t==='loot'){
    const dr = G.drops.find(x=>x.id===d.id);
    if (dr && (!dr.owner || dr.owner===peerId)){ G.drops.splice(G.drops.indexOf(dr),1); netSendTo(peerId, {t:'give', item:dr.item}); }
  }
  else if (d.t==='chest'){
    const room = G.room;
    if (room.bossChest && !room.bossChest.opened) openBossChest(room);
    else if (room.chest && !room.chest.opened) openChestNow(room);
  }
  else if (d.t==='exit'){
    // guest stands at the descent gate: host moves the whole party down a floor
    const g = Net.guests[peerId], room = G.room;
    if (g && !g.dead && room && room.exitPortal && !room.exitPortal.used && dist(g.x,g.y,480,160) < 110){
      room.exitPortal.used = true;
      netSend({ t:'floor', floor:G.floor+1 });
      enterFloor(G.floor+1);
    }
  }
  else if (d.t==='dead'){
    const g = Net.guests[peerId];
    if (g) g.dead = true;
    if (G.player && G.player.downed) playerDie(); // both down: the run truly ends
    else toast('Your friend has fallen.');
  }
  else if (d.t==='down'){
    const g = Net.guests[peerId];
    if (g){ g.dead = true; g.reviveT = d.secs||20; }
    if (G.player && G.player.downed) playerDie(); // both down at once: definitive death
    else toast('Your ally has fallen — reviving in '+Math.ceil(d.secs||20)+'s');
  }
  else if (d.t==='revive'){
    const g = Net.guests[peerId];
    if (g){ g.dead = false; g.reviveT = 0; reviveBurst(g.x, g.y, true); }
    toast('Your ally rises again!');
  }
  else if (d.t==='shopBuy'){
    const st = gateShopState();
    const rows = d.cat==='potions' ? st.potions : d.cat==='cards' ? st.cards : st.weapons;
    const o = rows && rows[d.i];
    if (!o || o.bought) netSendTo(peerId, { t:'shopDeny', cat:d.cat, i:d.i }); // someone got there first
    else { o.bought = true; gateBroadcastStock(); }
  }
  else if (d.t==='shopReq'){ gateBroadcastStock(); }
  else if (d.t==='relic'){ relicMobEffect(d.relic); }
  else if (d.t==='shrinePick'){ applyShrineCard(d.card); }
  else if (d.t==='fountain'){
    const p = G.player;
    if (p && p.alive && !p.downed){ p.hp = p.stats.hp; p.mana = p.stats.mana; p.endurance = p.stats.endurance; banner('Rest Sanctuary — fully restored'); sanctuaryCritBlessing(p); }
  }
  else if (d.t==='lvl'){
    if (d.on){
      G.mpLvlPause = true;
      if (G.state==='playing'){ G.state = 'paused'; banner('Your ally is ascending…', 4000); }
    } else {
      G.mpLvlPause = false;
      if (G.state==='paused' && !G.levelupPaused && !G.boonPaused && !G.socketPaused) G.state = 'playing';
    }
  }
  else if (d.t==='fx'){ netFxMirror(d); }
}

function netHostRefreshGuests(){
  const el = document.getElementById('mp-guests');
  if (!el) return;
  const gs = Object.values(Net.guests);
  el.innerHTML = gs.length ? gs.map(g=>`🜁 ${g.bodyName} — ${g.dead?'fallen':'ready'}`).join('<br>') : 'No guest yet.';
  const btn = document.getElementById('mp-start');
  if (btn) btn.style.display = gs.length ? 'inline-block' : 'none';
}

function netHostMove(d){
  const room = G.room;
  if (room.state==='fighting') return;
  // validate the guest is actually standing at that door (guards against desynced guests)
  const near = (v, c, tol) => Math.abs(v-c) < tol;
  const ok =
    (d.dx===1  && d.x > CV.w-CV.wall-40 && near(d.y, CV.h/2, 70)) ||
    (d.dx===-1 && d.x < CV.wall+40      && near(d.y, CV.h/2, 70)) ||
    (d.dy===-1 && d.y < CV.wall+40      && near(d.x, CV.w/2, 70)) ||
    (d.dy===1  && d.y > CV.h-CV.wall-40 && near(d.x, CV.w/2, 70));
  if (!ok) return;
  // doors are keyed N/S/E/W — dirName() returns 'north'/'east'/… which never matches
  const dk = d.dx===0 ? (d.dy<0?'N':'S') : (d.dx<0?'W':'E');
  if (!room.doors[dk]) return;
  enterRoomWrap(room.x+d.dx, room.y+d.dy);
  G.player.x = 480; G.player.y = 320;
}

function netHostTick(){
  const now = performance.now();
  if (now - Net.lastSent < 90) return;
  Net.lastSent = now;
  const room = G.room;
  const msg = {
    t:'state', roomKey:room.key, depth:room.depth, roomType:room.type, doors:room.doors, roomState:room.state, seed:room.seed,
    mobs: G.mobs.map(m=>({ sid:m.sid, x:Math.round(m.x), y:Math.round(m.y), hp:Math.round(m.hp), maxHp:Math.round(m.maxHp),
      r:Math.round(m.r*10)/10,
      def:m.def, elite:!!m.elite, name:m.name, magic:!!m.magic, armor:Math.round(m.armor), marmor:Math.round(m.marmor),
      speed:Math.round(m.speed), dmg:Math.round(m.dmg), xp:m.xpGain, rar:m.rar||0, flash:m.flash>0, boss:!!m.isBoss, sig:m.bossSig||null,
      tier:m.tier||null, theme:m.theme||null, role:m.role||null, sp:m.special?m.special.kind:null,
      mv: m.dashWind>0 ? { w:1, a:Math.round((m.dashA||0)*100)/100 } : (m.dashT>0 ? { a:Math.round((m.dashA||0)*100)/100 } : (m.hasteT>0 ? { h:1 } : null)) })),
    drops: G.drops.map(dr=>({ id:dr.id, x:Math.round(dr.x), y:Math.round(dr.y), kind:dr.item.kind, ptype:dr.item.ptype||null, rar:dr.item.rarity||0, own:dr.owner||null })),
    projs: G.projectiles.filter(pr=>pr.from==='mob').map(pr=>({ x:Math.round(pr.x), y:Math.round(pr.y), color:pr.color, size:pr.size })),
    feats: { chest: room.chest ? { opened:room.chest.opened } : null,
      fountain: room.fountain ? { used:room.fountain.used } : null,
      shrine: room.shrine ? { used:room.shrine.used } : null,
      fortune: room.fortune ? { used:room.fortune.used } : null,
      portal: room.portal ? { used:room.portal.used } : null,
      bossChest: room.bossChest ? { opened:room.bossChest.opened } : null,
      exitPortal: room.exitPortal ? { used:room.exitPortal.used } : null,
      gateShop: room.type===RoomType.GATE && room.gateShop ? {} : null,
      sealed: !!room.sealed },
    floor: G.floor,
    wv: (room.pendingWaves && room.pendingWaves.length) ? { n:room.waveNum||1, t:room.waveTotal||1, s:Math.round((room.nextWaveT||0)*10)/10 } : null,
    fc: G.floorCleared||0, roll: G.floorRoll||0, rv: G.roomsVisited||0, ds: G.diffScore||0,
    players: [{ x:Math.round(G.player.x), y:Math.round(G.player.y), aim:Math.round(G.player.aim*100)/100,
      walk:Math.round((G.player.walk||0)*10)/10, hp:Math.round(G.player.hp), maxHp:Math.round(G.player.stats.hp),
      level:G.player.level, name:G.player.body.archetype.name,
      dead:!!G.player.downed, rev:G.player.downed ? Math.max(0, Math.ceil(G.player.reviveT||0)) : 0 }],
  };
  // explored-map sync for the guest's minimap & room looks — only when something changed
  const mapSig = netHostMapSig();
  if (mapSig !== Net.lastMapSig){
    Net.lastMapSig = mapSig;
    msg.map = Object.values(D.rooms).filter(r=>r.visited).map(r=>({
      k:r.key, x:r.x, y:r.y, type:r.type, doors:r.doors, cleared:!!(r.cleared||r.clearedOnce), seed:r.seed,
    }));
  }
  netSend(msg);
}

function netHostMapSig(){
  let n=0, cl=0;
  for (const k in D.rooms){ const r = D.rooms[k]; if (!r.visited) continue; n++; if (r.cleared||r.clearedOnce) cl++; }
  return n+':'+cl;
}

/* ------------------- GUEST ------------------- */
function netJoin(code, onStatus){
  if (!netAvailable()){ onStatus('Multiplayer needs internet (the relay library failed to load).'); return; }
  code = String(code).trim();
  if (Net.client){ try{ Net.client.end(true); }catch(e){} Net.client = null; }
  Net.mode = 'guest';
  Net.myId = netRandId('g');
  Net.code = code.toUpperCase();
  const base = netTopicBase(code);
  onStatus('Connecting to '+Net.code+'…');
  let joined = false;
  const timeout = setTimeout(()=>{
    if (!joined) onStatus('Could not reach the room after 20s. Check the code, and make sure the host still shows ROOM CODE in their Multiplayer tab.');
  }, 20000);
  netConnect('idun9-g-'+base.replace(/[^a-z0-9]/g,''), base+'/lwt/guest/'+Net.myId, JSON.stringify({ t:'left' }), (client)=>{
    if (!client){ clearTimeout(timeout); onStatus('Could not reach any relay server — check your internet.'); return; }
    Net.client = client;
    client.subscribe([base+'/guest/'+Net.myId, base+'/hostleft']);
    const announce = ()=>{
      const bodyName = (SAVE.bodies.find(b=>b.id===hubSel.bodyId)||{}).archName || 'Wretch';
      try{ client.publish(base+'/host', JSON.stringify({ from: Net.myId, t:'ready', name:'Ally', bodyName: bodyName || 'Wretch' })); }catch(e){}
    };
    announce();
    client.on('connect', announce); // re-announce after a reconnect so the host re-registers us
    client.on('message', (topic, payload)=>{
      let d; try{ d = JSON.parse(new TextDecoder().decode(payload)); }catch(e){ return; }
      if (!d || typeof d !== 'object') return;
      if (topic === base+'/hostleft'){
        clearTimeout(timeout);
        onStatus('Disconnected from host.');
        // the will also fires on every ungraceful broker hiccup - the host's
        // client auto-reconnects within 3s, so hold the run open for a grace
        // window instead of instantly tearing it down
        if (G.state==='playing'){
          if (!Net.hostLeftT) banner('Connection to the host lost \u2014 holding on\u2026', 4000);
          Net.hostLeftT = performance.now();
        } else backToHub();
        return;
      }
      if (topic === base+'/guest/'+Net.myId){
        if (!joined){ joined = true; clearTimeout(timeout); onStatus('Connected! Pick a soul & body in the Descend tab — you wake when the host starts.'); }
        netGuestData(d);
      }
    });
    client.on('reconnect', ()=>{ if (!joined) onStatus('Connecting to '+Net.code+'…'); else onStatus('Relay connection lost — reconnecting…'); });
    client.on('disconnect', ()=>{ onStatus('Relay disconnected (rate limit or broker restart)…'); });
    client.on('error', ()=>{ if (!joined){ clearTimeout(timeout); onStatus('Relay error — check the code and your connection.'); } });
  });
}

function netGuestData(d){
  if (!d || typeof d !== 'object') return;
  if (d.t==='ack') return;
  if (d.t==='state'){
    Net.lastStateAt = performance.now();
    if (Net.hostStaleT || Net.hostLeftT){ Net.hostStaleT = 0; Net.hostLeftT = 0; banner('The host is back!', 2500); }
    Net.hostState = d; G.viewFeats = d.feats;
    const prevP = Net.remotePlayer;
    Net.remotePlayer = (d.players && d.players[0]) || null;
    if (Net.remotePlayer){
      const wasDown = !!(prevP && prevP.dead);
      if (Net.remotePlayer.dead && !wasDown) toast('Your ally has fallen — reviving in '+Math.max(1, Math.ceil(Net.remotePlayer.rev||20))+'s');
      else if (!Net.remotePlayer.dead && wasDown) toast('Your ally rises again!');
    }
    // drops: mirror the host's floor items (renderer reads item.kind/rarity, pickup uses id)
    G.drops = (d.drops||[]).map(dr=>({ id:dr.id, x:dr.x, y:dr.y, t:dr.t||0, own:dr.own||null,
      item:{ kind:dr.kind, ptype:dr.ptype, rarity:dr.rar||0 } }));
    if (d.map) syncGuestMap(d.map);
    if (G.room){
      if (G.netRoomKey !== d.roomKey){
        G.netRoomKey = d.roomKey; G.guestFountainUsed = false; G.guestShrineUsed = false; G.guestFortuneUsed = false;
        Net.shopStock = null; Net.shopReqKey = null;
        G.fxProjectiles = []; G.mobProjs = []; // don't drag the old room's visuals into the new one
        if (G.player){ G.player.x = 480; G.player.y = 320; } // wake at the center of the new room
        toast(ROOM_LABEL[d.roomType] + (d.depth>0 ? ' · depth '+d.depth : ''));
      }
      const parts = String(d.roomKey).split(',');
      // adopt the synced room object so seed/features/minimap highlight match the host
      if (D.rooms[d.roomKey]) G.room = D.rooms[d.roomKey];
      G.room.x = +parts[0]; G.room.y = +parts[1];
      G.room.type = d.roomType; G.room.depth = d.depth;
      G.room.doors = d.doors; G.room.state = d.roomState;
      if (d.seed !== undefined) G.room.seed = d.seed;
      // feature objects so render() draws chest/fountain/shrine/portal like the host sees them
      G.room.chest    = d.feats && d.feats.chest    ? { x:480, y:320, opened:d.feats.chest.opened }   : null;
      G.room.fountain = d.feats && d.feats.fountain ? { x:480, y:320, used:d.feats.fountain.used }    : null;
      G.room.shrine   = d.feats && d.feats.shrine   ? { x:480, y:320, used:d.feats.shrine.used }      : null;
      G.room.fortune  = d.feats && d.feats.fortune  ? { x:480, y:320, used:d.feats.fortune.used }   : null;
      G.room.portal   = d.feats && d.feats.portal   ? { x:480, y:320, used:d.feats.portal.used }      : null;
      G.room.bossChest  = d.feats && d.feats.bossChest  ? { x:480, y:320, opened:d.feats.bossChest.opened } : null;
      G.room.exitPortal = d.feats && d.feats.exitPortal ? { x:480, y:160, used:d.feats.exitPortal.used }    : null;
      G.room.gateShop   = d.feats && d.feats.gateShop   ? { x:480, y:360 } : null;
      G.room.sealed = !!(d.feats && d.feats.sealed);
      if (d.floor !== undefined && d.floor !== G.floor) guestEnterFloor(d.floor);
      if (d.fc !== undefined) G.floorCleared = d.fc;
      if (d.rv !== undefined) G.roomsVisited = d.rv;
      if (d.ds !== undefined) G.diffScore = d.ds;
      if (d.wv !== undefined){
        G.room.waveNum = d.wv ? d.wv.n : (G.room.waveNum||1);
        G.room.waveTotal = d.wv ? d.wv.t : (G.room.waveTotal||1);
        G.room.nextWaveT = d.wv ? d.wv.s : 0;
        G.room.pendingWaves = d.wv ? [{}] : [];
      }
      if (d.roll !== undefined && G.floorRoll !== d.roll){ G.floorRoll = d.roll; toast('🎲 The dice decree: '+d.roll+' rooms before the boss'); }
    }
  }
  else if (d.t==='start'){ guestStartRun(); }
  else if (d.t==='floor'){ guestEnterFloor(d.floor); }
  else if (d.t==='dmg'){ applyPlayerDamage(d.amount, d.type, null); }
  else if (d.t==='give'){ pickupItem(d.item); renderInventory(); }
  else if (d.t==='kill'){ gainXp(G.player, d.xp); G.gold += d.gold; }
  else if (d.t==='bossdead'){ showBoonChoice(); }
  else if (d.t==='eliteboon'){ showBoonChoice('elite'); }
  else if (d.t==='roll'){ G.floorRoll = d.n; if (d.b && FLOOR_BOSSES[d.b]) G.boss = FLOOR_BOSSES[d.b]; toast('🎲 The dice decree: '+d.n+' rooms before '+(G.boss?G.boss.name:'the boss')); }
  else if (d.t==='victory'){ guestVictory(); }
  else if (d.t==='up'){ toast('Your ally rises again!'); }
  else if (d.t==='down'){ banner('Your ally has fallen — reviving in '+Math.ceil(d.secs||20)+'s', 4000); }
  else if (d.t==='lvl'){
    if (d.on){
      G.mpLvlPause = true;
      if (G.state==='playing'){ G.state = 'paused'; banner('Your ally is ascending…', 4000); }
    } else {
      G.mpLvlPause = false;
      if (G.state==='paused' && !G.levelupPaused && !G.boonPaused && !G.socketPaused) G.state = 'playing';
    }
  }
  else if (d.t==='shop'){
    if (d.stock && Net.shopStock) d.stock.category = Net.shopStock.category; // stay on the counter we were browsing
    Net.shopStock = d.stock || null;
    if (G.gateShopOpen && G.gateShopRender) G.gateShopRender();
  }
  else if (d.t==='shopDeny'){
    const st = Net.shopStock, o = st && st[d.cat] && st[d.cat][d.i];
    if (o && o.bought){
      o.bought = false;
      G.gold += o.cost;
      revokeShopSlot(d.cat, o);
      renderInventory();
      toast('The merchant already sold that — refunded '+o.cost+'g', 'bad');
      if (G.gateShopOpen && G.gateShopRender) G.gateShopRender();
    }
  }
  else if (d.t==='shrine'){ applyShrineCard(d.card); }
  else if (d.t==='fountain'){
    const p = G.player;
    if (p && p.alive && !p.downed){ p.hp = p.stats.hp; p.mana = p.stats.mana; p.endurance = p.stats.endurance; banner('Rest Sanctuary — fully restored'); sanctuaryCritBlessing(p); }
  }
  else if (d.t==='fx'){ netFxMirror(d); }
  else if (d.t==='dead'){
    if (G.state==='playing'){
      G.state = 'over';
      showEndScreen('death', 'THE HOST HAS FALLEN', d.reason || 'The run is over.\n\nYour body retreats to the surface… alive, this time.');
    }
  }
}

/* guest descends to a new floor: wipe the local view, the snapshots rebuild it */
function guestEnterFloor(n){
  G.floor = n;
  D.rooms = {};
  G.netRoomKey = null;
  G.guestFountainUsed = false;
  G.guestShrineUsed = false;
  Net.shopStock = null; Net.shopReqKey = null;
  G.viewFeats = null;
  G.mobs=[]; G.projectiles=[]; G.fxProjectiles=[]; G.clouds=[]; G.effects=[]; G.texts=[]; G.particles=[]; G.drops=[]; G.decals=[];
  G.strikes=[]; G.walls=[]; G.orbits=[]; G.mines=[]; G.antimats=[]; // minions survive the descent if still alive
  closeInspect(); closePortalPrompt();
  G.room = { key:'0,0', x:0, y:0, depth:0, type:'start',
    doors:{N:true,S:true,E:true,W:true}, state:'idle', visited:true, cleared:true, seed:R.f(0,1) };
  if (G.player){ G.player.x = 480; G.player.y = 480; }
  banner('FLOOR '+n+' — '+FLOORS[n-1].name);
  toast(FLOORS[n-1].name+'. '+(G.boss?G.boss.name:'Its champion')+' waits at the heart.');
}

function guestStartRun(){
  const soul = SAVE.souls.find(s=>s.id===hubSel.soulId);
  const body = SAVE.bodies.find(b=>b.id===hubSel.bodyId && !b.dead);
  if (!soul || !body){ toast('Pick a soul & body in the Descend tab, then ask the host to restart.', 'bad'); netSend({t:'notready'}); return; }
  startRun(soul, body);
  netSend({ t:'ready', name:'Ally', bodyName: body.archetype.name }); // refresh host's view of our look
}

/* ------------------- Guest map & spell-visual sync ------------------- */
function syncGuestMap(list){
  for (const r of list){
    if (D.rooms[r.k]) continue;
    D.rooms[r.k] = { key:r.k, x:r.x, y:r.y, type:r.type, doors:r.doors,
      visited:true, cleared:r.cleared, clearedOnce:r.cleared, state:'cleared',
      seed:r.seed, mobs:[], hint:null };
  }
}

// The other player's spells are visuals only — damage always comes from the
// caster's own hit messages, so mirrors must never deal damage.
function netFxMirror(d){
  if (d.k==='proj' && G.fxProjectiles){
    G.fxProjectiles.push({ x:d.x, y:d.y, vx:d.vx, vy:d.vy, color:d.color, size:d.size, life:d.life||2, spear:!!d.spear, antimat:!!d.antimat });
  }
  else if (d.k==='cloud'){
    G.clouds.push({ x:d.x, y:d.y, radius:d.radius, duration:d.duration, t:-(d.delay||0),
      tickT:0, ticks:1, dmg:0, type:'none', color:d.color, dot:0, dotDur:0, ticked:0, comet:!!d.comet, mapRain:!!d.mapRain, mirror:true });
  }
  else if (d.k==='fx' && d.e){
    G.effects.push(Object.assign({ t:0 }, d.e));
  }
}

function updateFxProjectiles(dt){
  for (const pr of [...G.fxProjectiles]){
    pr.life -= dt;
    pr.x += pr.vx*dt; pr.y += pr.vy*dt;
    if (pr.life<=0 || pr.x<CV.wall || pr.x>CV.w-CV.wall || pr.y<CV.wall || pr.y>CV.h-CV.wall){
      G.fxProjectiles.splice(G.fxProjectiles.indexOf(pr),1);
    }
  }
}
function guestVictory(){
  if (G.state!=='playing') return;
  G.state = 'over';
  const el = document.getElementById('endscreen');
  el.innerHTML = `<h1 class="victory">THE HEART IS SHATTERED</h1>
    <div class="sub">Together, you did what no soul could do alone.</div>
    <button id="btn-gv">Return to the surface</button>`;
  el.classList.remove('hidden');
  document.getElementById('btn-gv').onclick = backToHub;
}

/* ------------------- Guest world simulation ------------------- */
function syncRemoteMobs(list){
  const seen = {};
  for (const s of list){
    let m = G.mobs.find(x=>x.sid===s.sid);
    if (!m){
      const bd = FLOOR_BOSSES[s.def] || MOBS_BY_ID[s.def];
      m = { sid:s.sid, def:s.def, name:s.name, elite:s.elite, magic:s.magic, remote:true, rar:s.rar||0,
        isBoss:!!s.boss, bossSig:s.sig||null,
        x:s.x, y:s.y, tx:s.x, ty:s.y, r:s.r || (bd?bd.r*(s.boss?1:((s.elite?1.25:1)*(1+(s.rar||0)*0.04))):12),
        hp:s.hp, maxHp:s.maxHp, armor:s.armor||0, marmor:s.marmor||0, speed:s.speed||100, dmg:s.dmg||5,
        xpGain:s.xp||5, goldBase:[0,0], color:bd?bd.color:'#888',
        tier:s.tier||null, theme:s.theme||null, role:s.role||null,
        special:s.sp?{kind:s.sp, cd:0}:null,
        behavior:(bd && bd.behavior)||'remote', statuses:{}, flash:s.flash?.12:0, wobble:R.f(0,6) };
      G.mobs.push(m);
    }
    m.tx = s.x; m.ty = s.y; m.hp = s.hp; m.maxHp = s.maxHp; m.rar = s.rar||0;
    if (s.r) m.r = s.r;
    if (s.mv){ m.dashWind = s.mv.w ? .15 : 0; m.dashT = s.mv.w ? 0 : .2; m.dashA = s.mv.a||m.dashA||0; m.hasteT = s.mv.h ? .3 : 0; }
    else { m.dashWind = 0; m.dashT = 0; m.hasteT = 0; }
    if (s.flash) m.flash = .12;
    seen[s.sid] = true;
  }
  for (let i=G.mobs.length-1; i>=0; i--){
    if (!seen[G.mobs[i].sid]){
      spawnParticles(G.mobs[i].x, G.mobs[i].y, G.mobs[i].color, 12);
      G.mobs.splice(i,1);
    }
  }
}

function updateCombatGuest(dt){
  const p = G.player;
  tickDowned(dt);
  p.atkCd = Math.max(0, p.atkCd-dt);
  p.invulnT = Math.max(0, p.invulnT-dt);
  for (const a of p.actions) a.cd = Math.max(0, a.cd-dt);
  for (const k of Object.keys(p.buffs)){ p.buffs[k].t -= dt; if (p.buffs[k].t<=0) delete p.buffs[k]; }
  for (const k of ['chill','fear','stun']) p.statuses[k] = Math.max(0, (p.statuses[k]||0)-dt);
  if (p.statuses.hot){ p.statuses.hot.t -= dt; healPlayer(p, p.statuses.hot.hps*dt); if (p.statuses.hot.t<=0) delete p.statuses.hot; }
  // regen — only while facing enemies: a cleared room regenerates nothing
  if (G.room.state==='fighting'){
    let mreg = statOf(p,'manaRegen'); if (hasPow(p,'arcane_mind')) mreg *= 1.5;
    p.mana = Math.min(p.stats.mana, p.mana + mreg*dt);
    p.hp = Math.min(p.stats.hp, p.hp + statOf(p,'healthRegen')*dt);
    p.endurance = Math.min(p.stats.endurance, p.endurance + statOf(p,'enduranceRegen')*dt);
  }
  // movement
  let mx = (G.keys.d||G.keys.arrowright?1:0) - (G.keys.a||G.keys.arrowleft?1:0);
  let my = (G.keys.s||G.keys.arrowdown?1:0) - (G.keys.w||G.keys.arrowup?1:0);
  if (p.statuses.stun>0 || p.downed){ mx=0; my=0; }
  const len = Math.hypot(mx,my)||1;
  let spd = effMoveSpeed(p);
  if (G.keys.shift && p.endurance>1 && (mx||my)){ spd *= 1.55; p.endurance = Math.max(0, p.endurance - 18*dt); }
  p.x = clamp(p.x + mx/len*spd*dt, CV.wall+p.r, CV.w-CV.wall-p.r);
  p.y = clamp(p.y + my/len*spd*dt, CV.wall+p.r, CV.h-CV.wall-p.r);
  resolveRoomCollision(p); // obstacles from the shared seed block the guest too
  if (mx||my){
    p.walk = (p.walk||0) + dt*12;
    if (R.chance(.25)) G.particles.push({ x:p.x+R.f(-4,4), y:p.y+p.r*.7, vx:R.f(-8,8), vy:R.f(-18,-6), t:0, dur:R.f(.3,.6), color:'#6a5f80', size:R.f(2,3.5), soft:true, drag:.93 });
  }
  p.aim = Math.atan2(G.mouse.worldY - p.y, G.mouse.worldX - p.x);
  // mobs: pull the host's snapshot into our world, then interpolate toward host positions
  if (Net.hostState) syncRemoteMobs(Net.hostState.mobs || []);
  G.mobProjs = (Net.hostState && Net.hostState.projs) ? Net.hostState.projs : []; // enemy projectiles are host-side visuals only
  for (const m of G.mobs){
    m.x += (m.tx-m.x)*Math.min(1, dt*10);
    m.y += (m.ty-m.y)*Math.min(1, dt*10);
    m.wobble += dt*6;
    m.flash = Math.max(0, (m.flash||0)-dt);
  }
  // own projectiles
  for (const pr of [...G.projectiles]){
    pr.life -= dt;
    pr.x += pr.vx*dt; pr.y += pr.vy*dt;
    if (pr.trail && R.chance(.5)) spawnParticles(pr.x, pr.y, pr.color, 1);
    if (pr.life<=0 || projHitsObstacle(pr.x,pr.y,pr.size) || pr.x<CV.wall||pr.x>CV.w-CV.wall||pr.y<CV.wall||pr.y>CV.h-CV.wall){ G.projectiles.splice(G.projectiles.indexOf(pr),1); continue; }
    for (const m of G.mobs){
      if (pr.hits.has(m)) continue;
      if (dist(pr.x,pr.y,m.x,m.y) < m.r + pr.size){
        damageMob(m, pr.dmg, pr.type, { ...pr.payload, color:pr.color });
        pr.hits.add(m);
        if (pr.pierce>0) pr.pierce--; else G.projectiles.splice(G.projectiles.indexOf(pr),1);
        break;
      }
    }
  }
  // clouds
  for (const cl of [...G.clouds]){
    cl.t += dt;
    if (cl.t < 0) continue;
    cl.tickT += dt;
    if (cl.comet && !cl.mirror) cometTick(cl, dt);
    const tickEvery = cl.duration/cl.ticks;
    if (!cl.comet && cl.tickT >= tickEvery && cl.ticked < cl.ticks && !cl.mirror){
      cl.tickT = 0; cl.ticked++;
      if (cl.boom){ G.shake = Math.min(12, G.shake + cl.boom); G.effects.push({ type:'nova', x:cl.x, y:cl.y, radius:cl.radius, t:0, dur:.5, color:cl.color }); spawnParticles(cl.x, cl.y, cl.color, 24); }
      if (cl.healCloud){
        if (dist(cl.x,cl.y,p.x,p.y) <= cl.radius + p.r) healPlayer(p, cl.heal);
      } else for (const m of [...G.mobs]){
        if (dist(cl.x,cl.y,m.x,m.y) <= cl.radius + m.r) damageMob(m, cl.dmg, cl.type, { color:cl.color, dot:cl.dot, dotDur:cl.dotDur });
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
  // spell entities (strikes, walls, orbits, mines) & minions — the guest's own casts live here too
  updateSpellEntities(dt, false);
  for (const mn of [...G.minions]){
    mn.life -= dt;
    if (mn.life<=0){ spawnParticles(mn.x,mn.y,mn.color,8); G.minions.splice(G.minions.indexOf(mn),1); continue; }
    updateMinion(mn, dt);
  }
  // fx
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
  G.shake = Math.max(0, G.shake - 30*dt); // host-only path never ran this decay, so shake piled up forever
  updateFxProjectiles(dt);
  // loot & interactions
  for (const dr of [...G.drops]){
    dr.t += dt;
    if (dr.own && dr.own!==Net.myId) continue; // another player's drop
    if (!dr.lootSent && dist(dr.x,dr.y,p.x,p.y) < p.r+14){
      dr.lootSent = true;
      netSend({ t:'loot', id:dr.id });
    }
  }
  if (G.viewFeats){
    if (G.viewFeats.fountain && !G.viewFeats.fountain.used && !G.guestFountainUsed && dist(p.x,p.y,480,320) < 40){
      G.guestFountainUsed = true;
      p.hp = p.stats.hp; p.mana = p.stats.mana; p.endurance = p.stats.endurance;
      banner('Rest Sanctuary — fully restored');
      sanctuaryCritBlessing(p);
      netSend({ t:'fountain' }); // the sanctuary restores the whole party
    }
    if (G.viewFeats.chest && !G.viewFeats.chest.opened && dist(p.x,p.y,480,320) < 40) netSend({ t:'chest' });
    if (G.viewFeats.bossChest && !G.viewFeats.bossChest.opened && dist(p.x,p.y,480,320) < 44) netSend({ t:'chest' });
    // gate bazaar: each player browses with their own gold (pedestal sits at 480,360)
    if (G.viewFeats.gateShop && dist(p.x,p.y,480,360) < 60){
      const gsEl = document.getElementById('gate-shop');
      if (G.gateShopOpen && (!gsEl || gsEl.classList.contains('hidden'))) G.gateShopOpen = false;
      if (!G.gateShopOpen) showGateShop();
    }
    const room = G.room;
    // shrine: each player draws their own three cards
    if (G.viewFeats.shrine && !G.viewFeats.shrine.used && !G.guestShrineUsed && dist(p.x,p.y,480,320) < 44){
      showShrineCards(true);
    }
    // the Devil's wheel: each player may spin once (their own fortune)
    if (G.viewFeats.fortune && !G.viewFeats.fortune.used && !G.guestFortuneUsed && dist(p.x,p.y,480,320) < 50){
      G.guestFortuneUsed = true;
      showFortuneWheel();
    }
    if (room && room.portal && !room.portal.used && dist(p.x,p.y,room.portal.x,room.portal.y) < 52 && !G.portalPromptOpen){
      showPortalPrompt('The Wandering Gate hums with violet light.<br>Step through into the unknown?', ()=>{
        netSend({ t:'portal' });
        room.portal.used = true; // optimistic; host snapshot keeps it in sync
      }, room.portal);
    }
    if (room && room.exitPortal && !room.exitPortal.used && dist(p.x,p.y,room.exitPortal.x,room.exitPortal.y) < 60 && !G.portalPromptOpen){
      const nxt = FLOORS[G.floor]; // next floor (G.floor is 1-indexed)
      showPortalPrompt('A colossal gate churns open onto <b style="color:#7fd4a8">'+(nxt?nxt.name:'deeper dark')+'</b>.<br>Descend?', ()=>{
        beginFloorTransition(); // guest path sends {t:'exit'}; host moves everyone
      }, room.exitPortal);
    }
  }
  // send position
  const now = performance.now();
  if (now - Net.lastPos > 90){
    Net.lastPos = now;
    netSend({ t:'pos', x:Math.round(p.x), y:Math.round(p.y), aim:Math.round(p.aim*100)/100, walk:Math.round((p.walk||0)*10)/10 });
  }
}

/* guest heartbeat: freezes the local sim when the host's state stream stalls,
   resumes automatically when it flows again, and only ends the run when the
   stall (or the host's last will) outlasts the grace window */
function netGuestWatchdog(){
  const now = performance.now();
  if (Net.hostLeftT && now - Net.hostLeftT > 15000){
    backToHub(); toast('The host has left the dungeon.', 'bad');
    return;
  }
  if (!Net.lastStateAt) return;
  if (!Net.hostStaleT && now - Net.lastStateAt > 3000){
    Net.hostStaleT = now;
    banner('The host is not responding \u2014 waiting\u2026', 4000);
  }
  if (Net.hostStaleT && now - Net.lastStateAt > 30000){
    backToHub(); toast('Lost the host \u2014 the run ends here.', 'bad');
    return;
  }
  Net.guestStale = !!(Net.hostStaleT || Net.hostLeftT);
}

function guestCheckTransitions(){
  const p = G.player, room = G.room;
  if (room.state==='fighting') return;
  const now = performance.now();
  if (now - (Net.lastMove||0) < 250) return; // never spam the relay with door requests
  const gap = 55;
  const go = (dx,dy, nx,ny)=>{
    Net.lastMove = now;
    netSend({ t:'move', dx, dy, x:Math.round(p.x), y:Math.round(p.y) });
    p.x = nx; p.y = ny;
  };
  // the edge trigger scales with the body's radius (matches checkTransitions)
  const edge = (p.r||17) + 2;
  if (room.doors.E && p.x > CV.w-CV.wall-edge && Math.abs(p.y-CV.h/2)<gap) go(1,0, CV.wall+26, CV.h/2);
  else if (room.doors.W && p.x < CV.wall+edge && Math.abs(p.y-CV.h/2)<gap) go(-1,0, CV.w-CV.wall-26, CV.h/2);
  else if (room.doors.N && p.y < CV.wall+edge && Math.abs(p.x-CV.w/2)<gap) go(0,-1, CV.w/2, CV.h-CV.wall-26);
  else if (room.doors.S && p.y > CV.h-CV.wall-edge && Math.abs(p.x-CV.w/2)<gap) go(0,1, CV.w/2, CV.wall+26);
}
