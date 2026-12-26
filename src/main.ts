import './style.css';
import { GameEngine } from './core/GameEngine';
import { FIGHTER_LIST, FIGHTERS } from './data/fighters';
import { buildLoadoutProfile, WEAPON_LIST, WEAPONS } from './data/weapons';
import { ARENA_LIST } from './data/arenas';
import { Difficulty, FighterHudData, GameMode, HudState } from './types';

const mount = document.getElementById('canvas-mount')!;
const shadowFlashEl = document.getElementById('shadow-flash')!;
const splashScreen = document.getElementById('splash-screen')!;
const titleScreen = document.getElementById('title-screen')!;
const combatHud = document.getElementById('combat-hud')!;
const centerBanner = document.getElementById('center-banner')!;
const bannerTextEl = document.getElementById('banner-text')!;
const bannerSubtextEl = document.getElementById('banner-subtext')!;
const matchOverBar = document.getElementById('match-over-bar')!;

let onSplash = true;

const pauseDialog = document.getElementById('pause-dialog') as HTMLDialogElement;
const controlsDialog = document.getElementById('controls-dialog') as HTMLDialogElement;

// Armory DOM references
const slotTabP1 = document.getElementById('tab-slot-p1') as HTMLButtonElement;
const slotTabP2 = document.getElementById('tab-slot-p2') as HTMLButtonElement;
const tabP1Badge = document.getElementById('tab-p1-badge')!;
const tabP2Badge = document.getElementById('tab-p2-badge')!;
const armoryHeroName = document.getElementById('armory-hero-name')!;
const armoryHeroRole = document.getElementById('armory-hero-role')!;
const armorySlotLabel = document.getElementById('armory-slot-label')!;
const featuredWarriorCard = document.getElementById('featured-warrior-card')!;
const warriorGrid = document.getElementById('warrior-grid')!;
const weaponListEl = document.getElementById('weapon-list')!;
const equippedWeaponTag = document.getElementById('equipped-weapon-tag')!;
const weaponDescInline = document.getElementById('weapon-desc-inline')!;
const statRingsEl = document.getElementById('stat-rings')!;
const matchupSummary = document.getElementById('matchup-summary')!;
const btnPlaySub = document.getElementById('btn-play-sub')!;
const viewportDragZone = document.getElementById('armory-viewport-drag')!;

const arenaSelector = document.getElementById('arena-selector')!;
const difficultySelector = document.getElementById('difficulty-selector')!;
const btnTitleMusic = document.getElementById('btn-title-music')!;
const btnTitleMute = document.getElementById('btn-title-mute')!;
const btnHudMusic = document.getElementById('btn-hud-music')!;
const btnHudMute = document.getElementById('btn-hud-mute')!;

// 3D Model Loading Overlay DOM references (must initialize before new GameEngine!)
const splashPromptEl = document.getElementById('splash-prompt')!;
const pedestalLoaderEl = document.getElementById('pedestal-loader')!;
const pedestalLoadLabel = document.getElementById('pedestal-load-label')!;
const pedestalLoadBar = document.getElementById('pedestal-load-bar') as HTMLProgressElement;
const btnRetryModel = document.getElementById('btn-retry-model') as HTMLButtonElement;
const rotateHintEl = document.getElementById('rotate-hint')!;
const arenaLoaderEl = document.getElementById('arena-loader')!;
const arenaLoadLabel = document.getElementById('arena-load-label')!;
const arenaLoadBar = document.getElementById('arena-load-bar') as HTMLProgressElement;
const btnArenaRetry = document.getElementById('btn-arena-retry') as HTMLButtonElement;

const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'apprentice', label: 'Apprentice' },
  { id: 'ronin', label: 'Ronin' },
  { id: 'master', label: 'Master' }
];

const hexCss = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

// Progressive-enhancement fallback for <dialog closedby="any"> on browsers without closedBy
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  }
}

const triggerShadowFlash = () => {
  shadowFlashEl.classList.add('active');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      shadowFlashEl.classList.remove('active');
    });
  });
};

const engine = new GameEngine(mount, renderHud, triggerShadowFlash);

