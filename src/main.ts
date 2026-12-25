import './styles.css';
import { RetroAudio } from './audio/synth';
import { GameEngine } from './engine/game';
import { Direction, LevelDefinition, SaveData, ToolId, WorldId } from './engine/types';
import { ALL_LEVELS, getNextMainLevelId, getWorldLevels, LEVEL_BY_ID, WORLDS } from './levels';
import { GameRenderer } from './render/renderer';
import {
  createDefaultSave,
  loadSaveData,
  persistSaveData,
  unlockAllForExplorerMode,
} from './ui/storage';

type Screen = 'title' | 'worldmap' | 'play';

class DiamondRushApp {
  private root: HTMLElement;
  private save: SaveData = createDefaultSave();
  private audio = new RetroAudio();
  private screen: Screen = 'title';
  private selectedWorld: WorldId = 'angkor';

  private engine: GameEngine | null = null;
  private renderer: GameRenderer | null = null;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private paused = false;
  private modal: 'none' | 'help' | 'pause' | 'clear' | 'secret_clear' | 'dead' | 'victory' = 'none';
  private toastText = '';
  private toastTimer = 0;
  private pressedDirs: Direction[] = [];
  private hudDirty = true;

  constructor(root: HTMLElement) {
    this.root = root;
    this.bindGlobalKeys();
  }

  async init(): Promise<void> {
    this.save = await loadSaveData();
    this.audio.setMuted(this.save.settings.muted);
    this.renderScreen();
  }

  private showToast(msg: string, duration = 2.6): void {
    this.toastText = msg;
    this.toastTimer = duration;
    this.updateToastDom();
  }

  private updateToastDom(): void {
    const el = this.root.querySelector<HTMLElement>('#toast-banner');
    if (!el) return;
    if (this.toastTimer > 0 && this.toastText) {
      el.textContent = this.toastText;
      el.style.display = 'block';
    } else {
      el.style.display = 'none';
    }
  }

