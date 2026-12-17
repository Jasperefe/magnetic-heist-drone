import { audio } from '../audio';
import { tLevelSubtitle, tLevelTitle } from '../i18n/levelTranslations';
import { tItemLabel } from '../i18n/itemTranslations';
import { getLanguage, LANGUAGES, setLanguage, t, tPerk, tSkin, tTag, tUpgrade, type LangCode } from '../i18n/translations';
import { FIGHT_ARENA_LEVEL, HEIST_LEVELS, getLevelById } from '../levels/heistLevels';
import { getUpgradeCost, isLevelUnlocked, PERKS, SKINS, UPGRADES } from '../game/meta';
import type { ActivePowerupSnap, HudSnapshot, PerkId, PowerupType, RunSummary, SaveData, SkinId, UpgradeKey, WorldPopupSnap } from '../types';

export interface HudCallbacks {
  onStartHeist: (levelId: string) => void;
  onRetry: () => void;
  onNextMission: () => void;
  onReturnTitle: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onTogglePerk: (perkId: PerkId) => void;
  onSelectSkin: (skinId: SkinId) => void;
  onSelectLevel: (levelId: string) => void;
  onDismissGuide: () => void;
  onLanguageChange?: () => void;
  /** A reward-ad button was tapped. */
  onReward?: (kind: RewardKind, arg?: string) => void;
  onClaimDaily?: () => void;
  /** Live ad/reward state for rendering reward buttons. */
  getAdState?: () => AdUiState;
}

export type RewardKind =
  | 'revive'
  | 'time'
  | 'double'
  | 'keepLoot'
  | 'skip'
  | 'powerPack'
  | 'cash'
  | 'freeUpgrade'
  | 'skinAd'
  | 'dailyDouble';

export interface AdUiState {
  enabled: boolean;
  doubleUsed: boolean;
  keepUsed: boolean;
  powerPackPending: boolean;
  skipAvailable: boolean;
  dailyDay: number | null;
  dailyAmount: number;
  dailyNextDay: number;
  adCash: number;
  cashAdReady: boolean;
  freeUpgradesLeft: number;
}

const PLAY_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>';

function rewardBtn(kind: RewardKind, label: string, arg = '', extraClass = ''): string {
  return `<button class="btn-reward ${extraClass}" data-reward="${kind}" data-arg="${arg}">${PLAY_ICON}<span>${label}</span></button>`;
}

import { getCampaignPack } from '../i18n/campaignI18n';

type ModalTab = 'none' | 'missions' | 'garage' | 'language';
type MissionFilterTab = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8' | 's9' | 's10' | 'all';

const SECTOR_TABS: Array<{ id: Exclude<MissionFilterTab, 'all'>; label: string; start: number; end: number; secNum: number }> = [
  { id: 's1', label: '1–10', start: 0, end: 10, secNum: 1 },
  { id: 's2', label: '11–20', start: 10, end: 20, secNum: 2 },
  { id: 's3', label: '21–30', start: 20, end: 30, secNum: 3 },
  { id: 's4', label: '31–40', start: 30, end: 40, secNum: 4 },
  { id: 's5', label: '41–50', start: 40, end: 50, secNum: 5 },
  { id: 's6', label: '51–60', start: 50, end: 60, secNum: 6 },
  { id: 's7', label: '61–70', start: 60, end: 70, secNum: 7 },
  { id: 's8', label: '71–80', start: 70, end: 80, secNum: 8 },
  { id: 's9', label: '81–90', start: 80, end: 90, secNum: 9 },
  { id: 's10', label: '91–100', start: 90, end: 100, secNum: 10 },
];

function getFilterTabForLevel(levelId: string): MissionFilterTab {
  const idx = HEIST_LEVELS.findIndex((l) => l.id === levelId);
  if (idx < 0) return 's1';
  const secIdx = Math.min(SECTOR_TABS.length - 1, Math.floor(idx / 10));
  return SECTOR_TABS[secIdx].id;
}