function renderStatRings(power: number, speed: number, reach: number, shadow: number): void {
  const r = 23;
  const circ = 2 * Math.PI * r;
  const rings = [
    { label: 'POWER', pct: power * 10, color: '#ef4444' },
    { label: 'SPEED', pct: speed * 10, color: '#e2e8f0' },
    { label: 'REACH', pct: reach * 10, color: '#eab354' },
    { label: 'SHADOW', pct: shadow * 10, color: '#38bdf8' }
  ];

  statRingsEl.innerHTML = rings
    .map(({ label, pct, color }) => {
      const offset = circ * (1 - Math.max(0.1, Math.min(1, pct / 100)));
      return `
        <div class="stat-ring-card">
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 56 56" aria-hidden="true">
              <circle class="ring-bg" cx="28" cy="28" r="${r}" />
              <circle
                class="ring-arc"
                cx="28"
                cy="28"
                r="${r}"
                style="--ring-color:${color};stroke-dasharray:${circ.toFixed(1)};stroke-dashoffset:${offset.toFixed(1)}"
              />
            </svg>
            <span class="ring-val">${pct}%</span>
          </div>
          <span class="ring-label">${label}</span>
        </div>
      `;
    })
    .join('');
}

function renderArmory(): void {
  const s = engine.getSettings();
  const slot = engine.getPreviewSlot();
  const activeFighterId = slot === 1 ? s.p1Id : s.p2Id;
  const activeWeaponId = slot === 1 ? s.p1Weapon : s.p2Weapon;
  const baseFighter = FIGHTERS[activeFighterId];
  const loadout = buildLoadoutProfile(baseFighter, activeWeaponId);
  const weaponSpec = WEAPONS[activeWeaponId];

  // Top tabs & active banner
  slotTabP1.setAttribute('aria-selected', String(slot === 1));
  slotTabP2.setAttribute('aria-selected', String(slot === 2));
  tabP1Badge.textContent = FIGHTERS[s.p1Id].name;
  tabP2Badge.textContent = FIGHTERS[s.p2Id].name;

  armoryHeroName.textContent = loadout.name;
  armoryHeroRole.textContent = loadout.title;
  armorySlotLabel.textContent = slot === 1 ? 'P1 LOADOUT' : 'OPPONENT LOADOUT';

  // Featured warrior identity card
  const accentCss = hexCss(baseFighter.palette.accent);
  const glowCss = `${hexCss(baseFighter.palette.bladeGlow)}44`;
  featuredWarriorCard.innerHTML = `
    <div class="featured-top">
      <div class="warrior-emblem" style="--warrior-accent:${accentCss};--warrior-glow:${glowCss}" aria-hidden="true">
        ${baseFighter.name.slice(0, 2)}
      </div>
      <div class="featured-info">
        <strong>${baseFighter.name}</strong>
        <span>${baseFighter.title}</span>
      </div>
      <div class="featured-hp">${baseFighter.maxHpDisplay} HP</div>
    </div>
    <p class="featured-desc">${baseFighter.description}</p>
  `;

  // 6-Warrior Roster Grid
  warriorGrid.innerHTML = '';
  for (const f of FIGHTER_LIST) {
    const isActive = f.id === activeFighterId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `warrior-card${isActive ? ' active' : ''}`;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.style.setProperty('--card-accent', hexCss(f.palette.bladeGlow));
    btn.innerHTML = `
      <span class="warrior-card-name">${f.name}</span>
      <span class="warrior-card-title">${f.title}</span>
    `;
    btn.addEventListener('click', () => {
      engine.sound.unlock();
      engine.sound.playWarriorSelect();
      engine.updatePreviewSelection(slot === 1 ? { p1Id: f.id } : { p2Id: f.id });
      renderArmory();
    });
    warriorGrid.appendChild(btn);
  }

  // Right Panel: 5 Selectable Weapons (Live 3D Swap in Fist!)
  equippedWeaponTag.textContent = weaponSpec.shortName.toUpperCase();
  weaponDescInline.textContent = weaponSpec.category;
  weaponListEl.innerHTML = '';

  for (const w of WEAPON_LIST) {
    const isEquipped = w.id === activeWeaponId;
    const isSignature = w.id === baseFighter.weapon;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `weapon-card${isEquipped ? ' active' : ''}`;
    btn.setAttribute('aria-pressed', String(isEquipped));
    btn.innerHTML = `
      <span class="weapon-icon">${w.iconSvg}</span>
      <span class="weapon-meta">
        <strong>${w.name}</strong>
        <span>${w.category}</span>
      </span>
      <span class="weapon-pill${isSignature && !isEquipped ? ' sig' : ''}">
        ${isEquipped ? 'EQUIPPED' : isSignature ? 'SIGNATURE' : 'EQUIP'}
      </span>
    `;
    btn.addEventListener('click', () => {
      engine.sound.unlock();
      engine.sound.playUiClick();
      engine.updatePreviewSelection(slot === 1 ? { p1Weapon: w.id } : { p2Weapon: w.id });
      renderArmory();
    });
    weaponListEl.appendChild(btn);
  }

  // 4 Glowing Circular Stat Rings
  renderStatRings(
    loadout.stats.power,
    loadout.stats.speed,
    loadout.stats.reach,
    loadout.stats.shadow ?? 8
  );

  // Top-right Arena & AI difficulty selectors
  arenaSelector.innerHTML = '';
  for (const a of ARENA_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mini-pill${s.arenaId === a.id ? ' active' : ''}`;
    btn.setAttribute('aria-pressed', String(s.arenaId === a.id));
    btn.textContent =
      a.id === 'bamboo-village' ? 'Village' : a.id === 'moonlit-dojo' ? 'Dojo' : 'Shrine';
    btn.addEventListener('click', () => {
      engine.sound.unlock();
      engine.sound.playUiClick();
      engine.updatePreviewSelection({ arenaId: a.id });
      renderArmory();
    });
    arenaSelector.appendChild(btn);
  }

  difficultySelector.innerHTML = '';
  for (const d of DIFFICULTIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mini-pill${s.difficulty === d.id ? ' active' : ''}`;
    btn.setAttribute('aria-pressed', String(s.difficulty === d.id));
    btn.textContent = d.label;
    btn.addEventListener('click', () => {
      engine.sound.unlock();
      engine.sound.playUiClick();
      engine.updatePreviewSelection({ difficulty: d.id });
      renderArmory();
    });
    difficultySelector.appendChild(btn);
  }

  // Sync Mode chips & Matchup CTA
  document.querySelectorAll<HTMLButtonElement>('.mode-chip').forEach((chip) => {
    const active = chip.dataset.mode === s.mode;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', String(active));
  });

  const p1Name = FIGHTERS[s.p1Id].name;
  const p2Name = FIGHTERS[s.p2Id].name;
  const p1W = WEAPONS[s.p1Weapon].shortName;
  const p2W = WEAPONS[s.p2Weapon].shortName;
  matchupSummary.innerHTML = `<b>${p1Name}</b> <em>(${p1W})</em> VS <b>${p2Name}</b> <em>(${p2W})</em>`;
  btnPlaySub.textContent =
    s.mode === 'ai'
      ? `BEST OF 3 · ${s.difficulty.toUpperCase()} AI`
      : s.mode === 'versus'
        ? 'BEST OF 3 · 2P LOCAL VERSUS'
        : 'INFINITE HP · SHADOW CHARGED';
}