  private startLevel(levelId: string): void {
    const def = LEVEL_BY_ID[levelId];
    if (!def) return;

    this.audio.unlock();
    this.selectedWorld = def.world;
    this.engine = new GameEngine(def, {
      unlockedTools: this.save.unlockedTools,
      maxHp: this.save.maxHp,
    });
    this.screen = 'play';
    this.paused = false;
    this.modal = 'none';
    this.pressedDirs = [];
    this.toastText = '';
    this.toastTimer = 0;

    this.renderScreen();

    const canvas = this.root.querySelector<HTMLCanvasElement>('#game-canvas')!;
    this.renderer = new GameRenderer(canvas);
    this.renderer.resetForLevel();

    this.audio.playMusic(def.isBoss ? 'boss' : def.world);
    this.lastFrameTime = performance.now();
    this.stopLoop();
    this.loop(this.lastFrameTime);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.screen === 'play' && this.engine && this.renderer) {
      if (!this.paused && this.modal === 'none') {
        this.engine.update(dt);
        const events = this.engine.drainEvents();
        if (events.length > 0) {
          this.renderer.ingestEvents(this.engine, events);
          for (const ev of events) {
            this.audio.playEvent(ev);
            this.handleEventFeedback(ev);
          }
          this.hudDirty = true;
        }
        if (this.toastTimer > 0) {
          this.toastTimer = Math.max(0, this.toastTimer - dt);
          if (this.toastTimer === 0) this.updateToastDom();
        }
        this.checkEndConditions();
      }

      this.renderer.render(this.engine, dt);
      if (this.hudDirty) {
        this.updateHudDom();
        this.hudDirty = false;
      }
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private handleEventFeedback(ev: ReturnType<GameEngine['drainEvents']>[number]): void {
    if (ev.type === 'secret_reveal') {
      this.showToast('✨ 发现隐藏密室！');
    } else if (ev.type === 'checkpoint') {
      this.showToast('💠 存档点已激活，生命值已回复');
    } else if (ev.type === 'tool_pickup') {
      const names: Record<string, string> = {
        compass: '指南针（探测隐藏密室与宝藏）',
        hammer: '神秘铁锤（砸碎裂纹砖墙与晕眩敌人）',
        hook: '神秘抓钩（隔空拉动石块、机关与钻石）',
      };
      const tool = ev.meta as ToolId;
      if (tool && !this.save.unlockedTools.includes(tool)) {
        this.save.unlockedTools.push(tool);
        persistSaveData(this.save);
      }
      this.showToast(`🗝️ 获得神秘道具：${names[ev.meta ?? ''] ?? ev.meta}`, 4.0);
    } else if (ev.type === 'compass') {
      this.showToast(`🧭 指南针感应到：${ev.meta ?? '目标'}`, 3.0);
    } else if (ev.type === 'boss_defeat') {
      this.showToast('🏆 Boss 已被击败！快拾取神圣元素钻石！', 4.5);
    }
  }

  private checkEndConditions(): void {
    if (!this.engine || this.modal !== 'none') return;
    if (this.engine.status === 'cleared') {
      this.onStageCleared(false);
    } else if (this.engine.status === 'secret_cleared') {
      this.onStageCleared(true);
    } else if (this.engine.status === 'dead') {
      this.modal = 'dead';
      this.renderModalOverlay();
    }
  }

  private onStageCleared(viaSecretExit: boolean): void {
    if (!this.engine) return;
    const lvl = this.engine.level;
    const prev = this.save.progress[lvl.id];

    const gainedPurple = Math.max(0, this.engine.purpleCollected - (prev?.bestPurple ?? 0));
    this.save.purpleBank += gainedPurple;

    this.save.progress[lvl.id] = {
      cleared: true,
      bestPurple: Math.max(prev?.bestPurple ?? 0, this.engine.purpleCollected),
      totalPurple: this.engine.purpleTotal,
      bestRed: Math.max(prev?.bestRed ?? 0, this.engine.redCollected),
      totalRed: this.engine.redTotal,
      secretExitFound: Boolean(prev?.secretExitFound || viaSecretExit),
    };

    // Persist newly picked up tools
    for (const t of this.engine.newlyUnlockedTools) {
      if (!this.save.unlockedTools.includes(t)) {
        this.save.unlockedTools.push(t);
      }
    }

    // Unlock next main level
    const nextMain = getNextMainLevelId(lvl.id);
    if (nextMain && !this.save.unlockedLevels.includes(nextMain)) {
      this.save.unlockedLevels.push(nextMain);
    }

    // Unlock secret level if exited via secret portal
    if (viaSecretExit && lvl.secretExitTargetId) {
      if (!this.save.unlockedLevels.includes(lvl.secretExitTargetId)) {
        this.save.unlockedLevels.push(lvl.secretExitTargetId);
      }
    }

    // Award elemental relic diamond on Boss clear!
    let allRelicsJustCompleted = false;
    if (lvl.isBoss && lvl.bossKind) {
      const hadAll = this.save.relics.fire && this.save.relics.silver && this.save.relics.ice;
      if (lvl.bossKind === 'anaconda') this.save.relics.fire = true;
      if (lvl.bossKind === 'teutonic_knight') this.save.relics.silver = true;
      if (lvl.bossKind === 'yeti') this.save.relics.ice = true;
      const hasAllNow = this.save.relics.fire && this.save.relics.silver && this.save.relics.ice;
      if (!hadAll && hasAllNow) allRelicsJustCompleted = true;
    }

    persistSaveData(this.save);
    this.audio.playMusic('victory');

    if (allRelicsJustCompleted) {
      this.modal = 'victory';
    } else if (viaSecretExit) {
      this.modal = 'secret_clear';
    } else {
      this.modal = 'clear';
    }
    this.renderModalOverlay();
  }

  private bindGlobalKeys(): void {
    const keyToDir = (code: string): Direction | null => {
      if (code === 'ArrowUp' || code === 'KeyW') return 'up';
      if (code === 'ArrowDown' || code === 'KeyS') return 'down';
      if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
      if (code === 'ArrowRight' || code === 'KeyD') return 'right';
      return null;
    };

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (this.screen !== 'play' || !this.engine) return;

      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.modal === 'none') {
          this.paused = true;
          this.modal = 'pause';
          this.renderModalOverlay();
        } else if (this.modal === 'pause' || this.modal === 'help') {
          this.paused = false;
          this.modal = 'none';
          this.renderModalOverlay();
        }
        return;
      }