function getPowerupSvgIcon(type: PowerupType): string {
  if (type === 'magnet') {
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 4v7a6 6 0 0 0 12 0V4"/><path d="M4 4h4M16 4h4"/></svg>`;
  }
  if (type === 'shield') {
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`;
}

export class HudOverlay {
  private root: HTMLElement;
  private cb: HudCallbacks;
  private modal: ModalTab = 'none';
  private missionFilter: MissionFilterTab = 's1';
  private summary: RunSummary | null = null;
  private lastScreen = '';
  private lastModal: ModalTab = 'none';
  private lastSummaryRef: RunSummary | null = null;

  // Live DOM refs for 60fps HUD updates without recreating DOM
  private armorFill: HTMLElement | null = null;
  private armorText: HTMLElement | null = null;
  private cashVal: HTMLElement | null = null;
  private comboBadge: HTMLElement | null = null;
  private targetText: HTMLElement | null = null;
  private powerupRowEl: HTMLElement | null = null;
  private lastPowerupKey = '';
  private timerDigits: HTMLElement | null = null;
  private waveBadge: HTMLElement | null = null;
  private bossBarEl: HTMLElement | null = null;
  private bossNameEl: HTMLElement | null = null;
  private bossPipsEl: HTMLElement | null = null;
  private bossCoreFillEl: HTMLElement | null = null;
  private guideCardEl: HTMLElement | null = null;
  private guideTitleEl: HTMLElement | null = null;
  private guideBodyEl: HTMLElement | null = null;
  private guideSkipBtn: HTMLElement | null = null;
  private tetherLabelEl: HTMLElement | null = null;
  private tetherWeightEl: HTMLElement | null = null;
  private pulseReadyEl: HTMLElement | null = null;
  private lastArmorSeen: number | null = null;
  private boostFillEl: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;
  private edgeLootEl: HTMLElement | null = null;
  private edgeLootLabelEl: HTMLElement | null = null;
  private edgePortalEl: HTMLElement | null = null;
  private popupsContainer: HTMLElement | null = null;
  private popupEls = new Map<number, HTMLElement>();

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
  }

  isModalOpen(): boolean {
    return this.modal !== 'none';
  }

  closeModal(save: SaveData): void {
    if (this.modal === 'none') return;
    this.modal = 'none';
    this.renderStatic(save, this.lastScreen || 'title');
  }

  openModal(tab: ModalTab, save: SaveData): void {
    if (tab === 'missions') {
      this.missionFilter = getFilterTabForLevel(save.selectedLevelId);
    }
    this.modal = tab;
    this.renderStatic(save, this.lastScreen || 'title');
  }

  showSummary(summary: RunSummary | null, save: SaveData, nextScreen?: string): void {
    this.summary = summary;
    this.modal = 'none';
    this.renderStatic(save, nextScreen ?? (summary ? 'gameover' : 'playing'));
  }

  refreshModal(save: SaveData): void {
    this.renderStatic(save, this.lastScreen || 'title');
  }

  update(snap: HudSnapshot, save: SaveData): void {
    if (
      snap.screen !== this.lastScreen ||
      this.modal !== this.lastModal ||
      this.summary !== this.lastSummaryRef
    ) {
      this.renderStatic(save, snap.screen);
    }

    if (snap.screen !== 'playing') return;

    const w = this.root.clientWidth || window.innerWidth;
    const h = this.root.clientHeight || window.innerHeight;
    const narrow = w <= 640 || h <= 500;

    if (this.armorFill && this.armorText) {
      const pct = Math.max(0, Math.min(100, (snap.armor / snap.maxArmor) * 100));
      this.armorFill.style.width = `${pct.toFixed(0)}%`;
      this.armorFill.classList.toggle('low', pct < 30);
      this.armorText.textContent = `${Math.ceil(snap.armor)} / ${snap.maxArmor}`;
    }

    if (this.cashVal) {
      this.cashVal.textContent = `$${snap.runCash.toLocaleString()}`;
    }

    if (this.comboBadge) {
      if (snap.combo >= 2 && snap.comboTitle) {
        this.comboBadge.style.display = 'inline-block';
        this.comboBadge.textContent = snap.comboTitle;
      } else {
        this.comboBadge.style.display = 'none';
      }
    }

    if (this.targetText) {
      if (snap.arena) {
        this.targetText.textContent = `${t('wave')} ${snap.wave} • ${t('enemiesLabel')}: ${snap.enemiesAlive}`;
      } else if (snap.endless) {
        this.targetText.textContent = `${t('wave')} ${snap.wave} • ${t('extractSafe')}`;
      } else if (snap.boss && !snap.boss.defeated) {
        this.targetText.textContent =
          snap.boss.armorPlates > 0
            ? narrow
              ? `${t('bossArmor')}: ${snap.boss.armorPlates}/${snap.boss.maxArmorPlates}`
              : `${t('mechArmor')}: ${snap.boss.armorPlates} / ${snap.boss.maxArmorPlates}`
            : t('smashBossCore');
      } else {
        this.targetText.textContent = `${t('targets')}: ${snap.targetsExtracted} / ${snap.targetsTotal}`;
      }
    }

    this.updatePowerupHud(snap.powerups);

    if (this.bossBarEl && this.bossNameEl && this.bossPipsEl && this.bossCoreFillEl) {
      if (snap.boss && !snap.boss.defeated) {
        this.bossBarEl.style.display = 'block';
        this.bossNameEl.textContent =
          snap.boss.armorPlates > 0 ? snap.boss.name : `${snap.boss.name} • ${t('coreExposed')}`;
        const pips = Array.from({ length: snap.boss.maxArmorPlates }, (_, i) =>
          `<span class="boss-pip ${i < snap.boss!.armorPlates ? 'intact' : 'broken'}"></span>`
        ).join('');
        this.bossPipsEl.innerHTML = pips;
        const corePct = Math.max(0, Math.min(100, (snap.boss.coreHp / snap.boss.maxCoreHp) * 100));
        this.bossCoreFillEl.style.width = `${corePct.toFixed(0)}%`;
        this.bossCoreFillEl.classList.toggle('exposed', snap.boss.armorPlates === 0);
      } else {
        this.bossBarEl.style.display = 'none';
      }
    }

    if (this.guideCardEl && this.guideTitleEl && this.guideBodyEl && this.guideSkipBtn) {
      if (snap.guide) {
        this.guideCardEl.style.display = 'block';
        this.guideCardEl.className = `guide-card interactive accent-${snap.guide.accent}`;
        this.guideTitleEl.textContent = snap.guide.title;
        this.guideBodyEl.textContent = snap.guide.body;
        this.guideSkipBtn.textContent = snap.guide.kind === 'onboarding' ? t('skip') : t('gotIt');
      } else {
        this.guideCardEl.style.display = 'none';
      }
    }

    if (this.timerDigits) {
      const secs = Math.max(0, Math.ceil(snap.timeRemaining));
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      this.timerDigits.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      this.timerDigits.classList.toggle('urgent', secs <= 15);
    }

    if (this.waveBadge) {
      this.waveBadge.textContent = snap.arena
        ? `${t('fightArena')} • ${t('wave')} ${snap.wave}`
        : snap.endless
        ? `${t('wave')} ${snap.wave} • ${snap.levelTitle}`
        : snap.levelTitle;
    }

    // Taking damage flashes and shakes the armor panel instead of showing a banner.
    if (snap.screen === 'playing' && this.lastArmorSeen !== null && snap.armor < this.lastArmorSeen - 0.5) {
      const card = this.armorFill?.closest('.stat-card') as HTMLElement | null;
      if (card) {
        card.classList.remove('hurt');
        void card.offsetWidth;
        card.classList.add('hurt');
      }
    }
    this.lastArmorSeen = snap.screen === 'playing' ? snap.armor : null;
    // Touch layouts only show the bottom pill while something is grabbed (see body.touch-ui in style.css).
    this.root.querySelector('.hud-bottom-center')?.classList.toggle('is-tethered', Boolean(snap.tetheredLabel));
    if (this.tetherLabelEl && this.tetherWeightEl) {
      const isCoarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
      if (snap.tetheredLabel) {
        const locLabel = tItemLabel(snap.tetheredLabel).toUpperCase();
        this.tetherLabelEl.textContent =
          narrow || isCoarse
            ? t('lockedObj', { label: locLabel })
            : t('lockedRelease', { label: locLabel });
        this.tetherWeightEl.style.display = 'inline-block';
        const wt = snap.tetheredWeight ?? 'light';
        this.tetherWeightEl.className = `weight-tag weight-${wt}`;
        const wtKey = wt === 'heavy' ? 'weightHeavy' : wt === 'medium' ? 'weightMedium' : 'weightLight';
        this.tetherWeightEl.textContent = t(wtKey);
      } else {
        this.tetherLabelEl.textContent =
          narrow || isCoarse ? t('tetherHintTouch') : t('tetherHintDesktop');
        this.tetherWeightEl.style.display = 'none';
      }
    }

    if (this.pulseReadyEl) {
      if (snap.pulseCooldownRatio <= 0.01) {
        this.pulseReadyEl.textContent = t('pulseReady');
        this.pulseReadyEl.style.color = '#4ade80';
      } else {
        this.pulseReadyEl.textContent = t('pulseCd', { s: snap.pulseCooldownSec.toFixed(1) });
        this.pulseReadyEl.style.color = '#cbd5e1';
      }
    }

    if (this.boostFillEl) {
      const bPct = Math.max(0, Math.min(100, snap.boostRatio * 100));
      this.boostFillEl.style.width = `${bPct.toFixed(0)}%`;
      this.boostFillEl.classList.toggle('low', bPct < 28);
    }

    if (this.toastEl) {
      if (snap.bannerText) {
        this.toastEl.style.display = 'block';
        this.toastEl.textContent = snap.bannerText;
      } else {
        this.toastEl.style.display = 'none';
      }
    }

    if (this.edgeLootLabelEl) {
      this.edgeLootLabelEl.textContent = snap.targetLabel;
    }

    const lootXY = this.updateEdgeMarker(this.edgeLootEl, snap.targetScreenPos, null);
    this.updateEdgeMarker(this.edgePortalEl, snap.portalScreenPos, lootXY);
    this.updatePopups(snap.popups);
  }

  private updatePowerupHud(powerups: ActivePowerupSnap[]): void {
    if (!this.powerupRowEl) return;
    if (powerups.length === 0) {
      if (this.lastPowerupKey !== '') {
        this.powerupRowEl.innerHTML = '';
        this.lastPowerupKey = '';
      }
      return;
    }
    const sig = powerups.map((p) => `${p.type}:${p.label}`).join('|');
    if (sig !== this.lastPowerupKey) {
      this.lastPowerupKey = sig;
      this.powerupRowEl.innerHTML = powerups
        .map(
          (p) => `
          <div class="powerup-chip p-${p.type}" data-pu="${p.type}">
            <span class="powerup-ico">${getPowerupSvgIcon(p.type)}</span>
            <span class="powerup-name">${p.label}</span>
            <span class="powerup-sec" data-pu-sec="${p.type}">${p.remainingSec.toFixed(1)}s</span>
          </div>
        `
        )
        .join('');
    } else {
      for (const p of powerups) {
        const secEl = this.powerupRowEl.querySelector(`[data-pu-sec="${p.type}"]`);
        if (secEl) secEl.textContent = `${p.remainingSec.toFixed(1)}s`;
      }
    }
  }

  private updatePopups(popups: WorldPopupSnap[]): void {
    if (!this.popupsContainer) return;
    const viewW = this.root.clientWidth || window.innerWidth;
    const viewH = this.root.clientHeight || window.innerHeight;
    const maxAllowedW = Math.max(120, viewW * 0.9);
    const activeIds = new Set<number>();
    for (const p of popups) {
      activeIds.add(p.id);
      let el = this.popupEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-popup';
        el.textContent = p.text;
        el.style.color = p.color;
        this.popupsContainer.appendChild(el);
        this.popupEls.set(p.id, el);
      }
      const natW = el.offsetWidth || 0;
      const natH = el.offsetHeight || 0;
      const effScale = natW > 0 ? Math.min(p.scale, maxAllowedW / natW) : p.scale;
      const halfW = (natW * effScale) * 0.5;
      const halfH = (natH * effScale) * 0.5;
      const edgePad = 10;
      const minX = halfW + edgePad;
      const maxX = Math.max(minX, viewW - halfW - edgePad);
      const clampedX = natW > 0 ? Math.max(minX, Math.min(maxX, p.x)) : p.x;
      const minY = halfH + edgePad;
      const maxY = Math.max(minY, viewH - halfH - edgePad);
      const clampedY = natH > 0 ? Math.max(minY, Math.min(maxY, p.y)) : p.y;
      el.style.left = `${clampedX.toFixed(1)}px`;
      el.style.top = `${clampedY.toFixed(1)}px`;
      el.style.transform = `translate(-50%, -50%) scale(${effScale.toFixed(2)})`;
      el.style.opacity = `${p.opacity.toFixed(2)}`;
    }

    for (const [id, el] of this.popupEls.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.popupEls.delete(id);
      }
    }
  }

  private updateEdgeMarker(
    el: HTMLElement | null,
    pos: { x: number; y: number; onScreen: boolean } | null,
    avoid: { x: number; y: number } | null
  ): { x: number; y: number } | null {
    if (!el) return null;
    if (!pos || pos.onScreen) {
      el.style.display = 'none';
      return null;
    }
    el.style.display = 'block';
    const w = this.root.clientWidth || window.innerWidth;
    const h = this.root.clientHeight || window.innerHeight;
    const isNarrow = w < 640;
    const isShort = h < 520;
    const rect = el.getBoundingClientRect();
    const measuredW = rect.width || el.offsetWidth || (isNarrow ? 116 : 156);
    const measuredH = rect.height || el.offsetHeight || 28;
    const edgeGap = isNarrow ? 10 : 14;
    const halfW = measuredW * 0.5;
    const halfH = measuredH * 0.5;
    const padX = Math.min(w * 0.45, Math.max(isNarrow ? 48 : 64, halfW + edgeGap));
    const topSafe = Math.max(isNarrow ? 116 : isShort ? 84 : 96, halfH + edgeGap);
    const bottomSafe = Math.max(isNarrow ? 186 : isShort ? 104 : 112, halfH + edgeGap);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const dx = pos.x - cx;
    const dy = pos.y - cy;
    const ang = Math.atan2(dy, dx);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const maxRx = Math.max(16, cx - padX);
    const maxRyTop = Math.max(16, cy - topSafe);
    const maxRyBot = Math.max(16, h - bottomSafe - cy);
    const maxRy = sin < 0 ? maxRyTop : maxRyBot;
    const scale = Math.min(
      Math.abs(cos) > 0.001 ? maxRx / Math.abs(cos) : 9999,
      Math.abs(sin) > 0.001 ? maxRy / Math.abs(sin) : 9999
    );
    let px = cx + cos * scale;
    let py = cy + sin * scale;
    if (avoid && Math.hypot(px - avoid.x, py - avoid.y) < 42) {
      py = py + 42 <= h - bottomSafe ? py + 42 : py - 42;
    }
    const minX = halfW + edgeGap;
    const maxX = Math.max(minX, w - halfW - edgeGap);
    px = Math.max(minX, Math.min(maxX, px));
    const minY = topSafe;
    const maxY = Math.max(minY, h - bottomSafe);
    py = Math.max(minY, Math.min(maxY, py));

    // Keep Loot/Exit edge markers clear of the tutorial/guide card and its Skip button
    if (this.guideCardEl && this.guideCardEl.style.display !== 'none') {
      const rootRect = this.root.getBoundingClientRect();
      const gRect = this.guideCardEl.getBoundingClientRect();
      if (gRect.width > 0 && gRect.height > 0) {
        const pad = edgeGap;
        const gx1 = gRect.left - rootRect.left - pad;
        const gy1 = gRect.top - rootRect.top - pad;
        const gx2 = gRect.right - rootRect.left + pad;
        const gy2 = gRect.bottom - rootRect.top + pad;
        const overlapsGuide = (cx0: number, cy0: number): boolean =>
          cx0 + halfW > gx1 && cx0 - halfW < gx2 && cy0 + halfH > gy1 && cy0 - halfH < gy2;
        if (overlapsGuide(px, py)) {
          const candidates: Array<{ x: number; y: number }> = [];
          const belowY = gy2 + halfH;
          if (belowY <= maxY) {
            candidates.push({ x: px, y: belowY });
            if (belowY + 42 <= maxY) candidates.push({ x: px, y: belowY + 42 });
          }
          const leftX = gx1 - halfW;
          if (leftX >= minX) {
            candidates.push({ x: leftX, y: py });
          }
          const rightX = gx2 + halfW;
          if (rightX <= maxX) {
            candidates.push({ x: rightX, y: py });
          }
          const aboveY = gy1 - halfH;
          if (aboveY >= minY) {
            candidates.push({ x: px, y: aboveY });
          }
          const best =
            candidates.find(
              (c) => !overlapsGuide(c.x, c.y) && (!avoid || Math.hypot(c.x - avoid.x, c.y - avoid.y) >= 40)
            ) ??
            candidates.find((c) => !overlapsGuide(c.x, c.y)) ??
            { x: px, y: maxY };
          px = Math.max(minX, Math.min(maxX, best.x));
          py = Math.max(minY, Math.min(maxY, best.y));
        }
      }
    }

    el.style.left = `${px.toFixed(0)}px`;
    el.style.top = `${py.toFixed(0)}px`;
    const deg = Math.round((ang * 180) / Math.PI);
    const arrow = el.querySelector('.edge-arrow') as HTMLElement | null;
    if (arrow) {
      arrow.style.transform = `rotate(${deg}deg)`;
    }
    return { x: px, y: py };
  }

  private renderStatic(save: SaveData, screen: string): void {
    this.lastScreen = screen;
    this.lastModal = this.modal;
    this.lastSummaryRef = this.summary;

    const currentLevel = getLevelById(save.selectedLevelId);
    const currentTitle = tLevelTitle(currentLevel.id, currentLevel.title);
    const muteLabel = save.muted ? t('soundOff') : t('soundOn');
    const unlockedCount = HEIST_LEVELS.filter((l) => isLevelUnlocked(save, l.id)).length;
    const curLangCode = getLanguage().toUpperCase();

    // Clear refs
    this.armorFill = null;
    this.armorText = null;
    this.cashVal = null;
    this.comboBadge = null;
    this.targetText = null;
    this.powerupRowEl = null;
    this.lastPowerupKey = '';
    this.timerDigits = null;
    this.waveBadge = null;
    this.bossBarEl = null;
    this.bossNameEl = null;
    this.bossPipsEl = null;
    this.bossCoreFillEl = null;
    this.guideCardEl = null;
    this.guideTitleEl = null;
    this.guideBodyEl = null;
    this.guideSkipBtn = null;
    this.tetherLabelEl = null;
    this.tetherWeightEl = null;
    this.pulseReadyEl = null;
    this.boostFillEl = null;
    this.toastEl = null;
    this.edgeLootEl = null;
    this.edgeLootLabelEl = null;
    this.edgePortalEl = null;
    this.popupsContainer = null;
    this.popupEls.clear();

    if (this.modal === 'missions') {
      this.root.innerHTML = this.renderMissionsModal(save);
      this.bindModalButtons(save);
      requestAnimationFrame(() => {
        this.root.querySelector('.mission-tab.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
        this.root.querySelector('.heist-card.selected')?.scrollIntoView({ block: 'nearest' });
      });
      return;
    }

    if (this.modal === 'garage') {
      this.root.innerHTML = this.renderGarageModal(save);
      this.bindModalButtons(save);
      return;
    }

    if (this.modal === 'language') {
      this.root.innerHTML = this.renderLanguageModal(save);
      this.bindModalButtons(save);
      return;
    }

    if (screen === 'title') {
      const ad = this.cb.getAdState?.();
      let dailyHtml = '';
      if (ad && ad.dailyDay !== null) {
        dailyHtml = `
          <div class="toy-plate interactive daily-card">
            <div class="daily-info">
              <div class="daily-title">🎁 ${t('dailyTitle')}</div>
              <div class="daily-sub">${t('dailyDay', { n: ad.dailyDay })}</div>
            </div>
            <div class="daily-btns">
              <button class="btn-green" data-act="daily">${t('dailyClaim', { c: ad.dailyAmount.toLocaleString() })}</button>
              ${ad.enabled ? rewardBtn('dailyDouble', t('dailyDouble', { c: (ad.dailyAmount * 2).toLocaleString() }), '', 'gold') : ''}
            </div>
          </div>`;
      }
      const packHtml = ad?.enabled
        ? ad.powerPackPending
          ? `<span class="pack-ready inline">⚡ ${t('powerPackReady')}</span>`
          : rewardBtn('powerPack', t('rwPowerPack'))
        : '';
      this.root.innerHTML = `
        <div class="title-screen">
          <div class="title-header">
            <div class="title-brand">
              <div class="title-kicker">${t('bankCash')}: $${save.cash.toLocaleString()}</div>
              <h1 class="title-h1">${t('gameTitle1')} <span>${t('gameTitle2')}</span></h1>
              <p class="title-sub">${t('titleSub')}</p>
            </div>
            <div class="title-top-controls interactive">
              <button class="btn-ghost" data-act="lang">${t('langBtn')}: ${curLangCode}</button>
              <button class="btn-ghost" data-act="mute">${muteLabel}</button>
            </div>
          </div>

          <div class="title-actions-bar">
            ${dailyHtml}
            <div class="toy-plate interactive title-dock">
              <div class="title-target-info">
                <div style="font-family:var(--font-display);font-weight:700;font-size:11px;color:#fde047;letter-spacing:0.06em;">${t('activeTarget')}</div>
                <div class="outlined-sm" style="font-size:17px;">${currentTitle}</div>
              </div>
              <div class="title-btn-row">
                <button class="btn-green" data-act="play">${t('playHeist')}</button>
                <button class="btn-cyan" data-act="missions">${t('missions')} (${unlockedCount}/${HEIST_LEVELS.length})</button>
                <button class="btn-arena" data-act="arena">${t('fightArena')}</button>
                <button class="btn-heist" data-act="garage">${t('garageSkins')}</button>
                ${packHtml}
              </div>
            </div>
            <div class="toy-plate controls-strip">
              <span><span class="key-cap">WASD</span>${t('ctrlFly')}</span>
              <span><span class="key-cap">${t('keySpace')}</span>${t('ctrlBoost')}</span>
              <span><span class="key-cap">${t('keyHoldLmb')}</span>${t('ctrlTether')}</span>
              <span><span class="key-cap">${t('keyRelLmb')}</span>${t('ctrlFling')}</span>
              <span><span class="key-cap">${t('keyRmb')}</span>${t('ctrlPulse')}</span>
            </div>
          </div>
        </div>
      `;
      this.bindTitleButtons(save.selectedLevelId);
      return;
    }

    if (screen === 'paused') {
      this.root.innerHTML = `
        <div class="modal-wrap">
          <div class="toy-plate-light modal-panel" style="max-width:440px;text-align:center;">
            <h2 class="modal-title" style="margin-bottom:6px;">${t('heistPaused')}</h2>
            <p class="card-desc" style="margin-bottom:16px;font-weight:700;">${currentTitle}</p>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <button class="btn-green" data-act="resume">${t('resumeHeist')}</button>
              <button class="btn-cyan" data-act="retry">${t('restartLevel')}</button>
              <button class="btn-heist" data-act="garage">${t('garageUpgrades')}</button>
              <button class="btn-ghost" data-act="lang">${t('langBtn')}: ${curLangCode}</button>
              <button class="btn-ghost" data-act="title">${t('abortTitle')}</button>
            </div>
          </div>
        </div>
      `;
      this.root.querySelector('[data-act="resume"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.cb.onTogglePause();
      });
      this.root.querySelector('[data-act="retry"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.cb.onRetry();
      });
      this.root.querySelector('[data-act="garage"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.openModal('garage', save);
      });
      this.root.querySelector('[data-act="lang"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.openModal('language', save);
      });
      this.root.querySelector('[data-act="title"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.cb.onReturnTitle();
      });
      return;
    }

    if (screen === 'gameover' && this.summary) {
      const s = this.summary;
      const idx = HEIST_LEVELS.findIndex((l) => l.id === s.levelId);
      const nextLvl = idx >= 0 && idx < HEIST_LEVELS.length - 1 ? HEIST_LEVELS[idx + 1] : null;
      const canPlayNext = Boolean(nextLvl && isLevelUnlocked(save, nextLvl.id));
      const unlockedTitle = s.newlyUnlockedLevelTitle
        ? tLevelTitle(nextLvl?.id ?? '', s.newlyUnlockedLevelTitle)
        : null;
      const headTitle = s.won
        ? t('heistComplete')
        : s.arena
        ? t('arenaComplete')
        : t('heistFailed');
      const ad = this.cb.getAdState?.();
      const banked = s.bankedCash ?? s.totalEarned;
      const keptNote =
        !s.won && !s.arena && !s.endless && banked < s.totalEarned
          ? `<div class="kept-note">${t('keptHalf', { c: banked.toLocaleString() })}</div>`
          : '';
      const rewards: string[] = [];
      if (ad?.enabled) {
        if (s.canRevive) rewards.push(rewardBtn('revive', s.arena ? t('rwReviveArena') : t('rwRevive'), '', 'hot'));
        if (s.canAddTime) rewards.push(rewardBtn('time', t('rwTime', { n: 20 }), '', 'hot'));
        if (s.won && banked > 0 && !ad.doubleUsed) rewards.push(rewardBtn('double', t('rwDouble', { c: banked.toLocaleString() }), '', 'gold'));
        if (!s.won && banked < s.totalEarned && !ad.keepUsed)
          rewards.push(rewardBtn('keepLoot', t('rwKeepLoot', { c: (s.totalEarned - banked).toLocaleString() }), '', 'gold'));
        if (ad.skipAvailable) rewards.push(rewardBtn('skip', t('rwSkip')));
        if (!ad.powerPackPending) rewards.push(rewardBtn('powerPack', t('rwPowerPack')));
      }
      const packReady = ad?.enabled && ad.powerPackPending ? `<div class="pack-ready">⚡ ${t('powerPackReady')}</div>` : '';
      this.root.innerHTML = `
        <div class="modal-wrap">
          <div class="toy-plate-light modal-panel summary-panel" style="max-width:540px;">
            <div class="modal-header">
              <div>
                <div class="card-tag">${s.levelTitle}</div>
                <h2 class="modal-title" style="color:${s.won ? '#16a34a' : '#e11d48'}">
                  ${headTitle}
                </h2>
              </div>
              <div style="text-align:right;">
                <div class="card-tag">${t('bankBalance')}</div>
                <div class="cash-val">$${save.cash.toLocaleString()}</div>
              </div>
            </div>
            <p class="card-desc" style="margin:0 0 10px 0;font-weight:700;">${s.reason}</p>
            ${
              unlockedTitle
                ? `<div class="unlock-callout">🔓 ${t('newLevelUnlocked', { title: unlockedTitle.toUpperCase() })}</div>`
                : ''
            }
            ${keptNote}
            ${rewards.length ? `<div class="reward-row">${rewards.join('')}</div>` : ''}
            ${packReady}
            <div class="summary-grid">
              <span>${
                s.endless || s.arena
                  ? t('wavesCleared', { n: Math.max(0, s.waveReached - 1) })
                  : t('targetsExtracted', { a: s.targetsExtracted, b: s.targetsTotal })
              }</span>
              <span style="font-family:var(--font-display);font-weight:700;color:#0f172a;">$${s.lootValue.toLocaleString()}</span>
              <span>${t('comboBonusLine', { d: s.destructionCount, c: s.maxCombo })}</span>
              <span style="font-family:var(--font-display);font-weight:700;color:#0284c7;">+$${s.comboBonus.toLocaleString()}</span>
              <span>${t('timeBonusLine')}</span>
              <span style="font-family:var(--font-display);font-weight:700;color:#16a34a;">+$${s.timeBonus.toLocaleString()}</span>
              <span class="summary-total">${t('totalHaul')}</span>
              <span class="summary-total">+$${banked.toLocaleString()}</span>
            </div>
            <div class="summary-actions">
              <button class="btn-ghost" data-act="title">${t('mainMenu')}</button>
              <button class="btn-heist" data-act="garage">${t('upgradesBtn')}</button>
              <button class="btn-cyan" data-act="retry">${t('retry')}</button>
              ${canPlayNext ? `<button class="btn-green" data-act="next">${t('nextHeist')}</button>` : ''}
            </div>
          </div>
        </div>
      `;
      this.root.querySelector('[data-act="title"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.cb.onReturnTitle();
      });
      this.root.querySelector('[data-act="garage"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.openModal('garage', save);
      });
      this.root.querySelector('[data-act="retry"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.cb.onRetry();
      });
      this.root.querySelector('[data-act="next"]')?.addEventListener('click', () => {
        audio.play('ui_click');
        this.cb.onNextMission();
      });
      this.bindRewardButtons();
      return;
    }

    // Active Gameplay HUD
    this.root.innerHTML = `
      <div id="world-popups" class="world-popups"></div>
      <div class="hud-gameplay">
        <div class="hud-top-left">
          <div class="toy-plate stat-card">
            <div class="armor-row">
              <span>${t('droneArmor')}</span>
              <span id="hud-armor-text">100 / 100</span>
            </div>
            <div class="armor-bar-bg">
              <div id="hud-armor-fill" class="armor-bar-fill" style="width:100%"></div>
            </div>
            <div class="cash-row">
              <span id="hud-cash-val" class="cash-val">$0</span>
              <span id="hud-combo-badge" class="combo-badge" style="display:none;">2x SMASH!</span>
            </div>
          </div>
          <div class="target-pill">
            <span>★</span>
            <span id="hud-target-text">${t('targets')}: 0 / 1</span>
          </div>
          <div id="hud-powerups" class="powerup-hud-row"></div>
        </div>

        <div class="hud-top-center">
          <div class="toy-plate-gold timer-box">
            <div id="hud-wave-badge" class="timer-mission">${currentTitle}</div>
            <div id="hud-timer-digits" class="timer-digits">01:00</div>
          </div>
          <div id="hud-boss-bar" class="boss-hud-plate" style="display:none;">
            <div class="boss-hud-head">
              <span id="hud-boss-name" class="boss-hud-name">VAULT TITAN MECH</span>
              <div id="hud-boss-pips" class="boss-pips"></div>
            </div>
            <div class="boss-core-bg">
              <div id="hud-boss-core-fill" class="boss-core-fill" style="width:100%"></div>
            </div>
          </div>
        </div>

        <div class="hud-top-right interactive">
          <button class="btn-ghost" data-act="mute">${save.muted ? t('mute') : t('sfx')}</button>
          <button class="btn-ghost" data-act="pause">${t('pause')}</button>
        </div>

        <div class="hud-toast-row">
          <div id="hud-toast" class="toast-banner" style="display:none;"></div>
        </div>

        <div class="hud-guide-slot">
          <div id="hud-guide-card" class="guide-card interactive accent-blue" style="display:none;">
            <div class="guide-head">
              <span id="hud-guide-title" class="guide-title"></span>
              <button id="hud-guide-skip" class="guide-skip" type="button">${t('skip')}</button>
            </div>
            <div id="hud-guide-body" class="guide-body"></div>
          </div>
        </div>

        <div class="hud-bottom-center">
          <div class="toy-plate tether-pill">
            <span id="hud-tether-weight" class="weight-tag weight-light" style="display:none;">${t('weightLight')}</span>
            <span id="hud-tether-label">${t('tetherHintDesktop')}</span>
            <span class="tether-sep" style="opacity:0.45;">|</span>
            <span class="boost-pill-wrap">
              <span style="font-size:11px;color:#bae6fd;">${t('boost')}</span>
              <span class="boost-bar-bg"><span id="hud-boost-fill" class="boost-bar-fill" style="width:100%"></span></span>
            </span>
            <span class="tether-sep" style="opacity:0.45;">|</span>
            <span id="hud-pulse-ready" style="font-size:12px;color:#4ade80;">${t('pulseReady')}</span>
          </div>
        </div>
      </div>
      <div id="edge-loot" class="edge-marker edge-loot" style="display:none;"><span id="edge-loot-label">${t('targetLoot')}</span> <span class="edge-arrow" style="display:inline-block;">➤</span></div>
      <div id="edge-portal" class="edge-marker edge-portal" style="display:none;">${t('extraction')} <span class="edge-arrow" style="display:inline-block;">➤</span></div>
    `;

    this.armorFill = this.root.querySelector('#hud-armor-fill');
    this.armorText = this.root.querySelector('#hud-armor-text');
    this.cashVal = this.root.querySelector('#hud-cash-val');
    this.comboBadge = this.root.querySelector('#hud-combo-badge');
    this.targetText = this.root.querySelector('#hud-target-text');
    this.powerupRowEl = this.root.querySelector('#hud-powerups');
    this.timerDigits = this.root.querySelector('#hud-timer-digits');
    this.waveBadge = this.root.querySelector('#hud-wave-badge');
    this.bossBarEl = this.root.querySelector('#hud-boss-bar');
    this.bossNameEl = this.root.querySelector('#hud-boss-name');
    this.bossPipsEl = this.root.querySelector('#hud-boss-pips');
    this.bossCoreFillEl = this.root.querySelector('#hud-boss-core-fill');
    this.guideCardEl = this.root.querySelector('#hud-guide-card');
    this.guideTitleEl = this.root.querySelector('#hud-guide-title');
    this.guideBodyEl = this.root.querySelector('#hud-guide-body');
    this.guideSkipBtn = this.root.querySelector('#hud-guide-skip');
    this.tetherLabelEl = this.root.querySelector('#hud-tether-label');
    this.tetherWeightEl = this.root.querySelector('#hud-tether-weight');
    this.pulseReadyEl = this.root.querySelector('#hud-pulse-ready');
    this.boostFillEl = this.root.querySelector('#hud-boost-fill');
    this.toastEl = this.root.querySelector('#hud-toast');
    this.edgeLootEl = this.root.querySelector('#edge-loot');
    this.edgeLootLabelEl = this.root.querySelector('#edge-loot-label');
    this.edgePortalEl = this.root.querySelector('#edge-portal');
    this.popupsContainer = this.root.querySelector('#world-popups');

    this.guideSkipBtn?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      audio.play('ui_click');
      this.cb.onDismissGuide();
      if (this.guideCardEl) this.guideCardEl.style.display = 'none';
    });

    this.root.querySelector('[data-act="mute"]')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      audio.play('ui_click');
      this.cb.onToggleMute();
      const btn = this.root.querySelector('[data-act="mute"]');
      if (btn) btn.textContent = audio.isMuted() ? t('mute') : t('sfx');
    });
    this.root.querySelector('[data-act="pause"]')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      audio.play('ui_click');
      this.cb.onTogglePause();
    });
  }

  private bindRewardButtons(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-reward]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.play('ui_click');
        btn.disabled = true;
        this.cb.onReward?.(btn.dataset.reward as RewardKind, btn.dataset.arg || undefined);
      });
    });
    this.root.querySelector('[data-act="daily"]')?.addEventListener('click', () => {
      audio.play('cash');
      this.cb.onClaimDaily?.();
    });
  }

  /** Short floating message (reward received, no ad available, …). */
  toast(msg: string, good = true): void {
    const el = document.createElement('div');
    el.className = `hud-toast ${good ? 'good' : 'bad'}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2200);
    setTimeout(() => el.remove(), 2700);
  }

  private renderMissionsModal(save: SaveData): string {
    const unlockedCount = HEIST_LEVELS.filter((l) => isLevelUnlocked(save, l.id)).length;
    const clearedCount = save.completedLevels.length;
    const pack = getCampaignPack(getLanguage());

    const activeSector = SECTOR_TABS.find((s) => s.id === this.missionFilter) ?? null;
    const startIdx = activeSector ? activeSector.start : 0;
    const endIdx = activeSector ? Math.min(activeSector.end, HEIST_LEVELS.length) : HEIST_LEVELS.length;

    const tabsHtml = [
      ...SECTOR_TABS.map((sec) => {
        const slice = HEIST_LEVELS.slice(sec.start, Math.min(sec.end, HEIST_LEVELS.length));
        const allCleared = slice.length > 0 && slice.every((l) => save.completedLevels.includes(l.id));
        return `
        <button class="mission-tab ${this.missionFilter === sec.id ? 'active' : ''} ${allCleared ? 'tab-done' : ''}" data-mfilter="${sec.id}">
          ${allCleared ? '★ ' : ''}${sec.label}
        </button>`;
      }),
      `<button class="mission-tab ${this.missionFilter === 'all' ? 'active' : ''}" data-mfilter="all">${t('tabAll')}</button>`,
    ].join('');

    let sectorBannerHtml = '';
    if (activeSector) {
      const secKey = `sec${activeSector.secNum}` as keyof typeof pack.sectors;
      const secInfo = pack.sectors[secKey];
      const slice = HEIST_LEVELS.slice(startIdx, endIdx);
      const secCleared = slice.filter((l) => save.completedLevels.includes(l.id)).length;
      sectorBannerHtml = `
        <div class="sector-info-banner">
          <div>
            <div class="sector-info-title">${pack.sectorLabel.replace('{n}', String(activeSector.secNum))} • ${secInfo.name}</div>
            <div class="sector-info-sub">${secInfo.highlight}</div>
          </div>
          <span class="sector-cleared-pill">${pack.sectorCleared.replace('{c}', String(secCleared)).replace('{t}', String(slice.length))}</span>
        </div>
      `;
    }

    const cards = HEIST_LEVELS.slice(startIdx, endIdx)
      .map((lvl, relIdx) => {
        const idx = startIdx + relIdx;
        const unlocked = isLevelUnlocked(save, lvl.id);
        const done = save.completedLevels.includes(lvl.id);
        const best = save.bestLevelCash[lvl.id] ?? 0;
        const isSelected = unlocked && save.selectedLevelId === lvl.id;
        const isBoss = Boolean(lvl.boss);
        const isExtreme = idx >= 24;
        const themeLabel = tTag(lvl.tag ?? (lvl.endless ? 'ENDLESS' : isBoss ? 'BOSS' : lvl.theme.toUpperCase()));
        const targetCount = lvl.loot.filter((l) => l.isTarget).length + (isBoss ? 1 : 0);
        const prevLvl = idx > 0 ? HEIST_LEVELS[idx - 1] : null;
        const prevTitle = prevLvl ? tLevelTitle(prevLvl.id, prevLvl.title) : '';

        const locTitle = tLevelTitle(lvl.id, lvl.title);
        const locSub = tLevelSubtitle(lvl.id, lvl.subtitle);

        const statusTag = !unlocked
          ? `🔒 ${t('statusLocked')}`
          : done
          ? `★ ${t('statusCleared')}`
          : t('statusUnlocked');

        return `
        <div class="heist-card ${isSelected ? 'selected' : ''} ${isBoss && unlocked ? 'boss-card' : ''} ${isExtreme && !isBoss && unlocked ? 'extreme-card' : ''} ${!unlocked ? 'locked' : ''}">
          <div>
            <div class="card-tag" style="${!unlocked ? 'color:#64748b;' : isBoss || isExtreme ? 'color:#dc2626;' : ''}">${t('lvlPrefix')} ${idx + 1} • ${themeLabel} • ${lvl.durationSec}s • ${statusTag}</div>
            <div class="card-name">${locTitle}</div>
            <div class="card-desc">${unlocked ? locSub : t('unlockHint', { n: idx, title: prevTitle })}</div>
          </div>
          <div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:13px;color:${unlocked ? '#d97706' : '#64748b'};margin-bottom:8px;">
              ${
                !unlocked
                  ? t('unlockShort')
                  : lvl.endless
                  ? `${t('bestScore')}: $${save.survivalBestScore.toLocaleString()} (W${save.survivalBestWave})`
                  : isBoss
                  ? t('bossCoreBest', { b: best.toLocaleString() })
                  : t('targetsBest', { t: targetCount, b: best.toLocaleString() })
              }
            </div>
            ${
              unlocked
                ? `<button class="${isBoss ? 'btn-heist' : isExtreme ? 'btn-arena' : 'btn-green'}" style="width:100%;padding:9px 12px;font-size:14px;" data-launch="${lvl.id}">
                    ${isBoss ? t('fightBoss') : t('deployHeist')}
                  </button>`
                : `<button class="btn-ghost" style="width:100%;padding:9px 12px;font-size:13px;opacity:0.7;cursor:not-allowed;" disabled>
                    🔒 ${t('statusLocked')}
                  </button>`
            }
          </div>
        </div>
      `;
      })
      .join('');

    return `
      <div class="modal-wrap">
        <div class="toy-plate-light modal-panel">
          <div class="modal-header">
            <div>
              <div class="card-tag">${t('contractSelect', { u: unlockedCount, t: HEIST_LEVELS.length, c: clearedCount })}</div>
              <h2 class="modal-title">${t('heistMissions')}</h2>
            </div>
            <div class="modal-header-right">
              <span class="cash-val">$${save.cash.toLocaleString()}</span>
              <button class="btn-ghost" data-close-modal>${t('close')}</button>
            </div>
          </div>

          <div class="mission-tabs">${tabsHtml}</div>

          <div class="modal-scroll">
            ${sectorBannerHtml}
            <div class="arena-mode-banner">
              <div>
                <div class="card-tag" style="color:#dc2626;">${t('arenaBannerTitle')}</div>
                <div class="card-desc" style="font-weight:700;color:#1e293b;">
                  ${t('arenaBannerSub', { w: save.arenaBestWave, s: save.arenaBestScore.toLocaleString() })}
                </div>
              </div>
              <button class="btn-arena" data-launch="${FIGHT_ARENA_LEVEL.id}">${t('enterArena')}</button>
            </div>
            <div class="card-grid">${cards}</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGarageModal(save: SaveData): string {
    const ad = this.cb.getAdState?.();
    const upgradeCards = UPGRADES.map((u) => {
      const lvl = save.upgrades[u.key] ?? 1;
      const maxed = lvl >= u.maxLevel;
      const cost = getUpgradeCost(u, lvl);
      const canBuy = !maxed && save.cash >= cost;
      const uLoc = tUpgrade(u.key);
      const pips = Array.from({ length: u.maxLevel }, (_, i) =>
        `<div class="pip ${i < lvl ? 'filled' : ''}"></div>`
      ).join('');
      return `
        <div class="heist-card">
          <div>
            <div class="card-tag">${t('levelWord')} ${lvl} / ${u.maxLevel}</div>
            <div class="card-name">${uLoc.name}</div>
            <div class="pip-row">${pips}</div>
            <div class="card-desc">${uLoc.desc}</div>
          </div>
          <div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:13px;color:#0284c7;margin-bottom:8px;">
              ${uLoc.stat(lvl)}
            </div>
            <button class="btn-cyan" style="width:100%;" data-upgrade="${u.key}" ${canBuy ? '' : 'disabled'}>
              ${maxed ? t('maxedOut') : t('upgradeCost', { c: cost.toLocaleString() })}
            </button>
            ${
              ad?.enabled && !maxed && !canBuy && ad.freeUpgradesLeft > 0
                ? rewardBtn('freeUpgrade', t('rwFreeUpgrade', { n: ad.freeUpgradesLeft }), u.key, 'small')
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    const perkCards = PERKS.map((pk) => {
      const unlocked = save.unlockedPerks.includes(pk.id);
      const active = unlocked && save.activePerks.includes(pk.id);
      const canBuy = !unlocked && save.cash >= pk.cost;
      const pLoc = tPerk(pk.id);
      return `
        <div class="heist-card ${active ? 'perk-active' : ''}">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="width:14px;height:14px;background:${pk.accent};display:inline-block;border:2px solid #0f172a;border-radius:999px;"></span>
              <span class="card-tag">${active ? t('perkActive') : unlocked ? t('perkInactive') : t('tacticalPerks')}</span>
            </div>
            <div class="card-name">${pLoc.name}</div>
            <div class="card-desc">${pLoc.desc}</div>
          </div>
          <button class="${active ? 'btn-cyan' : unlocked ? 'btn-ghost' : 'btn-heist'}" style="width:100%;padding:9px 12px;font-size:13px;" data-perk="${pk.id}" ${unlocked || canBuy ? '' : 'disabled'}>
            ${active ? t('deactivatePerk') : unlocked ? t('activatePerk') : t('unlockPerk', { c: pk.cost.toLocaleString() })}
          </button>
        </div>
      `;
    }).join('');

    const skinCards = SKINS.map((sk) => {
      const unlocked = save.unlockedSkins.includes(sk.id);
      const equipped = save.equippedSkin === sk.id;
      const canBuy = !unlocked && save.cash >= sk.cost;
      const sLoc = tSkin(sk.id);
      return `
        <div class="heist-card ${equipped ? 'equipped' : ''}">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="width:16px;height:16px;background:${sk.swatch};display:inline-block;border:2px solid #0f172a;border-radius:4px;"></span>
              <span class="card-tag">${equipped ? t('equipped') : unlocked ? t('owned') : t('cosmeticShell')}</span>
            </div>
            <div class="card-name">${sLoc.name}</div>
            <div class="card-desc">${sLoc.desc}</div>
          </div>
          <div class="skin-btns">
            <button class="${equipped ? 'btn-ghost' : 'btn-heist'}" style="width:100%;padding:9px 12px;font-size:14px;" data-skin="${sk.id}" ${unlocked || canBuy ? '' : 'disabled'}>
              ${equipped ? t('equipped') : unlocked ? t('equipShell') : t('unlockSkin', { c: sk.cost.toLocaleString() })}
            </button>
            ${
              ad?.enabled && !unlocked && sk.adViews
                ? rewardBtn('skinAd', t('rwSkinAds', { a: save.adSkinProgress[sk.id] ?? 0, b: sk.adViews }), sk.id, 'small')
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="modal-wrap">
        <div class="toy-plate-light modal-panel">
          <div class="modal-header">
            <div>
              <div class="card-tag">${t('droneWorkshop')}</div>
              <h2 class="modal-title">${t('upgradesSkinsTitle')}</h2>
            </div>
            <div class="modal-header-right">
              <span class="cash-val">$${save.cash.toLocaleString()}</span>
              <button class="btn-ghost" data-close-modal>${t('done')}</button>
            </div>
          </div>
          <div class="modal-scroll">
            ${
              ad?.enabled && ad.cashAdReady
                ? `<div class="card-tag">${t('rewardsTitle')}</div><div class="reward-row garage">${rewardBtn('cash', t('rwCash', { c: ad.adCash.toLocaleString() }), '', 'gold')}</div>`
                : ''
            }
            <div class="card-tag">${t('hardwareUpgrades')}</div>
            <div class="upgrades-grid">${upgradeCards}</div>
            <div class="card-tag" style="margin-top:4px;">${t('tacticalPerks')}</div>
            <div class="perks-grid">${perkCards}</div>
            <div class="card-tag" style="margin-top:4px;">${t('droneChassisSkins')}</div>
            <div class="garage-grid">${skinCards}</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderLanguageModal(save: SaveData): string {
    const activeLang = getLanguage();
    const langCards = LANGUAGES.map((l) => {
      const selected = l.code === activeLang;
      return `
        <button class="lang-card ${selected ? 'selected' : ''}" data-lang-pick="${l.code}">
          <span class="lang-native" lang="${l.code}">${l.nativeLabel}</span>
          <span class="lang-en">${l.label} (${l.code.toUpperCase()})</span>
        </button>
      `;
    }).join('');

    return `
      <div class="modal-wrap">
        <div class="toy-plate-light modal-panel lang-modal-panel">
          <div class="modal-header">
            <div style="min-width:0;flex:1 1 auto;">
              <div class="card-tag">${t('multiLanguage')}</div>
              <h2 class="modal-title">${t('selectLanguage')}</h2>
            </div>
            <div class="modal-header-right">
              <button class="btn-ghost" data-close-modal>${t('close')}</button>
            </div>
          </div>
          <div class="modal-scroll">
            <div class="lang-grid">${langCards}</div>
          </div>
        </div>
      </div>
    `;
    void save;
  }

  private bindTitleButtons(selectedLevelId: string): void {
    this.root.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.cb.onStartHeist(selectedLevelId);
    });
    this.root.querySelector('[data-act="missions"]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.missionFilter = getFilterTabForLevel(selectedLevelId);
      this.modal = 'missions';
      this.lastModal = 'none';
      this.cb.onSelectLevel(selectedLevelId);
    });
    this.root.querySelector('[data-act="arena"]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.cb.onStartHeist(FIGHT_ARENA_LEVEL.id);
    });
    this.root.querySelector('[data-act="garage"]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.modal = 'garage';
      this.lastModal = 'none';
      this.cb.onSelectLevel(selectedLevelId);
    });
    this.root.querySelector('[data-act="lang"]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.modal = 'language';
      this.lastModal = 'none';
      this.cb.onSelectLevel(selectedLevelId);
    });
    this.root.querySelector('[data-act="mute"]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.cb.onToggleMute();
    });
    this.bindRewardButtons();
  }

  private bindModalButtons(save: SaveData): void {
    this.bindRewardButtons();
    this.root.querySelector('[data-close-modal]')?.addEventListener('click', () => {
      audio.play('ui_click');
      this.modal = 'none';
      this.renderStatic(save, this.lastScreen);
    });

    this.root.querySelectorAll('[data-mfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.play('ui_click');
        this.missionFilter = (btn as HTMLElement).dataset.mfilter as MissionFilterTab;
        this.renderStatic(save, this.lastScreen);
      });
    });

    this.root.querySelectorAll('[data-launch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.launch!;
        if (!isLevelUnlocked(save, id)) return;
        audio.play('ui_click');
        this.modal = 'none';
        this.summary = null;
        this.cb.onStartHeist(id);
      });
    });

    this.root.querySelectorAll('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.upgrade as UpgradeKey;
        this.cb.onBuyUpgrade(key);
      });
    });

    this.root.querySelectorAll('[data-perk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.perk as PerkId;
        this.cb.onTogglePerk(id);
      });
    });

    this.root.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.skin as SkinId;
        audio.play('ui_click');
        this.cb.onSelectSkin(id);
      });
    });

    this.root.querySelectorAll('[data-lang-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = (btn as HTMLElement).dataset.langPick as LangCode;
        audio.play('ui_click');
        setLanguage(code);
        this.cb.onLanguageChange?.();
        this.modal = 'none';
        this.renderStatic(save, this.lastScreen);
      });
    });
  }
}