function cycleWarrior(dir: -1 | 1): void {
  const s = engine.getSettings();
  const slot = engine.getPreviewSlot();
  const currentId = slot === 1 ? s.p1Id : s.p2Id;
  const idx = FIGHTER_LIST.findIndex((f) => f.id === currentId);
  const next = FIGHTER_LIST[(idx + dir + FIGHTER_LIST.length) % FIGHTER_LIST.length];
  engine.sound.unlock();
  engine.sound.playUiClick();
  engine.updatePreviewSelection(slot === 1 ? { p1Id: next.id } : { p2Id: next.id });
  renderArmory();
}

function updateFighterHud(prefix: 'p1' | 'p2', data: FighterHudData): void {
  const nameEl = document.getElementById(`${prefix}-name`)!;
  const titleEl = document.getElementById(`${prefix}-title`)!;
  const hpNumEl = document.getElementById(`${prefix}-hp-num`)!;
  const hpFill = document.getElementById(`${prefix}-hp-fill`)!;
  const hpTrail = document.getElementById(`${prefix}-hp-trail`)!;
  const shadowFill = document.getElementById(`${prefix}-shadow-fill`)!;
  const shadowLabel = document.getElementById(`${prefix}-shadow-label`)!;
  const shadowCrest = document.getElementById(`${prefix}-shadow-crest`)!;
  const shadowFrame = shadowFill.parentElement!;
  const guardFill = document.getElementById(`${prefix}-guard-fill`)!;
  const roundsEl = document.getElementById(`${prefix}-rounds`)!;
  const calloutEl = document.getElementById(`${prefix}-callout`)!;

  nameEl.textContent = data.name;
  titleEl.textContent = data.title;
  hpNumEl.textContent = `${data.hpDisplay} / ${data.maxHpDisplay}`;
  hpFill.style.width = `${Math.max(0, (data.hp / data.maxHp) * 100)}%`;
  hpTrail.style.width = `${Math.max(0, (data.trailHp / data.maxHp) * 100)}%`;
  shadowFill.style.width = `${Math.max(0, Math.min(100, data.shadow))}%`;
  guardFill.style.width = `${Math.max(0, Math.min(100, data.guard))}%`;

  const ready = data.shadow >= 100 || data.shadowActive;
  shadowFrame.classList.toggle('ready', ready);
  shadowCrest.classList.toggle('ready', ready);
  if (data.shadowActive) {
    shadowLabel.textContent = 'SHADOW ACTIVE · PRESS Q';
  } else if (data.shadow >= 100) {
    shadowLabel.textContent = prefix === 'p1' ? 'SHADOW READY [Q]' : 'SHADOW READY';
  } else {
    shadowLabel.textContent = 'SHADOW';
  }

  const pips = roundsEl.querySelectorAll('.pip');
  pips.forEach((pip, i) => {
    pip.classList.toggle('won', i < data.roundsWon);
  });

  if (data.callout) {
    calloutEl.textContent = data.callout;
    calloutEl.className = `callout visible ${data.calloutTone}`;
  } else {
    calloutEl.className = 'callout';
  }
}

