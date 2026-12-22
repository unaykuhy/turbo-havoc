// Kart garage panel: roster cards, stat bars and ability text. The 3D kart
// itself rotates in the main scene behind this panel.
import { KARTS } from './kart-roster.js';

export class Garage {
  constructor(onSelect) {
    this.onSelect = onSelect;
    this.selected = 0;
    this.cardsEl = document.getElementById('kart-cards');
    this.detailEl = document.getElementById('kart-detail');
    this.buildCards();
  }

  buildCards() {
    this.cardsEl.innerHTML = '';
    KARTS.forEach((def, i) => {
      const card = document.createElement('button');
      card.className = 'kart-card';
      card.type = 'button';
      const paintCss = `#${def.body.toString(16).padStart(6, '0')}`;
      const accentCss = `#${def.accent.toString(16).padStart(6, '0')}`;
      card.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg, ${paintCss} 55%, ${accentCss} 55%)"></span>
        <span class="kart-card-name">${def.name}</span>
        <span class="kart-card-role">${def.role}</span>`;
      card.addEventListener('click', () => this.select(i, true));
      this.cardsEl.appendChild(card);
    });
  }

  select(index, notify = false) {
    this.selected = ((index % KARTS.length) + KARTS.length) % KARTS.length;
    const def = KARTS[this.selected];
    [...this.cardsEl.children].forEach((card, i) => card.classList.toggle('active', i === this.selected));
    const bar = (label, value) => `
      <div class="stat"><span>${label}</span>
      <div class="bar"><i style="width:${value * 10}%"></i></div><b>${value}</b></div>`;
    this.detailEl.innerHTML = `
      <div class="kart-title">${def.name}</div>
      <div class="kart-role">${def.role} · Driver ${def.driver}</div>
      ${bar('SPEED', def.stats.speed)}
      ${bar('ACCEL', def.stats.accel)}
      ${bar('HANDLING', def.stats.handling)}
      ${bar('DRIFT', def.stats.drift)}
      <div class="ability"><b>${def.ability}</b><span>${def.abilityText}</span></div>`;
    if (notify) this.onSelect(def, this.selected);
  }

  move(delta) { this.select(this.selected + delta, true); }
}
