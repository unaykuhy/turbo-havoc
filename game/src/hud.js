// Racing HUD: position, lap, speed, nitro, item, standings, minimap and
// race toasts. DOM for crisp text, one small canvas for the live minimap.
import { ITEMS } from './items.js';
import { formatTime, lapOf, ordinal, LAPS } from './race-manager.js';

export class Hud {
  constructor() {
    this.el = {};
    for (const id of ['hud', 'pos-big', 'lap-big', 'speed-num', 'nitro-fill', 'drift-fill',
      'item-slot', 'item-name', 'standings', 'race-timer', 'toast', 'countdown',
      'wrong-way', 'ability-slot', 'track-name', 'mode-name', 'minimap']) {
      this.el[id] = document.getElementById(id);
    }
    this.mapCtx = this.el.minimap.getContext('2d');
    this.toastTimer = 0;
    this.lastPosition = 0;
  }

  show(trackName, modeName) {
    this.el.hud.classList.remove('hidden');
    this.el['track-name'].textContent = trackName;
    this.el['mode-name'].textContent = modeName;
  }

  hide() { this.el.hud.classList.add('hidden'); }

  toast(text, color = '#ffd23f') {
    this.el.toast.textContent = text;
    this.el.toast.style.color = color;
    this.el.toast.classList.add('show');
    this.toastTimer = 2.4;
  }

  countdown(text) {
    this.el.countdown.textContent = text;
    this.el.countdown.classList.toggle('show', Boolean(text));
  }

  update(player, ordered, track, raceTime, dt) {
    this.el['pos-big'].textContent = ordinal(player.position);
    this.el['pos-big'].dataset.pos = player.position;
    this.el['lap-big'].textContent = `LAP ${lapOf(player)}/${LAPS}`;
    const kmh = Math.round(Math.abs(player.speed) * 3.1);
    this.el['speed-num'].textContent = kmh;
    const nitro = Math.max(0, Math.min(1, player.boostTimer / 2.4));
    this.el['nitro-fill'].style.width = `${nitro * 100}%`;
    const drift = Math.max(0, Math.min(1, player.driftCharge / 1.6));
    this.el['drift-fill'].style.width = `${drift * 100}%`;
    this.el['drift-fill'].style.background = drift > 0.85 ? '#35c8ff' : drift > 0.45 ? '#ffa02e' : '#ffd23f';
    this.el['race-timer'].textContent = formatTime(raceTime);
    if (player.item) {
      const item = ITEMS[player.item];
      this.el['item-slot'].textContent = item.icon;
      this.el['item-slot'].style.background = item.css;
      this.el['item-slot'].classList.add('filled');
      this.el['item-name'].textContent = item.name;
    } else {
      this.el['item-slot'].textContent = '?';
      this.el['item-slot'].style.background = 'rgba(16,20,34,0.72)';
      this.el['item-slot'].classList.remove('filled');
      this.el['item-name'].textContent = 'NO ITEM';
    }
    const ready = player.abilityCd <= 0;
    this.el['ability-slot'].textContent = ready ? `${player.def.ability.toUpperCase()} READY [E]` : `${player.def.ability.toUpperCase()} ${Math.ceil(player.abilityCd)}s`;
    this.el['ability-slot'].classList.toggle('ready', ready);
    this.el['wrong-way'].classList.toggle('show', player.wrongWay > 1.2);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('show');
    }
    if (this.lastPosition && player.position < this.lastPosition && raceTime > 3) {
      this.toast(`${ordinal(player.position)} — NICE MOVE!`, '#2ee6a8');
    }
    this.lastPosition = player.position;
    // Standings tower.
    let html = '';
    for (const racer of ordered) {
      const cls = racer.isPlayer ? 'row me' : 'row';
      const dot = `#${racer.def.body.toString(16).padStart(6, '0')}`;
      html += `<div class="${cls}"><span class="p">${racer.position}</span><span class="dot" style="background:${dot}"></span><span class="n">${racer.def.name}</span><span class="g">${racer.finished ? 'FIN' : `L${lapOf(racer)}`}</span></div>`;
    }
    if (this.el.standings.innerHTML !== html) this.el.standings.innerHTML = html;
    this.drawMinimap(player, ordered, track);
  }

  drawMinimap(player, ordered, track) {
    const ctx = this.mapCtx;
    const w = this.el.minimap.width;
    const h = this.el.minimap.height;
    ctx.clearRect(0, 0, w, h);
    if (!this.mapBounds || this.mapTrack !== track.def.id) {
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      for (const s of track.samples) {
        minX = Math.min(minX, s.pos.x); maxX = Math.max(maxX, s.pos.x);
        minZ = Math.min(minZ, s.pos.z); maxZ = Math.max(maxZ, s.pos.z);
      }
      this.mapBounds = { minX, maxX, minZ, maxZ };
      this.mapTrack = track.def.id;
    }
    const b = this.mapBounds;
    const px = (x) => 12 + ((x - b.minX) / (b.maxX - b.minX)) * (w - 24);
    const pz = (z) => 12 + ((z - b.minZ) / (b.maxZ - b.minZ)) * (h - 24);
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      if (i % 6) return;
      const x = px(s.pos.x);
      const y = pz(s.pos.z);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(24,224,255,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const start = track.samples[0].pos;
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(px(start.x) - 3, pz(start.z) - 3, 6, 6);
    for (const racer of ordered) {
      ctx.beginPath();
      ctx.arc(px(racer.pos.x), pz(racer.pos.z), racer.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = racer.isPlayer ? '#ffffff' : `#${racer.def.body.toString(16).padStart(6, '0')}`;
      ctx.fill();
      ctx.strokeStyle = '#10131f';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}