function renderHud(state: HudState): void {
  const onTitle = state.phase === 'title';
  const load = state.loading;

  splashScreen.classList.toggle('hidden', !onTitle || !onSplash);
  titleScreen.classList.toggle('hidden', !onTitle || onSplash);
  combatHud.classList.toggle('hidden', onTitle);

  // Sync Splash Screen background warm-up status
  if (load.duelReady) {
    splashPromptEl.textContent = 'PRESS ENTER OR CLICK TO ENTER THE ARENA';
  } else {
    splashPromptEl.textContent = `FORGING 3D WARRIORS… ${load.duelProgress}%`;
  }

  // Sync Armory Pedestal Loader (visible whenever the previewed warrior's 3D .glb is still downloading)
  const showPedestalLoader = onTitle && !load.previewReady;
  pedestalLoaderEl.classList.toggle('hidden', !showPedestalLoader);
  rotateHintEl.classList.toggle('hidden', !load.previewReady);
  if (showPedestalLoader) {
    pedestalLoadBar.value = load.previewProgress;
    pedestalLoadLabel.textContent = load.previewError
      ? `FAILED TO SUMMON ${load.previewName}`
      : `SUMMONING ${load.previewName}… ${load.previewProgress}%`;
    btnRetryModel.classList.toggle('hidden', !load.previewError);
  }

  // Sync Full-Screen Arena Loader (only shown if a match starts before both 3D warriors finish streaming)
  const showArenaLoader = !onTitle && !load.duelReady;
  arenaLoaderEl.classList.toggle('hidden', !showArenaLoader);
  if (showArenaLoader) {
    arenaLoadBar.value = load.duelProgress;
    arenaLoadLabel.textContent = load.previewError
      ? 'CONNECTION INTERRUPTED · RETRY'
      : `SUMMONING WARRIORS… ${load.duelProgress}%`;
    btnArenaRetry.classList.toggle('hidden', !load.previewError);
  }

  if (onTitle) return;

  updateFighterHud('p1', state.p1);
  updateFighterHud('p2', state.p2);

  const mode = engine.getSettings().mode;
  document.getElementById('hud-round')!.textContent =
    mode === 'practice' ? 'PRACTICE' : `ROUND ${state.round}`;
  document.getElementById('hud-timer')!.textContent =
    mode === 'practice' ? '∞' : String(state.timer).padStart(2, '0');

  if (state.bannerText) {
    bannerTextEl.textContent = state.bannerText;
    bannerSubtextEl.textContent = state.bannerSubtext;
    centerBanner.className = `center-banner ${state.bannerTone}`;
  } else {
    centerBanner.className = 'center-banner hidden';
  }

  matchOverBar.classList.toggle('hidden', state.phase !== 'match-over');
}