      if (this.paused || this.modal !== 'none') return;

      const dir = keyToDir(e.code);
      if (dir) {
        e.preventDefault();
        if (e.repeat) return;
        if (!this.pressedDirs.includes(dir)) {
          this.pressedDirs.unshift(dir);
        }
        this.engine.setHeldDirection(this.pressedDirs[0]);
        this.engine.requestStep(dir);
        return;
      }

      if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyF') {
        e.preventDefault();
        this.engine.activateTool();
        this.hudDirty = true;
      } else if (e.code === 'KeyX') {
        e.preventDefault();
        if (this.engine.unlockedTools.has('hook')) {
          this.engine.activateTool('hook');
        } else {
          this.engine.activateTool();
        }
        this.hudDirty = true;
      } else if (e.code === 'Tab' || e.code === 'KeyQ') {
        e.preventDefault();
        this.engine.cycleTool();
        this.hudDirty = true;
      } else if (e.code === 'Digit1') {
        if (this.engine.selectTool('compass')) {
          this.engine.activateTool('compass');
          this.hudDirty = true;
        }
      } else if (e.code === 'Digit2') {
        this.engine.selectTool('hammer');
        this.hudDirty = true;
      } else if (e.code === 'Digit3') {
        this.engine.selectTool('hook');
        this.hudDirty = true;
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        if (e.shiftKey) {
          this.engine.restartStage();
          this.showToast('🔄 已重置本关');
        } else {
          this.engine.respawnAtCheckpoint();
          this.showToast(this.engine.hasCheckpoint() ? '💠 已回到最近存档点' : '🔄 已回到关卡起点');
        }
        this.hudDirty = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      const dir = keyToDir(e.code);
      if (!dir) return;
      this.pressedDirs = this.pressedDirs.filter((d) => d !== dir);
      if (this.engine) {
        this.engine.setHeldDirection(this.pressedDirs[0] ?? null);
      }
    });

    window.addEventListener('blur', () => {
      this.pressedDirs = [];
      if (this.engine) {
        this.engine.setHeldDirection(null);
      }
    });
  }

  private renderScreen(): void {
    if (this.screen === 'title') {
      this.stopLoop();
      this.renderTitleScreen();
    } else if (this.screen === 'worldmap') {
      this.stopLoop();
      this.renderWorldMap();
    } else {
      this.renderPlayScreen();
    }
  }

  private renderTitleScreen(): void {
    const clearedCount = Object.values(this.save.progress).filter((p) => p.cleared).length;
    const redTotalFound = Object.values(this.save.progress).reduce((a, p) => a + p.bestRed, 0);
    const totalReds = ALL_LEVELS.reduce(
      (a, l) => a + l.map.join('').split('').filter((c) => c === 'R').length,
      0
    );

    const continueLevelId = this.getLatestUnlockedMainId();

    this.root.innerHTML = `
      <div class="title-screen">
        <div class="title-emblem">
          <svg width="58" height="58" viewBox="0 0 32 32" aria-hidden="true">
            <polygon points="16,3 28,12 16,29 4,12" fill="#be123c" stroke="#fda4af" stroke-width="1.2"/>
            <polygon points="16,5 25,12 16,26 7,12" fill="#f43f5e"/>
            <polygon points="16,5 21,12 11,12" fill="#ffe4e6"/>
          </svg>
        </div>

        <div class="title-heading">
          <h1>钻石狂潮</h1>
          <div class="en-sub">DIAMOND RUSH · 40 STAGES REMAKE</div>
          <p class="tagline">重温 2006 塞班经典探险解谜 —— 吴哥窟 · 巴伐利亚城堡 · 西藏冰窟</p>
        </div>

        <div class="title-actions">
          <button class="btn btn-primary" id="btn-start">
            ${clearedCount > 0 ? '▶ 继续冒险' : '▶ 开始新冒险'}
          </button>
          <button class="btn btn-secondary" id="btn-worldmap">🗺️ 世界地图与 40 关选关</button>
          <button class="btn btn-secondary" id="btn-help">📖 操作与道具说明</button>
          <button class="btn btn-secondary" id="btn-mute">
            ${this.save.settings.muted ? '🔇 音效：已静音（点击开启）' : '🔊 音效：已开启（点击静音）'}
          </button>
        </div>

        <div class="title-stats">
          <span>通关进度：<strong>${clearedCount} / ${ALL_LEVELS.length}</strong></span>
          <span>红钻收集：<strong>${redTotalFound} / ${totalReds}</strong></span>
          <span>圣物钻石：<strong>${[this.save.relics.fire, this.save.relics.silver, this.save.relics.ice].filter(Boolean).length} / 3</strong></span>
        </div>
      </div>
      <div id="modal-root"></div>
    `;

    this.root.querySelector('#btn-start')!.addEventListener('click', () => {
      this.audio.unlock();
      this.startLevel(continueLevelId);
    });
    this.root.querySelector('#btn-worldmap')!.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMusic('menu');
      this.screen = 'worldmap';
      this.renderScreen();
    });
    this.root.querySelector('#btn-help')!.addEventListener('click', () => {
      this.modal = 'help';
      this.renderModalOverlay();
    });
    this.root.querySelector('#btn-mute')!.addEventListener('click', () => {
      this.save.settings.muted = !this.save.settings.muted;
      this.audio.setMuted(this.save.settings.muted);
      persistSaveData(this.save);
      this.renderTitleScreen();
    });
  }

  private getLatestUnlockedMainId(): string {
    const main = ALL_LEVELS.filter((l) => !l.isSecret);
    for (let i = main.length - 1; i >= 0; i--) {
      if (this.save.unlockedLevels.includes(main[i].id)) {
        return main[i].id;
      }
    }
    return 'angkor-1';
  }

  private renderWorldMap(): void {
    const { main, secrets } = getWorldLevels(this.selectedWorld);
    const hpUpgradeCost = this.save.maxHp === 3 ? 25 : this.save.maxHp === 4 ? 50 : 0;
    const allUnlocked = this.save.unlockedLevels.length >= ALL_LEVELS.length;

    const renderCard = (lvl: LevelDefinition) => {
      const unlocked = this.save.unlockedLevels.includes(lvl.id);
      const prog = this.save.progress[lvl.id];
      const classes = [
        'level-card',
        prog?.cleared ? 'cleared' : '',
        lvl.isBoss ? 'boss-card' : '',
        lvl.isSecret ? 'secret-card' : '',
      ].join(' ');

      const badge = lvl.isBoss
        ? 'BOSS'
        : lvl.isSecret
        ? `隐藏 S${lvl.index}`
        : `第 ${lvl.index} 关`;

      const statusIcon = !unlocked ? '🔒' : prog?.cleared ? '✅' : '▶';
      const redsInMap = lvl.map.join('').split('').filter((c) => c === 'R').length;
      const purplesInMap = lvl.map.join('').split('').filter((c) => c === 'd').length;

      return `
        <button class="${classes}" data-level="${lvl.id}" ${unlocked ? '' : 'disabled'}>
          <div class="lc-top">
            <span>${badge}</span>
            <span>${statusIcon}</span>
          </div>
          <div class="lc-title">${lvl.title}</div>
          <div class="lc-meta">
            ${!lvl.isBoss ? `<span>💜 ${prog?.bestPurple ?? 0}/${purplesInMap}</span>` : '<span>⚔️ 守护者决战</span>'}
            ${redsInMap > 0 ? `<span>❤️ ${prog?.bestRed ?? 0}/${redsInMap}</span>` : ''}
            ${lvl.secretExitTargetId ? `<span>${prog?.secretExitFound ? '🌀 暗门已开' : '🌀 含隐藏门'}</span>` : ''}
          </div>
        </button>
      `;
    };

    this.root.innerHTML = `
      <div class="worldmap-screen">
        <header class="wm-header">
          <div class="wm-title-group">
            <button class="btn btn-secondary btn-sm" id="btn-back-title">← 返回标题</button>
            <h2>探险世界地图 · 共 40 关</h2>
          </div>
          <div class="relic-bar">
            <span class="relic-pill ${this.save.relics.fire ? 'obtained' : ''}">🔥 火之钻石</span>
            <span class="relic-pill ${this.save.relics.silver ? 'obtained' : ''}">⚔️ 银之钻石</span>
            <span class="relic-pill ${this.save.relics.ice ? 'obtained' : ''}">❄️ 冰之钻石</span>
          </div>
        </header>

        <div class="wm-tabs">
          ${WORLDS.map(
            (w) => `
            <button class="world-tab ${w.id === this.selectedWorld ? 'active' : ''}" data-world="${w.id}" style="background:${w.bgGradient}">
              <div class="wt-name" style="color:${w.accentColor}">${w.name}</div>
              <div class="wt-sub">${w.subtitle}</div>
            </button>
          `
          ).join('')}
        </div>

        <div class="wm-body">
          <div class="camp-panel">
            <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:13px;">
              <span>💜 紫钻储备：<strong>${this.save.purpleBank}</strong></span>
              <span>❤️ 最大生命：<strong>${this.save.maxHp} / 5</strong></span>
              <span>🗝️ 已获道具：<strong>${
                this.save.unlockedTools.length > 0
                  ? this.save.unlockedTools
                      .map((t) => (t === 'compass' ? '🧭指南针' : t === 'hammer' ? '🔨铁锤' : '🪝抓钩'))
                      .join(' · ')
                  : '暂无（探索关卡拾取）'
              }</strong></span>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${
                hpUpgradeCost > 0
                  ? `<button class="btn btn-primary btn-sm" id="btn-upgrade-hp" ${
                      this.save.purpleBank < hpUpgradeCost ? 'disabled' : ''
                    }>❤️ 升级生命上限 (${hpUpgradeCost} 紫钻)</button>`
                  : `<span style="font-size:12px;color:#34d399;font-weight:700;">❤️ 生命上限已满</span>`
              }
              ${
                !allUnlocked
                  ? `<button class="btn btn-secondary btn-sm" id="btn-unlock-all">🔓 解锁全部 40 关与三道具（自由怀旧模式）</button>`
                  : `<span style="font-size:12px;color:#fbbf24;font-weight:700;">✨ 全部 40 关已开放</span>`
              }
            </div>
          </div>

          <div>
            <div class="section-label">
              <span>主线关卡与章节 Boss</span>
              <span>点击任意已解锁关卡立即进入</span>
            </div>
            <div class="level-grid">
              ${main.map(renderCard).join('')}
            </div>
          </div>

          <div>
            <div class="section-label">
              <span>隐藏关卡（在主线中寻找隐藏传送门解锁）</span>
              <span>共 ${secrets.length} 关</span>
            </div>
            <div class="level-grid">
              ${secrets.map(renderCard).join('')}
            </div>
          </div>
        </div>
      </div>
      <div id="modal-root"></div>
    `;

    this.root.querySelector('#btn-back-title')!.addEventListener('click', () => {
      this.screen = 'title';
      this.renderScreen();
    });

    this.root.querySelectorAll<HTMLButtonElement>('.world-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedWorld = btn.dataset.world as WorldId;
        this.renderWorldMap();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('.level-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.level;
        if (id) this.startLevel(id);
      });
    });

    this.root.querySelector('#btn-upgrade-hp')?.addEventListener('click', () => {
      if (hpUpgradeCost > 0 && this.save.purpleBank >= hpUpgradeCost && this.save.maxHp < 5) {
        this.save.purpleBank -= hpUpgradeCost;
        this.save.maxHp++;
        persistSaveData(this.save);
        this.renderWorldMap();
      }
    });

    this.root.querySelector('#btn-unlock-all')?.addEventListener('click', () => {
      unlockAllForExplorerMode(this.save);
      persistSaveData(this.save);
      this.renderWorldMap();
    });
  }

  private renderPlayScreen(): void {
    const lvl = this.engine!.level;
    this.root.innerHTML = `
      <div class="game-screen">
        <div class="hud-bar">
          <div class="hud-group">
            <button class="btn btn-secondary btn-sm" id="btn-map">🗺️ 地图</button>
            <div class="hud-stage">
              <strong>${lvl.title}</strong>
              <span>${lvl.subtitle}</span>
            </div>
          </div>

          <div class="hud-group">
            <div class="hud-stat" id="hud-hp">❤️❤️❤️</div>
            <div class="hud-stat" id="hud-purple">💜 0/0</div>
            <div class="hud-stat" id="hud-red">💎 0/0</div>
          </div>

          <div class="hud-group" id="hud-tools">
            <button class="tool-slot" data-tool="compass" title="快捷键 1">🧭 指南针</button>
            <button class="tool-slot" data-tool="hammer" title="快捷键 2">🔨 铁锤</button>
            <button class="tool-slot" data-tool="hook" title="快捷键 3">🪝 抓钩</button>
          </div>

          <div class="hud-group">
            <button class="btn btn-secondary btn-sm" id="btn-respawn" title="回到最近存档点 (R)">💠 回档 (R)</button>
            <button class="btn btn-secondary btn-sm" id="btn-restart" title="重开本关 (Shift+R)">🔄 重开</button>
            <button class="btn btn-secondary btn-sm" id="btn-mute-play">${this.save.settings.muted ? '🔇' : '🔊'}</button>
            <button class="btn btn-secondary btn-sm" id="btn-pause">⏸</button>
          </div>
        </div>

        <div class="canvas-wrap">
          <canvas id="game-canvas"></canvas>
          <div class="boss-banner" id="boss-banner" style="display:none;">
            <div class="boss-banner-top">
              <span id="boss-name">BOSS</span>
              <span id="boss-hp-text">6 / 6</span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" id="boss-hp-fill" style="width:100%"></div>
            </div>
          </div>
          <div class="toast-banner" id="toast-banner" style="display:none;"></div>
        </div>

        <div class="hint-bar">
          <span>💡 ${lvl.hint ?? '收集足够紫钻开启神庙出口，探索暗墙发掘红钻！'}</span>
          <span>移动：方向键 / WASD · 使用道具：Space / Z / X · 切换：Q / 1-3 · 自杀回档：R</span>
        </div>
      </div>
      <div id="modal-root"></div>
    `;

    this.root.querySelector('#btn-map')!.addEventListener('click', () => {
      this.screen = 'worldmap';
      this.audio.playMusic('menu');
      this.renderScreen();
    });
    this.root.querySelector('#btn-respawn')!.addEventListener('click', () => {
      this.engine?.respawnAtCheckpoint();
      this.showToast(this.engine?.hasCheckpoint() ? '💠 已回到最近存档点' : '🔄 已回到关卡起点');
      this.hudDirty = true;
    });
    this.root.querySelector('#btn-restart')!.addEventListener('click', () => {
      this.engine?.restartStage();
      this.showToast('🔄 本关已重置');
      this.hudDirty = true;
    });
    this.root.querySelector('#btn-mute-play')!.addEventListener('click', () => {
      this.save.settings.muted = !this.save.settings.muted;
      this.audio.setMuted(this.save.settings.muted);
      persistSaveData(this.save);
      const b = this.root.querySelector('#btn-mute-play');
      if (b) b.textContent = this.save.settings.muted ? '🔇' : '🔊';
    });
    this.root.querySelector('#btn-pause')!.addEventListener('click', () => {
      this.paused = true;
      this.modal = 'pause';
      this.renderModalOverlay();
    });

    this.root.querySelectorAll<HTMLButtonElement>('.tool-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.tool as ToolId;
        if (this.engine && this.engine.selectTool(t)) {
          this.engine.activateTool(t);
          this.hudDirty = true;
        }
      });
    });

    this.updateHudDom();
  }

  private updateHudDom(): void {
    if (!this.engine) return;
    const hpEl = this.root.querySelector('#hud-hp');
    const purpEl = this.root.querySelector('#hud-purple');
    const redEl = this.root.querySelector('#hud-red');

    if (hpEl) {
      const full = '❤️'.repeat(this.engine.player.hp);
      const empty = '🖤'.repeat(Math.max(0, this.engine.player.maxHp - this.engine.player.hp));
      hpEl.textContent = full + empty;
    }
    if (purpEl) {
      const req = this.engine.getRequiredPurple();
      const ready = this.engine.isExitUnlocked();
      purpEl.textContent = this.engine.level.isBoss
        ? '⚔️ Boss 战'
        : `💜 ${this.engine.purpleCollected}/${req}${ready ? ' ✓' : ''}`;
    }
    if (redEl) {
      redEl.textContent = `♦️ ${this.engine.redCollected}/${this.engine.redTotal}`;
    }

    this.root.querySelectorAll<HTMLButtonElement>('.tool-slot').forEach((btn) => {
      const t = btn.dataset.tool as ToolId;
      const has = this.engine!.unlockedTools.has(t);
      btn.disabled = !has;
      btn.classList.toggle('active', has && this.engine!.player.activeTool === t);
    });

    const bossBanner = this.root.querySelector<HTMLElement>('#boss-banner');
    if (bossBanner) {
      const b = this.engine.boss;
      if (b && b.alive) {
        bossBanner.style.display = 'block';
        this.root.querySelector('#boss-name')!.textContent =
          `${b.name}${b.stunTimer > 0 ? '（晕眩破防！）' : ''}`;
        this.root.querySelector('#boss-hp-text')!.textContent = `${b.hp} / ${b.maxHp}`;
        this.root.querySelector<HTMLElement>('#boss-hp-fill')!.style.width = `${(b.hp / b.maxHp) * 100}%`;
      } else {
        bossBanner.style.display = 'none';
      }
    }
  }

  private renderModalOverlay(): void {
    const mount = this.root.querySelector<HTMLElement>('#modal-root');
    if (!mount) return;
    if (this.modal === 'none') {
      mount.innerHTML = '';
      return;
    }

    let html = '';
    if (this.modal === 'help') {
      html = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h3>📖 探险操作指南</h3>
            <div class="keys-table">
              <kbd>↑ ↓ ← →</kbd><span>或 <kbd>WASD</kbd> 控制探险家移动、割藤蔓与推石头/冰块</span>
              <kbd>Space</kbd><span>使用当前神秘道具（也可按 <kbd>Z</kbd> / <kbd>F</kbd>）</span>
              <kbd>1</kbd> / <kbd>2</kbd> / <kbd>3</kbd><span>快捷选择 🧭指南针 / 🔨神秘铁锤 / 🪝神秘抓钩</span>
              <kbd>X</kbd><span>快速发射抓钩隔空拉石、触发开关或钩取钻石</span>
              <kbd>R</kbd><span>防卡死自杀回档至最近蓝水晶存档点（<kbd>Shift+R</kbd> 重开本关）</span>
              <kbd>Esc</kbd><span>暂停 / 返回菜单</span>
            </div>
            <p style="font-size:13px;color:#94a3b8;">
              💡 小贴士：藤蔓/蛛网/薄雪能撑住上方巨石，切开即可制造落石砸杀怪物或砸穿脆岩；发现隐藏墙内的红钻与隐藏传送门可解锁全部 10 个隐藏关！
            </p>
            <div class="modal-actions">
              <button class="btn btn-primary" id="modal-close">我知道了</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.modal === 'pause') {
      html = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h3>⏸ 游戏已暂停</h3>
            <p style="text-align:center;">${this.engine?.level.title ?? ''} · ${this.engine?.level.subtitle ?? ''}</p>
            <div class="modal-actions">
              <button class="btn btn-primary" id="modal-resume">▶ 继续游戏</button>
              <button class="btn btn-secondary" id="modal-respawn">💠 回到存档点</button>
              <button class="btn btn-secondary" id="modal-restart">🔄 重开本关</button>
              <button class="btn btn-secondary" id="modal-help">📖 操作说明</button>
              <button class="btn btn-secondary" id="modal-map">🗺️ 返回地图</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.modal === 'dead') {
      html = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h3>💀 探险受挫</h3>
            <p style="text-align:center;">不要气馁！你可以直接从最近的蓝水晶存档点复活，或重新规划本关路线。</p>
            <div class="modal-actions">
              <button class="btn btn-primary" id="modal-respawn">💠 从存档点复活 (R)</button>
              <button class="btn btn-secondary" id="modal-restart">🔄 重开本关</button>
              <button class="btn btn-secondary" id="modal-map">🗺️ 返回世界地图</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.modal === 'clear' || this.modal === 'secret_clear') {
      const lvl = this.engine!.level;
      const nextId =
        this.modal === 'secret_clear' && lvl.secretExitTargetId
          ? lvl.secretExitTargetId
          : getNextMainLevelId(lvl.id);
      const nextLvl = nextId ? LEVEL_BY_ID[nextId] : null;
      const title =
        this.modal === 'secret_clear'
          ? '🌀 发现隐藏传送门！'
          : lvl.isBoss
          ? '🏆 章节 Boss 讨伐成功！'
          : '✨ 关卡通过！';
      const desc =
        this.modal === 'secret_clear' && nextLvl
          ? `恭喜开启隐藏通道，已永久解锁【${nextLvl.title}】！`
          : lvl.isBoss
          ? `你成功夺得了章节元素圣钻，通往新世界的大门已为你敞开！`
          : `探险家顺利通过了【${lvl.title}】！`;

      html = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h3>${title}</h3>
            <p style="text-align:center;">${desc}</p>
            <div class="modal-stats">
              <div class="modal-stat-box">
                <div class="label">紫钻收集</div>
                <div class="val" style="color:#c084fc">💜 ${this.engine!.purpleCollected} / ${this.engine!.purpleTotal}</div>
              </div>
              <div class="modal-stat-box">
                <div class="label">红钻收集</div>
                <div class="val" style="color:#fb7185">♦️ ${this.engine!.redCollected} / ${this.engine!.redTotal}</div>
              </div>
            </div>
            <div class="modal-actions">
              ${nextLvl ? `<button class="btn btn-primary" id="modal-next">▶ 前往：${nextLvl.title}</button>` : ''}
              <button class="btn btn-secondary" id="modal-replay">🔄 重玩本关</button>
              <button class="btn btn-secondary" id="modal-map">🗺️ 世界地图</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.modal === 'victory') {
      html = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h3>👑 传奇探险家 · 三圣钻集齐！</h3>
            <p style="text-align:center;">
              你已成功收集吴哥窟的「火之钻石」、巴伐利亚的「银之钻石」与西藏冰窟的「冰之钻石」，完美复原了古老圣物！
              你还可以继续在世界地图中挑战全部 10 个隐藏关，集齐每一颗红钻达成 100% 完美收藏！
            </p>
            <div class="modal-actions">
              <button class="btn btn-primary" id="modal-map">🗺️ 返回世界地图挑战隐藏关</button>
              <button class="btn btn-secondary" id="modal-title">🏠 返回主菜单</button>
            </div>
          </div>
        </div>
      `;
    }

    mount.innerHTML = html;

    mount.querySelector('#modal-close')?.addEventListener('click', () => {
      this.paused = false;
      this.modal = 'none';
      this.renderModalOverlay();
    });
    mount.querySelector('#modal-resume')?.addEventListener('click', () => {
      this.paused = false;
      this.modal = 'none';
      this.renderModalOverlay();
    });
    mount.querySelector('#modal-help')?.addEventListener('click', () => {
      this.modal = 'help';
      this.renderModalOverlay();
    });
    mount.querySelector('#modal-respawn')?.addEventListener('click', () => {
      this.engine?.respawnAtCheckpoint();
      this.paused = false;
      this.modal = 'none';
      this.renderModalOverlay();
      this.hudDirty = true;
    });
    mount.querySelector('#modal-restart')?.addEventListener('click', () => {
      this.engine?.restartStage();
      this.paused = false;
      this.modal = 'none';
      this.renderModalOverlay();
      this.hudDirty = true;
    });
    mount.querySelector('#modal-replay')?.addEventListener('click', () => {
      if (this.engine) this.startLevel(this.engine.level.id);
    });
    mount.querySelector('#modal-next')?.addEventListener('click', () => {
      if (!this.engine) return;
      const lvl = this.engine.level;
      const nextId =
        this.modal === 'secret_clear' && lvl.secretExitTargetId
          ? lvl.secretExitTargetId
          : getNextMainLevelId(lvl.id);
      if (nextId) this.startLevel(nextId);
    });
    mount.querySelector('#modal-map')?.addEventListener('click', () => {
      this.paused = false;
      this.modal = 'none';
      this.screen = 'worldmap';
      this.audio.playMusic('menu');
      this.renderScreen();
    });
    mount.querySelector('#modal-title')?.addEventListener('click', () => {
      this.paused = false;
      this.modal = 'none';
      this.screen = 'title';
      this.audio.stopMusic();
      this.renderScreen();
    });
  }
}

const app = new DiamondRushApp(document.getElementById('app')!);
app.init();
