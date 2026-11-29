import * as THREE from 'three';

const _v = new THREE.Vector3();
const C = 2 * Math.PI * 17; // charge ring circumference

/** Heads-up display: covenant meter, objective list, crosshair + charge ring, popups. */
export class Hud {
  constructor() {
    const root = document.createElement('div');
    root.className = 'hud';
    root.innerHTML = `
      <div class="meter">
        <div class="meter-label"><span class="meter-ico">🤝</span><span class="meter-name">Covenant</span></div>
        <div class="meter-bar"><div class="meter-fill"></div><div class="meter-shine"></div></div>
        <div class="meter-val">0</div>
      </div>
      <div class="objective"><div class="obj-title"></div><ul class="obj-list"></ul></div>
      <div class="crosshair">
        <svg viewBox="0 0 44 44" width="44" height="44">
          <circle class="ring-bg" cx="22" cy="22" r="17" />
          <circle class="ring" cx="22" cy="22" r="17" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 22 22)" />
        </svg>
        <div class="dot"></div>
        <div class="hitmark">✕</div>
      </div>
      <div class="popups"></div>
      <div class="toast"></div>
      <div class="weapon"></div>
      <div class="stats"></div>
      <div class="fps"></div>`;
    document.body.append(root);
    this.root = root;
    const q = (s) => root.querySelector(s);
    this.el = {
      fill: q('.meter-fill'), val: q('.meter-val'), name: q('.meter-name'), meter: q('.meter'),
      objTitle: q('.obj-title'), objList: q('.obj-list'), objective: q('.objective'),
      cross: q('.crosshair'), ring: q('.ring'), hit: q('.hitmark'),
      popups: q('.popups'), toast: q('.toast'), weapon: q('.weapon'), stats: q('.stats'), fps: q('.fps'),
    };
    this.meter = 0;
    this._shown = 0;
    this.el.objective.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.el.objective.classList.toggle('open'); });
  }
  show(on = true) { this.root.style.display = on ? '' : 'none'; }

  /** value 0..100 */
  setMeter(value, label) {
    this.meter = Math.max(0, Math.min(100, value));
    if (label) this.el.name.textContent = label;
    this.el.val.textContent = Math.round(this.meter);
  }
  pulseMeter(good = true) {
    const m = this.el.meter;
    m.classList.remove('pulse-good', 'pulse-bad'); void m.offsetWidth;
    m.classList.add(good ? 'pulse-good' : 'pulse-bad');
  }
  /** items: [{text, done}] */
  setObjective(title, items = []) {
    const next = items.findIndex((i) => !i.done);
    const done = items.filter((i) => i.done).length;
    this.el.objTitle.innerHTML = `${title}${items.length ? ` <span class="obj-count">${done}/${items.length}</span>` : ''}`;
    this.el.objList.innerHTML = items.map((i, k) => `<li class="${i.done ? 'done' : ''}${k === next ? ' next' : ''}">${i.done ? '✔' : '○'} ${i.text}</li>`).join('');
  }
  setCharge(c, charging, weapon) {
    this.el.ring.style.strokeDashoffset = C * (1 - c);
    this.el.cross.classList.toggle('charging', charging);
    this.el.cross.classList.toggle('full', charging && c >= 1);
    this.el.cross.style.setProperty('--s', charging ? 1 - 0.25 * c : 1);
  }
  setWeapon(w, canSwitch) {
    const name = w === 'bow' ? '🏹 Bow' : '🪨 Sling';
    this.el.weapon.innerHTML = `${name}${canSwitch ? '<span class="key desktop-only">Q</span>' : ''}`;
    document.querySelector('.fire-btn .ico') && (document.querySelector('.fire-btn .ico').textContent = w === 'sling' ? '🪨' : '🏹');
  }
  setStats(html) { this.el.stats.innerHTML = html; }
  hitMarker(big = false) {
    const h = this.el.hit;
    h.classList.remove('show', 'big'); void h.offsetWidth;
    h.classList.add('show'); if (big) h.classList.add('big');
  }
  /** Floating text at a 3D point. kind: '', 'gold', 'good', 'bad', 'blue' */
  popupAt(pos, camera, text, kind = '') {
    _v.copy(pos).project(camera);
    if (_v.z > 1) return;
    const x = (_v.x * 0.5 + 0.5) * innerWidth, y = (-_v.y * 0.5 + 0.5) * innerHeight;
    this.popup(text, x, y, kind);
  }
  popup(text, x = innerWidth / 2, y = innerHeight * 0.42, kind = '') {
    const d = document.createElement('div');
    d.className = 'popup ' + kind;
    d.textContent = text;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    this.el.popups.append(d);
    setTimeout(() => d.remove(), 1300);
  }
  toast(html, ms = 2600) {
    const t = this.el.toast;
    t.innerHTML = html;
    t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), ms);
  }
  setFps(text) { this.el.fps.textContent = text; this.el.fps.style.display = text ? 'block' : 'none'; }

  /** smooth meter animation */
  update(dt) {
    this._shown += (this.meter - this._shown) * Math.min(1, dt * 6);
    this.el.fill.style.width = this._shown.toFixed(1) + '%';
  }
}