function syncMuteButtons(): void {
  const muted = engine.sound.isMuted();
  const bgmMuted = engine.sound.isMusicMuted();
  btnTitleMute.textContent = muted ? 'AUDIO: OFF' : 'AUDIO: ON';
  btnHudMute.textContent = muted ? 'MUTED' : 'SFX';
  btnTitleMusic.textContent = bgmMuted ? 'BGM: OFF' : 'BGM: ON';
  btnHudMusic.textContent = bgmMuted ? 'BGM OFF' : 'BGM';
}

// Unlock Web Audio cleanly on the very first user gesture so the original soundtrack begins smoothly!
const unlockAudioOnce = () => {
  engine.sound.unlock();
  window.removeEventListener('pointerdown', unlockAudioOnce);
  window.removeEventListener('keydown', unlockAudioOnce);
};
window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
window.addEventListener('keydown', unlockAudioOnce, { passive: true });

function enterArmoryFromSplash(): void {
  if (!onSplash) return;
  onSplash = false;
  engine.sound.unlock();
  engine.sound.playTaiko(false);
  splashScreen.classList.add('hidden');
  titleScreen.classList.remove('hidden');
  renderArmory();
  slotTabP1.focus();
}

function returnToSplash(): void {
  onSplash = true;
  engine.sound.unlock();
  engine.sound.playUiClick();
  splashScreen.classList.remove('hidden');
  titleScreen.classList.add('hidden');
}

document.getElementById('btn-enter-armory')!.addEventListener('click', enterArmoryFromSplash);
document.getElementById('btn-splash-quickplay')!.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  onSplash = false;
  splashScreen.classList.add('hidden');
  engine.sound.unlock();
  engine.sound.playUiClick();
  engine.startMatch();
});
document.getElementById('btn-splash-controls')!.addEventListener('click', () => {
  engine.sound.unlock();
  engine.sound.playUiClick();
  controlsDialog.showModal();
});
document.getElementById('btn-logo-home')!.addEventListener('click', returnToSplash);

// Accessible Slot Tabs (click + Left/Right keyboard arrows)
const slotTabs = [slotTabP1, slotTabP2];
const selectSlot = (slot: 1 | 2) => {
  engine.sound.unlock();
  engine.sound.playUiClick();
  engine.setPreviewSlot(slot);
  renderArmory();
};
slotTabP1.addEventListener('click', () => selectSlot(1));
slotTabP2.addEventListener('click', () => selectSlot(2));
slotTabs.forEach((tab, idx) => {
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx = (idx + 1) % slotTabs.length;
      slotTabs[nextIdx].focus();
      selectSlot((nextIdx + 1) as 1 | 2);
    }
  });
});

// PREV / NEXT warrior cycle buttons
document.getElementById('btn-prev-warrior')!.addEventListener('click', () => cycleWarrior(-1));
document.getElementById('btn-next-warrior')!.addEventListener('click', () => cycleWarrior(1));

// 360° Interactive Pointer Drag on Center 3D Pedestal
let draggingPedestal = false;
let lastPointerX = 0;
viewportDragZone.addEventListener('pointerdown', (e) => {
  draggingPedestal = true;
  lastPointerX = e.clientX;
  viewportDragZone.classList.add('dragging');
  viewportDragZone.setPointerCapture(e.pointerId);
});
viewportDragZone.addEventListener('pointermove', (e) => {
  if (!draggingPedestal) return;
  const dx = e.clientX - lastPointerX;
  lastPointerX = e.clientX;
  engine.rotateShowcase(dx * 0.012);
});
const endDrag = () => {
  draggingPedestal = false;
  viewportDragZone.classList.remove('dragging');
};
viewportDragZone.addEventListener('pointerup', endDrag);
viewportDragZone.addEventListener('pointercancel', endDrag);

// Match Mode selector chips
document.querySelectorAll<HTMLButtonElement>('.mode-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const mode = chip.dataset.mode as GameMode;
    engine.sound.unlock();
    engine.sound.playUiClick();
    engine.updatePreviewSelection({ mode });
    renderArmory();
  });
});

// Primary PLAY DUEL CTA
document.getElementById('btn-play-match')!.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  engine.sound.unlock();
  engine.sound.playUiClick();
  engine.startMatch();
});

document.getElementById('btn-open-controls')!.addEventListener('click', () => {
  engine.sound.unlock();
  engine.sound.playUiClick();
  controlsDialog.showModal();
});

// Custom .GLB / .VRM import for whichever slot (P1 or Opponent) is currently active
const customActiveInput = document.getElementById('input-custom-active') as HTMLInputElement;
customActiveInput.addEventListener('change', () => {
  const file = customActiveInput.files?.[0];
  if (!file) return;
  engine.sound.unlock();
  engine.sound.playUiClick();
  engine.loadCustomCharacter(engine.getPreviewSlot(), file);
  customActiveInput.value = '';
});

btnTitleMusic.addEventListener('click', () => {
  engine.sound.unlock();
  engine.sound.toggleMusicMute();
  engine.sound.playUiClick();
  syncMuteButtons();
});

btnHudMusic.addEventListener('click', () => {
  engine.sound.unlock();
  engine.sound.toggleMusicMute();
  engine.sound.playUiClick();
  syncMuteButtons();
});

btnTitleMute.addEventListener('click', () => {
  engine.sound.unlock();
  engine.sound.toggleMute();
  syncMuteButtons();
});

btnHudMute.addEventListener('click', () => {
  engine.sound.unlock();
  engine.sound.toggleMute();
  syncMuteButtons();
});

const handleRetryModels = () => {
  engine.sound.unlock();
  engine.sound.playUiClick();
  engine.retryFailedModels();
};
btnRetryModel.addEventListener('click', handleRetryModels);
btnArenaRetry.addEventListener('click', handleRetryModels);

document.getElementById('btn-hud-pause')!.addEventListener('click', openPauseMenu);
document.getElementById('btn-rematch')!.addEventListener('click', () => {
  engine.sound.playUiClick();
  engine.startMatch();
});
document.getElementById('btn-back-title')!.addEventListener('click', () => {
  engine.sound.playUiClick();
  engine.enterTitleMode();
  renderArmory();
});

function openPauseMenu(): void {
  if (engine.getPhase() === 'title' || pauseDialog.open) return;
  engine.setPaused(true);
  pauseDialog.showModal();
}

pauseDialog.addEventListener('close', () => {
  const choice = pauseDialog.returnValue;
  pauseDialog.returnValue = '';

  if (choice === 'controls') {
    controlsDialog.showModal();
    return;
  }
  if (choice === 'rematch') {
    engine.setPaused(false);
    engine.startMatch();
    return;
  }
  if (choice === 'title') {
    engine.setPaused(false);
    engine.enterTitleMode();
    renderArmory();
    return;
  }
  engine.setPaused(false);
});

controlsDialog.addEventListener('close', () => {
  controlsDialog.returnValue = '';
  if (engine.getPhase() !== 'title' && engine.isPaused()) {
    engine.setPaused(false);
  }
});

window.addEventListener('keydown', (e) => {
  if (onSplash && engine.getPhase() === 'title' && !controlsDialog.open && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    enterArmoryFromSplash();
    return;
  }
  if (e.code === 'Escape' && engine.getPhase() !== 'title' && !pauseDialog.open && !controlsDialog.open) {
    e.preventDefault();
    openPauseMenu();
  }
});

renderArmory();
syncMuteButtons();
