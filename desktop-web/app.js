/**
 * HAIKYU!! VOBACA!! BREAK - Desktop Tabletop App
 * Supports:
 * - Auto-Skill Mode (VobacaEngine + 179 Vietnamese-translated skills + Interactive Prompts & Card Picker)
 * - Solo vs Bot AI, Solo 2-Player Hotseat, and Free Cloudflare Workers Online Multiplayer
 * - Sandbox Mode (Manual drag-and-drop & right-click context menus)
 */
import { VobacaEngine, PHASE_VI } from './engine/vobaca-engine.js';
import { chooseBotAction } from './engine/bot-ai.js';
import { SoundFX } from './engine/sound-fx.js';
import { ShopSystem, SHOP_CATALOG, getRarityInfo } from './engine/shop-system.js';
import { BOT_DECKS, BOT_TIER_META, getBotDeckById, pickRandomBotDeck } from './engine/bot-decks.js';
import { TournamentManager, TOURNAMENT_PRIZES } from './engine/tournament.js';

const DEFAULT_SERVER_URL = 'https://haikyuu-vobaca-break.dungcogion21.workers.dev';
const BOT_ACTION_DELAY_MS = 680; // Fixed 2x standard speed

const STORAGE_KEYS = {
  AUTH_TOKEN: 'vobaca_auth_token',
  PLAYER_NAME: 'vobaca_player_name',
  CUSTOM_DECKS: 'vobaca_custom_decks_en',
  DELETED_PRESETS: 'vobaca_deleted_presets_en',
  SELECTED_DECK: 'vobaca_selected_deck_en',
  UPDATE_UPTODATE_AT: 'vobaca_update_uptodate_at',
};
const UPDATE_UPTODATE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const STARTER_DECKS = [
  {
    id: 'preset_karasuno',
    name: '[Starter] Karasuno High School (HV-D01)',
    preset: true,
    cards: {
      'HV-D01-001-EN-D': 4, 'HV-D01-002-EN-D': 4, 'HV-D01-003-EN-D': 4,
      'HV-D01-004-EN-D': 3, 'HV-D01-005-EN-D': 3, 'HV-D01-006-EN-D': 3,
      'HV-D01-007-EN-D': 2, 'HV-D01-008-EN-D': 3, 'HV-D01-009-EN-D': 3,
      'HV-D01-010-EN-D': 3, 'HV-D01-011-EN-D': 4, 'HV-D01-012-EN-D': 4,
    },
  },
  {
    id: 'preset_nekoma',
    name: '[Starter] Nekoma High School (HV-D02)',
    preset: true,
    cards: {
      'HV-D02-001-EN-D': 4, 'HV-D02-002-EN-D': 4, 'HV-D02-003-EN-D': 4,
      'HV-D02-004-EN-D': 3, 'HV-D02-005-EN-D': 3, 'HV-D02-006-EN-D': 3,
      'HV-D02-007-EN-D': 3, 'HV-D02-008-EN-D': 3, 'HV-D02-009-EN-D': 3,
      'HV-D02-010-EN-D': 2, 'HV-D02-011-EN-D': 4, 'HV-D02-012-EN-D': 4,
    },
  },
  {
    id: 'preset_inarizaki',
    name: '[Starter] Inarizaki High School (HV-D03)',
    preset: true,
    cards: {
      'HV-D03-001-EN-D': 4, 'HV-D03-002-EN-D': 4, 'HV-D03-003-EN-D': 3,
      'HV-D03-004-EN-D': 3, 'HV-D03-005-EN-D': 3, 'HV-D03-006-EN-D': 3,
      'HV-D03-007-EN-D': 3, 'HV-D03-008-EN-D': 3, 'HV-D03-009-EN-D': 2,
      'HV-D03-010-EN-D': 2, 'HV-D03-011-EN-D': 2, 'HV-D03-012-EN-D': 4,
      'HV-D03-013-EN-D': 4,
    },
  },
];

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

class VobacaApp {
  constructor() {
    this.cards = [];
    this.cardMap = new Map();
    this.engine = null;
    this.customDecks = [];
    this.deletedPresetIds = new Set();
    this.selectedDeckId = localStorage.getItem(STORAGE_KEYS.SELECTED_DECK) || STARTER_DECKS[0].id;
    this.playerName = localStorage.getItem(STORAGE_KEYS.PLAYER_NAME) || 'Karasuno Player';
    this.serverUrl = DEFAULT_SERVER_URL;
    this.serverHealthy = false;
    this.authToken = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) || '';
    this.authAccount = null;
    this.authMode = 'login';
    this.authBusy = false;
    this.adminUsers = [];
    this.adminSelectedUserId = null;
    this.shopBusy = false;
    this.pendingAppUpdate = null;
    this.updatingApp = false;
    this.rulesMode = 'auto'; // Auto-Skill only (Sandbox removed)

    // Deck Builder, Shop & Tournament state
    this.shop = null;
    this.tournamentMgr = new TournamentManager();
    this.activeTournament = null;
    this.inTournamentMatch = false;
    this._metaSyncInFlight = 0;
    this.botSetupTab = 'free';
    this.buildingDeck = {};
    this.editingDeckId = 'new';
    this.dbPreviewCard = null;
    this.activePackSession = null;
    this.inventory = {};
    this.mailbox = [];
    this.invFilter = 'all';
    this.packFlipTimers = [];
    this.packTearDrag = null;
    this.packSweepActive = false;
    this.packSweepMoved = false;
    this.rareSpotlightTimer = null;
    this.matchRewardGranted = false;

    // Match state
    this.playMode = 'bot'; // 'bot' | 'online'
    this.ws = null;
    this.intentionalWsClose = false;
    this.exitMatchConfirmArmed = false;
    this.exitMatchConfirmTimer = null;
    this.roomId = null;
    this.myPlayer = 1;
    this.playerNames = { 1: this.playerName, 2: 'Bot AI' };
    this.state = null;
    this.botTimer = null;
    this.lastLogCount = 0;

    // Sound FX & Animation state
    this.sfx = new SoundFX();
    this.prevRenderSnap = null;
    this.justEnteredCardIds = new Set();
    this.justDrawnCardIds = new Set();
    this.vfxTimer = null;
    this.lastShownBannerId = null;
    this.skillBannerHoldUntil = 0;
    this.skillBannerTimer = null;
    this.matchSkillsUsedCount = 0;
    this.dailyQuests = null;
    this.campaignEvent = null;
    this.activeEventTab = 'checkin';
    this.activeCampaignSubTab = 'quests';
    this.lastShownCoinTossId = null;
    this.coinFlipHoldUntil = 0;
    this.coinFlipTimer = null;
    this.lastCelebratedScoreKey = '0-0-0';
    this.extraBotDelayMs = 0;
    this.cachedOnlineRooms = [];
    this.createRoomPrivate = false;
    this.myReady = false;
    this.currentRoomMeta = null;
    this.currentRoomPassword = '';

    // Social Hub (Global Chat, Online Presence & 1-Click Match Invite)
    this.hubWs = null;
    this.hubAuthed = false;
    this.hubMessages = [];
    this.hubOnline = [];
    this.hubUnread = 0;
    this.socialActiveTab = 'chat';
    this.socialReplyTarget = null;
    this.socialEditTarget = null;
    this.openSocialMenuId = null;
    this.pendingMatchInvite = null;
    this.matchInviteTimer = null;
    this.hubReconnectTimer = null;
    this.hubPingTimer = null;
    this.hubIntentionalClose = false;

    // UI interaction state (Custom Pointer-Event Drag for 100% Tauri WebView2 compatibility!)
    this.currentPreviewCard = null;
    this.pointerDrag = null;
    this.pickerSelected = new Set();
    this.directPickPromptId = null;
    this.directPickSelected = new Set();
    this.courtPeeked = false;
    this.activeOverlayKey = null;
    this.lostConfirmArmed = false;
    this.lostArmTimer = null;

    this.init();
  }

  getDisplayName(card) {
    if (!card) return '';
    if (card.effectiveName && card.effectiveName !== card.name) return card.effectiveName;
    return card.nameVi || card.name || '';
  }

  async init() {
    this.loadCustomDecks();
    await this.loadCardDatabase();
    this.bindLobbyEvents();
    this.bindShopEvents();
    this.bindDeckBuilderEvents();
    this.bindGameEvents();
    this.bindMobileEvents();
    this.populateLobbyDecks();
    this.populateBotOpponentSelect();
    this.activeTournament = this.tournamentMgr.load();
    this.syncPlayerBadgeAndSpeedUI();
    this.updateCurrencyUI();
    this.updateServerStatusUI();

    // Global tactile UI click sound on every button across Main Menu, Modals & In-Game HUD
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button:not(:disabled), .menu-status-chip');
      if (!btn || btn.id === 'btn-sound-toggle') return;
      this.sfx.playUiClick();
    }, true);

    // Auto-connect to Cloudflare Worker server on launch!
    this.checkServerHealth(false);

    window.vobacaApp = this;
  }

  syncPlayerBadgeAndSpeedUI() {
    const nameBadge = document.getElementById('menu-player-badge');
    if (nameBadge) nameBadge.textContent = this.playerName;
    const nameInput = document.getElementById('player-name-input');
    if (nameInput) nameInput.value = this.playerName;
    this.updateSoundButtonUI();
  }

  updateSoundButtonUI() {
    const btn = document.getElementById('btn-sound-toggle');
    if (!btn) return;
    const on = this.sfx.isEnabled();
    btn.classList.toggle('on', on);
    btn.textContent = on ? 'Âm: BẬT' : 'Âm: TẮT';
  }

  async loadCardDatabase() {
    try {
      const res = await fetch('assets/vobaca-en/cards.json');
      this.cards = await res.json();
      this.cardMap.clear();
      for (const c of this.cards) this.cardMap.set(c.cardId, c);
      this.engine = new VobacaEngine(this.cards);
      this.shop = new ShopSystem(this.cards, STARTER_DECKS);
      this.populateDeckBuilderFilters();
      this.updateCurrencyUI();
      this.updateCheckInBadge();
      if (window.__TAURI__?.core?.invoke) {
        const showModal = await this.shouldShowLaunchUpdateModal();
        if (showModal) {
          this.openLaunchUpdateModal();
        } else {
          await this.bootstrapAuthSession();
          this.runSilentBackgroundUpdateCheck();
        }
      } else {
        await this.bootstrapAuthSession();
      }
      const infoEl = document.getElementById('lobby-info');
      if (infoEl) infoEl.textContent = `${this.cards.length} lá bài Vobaca!! Break (179 kỹ năng tự động đã Việt hóa) sẵn sàng.`;
    } catch (err) {
      console.error('Failed to load cards.json:', err);
      this.toast('Không tải được dữ liệu thẻ bài', true);
    }
  }

  // =========================================================================
  // DECK STORAGE
  // =========================================================================
  loadCustomDecks() {
    try { this.customDecks = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOM_DECKS) || '[]'); }
    catch { this.customDecks = []; }
    try { this.deletedPresetIds = new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.DELETED_PRESETS) || '[]')); }
    catch { this.deletedPresetIds = new Set(); }
  }
  saveCustomDecks() { localStorage.setItem(STORAGE_KEYS.CUSTOM_DECKS, JSON.stringify(this.customDecks)); }
  saveDeletedPresets() { localStorage.setItem(STORAGE_KEYS.DELETED_PRESETS, JSON.stringify([...this.deletedPresetIds])); }
  getAllDecks() {
    return [
      ...STARTER_DECKS.filter((d) => !this.deletedPresetIds.has(d.id)),
      ...this.customDecks,
    ];
  }
  getSelectedDeck() {
    const all = this.getAllDecks();
    return all.find((d) => d.id === this.selectedDeckId) || all[0] || { id: 'new', name: 'Deck mới', preset: false, cards: {} };
  }

  computeDeckStats(cardCounts) {
    let total = 0;
    let events = 0;
    for (const [cardId, qty] of Object.entries(cardCounts || {})) {
      if (qty <= 0) continue;
      total += qty;
      if (this.cardMap.get(cardId)?.type === 'event') events += qty;
    }
    return { total, events };
  }

  populateLobbyDecks() {
    const decks = this.getAllDecks();
    const playableDecks = decks.filter((d) => this.validatePlayableDeck(d).ok);
    let selectedId = this.getSelectedDeck().id;
    if (!playableDecks.some((d) => d.id === selectedId) && playableDecks.length > 0) {
      selectedId = playableDecks[0].id;
      this.selectedDeckId = selectedId;
      localStorage.setItem(STORAGE_KEYS.SELECTED_DECK, selectedId);
    }
    for (const id of ['deck-select', 'online-deck-select', 'waiting-deck-select', 'tour-deck-select']) {
      const sel = document.getElementById(id);
      if (!sel) continue;
      sel.innerHTML = '';
      for (const d of decks) {
        const opt = document.createElement('option');
        opt.value = d.id;
        const { total } = this.computeDeckStats(d.cards);
        const playable = this.validatePlayableDeck(d).ok;
        opt.textContent = playable ? d.name : `${d.name} (Chưa hoàn thiện - ${total}/40)`;
        if (!playable) opt.disabled = true;
        sel.appendChild(opt);
      }
      sel.value = selectedId;
    }
    this.updateLobbyDeckMeta();
  }

  populateBotOpponentSelect() {
    const sel = document.getElementById('bot-opp-select');
    if (!sel) return;
    sel.innerHTML = `
      <option value="auto">Ngẫu nhiên (${BOT_DECKS.length} Deck - Tất cả bậc)</option>
      <option value="rand_C">Ngẫu nhiên - Bậc C (Khởi động)</option>
      <option value="rand_B">Ngẫu nhiên - Bậc B (Nâng cao)</option>
      <option value="rand_A">Ngẫu nhiên - Bậc A (Cận Meta)</option>
      <option value="rand_S">Ngẫu nhiên - Bậc S (Boss Vô địch)</option>
    `;
    for (const tier of ['C', 'B', 'A', 'S']) {
      const grp = document.createElement('optgroup');
      grp.label = BOT_TIER_META[tier].label;
      for (const d of BOT_DECKS.filter((x) => x.tier === tier)) {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = `[${tier}] ${d.name}`;
        grp.appendChild(opt);
      }
      sel.appendChild(grp);
    }
    const updateStyle = () => {
      const styleEl = document.getElementById('bot-opp-style');
      if (!styleEl) return;
      const val = sel.value;
      const found = getBotDeckById(val);
      if (found) styleEl.textContent = found.style;
      else if (val.startsWith('rand_')) styleEl.textContent = BOT_TIER_META[val.slice(5)]?.label || '';
      else styleEl.textContent = 'Ngẫu nhiên trong kho 16 Deck Bot';
    };
    sel.addEventListener('change', updateStyle);
    updateStyle();
  }

  updateLobbyDeckMeta() {
    const { total, events } = this.computeDeckStats(this.getSelectedDeck().cards);
    const txt = `${total} lá | ${events} Sự kiện`;
    for (const id of ['deck-info', 'online-deck-info']) {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    }
  }

  // =========================================================================
  // MAIN MENU, PLAY SUB-MENU, BOT SETUP, SETTINGS & ONLINE SERVER
  // =========================================================================
  bindLobbyEvents() {
    const mainList = document.getElementById('menu-main-list');
    const playList = document.getElementById('menu-play-list');
    const onlineModal = document.getElementById('online-modal');
    const botModal = document.getElementById('bot-setup-modal');

    // First-time Welcome Name Modal
    // Auth Modal (Login / Register)
    document.querySelectorAll('#auth-mode-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setAuthMode(btn.dataset.authMode || 'login'));
    });
    document.getElementById('btn-auth-submit')?.addEventListener('click', () => this.submitAuthForm());
    for (const id of ['auth-username-input', 'auth-displayname-input', 'auth-password-input']) {
      document.getElementById(id)?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.submitAuthForm();
      });
    }

    // Admin Modal
    document.getElementById('menu-admin-chip')?.addEventListener('click', () => this.openAdminModal());
    document.getElementById('menu-social-chip')?.addEventListener('click', () => this.toggleSocialDrawer());
    document.getElementById('btn-close-social')?.addEventListener('click', () => this.toggleSocialDrawer(false));
    document.querySelectorAll('#social-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setSocialTab(btn.dataset.socialTab || 'chat'));
    });
    document.getElementById('btn-social-chat-send')?.addEventListener('click', () => this.sendSocialChat());
    document.getElementById('btn-social-composer-cancel')?.addEventListener('click', () => this.clearSocialComposer(true));
    document.getElementById('social-chat-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.sendSocialChat(); }
      else if (e.key === 'Escape' && (this.socialReplyTarget || this.socialEditTarget)) {
        e.preventDefault();
        e.stopPropagation();
        this.clearSocialComposer(true);
      }
    });
    document.addEventListener('click', (e) => {
      if (this.openSocialMenuId && !e.target?.closest?.('.social-chat-tools')) {
        this.closeSocialMsgMenus();
      }
    });
    document.getElementById('btn-share-room-chat')?.addEventListener('click', () => this.shareCurrentRoomToChat());
    document.getElementById('btn-invite-accept')?.addEventListener('click', () => this.acceptIncomingMatchInvite());
    document.getElementById('btn-invite-decline')?.addEventListener('click', () => this.declineIncomingMatchInvite());
    document.getElementById('menu-bell-chip')?.addEventListener('click', () => {
      this.renderNotificationsModal();
      document.getElementById('notifications-modal')?.classList.add('show');
    });
    document.getElementById('btn-close-notifications')?.addEventListener('click', () => {
      document.getElementById('notifications-modal')?.classList.remove('show');
    });
    document.getElementById('notifications-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'notifications-modal') document.getElementById('notifications-modal').classList.remove('show');
    });
    document.getElementById('menu-update-chip')?.addEventListener('click', () => this.installDesktopAppUpdate());
    document.getElementById('btn-update-check-now')?.addEventListener('click', () => this.runLaunchUpdateCheck());
    document.getElementById('btn-update-install-now')?.addEventListener('click', () => this.installDesktopAppUpdate());
    document.getElementById('btn-update-enter')?.addEventListener('click', () => this.proceedFromLaunchUpdate());
    document.getElementById('btn-close-admin')?.addEventListener('click', () => {
      document.getElementById('admin-modal')?.classList.remove('show');
    });
    document.getElementById('admin-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'admin-modal') document.getElementById('admin-modal').classList.remove('show');
    });
    document.getElementById('btn-admin-refresh')?.addEventListener('click', () => this.refreshAdminUsers());
    document.getElementById('btn-admin-force-update')?.addEventListener('click', () => this.triggerAdminForceUpdateCheck());
    document.getElementById('btn-admin-set-currency')?.addEventListener('click', () => this.runAdminCurrencyAction('set_currency'));
    document.getElementById('btn-admin-add-currency')?.addEventListener('click', () => this.runAdminCurrencyAction('add_currency'));
    document.getElementById('btn-admin-reset-day1')?.addEventListener('click', () => this.runAdminSimpleAction('reset_day1', 'Đã reset tài khoản về Ngày 1 (150 Coin)!'));
    document.getElementById('btn-admin-reset-zero')?.addEventListener('click', () => this.runAdminSimpleAction('reset_zero', 'Đã reset tài khoản về 0!'));
    document.getElementById('btn-admin-reset-pass')?.addEventListener('click', () => this.runAdminResetPassword());
    document.getElementById('btn-admin-delete-user')?.addEventListener('click', () => this.deleteSelectedAdminUser());
    document.getElementById('btn-admin-close-detail')?.addEventListener('click', () => {
      this.adminSelectedUserId = null;
      this.renderAdminUsers();
    });

    // Primary 4 Left-Protruding Buttons
    document.getElementById('btn-menu-play')?.addEventListener('click', () => {
      mainList?.classList.add('hidden');
      playList?.classList.remove('hidden');
    });

    document.getElementById('btn-menu-settings')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      botModal?.classList.remove('show');
      this.openSettingsModal();
    });

    document.getElementById('btn-menu-deck')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      botModal?.classList.remove('show');
      this.openDeckBuilder();
    });

    document.getElementById('btn-menu-shop')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      botModal?.classList.remove('show');
      this.openShopModal();
    });

    document.getElementById('menu-checkin-chip')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      botModal?.classList.remove('show');
      this.openCheckInModal();
    });
    document.getElementById('btn-menu-inventory')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      botModal?.classList.remove('show');
      this.openInventoryModal();
    });
    document.getElementById('btn-shop-open-inventory')?.addEventListener('click', () => {
      this.clearPackFlipTimers();
      this.closeRareSpotlight();
      this.closeShopCardZoom();
      document.getElementById('shop-modal')?.classList.remove('show');
      this.openInventoryModal();
    });
    document.getElementById('btn-close-inventory')?.addEventListener('click', () => {
      document.getElementById('inventory-modal')?.classList.remove('show');
    });
    document.querySelectorAll('#inv-filter-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.invFilter = btn.dataset.invFilter || 'all';
        document.querySelectorAll('#inv-filter-tabs .seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.invFilter === this.invFilter);
        });
        this.renderInventoryModal();
      });
    });
    document.getElementById('btn-close-checkin')?.addEventListener('click', () => {
      document.getElementById('checkin-modal')?.classList.remove('show');
    });
    document.getElementById('checkin-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'checkin-modal') document.getElementById('checkin-modal').classList.remove('show');
    });
    document.getElementById('btn-claim-checkin')?.addEventListener('click', () => {
      this.handleClaimDailyCheckIn();
    });
    document.querySelectorAll('.event-banner-tab[data-event-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchEventTab(btn.dataset.eventTab));
    });
    document.querySelectorAll('.cf-tab[data-campaign-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchCampaignSubTab(btn.dataset.campaignSubtab));
    });
    document.getElementById('btn-campaign-reset-quests')?.addEventListener('click', () => {
      this.handleResetCampaignQuests();
    });
    document.getElementById('btn-campaign-reset-shop')?.addEventListener('click', () => {
      this.handleResetCampaignShop();
    });
    document.getElementById('btn-claim-mystery-pack')?.addEventListener('click', () => {
      this.handleClaimDailyMysteryPack();
    });
    document.getElementById('mystery-pack-cta')?.addEventListener('click', () => {
      if (this.dailyQuests?.packReady) this.handleClaimDailyMysteryPack();
    });

    const exitMenuBtn = document.getElementById('btn-menu-exit');
    if (exitMenuBtn && !window.__TAURI__?.core?.invoke) {
      exitMenuBtn.classList.add('hidden');
    }
    exitMenuBtn?.addEventListener('click', async () => {
      try {
        if (window.__TAURI__?.core?.invoke) {
          await window.__TAURI__.core.invoke('exit_app');
          return;
        }
      } catch {}
      window.close();
      this.toast('Đóng cửa sổ để thoát ứng dụng.');
    });

    // PLAY Sub-menu (CHƠI ONLINE / CHƠI VỚI BOT / QUAY LẠI)
    document.getElementById('btn-play-online')?.addEventListener('click', async () => {
      botModal?.classList.remove('show');
      this.syncOnlineModalMode(Boolean(this.ws && this.roomId));
      onlineModal?.classList.add('show');
      if (!this.ws) {
        if (!this.serverHealthy) await this.checkServerHealth(false);
        await this.fetchOnlineRooms();
      }
    });
    document.getElementById('menu-active-room-chip')?.addEventListener('click', () => {
      botModal?.classList.remove('show');
      this.syncOnlineModalMode(Boolean(this.ws && this.roomId));
      onlineModal?.classList.add('show');
    });

    document.getElementById('btn-play-bot')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      this.setBotSetupTab(this.activeTournament && this.activeTournament.stage !== 'finished' ? 'tournament' : 'free');
      botModal?.classList.add('show');
    });

    document.querySelectorAll('#bot-mode-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBotSetupTab(btn.dataset.botMode || 'free');
      });
    });

    document.getElementById('btn-close-bot-panel')?.addEventListener('click', () => {
      botModal?.classList.remove('show');
    });

    document.getElementById('btn-launch-bot')?.addEventListener('click', () => {
      botModal?.classList.remove('show');
      const oppChoice = document.getElementById('bot-opp-select')?.value || 'auto';
      this.inTournamentMatch = false;
      this.startLocalMatch(oppChoice);
    });

    document.getElementById('btn-tour-play')?.addEventListener('click', () => {
      this.handleTournamentPlayClick();
    });

    document.getElementById('btn-tour-reset')?.addEventListener('click', () => {
      this.activeTournament = this.tournamentMgr.createNew(this.playerName);
      this.renderTournamentBracket();
      this.syncAccountMetaToServer();
      this.toast('Đã bốc thăm giải đấu 8 đội mới!');
    });

    document.getElementById('btn-tour-claim-promo')?.addEventListener('click', () => {
      this.claimTournamentFreePromoPack();
    });

    document.getElementById('btn-play-back')?.addEventListener('click', () => {
      onlineModal?.classList.remove('show');
      botModal?.classList.remove('show');
      playList?.classList.add('hidden');
      mainList?.classList.remove('hidden');
    });

    const minimizeOnlinePanel = () => {
      onlineModal?.classList.remove('show');
      if (this.ws && this.roomId) {
        playList?.classList.add('hidden');
        mainList?.classList.remove('hidden');
        this.toast(`Đã thu gọn Phòng #${this.roomId} - bấm nút Phòng ở góc trên để quay lại.`);
      }
    };
    document.getElementById('btn-close-online-panel')?.addEventListener('click', minimizeOnlinePanel);

    document.getElementById('menu-server-chip')?.addEventListener('click', () => {
      this.openSettingsModal();
    });

    // Synced Deck Selectors (Bot Setup + Tournament + Online Lobby + Online Waiting Room)
    for (const id of ['deck-select', 'online-deck-select', 'waiting-deck-select', 'tour-deck-select']) {
      document.getElementById(id)?.addEventListener('change', (e) => {
        this.selectedDeckId = e.target.value;
        localStorage.setItem(STORAGE_KEYS.SELECTED_DECK, this.selectedDeckId);
        for (const otherId of ['deck-select', 'online-deck-select', 'waiting-deck-select', 'tour-deck-select']) {
          const other = document.getElementById(otherId);
          if (other && other.value !== this.selectedDeckId) other.value = this.selectedDeckId;
        }
        this.updateLobbyDeckMeta();
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          const d = this.getSelectedDeck();
          this.sendWs({ type: 'setDeck', deck: d.cards, deckName: d.name });
        }
      });
    }

    // Room Privacy toggle (Public / Private)
    document.querySelectorAll('#create-room-visibility .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.createRoomPrivate = btn.dataset.private === 'true';
        document.querySelectorAll('#create-room-visibility .seg-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    // Room search filter
    document.getElementById('room-search-input')?.addEventListener('input', () => this.renderOnlineRoomList());

    // Settings Modal
    const sfxVolInput = document.getElementById('settings-sfx-volume');
    const sfxVolLabel = document.getElementById('settings-sfx-vol-val');
    sfxVolInput?.addEventListener('input', () => {
      const val = Number(sfxVolInput.value) || 0;
      this.sfx.setSfxVolume(val);
      if (sfxVolLabel) sfxVolLabel.textContent = `${val}%`;
    });
    sfxVolInput?.addEventListener('change', () => {
      if (this.sfx.getSfxVolume() > 0) this.sfx.playUiClick();
    });

    const crowdVolInput = document.getElementById('settings-crowd-volume');
    const crowdVolLabel = document.getElementById('settings-crowd-vol-val');
    crowdVolInput?.addEventListener('input', () => {
      const val = Number(crowdVolInput.value) || 0;
      this.sfx.setCrowdVolume(val);
      if (crowdVolLabel) crowdVolLabel.textContent = `${val}%`;
    });

    document.getElementById('btn-redeem-promo-code')?.addEventListener('click', () => this.handleRedeemPromoCode());
    document.getElementById('settings-promo-code-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.handleRedeemPromoCode();
    });

    document.getElementById('btn-logout-account')?.addEventListener('click', () => this.logoutAccount());

    document.getElementById('btn-close-server-modal')?.addEventListener('click', () => {
      document.getElementById('server-settings-modal').classList.remove('show');
    });

    document.getElementById('btn-save-server-url')?.addEventListener('click', async () => {
      const nameVal = document.getElementById('player-name-input').value.trim() || 'Karasuno Player';
      this.playerName = nameVal;
      localStorage.setItem(STORAGE_KEYS.PLAYER_NAME, this.playerName);
      this.syncPlayerBadgeAndSpeedUI();
      this.syncAccountMetaToServer();
      document.getElementById('server-settings-modal').classList.remove('show');
      this.toast('Đã lưu cài đặt!');
    });

    // Pro Online Rooms & Waiting Room Controls
    document.getElementById('btn-create-room')?.addEventListener('click', () => this.createOnlineRoom());
    document.querySelectorAll('#online-mode-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.onlineMode === 'create' ? 'create' : 'browse';
        document.querySelectorAll('#online-mode-tabs .seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.onlineMode === mode);
        });
        document.getElementById('online-browse-pane')?.classList.toggle('hidden', mode !== 'browse');
        document.getElementById('online-create-pane')?.classList.toggle('hidden', mode !== 'create');
      });
    });
    document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => this.fetchOnlineRooms());
    document.getElementById('btn-join-by-code')?.addEventListener('click', () => {
      const code = document.getElementById('join-room-code-input').value.trim().toUpperCase();
      const pass = document.getElementById('join-room-pass-input')?.value.trim() || '';
      if (!code) return this.toast('Nhập mã phòng 6 ký tự', true);
      this.joinOnlineRoom(code, pass);
    });
    document.getElementById('btn-copy-room-code')?.addEventListener('click', () => {
      if (this.roomId) { navigator.clipboard?.writeText(this.roomId); this.toast(`Đã sao chép mã ${this.roomId}`); }
    });
    document.getElementById('btn-toggle-ready')?.addEventListener('click', () => {
      if (!this.myReady) {
        const check = this.validatePlayableDeck(this.getSelectedDeck());
        if (!check.ok) return this.toast(check.error, true);
      }
      this.myReady = !this.myReady;
      this.sendWs({ type: 'setReady', ready: this.myReady });
    });
    document.getElementById('btn-kick-p2')?.addEventListener('click', () => {
      this.sendWs({ type: 'kickGuest' });
    });
    const sendLobbyChat = () => {
      const inp = document.getElementById('lobby-chat-input');
      const txt = inp?.value.trim();
      if (!txt) return;
      this.sendWs({ type: 'chat', text: txt });
      inp.value = '';
    };
    document.getElementById('btn-lobby-chat-send')?.addEventListener('click', sendLobbyChat);
    document.getElementById('lobby-chat-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendLobbyChat();
    });
    document.getElementById('btn-start-match')?.addEventListener('click', () => {
      const d = this.getSelectedDeck();
      const check = this.validatePlayableDeck(d);
      if (!check.ok) return this.toast(check.error, true);
      this.sendWs({ type: 'setDeck', deck: d.cards, deckName: d.name });
      this.sendWs({ type: 'startGame', rulesMode: 'auto' });
    });
    document.getElementById('btn-leave-room')?.addEventListener('click', () => this.leaveOnlineRoom());
  }

  openSettingsModal() {
    document.getElementById('player-name-input').value = this.playerName;
    const promoEl = document.getElementById('settings-promo-code-input');
    if (promoEl) promoEl.value = '';
    const sfxVal = this.sfx.getSfxVolume();
    const crowdVal = this.sfx.getCrowdVolume();
    const sfxEl = document.getElementById('settings-sfx-volume');
    const sfxLbl = document.getElementById('settings-sfx-vol-val');
    if (sfxEl) sfxEl.value = String(sfxVal);
    if (sfxLbl) sfxLbl.textContent = `${sfxVal}%`;
    const crowdEl = document.getElementById('settings-crowd-volume');
    const crowdLbl = document.getElementById('settings-crowd-vol-val');
    if (crowdEl) crowdEl.value = String(crowdVal);
    if (crowdLbl) crowdLbl.textContent = `${crowdVal}%`;
    const accLbl = document.getElementById('settings-account-label');
    if (accLbl) {
      accLbl.textContent = this.authAccount
        ? `Tài khoản: @${this.authAccount.username}${this.authAccount.role === 'admin' ? ' (ADMIN)' : ''}`
        : 'Chưa đăng nhập';
    }
    this.syncPlayerBadgeAndSpeedUI();
    document.getElementById('server-settings-modal').classList.add('show');
  }

  // =========================================================================
  // SERVER-AUTHORITATIVE ACCOUNT, AUTH & ADMIN API
  // =========================================================================
  async shouldShowLaunchUpdateModal() {
    const lastUpToDateAt = Number(localStorage.getItem(STORAGE_KEYS.UPDATE_UPTODATE_AT)) || 0;
    if (!lastUpToDateAt || (Date.now() - lastUpToDateAt) >= UPDATE_UPTODATE_COOLDOWN_MS) {
      return true;
    }
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch(`${this.serverUrl}/api/health`, { signal: ctrl.signal });
      clearTimeout(t);
      const data = await res.json().catch(() => ({}));
      const forceAt = Number(data?.forceUpdateCheckAt) || 0;
      if (forceAt > lastUpToDateAt) return true;
    } catch {}
    return false;
  }

  async runSilentBackgroundUpdateCheck() {
    const invoke = window.__TAURI__?.core?.invoke;
    if (!invoke) return;
    try {
      const info = await invoke('check_for_update');
      if (info && info.available && info.download_url) {
        this.pendingAppUpdate = info;
        document.getElementById('menu-update-chip')?.classList.remove('hidden');
      }
    } catch {}
  }

  async triggerAdminForceUpdateCheck() {
    const btn = document.getElementById('btn-admin-force-update');
    if (btn) btn.disabled = true;
    const res = await this.apiCall('/api/admin/force-update-check', 'POST', {});
    if (btn) btn.disabled = false;
    if (!res.ok) return this.toast(res.error || 'Không thể gửi lệnh ép kiểm tra cập nhật.', true);
    localStorage.removeItem(STORAGE_KEYS.UPDATE_UPTODATE_AT);
    this.toast('Đã kích hoạt! Mọi bản .exe sẽ hiện lại bảng kiểm tra cập nhật ở lần mở tới.');
  }

  openLaunchUpdateModal() {
    const statusEl = document.getElementById('update-check-status');
    const checkBtn = document.getElementById('btn-update-check-now');
    const installBtn = document.getElementById('btn-update-install-now');
    if (statusEl) {
      statusEl.className = 'update-check-status';
      statusEl.textContent = 'Kiểm tra phiên bản mới nhất trước khi vào game.';
    }
    if (checkBtn) { checkBtn.disabled = false; checkBtn.classList.remove('hidden'); checkBtn.textContent = 'KIỂM TRA CẬP NHẬT'; }
    if (installBtn) { installBtn.disabled = false; installBtn.classList.add('hidden'); installBtn.textContent = 'CẬP NHẬT NGAY'; }
    document.getElementById('update-check-modal')?.classList.add('show');
  }

  async proceedFromLaunchUpdate() {
    if (this.updatingApp) return;
    document.getElementById('update-check-modal')?.classList.remove('show');
    if (!this.authAccount) {
      await this.bootstrapAuthSession();
    }
  }

  async runLaunchUpdateCheck() {
    const invoke = window.__TAURI__?.core?.invoke;
    if (!invoke) return this.proceedFromLaunchUpdate();
    const statusEl = document.getElementById('update-check-status');
    const checkBtn = document.getElementById('btn-update-check-now');
    const installBtn = document.getElementById('btn-update-install-now');
    if (checkBtn) { checkBtn.disabled = true; checkBtn.textContent = 'ĐANG KIỂM TRA...'; }
    if (statusEl) { statusEl.className = 'update-check-status'; statusEl.textContent = 'Đang kiểm tra bản mới trên máy chủ...'; }

    try {
      const info = await invoke('check_for_update');
      if (info && info.available && info.download_url) {
        this.pendingAppUpdate = info;
        document.getElementById('menu-update-chip')?.classList.remove('hidden');
        const mb = info.size_bytes ? ` (${(info.size_bytes / 1048576).toFixed(1)} MB)` : '';
        if (statusEl) {
          statusEl.className = 'update-check-status is-new';
          statusEl.textContent = `Đã có phiên bản mới${mb}. Bạn có thể cập nhật ngay hoặc bỏ qua để vào game.`;
        }
        checkBtn?.classList.add('hidden');
        installBtn?.classList.remove('hidden');
      } else {
        try {
          localStorage.setItem(STORAGE_KEYS.UPDATE_UPTODATE_AT, String(Date.now()));
        } catch {}
        if (statusEl) {
          statusEl.className = 'update-check-status is-ok';
          statusEl.textContent = 'Bạn đang sử dụng phiên bản mới nhất!';
        }
        setTimeout(() => this.proceedFromLaunchUpdate(), 650);
      }
    } catch {
      if (statusEl) {
        statusEl.className = 'update-check-status is-err';
        statusEl.textContent = 'Không kiểm tra được cập nhật. Đang vào game...';
      }
      setTimeout(() => this.proceedFromLaunchUpdate(), 750);
    }
  }

  async installDesktopAppUpdate() {
    const invoke = window.__TAURI__?.core?.invoke;
    if (!invoke || !this.pendingAppUpdate || this.updatingApp) return;
    this.updatingApp = true;
    const btn = document.getElementById('menu-update-chip');
    const lbl = document.getElementById('menu-update-label');
    const installBtn = document.getElementById('btn-update-install-now');
    const enterBtn = document.getElementById('btn-update-enter');
    const statusEl = document.getElementById('update-check-status');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'ĐANG CẬP NHẬT...';
    if (installBtn) { installBtn.disabled = true; installBtn.textContent = 'ĐANG TẢI...'; }
    if (enterBtn) enterBtn.disabled = true;
    if (statusEl) { statusEl.className = 'update-check-status is-new'; statusEl.textContent = 'Đang tải bản mới và sẽ tự khởi động lại...'; }
    this.toast('Đang tải bản mới và tự khởi động lại...');
    try {
      await invoke('install_update', {
        downloadUrl: this.pendingAppUpdate.download_url,
        expectedSha256: this.pendingAppUpdate.remote_sha256 || '',
      });
    } catch (err) {
      this.updatingApp = false;
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'CẬP NHẬT MỚI';
      if (installBtn) { installBtn.disabled = false; installBtn.textContent = 'CẬP NHẬT NGAY'; }
      if (enterBtn) enterBtn.disabled = false;
      if (statusEl) { statusEl.className = 'update-check-status is-err'; statusEl.textContent = String(err || 'Cập nhật thất bại.'); }
      this.toast(String(err || 'Cập nhật thất bại.'), true);
    }
  }

  async apiCall(path, method = 'GET', body = null) {
    const base = (this.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json' };
    if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'Lỗi phản hồi máy chủ.' }));
      if (res.status === 401 && !path.startsWith('/api/auth/')) {
        this.authToken = '';
        this.authAccount = null;
        localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
        this.openAuthModal('login', data.error || 'Phiên đăng nhập hết hạn.');
      }
      return { status: res.status, ...data };
    } catch {
      return { status: 0, ok: false, error: 'Không kết nối được tới máy chủ Cloudflare.' };
    }
  }

  async bootstrapAuthSession() {
    if (!this.authToken) {
      this.openAuthModal('login');
      return;
    }
    const res = await this.apiCall('/api/account/me', 'GET');
    if (res.ok && res.account) {
      this.applyServerAccount(res.account, { forceMeta: true });
      if (this.shop?.getDailyCheckInState().canClaim) {
        this.openCheckInModal();
      }
    } else {
      this.authToken = '';
      localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
      this.openAuthModal('login', res.status === 401 ? '' : res.error);
    }
  }

  setAuthMode(mode) {
    this.authMode = mode === 'register' ? 'register' : 'login';
    document.querySelectorAll('#auth-mode-tabs .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.authMode === this.authMode);
    });
    const titleEl = document.getElementById('auth-modal-title');
    const dispField = document.getElementById('auth-displayname-field');
    const submitBtn = document.getElementById('btn-auth-submit');
    const errEl = document.getElementById('auth-error-msg');
    if (titleEl) titleEl.textContent = this.authMode === 'register' ? 'ĐĂNG KÝ' : 'ĐĂNG NHẬP';
    if (dispField) dispField.classList.toggle('hidden', this.authMode !== 'register');
    if (submitBtn) submitBtn.textContent = this.authMode === 'register' ? 'TẠO TÀI KHOẢN' : 'ĐĂNG NHẬP';
    if (errEl) errEl.classList.add('hidden');
  }

  openAuthModal(mode = 'login', errMsg = '') {
    this.setAuthMode(mode);
    const errEl = document.getElementById('auth-error-msg');
    if (errEl) {
      errEl.textContent = errMsg || '';
      errEl.classList.toggle('hidden', !errMsg);
    }
    const passEl = document.getElementById('auth-password-input');
    if (passEl) passEl.value = '';
    document.getElementById('auth-modal')?.classList.add('show');
    setTimeout(() => document.getElementById('auth-username-input')?.focus(), 60);
  }

  async submitAuthForm() {
    if (this.authBusy) return;
    const username = (document.getElementById('auth-username-input')?.value || '').trim();
    const displayName = (document.getElementById('auth-displayname-input')?.value || '').trim();
    const password = document.getElementById('auth-password-input')?.value || '';
    const errEl = document.getElementById('auth-error-msg');
    const btn = document.getElementById('btn-auth-submit');

    const showErr = (msg) => {
      if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
    };
    if (!username || !password) return showErr('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
    if (this.authMode === 'register' && password.length < 6) return showErr('Mật khẩu phải từ 6 ký tự trở lên.');

    this.authBusy = true;
    if (btn) btn.disabled = true;
    if (errEl) errEl.classList.add('hidden');

    const endpoint = this.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const payload = this.authMode === 'register'
      ? { username, password, displayName: displayName || username }
      : { username, password };
    const res = await this.apiCall(endpoint, 'POST', payload);

    this.authBusy = false;
    if (btn) btn.disabled = false;

    if (!res.ok || !res.token || !res.account) {
      return showErr(res.error || 'Đăng nhập thất bại.');
    }

    this.authToken = res.token;
    localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, this.authToken);
    this.applyServerAccount(res.account, { forceMeta: true });
    document.getElementById('auth-modal')?.classList.remove('show');
    this.toast(this.authMode === 'register' ? `Chào mừng ${this.playerName}!` : `Đã đăng nhập @${res.account.username}`);
    if (this.shop?.getDailyCheckInState().canClaim) {
      this.openCheckInModal();
    }
  }

  async logoutAccount() {
    if (this.authToken) {
      await this.apiCall('/api/auth/logout', 'POST', {});
    }
    this.authToken = '';
    this.authAccount = null;
    localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    document.getElementById('menu-admin-chip')?.classList.add('hidden');
    this.disconnectSocialHub();
    this.toggleSocialDrawer(false);
    this.hideIncomingMatchInvite();
    document.getElementById('server-settings-modal')?.classList.remove('show');
    document.getElementById('admin-modal')?.classList.remove('show');
    document.getElementById('checkin-modal')?.classList.remove('show');
    this.openAuthModal('login');
    this.toast('Đã đăng xuất tài khoản.');
  }

  applyServerAccount(account, { forceMeta = false } = {}) {
    if (!account) return;
    this.authAccount = account;
    this.playerName = account.displayName || account.username || 'Player';
    localStorage.setItem(STORAGE_KEYS.PLAYER_NAME, this.playerName);

    if (this.shop && account.profile) {
      this.shop.applyServerProfile(account.profile, account.serverDate);
    }
    this.dailyQuests = account.profile?.dailyQuests || null;
    this.campaignEvent = account.profile?.campaignEvent || null;
    this.inventory = (account.profile?.inventory && typeof account.profile.inventory === 'object')
      ? { ...account.profile.inventory }
      : {};
    this.mailbox = Array.isArray(account.profile?.mailbox) ? account.profile.mailbox : [];
    this.updateBellBadge();

    // Never let an older in-flight API response (shop/match-reward/quest) roll back local deck/tournament edits while syncAccountMetaToServer is still saving!
    if (forceMeta || this._metaSyncInFlight === 0) {
      if (Array.isArray(account.customDecks)) {
        this.customDecks = account.customDecks;
        this.saveCustomDecks();
      }
      if (Array.isArray(account.deletedPresets)) {
        this.deletedPresetIds = new Set(account.deletedPresets);
        this.saveDeletedPresets();
      }
      if (typeof account.selectedDeckId === 'string') {
        this.selectedDeckId = account.selectedDeckId;
        localStorage.setItem(STORAGE_KEYS.SELECTED_DECK, this.selectedDeckId);
      }
      if (account.tournament !== undefined && this.tournamentMgr) {
        this.activeTournament = account.tournament;
        this.tournamentMgr.save(this.activeTournament);
      }
    }

    this.populateLobbyDecks();
    this.updateCurrencyUI();
    this.updateCheckInBadge();
    this.updateInventoryBadge();
    this.syncPlayerBadgeAndSpeedUI();
    const isDesktopAdmin = Boolean(window.__TAURI__?.core?.invoke) && account.role === 'admin';
    document.getElementById('menu-admin-chip')?.classList.toggle('hidden', !isDesktopAdmin);
    this.connectSocialHub();
    this.syncHubStatus();
  }

  syncAccountMetaToServer() {
    if (!this.authToken) return Promise.resolve(null);
    this._metaSyncInFlight += 1;
    return this.apiCall('/api/account/profile', 'POST', {
      displayName: this.playerName,
      customDecks: this.customDecks,
      deletedPresets: [...this.deletedPresetIds],
      selectedDeckId: this.selectedDeckId,
      tournament: this.activeTournament,
    })
      .catch(() => null)
      .finally(() => {
        this._metaSyncInFlight = Math.max(0, this._metaSyncInFlight - 1);
      });
  }

  async openAdminModal() {
    if (!window.__TAURI__?.core?.invoke || this.authAccount?.role !== 'admin') return;
    document.getElementById('admin-modal')?.classList.add('show');
    await this.refreshAdminUsers();
  }

  formatAdminTime(ts) {
    const n = Number(ts) || 0;
    if (!n) return '-';
    const d = new Date(n);
    const pad = (v) => String(v).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async refreshAdminUsers() {
    const listEl = document.getElementById('admin-user-list');
    if (listEl) listEl.innerHTML = '<div class="room-list-empty">Đang tải danh sách tài khoản...</div>';
    const res = await this.apiCall('/api/admin/users', 'GET');
    if (!res.ok) {
      if (listEl) listEl.innerHTML = `<div class="room-list-empty">${this.escapeHtml(res.error || 'Lỗi tải dữ liệu.')}</div>`;
      return;
    }
    this.adminUsers = res.users || [];
    const sum = res.summary || {};
    const uEl = document.getElementById('admin-sum-users');
    const sEl = document.getElementById('admin-sum-sessions');
    const tEl = document.getElementById('admin-sum-today');
    if (uEl) uEl.textContent = String(sum.totalUsers ?? this.adminUsers.length);
    if (sEl) sEl.textContent = String(sum.activeSessions ?? 0);
    if (tEl) tEl.textContent = String(sum.newToday ?? 0);
    this.renderAdminUsers();
  }

  renderAdminUsers() {
    const listEl = document.getElementById('admin-user-list');
    if (!listEl) return;
    if (this.adminUsers.length === 0) {
      listEl.innerHTML = '<div class="room-list-empty">Chưa có tài khoản nào.</div>';
      document.getElementById('admin-editor-bar')?.classList.add('hidden');
      return;
    }
    listEl.innerHTML = '';
    for (const u of this.adminUsers) {
      const row = document.createElement('div');
      row.className = 'admin-user-row' + (u.id === this.adminSelectedUserId ? ' is-selected' : '');
      row.innerHTML = `
        <div class="admin-user-id">
          <span class="admin-id-num">#${u.id}</span>
          ${u.role === 'admin' ? '<span class="admin-role-tag">ADMIN</span>' : ''}
          <strong>@${this.escapeHtml(u.username)}</strong>
          <span>${this.escapeHtml(u.displayName)}</span>
        </div>
        <span class="admin-stat-coin">${Number(u.coins).toLocaleString('vi-VN')} C</span>
        <span class="admin-stat-dust">${Number(u.dust).toLocaleString('vi-VN')} Bụi</span>
        <span class="admin-stat-meta">${u.uniqueCards} thẻ</span>
        <span class="admin-stat-meta">ĐD ${u.checkinStreak}/7</span>
        <span class="admin-stat-meta">${this.formatAdminTime(u.updatedAt)}</span>
      `;
      row.addEventListener('click', () => this.selectAdminUser(u.id));
      listEl.appendChild(row);
    }
    const sel = this.adminUsers.find((x) => x.id === this.adminSelectedUserId);
    if (sel) this.syncAdminEditorBar(sel);
    else document.getElementById('admin-editor-bar')?.classList.add('hidden');
  }

  selectAdminUser(id) {
    this.adminSelectedUserId = id;
    this.renderAdminUsers();
  }

  syncAdminEditorBar(u) {
    const bar = document.getElementById('admin-editor-bar');
    if (!bar) return;
    bar.classList.remove('hidden');
    const lbl = document.getElementById('admin-selected-user');
    if (lbl) lbl.textContent = `#${u.id} @${u.username} (${u.displayName})`;
    const detailEl = document.getElementById('admin-user-detail');
    if (detailEl) {
      const codesTxt = (u.redeemedCodes && u.redeemedCodes.length > 0) ? u.redeemedCodes.join(', ') : 'Chưa nhập';
      const decksTxt = (u.customDecks && u.customDecks.length > 0)
        ? u.customDecks.map((d) => `${d.name} (${d.count})`).join(', ')
        : 'Chưa tạo';
      detailEl.innerHTML = `
        <div class="admin-detail-grid">
          <div><span>Tạo lúc:</span> <strong>${this.formatAdminTime(u.createdAt)}</strong></div>
          <div><span>Hoạt động:</span> <strong>${this.formatAdminTime(u.updatedAt)}</strong></div>
          <div><span>Phiên online:</span> <strong>${u.activeSessions ?? 0}</strong></div>
          <div><span>Bộ sưu tập:</span> <strong>${u.uniqueCards} loại (${u.totalCards ?? u.uniqueCards} lá)</strong></div>
          <div><span>Pack / Box:</span> <strong>${u.packsOpened ?? 0} / ${u.boxesOpened ?? 0}</strong></div>
          <div><span>Chế tạo / Túi:</span> <strong>${u.crafted ?? 0} / ${u.inventoryCount ?? 0}</strong></div>
          <div><span>Trận hôm nay:</span> <strong>${u.matchesToday ?? 0}/40</strong></div>
          <div><span>Lông Quạ:</span> <strong>${u.eventTokens ?? 0}</strong></div>
        </div>
        <div class="admin-detail-extra">
          <div><span>Promo đã dùng:</span> <strong>${this.escapeHtml(codesTxt)}</strong></div>
          <div><span>Deck tự tạo:</span> <strong>${this.escapeHtml(decksTxt)}</strong></div>
        </div>
      `;
    }
    const cInp = document.getElementById('admin-coins-input');
    const dInp = document.getElementById('admin-dust-input');
    if (cInp) cInp.value = String(u.coins);
    if (dInp) dInp.value = String(u.dust);
    const delBtn = document.getElementById('btn-admin-delete-user');
    if (delBtn) delBtn.disabled = u.id === this.authAccount?.id;
  }

  async runAdminCurrencyAction(action) {
    if (!this.adminSelectedUserId) return;
    const coins = Number(document.getElementById('admin-coins-input')?.value);
    const dust = Number(document.getElementById('admin-dust-input')?.value);
    const res = await this.apiCall(`/api/admin/users/${this.adminSelectedUserId}`, 'POST', { action, coins, dust });
    if (!res.ok) return this.toast(res.error || 'Thao tác thất bại.', true);
    if (res.selfAccount) this.applyServerAccount(res.selfAccount);
    await this.refreshAdminUsers();
    this.toast(action === 'set_currency' ? 'Đã đặt lại số dư!' : 'Đã cộng thêm số dư!');
  }

  async runAdminSimpleAction(action, okMsg) {
    if (!this.adminSelectedUserId) return;
    const res = await this.apiCall(`/api/admin/users/${this.adminSelectedUserId}`, 'POST', { action });
    if (!res.ok) return this.toast(res.error || 'Thao tác thất bại.', true);
    if (res.selfAccount) this.applyServerAccount(res.selfAccount);
    await this.refreshAdminUsers();
    this.toast(okMsg);
  }

  async runAdminResetPassword() {
    if (!this.adminSelectedUserId) return;
    const newPassword = window.prompt('Nhập mật khẩu mới (tối thiểu 4 ký tự):');
    if (!newPassword || newPassword.length < 4) return;
    const res = await this.apiCall(`/api/admin/users/${this.adminSelectedUserId}`, 'POST', { action: 'reset_password', newPassword });
    if (!res.ok) return this.toast(res.error || 'Đổi mật khẩu thất bại.', true);
    this.toast('Đã đổi mật khẩu và đăng xuất các phiên cũ!');
  }

  async deleteSelectedAdminUser() {
    if (!this.adminSelectedUserId) return;
    const u = this.adminUsers.find((x) => x.id === this.adminSelectedUserId);
    if (!u || !window.confirm(`Xóa vĩnh viễn tài khoản @${u.username}?`)) return;
    const res = await this.apiCall(`/api/admin/users/${this.adminSelectedUserId}`, 'DELETE');
    if (!res.ok) return this.toast(res.error || 'Xóa thất bại.', true);
    this.adminSelectedUserId = null;
    await this.refreshAdminUsers();
    this.toast(`Đã xóa @${u.username}.`);
  }

  validatePlayableDeck(deckObj) {
    if (!deckObj || !deckObj.cards) {
      return { ok: false, error: 'Chưa có bộ bài hợp lệ. Hãy vào Xây dựng bộ bài.' };
    }
    const { total, events } = this.computeDeckStats(deckObj.cards);
    if (total !== 40) {
      return { ok: false, error: `Bộ bài phải đủ 40 lá (hiện tại: ${total}).` };
    }
    if (events > 8) {
      return { ok: false, error: `Bộ bài vượt quá 8 lá Sự kiện (hiện tại: ${events}).` };
    }
    if (this.shop) {
      for (const [cardId, qty] of Object.entries(deckObj.cards)) {
        if (qty <= 0) continue;
        const owned = this.shop.getOwnedCount(cardId);
        if (qty > owned) {
          const c = this.cardMap.get(cardId);
          return { ok: false, error: `Thiếu thẻ “${this.getDisplayName(c) || cardId}” (${owned}/${qty}) trong bộ sưu tập!` };
        }
      }
    }
    return { ok: true };
  }

  updateServerStatusUI() {
    const dot = document.getElementById('server-status-dot');
    const label = document.getElementById('server-status-label');
    if (!dot || !label) return;
    dot.classList.remove('online', 'error');
    if (this.serverHealthy) { dot.classList.add('online'); label.textContent = 'Server Online'; }
    else { dot.classList.add('error'); label.textContent = 'Đang kết nối lại...'; }
  }

  async checkServerHealth(notify = false) {
    if (!this.serverUrl) this.serverUrl = DEFAULT_SERVER_URL;
    try {
      const res = await fetch(`${this.serverUrl}/api/health`);
      const data = await res.json();
      this.serverHealthy = Boolean(data?.ok);
      this.updateServerStatusUI();
      if (notify) this.toast(this.serverHealthy ? 'Đã kết nối Server Online thành công!' : 'Server phản hồi lỗi', !this.serverHealthy);
      return this.serverHealthy;
    } catch {
      this.serverHealthy = false;
      this.updateServerStatusUI();
      if (notify) this.toast('Chưa kết nối được tới Server Online', true);
      return false;
    }
  }

  ensureServerConfigured() {
    if (!this.serverUrl) this.serverUrl = DEFAULT_SERVER_URL;
    return true;
  }

  async createOnlineRoom() {
    if (!this.ensureServerConfigured()) return;
    const check = this.validatePlayableDeck(this.getSelectedDeck());
    if (!check.ok) return this.toast(check.error, true);
    const roomName = document.getElementById('create-room-name-input')?.value.trim() || `Phòng của ${this.playerName}`;
    const password = document.getElementById('create-room-pass-input')?.value.trim() || '';
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
      const res = await fetch(`${this.serverUrl}/api/rooms`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          hostName: this.playerName,
          roomName,
          isPrivate: this.createRoomPrivate,
          password,
        }),
      });
      const data = await res.json();
      if (!data.ok || !data.roomId) throw new Error(data.error || 'Lỗi tạo phòng');
      this.connectRoomWebSocket(data.roomId, password);
    } catch (err) {
      this.toast('Không tạo được phòng online: ' + err.message, true);
    }
  }

  async fetchOnlineRooms() {
    const listEl = document.getElementById('room-list');
    if (listEl) listEl.innerHTML = '<div class="room-list-empty">Đang tải danh sách phòng...</div>';
    try {
      const res = await fetch(`${this.serverUrl}/api/rooms`);
      const data = await res.json();
      this.cachedOnlineRooms = data.rooms || [];
      this.renderOnlineRoomList();
    } catch {
      this.cachedOnlineRooms = [];
      if (listEl) listEl.innerHTML = '<div class="room-list-empty">Lỗi kết nối server Cloudflare.</div>';
    }
  }

  renderOnlineRoomList() {
    const listEl = document.getElementById('room-list');
    if (!listEl) return;
    const q = (document.getElementById('room-search-input')?.value || '').trim().toLowerCase();
    const rooms = (this.cachedOnlineRooms || []).filter((r) => {
      if (!q) return true;
      return `${r.roomName || ''} ${r.hostName || ''} ${r.roomId || ''}`.toLowerCase().includes(q);
    });
    if (rooms.length === 0) {
      listEl.innerHTML = '<div class="room-list-empty">Hiện chưa có phòng công khai nào đang chờ.</div>';
      return;
    }
    listEl.innerHTML = '';
    for (const r of rooms) {
      const row = document.createElement('div');
      row.className = 'room-list-item';
      row.innerHTML = `
        <div class="room-item-info">
          <div class="room-item-title">
            <span>${this.escapeHtml(r.roomName || `Phòng của ${r.hostName}`)}</span>
            ${r.hasPassword ? '<span class="room-lock-tag">MẬT KHẨU</span>' : ''}
          </div>
          <div class="room-item-sub">Chủ phòng: ${this.escapeHtml(r.hostName)} | #${this.escapeHtml(r.roomId)}</div>
        </div>
        <div class="room-item-actions">
          <span class="room-count-pill">${r.playerCount}/2</span>
          <button type="button" class="btn btn-primary btn-sm">Vào phòng</button>
        </div>
      `;
      row.querySelector('button').addEventListener('click', () => {
        let pass = document.getElementById('join-room-pass-input')?.value.trim() || '';
        if (r.hasPassword && !pass) {
          pass = window.prompt(`Phòng "${r.roomName}" yêu cầu mật khẩu:`) || '';
          if (!pass) return;
        }
        this.joinOnlineRoom(r.roomId, pass);
      });
      listEl.appendChild(row);
    }
  }

  joinOnlineRoom(roomId, password = '') {
    if (!this.ensureServerConfigured()) return;
    const check = this.validatePlayableDeck(this.getSelectedDeck());
    if (!check.ok) return this.toast(check.error, true);
    this.connectRoomWebSocket(roomId, password);
  }

  appendLobbyChat(sender, text, isSystem = false) {
    const box = document.getElementById('lobby-chat-messages');
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'chat-msg ' + (isSystem ? 'is-log' : 'is-chat');
    div.innerHTML = isSystem
      ? this.escapeHtml(text)
      : `<span class="chat-author">${this.escapeHtml(sender)}:</span> ${this.escapeHtml(text)}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  connectRoomWebSocket(roomId, password = '') {
    if (this.ws) {
      this.intentionalWsClose = true;
      try { this.ws.close(); } catch {}
    }
    this.intentionalWsClose = false;
    const wsBase = this.serverUrl.replace(/^http/, 'ws');
    // Never pass room password in URL query string; send it inside the first WS `join` frame instead
    const ws = new WebSocket(`${wsBase}/ws/room/${encodeURIComponent(roomId)}`);
    this.ws = ws;
    this.roomId = roomId;
    this.currentRoomPassword = password || '';
    this.playMode = 'online';
    this.myReady = false;
    this.syncHubStatus();

    const chatBox = document.getElementById('lobby-chat-messages');
    if (chatBox) chatBox.innerHTML = '';

    ws.addEventListener('open', () => {
      this.sendWs({ type: 'join', name: this.playerName, password });
    });

    ws.addEventListener('message', (ev) => {
      try { this.handleWsMessage(JSON.parse(ev.data)); } catch {}
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.intentionalWsClose) {
        this.intentionalWsClose = false;
        return;
      }
      const inGame = !document.getElementById('game-screen')?.classList.contains('hidden');
      const inWaiting = !document.getElementById('waiting-room')?.classList.contains('hidden');
      if (inGame && (!this.state || !this.state.winner)) {
        this.toast('Mất kết nối máy chủ hoặc đối thủ đã rời phòng.', true);
        this.appendChat('Hệ thống', 'Mất kết nối tới phòng đấu Online.', 'log');
      } else if (inWaiting) {
        this.toast('Mất kết nối tới phòng chờ Online.', true);
        this.leaveOnlineRoom();
      }
    });
  }

  sendWs(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
  }

  syncOnlineModalMode(isWaiting) {
    const onlineModal = document.getElementById('online-modal');
    if (!onlineModal) return;
    onlineModal.classList.toggle('is-waiting-screen', Boolean(isWaiting));
    onlineModal.classList.toggle('modal-fullscreen', Boolean(isWaiting));
    onlineModal.classList.toggle('online-lobby-side', !isWaiting);
    const closeBtn = document.getElementById('btn-close-online-panel');
    if (closeBtn) closeBtn.title = isWaiting ? 'Về Menu (Esc)' : 'Đóng (Esc)';
  }

  handleWsMessage(msg) {
    if (msg.type === 'welcome') {
      this.myPlayer = msg.playerNumber;
      this.myReady = msg.playerNumber === 1;
      const d = this.getSelectedDeck();
      if (d?.cards) this.sendWs({ type: 'setDeck', deck: d.cards, deckName: d.name });
      document.getElementById('online-lobby-body')?.classList.add('hidden');
      document.getElementById('online-mode-tabs')?.classList.add('hidden');
      document.getElementById('waiting-room')?.classList.remove('hidden');
      this.syncOnlineModalMode(true);
      const titleEl = document.getElementById('online-modal-title');
      if (titleEl) titleEl.textContent = `PHÒNG CHỜ #${msg.roomId || this.roomId}`;
      document.getElementById('waiting-room-code').textContent = msg.roomId || this.roomId;
      this.updateWaitingRoomUI(msg);
    } else if (msg.type === 'roomUpdate') {
      this.updateWaitingRoomUI(msg);
    } else if (msg.type === 'lobbySystem') {
      this.appendLobbyChat('', msg.text, true);
    } else if (msg.type === 'kicked' || msg.type === 'roomClosed') {
      this.toast(msg.message || 'Phòng đã đóng.', true);
      this.leaveOnlineRoom();
    } else if (msg.type === 'autoMatchInit') {
      document.getElementById('online-modal')?.classList.remove('show');
      document.getElementById('shop-modal')?.classList.remove('show');
      document.getElementById('inventory-modal')?.classList.remove('show');
      document.getElementById('checkin-modal')?.classList.remove('show');
      document.getElementById('deck-builder-modal')?.classList.remove('show');
      document.getElementById('menu-active-room-chip')?.classList.add('hidden');
      this.matchRewardGranted = false;
      this.requestMatchStartToken('online', false);
      if (this.myPlayer === 1) {
        const d1 = msg.playerDecks?.[1] || this.getSelectedDeck().cards;
        const d2 = msg.playerDecks?.[2] || STARTER_DECKS[1].cards;
        const guesser = msg.coinGuesser === 2 ? 2 : 1;
        this.state = this.engine.createMatch(d1, d2, msg.playerNames, guesser, {
          mulligan: true,
          coinToss: true,
          coinGuesser: guesser,
        });
        this.playerNames = msg.playerNames;
        this.lastLogCount = 0;
        this.courtPeeked = false;
        this.activeOverlayKey = null;
        this.prevRenderSnap = null;
        this.lastShownBannerId = null;
        this.skillBannerHoldUntil = 0;
        this.matchSkillsUsedCount = 0;
        this.lastShownCoinTossId = null;
        this.coinFlipHoldUntil = 0;
        this.lastCelebratedScoreKey = '0-0-0';
        this.clearVfxStage(true);
        document.getElementById('chat-messages').innerHTML = '';
        this.sendWs({ type: 'syncFullState', state: this.state });
        this.openGameScreen(`ONLINE #${this.roomId}`);
        this.renderBoard();
        if (this.state.hands[1]?.[0]) this.renderCardScout(this.state.hands[1][0], 'preview');
      }
    } else if (msg.type === 'autoActionRelay') {
      if (this.myPlayer === 1 && this.state) {
        this.applyActionWithVfx(msg.action);
        this.sendWs({ type: 'syncFullState', state: this.state });
      }
    } else if (msg.type === 'fullStateSync') {
      // Host (P1) owns the authoritative unsanitized match state; only accept fullStateSync on reconnect (when this.state is null)
      if (this.myPlayer === 1 && this.state) return;
      document.getElementById('online-modal')?.classList.remove('show');
      document.getElementById('shop-modal')?.classList.remove('show');
      document.getElementById('inventory-modal')?.classList.remove('show');
      document.getElementById('checkin-modal')?.classList.remove('show');
      document.getElementById('deck-builder-modal')?.classList.remove('show');
      document.getElementById('menu-active-room-chip')?.classList.add('hidden');
      this.state = msg.state;
      this.playerNames = msg.state.playerNames || this.playerNames;
      this.openGameScreen(`ONLINE #${this.roomId}`);
      this.renderBoard();
      if (!this.currentPreviewCard) {
        const firstCard = (this.state.hands?.[this.myPlayer] || []).find((c) => c && !c.hidden);
        if (firstCard) this.renderCardScout(firstCard, 'preview');
      }
    } else if (msg.type === 'chat') {
      if (!document.getElementById('game-screen')?.classList.contains('hidden')) {
        this.appendChat(msg.sender, msg.text, 'chat');
      } else {
        this.appendLobbyChat(msg.sender, msg.text, false);
      }
    } else if (msg.type === 'log') {
      this.appendChat('Log', msg.text, 'log');
    } else if (msg.type === 'error') {
      this.toast(msg.message, true);
      if (msg.code === 'WRONG_PASSWORD' || msg.code === 'ROOM_FULL') this.leaveOnlineRoom();
    }
  }

  updateWaitingRoomUI(snap) {
    this.currentRoomMeta = snap;
    const players = snap.players || {};
    const deckNames = snap.deckNames || {};
    const ready = snap.ready || { 1: true, 2: false };
    const p1 = players[1];
    const p2 = players[2];

    const nameEl = document.getElementById('waiting-room-name');
    if (nameEl && snap.roomName) nameEl.textContent = snap.roomName;
    const visEl = document.getElementById('waiting-room-vis');
    if (visEl) {
      visEl.textContent = snap.isPrivate ? 'RIÊNG TƯ' : 'CÔNG KHAI';
      visEl.classList.toggle('is-private', Boolean(snap.isPrivate));
    }
    document.getElementById('waiting-room-lock')?.classList.toggle('hidden', !snap.hasPassword);

    document.getElementById('slot-p1-name').textContent = p1 || 'Đang chờ...';
    document.getElementById('slot-p2-name').textContent = p2 || 'Đang chờ đối thủ...';
    document.getElementById('slot-p1-deck').textContent = p1 ? (deckNames[1] || 'Đã chọn bộ bài') : '-';
    document.getElementById('slot-p2-deck').textContent = p2 ? (deckNames[2] || 'Đã chọn bộ bài') : '-';

    const s1 = document.getElementById('status-p1');
    const s2 = document.getElementById('status-p2');
    if (s1) { s1.textContent = p1 ? 'CHỦ PHÒNG' : 'TRỐNG'; s1.classList.toggle('is-ready', Boolean(p1)); }
    if (s2) {
      s2.textContent = !p2 ? 'TRỐNG' : (ready[2] ? 'SẴN SÀNG' : 'CHƯA SẴN SÀNG');
      s2.classList.toggle('is-ready', Boolean(p2 && ready[2]));
    }

    document.getElementById('slot-p1')?.classList.toggle('joined', Boolean(p1));
    document.getElementById('slot-p2')?.classList.toggle('joined', Boolean(p2));
    document.getElementById('btn-kick-p2')?.classList.toggle('hidden', !(this.myPlayer === 1 && p2));
    document.getElementById('btn-share-room-chat')?.classList.toggle('hidden', !(this.myPlayer === 1 && !p2 && !snap.started));

    const readyBtn = document.getElementById('btn-toggle-ready');
    const startBtn = document.getElementById('btn-start-match');
    if (readyBtn) {
      this.myReady = Boolean(ready[2]);
      readyBtn.textContent = this.myReady ? 'Hủy sẵn sàng' : 'Sẵn sàng';
      readyBtn.className = `${this.myReady ? 'btn btn-ghost' : 'btn btn-primary'}${this.myPlayer !== 2 ? ' hidden' : ''}`;
    }
    if (startBtn) {
      startBtn.classList.toggle('hidden', this.myPlayer !== 1);
      startBtn.disabled = !(this.myPlayer === 1 && p1 && p2 && ready[2]);
    }
    const roomChip = document.getElementById('menu-active-room-chip');
    const roomChipLabel = document.getElementById('menu-active-room-label');
    const cnt = (p1 ? 1 : 0) + (p2 ? 1 : 0);
    if (roomChip && this.roomId) {
      roomChip.classList.remove('hidden');
      if (roomChipLabel) roomChipLabel.textContent = `PHÒNG #${this.roomId} (${cnt}/2)`;
    }
  }

  leaveOnlineRoom() {
    if (this.ws) {
      this.intentionalWsClose = true;
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.roomId = null;
    this.currentRoomMeta = null;
    this.currentRoomPassword = '';
    this.state = null;
    this.myReady = false;
    this.syncHubStatus();
    document.getElementById('menu-active-room-chip')?.classList.add('hidden');
    const titleEl = document.getElementById('online-modal-title');
    if (titleEl) titleEl.textContent = 'PHÒNG ĐẤU ONLINE';
    document.getElementById('waiting-room')?.classList.add('hidden');
    document.getElementById('online-lobby-body')?.classList.remove('hidden');
    document.getElementById('online-mode-tabs')?.classList.remove('hidden');
    this.syncOnlineModalMode(false);
    if (document.getElementById('online-modal')?.classList.contains('show')) {
      this.fetchOnlineRooms();
    }
  }

  // =========================================================================
  // SOCIAL HUB (GLOBAL CHAT, ONLINE PRESENCE & 1-CLICK MATCH INVITE)
  // =========================================================================
  connectSocialHub() {
    if (!this.authToken || !this.authAccount) return;
    if (this.hubWs && (this.hubWs.readyState === WebSocket.OPEN || this.hubWs.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.hubIntentionalClose = false;
    if (this.hubReconnectTimer) { clearTimeout(this.hubReconnectTimer); this.hubReconnectTimer = null; }
    const wsBase = (this.serverUrl || DEFAULT_SERVER_URL).replace(/^http/, 'ws');
    let ws;
    try {
      ws = new WebSocket(`${wsBase}/ws/hub`);
    } catch {
      return;
    }
    this.hubWs = ws;
    this.hubAuthed = false;

    ws.addEventListener('open', () => {
      if (this.hubWs !== ws) return;
      const inGame = !document.getElementById('game-screen')?.classList.contains('hidden');
      const status = inGame ? 'match' : (this.ws && this.roomId ? 'room' : 'lobby');
      try {
        ws.send(JSON.stringify({ type: 'auth', token: this.authToken, status, roomId: this.roomId || '' }));
      } catch {}
      if (this.hubPingTimer) clearInterval(this.hubPingTimer);
      this.hubPingTimer = setInterval(() => {
        if (this.hubWs === ws && ws.readyState === WebSocket.OPEN) {
          try { ws.send(JSON.stringify({ type: 'ping' })); } catch {}
        }
      }, 25000);
    });

    ws.addEventListener('message', (ev) => {
      if (this.hubWs !== ws) return;
      try { this.handleHubMessage(JSON.parse(ev.data)); } catch {}
    });

    ws.addEventListener('close', () => {
      if (this.hubWs !== ws) return;
      this.hubWs = null;
      this.hubAuthed = false;
      if (this.hubPingTimer) { clearInterval(this.hubPingTimer); this.hubPingTimer = null; }
      if (this.hubIntentionalClose || !this.authToken) return;
      this.hubReconnectTimer = setTimeout(() => this.connectSocialHub(), 4000);
    });
  }

  disconnectSocialHub() {
    this.hubIntentionalClose = true;
    if (this.hubReconnectTimer) { clearTimeout(this.hubReconnectTimer); this.hubReconnectTimer = null; }
    if (this.hubPingTimer) { clearInterval(this.hubPingTimer); this.hubPingTimer = null; }
    if (this.hubWs) {
      try { this.hubWs.close(); } catch {}
      this.hubWs = null;
    }
    this.hubAuthed = false;
    this.hubOnline = [];
    this.hubUnread = 0;
    this.updateSocialBadges();
  }

  sendHub(payload) {
    if (this.hubWs && this.hubWs.readyState === WebSocket.OPEN && this.hubAuthed) {
      try { this.hubWs.send(JSON.stringify(payload)); return true; } catch {}
    }
    return false;
  }

  syncHubStatus() {
    if (!this.hubAuthed) return;
    const inGame = !document.getElementById('game-screen')?.classList.contains('hidden');
    const status = inGame ? 'match' : (this.ws && this.roomId ? 'room' : 'lobby');
    this.sendHub({
      type: 'status',
      status,
      roomId: this.roomId || '',
      displayName: this.playerName,
    });
  }

  handleHubMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'hubWelcome') {
      this.hubAuthed = true;
      this.hubMessages = Array.isArray(msg.messages) ? msg.messages : [];
      this.hubOnline = Array.isArray(msg.online) ? msg.online : [];
      this.updateSocialBadges();
      this.renderSocialChat(true);
      this.renderSocialOnline();
    } else if (msg.type === 'onlineList') {
      this.hubOnline = Array.isArray(msg.online) ? msg.online : [];
      this.updateSocialBadges();
      this.renderSocialOnline();
    } else if (msg.type === 'chatMsg' && msg.msg) {
      this.hubMessages.push(msg.msg);
      if (this.hubMessages.length > 50) this.hubMessages.shift();
      const drawerOpen = !document.getElementById('social-drawer')?.classList.contains('hidden');
      if (!drawerOpen || this.socialActiveTab !== 'chat') {
        if (Number(msg.msg.userId) !== Number(this.authAccount?.id)) {
          this.hubUnread += 1;
          this.updateSocialBadges();
        }
      }
      this.renderSocialChat(true);
    } else if (msg.type === 'chatDeleted' && msg.msgId) {
      this.hubMessages = this.hubMessages.filter((m) => m.id !== msg.msgId);
      if (this.socialEditTarget?.id === msg.msgId || this.socialReplyTarget?.id === msg.msgId) {
        this.clearSocialComposer(true);
      }
      this.renderSocialChat(false);
    } else if (msg.type === 'chatEdited' && msg.msgId) {
      const target = this.hubMessages.find((m) => m.id === msg.msgId);
      if (target) {
        target.text = msg.text;
        target.editedAt = msg.editedAt || Date.now();
        this.renderSocialChat(false);
      }
    } else if (msg.type === 'matchInvite') {
      this.showIncomingMatchInvite(msg);
    } else if (msg.type === 'inviteSent') {
      this.toast(`Đã gửi lời mời đấu đến ${msg.targetName || 'người chơi'}!`);
    } else if (msg.type === 'inviteDeclined') {
      this.toast(`${msg.byName || 'Đối thủ'} đã từ chối lời mời đấu.`, true);
    } else if (msg.type === 'hubError') {
      if (msg.message) this.toast(msg.message, true);
    } else if (msg.type === 'hubInfo') {
      if (msg.message) this.toast(msg.message);
    }
  }

  updateSocialBadges() {
    const cnt = this.hubOnline.length;
    const topCnt = document.getElementById('menu-online-count');
    const tabCnt = document.getElementById('social-tab-online-count');
    if (topCnt) topCnt.textContent = String(cnt);
    if (tabCnt) tabCnt.textContent = String(cnt);
    document.getElementById('social-notify-dot')?.classList.toggle('hidden', this.hubUnread <= 0);
  }

  toggleSocialDrawer(forceState = null) {
    const drawer = document.getElementById('social-drawer');
    const chip = document.getElementById('menu-social-chip');
    if (!drawer) return;
    const isHidden = drawer.classList.contains('hidden');
    const nextOpen = forceState === null ? isHidden : Boolean(forceState);
    drawer.classList.toggle('hidden', !nextOpen);
    chip?.classList.toggle('is-open', nextOpen);
    if (nextOpen) {
      if (!this.hubWs) this.connectSocialHub();
      if (this.socialActiveTab === 'chat') {
        this.hubUnread = 0;
        this.updateSocialBadges();
      }
      this.renderSocialChat(true);
      this.renderSocialOnline();
      if (this.socialActiveTab === 'chat') {
        setTimeout(() => document.getElementById('social-chat-input')?.focus(), 50);
      }
    }
  }

  setSocialTab(tab) {
    this.socialActiveTab = tab === 'online' ? 'online' : 'chat';
    document.querySelectorAll('#social-tabs .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.socialTab === this.socialActiveTab);
    });
    document.getElementById('social-chat-pane')?.classList.toggle('hidden', this.socialActiveTab !== 'chat');
    document.getElementById('social-online-pane')?.classList.toggle('hidden', this.socialActiveTab !== 'online');
    if (this.socialActiveTab === 'chat') {
      this.hubUnread = 0;
      this.updateSocialBadges();
      this.renderSocialChat(true);
    } else {
      this.renderSocialOnline();
    }
  }

  formatChatClock(ts) {
    const d = new Date(Number(ts) || Date.now());
    const pad = (v) => String(v).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  closeSocialMsgMenus() {
    this.openSocialMenuId = null;
    document.querySelectorAll('#social-chat-messages .social-msg-menu').forEach((el) => el.classList.add('hidden'));
    document.querySelectorAll('#social-chat-messages .social-more-btn').forEach((el) => el.classList.remove('is-open'));
  }

  startReplySocialMsg(msg) {
    this.closeSocialMsgMenus();
    this.socialEditTarget = null;
    this.socialReplyTarget = {
      id: msg.id,
      displayName: msg.displayName || msg.username || 'Player',
      text: msg.kind === 'room' ? `[Phòng #${msg.roomId}] ${msg.roomName || ''}`.trim() : (msg.text || ''),
    };
    this.syncSocialComposerUI();
    document.getElementById('social-chat-input')?.focus();
  }

  startEditSocialMsg(msg) {
    this.closeSocialMsgMenus();
    if (msg.kind !== 'chat') return;
    this.socialReplyTarget = null;
    this.socialEditTarget = { id: msg.id, text: msg.text || '' };
    this.syncSocialComposerUI();
    const inp = document.getElementById('social-chat-input');
    if (inp) {
      inp.value = msg.text || '';
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }

  clearSocialComposer(clearInput = false) {
    const wasEditing = Boolean(this.socialEditTarget);
    this.socialReplyTarget = null;
    this.socialEditTarget = null;
    if (clearInput && wasEditing) {
      const inp = document.getElementById('social-chat-input');
      if (inp) inp.value = '';
    }
    this.syncSocialComposerUI();
  }

  syncSocialComposerUI() {
    const bar = document.getElementById('social-composer-bar');
    const info = document.getElementById('social-composer-info');
    const sendBtn = document.getElementById('btn-social-chat-send');
    if (!bar || !info) return;
    if (this.socialEditTarget) {
      info.innerHTML = '<strong>Đang sửa tin nhắn</strong>';
      bar.classList.remove('hidden');
      if (sendBtn) sendBtn.textContent = 'Lưu';
    } else if (this.socialReplyTarget) {
      info.innerHTML = `<strong>Trả lời ${this.escapeHtml(this.socialReplyTarget.displayName)}</strong><span>${this.escapeHtml(this.socialReplyTarget.text)}</span>`;
      bar.classList.remove('hidden');
      if (sendBtn) sendBtn.textContent = 'Gửi';
    } else {
      bar.classList.add('hidden');
      if (sendBtn) sendBtn.textContent = 'Gửi';
    }
  }

  renderSocialChat(scrollBottom = false) {
    const box = document.getElementById('social-chat-messages');
    if (!box) return;
    this.openSocialMenuId = null;
    if (!this.hubAuthed && this.hubMessages.length === 0) {
      box.innerHTML = '<div class="room-list-empty">Đang kết nối Sảnh Chat...</div>';
      return;
    }
    if (this.hubMessages.length === 0) {
      box.innerHTML = '<div class="room-list-empty">Chưa có tin nhắn nào. Hãy mở lời chào sảnh nhé!</div>';
      return;
    }
    const myId = Number(this.authAccount?.id);
    const isAdmin = this.authAccount?.role === 'admin';
    box.innerHTML = '';
    for (const m of this.hubMessages) {
      const isSelf = Number(m.userId) === myId;
      const item = document.createElement('div');
      item.className = 'social-chat-item' + (isSelf ? ' is-self' : '');

      const meta = document.createElement('div');
      meta.className = 'social-chat-meta';
      const author = document.createElement('div');
      author.className = 'social-chat-author';
      author.innerHTML = `<strong>${this.escapeHtml(m.displayName || m.username || 'Player')}</strong><span class="social-chat-time">${this.formatChatClock(m.ts)}</span>${m.editedAt ? '<span class="social-edited-tag">(đã sửa)</span>' : ''}`;
      meta.appendChild(author);

      const tools = document.createElement('div');
      tools.className = 'social-chat-tools';
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'social-more-btn';
      moreBtn.textContent = '⋯';
      moreBtn.title = 'Tùy chọn';
      moreBtn.setAttribute('aria-label', 'Tùy chọn');

      const menu = document.createElement('div');
      menu.className = 'social-msg-menu hidden';

      if (isSelf) {
        if (m.kind === 'chat') {
          const editItem = document.createElement('button');
          editItem.type = 'button';
          editItem.className = 'social-msg-menu-item';
          editItem.textContent = 'Sửa';
          editItem.addEventListener('click', (e) => {
            e.stopPropagation();
            this.startEditSocialMsg(m);
          });
          menu.appendChild(editItem);
        }
        const delItem = document.createElement('button');
        delItem.type = 'button';
        delItem.className = 'social-msg-menu-item is-danger';
        delItem.textContent = 'Xóa';
        delItem.addEventListener('click', (e) => {
          e.stopPropagation();
          this.closeSocialMsgMenus();
          this.sendHub({ type: 'deleteMsg', msgId: m.id });
        });
        menu.appendChild(delItem);
      } else {
        const replyItem = document.createElement('button');
        replyItem.type = 'button';
        replyItem.className = 'social-msg-menu-item';
        replyItem.textContent = 'Trả lời';
        replyItem.addEventListener('click', (e) => {
          e.stopPropagation();
          this.startReplySocialMsg(m);
        });
        menu.appendChild(replyItem);

        if (isAdmin) {
          const delItem = document.createElement('button');
          delItem.type = 'button';
          delItem.className = 'social-msg-menu-item is-danger';
          delItem.textContent = 'Xóa';
          delItem.addEventListener('click', (e) => {
            e.stopPropagation();
            this.closeSocialMsgMenus();
            this.sendHub({ type: 'deleteMsg', msgId: m.id });
          });
          menu.appendChild(delItem);
        }
      }

      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = menu.classList.contains('hidden');
        this.closeSocialMsgMenus();
        if (willOpen) {
          menu.classList.remove('hidden');
          moreBtn.classList.add('is-open');
          this.openSocialMenuId = m.id;
        }
      });

      tools.appendChild(moreBtn);
      tools.appendChild(menu);
      meta.appendChild(tools);
      item.appendChild(meta);

      if (m.replyTo && m.replyTo.displayName) {
        const quote = document.createElement('div');
        quote.className = 'social-reply-quote';
        quote.innerHTML = `<span class="social-reply-arrow">↳</span><strong>${this.escapeHtml(m.replyTo.displayName)}:</strong><span>${this.escapeHtml(m.replyTo.text || '')}</span>`;
        item.appendChild(quote);
      }

      if (m.kind === 'room') {
        const card = document.createElement('div');
        card.className = 'social-room-card';
        const info = document.createElement('div');
        info.className = 'social-room-info';
        info.innerHTML = `<strong>${this.escapeHtml(m.roomName || `Phòng #${m.roomId}`)}</strong><span>MÃ #${this.escapeHtml(m.roomId)}${m.hasPassword ? ' | CÓ MẬT KHẨU' : ' | CÔNG KHAI'}</span>`;
        card.appendChild(info);
        if (!isSelf) {
          const joinBtn = document.createElement('button');
          joinBtn.type = 'button';
          joinBtn.className = 'btn btn-primary btn-sm';
          joinBtn.textContent = 'Vào phòng';
          joinBtn.addEventListener('click', () => this.joinRoomFromSocialChat(m.roomId, Boolean(m.hasPassword)));
          card.appendChild(joinBtn);
        }
        item.appendChild(card);
      } else {
        const body = document.createElement('div');
        body.className = 'social-chat-text';
        body.textContent = m.text || '';
        item.appendChild(body);
      }
      box.appendChild(item);
    }
    if (scrollBottom) box.scrollTop = box.scrollHeight;
  }

  renderSocialOnline() {
    const list = document.getElementById('social-online-list');
    if (!list) return;
    if (this.hubOnline.length === 0) {
      list.innerHTML = '<div class="room-list-empty">Chưa có người chơi nào trực tuyến.</div>';
      return;
    }
    const myId = Number(this.authAccount?.id);
    const statusLabel = { lobby: 'Ở sảnh', room: 'Trong phòng', match: 'Đang đấu' };
    list.innerHTML = '';
    for (const u of this.hubOnline) {
      const isSelf = Number(u.userId) === myId;
      const row = document.createElement('div');
      row.className = 'social-online-row';

      const left = document.createElement('div');
      left.className = 'social-online-left';
      left.innerHTML = `
        <div class="social-online-name">
          <strong>${this.escapeHtml(u.displayName || u.username)}${isSelf ? ' (Bạn)' : ''}</strong>
        </div>
        <div class="social-online-sub">
          <span>@${this.escapeHtml(u.username)}</span>
          <span class="social-status-tag is-${u.status || 'lobby'}">${statusLabel[u.status] || 'Ở sảnh'}</span>
        </div>
      `;
      row.appendChild(left);

      const actions = document.createElement('div');
      actions.className = 'social-online-actions';
      if (!isSelf) {
        const invBtn = document.createElement('button');
        invBtn.type = 'button';
        invBtn.className = 'btn btn-primary btn-sm';
        invBtn.textContent = 'Mời đấu';
        invBtn.disabled = u.status === 'match';
        invBtn.addEventListener('click', () => this.inviteOnlineUser(u.userId, u.displayName || u.username));
        actions.appendChild(invBtn);
      }
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  sendSocialChat() {
    const inp = document.getElementById('social-chat-input');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;

    if (this.socialEditTarget) {
      const ok = this.sendHub({ type: 'editMsg', msgId: this.socialEditTarget.id, text });
      if (!ok) return this.toast('Chưa kết nối được Sảnh Chat, đang kết nối lại...', true);
      inp.value = '';
      this.clearSocialComposer(false);
      return;
    }

    const payload = { type: 'chat', text };
    if (this.socialReplyTarget?.id) payload.replyToId = this.socialReplyTarget.id;
    if (!this.sendHub(payload)) {
      return this.toast('Chưa kết nối được Sảnh Chat, đang kết nối lại...', true);
    }
    inp.value = '';
    this.clearSocialComposer(false);
  }

  shareCurrentRoomToChat() {
    if (!this.roomId || this.myPlayer !== 1) return;
    const ok = this.sendHub({
      type: 'shareRoom',
      roomId: this.roomId,
      roomName: this.currentRoomMeta?.roomName || `Phòng của ${this.playerName}`,
      hasPassword: Boolean(this.currentRoomMeta?.hasPassword),
    });
    if (ok) this.toast('Đã đăng lời mời vào phòng lên Sảnh Chat!');
    else this.toast('Chưa kết nối Sảnh Chat.', true);
  }

  joinRoomFromSocialChat(roomId, hasPassword) {
    const check = this.validatePlayableDeck(this.getSelectedDeck());
    if (!check.ok) return this.toast(check.error, true);
    let pass = '';
    if (hasPassword) {
      const entered = window.prompt(`Nhập mật khẩu cho phòng #${roomId}:`);
      if (entered === null) return;
      pass = entered.trim();
    }
    this.toggleSocialDrawer(false);
    document.getElementById('bot-setup-modal')?.classList.remove('show');
    document.getElementById('online-modal')?.classList.add('show');
    this.connectRoomWebSocket(roomId, pass);
  }

  async inviteOnlineUser(targetUserId, targetName = '') {
    if (!this.hubAuthed) return this.toast('Chưa kết nối Sảnh Chat.', true);
    const check = this.validatePlayableDeck(this.getSelectedDeck());
    if (!check.ok) return this.toast(check.error, true);

    // If already host in a waiting room, invite directly to current room
    if (this.ws && this.roomId && this.myPlayer === 1 && !this.currentRoomMeta?.started) {
      this.sendHub({
        type: 'invite',
        targetUserId,
        roomId: this.roomId,
        roomName: this.currentRoomMeta?.roomName || `Phòng của ${this.playerName}`,
        password: this.currentRoomPassword || '',
      });
      return;
    }

    // Otherwise auto-create a private room, enter it, and dispatch 1-click invite!
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
      const roomName = `Thách đấu của ${this.playerName}`;
      const res = await fetch(`${this.serverUrl}/api/rooms`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          hostName: this.playerName,
          roomName,
          isPrivate: true,
          password: '',
        }),
      });
      const data = await res.json();
      if (!data.ok || !data.roomId) throw new Error(data.error || 'Không tạo được phòng mời');
      this.toggleSocialDrawer(false);
      document.getElementById('bot-setup-modal')?.classList.remove('show');
      document.getElementById('online-modal')?.classList.add('show');
      this.connectRoomWebSocket(data.roomId, '');
      this.sendHub({
        type: 'invite',
        targetUserId,
        roomId: data.roomId,
        roomName,
        password: '',
      });
    } catch (err) {
      this.toast(`Không mời được ${targetName || 'người chơi'}: ${err.message}`, true);
    }
  }

  showIncomingMatchInvite(inv) {
    // Don't interrupt player while actively inside a match
    const inGame = !document.getElementById('game-screen')?.classList.contains('hidden');
    if (inGame) return;
    this.hideIncomingMatchInvite();
    this.pendingMatchInvite = inv;
    const banner = document.getElementById('match-invite-banner');
    const fromEl = document.getElementById('match-invite-from');
    const roomEl = document.getElementById('match-invite-room');
    const timerEl = document.getElementById('match-invite-timer');
    if (!banner) return;
    if (fromEl) fromEl.textContent = inv.fromName || inv.fromUsername || 'Người chơi';
    if (roomEl) roomEl.textContent = `${inv.roomName || 'Phòng đấu'} (#${inv.roomId})`;
    banner.classList.remove('hidden');
    this.sfx.playUiClick();

    const updateTick = () => {
      const rem = Math.max(0, Math.ceil(((inv.expiresAt || Date.now()) - Date.now()) / 1000));
      if (timerEl) timerEl.textContent = `${rem}s`;
      if (rem <= 0) this.hideIncomingMatchInvite();
    };
    updateTick();
    this.matchInviteTimer = setInterval(updateTick, 500);
  }

  hideIncomingMatchInvite() {
    if (this.matchInviteTimer) { clearInterval(this.matchInviteTimer); this.matchInviteTimer = null; }
    this.pendingMatchInvite = null;
    document.getElementById('match-invite-banner')?.classList.add('hidden');
  }

  acceptIncomingMatchInvite() {
    const inv = this.pendingMatchInvite;
    this.hideIncomingMatchInvite();
    if (!inv || !inv.roomId) return;
    const check = this.validatePlayableDeck(this.getSelectedDeck());
    if (!check.ok) return this.toast(check.error, true);
    this.toggleSocialDrawer(false);
    document.getElementById('bot-setup-modal')?.classList.remove('show');
    document.getElementById('deck-builder-modal')?.classList.remove('show');
    document.getElementById('shop-modal')?.classList.remove('show');
    document.getElementById('inventory-modal')?.classList.remove('show');
    document.getElementById('checkin-modal')?.classList.remove('show');
    document.getElementById('online-modal')?.classList.add('show');
    this.connectRoomWebSocket(inv.roomId, inv.password || '');
  }

  declineIncomingMatchInvite() {
    const inv = this.pendingMatchInvite;
    this.hideIncomingMatchInvite();
    if (inv?.fromUserId) {
      this.sendHub({ type: 'inviteDecline', fromUserId: inv.fromUserId, inviteId: inv.inviteId });
    }
  }

  // =========================================================================
  // BOT SETUP TABS & 8-TEAM KNOCKOUT TOURNAMENT UI
  // =========================================================================
  setBotSetupTab(mode) {
    this.botSetupTab = mode === 'tournament' ? 'tournament' : 'free';
    document.querySelectorAll('#bot-mode-tabs .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.botMode === this.botSetupTab);
    });
    document.getElementById('bot-free-view')?.classList.toggle('hidden', this.botSetupTab !== 'free');
    document.getElementById('bot-tournament-view')?.classList.toggle('hidden', this.botSetupTab !== 'tournament');
    if (this.botSetupTab === 'tournament') {
      if (!this.activeTournament) {
        this.activeTournament = this.tournamentMgr.createNew(this.playerName);
      } else {
        this.activeTournament.playerName = this.playerName;
        if (this.activeTournament.qf?.[0]?.a?.isPlayer) this.activeTournament.qf[0].a.name = this.playerName;
      }
      this.renderTournamentBracket();
    }
  }

  renderTournamentBracket() {
    const wrap = document.getElementById('tour-bracket-wrap');
    const statusEl = document.getElementById('tour-status-meta');
    const playBtn = document.getElementById('btn-tour-play');
    const resetBtn = document.getElementById('btn-tour-reset');
    const promoBtn = document.getElementById('btn-tour-claim-promo');
    const t = this.activeTournament;
    if (!wrap || !t) return;

    const renderTeam = (team, winnerId) => {
      if (!team) return '<div class="tour-slot is-tbd"><span>Chờ kết quả...</span></div>';
      const isWin = winnerId && winnerId === team.id;
      const isLose = winnerId && winnerId !== team.id;
      const tierBadge = team.isPlayer
        ? '<span class="tour-tier-tag is-player">BẠN</span>'
        : `<span class="tour-tier-tag tier-${team.tier}">${team.tier}</span>`;
      return `
        <div class="tour-slot${team.isPlayer ? ' is-player' : ''}${isWin ? ' is-win' : ''}${isLose ? ' is-lose' : ''}">
          ${tierBadge}
          <span class="tour-slot-name" title="${this.escapeHtml(team.name)}">${this.escapeHtml(team.name)}</span>
        </div>
      `;
    };

    const renderMatchBox = (m, isCurrent = false, label = '') => `
      <div class="tour-match${isCurrent ? ' is-current' : ''}">
        ${label ? `<div class="tour-match-label">${label}</div>` : ''}
        ${renderTeam(m?.a, m?.winnerId)}
        ${renderTeam(m?.b, m?.winnerId)}
      </div>
    `;

    wrap.innerHTML = `
      <div class="tour-bracket-cols">
        <div class="tour-col">
          <div class="tour-col-head">TỨ KẾT | VÒNG 1</div>
          ${t.qf.map((m, i) => renderMatchBox(m, t.stage === 'qf' && i === 0)).join('')}
        </div>
        <div class="tour-col">
          <div class="tour-col-head">BÁN KẾT | VÒNG 2</div>
          ${t.sf.map((m, i) => renderMatchBox(m, t.stage === 'sf' && i === 0)).join('')}
        </div>
        <div class="tour-col tour-col-finals">
          <div class="tour-col-head">CHUNG KẾT &amp; HẠNG BA</div>
          ${renderMatchBox(t.final, t.stage === 'final', '🏆 CHUNG KẾT')}
          ${renderMatchBox(t.third, t.stage === 'third', '🥉 TRANH HẠNG BA')}
        </div>
      </div>
    `;

    const opp = this.tournamentMgr.getCurrentPlayerOpponent(t);
    const hasFreePromo = Boolean(t.freePromoPending);
    promoBtn?.classList.toggle('hidden', !hasFreePromo);
    resetBtn?.classList.toggle('hidden', t.stage === 'qf' && !t.qf[0].winnerId);

    if (t.stage === 'finished') {
      const pr = TOURNAMENT_PRIZES[t.placement] || TOURNAMENT_PRIZES[8];
      if (statusEl) statusEl.innerHTML = `<strong>${pr.badge}</strong> - ${pr.title} (+${pr.coins} VB Coin${pr.freePromoPack ? ' + 1 Promo Pack' : ''})`;
      if (playBtn) playBtn.innerHTML = '<span>ĐĂNG KÝ GIẢI MỚI →</span>';
    } else if (opp) {
      const stageTxt = this.tournamentMgr.getStageLabel(t.stage);
      if (statusEl) statusEl.innerHTML = `<strong>${stageTxt}</strong> - Đối thủ: <strong>[${opp.tier}] ${this.escapeHtml(opp.name)}</strong>`;
      if (playBtn) playBtn.innerHTML = `<span>ĐẤU ${t.stage === 'qf' ? 'TỨ KẾT' : (t.stage === 'sf' ? 'BÁN KẾT' : (t.stage === 'final' ? 'CHUNG KẾT' : 'TRANH HẠNG BA'))} →</span>`;
    }
  }

  handleTournamentPlayClick() {
    if (!this.activeTournament || this.activeTournament.stage === 'finished') {
      this.activeTournament = this.tournamentMgr.createNew(this.playerName);
      this.renderTournamentBracket();
      this.syncAccountMetaToServer();
      return;
    }
    const opp = this.tournamentMgr.getCurrentPlayerOpponent(this.activeTournament);
    if (!opp?.deck) return;
    document.getElementById('bot-setup-modal')?.classList.remove('show');
    this.inTournamentMatch = true;
    const badge = this.tournamentMgr.getStageLabel(this.activeTournament.stage).split(' ')[0];
    this.startLocalMatch(opp.deck.id, `GIẢI | ${badge}`);
  }

  async claimTournamentFreePromoPack() {
    if (!this.shop || this.shopBusy) return;
    // Wait for any in-flight match-reward deposit first so the Promo Pack is guaranteed in Inventory
    if (this._pendingMatchRewardPromise) {
      try { await this._pendingMatchRewardPromise; } catch {}
    }
    // Primary path: open the Champion Promo Pack directly from Inventory (deposited by /api/account/match-reward)
    if ((Number(this.inventory?.['HV-PR-EN']) || 0) > 0) {
      if (this.activeTournament?.freePromoPending) {
        this.activeTournament.freePromoPending = false;
        this.tournamentMgr?.save(this.activeTournament);
        this.syncAccountMetaToServer();
      }
      document.getElementById('bot-setup-modal')?.classList.remove('show');
      document.getElementById('match-result-modal')?.classList.remove('show');
      this.renderTournamentBracket();
      await this.openInventoryItem('HV-PR-EN', 1);
      return;
    }
    // Legacy fallback if an older account still has server-side freePromoPending flag
    if (!this.activeTournament?.freePromoPending) return;
    this.shopBusy = true;
    await this.apiCall('/api/account/profile', 'POST', { tournament: this.activeTournament });
    const apiRes = await this.apiCall('/api/shop/free-promo', 'POST', {});
    this.shopBusy = false;
    if (!apiRes.ok || !apiRes.packResult) return this.toast(apiRes.error || 'Không mở được Promo Pack.', true);
    if (apiRes.account) this.applyServerAccount(apiRes.account);
    const res = this.shop.hydrateServerPackResult(apiRes.packResult, 0, true);
    if (!res) return;
    this.renderTournamentBracket();

    document.getElementById('bot-setup-modal')?.classList.remove('show');
    document.getElementById('match-result-modal')?.classList.remove('show');
    this.clearPackFlipTimers();
    this.updateCurrencyUI();
    document.getElementById('shop-modal')?.classList.add('show');
    this.beginPackSession(res);
  }

  // =========================================================================
  // START LOCAL MATCH VS BOT AI (AUTO-SKILL ONLY)
  // =========================================================================
  startLocalMatch(oppPresetId = 'auto', modeBadge = 'VS BOT') {
    if (!this.engine) return this.toast('Dữ liệu thẻ đang tải...', true);
    const selectedDeck = this.getSelectedDeck();
    const check = this.validatePlayableDeck(selectedDeck);
    if (!check.ok) return this.toast(check.error, true);
    if (this.ws) this.leaveOnlineRoom();
    this.clearBotTimer();
    this.playMode = 'bot';
    this.myPlayer = 1;
    const p1Deck = selectedDeck.cards;

    let botDeck = getBotDeckById(oppPresetId);
    if (!botDeck && String(oppPresetId).startsWith('rand_')) {
      botDeck = pickRandomBotDeck({ tier: String(oppPresetId).slice(5) });
    }
    if (!botDeck) {
      botDeck = pickRandomBotDeck({});
    }
    const p2Name = `Bot [${botDeck.tier}] ${botDeck.school}`;

    this.playerNames = { 1: this.playerName, 2: p2Name };
    this.state = this.engine.createMatch(p1Deck, botDeck.cards, this.playerNames, 1, {
      mulligan: true,
      coinToss: true,
      coinGuesser: 1,
    });
    this.lastLogCount = 0;
    this.courtPeeked = false;
    this.activeOverlayKey = null;
    this.prevRenderSnap = null;
    this.lastShownBannerId = null;
    this.skillBannerHoldUntil = 0;
    this.matchSkillsUsedCount = 0;
    this.lastShownCoinTossId = null;
    this.coinFlipHoldUntil = 0;
    this.lastCelebratedScoreKey = '0-0-0';
    this.matchRewardGranted = false;
    this.requestMatchStartToken('bot', Boolean(this.inTournamentMatch));
    this.justEnteredCardIds.clear();
    this.justDrawnCardIds.clear();
    this.clearVfxStage(true);

    document.getElementById('chat-messages').innerHTML = '';
    this.openGameScreen(modeBadge);
    this.renderBoard();
    if (this.state.hands[1][0]) this.renderCardScout(this.state.hands[1][0], 'preview');
    this.scheduleBotIfNeeded();
  }

  requestMatchStartToken(playMode = 'bot', isTournament = false) {
    this.activeMatchToken = null;
    if (!this.authToken) {
      this._matchStartPromise = Promise.resolve();
      return;
    }
    this._matchStartPromise = this.apiCall('/api/account/match-start', 'POST', { playMode, isTournament })
      .then((res) => {
        if (res?.ok && res.matchToken) this.activeMatchToken = res.matchToken;
      })
      .catch(() => {});
  }

  openGameScreen(badgeText) {
    this.resetExitMatchConfirm();
    this.toggleSocialDrawer(false);
    this.hideIncomingMatchInvite();
    document.getElementById('lobby-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.remove('hidden');
    document.getElementById('match-mode-badge').textContent = badgeText;
    this.sfx.startMatchAmbience();
    this.syncHubStatus();
  }

  resetExitMatchConfirm() {
    this.exitMatchConfirmArmed = false;
    if (this.exitMatchConfirmTimer) {
      clearTimeout(this.exitMatchConfirmTimer);
      this.exitMatchConfirmTimer = null;
    }
    const btn = document.getElementById('btn-exit-match');
    if (btn) {
      btn.textContent = 'MENU';
      btn.classList.remove('is-confirm-armed');
    }
  }

  exitToLobby() {
    this.resetExitMatchConfirm();
    this.clearBotTimer();
    this.cancelPointerDrag();
    this.clearVfxStage(true);
    this.hideModifierTooltip();
    this.sfx.stopMatchAmbience();
    if (this.playMode === 'online') this.leaveOnlineRoom();
    this.hideCourtOverlay();
    document.getElementById('match-result-modal')?.classList.remove('show');
    document.getElementById('game-screen').classList.add('hidden');
    document.getElementById('lobby-screen').classList.remove('hidden');
    this.syncHubStatus();
  }

  clearBotTimer() {
    if (this.botTimer) { clearTimeout(this.botTimer); this.botTimer = null; }
  }

  scheduleBotIfNeeded() {
    this.clearBotTimer();
    if (this.rulesMode !== 'auto' || this.playMode !== 'bot' || !this.state || this.state.winner) return;
    const pr = this.state.pendingPrompt;
    const botSimMulligan = Boolean(pr?.simultaneous && pr.pendingPlayers?.includes(2));
    const actor = pr ? (botSimMulligan ? 2 : pr.player) : this.state.turnPlayer;
    if (actor !== 2) return;

    const waitMs = BOT_ACTION_DELAY_MS + (this.extraBotDelayMs || 0);
    this.extraBotDelayMs = 0;

    this.botTimer = setTimeout(() => {
      if (!this.state || this.state.winner) return;
      const act = chooseBotAction(this.engine, this.state, 2);
      if (act) {
        this.applyActionWithVfx(act);
        this.scheduleBotIfNeeded();
      }
    }, waitMs);
  }

  // =========================================================================
  // AUTO-SKILL ACTION DISPATCH + ANIMATIONS & SOUND FX
  // =========================================================================
  dispatchAutoAction(action) {
    if (!this.state) return;
    if (this.playMode === 'online') {
      if (this.myPlayer === 1) {
        this.applyActionWithVfx(action);
        this.sendWs({ type: 'syncFullState', state: this.state });
      } else {
        this.sendWs({ type: 'autoActionRelay', action });
      }
      return;
    }
    this.applyActionWithVfx(action);
    this.scheduleBotIfNeeded();
  }

  captureVfxSnapshot(s) {
    if (!s) return null;
    const zoneIds = {};
    for (const p of [1, 2]) {
      zoneIds[p] = {};
      for (const z of Object.keys(s.zones[p] || {})) {
        zoneIds[p][z] = s.zones[p][z]?.uniqueId || null;
      }
    }
    return {
      phase: s.phase,
      turnPlayer: s.turnPlayer,
      sets: { 1: s.sets[1], 2: s.sets[2] },
      winner: s.winner,
      incomingPower: s.incoming?.power || 0,
      incomingType: s.incoming?.type || null,
      receivePower: s.phase === 'receive' ? this.engine.getCurrentReceivePower(s, s.turnPlayer) : 0,
      blockPower: s.phase === 'block' ? this.engine.getCurrentBlockPower(s, s.turnPlayer) : 0,
      stuffedValue: s.rally?.stuffedValue ?? null,
      deflectionTotal: s.rally?.deflectionTotal || 0,
      handIds: {
        1: new Set((s.hands[1] || []).map((c) => c.uniqueId)),
        2: new Set((s.hands[2] || []).map((c) => c.uniqueId)),
      },
      eventCounts: { 1: (s.events[1] || []).length, 2: (s.events[2] || []).length },
      zoneIds,
    };
  }

  applyActionWithVfx(action) {
    this.resetLostConfirm();
    const before = this.captureVfxSnapshot(this.state);
    this.engine.applyAction(this.state, action);
    const after = this.captureVfxSnapshot(this.state);

    // Track newly entered court cards & newly drawn hand cards for slam/draw CSS animations
    this.justEnteredCardIds.clear();
    this.justDrawnCardIds.clear();
    const enteredZones = [];
    let playedEvent = false;
    let drewAny = false;

    if (before && after) {
      for (const p of [1, 2]) {
        for (const z of Object.keys(after.zoneIds[p])) {
          const id = after.zoneIds[p][z];
          if (id && id !== before.zoneIds[p][z]) {
            this.justEnteredCardIds.add(id);
            enteredZones.push({ player: p, zone: z });
          }
        }
        if (after.eventCounts[p] > before.eventCounts[p]) {
          const topEv = this.state.events[p][this.state.events[p].length - 1];
          if (topEv) this.justEnteredCardIds.add(topEv.uniqueId);
          playedEvent = true;
        }
        for (const id of after.handIds[p]) {
          if (!before.handIds[p].has(id)) {
            if (p === this.perspectivePlayer(1)) this.justDrawnCardIds.add(id);
            drewAny = true;
          }
        }
      }
    }

    this.renderBoard();

    // Flash zones where cards just slammed in
    for (const { player, zone } of enteredZones) {
      const visualP = player === this.perspectivePlayer(1) ? 1 : 2;
      const cssZone = zone.startsWith('block-') ? 'block' : zone;
      const zEl = document.querySelector(`.mat-zone[data-player="${visualP}"][data-zone="${cssZone}"]`);
      if (zEl) {
        zEl.classList.remove('zone-impact-flash');
        void zEl.offsetWidth;
        zEl.classList.add('zone-impact-flash');
      }
    }

    // Trigger Sound FX + Visual Banners / Volleyball Arc
    if (!before || !after) return;

    const speedScale = 1;

    // 1) Set Won / Match Won
    if (after.sets[1] !== before.sets[1] || after.sets[2] !== before.sets[2]) {
      const scorer = after.sets[1] > before.sets[1] ? 1 : 2;
      this.triggerScoreCelebrationAudio(after.sets[1], after.sets[2], after.winner || 0);
      this.showPhaseBanner(
        after.winner ? `${this.playerNames[scorer]} CHIẾN THẮNG!` : `${this.playerNames[scorer]} GHI ĐIỂM SET!`,
        `TỈ SỐ SET: ${after.sets[1]} - ${after.sets[2]}`,
        Math.round(1150 * speedScale),
      );
      this.extraBotDelayMs = Math.round(550 * speedScale);
      return;
    }

    // 2) Receive Success Clash Card (DEFENSE vs OFFENSE -> ĐỠ THÀNH CÔNG!)
    if (before.phase === 'receive' && after.phase === 'set') {
      this.sfx.playClashResult('receive');
      this.showClashCard({
        kicker: 'ĐỠ BÓNG',
        leftLabel: 'ĐỠ',
        leftVal: before.receivePower,
        rightLabel: 'CÔNG',
        rightVal: before.incomingPower,
        stamp: 'ĐỠ THÀNH CÔNG!',
        duration: Math.round(780 * speedScale),
      });
      this.extraBotDelayMs = Math.round(480 * speedScale);
      return;
    }

    // 3) Block Success Clash Card + Volleyball Bounce Back!
    if (before.phase === 'block' && after.turnPlayer !== before.turnPlayer) {
      this.sfx.playClashResult('block');
      const stamp = before.stuffedValue !== null ? `CHẶN ĐỨNG (${before.stuffedValue})!` : 'CHẶN THÀNH CÔNG!';
      this.showClashCard({
        kicker: 'CHẶN BÓNG',
        leftLabel: 'CHẶN',
        leftVal: before.blockPower,
        rightLabel: 'CÔNG',
        rightVal: before.incomingPower,
        stamp,
        duration: Math.round(860 * speedScale),
      });
      this.launchVolleyballArc(before.turnPlayer, 'block');
      this.extraBotDelayMs = Math.round(520 * speedScale);
      return;
    }

    // 4) Block Deflection -> Receive
    if (before.phase === 'block' && (after.phase === 'draw' || after.phase === 'receive') && after.turnPlayer === before.turnPlayer) {
      this.sfx.playCardPlace();
      this.showPhaseBanner(
        'CHẠM TAY CHẶN!',
        `GIẢM CÔNG CÒN ${after.incomingPower} - CHUYỂN SANG ĐỠ`,
        Math.round(680 * speedScale),
      );
      this.extraBotDelayMs = Math.round(320 * speedScale);
      return;
    }

    // 5) Serve / Attack / Setter Dump -> Flying Volleyball across the net!
    if ((before.phase === 'serve' || before.phase === 'attack' || before.phase === 'set') && after.turnPlayer !== before.turnPlayer) {
      this.sfx.playVolleyballHit();
      const launchZone = before.phase === 'serve' ? 'serve' : (before.phase === 'set' ? 'set' : 'attack');
      this.launchVolleyballArc(before.turnPlayer, launchZone);
      this.extraBotDelayMs = Math.round(380 * speedScale);
      return;
    }

    // 6) Card placed / Event / Draw / Phase sweep
    if (playedEvent) {
      this.sfx.playSkillTrigger();
    } else if (enteredZones.length > 0) {
      this.sfx.playCardPlace();
    } else if (drewAny && before.phase !== 'mulligan') {
      this.sfx.playCardDraw();
    } else if (action.type === 'resolvePrompt') {
      this.sfx.playUiClick();
    }

    if (after.phase !== before.phase && ['serve', 'block', 'draw', 'receive', 'set'].includes(after.phase)) {
      const ownerLabel = after.turnPlayer === this.perspectivePlayer(1) ? 'LƯỢT CỦA BẠN' : `LƯỢT ${this.playerNames[after.turnPlayer] || 'ĐỐI THỦ'}`;
      const titleMap = {
        serve: 'PHA GIAO BÓNG',
        block: 'PHA CHẶN BÓNG',
        draw: 'PHA RÚT BÀI',
        receive: 'PHA ĐỠ BÓNG',
        set: 'PHA CHUYỀN BÓNG',
      };
      this.sfx.playPhaseChime();
      this.showPhaseBanner(titleMap[after.phase] || PHASE_VI[after.phase], ownerLabel, Math.round(520 * speedScale));
    }
  }

  showOpeningCoinFlip(coin) {
    const stage = document.getElementById('vfx-stage');
    if (!stage || !coin) return;
    stage.querySelectorAll('.vfx-coin-overlay').forEach((n) => n.remove());
    if (this.coinFlipTimer) clearTimeout(this.coinFlipTimer);
    if (this.coinFlipFadeTimer) clearTimeout(this.coinFlipFadeTimer);

    const isTails = coin.result === 'tails';
    const winnerName = this.playerNames[coin.winner] || `P${coin.winner}`;
    const el = document.createElement('div');
    el.className = `vfx-coin-overlay${isTails ? ' is-tails' : ''}`;
    el.innerHTML = `
      <div class="vfx-coin-stage">
        <div class="vfx-coin-aura"></div>
        <div class="vfx-coin-shadow"></div>
        <div class="vfx-coin-rig">
          <div class="vfx-coin-disc${isTails ? ' is-tails' : ''}">
            <div class="vfx-coin-face front">
              <img src="assets/items/coin-heads.webp" alt="">
              <span class="vfx-coin-glint"></span>
            </div>
            <div class="vfx-coin-edge e1"></div>
            <div class="vfx-coin-edge e2"></div>
            <div class="vfx-coin-edge e3"></div>
            <div class="vfx-coin-edge e4"></div>
            <div class="vfx-coin-face back">
              <img src="assets/items/coin-tails.webp" alt="">
              <span class="vfx-coin-glint"></span>
            </div>
          </div>
        </div>
        <div class="vfx-coin-ring"></div>
      </div>
      <div class="vfx-coin-verdict">${this.escapeHtml(winnerName)} ĐI TRƯỚC!</div>
    `;
    stage.appendChild(el);
    this.sfx.playSkillTrigger();

    const totalMs = 1980;
    this.coinFlipHoldUntil = Date.now() + totalMs;
    this.extraBotDelayMs = Math.max(this.extraBotDelayMs || 0, totalMs + 80);
    this.coinFlipFadeTimer = setTimeout(() => {
      el.classList.add('is-leaving');
    }, totalMs - 240);
    this.coinFlipTimer = setTimeout(() => {
      el.remove();
      this.coinFlipHoldUntil = 0;
      this.coinFlipTimer = null;
      this.coinFlipFadeTimer = null;
      if (this.state) {
        if (this.getDirectPickMode(this.state.pendingPrompt)) this.renderBoard();
        else this.renderCenterAndBottomPrompt();
      }
    }, totalMs);
  }

  showSkillCutInBanner(banner) {
    const stage = document.getElementById('vfx-stage');
    if (!stage || !banner?.cardName) return;
    stage.querySelectorAll('.vfx-skill-cutin').forEach((n) => n.remove());
    if (this.skillBannerTimer) { clearTimeout(this.skillBannerTimer); this.skillBannerTimer = null; }

    const isMine = banner.player === this.perspectivePlayer(1);
    const isEvent = banner.cardType === 'event';
    const cardMeta = banner.cardId ? this.cardMap.get(banner.cardId) : null;
    const cutin = cardMeta?.cutin || { x: isEvent ? 50 : 58, y: isEvent ? 28 : 25, w: isEvent ? 102 : 120 };

    const el = document.createElement('div');
    el.className = `vfx-skill-cutin ${isMine ? 'dir-ltr' : 'dir-rtl'}${isEvent ? ' is-event' : ''}`;
    el.style.setProperty('--cutin-x', String(cutin.x));
    el.style.setProperty('--cutin-y', String(cutin.y));
    el.style.setProperty('--cutin-w', `${cutin.w}%`);
    el.innerHTML = `
      <div class="vfx-cutin-art">
        ${banner.artwork ? `<img src="${banner.artwork}" alt="">` : ''}
      </div>
      <div class="vfx-cutin-text">
        <span class="vfx-cutin-name">${this.escapeHtml(banner.cardName)}</span>
      </div>
    `;
    stage.appendChild(el);
    this.sfx.playSkillTrigger();

    const holdMs = 1800;
    this.skillBannerHoldUntil = Date.now() + holdMs;
    this.extraBotDelayMs = Math.max(this.extraBotDelayMs || 0, holdMs + 60);
    this.skillBannerTimer = setTimeout(() => {
      el.remove();
      this.skillBannerHoldUntil = 0;
      this.skillBannerTimer = null;
      if (this.state) {
        if (this.getDirectPickMode(this.state.pendingPrompt)) this.renderBoard();
        else this.renderCenterAndBottomPrompt();
      }
    }, holdMs);
  }

  clearVfxStage(forceAll = false) {
    if (this.vfxTimer) { clearTimeout(this.vfxTimer); this.vfxTimer = null; }
    const stage = document.getElementById('vfx-stage');
    if (!stage) return;
    if (forceAll) {
      if (this.skillBannerTimer) { clearTimeout(this.skillBannerTimer); this.skillBannerTimer = null; }
      this.skillBannerHoldUntil = 0;
      if (this.coinFlipTimer) { clearTimeout(this.coinFlipTimer); this.coinFlipTimer = null; }
      this.coinFlipHoldUntil = 0;
      stage.innerHTML = '';
      return;
    }
    stage.querySelectorAll('.vfx-phase-banner, .vfx-clash-card').forEach((n) => n.remove());
  }

  showPhaseBanner(title, sub, duration = 560) {
    const stage = document.getElementById('vfx-stage');
    if (!stage || this.skillBannerHoldUntil > Date.now()) return;
    this.clearVfxStage(false);
    const el = document.createElement('div');
    el.className = 'vfx-phase-banner';
    el.style.setProperty('--vfx-dur', `${duration}ms`);
    el.innerHTML = `<div class="vfx-phase-title">${this.escapeHtml(title)}</div><div class="vfx-phase-sub">${this.escapeHtml(sub)}</div>`;
    stage.appendChild(el);
    this.vfxTimer = setTimeout(() => { el.remove(); }, duration + 40);
  }

  showClashCard({ kicker, leftLabel, leftVal, rightLabel, rightVal, stamp, duration = 840 }) {
    const stage = document.getElementById('vfx-stage');
    if (!stage) return;
    this.clearVfxStage();
    const el = document.createElement('div');
    el.className = 'vfx-clash-card';
    el.style.setProperty('--vfx-dur', `${duration}ms`);
    el.innerHTML = `
      <div class="vfx-clash-kicker">${this.escapeHtml(kicker)}</div>
      <div class="vfx-clash-nums">
        <div class="vfx-clash-side winner"><span>${this.escapeHtml(leftLabel)}</span><strong>${leftVal}</strong></div>
        <span class="vfx-clash-vs">VS</span>
        <div class="vfx-clash-side"><span>${this.escapeHtml(rightLabel)}</span><strong>${rightVal}</strong></div>
      </div>
      <div class="vfx-clash-stamp">${this.escapeHtml(stamp)}</div>
    `;
    stage.appendChild(el);
    this.vfxTimer = setTimeout(() => { el.remove(); }, duration + 40);
  }

  launchVolleyballArc(fromActualPlayer, fromZone) {
    const fromVisual = fromActualPlayer === this.perspectivePlayer(1) ? 1 : 2;
    const toVisual = fromVisual === 1 ? 2 : 1;
    const startEl = document.querySelector(`.mat-zone[data-player="${fromVisual}"][data-zone="${fromZone}"]`)
      || document.querySelector(`.mat-half[data-player="${fromVisual}"]`);
    const endEl = document.querySelector(`.mat-zone[data-player="${toVisual}"][data-zone="receive"]`)
      || document.querySelector(`.mat-half[data-player="${toVisual}"]`);
    if (!startEl || !endEl) return;

    const sRect = startEl.getBoundingClientRect();
    const eRect = endEl.getBoundingClientRect();
    const sx = sRect.left + sRect.width / 2 - 26;
    const sy = sRect.top + sRect.height / 2 - 26;
    const ex = eRect.left + eRect.width / 2 - 26;
    const ey = eRect.top + eRect.height / 2 - 26;
    const mx = (sx + ex) / 2 + (fromVisual === 1 ? -18 : 18);
    const my = (sy + ey) / 2 - 24;

    const ball = document.createElement('div');
    ball.className = 'vfx-volleyball';
    ball.innerHTML = `
      <svg viewBox="0 0 64 64" width="52" height="52" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="vbShade" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#FFFDF7"/>
            <stop offset="100%" stop-color="#D8CFC0"/>
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="29" fill="url(#vbShade)" stroke="#111317" stroke-width="3"/>
        <path d="M9 22 C22 14, 42 14, 55 22 C49 32, 41 38, 32 38 C23 38, 15 32, 9 22 Z" fill="#F47A1F"/>
        <path d="M12 45 C22 36, 42 36, 52 45 C44 55, 20 55, 12 45 Z" fill="#1E63C6"/>
        <path d="M32 3 C24 18, 24 46, 32 61" fill="none" stroke="#111317" stroke-width="2.4"/>
        <path d="M5 31 C20 22, 44 22, 59 31" fill="none" stroke="#111317" stroke-width="2.4"/>
        <path d="M8 42 C22 35, 42 35, 56 42" fill="none" stroke="#111317" stroke-width="2"/>
      </svg>
    `;
    document.body.appendChild(ball);

    const dur = 460;
    const anim = ball.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(0.75) rotate(0deg)`, opacity: 0.9 },
      { transform: `translate(${mx}px, ${my}px) scale(1.52) rotate(210deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${ex}px, ${ey}px) scale(0.82) rotate(420deg)`, opacity: 0.15 },
    ], { duration: dur, easing: 'cubic-bezier(0.22, 0.8, 0.36, 1)' });
    anim.onfinish = () => ball.remove();
  }

  perspectivePlayer(visualPlayer) {
    return this.myPlayer === 1 ? visualPlayer : (visualPlayer === 1 ? 2 : 1);
  }

  canLocalUserControl(actualPlayer) {
    if (this.playMode === 'hotseat') return true;
    return actualPlayer === this.myPlayer;
  }

  // =========================================================================
  // SANDBOX MANUAL ACTIONS (when rulesMode === 'sandbox')
  // =========================================================================
  hydrateSandboxState(raw) {
    const s = JSON.parse(JSON.stringify(raw));
    const hyd = (c) => (!c || c.hidden ? c : { ...(this.cardMap.get(c.cardId) || {}), ...c });
    for (const p of [1, 2]) {
      s.hands[p] = (s.hands[p] || []).map(hyd);
      s.drops[p] = (s.drops[p] || []).map(hyd);
      s.events[p] = (s.events[p] || []).map(hyd);
      s.scores[p] = (s.scores[p] || []).map(hyd);
      if (Array.isArray(s.decks[p])) s.decks[p] = s.decks[p].map(hyd);
      for (const z of Object.keys(s.zones[p])) s.zones[p][z] = hyd(s.zones[p][z]);
      for (const z of Object.keys(s.guts[p])) s.guts[p][z] = (s.guts[p][z] || []).map(hyd);
    }
    return s;
  }

  dispatchSandboxAction(action) {
    if (this.playMode === 'online') { this.sendWs(action); return; }
    const s = this.state;
    if (!s) return;
    const p = action.player;
    if (action.type === 'drawCard' && s.decks[p].length) s.hands[p].push(s.decks[p].pop());
    else if (action.type === 'shuffleDeck') s.decks[p] = shuffle(s.decks[p]);
    else if (action.type === 'millDeck' && s.decks[p].length) s.drops[p].push(s.decks[p].pop());
    else if (action.type === 'dealScore' && s.decks[p].length) s.scores[p].push(s.decks[p].pop());
    else if (action.type === 'takeScoreCard' && s.scores[p].length) s.hands[p].push(s.scores[p].pop());
    else if (action.type === 'setScore') s.sets[p] = Math.max(0, Number(action.value) || 0);
    else if (action.type === 'moveCard') {
      const card = this.removeSandboxCard(action.cardUniqueId);
      if (card) {
        if (action.targetType === 'hand') s.hands[p].push(card);
        else if (action.targetType === 'drop') s.drops[p].push(card);
        else if (action.targetType === 'event') s.events[p].push(card);
        else if (action.targetType === 'score') s.scores[p].push(card);
        else if (action.targetType === 'deck-top') s.decks[p].push(card);
        else if (action.targetType === 'deck-bottom') s.decks[p].unshift(card);
        else if (action.targetType === 'guts') s.guts[p][action.targetZone].push(card);
        else if (action.targetType === 'zone') {
          const prev = s.zones[p][action.targetZone];
          if (prev) (s.guts[p][action.targetZone] || s.drops[p]).push(prev);
          s.zones[p][action.targetZone] = card;
        }
      }
    } else if (action.type === 'intervalReset') {
      this.engine.handleDeclareLost(s, 2);
    }
    this.renderBoard();
  }

  removeSandboxCard(uniqueId) {
    const s = this.state;
    for (const p of [1, 2]) {
      for (const list of [s.hands[p], s.drops[p], s.events[p], s.scores[p], s.decks[p]]) {
        const idx = list.findIndex((c) => c.uniqueId === uniqueId);
        if (idx !== -1) return list.splice(idx, 1)[0];
      }
      for (const z of Object.keys(s.zones[p])) {
        if (s.zones[p][z]?.uniqueId === uniqueId) { const c = s.zones[p][z]; s.zones[p][z] = null; return c; }
      }
      for (const z of Object.keys(s.guts[p])) {
        const idx = s.guts[p][z].findIndex((c) => c.uniqueId === uniqueId);
        if (idx !== -1) return s.guts[p][z].splice(idx, 1)[0];
      }
    }
    return null;
  }

  // =========================================================================
  // GAME UI EVENTS
  // =========================================================================
  bindGameEvents() {
    document.getElementById('btn-sound-toggle')?.addEventListener('click', () => {
      this.sfx.toggle();
      this.updateSoundButtonUI();
    });

    document.getElementById('btn-exit-match')?.addEventListener('click', () => {
      if (!this.state || this.state.winner) {
        this.exitToLobby();
        return;
      }
      if (!this.exitMatchConfirmArmed) {
        this.exitMatchConfirmArmed = true;
        const btn = document.getElementById('btn-exit-match');
        if (btn) {
          btn.textContent = 'THOÁT?';
          btn.classList.add('is-confirm-armed');
        }
        this.toast('Bấm lại nút THOÁT để rời trận đấu hiện tại.');
        if (this.exitMatchConfirmTimer) clearTimeout(this.exitMatchConfirmTimer);
        this.exitMatchConfirmTimer = setTimeout(() => this.resetExitMatchConfirm(), 3500);
        return;
      }
      this.exitToLobby();
    });

    for (const [id, visualP] of [['p1-sets', 1], ['p2-sets', 2]]) {
      const el = document.getElementById(id);
      el?.addEventListener('blur', () => {
        if (this.rulesMode !== 'sandbox') return;
        this.dispatchSandboxAction({ type: 'setScore', player: this.perspectivePlayer(visualP), value: parseInt(el.textContent.trim(), 10) || 0 });
      });
    }

    for (const visualP of [1, 2]) {
      const deckEl = document.getElementById(`p${visualP}-deck`);
      deckEl?.addEventListener('click', () => {
        if (this.rulesMode !== 'sandbox') return;
        this.dispatchSandboxAction({ type: 'drawCard', player: this.perspectivePlayer(visualP) });
      });
      deckEl?.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (this.rulesMode !== 'sandbox') return;
        this.showDeckContextMenu(e, this.perspectivePlayer(visualP));
      });
      document.getElementById(`p${visualP}-drop`)?.addEventListener('click', () => this.openZoneModal('drop', this.perspectivePlayer(visualP)));
      document.getElementById(`p${visualP}-score-zone`)?.addEventListener('click', () => this.openZoneModal('score', this.perspectivePlayer(visualP)));
    }

    document.querySelectorAll('.event-zone').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.card')) return;
        this.openZoneModal('event', this.perspectivePlayer(Number(el.dataset.player)));
      });
    });
    document.querySelectorAll('.guts-badge').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openZoneModal('guts', this.perspectivePlayer(Number(btn.dataset.player)), btn.dataset.zone);
      });
    });
    document.querySelectorAll('.my-half .mat-zone').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.guts-badge') || e.target.closest('.card.direct-court-target')) return;
        const targets = el.querySelectorAll('.card.direct-court-target');
        if (targets.length === 1) targets[0].click();
      });
    });

    // Global Pointer-Event Drag handlers (Works 100% natively in Tauri WebView2 .exe & Browser!)
    window.addEventListener('pointermove', (e) => this.handlePointerDragMove(e));
    window.addEventListener('pointerup', (e) => this.handlePointerDragEnd(e));
    window.addEventListener('pointercancel', () => this.cancelPointerDrag());

    // Chat
    document.getElementById('chat-dock-toggle')?.addEventListener('click', () => document.getElementById('chat-dock').classList.toggle('collapsed'));
    const sendChat = () => {
      const inp = document.getElementById('chat-input');
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      if (this.playMode === 'online') this.sendWs({ type: 'chat', text });
      else this.appendChat(this.playerName, text, 'chat');
    };
    document.getElementById('chat-send-btn')?.addEventListener('click', sendChat);
    document.getElementById('chat-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });

    // Court Overlay Peek / Restore + Keyboard Shortcuts (1-5, Enter, Esc)
    document.getElementById('btn-court-peek')?.addEventListener('click', () => {
      this.courtPeeked = true;
      this.applyCourtPeekState();
    });
    document.getElementById('btn-court-restore')?.addEventListener('click', () => {
      this.courtPeeked = false;
      this.applyCourtPeekState();
    });
    this.bindSmoothHorizontalWheel(document.getElementById('p2-hand'));
    document.getElementById('btn-direct-pick-confirm')?.addEventListener('click', () => {
      const prompt = this.state?.pendingPrompt;
      if (!this.getDirectPickMode(prompt)) return;
      const ids = [...this.directPickSelected];
      if (ids.length < (prompt.min || 0) || ids.length > (prompt.max || 0)) return;
      this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: ids });
    });
    document.getElementById('btn-direct-pick-skip')?.addEventListener('click', () => {
      const prompt = this.state?.pendingPrompt;
      if (!this.getDirectPickMode(prompt) || (prompt.min || 0) > 0) return;
      this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: [] });
    });

    // Shift + Mouse Wheel: scroll active card preview / skill box without moving cursor off the hovered card
    document.addEventListener('wheel', (e) => {
      if (!e.shiftKey) return;
      const rawDelta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!rawDelta) return;

      const pickScrollable = (...els) => els.find((el) => el && el.scrollHeight > el.clientHeight + 2) || null;
      let target = null;

      if (document.getElementById('deck-builder-modal')?.classList.contains('show')) {
        target = pickScrollable(
          document.getElementById('db-preview-skill-box'),
          document.querySelector('#db-preview-panel .preview-body'),
        );
      } else if (document.getElementById('shop-zoom-modal')?.classList.contains('show')) {
        target = pickScrollable(
          document.getElementById('shop-zoom-skill-box'),
          document.querySelector('#shop-zoom-modal .preview-body'),
        );
      } else if (!document.getElementById('game-screen')?.classList.contains('hidden') && !document.querySelector('.modal.show')) {
        target = pickScrollable(
          document.getElementById('preview-skill-box'),
          document.querySelector('#game-screen .card-preview-panel .preview-body'),
        );
      }

      if (target) {
        e.preventDefault();
        target.scrollTop += rawDelta;
      }
    }, { passive: false });

    // Modals & Context Menus
    document.addEventListener('click', () => this.hideContextMenus());
    document.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;

      const overlay = document.getElementById('court-overlay');
      const overlayActive = overlay && !overlay.classList.contains('hidden') && !this.courtPeeked;
      const directActive = Boolean(this.getDirectPickMode(this.state?.pendingPrompt));

      if (directActive) {
        if (e.key === '1') {
          const cBtn = document.getElementById('btn-direct-pick-confirm');
          if (cBtn && !cBtn.classList.contains('hidden') && !cBtn.disabled) {
            e.preventDefault();
            cBtn.click();
            return;
          }
        }
        if (e.key === '2') {
          const sBtn = document.getElementById('btn-direct-pick-skip');
          if (sBtn && !sBtn.classList.contains('hidden')) {
            e.preventDefault();
            sBtn.click();
            return;
          }
        }
      }

      if (overlayActive) {
        if (/^[1-5]$/.test(e.key)) {
          const tile = overlay.querySelector(`.tactical-tile[data-hotkey="${e.key}"]`);
          if (tile && !tile.disabled) { e.preventDefault(); tile.click(); return; }
        }
        if (e.key === '1') {
          const confirmBtn = overlay.querySelector('.tactical-confirm-btn');
          if (confirmBtn && !confirmBtn.disabled) { e.preventDefault(); confirmBtn.click(); return; }
        }
        if (e.key === '2') {
          const skipBtn = overlay.querySelector('.tactical-skip-btn');
          if (skipBtn && !skipBtn.classList.contains('hidden')) { e.preventDefault(); skipBtn.click(); return; }
        }
        if (e.key === 'Escape') {
          if (this.zoneInspectState) { e.preventDefault(); this.closeZoneInspect(); return; }
          this.courtPeeked = true;
          this.applyCourtPeekState();
          return;
        }
      } else {
        const gameVisible = !document.getElementById('game-screen')?.classList.contains('hidden');
        const anyModalOpen = Boolean(document.querySelector('.modal.show'));
        if (gameVisible && !anyModalOpen) {
          if (e.key === '1') {
            const confirmPhaseBtn = document.getElementById('btn-confirm-phase');
            if (confirmPhaseBtn && !confirmPhaseBtn.disabled) {
              e.preventDefault();
              confirmPhaseBtn.click();
              return;
            }
          }
          if (e.key === '2') {
            const lostBtn = document.getElementById('btn-declare-lost');
            if (lostBtn && !lostBtn.disabled) {
              e.preventDefault();
              lostBtn.click();
              return;
            }
          }
        }
      }

      if (e.key === 'Escape') {
        this.hideContextMenus();
        if (this.zoneInspectState) this.closeZoneInspect();
        if (document.getElementById('shop-card-zoom') && !document.getElementById('shop-card-zoom').classList.contains('hidden')) {
          this.closeShopCardZoom();
          return;
        }
        if (document.getElementById('pack-rare-spotlight') && !document.getElementById('pack-rare-spotlight').classList.contains('hidden')) {
          this.closeRareSpotlight();
          return;
        }
        if (document.getElementById('db-import-overlay') && !document.getElementById('db-import-overlay').classList.contains('hidden')) {
          this.closeDeckImport();
          return;
        }
        document.getElementById('deck-builder-modal')?.classList.remove('show');
        this.clearPackFlipTimers();
        document.getElementById('shop-modal')?.classList.remove('show');
        document.getElementById('checkin-modal')?.classList.remove('show');
        document.getElementById('admin-modal')?.classList.remove('show');
        document.getElementById('notifications-modal')?.classList.remove('show');
        document.getElementById('server-settings-modal')?.classList.remove('show');
        document.getElementById('bot-setup-modal')?.classList.remove('show');
        this.toggleSocialDrawer(false);
        if (document.getElementById('online-modal')?.classList.contains('show')) {
          document.getElementById('online-modal')?.classList.remove('show');
        }
      }
    });

    document.querySelectorAll('#card-context-menu [data-action]').forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.ctxTarget) return;
        const { card, player } = this.ctxTarget;
        const act = item.dataset.action;
        if (act.startsWith('guts-')) this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'guts', targetZone: act.replace('guts-', '') });
        else if (act === 'to-hand') this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'hand' });
        else if (act === 'to-event') this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'event' });
        else if (act === 'to-score') this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'score' });
        else if (act === 'to-drop') this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'drop' });
        else if (act === 'to-deck-top') this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'deck-top' });
        else if (act === 'to-deck-bottom') this.dispatchSandboxAction({ type: 'moveCard', cardUniqueId: card.uniqueId, player, targetType: 'deck-bottom' });
        this.hideContextMenus();
        if (this.zoneInspectState) this.closeZoneInspect();
      });
    });

    document.querySelectorAll('#deck-context-menu [data-action]').forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const p = this.ctxDeckPlayer;
        if (!p) return;
        const act = item.dataset.action;
        if (act === 'draw') this.dispatchSandboxAction({ type: 'drawCard', player: p });
        else if (act === 'shuffle') this.dispatchSandboxAction({ type: 'shuffleDeck', player: p });
        else if (act === 'mill') this.dispatchSandboxAction({ type: 'millDeck', player: p });
        else if (act === 'to-score') this.dispatchSandboxAction({ type: 'dealScore', player: p });
        else if (act === 'search') this.openZoneModal('deck', p);
        this.hideContextMenus();
      });
    });
  }

  // =========================================================================
  // 60FPS POINTER-EVENT DRAG & DROP (100% TAURI WEBVIEW2 + BROWSER SAFE!)
  // =========================================================================
  canDropAutoCardOnTarget(payload, targetEl) {
    if (!payload || !payload.legalAction || !targetEl) return false;
    const actualP = this.perspectivePlayer(Number(targetEl.dataset.player));
    if (actualP !== payload.player) return false;
    const act = payload.legalAction;
    const zone = targetEl.dataset.zone;
    const dropType = targetEl.dataset.dropType;

    if (act.kind === 'play_event') return zone === 'event';
    if (act.kind === 'hand_trap') return dropType === 'drop' || zone === 'receive' || zone === 'block';
    if (act.kind === 'play_char') {
      if (act.zone.startsWith('block-')) return zone === 'block';
      return zone === act.zone;
    }
    return false;
  }

  highlightAutoDropTargets(payload) {
    this.clearDragHighlights();
    if (!payload || !payload.legalAction) return;
    const targets = [
      ...document.querySelectorAll('.mat-zone'),
      ...document.querySelectorAll('.wing-slot'),
    ];
    for (const el of targets) {
      if (this.canDropAutoCardOnTarget(payload, el)) {
        el.classList.add('auto-drop-ready');
      }
    }
  }

  clearDragHighlights() {
    document.querySelectorAll('.auto-drop-ready, .drag-over, .hand-drop-before, .hand-drop-after, .hand-recall-ready').forEach((el) => {
      el.classList.remove('auto-drop-ready', 'drag-over', 'hand-drop-before', 'hand-drop-after', 'hand-recall-ready');
    });
  }

  startPointerDrag(e, card, actualPlayer, legalAction, sourceEl, dragSource = 'hand') {
    if (e.pointerType !== 'touch' && e.button !== 0) return;
    if (e.pointerType !== 'touch') e.preventDefault();
    const d = {
      dragSource,
      pointerType: e.pointerType || 'mouse',
      card,
      uniqueId: card.uniqueId,
      player: actualPlayer,
      legalAction,
      sourceEl,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      active: false,
      longPressed: false,
      longPressTimer: null,
      ghostEl: null,
      hoveredReorder: null,
    };
    if (e.pointerType === 'touch' && window.innerWidth <= 900) {
      d.longPressTimer = setTimeout(() => {
        if (this.pointerDrag === d && !d.active) {
          d.longPressed = true;
          this.renderCardScout(card, 'preview');
          this.openMobileDrawer('inspector');
        }
      }, 380);
    }
    this.pointerDrag = d;
  }

  handlePointerDragMove(e) {
    const d = this.pointerDrag;
    if (!d) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.longPressed) return;
    if (!d.active) {
      if (Math.hypot(dx, dy) < (d.pointerType === 'touch' ? 10 : 6)) return;
      if (d.longPressTimer) { clearTimeout(d.longPressTimer); d.longPressTimer = null; }
      // On touch hand tray, let horizontal swipes scroll the tray naturally instead of triggering drag
      if (d.pointerType === 'touch' && d.dragSource === 'hand' && Math.abs(dx) > Math.abs(dy) * 1.35) {
        this.pointerDrag = null;
        return;
      }
      d.active = true;
      d.sourceEl.classList.add('is-drag-origin');
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost-card';
      ghost.innerHTML = `<img src="${d.card.artwork}" alt="${this.escapeHtml(this.getDisplayName(d.card))}">`;
      document.body.appendChild(ghost);
      d.ghostEl = ghost;
      if (d.dragSource === 'court-recall') {
        document.getElementById('p1-hand')?.classList.add('hand-recall-ready');
      } else {
        this.highlightAutoDropTargets(d);
      }
    }

    const vx = e.clientX - d.lastX;
    d.lastX = e.clientX;
    const tilt = Math.max(-14, Math.min(14, vx * 0.85));
    d.ghostEl.style.transform = `translate3d(${e.clientX - 36}px, ${e.clientY - 50}px, 0) rotate(${tilt}deg) scale(1.12)`;

    if (d.dragSource === 'court-recall') return;

    // Update hover target highlight
    document.querySelectorAll('.drag-over, .hand-drop-before, .hand-drop-after').forEach((el) => {
      el.classList.remove('drag-over', 'hand-drop-before', 'hand-drop-after');
    });
    d.hoveredReorder = null;

    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (!under) return;

    const handCard = under.closest('#p1-hand .card');
    if (handCard && handCard.dataset.uniqueId && handCard.dataset.uniqueId !== d.uniqueId) {
      const rect = handCard.getBoundingClientRect();
      const isAfter = e.clientX > rect.left + rect.width / 2;
      handCard.classList.toggle('hand-drop-before', !isAfter);
      handCard.classList.toggle('hand-drop-after', isAfter);
      d.hoveredReorder = { targetId: handCard.dataset.uniqueId, isAfter };
      return;
    }

    const zoneEl = under.closest('.mat-zone, .wing-slot');
    if (zoneEl && this.canDropAutoCardOnTarget(d, zoneEl)) {
      zoneEl.classList.add('drag-over');
    }
  }

  handlePointerDragEnd(e) {
    const d = this.pointerDrag;
    if (!d) return;
    if (d.longPressTimer) { clearTimeout(d.longPressTimer); d.longPressTimer = null; }
    this.pointerDrag = null;

    if (d.longPressed) {
      d.sourceEl?.classList.remove('is-drag-origin');
      d.ghostEl?.remove();
      this.clearDragHighlights();
      return;
    }

    const wasActive = d.active;
    const hoveredReorder = d.hoveredReorder;
    d.sourceEl?.classList.remove('is-drag-origin');
    d.ghostEl?.remove();
    this.clearDragHighlights();

    if (d.dragSource === 'court-recall') {
      if (!wasActive) return;
      const handEl = document.getElementById('p1-hand');
      const hRect = handEl?.getBoundingClientRect();
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const droppedOnHand = Boolean(under?.closest('#p1-hand')) || (hRect && e.clientY >= hRect.top - 24);
      if (droppedOnHand) {
        this.sfx.playCardDraw();
        this.dispatchAutoAction({ type: 'recallCard', cardUniqueId: d.uniqueId });
      }
      return;
    }

    // Short click (< 6px drag) -> 1-tap play!
    if (!wasActive) {
      if (d.legalAction) {
        if (d.legalAction.kind === 'hand_trap') {
          this.dispatchAutoAction({ type: 'useHandTrap', cardUniqueId: d.uniqueId });
        } else {
          this.dispatchAutoAction({ type: 'playCard', cardUniqueId: d.uniqueId, targetZone: d.legalAction.zone });
        }
      }
      return;
    }

    // Released after dragging -> check court drop target first, then hand reorder!
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const zoneEl = under?.closest('.mat-zone, .wing-slot');
    const halfEl = under?.closest('.mat-half');

    const droppedOnValidZone = zoneEl && this.canDropAutoCardOnTarget(d, zoneEl);
    const droppedOnMyCourt = halfEl && d.legalAction && this.perspectivePlayer(Number(halfEl.dataset.player)) === d.player;

    if (droppedOnValidZone || droppedOnMyCourt) {
      const act = d.legalAction;
      if (act.kind === 'hand_trap') {
        this.dispatchAutoAction({ type: 'useHandTrap', cardUniqueId: d.uniqueId });
      } else {
        this.dispatchAutoAction({ type: 'playCard', cardUniqueId: d.uniqueId, targetZone: act.zone });
      }
      return;
    }

    if (hoveredReorder) {
      this.reorderHandCard(d.player, d.uniqueId, hoveredReorder.targetId, hoveredReorder.isAfter);
      this.sfx.playCardDraw();
    }
  }

  cancelPointerDrag() {
    if (!this.pointerDrag) return;
    this.pointerDrag.sourceEl?.classList.remove('is-drag-origin');
    this.pointerDrag.ghostEl?.remove();
    this.pointerDrag = null;
    this.clearDragHighlights();
  }

  reorderHandCard(actualPlayer, draggedId, targetId, insertAfter = false) {
    const hand = this.state?.hands?.[actualPlayer];
    if (!Array.isArray(hand) || draggedId === targetId) return;
    const fromIdx = hand.findIndex((c) => c.uniqueId === draggedId);
    const toIdx = hand.findIndex((c) => c.uniqueId === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = hand.splice(fromIdx, 1);
    let insertIdx = hand.findIndex((c) => c.uniqueId === targetId);
    if (insertAfter) insertIdx += 1;
    hand.splice(insertIdx, 0, moved);
    this.renderBoard();
  }

  getDirectPickMode(prompt) {
    if (!prompt || !this.canLocalUserControl(prompt.player)) return null;
    if (prompt.kind !== 'selectCards' || prompt.areaTabs || prompt.mode === 'mulligan' || prompt.mode === 'inspect' || (prompt.max || 0) <= 0) {
      return null;
    }
    if (prompt.sourceLabel === 'Bài trên tay') return 'hand';
    if (prompt.sourceLabel === 'Nhân vật trên sân') return 'court';
    return null;
  }

  hideDirectPickBanner() {
    // Direct-pick controls now live inside the bottom bar (#auto-action-controls) — no extra banner pushes the court!
  }

  updateDirectPickBanner(prompt, mode) {
    const controlsEl = document.getElementById('auto-action-controls');
    if (!controlsEl || !prompt) return;

    const min = prompt.min || 0;
    const max = prompt.max || 1;
    const n = this.directPickSelected.size;
    const isInstantSinglePick = max === 1;

    controlsEl.innerHTML = '';

    if (min === 0) {
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.id = 'btn-direct-pick-skip';
      skipBtn.className = 'btn btn-ghost btn-sm';
      skipBtn.innerHTML = 'KHÔNG CHỌN <span class="hotkey-pill">2</span>';
      skipBtn.addEventListener('click', () => {
        this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: [] });
      });
      controlsEl.appendChild(skipBtn);
    }

    if (isInstantSinglePick) return;

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.id = 'btn-direct-pick-confirm';
    confirmBtn.className = 'btn btn-primary btn-sm';
    confirmBtn.disabled = n < min || n > max;
    confirmBtn.innerHTML = `XÁC NHẬN (${n}/${max}) <span class="hotkey-pill">1</span>`;
    confirmBtn.addEventListener('click', () => {
      const ids = [...this.directPickSelected];
      if (ids.length < min || ids.length > max) return;
      this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: ids });
    });
    controlsEl.appendChild(confirmBtn);
  }

  // =========================================================================
  // RENDERING BOARD + LEFT COMMAND RAIL + CARD PICKER
  // =========================================================================
  createBoardCard(card, actualPlayer, faceDown = false, legalAction = null, source = 'board', disableDrag = false) {
    const el = document.createElement('div');
    el.className = 'card';
    if (card.uniqueId) el.dataset.uniqueId = card.uniqueId;
    if (faceDown || card.hidden) {
      el.innerHTML = '<div class="card-back"></div>';
      return el;
    }
    el.innerHTML = `<img src="${card.artwork}" alt="${this.escapeHtml(this.getDisplayName(card))}" draggable="false">`;
    el.addEventListener('mouseenter', () => this.renderCardScout(card, 'preview'));

    if (source === 'board' && this.justEnteredCardIds.has(card.uniqueId)) {
      el.classList.add('card-slam-in');
      const clearSlam = () => el.classList.remove('card-slam-in');
      el.addEventListener('animationend', clearSlam, { once: true });
      setTimeout(clearSlam, 340);
    } else if (source === 'hand' && this.justDrawnCardIds.has(card.uniqueId)) {
      el.classList.add('card-draw-in');
      const clearDraw = () => el.classList.remove('card-draw-in');
      el.addEventListener('animationend', clearDraw, { once: true });
      setTimeout(clearDraw, 340);
    }

    const canDragHand = !disableDrag && source === 'hand' && this.canLocalUserControl(actualPlayer);

    if (canDragHand) {
      el.addEventListener('pointerdown', (e) => this.startPointerDrag(e, card, actualPlayer, legalAction, el, 'hand'));
    }

    if (legalAction) {
      el.classList.add('card-playable');
      el.title = legalAction.kind === 'hand_trap'
        ? 'Click hoặc kéo lên sân để bỏ lá kích hoạt kỹ năng trên tay'
        : legalAction.kind === 'play_event'
          ? 'Click hoặc kéo vào Khu Sự kiện để kích hoạt'
          : `Click hoặc kéo vào khu ${legalAction.zone.toUpperCase()}`;
    }

    return el;
  }

  renderBoard() {
    const s = this.state;
    if (!s) return;

    // Sync engine logs into chat dock
    if (Array.isArray(s.logs) && s.logs.length > this.lastLogCount) {
      for (let i = this.lastLogCount; i < s.logs.length; i++) {
        this.appendChat('Log', s.logs[i], 'log');
      }
      this.lastLogCount = s.logs.length;
    }

    const p1Actual = this.perspectivePlayer(1);
    const p2Actual = this.perspectivePlayer(2);
    const activeTurnPlayer = s.turnPlayer || s.currentPlayer || 1;

    document.getElementById('p1-name-tag').textContent = this.playerNames[p1Actual] || 'BẠN';
    document.getElementById('p2-name-tag').textContent = this.playerNames[p2Actual] || 'CPU';
    document.getElementById('p1-hand-owner').textContent = (this.playerNames[p1Actual] || 'BẠN').toUpperCase();
    document.getElementById('p2-hand-owner').textContent = this.playerNames[p2Actual] || 'CPU';
    document.getElementById('p1-sets').textContent = s.sets[p1Actual] ?? 0;
    document.getElementById('p2-sets').textContent = s.sets[p2Actual] ?? 0;

    // Top bar Set number, Phase Stepper, Serve Right badges
    const setNum = (s.sets[1] || 0) + (s.sets[2] || 0) + 1;
    const topSetEl = document.getElementById('top-set-badge');
    if (topSetEl) topSetEl.innerHTML = `SET <strong>${setNum}</strong>`;
    const turnSub = document.getElementById('log-turn-sub');
    if (turnSub) turnSub.textContent = `Lượt ${s.turnNumber || 1}`;

    if (s.lastCoinToss && s.lastCoinToss.id !== this.lastShownCoinTossId) {
      this.lastShownCoinTossId = s.lastCoinToss.id;
      this.showOpeningCoinFlip(s.lastCoinToss);
    }

    if (s.lastSkillBanner && s.lastSkillBanner.id !== this.lastShownBannerId) {
      this.lastShownBannerId = s.lastSkillBanner.id;
      if (s.lastSkillBanner.player === this.perspectivePlayer(1)) {
        this.matchSkillsUsedCount = (this.matchSkillsUsedCount || 0) + 1;
      }
      this.showSkillCutInBanner(s.lastSkillBanner);
    }

    // Sync set-win / match-win whistle + crowd applause & cheering for Online Guest too
    const s1 = s.sets?.[1] ?? 0;
    const s2 = s.sets?.[2] ?? 0;
    const w = s.winner || 0;
    if (s1 > 0 || s2 > 0 || w) {
      this.triggerScoreCelebrationAudio(s1, s2, w);
    }

    document.getElementById('p1-serve-right')?.classList.toggle('hidden', s.servingPlayer !== p1Actual);
    document.getElementById('p2-serve-right')?.classList.toggle('hidden', s.servingPlayer !== p2Actual);

    const stepPhase = s.phase === 'start' ? 'block' : (s.phase === 'match_end' ? 'end' : s.phase);
    document.querySelectorAll('#phase-stepper .phase-step').forEach((el) => {
      el.classList.toggle('active', el.dataset.phase === stepPhase);
    });
    const phaseText = PHASE_VI[s.phase] || String(s.phase).toUpperCase();
    const topPill = document.getElementById('top-phase-pill');
    if (topPill) {
      topPill.textContent = `${phaseText} | ${this.playerNames[activeTurnPlayer] || `P${activeTurnPlayer}`}`;
    }

    // Compute legal hand actions in Auto-Skill mode
    const legalByPlayer = {
      1: this.rulesMode === 'auto' && this.canLocalUserControl(1) ? this.engine.getLegalHandActions(s, 1) : [],
      2: this.rulesMode === 'auto' && this.canLocalUserControl(2) ? this.engine.getLegalHandActions(s, 2) : [],
    };

    const activePrompt = s.pendingPrompt;
    const directMode = this.getDirectPickMode(activePrompt);
    if (directMode && this.directPickPromptId !== activePrompt.id) {
      this.directPickPromptId = activePrompt.id;
      this.directPickSelected = new Set();
    } else if (!directMode) {
      this.directPickPromptId = null;
      this.directPickSelected = new Set();
    }
    const directEligibleSet = new Set();
    if (directMode && activePrompt) {
      const eligFilter = Array.isArray(activePrompt.eligibleIds) ? new Set(activePrompt.eligibleIds) : null;
      for (const cand of activePrompt.candidates || []) {
        if (!eligFilter || eligFilter.has(cand.uniqueId)) directEligibleSet.add(cand.uniqueId);
      }
    }

    const attachDirectCourtClick = (cardEl, card) => {
      if (directMode !== 'court' || !directEligibleSet.has(card.uniqueId)) return false;
      cardEl.classList.add('direct-court-target');
      cardEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.skillBannerHoldUntil > Date.now() || this.coinFlipHoldUntil > Date.now()) return;
        this.playUiClick?.();
        if ((activePrompt.max || 1) === 1) {
          this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: [card.uniqueId] });
          return;
        }
        if (this.directPickSelected.has(card.uniqueId)) {
          this.directPickSelected.delete(card.uniqueId);
        } else {
          if (this.directPickSelected.size >= (activePrompt.max || 1)) {
            const oldest = this.directPickSelected.values().next().value;
            if (oldest !== undefined) this.directPickSelected.delete(oldest);
          }
          this.directPickSelected.add(card.uniqueId);
        }
        document.querySelectorAll('.card.direct-court-target').forEach((node) => {
          node.classList.toggle('direct-pick-selected', this.directPickSelected.has(node.dataset.uniqueId));
        });
        this.updateDirectPickBanner(activePrompt, 'court');
      });
      return true;
    };

    for (const [visualP, actualP] of [[1, p1Actual], [2, p2Actual]]) {
      const handEl = document.getElementById(`p${visualP}-hand`);
      handEl.innerHTML = '';
      const handCards = s.hands[actualP] || [];
      document.getElementById(`p${visualP}-hand-count`).textContent = handCards.length;
      const hideHand = (this.playMode === 'online' || this.playMode === 'bot') && visualP === 2;
      const legalList = legalByPlayer[actualP] || [];
      const isDirectHand = visualP === 1 && directMode === 'hand' && !hideHand && actualP === activePrompt.player;
      const isActiveOwner = this.rulesMode === 'auto' && actualP === activeTurnPlayer && this.canLocalUserControl(actualP) && !s.pendingPrompt;
      handEl.classList.toggle('is-direct-hand-pick', isDirectHand);

      for (const c of handCards) {
        const match = isDirectHand ? null : (legalList.find((a) => a.cardUniqueId === c.uniqueId) || null);
        const cardEl = this.createBoardCard(c, actualP, hideHand, match, 'hand', isDirectHand);
        if (isDirectHand) {
          const ok = directEligibleSet.has(c.uniqueId);
          if (ok) {
            cardEl.classList.add('direct-pick-eligible');
            cardEl.classList.toggle('direct-pick-selected', this.directPickSelected.has(c.uniqueId));
            cardEl.title = (activePrompt.max || 1) === 1
              ? 'Click trực tiếp để chọn ngay lá này'
              : 'Click trực tiếp để chọn / bỏ chọn lá này';
            cardEl.addEventListener('click', (e) => {
              e.stopPropagation();
              if (this.skillBannerHoldUntil > Date.now() || this.coinFlipHoldUntil > Date.now()) return;
              this.playUiClick?.();
              if ((activePrompt.max || 1) === 1) {
                this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: [c.uniqueId] });
                return;
              }
              if (this.directPickSelected.has(c.uniqueId)) {
                this.directPickSelected.delete(c.uniqueId);
              } else {
                if (this.directPickSelected.size >= (activePrompt.max || 1)) {
                  const oldest = this.directPickSelected.values().next().value;
                  if (oldest !== undefined) this.directPickSelected.delete(oldest);
                }
                this.directPickSelected.add(c.uniqueId);
              }
              handEl.querySelectorAll('.card.direct-pick-eligible').forEach((node) => {
                node.classList.toggle('direct-pick-selected', this.directPickSelected.has(node.dataset.uniqueId));
              });
              this.updateDirectPickBanner(activePrompt, 'hand');
            });
          } else {
            cardEl.classList.add('direct-pick-ineligible');
          }
        } else if (isActiveOwner && !hideHand && !match && s.phase !== 'start') {
          cardEl.classList.add('card-unplayable');
        }
        handEl.appendChild(cardEl);
      }

      const deckCount = Array.isArray(s.decks[actualP]) ? s.decks[actualP].length : (s.decks[actualP]?.count ?? 0);
      document.getElementById(`p${visualP}-deck-count`).textContent = deckCount;
      document.getElementById(`p${visualP}-drop-count`).textContent = (s.drops[actualP] || []).length;

      const scoreCards = s.scores[actualP] || [];
      document.getElementById(`p${visualP}-score-count`).textContent = scoreCards.length;
      const scoreStack = document.getElementById(`p${visualP}-score-cards`);
      scoreStack.innerHTML = '';
      if (scoreCards.length > 0) {
        const back = document.createElement('div');
        back.className = 'card card-mini-score';
        back.innerHTML = '<div class="card-back"></div>';
        scoreStack.appendChild(back);
      }

      const zoneStatMap = { serve: 'serve', receive: 'receive', set: 'toss', attack: 'attack' };
      const zoneNames = { serve: 'GIAO', receive: 'ĐỠ', set: 'CHUYỀN', attack: 'ĐẬP' };
      for (const z of ['serve', 'receive', 'set', 'attack']) {
        const container = document.getElementById(`p${visualP}-${z}-cards`);
        container.innerHTML = '';
        const card = s.zones[actualP][z];
        const label = document.getElementById(`p${visualP}-${z}-label`);
        if (card) {
          const boardCardEl = this.createBoardCard(card, actualP, false, null);
          if (visualP === 1 && actualP === activePrompt?.player) {
            attachDirectCourtClick(boardCardEl, card);
          }
          container.appendChild(boardCardEl);
          const val = this.engine.getCardStat(s, actualP, card, zoneStatMap[z], z);
          label.textContent = String(val);
          label.classList.add('is-stat-num');
        } else {
          label.textContent = zoneNames[z];
          label.classList.remove('is-stat-num');
        }
        document.getElementById(`p${visualP}-${z}-guts`).textContent = (s.guts[actualP][z] || []).length;
      }

      const evCards = s.events[actualP] || [];
      document.getElementById(`p${visualP}-event-count`).textContent = evCards.length;
      const evContainer = document.getElementById(`p${visualP}-event-cards`);
      evContainer.innerHTML = '';
      if (evCards.length > 0) {
        evContainer.appendChild(this.createBoardCard(evCards[evCards.length - 1], actualP, false, null));
      }
      evContainer?.closest('.event-zone')?.querySelector('.mat-zone-title')?.classList.toggle('hidden', evCards.length > 0);

      // Unified Block Area (renders Center + Side Blockers side-by-side + 1 shared Block Guts cluster)
      const blkContainer = document.getElementById(`p${visualP}-block-cards`);
      const blkLbl = document.getElementById(`p${visualP}-block-label`);
      const blkGutsEl = document.getElementById(`p${visualP}-block-guts`);
      if (blkGutsEl) blkGutsEl.textContent = (s.guts[actualP].block || []).length;
      if (blkContainer && blkLbl) {
        blkContainer.innerHTML = '';
        let hasBlkCard = false;
        const slotsOrder = visualP === 1
          ? ['block-left', 'block-center', 'block-right']
          : ['block-right', 'block-center', 'block-left'];
        for (const slot of slotsOrder) {
          const card = s.zones[actualP][slot];
          if (card) {
            hasBlkCard = true;
            const blkCardEl = this.createBoardCard(card, actualP, false, null);
            if (visualP === 1 && actualP === activePrompt?.player) {
              attachDirectCourtClick(blkCardEl, card);
            }
            blkContainer.appendChild(blkCardEl);
          }
        }
        const isActiveBlocking = s.phase === 'block' && actualP === activeTurnPlayer && (s.rally?.blockersPlayedThisTurn?.length || 0) > 0;
        const totalBlk = isActiveBlocking ? this.engine.getCurrentBlockPower(s, actualP) : 0;
        if (isActiveBlocking) {
          blkLbl.textContent = String(totalBlk);
          blkLbl.classList.add('is-stat-num');
        } else if (hasBlkCard) {
          blkLbl.textContent = '';
          blkLbl.classList.remove('is-stat-num');
        } else {
          blkLbl.textContent = 'CHẶN';
          blkLbl.classList.remove('is-stat-num');
        }
      }
    }

    // Active zone highlighting (and direct court target zone highlighting)
    document.querySelectorAll('.mat-zone').forEach((el) => {
      el.classList.remove('zone-dimmed', 'zone-active', 'zone-direct-target');
      const z = el.dataset.zone;
      if (z === 'event') return;
      const visualP = Number(el.dataset.player);
      const actualP = this.perspectivePlayer(visualP);
      if (directMode === 'court') {
        const hasTarget = visualP === 1 && Boolean(el.querySelector('.card.direct-court-target'));
        el.classList.add(hasTarget ? 'zone-direct-target' : 'zone-dimmed');
        return;
      }
      const isMatch = (s.phase === 'block' ? (z === 'block' || z.startsWith('block-')) : (s.phase === 'draw' ? z === 'receive' : z === s.phase)) && actualP === activeTurnPlayer;
      el.classList.add(isMatch ? 'zone-active' : 'zone-dimmed');
    });

    this.renderCenterAndBottomPrompt();
    this.justEnteredCardIds.clear();
    this.justDrawnCardIds.clear();
  }

  renderCenterAndBottomPrompt() {
    const s = this.state;
    const p = s.turnPlayer || 1;
    const p1Actual = this.perspectivePlayer(1);
    const p2Actual = this.perspectivePlayer(2);

    // 1) Center Playmat Live Power Strip (CPU 2 GIAO | 0 SETS 0 | - YOU)
    // Giữ thanh giữa gọn 1 dòng; mọi badge hiệu ứng đặc biệt hiển thị ở #active-modifiers-section cột trái.
    const setSideStat = (visualP, actualP) => {
      const powEl = document.getElementById(`p${visualP}-live-power`);
      const kindEl = document.getElementById(`p${visualP}-live-kind`);
      if (!powEl || !kindEl) return;
      let kindTxt = '';
      if (s.incoming && s.incoming.fromPlayer === actualP) {
        powEl.textContent = s.incoming.power;
        if (s.incoming.type === 'serve') kindTxt = 'GIAO';
        else if (s.incoming.type === 'block') kindTxt = 'CHẶN';
        else kindTxt = 'CÔNG';
      } else if (actualP === p && s.rally?.playedInCurrentPhase) {
        if (s.phase === 'receive') {
          powEl.textContent = this.engine.getCurrentReceivePower(s, actualP);
          kindTxt = 'ĐỠ';
        } else if (s.phase === 'block') {
          powEl.textContent = this.engine.getCurrentBlockPower(s, actualP);
          kindTxt = 'CHẶN';
        } else if (s.phase === 'serve') {
          powEl.textContent = this.engine.getCurrentOffensePower(s, actualP);
          kindTxt = 'GIAO';
        } else if (s.phase === 'attack' || s.phase === 'set') {
          powEl.textContent = this.engine.getCurrentOffensePower(s, actualP);
          kindTxt = 'CÔNG';
        } else {
          powEl.textContent = '-';
        }
      } else {
        powEl.textContent = '-';
      }
      kindEl.textContent = kindTxt;
      kindEl.classList.remove('is-special');
    };
    setSideStat(1, p1Actual);
    setSideStat(2, p2Actual);

    // 2) Active & Next-Turn Modifiers / Keywords on Left (hidden when empty) with instant hover tooltip
    const modSec = document.getElementById('active-modifiers-section');
    const modBox = document.getElementById('active-modifiers-list');
    const zoneVi = (z) => ({
      serve: 'Khu Giao bóng',
      block: 'Khu Chặn bóng',
      receive: 'Khu Đỡ bóng',
      set: 'Khu Chuyền bóng',
      attack: 'Khu Đập bóng',
      any: 'bất kỳ khu vực nào',
    }[z] || `Khu ${String(z || '').toUpperCase()}`);
    const statVi = (st) => ({
      serve: 'Giao',
      block: 'Chặn',
      receive: 'Đỡ',
      toss: 'Chuyền',
      set: 'Chuyền',
      attack: 'Đập',
    }[st] || String(st || '').toUpperCase());
    const phaseVi = (ph) => ({
      serve: 'Giao bóng',
      block: 'Chặn bóng',
      draw: 'Rút bài',
      receive: 'Đỡ bóng',
      set: 'Chuyền bóng',
      attack: 'Đập bóng',
    }[ph] || String(ph || ''));

    const describeDebuff = (d, targetLabel, isNextTurn) => {
      const when = isNextTurn ? 'Ở lượt tiếp theo' : 'Trong lượt này';
      switch (d.type) {
        case 'zone_enter_debuff': {
          const who = `${d.pos ? `nhân vật ${d.pos}` : 'nhân vật'}${d.centerOnly ? ' (Chắn giữa)' : ''}${d.fromHandOnly ? ' từ trên tay' : ''}`;
          const cond = d.minOrigStat ? ` (chỉ số gốc ≥ ${d.minOrigStat})` : '';
          return `${when}, ${who} của ${targetLabel} vào ${zoneVi(d.zone)}${cond} bị -${d.amount} điểm ${statVi(d.stat)}.`;
        }
        case 'zone_enter_set_stat': {
          const who = `${d.pos ? `nhân vật ${d.pos}` : 'nhân vật'}${d.fromHandOnly ? ' từ trên tay' : ''}`;
          return `${when}, ${who} của ${targetLabel} vào ${zoneVi(d.zone)} bị đặt điểm ${statVi(d.stat)} thành ${d.value}.`;
        }
        case 'block_out':
          return `${when}, tổng điểm Chặn của ${targetLabel} bị giảm ${d.amount} trước cú Đập này.`;
        case 'nullify_stuffed':
          return `${when}, kỹ năng [Chặn đứng] của ${targetLabel} bị vô hiệu hóa.`;
        case 'nullify_deflection':
          return `${when}, kỹ năng [Chạm tay chặn] của ${targetLabel} bị vô hiệu hóa.`;
        case 'nullify_center_blocker':
          return `${when}, điểm Chặn của nhân vật Chắn giữa bên ${targetLabel} bị tính bằng 0.`;
        case 'silence_center_blocker':
          return `${when}, kỹ năng của nhân vật Chắn giữa bên ${targetLabel} bị vô hiệu hóa.`;
        case 'silence_zones':
          return `${when}, kỹ năng của nhân vật bên ${targetLabel} ra ${(d.zones || []).map(zoneVi).join(' & ')} bị vô hiệu hóa.`;
        case 'silence_hand_traps':
          return `${when}, kỹ năng [Trên tay] của ${targetLabel} trong Pha ${phaseVi(d.phase)} bị vô hiệu hóa.`;
        case 'max_blockers':
          return `${when}, ${targetLabel} chỉ được đặt tối đa ${d.max} nhân vật vào Khu Chặn bóng.`;
        case 'min_block_defense':
          return `${when}, nếu tổng điểm Chặn của ${targetLabel} ≤ ${(d.value || 7) - 1} thì Chặn thất bại.`;
        case 'ban_orig_receive_ge':
        case 'ban_receive_orig_ge':
          return `${when}, ${targetLabel} không được đặt nhân vật có điểm Đỡ gốc ≥ ${d.value || d.minOrigReceive} vào Khu Đỡ bóng.`;
        case 'ban_pos_zone':
          return `${when}, ${targetLabel} không được đặt nhân vật vị trí ${d.pos} vào ${zoneVi(d.zone)}.`;
        case 'ban_event_phase':
          return `${when}, ${targetLabel} không được dùng thẻ Sự kiện trong Pha ${phaseVi(d.phase)}.`;
        case 'no_draw_phase_add':
          return `${when}, ${targetLabel} không thể thêm bài lên tay trong Pha Rút bài.`;
        case 'mill_on_non_draw_add':
          return `${when}, mỗi khi ${targetLabel} thêm bài lên tay ngoài Pha Rút bài phải bỏ lá trên cùng Bộ bài.`;
        case 'draw_on_non_draw_add':
          return `${when}, mỗi khi ${targetLabel} thêm bài lên tay ngoài Pha Rút bài, đối thủ được rút thêm bài.`;
        case 'discard_on_non_draw_add':
          return `${when}, mỗi khi ${targetLabel} thêm bài lên tay ngoài Pha Rút bài phải bỏ bài trên tay.`;
        case 'draw_on_opp_block_orig_ge':
          return `${when}, khi ${targetLabel} đặt nhân vật Chặn gốc ≥ ${d.minOrigBlock || 3} vào Khu Chặn bóng, đối thủ rút 1 lá.`;
        case 'on_opp_lost_recover':
          return `${when}, nếu ${targetLabel} thua set, đối thủ được kích hoạt hiệu ứng thu hồi bài từ Khu bỏ bài.`;
        default:
          return `${when}, ${targetLabel} chịu hiệu ứng: ${d.label}.`;
      }
    };

    const zoneToTone = (z) => ({
      serve: 'tone-serve',
      block: 'tone-block',
      receive: 'tone-receive',
      set: 'tone-set',
      toss: 'tone-set',
      attack: 'tone-attack',
      draw: 'tone-draw',
      drop: 'tone-drop',
    }[z] || 'tone-kw');

    const debuffTone = (d) => {
      if (!d) return 'tone-kw';
      if (d.type === 'block_out' || d.type === 'nullify_stuffed' || d.type === 'nullify_deflection') return 'tone-kw';
      if (d.type === 'zone_enter_debuff' || d.type === 'zone_enter_set_stat') return zoneToTone(d.stat || d.zone);
      if (d.type === 'ban_pos_zone') return zoneToTone(d.zone);
      if (d.type === 'ban_event_phase' || d.type === 'silence_hand_traps') return zoneToTone(d.phase || 'draw');
      if (d.type === 'silence_zones') return zoneToTone((d.zones || [])[0] || 'receive');
      if (d.type === 'max_blockers' || d.type === 'min_block_defense' || d.type === 'nullify_center_blocker' || d.type === 'silence_center_blocker' || d.type === 'draw_on_opp_block_orig_ge') return 'tone-block';
      if (d.type === 'ban_orig_receive_ge' || d.type === 'ban_receive_orig_ge') return 'tone-receive';
      if (d.type === 'no_draw_phase_add' || d.type === 'mill_on_non_draw_add' || d.type === 'draw_on_non_draw_add' || d.type === 'discard_on_non_draw_add') return 'tone-draw';
      if (d.type === 'on_opp_lost_recover') return 'tone-drop';
      return 'tone-kw';
    };

    const chips = [];
    // targetIsMe: true -> green ▼ (you / bottom court), false -> red ▲ (opponent / top court)
    const pushChip = (label, tone = 'tone-kw', { targetIsMe = true, isPending = false, tip = {} } = {}) => {
      chips.push({ label, tone, targetIsMe, isPending, tip });
    };
    const turnOwnerIsMe = p === p1Actual;
    const turnOwnerTag = turnOwnerIsMe ? 'BẠN' : 'ĐỐI THỦ';

    if (s.rally?.stuffedValue) {
      pushChip(`[Chặn đứng (${s.rally.stuffedValue})]`, 'tone-kw', {
        targetIsMe: turnOwnerIsMe,
        tip: {
          tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
          title: `Chặn đứng (${s.rally.stuffedValue})`,
          desc: `Khi Chặn bóng thành công trong lượt này, điểm bật lại sang đối thủ sẽ là ${s.rally.stuffedValue} thay vì 0.`,
        },
      });
    }
    if (s.rally?.deflectionTotal) {
      pushChip(`[Chạm tay chặn (${s.rally.deflectionTotal})]`, 'tone-kw', {
        targetIsMe: turnOwnerIsMe,
        tip: {
          tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
          title: `Chạm tay chặn (-${s.rally.deflectionTotal})`,
          desc: `Nếu Chặn chưa đủ điểm, có thể xác nhận Chạm tay chặn để giảm ${s.rally.deflectionTotal} điểm Công của đối thủ rồi chuyển sang Pha Rút & Đỡ bóng.`,
        },
      });
    }
    if (s.rally?.feintValue !== null && s.rally?.feintValue !== undefined) {
      pushChip(`[Bỏ nhỏ (${s.rally.feintValue})]`, 'tone-kw', {
        targetIsMe: turnOwnerIsMe,
        tip: {
          tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
          title: `Bỏ nhỏ (${s.rally.feintValue})`,
          desc: `Điểm Tấn công cố định là ${s.rally.feintValue}. Ở lượt tiếp theo đối thủ không thể Chặn, buộc phải chuyển thẳng sang Đỡ bóng.`,
        },
      });
    }
    if (s.rally?.setterDumpValue !== null && s.rally?.setterDumpValue !== undefined) {
      pushChip(`[Chuyền hai bỏ nhỏ (${s.rally.setterDumpValue})]`, 'tone-kw', {
        targetIsMe: turnOwnerIsMe,
        tip: {
          tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
          title: `Chuyền hai bỏ nhỏ (${s.rally.setterDumpValue})`,
          desc: `Kết thúc ngay Pha Chuyền bóng và tấn công đối thủ bằng ${s.rally.setterDumpValue} điểm Công (bỏ qua Pha Đập bóng).`,
        },
      });
    }
    if (s.rally?.offenseProtected) {
      pushChip('Bảo vệ điểm Công', 'tone-attack', {
        targetIsMe: turnOwnerIsMe,
        tip: {
          tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
          title: 'Bảo vệ điểm Công',
          desc: 'Điểm Tấn công trong pha này không thể bị giảm bởi Chạm tay chặn hay kỹ năng của đối thủ.',
        },
      });
    }
    if (s.rally?.bonusOffense > 0) {
      pushChip(`[Bước một chuẩn (${s.rally.bonusOffense})]`, 'tone-kw', {
        targetIsMe: turnOwnerIsMe,
        tip: {
          tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
          title: `Bước một chuẩn (+${s.rally.bonusOffense})`,
          desc: `Tăng thêm +${s.rally.bonusOffense} vào tổng điểm Tấn công trong lượt này.`,
        },
      });
    }
    if (s.incoming && s.incoming.fromPlayer !== p) {
      if (s.incoming.feint) {
        pushChip(`[Bỏ nhỏ (${s.incoming.power})]`, 'tone-kw', {
          targetIsMe: turnOwnerIsMe,
          tip: {
            tag: `ĐANG HIỆU LỰC - ${turnOwnerTag}`,
            title: `Bỏ nhỏ (${s.incoming.power}đ - Không thể Chặn)`,
            desc: `Cú đánh này là Bỏ nhỏ với ${s.incoming.power} điểm Công, không thể Chặn bóng.`,
          },
        });
      }
      if (s.incoming.noReduce) {
        const atkIsMe = s.incoming.fromPlayer === p1Actual;
        pushChip('Bảo vệ điểm Công', 'tone-attack', {
          targetIsMe: atkIsMe,
          tip: {
            tag: `ĐANG HIỆU LỰC - ${atkIsMe ? 'BẠN' : 'ĐỐI THỦ'}`,
            title: 'Bảo vệ điểm Công',
            desc: 'Điểm Tấn công trong pha này không thể bị giảm bởi kỹ năng hay Chạm tay chặn.',
          },
        });
      }
    }
    for (const aura of s.rally?.turnAuras || []) {
      const src = aura.sourceName || '';
      if (aura.byBackAttackOnly) {
        pushChip(`[Đập hàng sau] +${aura.amount || 1}`, 'tone-kw', {
          targetIsMe: turnOwnerIsMe,
          tip: {
            tag: `HIỆU ỨNG LƯỢT NAY - ${turnOwnerTag}`,
            title: `Đập hàng sau +${aura.amount || 1} Đập`,
            desc: `Nhân vật nhảy vào Khu Đập bóng nhờ [Đập hàng sau] trong lượt này nhận +${aura.amount || 1} điểm Đập.`,
            source: src,
          },
        });
      } else if (aura.chooseParam) {
        const lbl = `${aura.school || 'Nhân vật'}: Chọn +${aura.amount || 1}`;
        pushChip(lbl, 'tone-guts', {
          targetIsMe: turnOwnerIsMe,
          tip: {
            tag: `HIỆU ỨNG LƯỢT NAY - ${turnOwnerTag}`,
            title: lbl,
            desc: `Khi nhân vật ${aura.school || ''} ra sân trong lượt này, chọn 1 chỉ số để nhận +${aura.amount || 1}.`,
            source: src,
          },
        });
      } else if (aura.cardName && aura.amount) {
        const stTxt = aura.stat ? ` ${statVi(aura.stat)}` : '';
        pushChip(`${aura.cardName} +${aura.amount}${stTxt}`, zoneToTone(aura.stat), {
          targetIsMe: turnOwnerIsMe,
          tip: {
            tag: `HIỆU ỨNG LƯỢT NAY - ${turnOwnerTag}`,
            title: `${aura.cardName} +${aura.amount}${stTxt}`,
            desc: `Nhân vật tên “${aura.cardName}” ra sân trong lượt này nhận +${aura.amount}${stTxt}.`,
            source: src,
          },
        });
      } else if (aura.zone && aura.amount) {
        const stTxt = aura.stat ? ` điểm ${statVi(aura.stat)}` : '';
        pushChip(`${zoneVi(aura.zone)} +${aura.amount}`, zoneToTone(aura.stat || aura.zone), {
          targetIsMe: turnOwnerIsMe,
          tip: {
            tag: `HIỆU ỨNG LƯỢT NAY - ${turnOwnerTag}`,
            title: `${zoneVi(aura.zone)} +${aura.amount}${stTxt}`,
            desc: `Nhân vật đặt vào ${zoneVi(aura.zone)} trong lượt này nhận +${aura.amount}${stTxt}.`,
            source: src,
          },
        });
      }
    }

    // Active debuffs (currently affecting YOU or OPPONENT right now)
    for (const [targetP, isMe] of [[p1Actual, true], [p2Actual, false]]) {
      const targetName = isMe ? 'bạn' : (this.playerNames[targetP] || 'đối thủ');
      const shortTag = isMe ? 'BẠN' : 'ĐỐI THỦ';
      for (const d of s.activeDebuffs?.[targetP] || []) {
        pushChip(d.label, debuffTone(d), {
          targetIsMe: isMe,
          isPending: false,
          tip: {
            tag: `ĐANG HIỆU LỰC - ${shortTag}`,
            title: d.label,
            desc: describeDebuff(d, targetName, false),
            source: d.sourceName || '',
          },
        });
      }
    }

    // Next-turn pending debuffs (same card-text color, subtly dimmed — hover for details)
    for (const [targetP, isMe] of [[p1Actual, true], [p2Actual, false]]) {
      const targetName = isMe ? 'bạn' : (this.playerNames[targetP] || 'đối thủ');
      const shortTag = isMe ? 'BẠN' : 'ĐỐI THỦ';
      for (const d of s.pendingDebuffs?.[targetP] || []) {
        pushChip(d.label, debuffTone(d), {
          targetIsMe: isMe,
          isPending: true,
          tip: {
            tag: `HIỆU ỨNG LƯỢT SAU - ${shortTag}`,
            title: d.label,
            desc: describeDebuff(d, targetName, true),
            source: d.sourceName || '',
          },
        });
      }
    }

    if (modSec) modSec.classList.toggle('is-empty', chips.length === 0);
    if (modBox) {
      this.hideModifierTooltip();
      modBox.innerHTML = '';
      if (chips.length === 0) {
        modBox.innerHTML = '<span class="modifiers-empty">Không có hiệu ứng</span>';
      } else {
        for (const c of chips) {
          const span = document.createElement('span');
          span.className = `modifier-chip ${c.tone}${c.isPending ? ' is-pending' : ''}`;
          const arrowHtml = c.targetIsMe
            ? '<span class="mc-arrow is-down" aria-hidden="true">▼</span>'
            : '<span class="mc-arrow is-up" aria-hidden="true">▲</span>';
          span.innerHTML = `${arrowHtml}<span>${this.escapeHtml(c.label)}</span>`;
          span.addEventListener('mouseenter', () => this.showModifierTooltip(span, c));
          span.addEventListener('mouseleave', () => this.hideModifierTooltip());
          modBox.appendChild(span);
        }
      }
    }

    // 3) Bottom Prompt & Action Bar ("Prompt ở cuối") + Centered Court Tactical Overlay
    const promptBody = document.getElementById('prompt-body');
    const controlsEl = document.getElementById('auto-action-controls');
    const pickerModal = document.getElementById('card-picker-modal');
    pickerModal?.classList.remove('show');

    controlsEl.innerHTML = '';

    if (this.rulesMode === 'sandbox') {
      this.hideCourtOverlay();
      promptBody.innerHTML = '<span class="bottom-prompt-main">Chế độ Sandbox</span><span class="bottom-prompt-sub">Kéo-thả bài tự do hoặc chuột phải vào thẻ.</span>';
      controlsEl.innerHTML = `
        <button class="btn btn-secondary btn-sm" id="sb-draw">Rút +1</button>
        <button class="btn btn-ghost btn-sm" id="sb-interval">Nghỉ set</button>
      `;
      controlsEl.querySelector('#sb-draw').addEventListener('click', () => this.dispatchSandboxAction({ type: 'drawCard', player: this.myPlayer }));
      controlsEl.querySelector('#sb-interval').addEventListener('click', () => this.dispatchSandboxAction({ type: 'intervalReset' }));
      return;
    }

    if (s.winner) {
      this.hideCourtOverlay();
      promptBody.innerHTML = `<span class="bottom-prompt-main">Trận đấu đã kết thúc.</span>`;
      this.showMatchResultModal(s);
      return;
    } else {
      document.getElementById('match-result-modal')?.classList.remove('show');
    }

    const rawPrompt = s.pendingPrompt;
    if (rawPrompt) {
      if (this.coinFlipHoldUntil > Date.now()) {
        this.hideCourtOverlay();
        this.hideDirectPickBanner();
        promptBody.innerHTML = `<span class="bottom-prompt-main">Đang tung đồng xu chọn quyền giao bóng...</span>`;
        return;
      }
      if (this.skillBannerHoldUntil > Date.now()) {
        this.hideCourtOverlay();
        this.hideDirectPickBanner();
        promptBody.innerHTML = `<span class="bottom-prompt-main">Đang kích hoạt “${this.escapeHtml(rawPrompt.cardName || '')}”...</span>`;
        return;
      }

      // Resolve simultaneous prompt (e.g., both players mulligan at the same time)
      let prompt = rawPrompt;
      if (rawPrompt.simultaneous) {
        const pending = rawPrompt.pendingPlayers || [];
        const localPlayer = this.playMode === 'online'
          ? this.myPlayer
          : (pending.includes(1) ? 1 : (this.canLocalUserControl(2) && pending.includes(2) ? 2 : null));
        if (!localPlayer || !pending.includes(localPlayer)) {
          this.hideDirectPickBanner();
          if (this.zoneInspectState) this.renderZoneInspectOverlay();
          else this.hideCourtOverlay();
          const waitTarget = pending[0];
          const waitName = waitTarget ? (this.playerNames[waitTarget] || `P${waitTarget}`) : 'đối thủ';
          promptBody.innerHTML = `<span class="bottom-prompt-main">Đã xong đổi bài - đang chờ ${this.escapeHtml(waitName)}...</span>`;
          return;
        }
        const myCandidates = rawPrompt.candidatesByPlayer?.[localPlayer] || s.hands?.[localPlayer] || [];
        prompt = {
          ...rawPrompt,
          player: localPlayer,
          candidates: myCandidates,
          max: myCandidates.length,
        };
      } else if (!this.canLocalUserControl(rawPrompt.player)) {
        this.hideDirectPickBanner();
        if (this.zoneInspectState) this.renderZoneInspectOverlay();
        else this.hideCourtOverlay();
        promptBody.innerHTML = `<span class="bottom-prompt-main">Đang chờ ${this.escapeHtml(this.playerNames[rawPrompt.player])} xử lý “${this.escapeHtml(rawPrompt.cardName)}”...</span>`;
        return;
      }

      this.zoneInspectState = null;
      const oneLine = String(prompt.text || '').replace(/\n+/g, ' ');
      promptBody.innerHTML = `<span class="bottom-prompt-main">${this.escapeHtml(prompt.cardName)}</span><span class="bottom-prompt-sub" title="${this.escapeHtml(prompt.text)}">${this.escapeHtml(oneLine)}</span>`;

      const directMode = this.getDirectPickMode(prompt);
      if (directMode) {
        this.hideCourtOverlay();
        this.updateDirectPickBanner(prompt, directMode);
        return;
      }

      this.hideDirectPickBanner();
      this.renderCourtPromptOverlay(prompt);
      return;
    }

    this.hideDirectPickBanner();

    if (!this.canLocalUserControl(p)) {
      if (this.zoneInspectState) this.renderZoneInspectOverlay();
      else this.hideCourtOverlay();
      promptBody.innerHTML = `<span class="bottom-prompt-main">Lượt của ${this.escapeHtml(this.playerNames[p])}...</span>`;
      return;
    }

    // Concise Bottom Prompt + Centered Court Dialog for Start Turn (Receive vs Block)
    const needed = s.incoming?.power || 0;
    if (s.phase === 'start') {
      promptBody.innerHTML = `<span class="bottom-prompt-main">Điểm Tấn công của đối thủ là ${needed}. Đỡ bóng hay Chặn bóng?</span>`;
      if (this.zoneInspectState) this.renderZoneInspectOverlay();
      else this.renderCourtStartTurnOverlay(s, p, needed);
    } else {
      if (this.zoneInspectState) this.renderZoneInspectOverlay();
      else this.hideCourtOverlay();
      const textMap = {
        serve: s.rally.playedInCurrentPhase ? `Điểm Giao: ${this.engine.getCurrentOffensePower(s, p)}. Chốt Giao hoặc dùng Sự kiện.` : 'Chọn nhân vật vào Khu Giao bóng.',
        draw: 'Chọn Sự kiện [Rút bài] hoặc đánh nhân vật vào Khu Đỡ.',
        receive: s.rally.playedInCurrentPhase ? `Điểm Đỡ: ${this.engine.getCurrentReceivePower(s, p)} / cần ${needed}.` : `Chọn nhân vật vào Khu Đỡ (công ${needed}).`,
        set: s.rally.playedInCurrentPhase ? 'Chốt Chuyền hoặc dùng Sự kiện [Chuyền].' : 'Chọn nhân vật vào Khu Chuyền bóng.',
        attack: s.rally.playedInCurrentPhase ? `Tổng Công: ${this.engine.getCurrentOffensePower(s, p)}. Chốt Đập hoặc dùng Sự kiện.` : 'Chọn nhân vật vào Khu Đập bóng.',
        block: `Tổng Chặn: ${this.engine.getCurrentBlockPower(s, p)} / cần ${needed}. Chọn tối đa ${this.engine.getMaxBlockers(s, p)} Chặn.`,
      };
      promptBody.innerHTML = `<span class="bottom-prompt-main">${textMap[s.phase] || ''}</span>`;

      const confirmBtn = document.createElement('button');
      confirmBtn.id = 'btn-confirm-phase';
      confirmBtn.className = 'btn btn-primary btn-sm';
      let canConfirm = s.rally.playedInCurrentPhase;
      let label = 'Chốt pha →';
      if (s.phase === 'draw') { canConfirm = true; label = 'Sang Đỡ →'; }
      else if (s.phase === 'serve') label = `Chốt Giao (${this.engine.getCurrentOffensePower(s, p)}) →`;
      else if (s.phase === 'receive') {
        const cur = this.engine.getCurrentReceivePower(s, p);
        canConfirm = s.rally.playedInCurrentPhase && cur >= needed;
        label = `Chốt Đỡ (${cur}) →`;
      } else if (s.phase === 'set') label = 'Chốt Chuyền →';
      else if (s.phase === 'attack') label = `Chốt Đập (${this.engine.getCurrentOffensePower(s, p)}) →`;
      else if (s.phase === 'block') {
        const blk = this.engine.getCurrentBlockPower(s, p);
        canConfirm = blk >= needed || s.rally.deflectionTotal > 0;
        label = s.rally.deflectionTotal > 0 && blk < needed ? `Chạm tay (-${s.rally.deflectionTotal}) → Đỡ` : `Chốt Chặn (${blk}) →`;
      }
      confirmBtn.innerHTML = `${this.escapeHtml(label)}<span class="btn-key-cap">1</span>`;
      confirmBtn.disabled = !canConfirm;
      confirmBtn.addEventListener('click', () => this.dispatchAutoAction({ type: 'confirmPhase' }));
      controlsEl.appendChild(confirmBtn);
    }

    const lostBtn = document.createElement('button');
    lostBtn.id = 'btn-declare-lost';
    lostBtn.className = 'btn btn-ghost btn-sm' + (this.lostConfirmArmed ? ' btn-lost-armed' : '');
    lostBtn.innerHTML = this.lostConfirmArmed
      ? 'Bấm lại để chốt thua<span class="btn-key-cap">2</span>'
      : 'Thua set<span class="btn-key-cap">2</span>';
    lostBtn.addEventListener('click', () => {
      if (!this.lostConfirmArmed) {
        this.lostConfirmArmed = true;
        if (this.lostArmTimer) clearTimeout(this.lostArmTimer);
        this.lostArmTimer = setTimeout(() => {
          this.lostConfirmArmed = false;
          this.renderCenterAndBottomPrompt();
        }, 4500);
        this.renderCenterAndBottomPrompt();
        return;
      }
      this.resetLostConfirm();
      this.dispatchAutoAction({ type: 'declareLost', player: p });
    });
    controlsEl.appendChild(lostBtn);
  }

  triggerScoreCelebrationAudio(s1, s2, winner = 0) {
    const key = `${s1}-${s2}-${winner}`;
    if (key === this.lastCelebratedScoreKey) return;
    this.lastCelebratedScoreKey = key;
    this.sfx.playWhistle();
    if (winner) {
      this.sfx.playMatchWinCelebration();
    } else {
      this.sfx.playSetWinCelebration();
    }
  }

  resetLostConfirm() {
    this.lostConfirmArmed = false;
    if (this.lostArmTimer) { clearTimeout(this.lostArmTimer); this.lostArmTimer = null; }
  }

  showMatchResultModal(s) {
    const modal = document.getElementById('match-result-modal');
    if (!modal || !s?.winner) return;
    const isVictory = s.winner === this.myPlayer;
    const titleEl = document.getElementById('match-result-title');
    const winEl = document.getElementById('match-result-winner');
    const p1Actual = this.perspectivePlayer(1);
    const p2Actual = this.perspectivePlayer(2);

    modal.querySelector('.match-result-dialog')?.classList.toggle('is-defeat', !isVictory);
    if (titleEl) titleEl.textContent = isVictory ? 'CHIẾN THẮNG!' : 'THẤT BẠI';
    if (winEl) {
      winEl.textContent = isVictory
        ? `${this.playerNames[s.winner]} đã giành chiến thắng chung cuộc!`
        : `${this.playerNames[s.winner]} đã giành chiến thắng trận đấu này.`;
    }
    const p1Name = document.getElementById('match-result-p1-name');
    const p2Name = document.getElementById('match-result-p2-name');
    const p1Sets = document.getElementById('match-result-p1-sets');
    const p2Sets = document.getElementById('match-result-p2-sets');
    if (p1Name) p1Name.textContent = this.playerNames[p1Actual] || 'BẠN';
    if (p2Name) p2Name.textContent = this.playerNames[p2Actual] || 'ĐỐI THỦ';
    if (p1Sets) { p1Sets.textContent = s.sets[p1Actual] ?? 0; p1Sets.classList.toggle('is-winner', s.winner === p1Actual); }
    if (p2Sets) { p2Sets.textContent = s.sets[p2Actual] ?? 0; p2Sets.classList.toggle('is-winner', s.winner === p2Actual); }

    const rewardEl = document.getElementById('match-result-reward');
    const freePromoBtn = document.getElementById('btn-result-free-promo');
    let tourPrize = null;

    if (rewardEl && this.shop) {
      if (!this.matchRewardGranted) {
        this.matchRewardGranted = true;
        const mySets = Number(s.sets?.[p1Actual]) || 0;
        const oppSets = Number(s.sets?.[p2Actual]) || 0;
        const myMatchStats = s.matchStats?.[p1Actual] || {};
        const questStats = { ...myMatchStats, sweepWin: isVictory && oppSets === 0 };

        if (this.inTournamentMatch && this.activeTournament) {
          const out = this.tournamentMgr.recordPlayerResult(this.activeTournament, isVictory);
          tourPrize = out.prize;
          const setBonus = mySets * 30;
          const totalCoins = (tourPrize ? tourPrize.coins : 0) + setBonus + (tourPrize ? 0 : 80);
          const updatedTour = this.activeTournament;
          this._pendingMatchRewardPromise = Promise.all([
            this.syncAccountMetaToServer(),
            this._matchStartPromise || Promise.resolve(),
          ]).then(() => {
            const matchToken = this.activeMatchToken;
            this.activeMatchToken = null;
            return this.apiCall('/api/account/match-reward', 'POST', {
              matchToken,
              won: isVictory,
              mySets,
              playMode: 'bot',
              tourCoins: tourPrize ? tourPrize.coins : 80,
              tourChampion: Boolean(tourPrize?.freePromoPack),
              skillsUsed: this.matchSkillsUsedCount || 0,
              questStats,
            });
          }).then((r) => {
            if (r?.ok && r.account) {
              if (updatedTour) {
                if (r.tourPromoAdded) updatedTour.freePromoPending = false;
                r.account.tournament = updatedTour;
              }
              this.applyServerAccount(r.account);
            }
            return r;
          });

          const totEl = document.getElementById('match-reward-total');
          const detEl = document.getElementById('match-reward-detail');
          const eventDrop = isVictory ? 30 : 15;
          if (totEl) totEl.textContent = `+${totalCoins.toLocaleString('vi-VN')} VB COIN${tourPrize?.freePromoPack ? ' + 1 PROMO PACK!' : ''}`;
          if (tourPrize) {
            if (titleEl) titleEl.textContent = tourPrize.title;
            if (detEl) detEl.textContent = `${tourPrize.badge} +${tourPrize.coins}${setBonus > 0 ? ` - ${mySets} Set +${setBonus}` : ''} - +${eventDrop} Lông Quạ${tourPrize.freePromoPack ? ' - Promo Pack đã cất Túi đồ' : ''}`;
          } else {
            const nextStage = this.tournamentMgr.getStageLabel(this.activeTournament.stage);
            if (detEl) detEl.textContent = `Tiến vào ${nextStage} (+80${setBonus > 0 ? ` - ${mySets} Set +${setBonus}` : ''}) - +${eventDrop} Lông Quạ`;
          }
        } else {
          const isOnline = this.playMode === 'online';
          const base = isOnline ? (isVictory ? 250 : 100) : (isVictory ? 150 : 60);
          const setBonus = Math.max(0, Number(mySets) || 0) * 30;
          const total = base + setBonus;
          const eventDrop = isOnline ? (isVictory ? 45 : 20) : (isVictory ? 30 : 15);
          (this._matchStartPromise || Promise.resolve()).then(() => {
            const matchToken = this.activeMatchToken;
            this.activeMatchToken = null;
            return this.apiCall('/api/account/match-reward', 'POST', {
              matchToken,
              won: isVictory,
              mySets,
              playMode: this.playMode,
              skillsUsed: this.matchSkillsUsedCount || 0,
              questStats,
            });
          }).then((r) => {
            if (r?.ok && r.account) this.applyServerAccount(r.account);
          });
          const totEl = document.getElementById('match-reward-total');
          const detEl = document.getElementById('match-reward-detail');
          if (totEl) totEl.textContent = `+${total.toLocaleString('vi-VN')} VB COIN`;
          const parts = [`${isVictory ? 'Thắng' : 'Hoàn thành'} ${isOnline ? 'Online' : 'Bot'} +${base}`];
          if (setBonus > 0) parts.push(`${mySets} Set +${setBonus}`);
          parts.push(`+${eventDrop} Lông Quạ`);
          if (detEl) detEl.textContent = parts.join(' - ');
        }
      }
      rewardEl.classList.remove('hidden');
    }

    if (freePromoBtn) {
      const canClaim = Boolean(this.inTournamentMatch && (tourPrize?.freePromoPack || this.activeTournament?.freePromoPending));
      freePromoBtn.classList.toggle('hidden', !canClaim);
      freePromoBtn.onclick = () => {
        this.exitToLobby();
        this.claimTournamentFreePromoPack();
      };
    }

    const rematchBtn = document.getElementById('btn-result-rematch');
    if (rematchBtn) {
      rematchBtn.classList.toggle('hidden', this.playMode === 'online');
      if (this.inTournamentMatch && this.activeTournament) {
        const t = this.activeTournament;
        rematchBtn.textContent = t.stage === 'finished' ? 'Xem nhánh giải' : 'Vòng tiếp theo →';
        rematchBtn.onclick = () => {
          modal.classList.remove('show');
          this.exitToLobby();
          this.setBotSetupTab('tournament');
          document.getElementById('bot-setup-modal')?.classList.add('show');
        };
      } else {
        rematchBtn.textContent = 'Đấu ván mới';
        rematchBtn.onclick = () => {
          modal.classList.remove('show');
          const oppChoice = document.getElementById('bot-opp-select')?.value || 'auto';
          this.startLocalMatch(oppChoice);
        };
      }
    }
    const menuBtn = document.getElementById('btn-result-menu');
    if (menuBtn) {
      menuBtn.onclick = () => {
        modal.classList.remove('show');
        this.exitToLobby();
      };
    }
    modal.classList.add('show');
  }

  hideCourtOverlay() {
    this.activeOverlayKey = null;
    this.courtPeeked = false;
    document.getElementById('court-overlay')?.classList.add('hidden');
  }

  applyCourtPeekState() {
    const overlay = document.getElementById('court-overlay');
    const dialog = document.getElementById('court-dialog');
    const restorePill = document.getElementById('btn-court-restore');
    if (!overlay || !dialog || !restorePill) return;
    overlay.classList.toggle('peeked', this.courtPeeked);
    dialog.classList.toggle('hidden', this.courtPeeked);
    restorePill.classList.toggle('hidden', !this.courtPeeked);
  }

  makeTacticalTile({ label, desc, hotkey, variant = 'primary', normalDesc = false, disabled = false, iconSrc = '', extraClass = '', onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tactical-tile ${variant}` + (extraClass ? ` ${extraClass}` : '') + (disabled ? ' is-disabled' : '');
    btn.disabled = Boolean(disabled);
    if (hotkey && !disabled) btn.dataset.hotkey = String(hotkey);
    btn.innerHTML = `
      <span class="tactical-tile-inner">
        ${iconSrc ? `<img class="tactical-tile-coin" src="${iconSrc}" alt="">` : ''}
        <span class="tactical-tile-head">
          <span class="tactical-tile-label">${this.escapeHtml(label)}</span>
          ${hotkey ? `<span class="tactical-hotkey">${hotkey}</span>` : ''}
        </span>
        ${desc ? `<span class="tactical-tile-desc${normalDesc ? ' normal-case' : ''}">${this.escapeHtml(desc)}</span>` : ''}
      </span>
    `;
    if (!disabled) btn.addEventListener('click', onClick);
    return btn;
  }

  renderCourtStartTurnOverlay(s, player, needed) {
    const key = `start:${s.turnNumber}:${player}:${needed}`;
    const overlay = document.getElementById('court-overlay');
    overlay.classList.remove('hidden');
    if (this.activeOverlayKey === key) {
      this.applyCourtPeekState();
      return;
    }
    this.activeOverlayKey = key;
    this.courtPeeked = false;

    const dialog = document.getElementById('court-dialog');
    const titleEl = document.getElementById('court-dialog-title');
    const subEl = document.getElementById('court-dialog-sub');
    const bodyEl = document.getElementById('court-dialog-body');
    const footerEl = document.getElementById('court-dialog-footer');

    dialog.classList.remove('is-picker', 'is-stat-choice');
    dialog.style.minWidth = '';
    dialog.style.minHeight = '';
    footerEl.classList.add('hidden');
    footerEl.innerHTML = '';

    const maxBlk = this.engine.getMaxBlockers(s, player);
    const kindVi = s.incoming?.type === 'serve' ? 'GIAO BÓNG' : 'ĐẬP BÓNG';
    titleEl.textContent = 'LƯỢT CỦA BẠN';
    subEl.innerHTML = '';

    const scoreBand = document.createElement('div');
    scoreBand.className = 'incoming-score-band';
    scoreBand.innerHTML = `
      <span class="incoming-score-num">${needed}</span>
      <div class="incoming-score-text">
        <span class="incoming-score-label">ĐIỂM TẤN CÔNG</span>
        <span class="incoming-score-kind">ĐỐI THỦ ${kindVi}</span>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'tactical-grid';
    grid.appendChild(this.makeTacticalTile({
      label: 'ĐỠ',
      hotkey: 1,
      variant: 'primary',
      desc: `Rút 1 lá, điểm Đỡ ${needed}+ rồi Chuyền và Đập`,
      onClick: () => this.dispatchAutoAction({ type: 'chooseStartBranch', branch: 'receive' }),
    }));
    grid.appendChild(this.makeTacticalTile({
      label: 'CHẶN',
      hotkey: 2,
      variant: 'primary',
      desc: `Tối đa ${maxBlk} nhân vật, tổng điểm Chặn ${needed}+`,
      onClick: () => this.dispatchAutoAction({ type: 'chooseStartBranch', branch: 'block' }),
    }));

    bodyEl.innerHTML = '';
    bodyEl.append(scoreBand, grid);
    this.applyCourtPeekState();
  }

  renderCourtPromptOverlay(prompt) {
    const key = prompt.simultaneous ? `prompt:${prompt.id}:${prompt.player}` : `prompt:${prompt.id}`;
    const overlay = document.getElementById('court-overlay');
    overlay.classList.remove('hidden');
    if (this.activeOverlayKey === key) {
      this.applyCourtPeekState();
      return;
    }
    this.activeOverlayKey = key;
    this.courtPeeked = false;

    const dialog = document.getElementById('court-dialog');
    const titleEl = document.getElementById('court-dialog-title');
    const subEl = document.getElementById('court-dialog-sub');
    const bodyEl = document.getElementById('court-dialog-body');
    const footerEl = document.getElementById('court-dialog-footer');

    dialog.style.minWidth = '';
    dialog.style.minHeight = '';
    bodyEl.innerHTML = '';
    footerEl.innerHTML = '';

    if (prompt.kind === 'selectCards') {
      dialog.classList.remove('is-stat-choice');
      dialog.classList.add('is-picker');
      footerEl.classList.remove('hidden');
      this.pickerSelected = new Set();

      const isMulligan = prompt.mode === 'mulligan';
      const isOrderBottom = prompt.mode === 'order_bottom';
      const isInspectOnly = prompt.mode === 'inspect' || prompt.max === 0;
      const eligibleSet = Array.isArray(prompt.eligibleIds) ? new Set(prompt.eligibleIds) : null;

      titleEl.textContent = isMulligan
        ? 'ĐỔI BÀI KHỞI ĐẦU'
        : isOrderBottom
          ? 'XẾP THỨ TỰ ĐÁY BỘ BÀI'
          : (prompt.sourceLabel || 'CHỌN THẺ').toUpperCase();
      subEl.innerHTML = isMulligan
        ? `<span>CHỌN LÁ MUỐN ĐỔI</span> | <span class="sub-accent" id="overlay-pick-counter">ĐÃ CHỌN 0 / ${prompt.max}</span>`
        : isInspectOnly
          ? `<span>${this.escapeHtml(prompt.cardName || 'XEM THẺ')}</span> | <span class="sub-accent" id="overlay-pick-counter">CHẾ ĐỘ XEM</span>`
          : isOrderBottom
            ? `<span>${this.escapeHtml(prompt.cardName || 'XẾP BỘ BÀI')}</span> | <span class="sub-accent" id="overlay-pick-counter">ĐÃ XẾP 0 / ${prompt.max}</span>`
            : `<span>${this.escapeHtml(prompt.cardName || 'KỸ NĂNG')}</span> | <span class="sub-accent" id="overlay-pick-counter">ĐÃ CHỌN 0 / ${prompt.max}</span>`;

      let descEl = null;
      const initialDesc = prompt.text || (
        isInspectOnly
          ? 'Không có lá phù hợp để chọn - bấm ĐÓNG & TIẾP TỤC.'
          : (prompt.mode === 'peek' ? 'Chọn lá hợp lệ muốn thêm lên tay:' : '')
      );
      if (initialDesc) {
        descEl = document.createElement('div');
        descEl.className = 'court-dialog-desc';
        descEl.innerHTML = this.formatSkillHtmlWithGlossary(initialDesc);
        bodyEl.appendChild(descEl);
      }

      const grid = document.createElement('div');
      grid.className = 'court-picker-grid';
      this.bindSmoothHorizontalWheel(grid);
      const tagLabel = isMulligan ? 'ĐỔI' : 'CHỌN';

      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'tactical-footer-btn secondary tactical-skip-btn';
      skipBtn.innerHTML = `<span>${isMulligan ? 'BỎ CHỌN' : 'KHÔNG CHỌN'} <em class="tactical-hotkey">2</em></span>`;

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'tactical-footer-btn primary tactical-confirm-btn';
      confirmBtn.innerHTML = '<span>XÁC NHẬN</span>';

      const updatePickerState = () => {
        const n = this.pickerSelected.size;
        const counterEl = document.getElementById('overlay-pick-counter');
        if (counterEl && !isInspectOnly) {
          counterEl.textContent = isOrderBottom ? `ĐÃ XẾP ${n} / ${prompt.max}` : `ĐÃ CHỌN ${n} / ${prompt.max}`;
        }
        if (isOrderBottom && descEl) {
          if (n === 0) {
            descEl.textContent = 'Chọn lá đặt ở vị trí cuối cùng (đáy bộ bài).';
          } else if (n === 1 && prompt.max > 1) {
            descEl.textContent = 'Chọn lá đặt ở vị trí kế cuối (thứ 2 từ dưới lên).';
          } else if (n < prompt.max) {
            descEl.textContent = `Chọn lá đặt ở vị trí thứ ${n + 1} từ dưới lên.`;
          } else {
            descEl.textContent = 'Đã xếp đủ thứ tự - bấm XÁC NHẬN để đặt xuống đáy bộ bài.';
          }
        }
        if (isInspectOnly) {
          confirmBtn.disabled = false;
          confirmBtn.innerHTML = '<span>ĐÓNG &amp; TIẾP TỤC <em class="tactical-hotkey">1</em></span>';
          skipBtn.classList.add('hidden');
        } else if (isMulligan) {
          confirmBtn.disabled = false;
          confirmBtn.innerHTML = n === 0
            ? `<span>GIỮ NGUYÊN ${prompt.max} LÁ <em class="tactical-hotkey">1</em></span>`
            : `<span>ĐỔI ${n} LÁ ĐÃ CHỌN <em class="tactical-hotkey">1</em></span>`;
          skipBtn.classList.toggle('hidden', n === 0);
        } else {
          confirmBtn.disabled = n < prompt.min || n > prompt.max;
          confirmBtn.innerHTML = isOrderBottom
            ? `<span>XÁC NHẬN THỨ TỰ <em class="tactical-hotkey">1</em></span>`
            : `<span>XÁC NHẬN (${n}) <em class="tactical-hotkey">1</em></span>`;
          skipBtn.classList.toggle('hidden', prompt.min > 0);
        }
      };

      const candidates = prompt.candidates || [];
      const areaTabs = Array.isArray(prompt.areaTabs) ? prompt.areaTabs : null;

      if (areaTabs) {
        const cardSchools = (c) => {
          const list = Array.isArray(c.schools) && c.schools.length > 0 ? c.schools : (c.school ? [c.school] : []);
          return list.filter(Boolean);
        };
        let activeIdx = areaTabs.findIndex((t) => t.hasValid);
        if (activeIdx === -1) activeIdx = areaTabs.findIndex((t) => (t.cards || []).length > 0);
        if (activeIdx === -1) activeIdx = 0;

        const tabBar = document.createElement('div');
        tabBar.className = 'court-area-tabs';
        bodyEl.appendChild(tabBar);

        const countPickedInTab = (tab) => (tab?.cards || []).filter((c) => this.pickerSelected.has(c.uniqueId)).length;
        const updateTabBadges = () => {
          tabBar.querySelectorAll('.court-area-tab').forEach((btn, i) => {
            const t = areaTabs[i];
            const picked = countPickedInTab(t);
            const countEl = btn.querySelector('.tab-count');
            if (prompt.eachArea) {
              const need = prompt.perArea || 2;
              if (countEl) countEl.textContent = `${picked}/${need}`;
              btn.classList.toggle('is-complete', picked === need);
            } else if (!prompt.sameArea && picked > 0) {
              if (countEl) countEl.textContent = `${picked}/${(t.cards || []).length}`;
            } else if (countEl) {
              countEl.textContent = String((t.cards || []).length);
            }
          });
        };

        const syncConfirmForAreaTabs = () => {
          updatePickerState();
          updateTabBadges();
          if (prompt.eachArea) {
            const need = prompt.perArea || 2;
            const allDone = areaTabs.every((t) => countPickedInTab(t) === need);
            confirmBtn.disabled = !allDone;
          }
        };

        const renderAreaTab = (idx, clearSelection = false) => {
          activeIdx = idx;
          if (clearSelection) this.pickerSelected.clear();
          tabBar.querySelectorAll('.court-area-tab').forEach((btn, i) => {
            btn.classList.toggle('active', i === activeIdx);
          });

          const tab = areaTabs[activeIdx];
          const tabCards = tab?.cards || [];
          const baseEligible = new Set(tab?.eligibleIds || tabCards.map((c) => c.uniqueId));
          grid.innerHTML = '';

          if (tabCards.length === 0) {
            grid.innerHTML = '<div class="room-list-empty">Khu vực này hiện không có Ý chí.</div>';
            syncConfirmForAreaTabs();
            return;
          }

          const tileRefs = [];
          const refreshDynamicEligibility = () => {
            let sharedSchools = null;
            const pickedNames = new Set();
            // When already at max, clicking a new card will auto-replace the oldest selected card;
            // evaluate sameSchool / distinctNames against the remaining cards that will stay selected.
            const rawIds = [...this.pickerSelected];
            const activeIds = (!prompt.eachArea && rawIds.length >= prompt.max) ? rawIds.slice(1) : rawIds;
            if (activeIds.length > 0) {
              const allAreaCards = areaTabs.flatMap((t) => t.cards || []);
              for (const id of activeIds) {
                const pickedCard = allAreaCards.find((x) => x.uniqueId === id);
                if (!pickedCard) continue;
                pickedNames.add(pickedCard.name);
                if (prompt.sameSchool) {
                  const scs = new Set(cardSchools(pickedCard));
                  sharedSchools = sharedSchools === null
                    ? scs
                    : new Set([...sharedSchools].filter((s) => scs.has(s)));
                }
              }
            }
            for (const { card: c, tile } of tileRefs) {
              const selected = this.pickerSelected.has(c.uniqueId);
              let ok = baseEligible.has(c.uniqueId);
              if (ok && sharedSchools && !selected) {
                ok = cardSchools(c).some((s) => sharedSchools.has(s));
              }
              if (ok && prompt.distinctNames && !selected && pickedNames.has(c.name)) {
                ok = false;
              }
              tile.classList.toggle('not-eligible', !ok);
              tile.classList.toggle('selected', selected);
              tile.dataset.canPick = ok ? '1' : '0';
            }
          };

          for (const c of tabCards) {
            const tile = document.createElement('div');
            tile.className = 'court-picker-card';
            const dispName = this.getDisplayName(c);
            tile.innerHTML = `
              <img src="${c.artwork}" alt="${this.escapeHtml(dispName)}">
              ${baseEligible.has(c.uniqueId) ? `<span class="court-picker-tag">${tagLabel}</span>` : ''}
              <div class="court-picker-name" title="${this.escapeHtml(dispName)}">${this.escapeHtml(dispName)}</div>
            `;
            tile.addEventListener('mouseenter', () => this.renderCardScout(c, 'preview'));
            if (!isInspectOnly) {
              tile.addEventListener('click', () => {
                if (tile.dataset.canPick !== '1' && !this.pickerSelected.has(c.uniqueId)) return;
                if (this.pickerSelected.has(c.uniqueId)) {
                  this.pickerSelected.delete(c.uniqueId);
                } else if (prompt.eachArea) {
                  const need = prompt.perArea || 2;
                  const tabIds = new Set(tabCards.map((x) => x.uniqueId));
                  const pickedInThisTab = [...this.pickerSelected].filter((id) => tabIds.has(id));
                  if (pickedInThisTab.length >= need) {
                    this.pickerSelected.delete(pickedInThisTab[0]);
                  }
                  this.pickerSelected.add(c.uniqueId);
                } else {
                  if (this.pickerSelected.size >= prompt.max) {
                    const oldest = this.pickerSelected.values().next().value;
                    if (oldest !== undefined) this.pickerSelected.delete(oldest);
                  }
                  this.pickerSelected.add(c.uniqueId);
                }
                refreshDynamicEligibility();
                syncConfirmForAreaTabs();
              });
            }
            tileRefs.push({ card: c, tile });
            grid.appendChild(tile);
          }

          refreshDynamicEligibility();
          syncConfirmForAreaTabs();
        };

        areaTabs.forEach((tab, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `court-area-tab zone-${tab.zone}` + (tab.hasValid ? '' : ' is-empty');
          btn.innerHTML = `<span class="tab-label">${this.escapeHtml(tab.label)}</span><span class="tab-count">${(tab.cards || []).length}</span>`;
          btn.addEventListener('click', () => {
            if (idx === activeIdx) return;
            this.playUiClick?.();
            renderAreaTab(idx, Boolean(prompt.sameArea));
          });
          tabBar.appendChild(btn);
        });

        renderAreaTab(activeIdx, true);
      } else if (candidates.length === 0) {
        grid.innerHTML = '<div class="room-list-empty">Khu vực hiện đang trống.</div>';
      } else {
        const orderTileMap = new Map();
        const tileMap = new Map();
        const refreshOrderBadges = () => {
          if (!isOrderBottom) return;
          const orderedIds = [...this.pickerSelected];
          for (const [uidKey, tileEl] of orderTileMap.entries()) {
            const pos = orderedIds.indexOf(uidKey);
            const tagEl = tileEl.querySelector('.court-picker-tag');
            if (pos >= 0) {
              tileEl.classList.add('selected');
              if (tagEl) tagEl.textContent = pos === 0 ? 'ĐÁY #1' : `ĐÁY #${pos + 1}`;
            } else {
              tileEl.classList.remove('selected');
              if (tagEl) tagEl.textContent = 'XẾP';
            }
          }
        };
        for (const c of candidates) {
          const isEligible = !eligibleSet || eligibleSet.has(c.uniqueId);
          const tile = document.createElement('div');
          tile.className = 'court-picker-card' + (!isEligible ? ' not-eligible' : '');
          const dispName = this.getDisplayName(c);
          tile.innerHTML = `
            <img src="${c.artwork}" alt="${this.escapeHtml(dispName)}">
            ${isEligible ? `<span class="court-picker-tag">${isOrderBottom ? 'XẾP' : tagLabel}</span>` : ''}
            <div class="court-picker-name" title="${this.escapeHtml(dispName)}">${this.escapeHtml(dispName)}</div>
          `;
          tileMap.set(c.uniqueId, tile);
          if (isOrderBottom) orderTileMap.set(c.uniqueId, tile);
          tile.addEventListener('mouseenter', () => this.renderCardScout(c, 'preview'));
          if (isEligible && !isInspectOnly) {
            tile.addEventListener('click', () => {
              if (this.pickerSelected.has(c.uniqueId)) {
                this.pickerSelected.delete(c.uniqueId);
                tile.classList.remove('selected');
              } else {
                if (this.pickerSelected.size >= prompt.max) {
                  if (isOrderBottom) return;
                  const oldest = this.pickerSelected.values().next().value;
                  if (oldest !== undefined) {
                    this.pickerSelected.delete(oldest);
                    tileMap.get(oldest)?.classList.remove('selected');
                  }
                }
                this.pickerSelected.add(c.uniqueId);
                tile.classList.add('selected');
                // For order_bottom: when only 1 card remains unselected, auto-assign it as the last slot
                if (isOrderBottom && this.pickerSelected.size === prompt.max - 1) {
                  const lastCard = candidates.find((x) => !this.pickerSelected.has(x.uniqueId));
                  if (lastCard) this.pickerSelected.add(lastCard.uniqueId);
                }
              }
              refreshOrderBadges();
              updatePickerState();
            });
          }
          grid.appendChild(tile);
        }
      }

      skipBtn.addEventListener('click', () => {
        if (isMulligan) {
          this.pickerSelected.clear();
          grid.querySelectorAll('.court-picker-card.selected').forEach((el) => el.classList.remove('selected'));
          updatePickerState();
        } else {
          this.dispatchAutoAction({ type: 'resolvePrompt', selectedIds: [] });
        }
      });
      confirmBtn.addEventListener('click', () => {
        const payload = { type: 'resolvePrompt', selectedIds: [...this.pickerSelected] };
        if (prompt.simultaneous) payload.player = prompt.player;
        this.dispatchAutoAction(payload);
      });

      bodyEl.appendChild(grid);
      footerEl.append(skipBtn, confirmBtn);
      updatePickerState();
      if (areaTabs && areaTabs.length > 1) {
        // Measure largest tab once and lock min-width / min-height so switching to smaller tabs never shrinks the dialog
        const origIdx = activeIdx;
        let maxW = 0;
        let maxH = 0;
        for (let i = 0; i < areaTabs.length; i++) {
          renderAreaTab(i, false);
          const rect = dialog.getBoundingClientRect();
          if (rect.width > maxW) maxW = rect.width;
          if (rect.height > maxH) maxH = rect.height;
        }
        renderAreaTab(origIdx, false);
        if (maxW > 0) dialog.style.minWidth = `${Math.ceil(maxW)}px`;
        if (maxH > 0) dialog.style.minHeight = `${Math.ceil(maxH)}px`;
      }
      this.applyCourtPeekState();
      return;
    }

    dialog.classList.remove('is-picker', 'is-stat-choice');
    dialog.style.minWidth = '';
    dialog.style.minHeight = '';
    footerEl.classList.add('hidden');

    if (prompt.kind === 'confirm') {
      titleEl.textContent = 'KÍCH HOẠT KỸ NĂNG';
      subEl.innerHTML = `<span class="sub-accent">${this.escapeHtml(prompt.cardName || '')}</span>`;

      if (prompt.text) {
        const desc = document.createElement('div');
        desc.className = 'court-dialog-desc';
        desc.innerHTML = this.formatSkillHtmlWithGlossary(prompt.text);
        bodyEl.appendChild(desc);
      }

      const grid = document.createElement('div');
      grid.className = 'tactical-grid';
      grid.appendChild(this.makeTacticalTile({
        label: prompt.confirmLabel || 'KÍCH HOẠT',
        hotkey: 1,
        variant: 'primary',
        onClick: () => this.dispatchAutoAction({ type: 'resolvePrompt', accepted: true }),
      }));
      grid.appendChild(this.makeTacticalTile({
        label: prompt.skipLabel || 'BỎ QUA',
        hotkey: 2,
        variant: 'secondary',
        onClick: () => this.dispatchAutoAction({ type: 'resolvePrompt', accepted: false }),
      }));
      bodyEl.appendChild(grid);
      this.applyCourtPeekState();
      return;
    }

    if (prompt.kind === 'choice') {
      const rType = prompt.onResolve?.type;
      titleEl.textContent = rType === 'opening_coin_toss'
        ? 'TUNG ĐỒNG XU'
        : rType === 'duo_name'
          ? 'CHỌN TÊN CẶP ĐÔI'
          : rType === 'choose_param'
            ? 'CHỌN CHỈ SỐ TĂNG'
            : rType === 'choose_branch'
              ? 'CHỌN HIỆU ỨNG'
              : 'CHỌN LỰA';
      subEl.innerHTML = rType === 'opening_coin_toss'
        ? `<span class="sub-accent">QUYẾT ĐỊNH QUYỀN GIAO BÓNG TRƯỚC</span>`
        : `<span class="sub-accent">${this.escapeHtml(prompt.cardName || '')}</span>`;

      if (prompt.text) {
        const desc = document.createElement('div');
        desc.className = 'court-dialog-desc';
        desc.innerHTML = this.formatSkillHtmlWithGlossary(prompt.text);
        bodyEl.appendChild(desc);
      }

      const opts = prompt.options || [];
      const isStatChoice = rType === 'choose_param';
      dialog.classList.toggle('is-stat-choice', isStatChoice);
      const grid = document.createElement('div');
      grid.className = 'tactical-grid' + (isStatChoice ? ' cols-stats-row' : (opts.length > 2 ? ' cols-multi' : ''));
      const isCoinChoice = rType === 'opening_coin_toss';

      // For choose_param: highlight ONLY the stat matching the target character's current court zone in orange; others stay dark (still clickable)
      let highlightStat = null;
      if (isStatChoice && this.state?.zones) {
        const targetUid = prompt.onResolve?.cardUniqueId;
        const pZones = this.state.zones[prompt.player] || {};
        const zoneToStat = {
          serve: 'serve',
          'block-left': 'block',
          'block-center': 'block',
          'block-right': 'block',
          receive: 'receive',
          set: 'toss',
          attack: 'attack',
        };
        if (targetUid) {
          for (const [zKey, zCard] of Object.entries(pZones)) {
            if (zCard && zCard.uniqueId === targetUid) {
              highlightStat = zoneToStat[zKey] || null;
              break;
            }
          }
        }
      }

      opts.forEach((opt, idx) => {
        const coinIcon = isCoinChoice
          ? (opt.id === 'tails' ? 'assets/items/coin-tails.webp' : 'assets/items/coin-heads.webp')
          : '';
        const coinCls = isCoinChoice
          ? (opt.id === 'tails' ? 'coin-tile is-tails' : 'coin-tile is-heads')
          : '';
        const tileVariant = isCoinChoice
          ? 'secondary'
          : isStatChoice
            ? (opt.id === highlightStat ? 'primary' : 'secondary')
            : 'primary';
        grid.appendChild(this.makeTacticalTile({
          label: opt.label,
          desc: isCoinChoice ? '' : (opt.desc || ''),
          normalDesc: Boolean(!isCoinChoice && opt.desc),
          hotkey: idx + 1,
          variant: tileVariant,
          iconSrc: coinIcon,
          extraClass: coinCls,
          disabled: Boolean(opt.disabled),
          onClick: () => this.dispatchAutoAction({ type: 'resolvePrompt', choice: opt.id }),
        }));
      });
      bodyEl.appendChild(grid);
      if (opts.length > 0 && opts.every((o) => o.disabled)) {
        footerEl.classList.remove('hidden');
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'tactical-footer-btn secondary tactical-confirm-btn';
        closeBtn.innerHTML = '<span>KHÔNG CÓ NHÁNH HỢP LỆ - ĐÓNG <em class="tactical-hotkey">1</em></span>';
        closeBtn.addEventListener('click', () => this.dispatchAutoAction({ type: 'resolvePrompt', choice: '__none__' }));
        footerEl.appendChild(closeBtn);
      }
      this.applyCourtPeekState();
    }
  }

  // =========================================================================
  // MINIMAL REFERENCE CARD PREVIEW
  // =========================================================================
  formatAffiliationVi(card) {
    const typeLabel = card.type === 'event' ? 'Sự kiện' : 'Nhân vật';
    const rawAff = (card.affiliation || card.school || '')
      .replace(/Junior High|Jr\.\s*High/gi, 'THCS')
      .replace(/1st[\s-]Year/gi, 'Năm 1')
      .replace(/2nd[\s-]Year/gi, 'Năm 2')
      .replace(/3rd[\s-]Year/gi, 'Năm 3')
      .replace(/\b1st\b/gi, 'Năm 1')
      .replace(/\b2nd\b/gi, 'Năm 2')
      .replace(/\b3rd\b/gi, 'Năm 3')
      .replace(/\s*[·・･|]\s*/g, ' | ');
    const posMap = {
      'Former Head Coach': 'Cựu HLV trưởng',
      'Head Coach': 'HLV trưởng',
      Coach: 'HLV',
      Manager: 'Quản lý',
      'Cheer Captain': 'Đội trưởng cổ vũ',
      'Cheer Section': 'Đội cổ vũ',
      'Cheering Squad': 'Đội cổ vũ',
      'Ball Boy': 'Nhặt bóng',
      'Ball Boy, WS': 'Nhặt bóng, WS',
    };
    const posVi = posMap[card.position] || card.position;
    return [typeLabel, rawAff, posVi].filter(Boolean).join(' | ');
  }

  renderCardScout(card, prefix = 'preview') {
    if (!card || card.hidden) return;
    if (prefix === 'preview') this.currentPreviewCard = card;
    if (prefix === 'db-preview') this.dbPreviewCard = card;

    const full = document.getElementById(`${prefix}-full-card`);
    const codeEl = document.getElementById(`${prefix}-code`);
    const nameEl = document.getElementById(`${prefix}-name`);
    const metaEl = document.getElementById(`${prefix}-meta`);
    const statsEl = document.getElementById(`${prefix}-stats`);
    const skillEl = document.getElementById(`${prefix}-skill-box`);

    const dispName = this.getDisplayName(card);
    if (full) full.innerHTML = `<img src="${card.artwork}" alt="${this.escapeHtml(dispName)}">`;
    if (codeEl) {
      const code = (card.cardNo || '').replace('-EN', '');
      codeEl.textContent = [code, card.rarity].filter(Boolean).join(' | ');
    }
    if (nameEl) {
      const baseDisp = card.nameVi || card.name;
      const eff = card.effectiveName && card.effectiveName !== card.name ? ` → ${card.effectiveName}` : '';
      nameEl.textContent = `${baseDisp}${eff}`;
    }
    if (metaEl) {
      const isEv = card.type === 'event';
      const typeLabel = isEv ? 'SỰ KIỆN' : 'NHÂN VẬT';
      const detail = this.formatAffiliationVi(card).replace(/^(?:Sự kiện|Nhân vật)\s*[·|]?\s*/i, '');
      metaEl.innerHTML = `<span class="preview-type-pill${isEv ? ' is-event' : ''}">${typeLabel}</span>${detail ? `<span class="preview-meta-text">${this.escapeHtml(detail)}</span>` : ''}`;
    }

    if (statsEl) {
      statsEl.classList.toggle('hidden', card.type === 'event');
      if (card.type !== 'event') {
        const getVal = (k) => this.state && this.engine
          ? this.engine.getCardStat(this.state, this.myPlayer, card, k)
          : (card[k] ?? 0);
        statsEl.innerHTML = [
          ['serve', 'GIAO'],
          ['block', 'CHẶN'],
          ['receive', 'ĐỠ'],
          ['toss', 'CHUYỀN'],
          ['attack', 'ĐẬP'],
        ].map(([k, label]) => {
          const isDash = Boolean(this.engine?.hasDashStat(card, k));
          const val = isDash ? '-' : getVal(k);
          return `<div class="preview-stat${isDash || Number(val) === 0 ? ' is-zero' : ''}" data-stat="${k}"><span>${label}</span><span class="stat-value" data-stat="${k}">${val}</span></div>`;
        }).join('');
      }
    }

    if (skillEl) {
      const displaySkill = card.skillVi || card.skill || '';
      skillEl.innerHTML = displaySkill ? this.formatSkillHtmlWithGlossary(displaySkill) : '';
      skillEl.classList.toggle('hidden', !displaySkill);
      skillEl.scrollTop = 0;
      const bodyEl = skillEl.closest('.preview-body');
      if (bodyEl) bodyEl.scrollTop = 0;
    }

    if (prefix === 'db-preview') {
      this.updateDeckBuilderCraftBar(card);
    }
  }

  formatSkillHtmlWithGlossary(text) {
    const raw = String(text || '').replace(/[\u2013\u2014\u2212]/g, '-');
    const kwDefs = [
      {
        re: /\[Chặn đứng\s*\(([^)]+)\)\]/gi,
        title: 'Chặn đứng (N)',
        desc: 'Cuối lượt này khi chặn bóng thành công, đặt điểm Tấn công trả về thành N (thay vì 0).',
      },
      {
        re: /\[(?:Chạm tay chặn|Chạm nhẹ)\s*\(([^)]+)\)\]/gi,
        title: 'Chạm tay chặn (N)',
        desc: 'Giảm -N điểm Tấn công của đối thủ, sau đó kết thúc ngay Pha Chặn bóng và bắt đầu Pha Rút bài của bạn.',
      },
      {
        re: /\[Đập hàng sau\s*\(([^)]+)\)\]/gi,
        title: 'Đập hàng sau (N)',
        desc: 'Đưa lá này vào Khu Đập bóng và đặt điểm Đập bóng của nó thành N.',
      },
      {
        re: /\[Chuyền đẹp A\s*\(([^)]+)\)\]/gi,
        title: 'Chuyền đẹp A (N)',
        desc: 'Đỡ bóng chuẩn xác: tăng +N điểm Tấn công cho pha Chuyền - Đập trong lượt này.',
      },
      {
        re: /\[Đánh chạm tay chắn\s*\(([^)]+)\)\]/gi,
        title: 'Đánh chạm tay chắn (N)',
        desc: 'Trong lượt tiếp theo của đối thủ, nếu đối thủ chọn Chặn bóng, tổng điểm Chặn của đối thủ bị giảm -N.',
      },
      {
        re: /\[Tấn công đồng loạt\s*<[^>]+>\s*\(([^)]+)\)\]/gi,
        title: 'Tấn công đồng loạt (N)',
        desc: 'Nhân vật Đập bóng vừa ra sân nhận thêm +N điểm Đập trong lượt này.',
      },
      {
        re: /\[Bỏ nhỏ\s*\(([^)]+)\)\]/gi,
        title: 'Bỏ nhỏ (N)',
        desc: 'Đặt điểm Tấn công của bạn thành N; đối thủ không thể chọn Chặn bóng cú đánh này (bắt buộc Đỡ).',
      },
      {
        re: /\[Chuyền hai bỏ nhỏ\s*\(([^)]+)\)\]/gi,
        title: 'Chuyền hai bỏ nhỏ (N)',
        desc: 'Kết thúc ngay Pha Chuyền bóng (bỏ qua Pha Đập) và tấn công sang sân đối thủ với điểm Tấn công bằng N.',
      },
      {
        re: /\[Đập chạm tay ra ngoài\s*\(([^)]+)\)\]/gi,
        title: 'Đập chạm tay ra ngoài (N)',
        desc: 'Trong lượt tiếp theo của đối thủ, nếu họ chọn Chặn bóng thì tổng điểm Chặn của họ bị giảm -N.',
      },
      {
        re: /\[Bước một chuẩn\s*\(([^)]+)\)\]/gi,
        title: 'Bước một chuẩn (N)',
        desc: 'Trong lượt này, điểm Tấn công của bạn nhận thêm +N.',
      },
    ];

    const phaseDefs = [
      { re: /\[Pha Giao bóng\]/gi, title: 'Pha Giao bóng', cls: 'sk-serve', desc: 'Dùng sau khi đã đặt nhân vật vào Khu Giao bóng (cùng thời điểm thẻ Sự kiện).' },
      { re: /\[Pha Chặn bóng\]/gi, title: 'Pha Chặn bóng', cls: 'sk-block', desc: 'Dùng sau khi đã đặt nhân vật vào Khu Chặn bóng (cùng thời điểm thẻ Sự kiện).' },
      { re: /\[Pha Đỡ bóng\]/gi, title: 'Pha Đỡ bóng', cls: 'sk-receive', desc: 'Dùng sau khi đã đặt nhân vật vào Khu Đỡ bóng (cùng thời điểm thẻ Sự kiện).' },
      { re: /\[Pha Chuyền bóng\]/gi, title: 'Pha Chuyền bóng', cls: 'sk-set', desc: 'Dùng sau khi đã đặt nhân vật vào Khu Chuyền bóng (cùng thời điểm thẻ Sự kiện).' },
      { re: /\[Pha Đập bóng\]/gi, title: 'Pha Đập bóng', cls: 'sk-attack', desc: 'Dùng sau khi đã đặt nhân vật vào Khu Đập bóng (cùng thời điểm thẻ Sự kiện).' },
      { re: /\[Pha Rút bài\]/gi, title: 'Pha Rút bài', cls: 'sk-draw', desc: 'Dùng ngay trong Pha Rút bài (trước khi bước sang Pha Đỡ bóng).' },
    ];

    const notes = [];
    const seen = new Set();
    for (const def of phaseDefs) {
      if (def.re.test(raw) && !seen.has(def.title)) {
        seen.add(def.title);
        notes.push({ title: def.title, cls: def.cls, desc: def.desc });
      }
      def.re.lastIndex = 0;
    }
    for (const def of kwDefs) {
      if (def.re.test(raw) && !seen.has(def.title)) {
        seen.add(def.title);
        notes.push({ title: def.title, desc: def.desc });
      }
      def.re.lastIndex = 0;
    }

    let safeHtml = this.escapeHtml(raw);

    // Single-pass token colorizer + specific card-name bolding:
    // - Specific quoted card names -> Bold white (.sk-card-name) (excluding positions S/MB/WS/Li & shout phrases)
    // - [Keyword (N)] -> Purple pill badge (.skill-kw-badge)
    // - N Ý chí -> Orange (.sk-guts)
    // - Draw / Serve / Receive / Set / Attack / Block / Drop -> high-contrast distinct zone colors on dark gray
    const nonCardQuotes = new Set(['S', 'MB', 'WS', 'Li', 'Tung cánh nào, Quạ con!', 'Tadashi!!']);
    const tokenRe = new RegExp(
      [
        '((?:\\u201c[^\\u201d]+\\u201d|&quot;[^&]+&quot;))',
        '(\\[(?:Chặn đứng|Chạm tay chặn|Chạm nhẹ|Đập hàng sau|Chuyền đẹp A|Đánh chạm tay chắn|Tấn công đồng loạt\\s*(?:&lt;[^&]+&gt;|<[^>]+>)|Bỏ nhỏ|Chuyền hai bỏ nhỏ|Đập chạm tay ra ngoài|Bước một chuẩn)\\s*\\([^)]+\\)\\])',
        '(\\d+\\s+(?:lá\\s+)?Ý chí)',
        '(Khu bỏ bài|Khu Bỏ bài|Khu Bài bỏ)',
        '(Pha Rút bài|\\[Rút bài\\]|[Rr]út(?:\\s+tối đa|\\s+thêm|\\s+lại)?\\s+\\d+\\s+lá)',
        '(Khu Giao bóng|Pha Giao bóng|\\[Giao\\]|[+-]\\d+\\s+điểm Giao|điểm Giao(?:\\s+gốc)?)',
        '(Khu Đỡ bóng|Pha Đỡ bóng|\\[Đỡ\\]|[+-]\\d+\\s+điểm Đỡ|điểm Đỡ(?:\\s+gốc)?)',
        '(Khu Chuyền bóng|Pha Chuyền bóng|\\[Chuyền\\]|[+-]\\d+\\s+điểm Chuyền|điểm Chuyền(?:\\s+gốc)?)',
        '(Khu Đập bóng|Pha Đập bóng|\\[Đập\\]|[+-]\\d+\\s+điểm Đập|điểm Đập(?:\\s+gốc)?)',
        '(Khu Chặn bóng|Pha Chặn bóng|\\[Chặn\\]|[+-]\\d+\\s+điểm Chặn|điểm Chặn(?:\\s+gốc)?|Chắn giữa|Chắn biên)',
      ].join('|'),
      'gi',
    );

    safeHtml = safeHtml.replace(tokenRe, (match, quoted, kw, guts, drop, draw, serve, receive, set, attack, block) => {
      if (quoted) {
        const inner = quoted.replace(/^\u201c|\u201d$|^&quot;|&quot;$/g, '').trim();
        if (nonCardQuotes.has(inner)) return match;
        return `<strong class="sk-card-name">${match}</strong>`;
      }
      if (kw) return `<span class="skill-kw-badge">${match}</span>`;
      if (guts) return `<span class="sk-guts">${match}</span>`;
      if (drop) return `<span class="sk-drop">${match}</span>`;
      if (draw) return `<span class="sk-draw">${match}</span>`;
      if (serve) return `<span class="sk-serve">${match}</span>`;
      if (receive) return `<span class="sk-receive">${match}</span>`;
      if (set) return `<span class="sk-set">${match}</span>`;
      if (attack) return `<span class="sk-attack">${match}</span>`;
      if (block) return `<span class="sk-block">${match}</span>`;
      return match;
    });

    if (notes.length === 0) return safeHtml;

    const notesHtml = notes
      .map((n) => `<div class="skill-kw-note"><strong${n.cls ? ` class="${n.cls}"` : ''}>[${this.escapeHtml(n.title)}]</strong>: ${this.escapeHtml(n.desc)}</div>`)
      .join('');
    return `${safeHtml}<hr class="skill-kw-divider"><div class="skill-kw-notes">${notesHtml}</div>`;
  }

  // =========================================================================
  // TCG SHOP, MINIMAL PACK / 10-PACK BOX OPENING & COLLECTION ECONOMY
  // =========================================================================
  updateCurrencyUI() {
    if (!this.shop) return;
    const coinsTxt = this.shop.getCoins().toLocaleString('vi-VN');
    const dustTxt = this.shop.getDust().toLocaleString('vi-VN');
    const prog = this.shop.getCollectionProgress();
    const progTxt = `${prog.ownedUnique} / ${prog.totalUnique}`;

    for (const id of ['menu-coins-badge', 'shop-coins-count', 'inv-coins-count']) {
      const el = document.getElementById(id);
      if (el) el.textContent = coinsTxt;
    }
    for (const id of ['menu-dust-badge', 'shop-dust-count', 'db-dust-count', 'inv-dust-count']) {
      const el = document.getElementById(id);
      if (el) el.textContent = dustTxt;
    }
    const dbCol = document.getElementById('db-collection-summary');
    if (dbCol) dbCol.textContent = `Sở hữu ${progTxt}`;
  }

  bindShopEvents() {
    document.getElementById('btn-close-shop')?.addEventListener('click', () => {
      this.clearPackFlipTimers();
      this.closeRareSpotlight();
      this.closeShopCardZoom();
      document.getElementById('shop-modal')?.classList.remove('show');
    });
    document.getElementById('btn-pack-back-shop')?.addEventListener('click', () => {
      if (this.activePackSession?.fromInventory) {
        this.clearPackFlipTimers();
        this.closeRareSpotlight();
        this.closeShopCardZoom();
        this.activePackSession = null;
        document.getElementById('shop-modal')?.classList.remove('show');
        this.openInventoryModal();
        return;
      }
      this.showShopShelfView();
    });
    document.getElementById('btn-pack-skip')?.addEventListener('click', () => this.handlePackSkip());
    document.getElementById('btn-pack-next-pack')?.addEventListener('click', () => this.advanceBoxPack());
    document.getElementById('btn-pack-buy-again')?.addEventListener('click', () => {
      if (!this.activePackSession) return;
      if (this.activePackSession.fromInventory) {
        const itemId = this.activePackSession.inventoryItemId;
        if (itemId && (this.inventory[itemId] || 0) >= 1) {
          this.openInventoryItem(itemId, 1);
        }
        return;
      }
      const { product, isBox } = this.activePackSession;
      this.startPurchaseAndOpen(product.id, isBox);
    });
    document.getElementById('btn-close-shop-zoom')?.addEventListener('click', () => this.closeShopCardZoom());
    document.getElementById('shop-card-zoom')?.addEventListener('click', (e) => {
      if (e.target.id === 'shop-card-zoom') this.closeShopCardZoom();
    });
    document.getElementById('pack-rare-spotlight')?.addEventListener('click', () => this.closeRareSpotlight());

    // 1) Press-anywhere & slice-across-seam foil tear (hold outside pack, cuts progressively along tear line!)
    const openingView = document.getElementById('shop-opening-view');
    if (openingView) {
      openingView.addEventListener('pointerdown', (e) => {
        if ((e.pointerType !== 'touch' && e.button !== 0) || !this.activePackSession || this.activePackSession.ripped) return;
        const ripStage = document.getElementById('pack-rip-stage');
        if (!ripStage || ripStage.classList.contains('hidden')) return;
        if (e.target.closest('button')) return;
        e.preventDefault();
        try { openingView.setPointerCapture?.(e.pointerId); } catch {}
        const sess = this.activePackSession;
        if (typeof sess.tearPct !== 'number') sess.tearPct = 0;
        if (typeof sess.tearDir !== 'number') sess.tearDir = 0;
        this.packTearDrag = {
          startedOnPack: Boolean(e.target.closest('#pack-foil-wrap')),
          lastX: e.clientX,
          lastY: e.clientY,
          totalDist: 0,
          touchedSeam: false,
        };
        this.updatePackTearProgress(e.clientX, e.clientY, e.clientX, e.clientY);
      });
    }

    // 2) Window-level press-and-drag sweep to flip reveal cards cleanly!
    const revealCards = document.getElementById('pack-reveal-cards');
    if (revealCards) {
      revealCards.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !this.activePackSession || this.activePackSession.showingSummary) return;
        const cardEl = e.target.closest('.reveal-card');
        if (cardEl && !cardEl.classList.contains('is-flipped')) {
          e.preventDefault();
        }
        this.packSweepActive = true;
        this.packSweepMoved = false;
        this.packSweepStart = { x: e.clientX, y: e.clientY };
        this.sweepFlipAtPoint(e.clientX, e.clientY);
      });
    }

    window.addEventListener('pointermove', (e) => {
      // Handle progressive foil tear strictly along the horizontal tear seam
      if (this.packTearDrag && this.activePackSession && !this.activePackSession.ripped) {
        const d = this.packTearDrag;
        const prevX = d.lastX;
        const prevY = d.lastY;
        d.totalDist += Math.hypot(e.clientX - prevX, e.clientY - prevY);
        d.lastX = e.clientX;
        d.lastY = e.clientY;
        this.updatePackTearProgress(prevX, prevY, e.clientX, e.clientY);
        return;
      }

      // Handle press-and-sweep flipping across cards in reveal stage
      if (this.packSweepActive && this.activePackSession && !this.activePackSession.showingSummary) {
        if (this.packSweepStart && Math.hypot(e.clientX - this.packSweepStart.x, e.clientY - this.packSweepStart.y) > 8) {
          this.packSweepMoved = true;
        }
        this.sweepFlipAtPoint(e.clientX, e.clientY);
      }
    });

    const endPackGestures = () => {
      if (this.packTearDrag) {
        const d = this.packTearDrag;
        this.packTearDrag = null;
        document.getElementById('pack-foil-wrap')?.classList.remove('is-tearing');
        // Quick tap directly on pack without dragging still opens cleanly when untouched
        if (d.startedOnPack && !d.touchedSeam && d.totalDist < 8 && this.activePackSession && !this.activePackSession.ripped && !(this.activePackSession.tearPct > 0)) {
          this.triggerPackRip();
        }
      }
      if (this.packSweepActive) {
        this.packSweepActive = false;
        this.packSweepStart = null;
      }
    };
    window.addEventListener('pointerup', endPackGestures);
    window.addEventListener('pointercancel', endPackGestures);
  }

  applyPackTearVisual(pct, dir) {
    const fill = document.getElementById('pack-tear-fill');
    const sliceTop = document.getElementById('pack-foil-slice-top');
    const fromRight = dir === -1;
    if (fill) {
      fill.classList.toggle('from-right', fromRight);
      fill.style.width = `${pct.toFixed(1)}%`;
      fill.classList.toggle('is-active', pct > 0.5 && pct < 100);
    }
    if (sliceTop) {
      if (pct <= 0.5) {
        sliceTop.style.transformOrigin = '';
        sliceTop.style.transform = '';
      } else {
        // Pivot on the uncut edge so the cut side physically peels open up to the cursor!
        sliceTop.style.transformOrigin = fromRight ? '0% 11.5%' : '100% 11.5%';
        const angle = (fromRight ? -1 : 1) * (pct * 0.14);
        const liftY = -(pct * 0.07);
        const shiftX = (fromRight ? -1 : 1) * (pct * 0.08);
        sliceTop.style.transform = `translate(${shiftX.toFixed(1)}px, ${liftY.toFixed(1)}px) rotate(${angle.toFixed(2)}deg)`;
      }
    }
  }

  updatePackTearProgress(prevX, prevY, curX, curY) {
    const sess = this.activePackSession;
    const d = this.packTearDrag;
    if (!sess || sess.ripped || !d) return;
    const seam = document.getElementById('pack-foil-seam');
    const wrap = document.getElementById('pack-foil-wrap');
    if (!seam || !wrap) return;

    const r = seam.getBoundingClientRect();
    if (r.width < 10) return;

    const midY = (r.top + r.bottom) * 0.5;
    const yTol = 32; // Straight horizontal tear corridor around the seam
    const segMinX = Math.min(prevX, curX);
    const segMaxX = Math.max(prevX, curX);

    // Must stay along the straight horizontal tear line corridor (dragging elsewhere does NOT cut!)
    const hitsBandY = Math.abs(curY - midY) <= yTol;
    const hitsBandX = segMaxX >= r.left && segMinX <= r.right;
    if (!hitsBandY || !hitsBandX) return;

    d.touchedSeam = true;
    wrap.classList.add('is-tearing');

    // Lock tear direction on first entry into the seam (left->right or right->left)
    if (!sess.tearDir) {
      const dx = curX - prevX;
      if (Math.abs(dx) > 0.5) {
        sess.tearDir = dx > 0 ? 1 : -1;
      } else {
        const rel = (curX - r.left) / r.width;
        sess.tearDir = rel > 0.5 ? -1 : 1;
      }
    }

    // Compute exact cursor reach along the seam from the active cut edge
    const rawPct = sess.tearDir === 1
      ? ((curX - r.left) / r.width) * 100
      : ((r.right - curX) / r.width) * 100;
    const clampedPct = Math.max(0, Math.min(100, rawPct));

    // Progressive physical cut: advances monotonically up to cursor reach
    if (clampedPct > (sess.tearPct || 0)) {
      sess.tearPct = clampedPct;
      this.applyPackTearVisual(sess.tearPct, sess.tearDir);
    }

    if (sess.tearPct >= 95) {
      this.packTearDrag = null;
      wrap.classList.remove('is-tearing');
      this.triggerPackRip(sess.tearDir);
    }
  }

  sweepFlipAtPoint(clientX, clientY) {
    const sess = this.activePackSession;
    if (!sess || sess.showingSummary) return;
    const under = document.elementFromPoint(clientX, clientY);
    const cardEl = under?.closest('#pack-reveal-cards .reveal-card');
    if (!cardEl) return;
    const idx = Number(cardEl.dataset.idx);
    if (!Number.isInteger(idx)) return;
    const curPack = this.getCurrentPackCards();
    const item = curPack[idx];
    if (!item || sess.flippedSet.has(idx)) return;
    this.flipSinglePackCard(cardEl, item, idx, curPack.length);
  }

  getCurrentPackCards() {
    const sess = this.activePackSession;
    if (!sess) return [];
    if (Array.isArray(sess.packs) && sess.packs[sess.currentPackIdx]) {
      return sess.packs[sess.currentPackIdx];
    }
    return sess.results || [];
  }

  updateCheckInBadge() {
    const dot = document.getElementById('checkin-notify-dot');
    if (!dot || !this.shop) return;
    const st = this.shop.getDailyCheckInState();
    const dq = this.dailyQuests;
    const hasQuestClaim = Boolean(dq && (dq.packReady || (dq.items || []).some((it) => it.done && !it.claimed)));
    const hasCampaignClaim = Boolean(this.campaignEvent && (this.campaignEvent.claimableCount || 0) > 0);
    dot.classList.toggle('hidden', !st.canClaim && !hasQuestClaim && !hasCampaignClaim);
  }

  switchEventTab(tab = 'checkin') {
    this.activeEventTab = (tab === 'quests' || tab === 'campaign') ? tab : 'checkin';
    document.querySelectorAll('.event-banner-tab[data-event-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.eventTab === this.activeEventTab);
    });
    document.getElementById('event-panel-checkin')?.classList.toggle('hidden', this.activeEventTab !== 'checkin');
    document.getElementById('event-panel-quests')?.classList.toggle('hidden', this.activeEventTab !== 'quests');
    document.getElementById('event-panel-campaign')?.classList.toggle('hidden', this.activeEventTab !== 'campaign');
    // Dedicated event currency pill is ONLY visible when the Crow Wings campaign panel is active
    document.getElementById('event-campaign-currency-pill')?.classList.toggle('hidden', this.activeEventTab !== 'campaign');

    if (this.activeEventTab === 'quests') this.renderDailyQuestsPanel();
    else if (this.activeEventTab === 'campaign') this.renderCampaignEventPanel();
    else this.renderCheckInModal();
  }

  switchCampaignSubTab(subtab = 'quests') {
    this.activeCampaignSubTab = subtab === 'shop' ? 'shop' : 'quests';
    const folder = document.getElementById('campaign-folder');
    if (folder) {
      folder.classList.toggle('is-tab-left', this.activeCampaignSubTab === 'quests');
      folder.classList.toggle('is-tab-right', this.activeCampaignSubTab === 'shop');
    }
    document.querySelectorAll('.cf-tab[data-campaign-subtab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.campaignSubtab === this.activeCampaignSubTab);
    });
    document.getElementById('campaign-subview-quests')?.classList.toggle('hidden', this.activeCampaignSubTab !== 'quests');
    document.getElementById('campaign-subview-shop')?.classList.toggle('hidden', this.activeCampaignSubTab !== 'shop');
  }

  openCheckInModal(defaultTab = null) {
    if (!this.shop) return;
    if (defaultTab) this.activeEventTab = defaultTab;
    this.renderCheckInModal();
    this.renderDailyQuestsPanel();
    this.renderCampaignEventPanel();
    this.switchEventTab(this.activeEventTab);
    document.getElementById('checkin-modal')?.classList.add('show');
  }

  renderCampaignEventPanel() {
    const camp = this.campaignEvent || {
      name: 'ĐÔI CÁNH QUẠ',
      currencyName: 'LÔNG QUẠ',
      tokens: 0,
      completedCount: 0,
      totalQuests: 6,
      claimableCount: 0,
      quests: [
        { id: 'cw_matches_3', title: 'Đấu 3 trận bất kỳ', target: 3, progress: 0, rewardTokens: 80, done: false, claimed: false },
        { id: 'cw_wins_3', title: 'Chiến thắng 3 trận đấu', target: 3, progress: 0, rewardTokens: 120, done: false, claimed: false },
        { id: 'cw_events_10', title: 'Chơi 10 lá Sự kiện', target: 10, progress: 0, rewardTokens: 120, done: false, claimed: false },
        { id: 'cw_skills_15', title: 'Kích kỹ năng nhân vật 15 lần', target: 15, progress: 0, rewardTokens: 150, done: false, claimed: false },
        { id: 'cw_atk6_8', title: 'Đập bóng đạt 6+ điểm (8 lần)', target: 8, progress: 0, rewardTokens: 180, done: false, claimed: false },
        { id: 'cw_block_5', title: 'Chặn bóng thành công 5 lần', target: 5, progress: 0, rewardTokens: 220, done: false, claimed: false },
      ],
      shop: [
        { id: 'cw_sr_chest', itemId: 'SR_CHEST', qty: 1, price: 350, limit: 1, bought: 0, remaining: 1, title: 'Rương Thẻ SR+', tag: 'GIỚI HẠN' },
        { id: 'cw_pack_p04', itemId: 'HV-P04', qty: 1, price: 120, limit: 3, bought: 0, remaining: 3, title: 'Pack Set 4 (HV-P04)', tag: 'GÓI THẺ' },
        { id: 'cw_pack_p03', itemId: 'HV-P03', qty: 1, price: 120, limit: 3, bought: 0, remaining: 3, title: 'Pack Set 3 (HV-P03)', tag: 'GÓI THẺ' },
        { id: 'cw_pack_pr', itemId: 'HV-PR-EN', qty: 1, price: 160, limit: 2, bought: 0, remaining: 2, title: 'Promo Pack (HV-PR)', tag: 'HIẾM' },
        { id: 'cw_coin_bag', itemId: 'COIN_BAG_400', qty: 1, price: 100, limit: 3, bought: 0, remaining: 3, title: '400 Coin', tag: 'TÀI NGUYÊN' },
        { id: 'cw_dust_bag', itemId: 'DUST_BAG_200', qty: 1, price: 110, limit: 3, bought: 0, remaining: 3, title: '200 Bụi', tag: 'TÀI NGUYÊN' },
      ],
    };

    const tokEl = document.getElementById('event-campaign-tokens');
    if (tokEl) tokEl.textContent = (camp.tokens || 0).toLocaleString('vi-VN');
    const progBanner = document.getElementById('event-banner-campaign-prog');
    if (progBanner) progBanner.textContent = `${camp.completedCount || 0} / ${camp.totalQuests || 6} HOÀN THÀNH`;
    const qDot = document.getElementById('cf-quests-dot');
    if (qDot) qDot.classList.toggle('hidden', (camp.claimableCount || 0) <= 0);

    const featherSvg = '<svg class="event-feather-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5c-5.8.6-10.7 3.7-13.9 8.7l-2.6 4.1 1.4 1.4 3.4-2.1c4.5-1.1 8.4-4.1 10.6-8.4l-5.7 5.7-.9-.9 6.6-6.6c.5-.6.9-1.2 1.1-1.9z" fill="currentColor"/></svg>';

    // Sub-tab 1: Campaign Quests
    const qList = document.getElementById('campaign-quest-list');
    if (qList) {
      qList.innerHTML = '';
      for (const q of camp.quests || []) {
        const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0;
        const isReady = q.done && !q.claimed;
        const row = document.createElement('div');
        row.className = `campaign-quest-row${isReady ? ' is-ready' : ''}${q.claimed ? ' is-claimed' : ''}`;
        let rightHtml = '';
        if (q.claimed) {
          rightHtml = '<span class="checkin-state-badge is-claimed-pill">ĐÃ NHẬN</span>';
        } else if (isReady) {
          rightHtml = `<button type="button" class="btn btn-primary daily-quest-claim-btn">NHẬN +${q.rewardTokens}</button>`;
        } else {
          rightHtml = `<div class="campaign-token-reward">${featherSvg}<span>+${q.rewardTokens}</span></div>`;
        }
        row.innerHTML = `
          <div class="campaign-quest-info">
            <div class="campaign-quest-title">${this.escapeHtml(q.title)}</div>
            <div class="daily-quest-bar-wrap">
              <div class="daily-quest-bar-track"><div class="daily-quest-bar-fill" style="width:${pct}%"></div></div>
              <span class="daily-quest-bar-num">${q.progress} / ${q.target}</span>
            </div>
          </div>
          <div class="campaign-quest-right">${rightHtml}</div>
        `;
        if (isReady) {
          row.querySelector('.daily-quest-claim-btn')?.addEventListener('click', () => this.handleClaimCampaignQuest(q.id));
        }
        qList.appendChild(row);
      }
    }

    // Sub-tab 2: Campaign Exchange Shop
    const shopGrid = document.getElementById('campaign-shop-grid');
    if (shopGrid) {
      shopGrid.innerHTML = '';
      for (const it of camp.shop || []) {
        const soldOut = it.remaining <= 0;
        const canAfford = (camp.tokens || 0) >= it.price && !soldOut;
        const meta = this.getInventoryItemMeta(it.itemId);
        let artHtml = '';
        if (meta?.image) {
          artHtml = `<img src="${meta.image}" class="${meta.isItemIcon ? 'is-item-icon' : ''}" alt="${this.escapeHtml(it.title)}" draggable="false">`;
        } else {
          const specCls = it.itemId === 'SR_CHEST' ? 'is-sr' : (it.itemId === 'DUST_BAG_200' ? 'is-dust' : '');
          artHtml = `<span class="campaign-shop-special ${specCls}">${this.escapeHtml(meta?.badge || 'ITEM')}</span>`;
        }
        const card = document.createElement('div');
        card.className = `campaign-shop-card${soldOut ? ' is-sold-out' : ''}`;
        card.innerHTML = `
          <div class="campaign-shop-head">
            <span class="campaign-shop-tag">${this.escapeHtml(it.tag || 'SỰ KIỆN')}</span>
            <span class="campaign-shop-limit">Còn ${it.remaining}/${it.limit}</span>
          </div>
          <div class="campaign-shop-art">${artHtml}</div>
          <div class="campaign-shop-name" title="${this.escapeHtml(it.title)}">${this.escapeHtml(it.title)}</div>
          <button type="button" class="btn ${canAfford ? 'btn-primary' : 'btn-secondary'} campaign-shop-buy-btn" ${soldOut ? 'disabled' : ''}>
            ${soldOut ? 'HẾT LƯỢT' : `${featherSvg}<span>${it.price} ĐỔI</span>`}
          </button>
        `;
        if (!soldOut) {
          card.querySelector('.campaign-shop-buy-btn')?.addEventListener('click', () => this.handleBuyCampaignShopItem(it.id));
        }
        shopGrid.appendChild(card);
      }
    }
    this.switchCampaignSubTab(this.activeCampaignSubTab);

    // Reroll Quests & Reset Shop buttons (2 resets each per account)
    const maxR = Number(camp.maxResets) || 2;
    const qLeft = camp.questResetsLeft ?? maxR;
    const sLeft = camp.shopResetsLeft ?? maxR;
    const canRQ = Boolean(camp.canResetQuests);
    const canRS = Boolean(camp.canResetShop);

    const qMeta = document.getElementById('campaign-quest-reset-meta');
    const qBtn = document.getElementById('btn-campaign-reset-quests');
    if (qMeta) qMeta.textContent = `Lượt Reroll: ${qLeft} / ${maxR}`;
    if (qBtn) {
      qBtn.disabled = !canRQ;
      qBtn.classList.toggle('is-ready', canRQ);
      qBtn.textContent = qLeft <= 0 ? 'ĐÃ HẾT LƯỢT REROLL' : 'REROLL NHIỆM VỤ';
    }

    const sMeta = document.getElementById('campaign-shop-reset-meta');
    const sBtn = document.getElementById('btn-campaign-reset-shop');
    if (sMeta) sMeta.textContent = `Lượt Reset Shop: ${sLeft} / ${maxR}`;
    if (sBtn) {
      sBtn.disabled = !canRS;
      sBtn.classList.toggle('is-ready', canRS);
      sBtn.textContent = sLeft <= 0 ? 'ĐÃ HẾT LƯỢT RESET' : 'RESET CỬA HÀNG';
    }

    this.updateCheckInBadge();
  }

  async handleResetCampaignQuests() {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/event/reset-quests', 'POST', {});
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Chưa thể Reroll nhiệm vụ.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCardFlip(2);
    this.renderCampaignEventPanel();
    this.toast(`Đã Reroll toàn bộ nhiệm vụ sự kiện (còn ${res.questResetsLeft ?? 0} lượt)!`);
  }

  async handleResetCampaignShop() {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/event/reset-shop', 'POST', {});
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Chưa thể Reset cửa hàng sự kiện.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCardFlip(2);
    this.renderCampaignEventPanel();
    this.toast(`Đã làm mới Cửa hàng Sự kiện (còn ${res.shopResetsLeft ?? 0} lượt)!`);
  }

  async handleClaimCampaignQuest(questId) {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/event/claim-quest', 'POST', { questId });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Không thể nhận thưởng nhiệm vụ sự kiện.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCraftDust();
    this.renderCampaignEventPanel();
    this.toast(`Đã nhận +${res.tokensGained || 0} Lông Quạ!`);
  }

  async handleBuyCampaignShopItem(shopItemId) {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/event/buy', 'POST', { shopItemId });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Không đủ Lông Quạ để đổi.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCardFlip(2);
    this.renderCampaignEventPanel();
    const title = res.addedToInventory?.title || res.addedToInventory?.itemId || 'vật phẩm';
    this.toast(`Đã đổi ${title} - cất vào Túi đồ!`);
  }

  renderDailyQuestsPanel() {
    const listEl = document.getElementById('daily-quest-list');
    const progBanner = document.getElementById('event-banner-quests-prog');
    const packBtn = document.getElementById('btn-claim-mystery-pack');
    const packImg = document.getElementById('mystery-pack-img');
    const curtain = document.getElementById('mystery-pack-curtain');
    const qMark = document.getElementById('mystery-pack-q');
    const ctaEl = document.getElementById('mystery-pack-cta');
    if (!listEl) return;

    const dq = this.dailyQuests || {
      mysteryPackId: 'HV-P01-EN',
      completedCount: 0,
      packReady: false,
      packClaimed: false,
      items: [
        { id: 'q_easy', tier: 'easy', tierLabel: 'DỄ', title: 'Chơi 1 trận bất kỳ', target: 1, progress: 0, coins: 50, dust: 0, done: false, claimed: false },
        { id: 'q_med_events', tier: 'medium', tierLabel: 'VỪA', title: 'Dùng 3 lá Sự kiện', target: 3, progress: 0, coins: 100, dust: 0, done: false, claimed: false },
        { id: 'q_hard_atk8', tier: 'hard', tierLabel: 'KHÓ', title: 'Tung cú Đập đạt 8+ điểm', target: 1, progress: 0, coins: 0, dust: 120, done: false, claimed: false },
      ],
    };

    if (progBanner) progBanner.textContent = `${dq.completedCount || 0} / 3 HOÀN THÀNH`;
    const dqHeaderProg = document.getElementById('dq-header-prog');
    if (dqHeaderProg) {
      dqHeaderProg.textContent = `${dq.completedCount || 0} / 3 HOÀN THÀNH`;
      dqHeaderProg.classList.toggle('is-done', (dq.completedCount || 0) >= 3);
    }

    listEl.innerHTML = '';
    for (const it of dq.items || []) {
      const pct = it.target > 0 ? Math.min(100, Math.round((it.progress / it.target) * 100)) : 0;
      const isReady = it.done && !it.claimed;
      const row = document.createElement('div');
      row.className = `daily-quest-row${isReady ? ' is-ready' : ''}${it.claimed ? ' is-claimed' : ''}`;
      const tierClass = it.tier === 'hard' ? 'is-hard' : (it.tier === 'medium' ? 'is-medium' : 'is-easy');
      const tierLabel = it.tierLabel || (it.tier === 'hard' ? 'KHÓ' : (it.tier === 'medium' ? 'VỪA' : 'DỄ'));
      const rewardVal = it.coins > 0 ? `+${it.coins}` : `+${it.dust}`;
      const rewardUnit = it.coins > 0 ? 'VB COIN' : 'BỤI';
      const rewardCls = it.coins > 0 ? 'is-coin' : 'is-dust';

      let rightActionHtml = '';
      if (it.claimed) {
        rightActionHtml = '<span class="checkin-state-badge is-claimed-pill">ĐÃ NHẬN</span>';
      } else if (isReady) {
        rightActionHtml = '<button type="button" class="btn btn-primary daily-quest-claim-btn">NHẬN</button>';
      } else {
        rightActionHtml = `
          <div class="daily-quest-prize ${rewardCls}">
            <strong>${rewardVal}</strong>
            <span>${rewardUnit}</span>
          </div>
        `;
      }

      row.innerHTML = `
        <div class="daily-quest-info">
          <div class="daily-quest-head">
            <span class="daily-quest-tier ${tierClass}">${tierLabel}</span>
            <span class="daily-quest-title">${this.escapeHtml(it.title)}</span>
          </div>
          <div class="daily-quest-bar-wrap">
            <div class="daily-quest-bar-track"><div class="daily-quest-bar-fill" style="width:${pct}%"></div></div>
            <span class="daily-quest-bar-num">${it.progress} / ${it.target}</span>
          </div>
        </div>
        <div class="daily-quest-right">${rightActionHtml}</div>
      `;
      if (isReady) {
        row.querySelector('.daily-quest-claim-btn')?.addEventListener('click', () => this.handleClaimDailyQuest(it.id));
      }
      listEl.appendChild(row);
    }

    // Light up connector branches for each completed quest
    const connEl = document.getElementById('daily-quest-connector');
    if (connEl) {
      const items = dq.items || [];
      connEl.classList.toggle('is-all-lit', (dq.completedCount || 0) >= 3);
      connEl.querySelectorAll('.dq-conn-branch').forEach((line) => {
        const idx = Number(line.dataset.branch);
        line.classList.toggle('is-lit', Boolean(items[idx]?.done));
      });
    }

    // Mystery Pack 0/3 -> 1/3 -> 2/3 -> 3/3 reveal!
    const packMeta = SHOP_CATALOG.find((p) => p.id === dq.mysteryPackId) || SHOP_CATALOG[0];
    if (packImg && packMeta) {
      packImg.src = packMeta.packImage || this.shop?.getProductCoverArtwork(packMeta) || 'assets/packs/pack-HV-P01.webp';
    }
    const doneCnt = Math.max(0, Math.min(3, Number(dq.completedCount) || 0));
    const curtainPct = doneCnt >= 3 ? 0 : Math.round(((3 - doneCnt) / 3) * 100);
    if (curtain) {
      curtain.style.height = `${curtainPct}%`;
      curtain.classList.toggle('is-full-hidden', doneCnt === 0);
      curtain.classList.toggle('is-revealed', doneCnt >= 3);
    }
    if (qMark) qMark.classList.toggle('hidden', doneCnt >= 3);
    if (packBtn) {
      packBtn.disabled = !dq.packReady;
      packBtn.classList.toggle('is-ready', Boolean(dq.packReady));
      packBtn.classList.toggle('is-claimed', Boolean(dq.packClaimed));
    }
    if (ctaEl) {
      ctaEl.classList.remove('hidden', 'is-ready', 'is-claimed');
      if (dq.packClaimed) {
        ctaEl.textContent = '✓ ĐÃ MỞ HÔM NAY';
        ctaEl.classList.add('is-claimed');
      } else if (dq.packReady) {
        ctaEl.textContent = 'NHẤN ĐỂ MỞ';
        ctaEl.classList.add('is-ready');
      } else {
        ctaEl.textContent = `HOÀN THÀNH ${doneCnt} / 3`;
      }
    }
    this.updateCheckInBadge();
  }

  // =========================================================================
  // PROMO CODES & MAILBOX (THÔNG BÁO)
  // =========================================================================
  updateBellBadge() {
    const dot = document.getElementById('bell-notify-dot');
    const unclaimed = (this.mailbox || []).filter((m) => !m.claimed).length;
    if (dot) dot.classList.toggle('hidden', unclaimed <= 0);
  }

  async handleRedeemPromoCode() {
    const input = document.getElementById('settings-promo-code-input');
    const btn = document.getElementById('btn-redeem-promo-code');
    const code = (input?.value || '').trim().toUpperCase();
    if (!code) return this.toast('Vui lòng nhập mã Promo Code.', true);
    if (btn) btn.disabled = true;
    const res = await this.apiCall('/api/account/promo/redeem', 'POST', { code });
    if (btn) btn.disabled = false;
    if (!res.ok) return this.toast(res.error || 'Không thể nhận mã Promo Code.', true);
    if (input) input.value = '';
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCardFlip(2);
    this.toast('Đã gửi quà Promo Code vào mục Thông báo (🔔)!');
  }

  renderNotificationsModal() {
    const listEl = document.getElementById('notif-list');
    if (!listEl) return;
    const mails = this.mailbox || [];
    if (mails.length === 0) {
      listEl.innerHTML = '<div class="room-list-empty">Chưa có thông báo mới.</div>';
      return;
    }
    listEl.innerHTML = '';
    for (const m of mails) {
      const card = document.createElement('div');
      card.className = `notif-mail-card ${m.claimed ? 'is-claimed' : 'is-unread'}`;
      const rw = m.rewards || {};
      const chips = [];
      if ((Number(rw.coins) || 0) > 0) chips.push(`<span class="notif-reward-chip is-coin">+${Number(rw.coins).toLocaleString('vi-VN')} VB COIN</span>`);
      if ((Number(rw.dust) || 0) > 0) chips.push(`<span class="notif-reward-chip is-dust">+${Number(rw.dust).toLocaleString('vi-VN')} BỤI</span>`);
      for (const it of rw.items || []) {
        const meta = this.getInventoryItemMeta(it.itemId);
        chips.push(`<span class="notif-reward-chip is-item">×${it.qty || 1} ${this.escapeHtml(meta?.title || it.itemId)}</span>`);
      }
      card.innerHTML = `
        <div class="notif-mail-body">
          <div class="notif-mail-head">
            ${m.code ? `<span class="notif-mail-code">${this.escapeHtml(m.code)}</span>` : ''}
            <span class="notif-mail-title">${this.escapeHtml(m.title || 'Thông báo')}</span>
          </div>
          ${m.body ? `<div class="notif-mail-desc">${this.escapeHtml(m.body)}</div>` : ''}
          ${chips.length > 0 ? `<div class="notif-mail-rewards">${chips.join('')}</div>` : ''}
        </div>
        <div class="notif-mail-actions">
          ${m.claimed
            ? '<span class="checkin-state-badge is-claimed-pill">✓ ĐÃ NHẬN</span>'
            : '<button type="button" class="btn btn-primary btn-sm notif-claim-btn">NHẬN</button>'}
        </div>
      `;
      if (!m.claimed) {
        card.querySelector('.notif-claim-btn')?.addEventListener('click', () => this.handleClaimMail(m.id));
      }
      listEl.appendChild(card);
    }
  }

  async handleClaimMail(mailId) {
    if (this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/mail/claim', 'POST', { mailId });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Không thể nhận quà.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCraftDust();
    this.renderNotificationsModal();
    this.toast('Đã nhận quà thành công (vật phẩm đã cất vào Túi đồ)!');
  }

  async handleClaimDailyQuest(questId) {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/daily-quest/claim', 'POST', { questId });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Không thể nhận thưởng nhiệm vụ.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCraftDust();
    this.renderDailyQuestsPanel();
    const r = res.reward || {};
    const msg = r.coins > 0 ? `+${r.coins} VB Coin` : `+${r.dust} Bụi`;
    this.toast(`Hoàn thành nhiệm vụ: ${msg}!`);
  }

  async handleClaimDailyMysteryPack() {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/daily-quest/claim-pack', 'POST', {});
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Chưa thể mở Pack Bí Ẩn.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCardFlip(3);
    this.renderDailyQuestsPanel();
    if (res.addedToInventory) {
      const prod = SHOP_CATALOG.find((p) => p.id === res.addedToInventory.itemId);
      this.toast(`Đã nhận +1 ${prod?.title || res.addedToInventory.itemId} vào Túi đồ!`);
    } else if (res.packResult) {
      const hydrated = this.shop.hydrateServerPackResult(res.packResult, 0, false);
      if (hydrated) {
        document.getElementById('checkin-modal')?.classList.remove('show');
        this.clearPackFlipTimers();
        document.getElementById('shop-modal')?.classList.add('show');
        this.beginPackSession(hydrated);
      }
    }
  }

  renderCheckInModal() {
    if (!this.shop) return;
    const st = this.shop.getDailyCheckInState();
    const grid = document.getElementById('checkin-grid');
    const statusEl = document.getElementById('checkin-status-text');
    const claimBtn = document.getElementById('btn-claim-checkin');
    if (!grid) return;

    grid.innerHTML = '';
    for (const item of st.rewards) {
      const isClaimed = item.day <= st.claimedCount;
      const isToday = st.canClaim && item.day === st.nextDay;
      const card = document.createElement('div');
      card.className = `checkin-card is-${item.kind}${item.day === 7 ? ' is-day7' : ''}${isClaimed ? ' is-claimed' : ''}${isToday ? ' is-today' : ''}`;
      const badgeHtml = isClaimed
        ? '<span class="checkin-state-badge">ĐÃ NHẬN</span>'
        : (isToday ? '<span class="checkin-state-badge">HÔM NAY</span>' : '');
      card.innerHTML = `
        <div class="checkin-day-tag">
          <span>NGÀY ${item.day}</span>
          ${badgeHtml}
        </div>
        <div class="checkin-reward-main">
          <div class="checkin-reward-value">${item.primary}</div>
          <div class="checkin-reward-unit">${item.unit}</div>
        </div>
      `;
      if (isToday) {
        card.addEventListener('click', () => this.handleClaimDailyCheckIn());
      }
      grid.appendChild(card);
    }

    // Slot 8 (bottom-right, directly below Day 4): Hinata pointing left straight at Day 7!
    const mascotCell = document.createElement('div');
    mascotCell.className = 'checkin-mascot-cell';
    mascotCell.setAttribute('aria-hidden', 'true');
    mascotCell.innerHTML = '<img src="assets/event-character.webp" alt="Shoyo Hinata" draggable="false">';
    grid.appendChild(mascotCell);

    if (statusEl) {
      statusEl.textContent = st.completed
        ? 'ĐÃ HOÀN THÀNH 7 / 7 NGÀY'
        : (st.claimedToday
          ? `ĐÃ ĐIỂM DANH HÔM NAY | ${st.claimedCount} / 7`
          : `TIẾN ĐỘ ${st.claimedCount} / 7 NGÀY`);
    }
    if (claimBtn) {
      claimBtn.disabled = !st.canClaim;
      claimBtn.textContent = st.completed
        ? 'ĐÃ HOÀN THÀNH'
        : (st.canClaim ? `NHẬN NGÀY ${st.nextDay}` : 'ĐÃ NHẬN HÔM NAY');
    }
    const bannerProgEl = document.getElementById('event-banner-checkin-prog');
    if (bannerProgEl) bannerProgEl.textContent = `${st.claimedCount} / 7 NGÀY`;
    this.updateCheckInBadge();
  }

  async handleClaimDailyCheckIn() {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/checkin', 'POST', {});
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Không thể điểm danh.', true);

    if (res.account) this.applyServerAccount(res.account);
    if (res.day === 7) this.sfx.playCardFlip(3);
    else this.sfx.playCraftDust();

    this.renderCheckInModal();

    const r = res.reward || {};
    const parts = [];
    if (r.coins > 0) parts.push(`+${r.coins.toLocaleString('vi-VN')} VB Coin`);
    if (r.dust > 0) parts.push(`+${r.dust.toLocaleString('vi-VN')} Bụi`);
    if (r.promoPack) parts.push('+1 Promo Pack (đã cất Túi đồ)');
    this.toast(`Điểm danh Ngày ${res.day}: ${parts.join(' - ')}!`);

    if (res.promoPack) {
      const hydrated = this.shop.hydrateServerPackResult(res.promoPack, 0, true);
      if (hydrated) {
        document.getElementById('checkin-modal')?.classList.remove('show');
        this.clearPackFlipTimers();
        document.getElementById('shop-modal')?.classList.add('show');
        this.beginPackSession(hydrated);
      }
    }
  }

  // =========================================================================
  // DEDICATED FULL-SCREEN INVENTORY (PACKS & EXTENSIBLE ITEMS)
  // =========================================================================
  getInventoryItemMeta(itemId) {
    const prod = SHOP_CATALOG.find((p) => p.id === itemId);
    if (prod) {
      return {
        id: itemId,
        category: 'pack',
        title: prod.title,
        sub: `${prod.code} | ${prod.packSize} lá / gói`,
        image: prod.packImage || this.shop?.getProductCoverArtwork(prod) || '',
        openLabel: 'MỞ 1 PACK',
        canBatch: true,
      };
    }
    const specials = {
      SR_CHEST: { id: 'SR_CHEST', category: 'item', title: 'Rương Thẻ SR+', sub: '1 thẻ SR / SRP / UT / SEC (ưu tiên chưa có)', image: 'assets/items/item-sr-chest.webp', isItemIcon: true, badge: 'SR+', openLabel: 'MỞ RƯƠNG', canBatch: false },
      COIN_BAG_400: { id: 'COIN_BAG_400', category: 'item', title: '400 Coin', sub: 'Sử dụng để nhận +400 VB Coin', image: 'assets/items/item-vb-coin.webp', isItemIcon: true, badge: '400 COIN', openLabel: 'SỬ DỤNG', canBatch: true },
      DUST_BAG_200: { id: 'DUST_BAG_200', category: 'item', title: '200 Bụi', sub: 'Sử dụng để nhận +200 Bụi', image: 'assets/items/item-card-dust.webp', isItemIcon: true, badge: '200 BỤI', openLabel: 'SỬ DỤNG', canBatch: true },
    };
    return specials[itemId] || {
      id: itemId,
      category: 'item',
      title: itemId,
      sub: 'Vật phẩm sự kiện',
      badge: 'ITEM',
      openLabel: 'SỬ DỤNG',
      canBatch: false,
    };
  }

  updateInventoryBadge() {
    const total = Object.values(this.inventory || {}).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
    const pill = document.getElementById('menu-inventory-count');
    if (pill) {
      pill.textContent = String(total);
      pill.classList.toggle('hidden', total <= 0);
    }
    const shopInv = document.getElementById('shop-inv-count');
    if (shopInv) shopInv.textContent = String(total);
    if (document.getElementById('inventory-modal')?.classList.contains('show')) {
      this.renderInventoryModal();
    }
  }

  openInventoryModal() {
    if (!this.shop) return this.toast('Đang tải dữ liệu thẻ...', true);
    this.updateCurrencyUI();
    this.renderInventoryModal();
    document.getElementById('inventory-modal')?.classList.add('show');
  }

  renderInventoryModal() {
    const grid = document.getElementById('inventory-grid');
    const emptyEl = document.getElementById('inventory-empty');
    if (!grid) return;
    const invCoins = document.getElementById('inv-coins-count');
    const invDust = document.getElementById('inv-dust-count');
    if (invCoins && this.shop) invCoins.textContent = this.shop.getCoins().toLocaleString('vi-VN');
    if (invDust && this.shop) invDust.textContent = this.shop.getDust().toLocaleString('vi-VN');

    const entries = Object.entries(this.inventory || {})
      .filter(([, qty]) => Number(qty) > 0)
      .map(([id, qty]) => ({ meta: this.getInventoryItemMeta(id), qty: Number(qty) }))
      .filter(({ meta }) => this.invFilter === 'all' || meta.category === this.invFilter);

    grid.innerHTML = '';
    emptyEl?.classList.toggle('hidden', entries.length > 0);
    if (entries.length === 0) return;

    for (const { meta, qty } of entries) {
      const card = document.createElement('div');
      card.className = 'inventory-card';
      const batchCount = Math.min(qty, 10);
      const artHtml = meta.image
        ? `<img src="${meta.image}" class="${meta.isItemIcon ? 'is-item-icon' : ''}" alt="${this.escapeHtml(meta.title)}" draggable="false">`
        : `<div class="inventory-special-icon">${this.escapeHtml(meta.badge || 'ITEM')}</div>`;
      card.innerHTML = `
        <span class="inventory-qty-badge">×${qty}</span>
        <div class="inventory-art-stage">${artHtml}</div>
        <div class="inventory-item-name">${this.escapeHtml(meta.title)}</div>
        <div class="inventory-item-sub">${this.escapeHtml(meta.sub)}</div>
        <div class="inventory-card-actions">
          <button type="button" class="btn btn-primary inv-open-one">${meta.openLabel}</button>
          ${meta.canBatch && qty >= 2 ? `<button type="button" class="btn btn-secondary inv-open-batch">MỞ ${batchCount}</button>` : ''}
        </div>
      `;
      card.querySelector('.inv-open-one')?.addEventListener('click', () => this.openInventoryItem(meta.id, 1));
      card.querySelector('.inv-open-batch')?.addEventListener('click', () => this.openInventoryItem(meta.id, batchCount));
      grid.appendChild(card);
    }
  }

  async openInventoryItem(itemId, count = 1) {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/account/inventory/open', 'POST', { itemId, count });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Không thể mở vật phẩm.', true);
    if (res.account) this.applyServerAccount(res.account);

    if (res.packResult) {
      const hydrated = this.shop.hydrateServerPackResult(res.packResult, 0, true);
      if (hydrated) {
        hydrated.fromInventory = true;
        hydrated.inventoryItemId = itemId;
        document.getElementById('inventory-modal')?.classList.remove('show');
        this.clearPackFlipTimers();
        document.getElementById('shop-modal')?.classList.add('show');
        this.beginPackSession(hydrated);
      }
      return;
    }

    if (res.reward) {
      this.sfx.playCraftDust();
      const parts = [];
      if (res.reward.coins > 0) parts.push(`+${res.reward.coins.toLocaleString('vi-VN')} VB Coin`);
      if (res.reward.dust > 0) parts.push(`+${res.reward.dust.toLocaleString('vi-VN')} Bụi`);
      this.toast(`Đã nhận ${parts.join(' - ')}!`);
      this.renderInventoryModal();
    }
  }

  openShopModal() {
    if (!this.shop) return;
    this.showShopShelfView();
    document.getElementById('shop-modal')?.classList.add('show');
  }

  showShopShelfView() {
    this.clearPackFlipTimers();
    this.closeRareSpotlight();
    this.closeShopCardZoom();
    document.getElementById('shop-modal-window')?.classList.remove('shop-screen-shake');
    this.activePackSession = null;
    document.getElementById('shop-shelf-view')?.classList.remove('hidden');
    document.getElementById('shop-opening-view')?.classList.add('hidden');
    const titleEl = document.getElementById('shop-modal-title');
    if (titleEl) titleEl.textContent = 'CỬA HÀNG';
    this.updateCurrencyUI();
    this.renderShopShelf();
  }

  bindSmoothHorizontalWheel(el) {
    if (!el || el.dataset.wheelBound) return;
    el.dataset.wheelBound = '1';
    let targetScroll = 0;
    let rafId = null;
    let scrollEndTimer = null;
    const stepScroll = () => {
      const diff = targetScroll - el.scrollLeft;
      if (Math.abs(diff) < 0.8) {
        el.scrollLeft = targetScroll;
        rafId = null;
        return;
      }
      el.scrollLeft += diff * 0.22;
      rafId = requestAnimationFrame(stepScroll);
    };
    el.addEventListener('wheel', (e) => {
      if (e.shiftKey) return; // Reserve Shift+Wheel for card preview skill box scrolling
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= 1) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        if (!rafId) targetScroll = el.scrollLeft;
        targetScroll = Math.max(0, Math.min(maxScroll, targetScroll + e.deltaY * 1.1));
        el.classList.add('is-scrolling');
        if (scrollEndTimer) clearTimeout(scrollEndTimer);
        scrollEndTimer = setTimeout(() => {
          el.classList.remove('is-scrolling');
          scrollEndTimer = null;
        }, 240);
        if (!rafId) rafId = requestAnimationFrame(stepScroll);
      }
    }, { passive: false });
  }

  renderShopShelf() {
    const grid = document.getElementById('shop-product-grid');
    if (!grid || !this.shop) return;
    this.bindSmoothHorizontalWheel(grid);
    grid.innerHTML = '';
    const coins = this.shop.getCoins();

    for (const prod of SHOP_CATALOG) {
      const packImg = prod.packImage || this.shop.getProductCoverArtwork(prod);
      const prog = this.shop.getCollectionProgress(prod.id);
      const pct = prog.totalUnique > 0 ? Math.round((prog.ownedUnique / prog.totalUnique) * 100) : 0;
      const card = document.createElement('div');
      card.className = 'shop-product-card';
      card.innerHTML = `
        <div class="shop-pack-stage">
          <img src="${packImg}" alt="${this.escapeHtml(prod.title)}" draggable="false">
        </div>
        <div class="shop-product-title">${this.escapeHtml(prod.title)}</div>
        <div class="shop-pack-progress${pct >= 100 ? ' is-complete' : ''}">
          <div class="shop-pack-progress-meta">
            <span>${prog.ownedUnique} / ${prog.totalUnique}</span>
            <strong>${pct}%</strong>
          </div>
          <div class="shop-pack-progress-track">
            <div class="shop-pack-progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="shop-product-actions">
          <button type="button" class="btn btn-secondary shop-buy-pack" ${coins < prod.packPrice ? 'disabled' : ''}>
            1 PACK | ${prod.packPrice.toLocaleString('vi-VN')}
          </button>
          <button type="button" class="btn btn-primary shop-buy-box" ${coins < prod.boxPrice ? 'disabled' : ''}>
            ${prod.boxPacks} PACK | ${prod.boxPrice.toLocaleString('vi-VN')}
          </button>
        </div>
      `;
      card.querySelector('.shop-buy-pack').addEventListener('click', () => this.startPurchaseAndOpen(prod.id, false));
      card.querySelector('.shop-buy-box').addEventListener('click', () => this.startPurchaseAndOpen(prod.id, true));
      grid.appendChild(card);
    }
  }

  async startPurchaseAndOpen(productId, isBox) {
    if (!this.shop || this.shopBusy) return;
    this.shopBusy = true;
    const apiRes = await this.apiCall('/api/shop/buy', 'POST', { productId, isBox });
    this.shopBusy = false;
    if (!apiRes.ok || !apiRes.packResult) return this.toast(apiRes.error || 'Mua gói thất bại.', true);
    if (apiRes.account) this.applyServerAccount(apiRes.account);
    const res = this.shop.hydrateServerPackResult(apiRes.packResult, apiRes.cost, false);
    if (!res) return;
    this.clearPackFlipTimers();
    this.updateCurrencyUI();
    this.beginPackSession(res);
  }

  beginPackSession(res) {
    const packs = Array.isArray(res.packs) && res.packs.length > 0 ? res.packs : [res.results || []];
    this.activePackSession = {
      ...res,
      packs,
      currentPackIdx: 0,
      ripped: false,
      showingSummary: false,
      flippedSet: new Set(),
    };
    document.getElementById('shop-shelf-view')?.classList.add('hidden');
    document.getElementById('shop-opening-view')?.classList.remove('hidden');
    const backBtn = document.getElementById('btn-pack-back-shop');
    if (backBtn) backBtn.textContent = res.fromInventory ? '← Túi đồ' : '← Cửa hàng';
    this.showCurrentPackRipStage();
  }

  showCurrentPackRipStage() {
    const sess = this.activePackSession;
    if (!sess) return;
    this.closeRareSpotlight();
    this.closeShopCardZoom();
    sess.ripped = false;
    sess.showingSummary = false;
    sess.flippedSet = new Set();
    sess.tearPct = 0;
    sess.tearDir = 0;

    document.getElementById('pack-rip-stage')?.classList.remove('hidden');
    document.getElementById('pack-reveal-stage')?.classList.add('hidden');

    const titleEl = document.getElementById('shop-modal-title');
    if (titleEl) titleEl.textContent = sess.product.code;

    const counter = document.getElementById('pack-counter-badge');
    if (counter) {
      const multi = sess.packs.length > 1;
      counter.classList.toggle('hidden', !multi);
      counter.textContent = `${sess.currentPackIdx + 1} / ${sess.packs.length}`;
    }

    document.getElementById('btn-pack-skip')?.classList.remove('hidden');

    const imgSrc = sess.product.packImage || this.shop.getProductCoverArtwork(sess.product);
    const imgTop = document.getElementById('pack-foil-art-top');
    const imgBot = document.getElementById('pack-foil-art-bottom');
    if (imgTop) imgTop.src = imgSrc;
    if (imgBot) imgBot.src = imgSrc;

    const sliceTop = document.getElementById('pack-foil-slice-top');
    if (sliceTop) {
      sliceTop.style.transform = '';
      sliceTop.style.transformOrigin = '';
    }
    const fill = document.getElementById('pack-tear-fill');
    if (fill) {
      fill.style.width = '0%';
      fill.classList.remove('from-right', 'is-active');
    }

    const curPack = this.getCurrentPackCards();
    const packMaxTier = curPack.reduce((m, r) => Math.max(m, r.rarityInfo.tier), 0);
    const wrap = document.getElementById('pack-foil-wrap');
    if (wrap) {
      wrap.classList.remove('is-ripping', 'is-ripping-left', 'is-tearing', 'tier-3', 'tier-4');
      if (packMaxTier >= 4) wrap.classList.add('tier-4');
      else if (packMaxTier >= 3) wrap.classList.add('tier-3');
    }
  }

  triggerPackRip(dir = 1) {
    const sess = this.activePackSession;
    if (!sess || sess.ripped) return;
    sess.ripped = true;
    sess.tearPct = 100;
    this.sfx.playPackRip();

    const wrap = document.getElementById('pack-foil-wrap');
    const fill = document.getElementById('pack-tear-fill');
    if (fill) {
      fill.classList.toggle('from-right', dir === -1);
      fill.classList.remove('is-active');
      fill.style.width = '100%';
    }
    if (wrap) {
      wrap.classList.remove('is-tearing');
      wrap.classList.toggle('is-ripping-left', dir === -1);
      wrap.classList.add('is-ripping');
    }

    const tid = setTimeout(() => {
      document.getElementById('pack-rip-stage')?.classList.add('hidden');
      document.getElementById('pack-reveal-stage')?.classList.remove('hidden');
      this.renderCurrentPackRevealStage();
    }, 340);
    this.packFlipTimers.push(tid);
  }

  renderCurrentPackRevealStage() {
    const sess = this.activePackSession;
    if (!sess) return;
    const container = document.getElementById('pack-reveal-cards');
    const nextBtn = document.getElementById('btn-pack-next-pack');
    const buyAgainBtn = document.getElementById('btn-pack-buy-again');
    const skipBtn = document.getElementById('btn-pack-skip');
    if (!container) return;

    const curPack = this.getCurrentPackCards();
    sess.showingSummary = false;
    sess.flippedSet = new Set();
    container.innerHTML = '';
    container.classList.remove('is-box-grid');
    nextBtn?.classList.add('hidden');
    buyAgainBtn?.classList.add('hidden');
    skipBtn?.classList.remove('hidden');

    curPack.forEach((item, idx) => {
      const el = document.createElement('div');
      el.className = `reveal-card tier-${item.rarityInfo.tier}`;
      el.dataset.idx = String(idx);
      const disp = this.getDisplayName(item.card);
      el.innerHTML = `
        <div class="reveal-card-inner">
          <div class="reveal-card-back"><div class="card-back"></div></div>
          <div class="reveal-card-front">
            <img src="${item.card.artwork}" alt="${this.escapeHtml(disp)}" draggable="false">
            ${item.isNew ? '<span class="reveal-new-badge">MỚI</span>' : ''}
            <span class="reveal-rarity-tag tier-${item.rarityInfo.tier}">${item.card.rarity}</span>
          </div>
        </div>
      `;
      el.addEventListener('click', (e) => {
        if (this.packSweepMoved) return;
        if (sess.flippedSet.has(idx)) {
          e.stopPropagation();
          this.openShopCardZoom(item.card);
        }
      });
      container.appendChild(el);
    });
  }

  flipSinglePackCard(el, item, idx, packLen, skipSpotlight = false) {
    const sess = this.activePackSession;
    if (!sess || sess.flippedSet.has(idx)) return;
    sess.flippedSet.add(idx);

    const isFinalRare = !skipSpotlight && idx === packLen - 1 && item.rarityInfo.tier >= 3;
    el.classList.add('is-flipped');
    if (isFinalRare) {
      this.triggerRareHitSpotlight(item);
    } else {
      this.sfx.playCardFlip(item.rarityInfo.tier);
    }

    if (sess.flippedSet.size >= packLen) {
      this.onCurrentPackAllFlipped();
    }
  }

  triggerRareHitSpotlight(item) {
    const win = document.getElementById('shop-modal-window');
    if (win) {
      win.classList.remove('shop-screen-shake');
      void win.offsetWidth;
      win.classList.add('shop-screen-shake');
      win.addEventListener('animationend', () => win.classList.remove('shop-screen-shake'), { once: true });
    }

    const spot = document.getElementById('pack-rare-spotlight');
    const card = document.getElementById('rare-spotlight-card');
    const img = document.getElementById('rare-spotlight-img');
    const tag = document.getElementById('rare-spotlight-rarity');
    if (!spot || !card || !img || !tag) {
      this.sfx.playCardFlip(item.rarityInfo.tier);
      return;
    }

    img.src = item.card.artwork;
    tag.textContent = item.card.rarity;
    tag.className = `reveal-rarity-tag tier-${item.rarityInfo.tier}`;
    card.className = `rare-spotlight-card tier-${item.rarityInfo.tier}`;
    spot.classList.remove('hidden', 'is-exiting');

    this.sfx.playCardFlip(Math.max(2, item.rarityInfo.tier));
    const tFlip = setTimeout(() => {
      card.classList.add('is-flipped');
    }, 110);
    this.packFlipTimers.push(tFlip);

    if (this.rareSpotlightTimer) clearTimeout(this.rareSpotlightTimer);
    this.rareSpotlightTimer = setTimeout(() => {
      this.closeRareSpotlight();
    }, 1250);
  }

  closeRareSpotlight() {
    if (this.rareSpotlightTimer) {
      clearTimeout(this.rareSpotlightTimer);
      this.rareSpotlightTimer = null;
    }
    const spot = document.getElementById('pack-rare-spotlight');
    if (!spot || spot.classList.contains('hidden')) return;
    spot.classList.add('is-exiting');
    setTimeout(() => {
      spot.classList.add('hidden');
      spot.classList.remove('is-exiting');
    }, 180);
  }

  onCurrentPackAllFlipped() {
    const sess = this.activePackSession;
    if (!sess) return;
    const nextBtn = document.getElementById('btn-pack-next-pack');
    const buyAgainBtn = document.getElementById('btn-pack-buy-again');
    const skipBtn = document.getElementById('btn-pack-skip');

    if (sess.packs.length > 1) {
      const hasMore = sess.currentPackIdx < sess.packs.length - 1;
      nextBtn?.classList.remove('hidden');
      if (nextBtn) nextBtn.textContent = hasMore ? `Gói tiếp (${sess.currentPackIdx + 2}/${sess.packs.length}) →` : 'Tổng kết →';
      buyAgainBtn?.classList.add('hidden');
    } else {
      skipBtn?.classList.add('hidden');
      nextBtn?.classList.add('hidden');
      this.updateBuyAgainButton(buyAgainBtn, sess);
    }
  }

  advanceBoxPack() {
    const sess = this.activePackSession;
    if (!sess) return;
    if (sess.currentPackIdx < sess.packs.length - 1) {
      sess.currentPackIdx += 1;
      this.showCurrentPackRipStage();
    } else {
      this.showBoxSummaryGrid();
    }
  }

  handlePackSkip() {
    const sess = this.activePackSession;
    if (!sess) return;
    this.clearPackFlipTimers();
    this.closeRareSpotlight();

    if (sess.packs.length > 1) {
      this.showBoxSummaryGrid();
      return;
    }

    document.getElementById('pack-rip-stage')?.classList.add('hidden');
    document.getElementById('pack-reveal-stage')?.classList.remove('hidden');
    if (!document.querySelector('#pack-reveal-cards .reveal-card')) {
      this.renderCurrentPackRevealStage();
    }
    const curPack = this.getCurrentPackCards();
    const els = [...document.querySelectorAll('#pack-reveal-cards .reveal-card')];
    els.forEach((el, idx) => {
      const item = curPack[idx];
      if (item && !sess.flippedSet.has(idx)) {
        sess.flippedSet.add(idx);
        el.classList.add('is-flipped');
      }
    });
    this.sfx.playCardFlip(Math.min(3, sess.highestTier));
    this.onCurrentPackAllFlipped();
  }

  showBoxSummaryGrid() {
    const sess = this.activePackSession;
    if (!sess) return;
    this.clearPackFlipTimers();
    this.closeRareSpotlight();
    sess.showingSummary = true;
    sess.ripped = true;

    document.getElementById('pack-rip-stage')?.classList.add('hidden');
    document.getElementById('pack-reveal-stage')?.classList.remove('hidden');
    document.getElementById('btn-pack-skip')?.classList.add('hidden');
    document.getElementById('btn-pack-next-pack')?.classList.add('hidden');
    document.getElementById('pack-counter-badge')?.classList.add('hidden');

    const titleEl = document.getElementById('shop-modal-title');
    if (titleEl) titleEl.textContent = `${sess.product.code} | TỔNG KẾT`;

    const container = document.getElementById('pack-reveal-cards');
    if (!container) return;
    container.innerHTML = '';
    container.classList.add('is-box-grid');

    const sorted = [...(sess.results || [])].sort((a, b) =>
      (b.rarityInfo.rank - a.rarityInfo.rank) || (Number(b.isNew) - Number(a.isNew)),
    );
    const frag = document.createDocumentFragment();
    for (const item of sorted) {
      const el = document.createElement('div');
      el.className = `reveal-card is-flipped is-box-card tier-${item.rarityInfo.tier}`;
      const disp = this.getDisplayName(item.card);
      el.innerHTML = `
        <div class="reveal-card-front">
          <img src="${item.card.artwork}" alt="${this.escapeHtml(disp)}" loading="lazy" draggable="false">
          ${item.isNew ? '<span class="reveal-new-badge">MỚI</span>' : ''}
          <span class="reveal-rarity-tag tier-${item.rarityInfo.tier}">${item.card.rarity}</span>
        </div>
      `;
      el.addEventListener('click', () => this.openShopCardZoom(item.card));
      frag.appendChild(el);
    }
    container.appendChild(frag);
    this.updateBuyAgainButton(document.getElementById('btn-pack-buy-again'), sess);
  }

  openShopCardZoom(card) {
    if (!card) return;
    this.renderCardScout(card, 'shop-zoom');
    document.getElementById('shop-card-zoom')?.classList.remove('hidden');
  }

  closeShopCardZoom() {
    document.getElementById('shop-card-zoom')?.classList.add('hidden');
  }

  updateBuyAgainButton(btn, sess) {
    if (!btn || !sess || !this.shop) return;
    if (sess.fromInventory) {
      const rem = this.inventory?.[sess.inventoryItemId] || 0;
      if (rem > 0) {
        btn.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = `Mở tiếp (còn ${rem})`;
      } else {
        btn.classList.add('hidden');
      }
      return;
    }
    if (sess.isFreeReward) {
      btn.classList.add('hidden');
      return;
    }
    const cost = sess.isBox ? sess.product.boxPrice : sess.product.packPrice;
    btn.classList.remove('hidden');
    btn.disabled = this.shop.getCoins() < cost;
    btn.textContent = sess.isBox
      ? `Mở tiếp ${sess.packCount} Pack | ${cost.toLocaleString('vi-VN')}`
      : `Mở tiếp | ${cost.toLocaleString('vi-VN')}`;
  }

  clearPackFlipTimers() {
    for (const t of this.packFlipTimers) clearTimeout(t);
    this.packFlipTimers = [];
  }

  updateDeckBuilderCraftBar(card) {
    if (!card || !this.shop) return;
    const owned = this.shop.getOwnedCount(card.cardId);
    const inDeck = this.buildingDeck[card.cardId] || 0;
    const info = getRarityInfo(card.rarity);
    const dust = this.shop.getDust();

    const ownedEl = document.getElementById('db-preview-owned');
    if (ownedEl) {
      ownedEl.textContent = `×${owned}`;
      ownedEl.classList.toggle('is-zero', owned === 0);
    }
    const craftBtn = document.getElementById('btn-db-craft-card');
    if (craftBtn) {
      craftBtn.textContent = `Chế tạo | ${info.craft} Bụi`;
      craftBtn.disabled = dust < info.craft;
    }
    const disBtn = document.getElementById('btn-db-dismantle-card');
    if (disBtn) {
      disBtn.textContent = `Tách | +${info.dismantle}`;
      disBtn.disabled = owned <= inDeck || owned <= 0;
    }
  }

  // =========================================================================
  // DECK BUILDER (STRICT COLLECTION + CRAFT & DISMANTLE)
  // =========================================================================
  populateDeckBuilderFilters() {
    const setSel = document.getElementById('filter-set');
    const schoolSel = document.getElementById('filter-school');
    const sets = [...new Set(this.cards.map((c) => c.setCode).filter(Boolean))].sort();
    const schools = [...new Set(this.cards.flatMap((c) => (Array.isArray(c.schools) && c.schools.length ? c.schools : [c.school])).filter(Boolean))].sort();
    if (setSel) {
      setSel.innerHTML = '<option value="all">Tất cả Set</option>';
      for (const s of sets) { const o = document.createElement('option'); o.value = s; o.textContent = s; setSel.appendChild(o); }
    }
    if (schoolSel) {
      schoolSel.innerHTML = '<option value="all">Tất cả trường</option>';
      for (const s of schools) { const o = document.createElement('option'); o.value = s; o.textContent = s; schoolSel.appendChild(o); }
    }
  }

  async craftCardById(cardId) {
    if (!cardId || !this.shop || this.shopBusy) return;
    const card = this.cardMap.get(cardId);
    if (!card) return;
    this.shopBusy = true;
    const res = await this.apiCall('/api/shop/craft', 'POST', { cardId });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Chế tạo thất bại.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCraftDust();
    this.dbPreviewCard = card;
    this.updateDeckBuilderCraftBar(card);
    const grid = document.getElementById('collection-cards');
    const prevScroll = grid ? grid.scrollTop : 0;
    this.renderDeckBuilderPool();
    if (grid) grid.scrollTop = prevScroll;
    this.renderDeckBuilderList();
    this.toast(`Đã chế tạo “${this.getDisplayName(card)}” (-${res.totalCost} Bụi)!`);
  }

  bindDeckBuilderEvents() {
    document.getElementById('btn-close-deck-builder')?.addEventListener('click', () => document.getElementById('deck-builder-modal').classList.remove('show'));
    for (const id of ['filter-search', 'filter-owned', 'filter-set', 'filter-school', 'filter-type']) {
      document.getElementById(id)?.addEventListener('input', () => this.renderDeckBuilderPool());
      document.getElementById(id)?.addEventListener('change', () => this.renderDeckBuilderPool());
    }
    document.getElementById('btn-db-craft-card')?.addEventListener('click', () => {
      if (!this.dbPreviewCard) return;
      this.craftCardById(this.dbPreviewCard.cardId);
    });
    document.getElementById('btn-db-dismantle-card')?.addEventListener('click', async () => {
      if (!this.dbPreviewCard || !this.shop || this.shopBusy) return;
      const card = this.dbPreviewCard;
      const usage = this.getMaxCardUsageAcrossDecks(card.cardId);
      const owned = this.shop.getOwnedCount(card.cardId);
      if (owned <= usage.count && usage.deckName) {
        return this.toast(`Thẻ đang dùng ${usage.count} bản trong “${usage.deckName}”.`, true);
      }
      this.shopBusy = true;
      const res = await this.apiCall('/api/shop/dismantle', 'POST', { cardId: card.cardId, minKeep: usage.count });
      this.shopBusy = false;
      if (!res.ok) return this.toast(res.error || 'Tách thẻ thất bại.', true);
      if (res.account) this.applyServerAccount(res.account);
      this.sfx.playCraftDust();
      this.updateDeckBuilderCraftBar(card);
      this.renderDeckBuilderPool();
      this.renderDeckBuilderList();
      this.toast(`Đã tách 1 “${this.getDisplayName(card)}” (+${res.dustGained} Bụi)!`);
    });
    document.getElementById('btn-db-craft-missing')?.addEventListener('click', () => this.craftAllMissingInDeck());
    document.getElementById('db-load-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      const delBtn = document.getElementById('btn-delete-deck');
      const nameInput = document.getElementById('db-deck-name');
      if (val === 'new') {
        this.editingDeckId = 'new'; this.buildingDeck = {}; nameInput.value = ''; delBtn.classList.add('hidden');
      } else {
        const found = this.getAllDecks().find((d) => d.id === val);
        if (found) {
          this.editingDeckId = found.preset ? 'new' : found.id;
          this.buildingDeck = { ...found.cards };
          nameInput.value = found.preset ? `${found.name} (Copy)` : found.name;
          delBtn.classList.remove('hidden');
        }
      }
      this.renderDeckBuilderPool(); this.renderDeckBuilderList(); this.updateDeckBuilderCounters();
    });
    document.getElementById('btn-save-deck')?.addEventListener('click', () => this.saveCurrentBuildingDeck());
    document.getElementById('btn-delete-deck')?.addEventListener('click', () => this.deleteEditingDeck());
    document.getElementById('btn-open-import-deck')?.addEventListener('click', () => this.openDeckImport());
    document.getElementById('btn-db-import-confirm')?.addEventListener('click', () => {
      const ta = document.getElementById('db-import-text');
      this.importDeckFromText(ta ? ta.value : '');
    });
    document.getElementById('db-import-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'db-import-overlay') this.closeDeckImport();
    });
  }

  openDeckImport() {
    const ov = document.getElementById('db-import-overlay');
    const ta = document.getElementById('db-import-text');
    if (!ov) return;
    ov.classList.remove('hidden');
    if (ta) {
      ta.focus();
      ta.select();
    }
  }

  closeDeckImport() {
    document.getElementById('db-import-overlay')?.classList.add('hidden');
  }

  parseDeckText(text) {
    const normNo = (s) => String(s || '').trim().toUpperCase().replace(/-EN$/, '');
    const byBaseNo = new Map();
    const baseRarityRank = { C: 1, D: 2, UC: 3, R: 4, P: 5, SR: 6, UT: 7, CP: 11, DP: 12, UCP: 13, RP: 14, SRP: 15, UTP: 16, SEC: 17 };

    for (const c of this.cards) {
      const key = normNo(c.cardNo);
      if (!byBaseNo.has(key)) byBaseNo.set(key, []);
      byBaseNo.get(key).push(c);
    }
    for (const list of byBaseNo.values()) {
      list.sort((a, b) => (baseRarityRank[a.rarity] || 99) - (baseRarityRank[b.rarity] || 99));
    }

    const deck = {};
    let total = 0;
    let unmatched = 0;
    const lines = String(text || '').split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;

      let qty = 0;
      let token = '';
      let m = line.match(/^(\d+)\s*[x×]?\s+([A-Za-z0-9-]+)$/);
      if (m) {
        qty = parseInt(m[1], 10);
        token = m[2].toUpperCase();
      } else {
        m = line.match(/^([A-Za-z0-9-]+)\s*[x×]\s*(\d+)$/);
        if (m) {
          token = m[1].toUpperCase();
          qty = parseInt(m[2], 10);
        }
      }
      if (!qty || qty <= 0 || !token) {
        unmatched += 1;
        continue;
      }

      // Exact cardId match first (e.g. HV-P01-045-EN-RP)
      const exact = this.cards.find((c) => c.cardId.toUpperCase() === token);
      if (exact) {
        deck[exact.cardId] = (deck[exact.cardId] || 0) + qty;
        total += qty;
        continue;
      }

      // Base cardNo match (e.g. HV-P01-045 or HV-P01-045-EN)
      const candidates = byBaseNo.get(normNo(token));
      if (!candidates || candidates.length === 0) {
        unmatched += 1;
        continue;
      }

      let rem = qty;
      if (this.shop) {
        // Fill from already-owned printings first so playable decks stay valid
        for (const c of candidates) {
          if (rem <= 0) break;
          const owned = this.shop.getOwnedCount(c.cardId);
          const used = deck[c.cardId] || 0;
          const avail = Math.max(0, owned - used);
          if (avail > 0) {
            const take = Math.min(rem, avail);
            deck[c.cardId] = used + take;
            rem -= take;
          }
        }
      }
      if (rem > 0) {
        const base = candidates[0];
        deck[base.cardId] = (deck[base.cardId] || 0) + rem;
      }
      total += qty;
    }

    return { deck, total, unmatched };
  }

  importDeckFromText(text) {
    const { deck, total, unmatched } = this.parseDeckText(text);
    if (total <= 0) {
      return this.toast('Không đọc được mã thẻ nào.', true);
    }

    this.buildingDeck = deck;
    this.editingDeckId = 'new';
    const loadSel = document.getElementById('db-load-select');
    if (loadSel) loadSel.value = 'new';
    const delBtn = document.getElementById('btn-delete-deck');
    if (delBtn) delBtn.classList.add('hidden');
    const nameInput = document.getElementById('db-deck-name');
    if (nameInput && !nameInput.value.trim()) nameInput.value = '';

    const ta = document.getElementById('db-import-text');
    if (ta) ta.value = '';
    this.closeDeckImport();

    this.renderDeckBuilderPool();
    this.renderDeckBuilderList();
    this.updateDeckBuilderCounters();
    const firstId = Object.keys(deck)[0];
    if (firstId && this.cardMap.has(firstId)) {
      this.renderCardScout(this.cardMap.get(firstId), 'db-preview');
    }

    let missing = 0;
    if (this.shop) {
      for (const [cardId, qty] of Object.entries(deck)) {
        const owned = this.shop.getOwnedCount(cardId);
        if (qty > owned) missing += qty - owned;
      }
    }

    const parts = [`Đã import ${total} lá`];
    if (missing > 0) parts.push(`thiếu ${missing} lá`);
    if (unmatched > 0) parts.push(`bỏ qua ${unmatched} dòng`);
    this.toast(parts.join(' - ') + '!', missing > 0);
  }

  openDeckBuilder() {
    const current = this.getSelectedDeck();
    const loadSel = document.getElementById('db-load-select');
    loadSel.innerHTML = '<option value="new">+ Tạo deck trống mới</option>';
    for (const d of this.getAllDecks()) {
      const opt = document.createElement('option');
      opt.value = d.id;
      const { total } = this.computeDeckStats(d.cards);
      const playable = this.validatePlayableDeck(d).ok;
      opt.textContent = playable ? d.name : `${d.name} (Nháp - ${total}/40)`;
      loadSel.appendChild(opt);
    }
    const hasExisting = current.id !== 'new';
    loadSel.value = hasExisting ? current.id : 'new';
    this.editingDeckId = (!hasExisting || current.preset) ? 'new' : current.id;
    this.buildingDeck = { ...current.cards };
    document.getElementById('db-deck-name').value = !hasExisting ? '' : (current.preset ? `${current.name} (Copy)` : current.name);
    document.getElementById('btn-delete-deck').classList.toggle('hidden', !hasExisting);
    this.updateCurrencyUI();
    this.renderDeckBuilderPool(); this.renderDeckBuilderList(); this.updateDeckBuilderCounters();
    if (this.cards[0]) this.renderCardScout(this.cards[0], 'db-preview');
    document.getElementById('deck-builder-modal').classList.add('show');
  }

  renderDeckBuilderPool() {
    const grid = document.getElementById('collection-cards');
    if (!grid) return;
    const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const ownedFilter = document.getElementById('filter-owned')?.value || 'all';
    const setFilter = document.getElementById('filter-set')?.value || 'all';
    const schoolFilter = document.getElementById('filter-school')?.value || 'all';
    const typeFilter = document.getElementById('filter-type')?.value || 'all';

    const filtered = this.cards.filter((c) => {
      const owned = this.shop ? this.shop.getOwnedCount(c.cardId) : 99;
      if (ownedFilter === 'owned' && owned <= 0) return false;
      if (ownedFilter === 'missing' && owned > 0) return false;
      if (setFilter !== 'all' && c.setCode !== setFilter) return false;
      if (schoolFilter !== 'all') {
        const cardSchools = Array.isArray(c.schools) && c.schools.length ? c.schools : [c.school];
        if (!cardSchools.includes(schoolFilter)) return false;
      }
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (q && !`${c.name} ${c.nameVi || ''} ${c.cardNo} ${c.affiliation || ''} ${c.school} ${c.position} ${c.skillVi || ''} ${c.skill || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    // Sort owned cards first when viewing "all" so usable cards are right at the top
    if (ownedFilter === 'all' && this.shop) {
      filtered.sort((a, b) => {
        const oa = this.shop.getOwnedCount(a.cardId) > 0 ? 1 : 0;
        const ob = this.shop.getOwnedCount(b.cardId) > 0 ? 1 : 0;
        return ob - oa;
      });
    }

    document.getElementById('db-filtered-count').textContent = filtered.length;
    grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const card of filtered) {
      const qty = this.buildingDeck[card.cardId] || 0;
      const owned = this.shop ? this.shop.getOwnedCount(card.cardId) : 99;
      const dispName = this.getDisplayName(card);
      const el = document.createElement('div');
      el.className = 'pool-card' + (qty > 0 ? ' in-deck' : '') + (owned === 0 ? ' is-unowned' : '');
      el.innerHTML = `
        <div class="pool-card-thumb">
          <img src="${card.artwork}" alt="${this.escapeHtml(dispName)}" loading="lazy" draggable="false">
          <span class="pool-card-owned${owned === 0 ? ' is-zero' : ''}">${owned > 0 ? `CÓ ×${owned}` : 'CHƯA CÓ'}</span>
          ${qty > 0 ? `<span class="pool-card-qty">×${qty}</span>` : ''}
        </div>
        <div class="pool-card-name">${this.escapeHtml(dispName)}</div>
        <div class="pool-card-controls">
          <span class="pool-card-sub">${card.cardNo.replace('-EN', '')} | ${card.rarity}</span>
          <span class="qty-btn-group mobile-only">
            <button type="button" class="qty-btn" data-act="dec" ${qty <= 0 ? 'disabled' : ''}>−</button>
            <button type="button" class="qty-btn" data-act="inc" ${owned <= 0 || qty >= owned ? 'disabled' : ''}>+</button>
          </span>
        </div>
      `;
      el.addEventListener('mouseenter', () => this.renderCardScout(card, 'db-preview'));
      el.querySelectorAll('.qty-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.renderCardScout(card, 'db-preview');
          this.adjustDeckCard(card.cardId, btn.dataset.act === 'inc' ? 1 : -1);
        });
      });
      el.addEventListener('click', () => {
        this.renderCardScout(card, 'db-preview');
        if (window.innerWidth <= 900) {
          document.getElementById('deck-builder-modal')?.classList.add('db-preview-open');
          document.getElementById('mobile-drawer-backdrop')?.classList.remove('hidden');
          return;
        }
        const curQty = this.buildingDeck[card.cardId] || 0;
        const curOwned = this.shop ? this.shop.getOwnedCount(card.cardId) : 99;
        if (curOwned > 0 && curQty < curOwned) {
          this.adjustDeckCard(card.cardId, 1);
        }
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.renderCardScout(card, 'db-preview');
        if ((this.buildingDeck[card.cardId] || 0) > 0) {
          this.adjustDeckCard(card.cardId, -1);
        }
      });
      el.addEventListener('dblclick', (e) => {
        e.preventDefault();
        const curQty = this.buildingDeck[card.cardId] || 0;
        const curOwned = this.shop ? this.shop.getOwnedCount(card.cardId) : 99;
        if (curOwned === 0 || curQty >= curOwned) {
          this.craftCardById(card.cardId);
        }
      });
      frag.appendChild(el);
    }
    grid.appendChild(frag);
  }

  getMaxCardUsageAcrossDecks(cardId) {
    let maxCount = this.buildingDeck[cardId] || 0;
    let deckName = maxCount > 0 ? 'Deck hiện tại' : '';
    for (const d of this.customDecks) {
      if (d.id === this.editingDeckId) continue;
      const q = d.cards?.[cardId] || 0;
      if (q > maxCount) {
        maxCount = q;
        deckName = d.name;
      }
    }
    return { count: maxCount, deckName };
  }

  getMissingCardsInDeck(deckMap = this.buildingDeck) {
    const items = [];
    let totalCards = 0;
    let totalDust = 0;
    if (!this.shop) return { items, totalCards, totalDust };
    for (const [cardId, qty] of Object.entries(deckMap || {})) {
      if (qty <= 0) continue;
      const owned = this.shop.getOwnedCount(cardId);
      if (qty > owned) {
        const card = this.cardMap.get(cardId);
        if (!card) continue;
        const missing = qty - owned;
        const unitCost = getRarityInfo(card.rarity).craft;
        items.push({ card, missing, cost: missing * unitCost });
        totalCards += missing;
        totalDust += missing * unitCost;
      }
    }
    return { items, totalCards, totalDust };
  }

  updateCraftMissingButton() {
    const btn = document.getElementById('btn-db-craft-missing');
    if (!btn) return;
    const { totalCards, totalDust } = this.getMissingCardsInDeck();
    if (totalCards <= 0) {
      btn.classList.add('hidden');
      return;
    }
    const dust = this.shop ? this.shop.getDust() : 0;
    btn.classList.remove('hidden');
    btn.disabled = dust < totalDust;
    btn.textContent = `Chế tạo thiếu (${totalCards} | ${totalDust.toLocaleString('vi-VN')} Bụi)`;
  }

  async craftAllMissingInDeck() {
    if (!this.shop || this.shopBusy) return;
    const { items, totalCards, totalDust } = this.getMissingCardsInDeck();
    if (totalCards <= 0) return;
    const dust = this.shop.getDust();
    if (dust < totalDust) {
      return this.toast(`Cần ${totalDust.toLocaleString('vi-VN')} Bụi để chế tạo ${totalCards} thẻ thiếu (hiện có ${dust.toLocaleString('vi-VN')}).`, true);
    }
    this.shopBusy = true;
    const payload = items.map(({ card, missing }) => ({ cardId: card.cardId, count: missing }));
    const res = await this.apiCall('/api/shop/craft', 'POST', { items: payload });
    this.shopBusy = false;
    if (!res.ok) return this.toast(res.error || 'Chế tạo thẻ thiếu thất bại.', true);
    if (res.account) this.applyServerAccount(res.account);
    this.sfx.playCraftDust();
    if (this.dbPreviewCard) this.updateDeckBuilderCraftBar(this.dbPreviewCard);
    const grid = document.getElementById('collection-cards');
    const prevScroll = grid ? grid.scrollTop : 0;
    this.renderDeckBuilderPool();
    if (grid) grid.scrollTop = prevScroll;
    this.renderDeckBuilderList();
    this.toast(`Đã chế tạo ${res.totalCards} thẻ thiếu (-${res.totalCost.toLocaleString('vi-VN')} Bụi)!`);
  }

  renderDeckBuilderList() {
    const list = document.getElementById('deck-cards');
    if (!list) return;
    list.innerHTML = '';
    this.updateCraftMissingButton();
    const entries = Object.entries(this.buildingDeck).filter(([, qty]) => qty > 0);
    if (entries.length === 0) {
      list.innerHTML = '<div class="room-list-empty">Deck trống.</div>';
      return;
    }
    for (const [cardId, qty] of entries) {
      const card = this.cardMap.get(cardId);
      if (!card) continue;
      const owned = this.shop ? this.shop.getOwnedCount(cardId) : 99;
      const isMissing = qty > owned;
      const dispName = this.getDisplayName(card);
      const row = document.createElement('div');
      row.className = 'deck-row-item' + (isMissing ? ' is-missing' : '');
      row.innerHTML = `
        <div class="deck-row-thumb"><img src="${card.artwork}" alt="${this.escapeHtml(dispName)}" draggable="false"></div>
        <div class="deck-row-info">
          <div class="deck-row-name">${this.escapeHtml(dispName)}</div>
          <div class="deck-row-meta">${card.school} | ${card.type === 'event' ? 'Sự kiện' : (card.position || 'Nhân vật')}</div>
        </div>
        <span class="deck-row-count">×${qty}</span>
        <span class="qty-btn-group mobile-only">
          <button type="button" class="qty-btn" data-act="dec">−</button>
          <button type="button" class="qty-btn" data-act="inc" ${owned <= 0 || qty >= owned ? 'disabled' : ''}>+</button>
        </span>
      `;
      row.addEventListener('mouseenter', () => this.renderCardScout(card, 'db-preview'));
      row.querySelectorAll('.qty-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.renderCardScout(card, 'db-preview');
          this.adjustDeckCard(cardId, btn.dataset.act === 'inc' ? 1 : -1);
        });
      });
      row.addEventListener('click', () => {
        this.renderCardScout(card, 'db-preview');
        if (window.innerWidth <= 900) {
          document.getElementById('deck-builder-modal')?.classList.add('db-preview-open');
          document.getElementById('mobile-drawer-backdrop')?.classList.remove('hidden');
          return;
        }
        const curQty = this.buildingDeck[cardId] || 0;
        const curOwned = this.shop ? this.shop.getOwnedCount(cardId) : 99;
        if (curOwned > 0 && curQty < curOwned) {
          this.adjustDeckCard(cardId, 1);
        }
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.renderCardScout(card, 'db-preview');
        this.adjustDeckCard(cardId, -1);
      });
      row.addEventListener('dblclick', (e) => {
        e.preventDefault();
        const curQty = this.buildingDeck[cardId] || 0;
        const curOwned = this.shop ? this.shop.getOwnedCount(cardId) : 99;
        if (curQty > curOwned || curOwned === 0 || curQty >= curOwned) {
          this.craftCardById(cardId);
        }
      });
      list.appendChild(row);
    }
  }

  adjustDeckCard(cardId, delta) {
    const card = this.cardMap.get(cardId);
    if (!card) return;
    const current = this.buildingDeck[cardId] || 0;
    const owned = this.shop ? this.shop.getOwnedCount(cardId) : 99;
    const { total, events } = this.computeDeckStats(this.buildingDeck);
    if (delta > 0) {
      if (owned <= 0) return this.toast('Bạn chưa sở hữu thẻ này! Hãy mở Pack hoặc Chế tạo bằng Bụi.', true);
      if (current >= owned) return this.toast(`Bạn chỉ đang sở hữu ${owned} bản của thẻ này!`, true);
      if (total >= 40) return this.toast('Deck đã đủ 40 lá!', true);
      if (card.type === 'event' && events >= 8) return this.toast('Tối đa 8 lá Sự kiện!', true);
    }
    const next = Math.max(0, current + delta);
    if (next === 0) delete this.buildingDeck[cardId];
    else this.buildingDeck[cardId] = next;
    const grid = document.getElementById('collection-cards');
    const deckList = document.getElementById('deck-cards');
    const prevGridScroll = grid ? grid.scrollTop : 0;
    const prevDeckScroll = deckList ? deckList.scrollTop : 0;
    this.renderDeckBuilderPool();
    this.renderDeckBuilderList();
    if (grid) grid.scrollTop = prevGridScroll;
    if (deckList) deckList.scrollTop = prevDeckScroll;
    this.updateDeckBuilderCounters();
    if (this.dbPreviewCard?.cardId === cardId) this.updateDeckBuilderCraftBar(this.dbPreviewCard);
  }

  updateDeckBuilderCounters() {
    const { total, events } = this.computeDeckStats(this.buildingDeck);
    const totalEl = document.getElementById('db-total-count');
    const eventEl = document.getElementById('db-event-count');
    totalEl.textContent = total; eventEl.textContent = events;
    totalEl.style.color = total === 40 ? 'var(--ok)' : (total > 40 ? 'var(--danger)' : 'var(--ink-primary)');
    eventEl.style.color = events > 8 ? 'var(--danger)' : 'var(--ink-primary)';
  }

  saveCurrentBuildingDeck() {
    const { total } = this.computeDeckStats(this.buildingDeck);
    const name = document.getElementById('db-deck-name').value.trim() || `Deck ${this.customDecks.length + 1}`;
    let savedDeck;
    if (this.editingDeckId === 'new') {
      const id = 'custom_' + uid();
      savedDeck = { id, name, preset: false, cards: { ...this.buildingDeck } };
      this.customDecks.push(savedDeck);
    } else {
      const idx = this.customDecks.findIndex((d) => d.id === this.editingDeckId);
      if (idx >= 0) {
        savedDeck = { ...this.customDecks[idx], name, cards: { ...this.buildingDeck } };
        this.customDecks[idx] = savedDeck;
      }
    }
    const playable = savedDeck && this.validatePlayableDeck(savedDeck).ok;
    if (playable) {
      this.selectedDeckId = savedDeck.id;
      localStorage.setItem(STORAGE_KEYS.SELECTED_DECK, this.selectedDeckId);
    }
    this.saveCustomDecks();
    this.syncAccountMetaToServer();
    this.populateLobbyDecks();
    document.getElementById('deck-builder-modal').classList.remove('show');
    if (playable) {
      this.toast(`Đã lưu deck “${name}”!`);
    } else {
      this.toast(`Đã lưu bản nháp “${name}” (${total}/40 lá - chưa thể chọn thi đấu).`);
    }
  }

  deleteEditingDeck() {
    const targetId = document.getElementById('db-load-select')?.value || this.editingDeckId;
    if (!targetId || targetId === 'new') return;
    if (this.getAllDecks().length <= 1) {
      return this.toast('Không thể xóa bộ bài cuối cùng!', true);
    }
    if (STARTER_DECKS.some((d) => d.id === targetId)) {
      this.deletedPresetIds.add(targetId);
      this.saveDeletedPresets();
    } else {
      this.customDecks = this.customDecks.filter((d) => d.id !== targetId);
      this.saveCustomDecks();
    }
    const remaining = this.getAllDecks();
    this.selectedDeckId = remaining[0]?.id || 'new';
    localStorage.setItem(STORAGE_KEYS.SELECTED_DECK, this.selectedDeckId);
    this.syncAccountMetaToServer();
    this.populateLobbyDecks();
    document.getElementById('deck-builder-modal').classList.remove('show');
    this.toast('Đã xóa deck!');
  }

  // =========================================================================
  // ZONE INSPECTOR (USES CLEAN CENTERED COURT OVERLAY — NO FULL-SCREEN BLUR!)
  // =========================================================================
  openZoneModal(kind, actualPlayer, subZone = null) {
    if (!this.state) return;
    this.zoneInspectState = { kind, actualPlayer, subZone };
    this.activeOverlayKey = null;
    this.courtPeeked = false;
    this.renderZoneInspectOverlay();
  }

  closeZoneInspect() {
    this.zoneInspectState = null;
    this.activeOverlayKey = null;
    this.courtPeeked = false;
    if (this.state) this.renderCenterAndBottomPrompt();
    else this.hideCourtOverlay();
  }

  renderZoneInspectOverlay() {
    const s = this.state;
    const info = this.zoneInspectState;
    if (!s || !info) return;

    const { kind, actualPlayer, subZone } = info;
    const owner = this.playerNames[actualPlayer] || `P${actualPlayer}`;
    const zoneViMap = {
      serve: 'KHU GIAO BÓNG',
      receive: 'KHU ĐỠ BÓNG',
      set: 'KHU CHUYỀN BÓNG',
      attack: 'KHU ĐẬP BÓNG',
      block: 'KHU CHẶN BÓNG',
    };

    let title = 'XEM THẺ';
    let cards = [];
    let faceDown = false;
    if (kind === 'guts') {
      title = `Ý CHÍ | ${zoneViMap[subZone] || String(subZone || '').toUpperCase()}`;
      cards = s.guts[actualPlayer]?.[subZone] || [];
    } else if (kind === 'drop') {
      title = 'KHU BỎ BÀI';
      cards = s.drops[actualPlayer] || [];
    } else if (kind === 'event') {
      title = 'KHU SỰ KIỆN';
      cards = s.events[actualPlayer] || [];
    } else if (kind === 'deck') {
      title = 'BỘ BÀI';
      cards = Array.isArray(s.decks[actualPlayer]) ? s.decks[actualPlayer] : [];
    } else if (kind === 'score') {
      title = 'KHU ĐIỂM SỐ';
      cards = s.scores[actualPlayer] || [];
      faceDown = true;
    }

    const overlay = document.getElementById('court-overlay');
    const dialog = document.getElementById('court-dialog');
    const titleEl = document.getElementById('court-dialog-title');
    const subEl = document.getElementById('court-dialog-sub');
    const bodyEl = document.getElementById('court-dialog-body');
    const footerEl = document.getElementById('court-dialog-footer');
    if (!overlay || !dialog || !titleEl || !subEl || !bodyEl || !footerEl) return;

    const key = `inspect:${kind}:${actualPlayer}:${subZone || ''}:${cards.length}`;
    overlay.classList.remove('hidden');
    if (this.activeOverlayKey === key) {
      this.applyCourtPeekState();
      return;
    }
    this.activeOverlayKey = key;

    dialog.classList.add('is-picker');
    dialog.style.minWidth = '';
    dialog.style.minHeight = '';
    footerEl.classList.remove('hidden');
    titleEl.textContent = title;
    subEl.innerHTML = `<span>${this.escapeHtml(owner)}</span> | <span class="sub-accent">${cards.length} LÁ</span>`;

    bodyEl.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'court-picker-grid';
    this.bindSmoothHorizontalWheel(grid);

    if (cards.length === 0) {
      grid.innerHTML = '<div class="room-list-empty">Khu vực hiện đang trống.</div>';
    } else {
      for (const c of cards) {
        const tile = document.createElement('div');
        tile.className = 'court-picker-card';
        if (faceDown) {
          tile.innerHTML = `
            <div class="court-picker-back"><span>VB</span></div>
            <div class="court-picker-name">Úp mặt</div>
          `;
        } else {
          const dispName = this.getDisplayName(c);
          tile.innerHTML = `
            <img src="${c.artwork}" alt="${this.escapeHtml(dispName)}">
            <div class="court-picker-name" title="${this.escapeHtml(dispName)}">${this.escapeHtml(dispName)}</div>
          `;
          tile.addEventListener('mouseenter', () => this.renderCardScout(c, 'preview'));
          tile.addEventListener('click', () => this.renderCardScout(c, 'preview'));
        }
        grid.appendChild(tile);
      }
    }
    bodyEl.appendChild(grid);

    footerEl.innerHTML = '';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tactical-footer-btn primary tactical-confirm-btn';
    closeBtn.innerHTML = '<span>ĐÓNG <em class="tactical-hotkey">ESC</em></span>';
    closeBtn.addEventListener('click', () => this.closeZoneInspect());
    footerEl.appendChild(closeBtn);

    this.applyCourtPeekState();
  }

  hideContextMenus() {}

  showModifierTooltip(anchorEl, chip) {
    let tipEl = document.getElementById('modifier-hover-tooltip');
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'modifier-hover-tooltip';
      tipEl.className = 'modifier-hover-tooltip hidden';
      document.body.appendChild(tipEl);
    }
    const tip = chip.tip || {};
    const arrowHtml = chip.targetIsMe
      ? '<span class="mc-arrow is-down" aria-hidden="true">▼</span>'
      : '<span class="mc-arrow is-up" aria-hidden="true">▲</span>';
    tipEl.className = `modifier-hover-tooltip${chip.tone ? ' ' + chip.tone : ''}`;
    tipEl.innerHTML = `
      ${tip.tag ? `<div class="mht-tag">${arrowHtml}<span>${this.escapeHtml(tip.tag)}</span></div>` : ''}
      <div class="mht-title">${this.escapeHtml(tip.title || chip.label)}</div>
      ${tip.desc ? `<div class="mht-desc">${this.escapeHtml(tip.desc)}</div>` : ''}
      ${tip.source ? `<div class="mht-source">Nguồn: <strong>${this.escapeHtml(tip.source)}</strong></div>` : ''}
    `;

    const rect = anchorEl.getBoundingClientRect();
    const tw = tipEl.offsetWidth || 260;
    const th = tipEl.offsetHeight || 88;
    let left = rect.left;
    if (left + tw > window.innerWidth - 12) left = Math.max(12, window.innerWidth - tw - 12);
    let top = rect.bottom + 8;
    if (top + th > window.innerHeight - 12) top = Math.max(12, rect.top - th - 8);
    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(top)}px`;
  }

  hideModifierTooltip() {
    document.getElementById('modifier-hover-tooltip')?.classList.add('hidden');
  }

  formatLogHtml(text) {
    const safe = this.escapeHtml(String(text || '').replace(/[\u2013\u2014\u2212]/g, '-'));
    const tokenRe = new RegExp(
      [
        // 1) Serve (Yellow #FACC15): stats, zones, phases
        '([+-]\\d+\\s*(?:điểm\\s+)?Giao(?:\\s+bóng)?|\\[?(?:Pha|Khu)\\s+Giao(?:\\s+bóng)?\\]?(?:\\s*-\\d+)?|Giao bóng\\s*\\([^)]+\\))',
        // 2) Block (Purple #C084FC): keywords, stats, zones, phases
        '(\\[(?:Chặn đứng|Chạm tay chặn|Chạm nhẹ)(?:\\s*\\([^)]+\\))?\\]|[+-]\\d+\\s*(?:điểm\\s+)?Chặn(?:\\s+bóng)?|\\[?(?:Pha|Khu)\\s+Chặn(?:\\s+bóng)?\\]?(?:\\s*-\\d+)?|Chắn (?:giữa|biên)(?:\\s*-\\d+)?|Chặn thành công\\s*\\([^)]+\\)|Chặn\\s*≤\\s*\\d+\\s*thất bại|Tối đa\\s+\\d+\\s+Chặn)',
        // 3) Receive (Blue #4F8BFF): keywords, stats, zones, phases
        '(\\[Bước một chuẩn(?:\\s*\\([^)]+\\))?\\]|[+-]\\d+\\s*(?:điểm\\s+)?Đỡ(?:\\s+bóng)?|\\[?(?:Pha|Khu)\\s+Đỡ(?:\\s+bóng)?\\]?(?:\\s*-\\d+)?|Đỡ bóng\\s*\\([^)]+\\))',
        // 4) Set (Green #22C55E): keywords, stats, zones, phases
        '(\\[(?:Chuyền hai bỏ nhỏ|Chuyền đẹp A)(?:\\s*\\([^)]+\\))?\\]|[+-]\\d+\\s*(?:điểm\\s+)?Chuyền(?:\\s+bóng)?|\\[?(?:Pha|Khu)\\s+Chuyền(?:\\s+bóng|\\/Đập)?\\]?(?:\\s*-\\d+)?)',
        // 5) Attack / Offense (Red #FF4D4D): keywords, stats, zones, phases
        '(\\[(?:Đập hàng sau|Đập chạm tay ra ngoài|Đánh chạm tay chắn|Bỏ nhỏ|Tấn công đồng loạt(?:\\s*(?:&lt;[^&]+&gt;|<[^>]+>))?)(?:\\s*\\([^)]+\\))?\\]|[+-]\\d+\\s*(?:điểm\\s+)?(?:Đập(?:\\s+bóng)?|Công)|\\[?(?:Pha|Khu)\\s+Đập(?:\\s+bóng)?\\]?(?:\\s*-\\d+)?|Đập bóng\\s*\\([^)]+\\))',
        // 6) Draw & Event Area (Cyan #00E5FF)
        '(\\[?(?:Pha\\s+Rút bài|Khu\\s+Sự kiện)\\]?|[Rr]út\\s+\\d+\\s+lá)',
        // 7) Drop Area (Pink #F472B6)
        '(Khu\\s+bỏ bài)',
        // 8) Guts (Orange #FB923C)
        '(\\d+\\s+(?:lá\\s+)?Ý chí)',
        // 9) Silence / Ban / Negate alerts (Crimson pill)
        '((?:bị\\s+)?[Vv]ô hiệu hóa(?:\\s+(?:kỹ năng|điểm)(?:\\s+[^.,!]+)?)?|[Cc]ấm\\s+(?:Sự kiện|Đỡ|MB|S|thêm bài)[^.,!]*|không thể Chặn|không thể thêm bài[^.,!]*)',
        // 10) Protect / Restore (Emerald highlight)
        '(Khôi phục điểm\\s+[^.,!]+|không thể bị giảm)',
        // 11) Quoted card names
        '((?:\\u201c[^\\u201d]+\\u201d|&quot;[^&]+&quot;))',
      ].join('|'),
      'g',
    );
    return safe.replace(tokenRe, (m, serve, block, receive, set, attack, draw, drop, guts, debuff, buff, quoted) => {
      const isPill = m.startsWith('[');
      if (serve) return `<span class="${isPill ? 'log-pill ' : ''}sk-serve">${m}</span>`;
      if (block) return `<span class="${isPill ? 'log-pill ' : ''}sk-block">${m}</span>`;
      if (receive) return `<span class="${isPill ? 'log-pill ' : ''}sk-receive">${m}</span>`;
      if (set) return `<span class="${isPill ? 'log-pill ' : ''}sk-set">${m}</span>`;
      if (attack) return `<span class="${isPill ? 'log-pill ' : ''}sk-attack">${m}</span>`;
      if (draw) return `<span class="${isPill ? 'log-pill ' : ''}sk-draw">${m}</span>`;
      if (drop) return `<span class="sk-drop">${m}</span>`;
      if (guts) return `<span class="sk-guts">${m}</span>`;
      if (debuff) return `<span class="log-badge-debuff">${m}</span>`;
      if (buff) return `<span class="log-badge-buff">${m}</span>`;
      if (quoted) return `<strong class="log-card-name">${m}</strong>`;
      return m;
    });
  }

  appendChat(sender, text, kind = 'chat') {
    const box = document.getElementById('chat-messages');
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'chat-msg ' + (kind === 'log' ? 'is-log' : 'is-chat');
    div.innerHTML = kind === 'log'
      ? `<span class="log-tag">[Log]</span> ${this.formatLogHtml(text)}`
      : `<span class="chat-author">${this.escapeHtml(sender)}:</span> ${this.escapeHtml(text)}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    if (kind === 'chat' && sender !== this.playerName && !document.body.classList.contains('mobile-log-open')) {
      document.getElementById('mobile-log-dot')?.classList.remove('hidden');
    }
  }

  openMobileDrawer(which) {
    this.closeMobileDrawers();
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    if (which === 'log') {
      document.body.classList.add('mobile-log-open');
      document.getElementById('btn-mobile-log')?.classList.add('is-active');
      document.getElementById('mobile-log-dot')?.classList.add('hidden');
      backdrop?.classList.remove('hidden');
    } else if (which === 'inspector') {
      document.body.classList.add('mobile-inspector-open');
      document.getElementById('btn-mobile-inspector')?.classList.add('is-active');
      backdrop?.classList.remove('hidden');
    }
  }

  closeMobileDrawers() {
    document.body.classList.remove('mobile-log-open', 'mobile-inspector-open');
    document.getElementById('btn-mobile-log')?.classList.remove('is-active');
    document.getElementById('btn-mobile-inspector')?.classList.remove('is-active');
    document.getElementById('deck-builder-modal')?.classList.remove('db-preview-open');
    document.getElementById('mobile-drawer-backdrop')?.classList.add('hidden');
  }

  bindMobileEvents() {
    document.getElementById('btn-mobile-log')?.addEventListener('click', () => {
      if (document.body.classList.contains('mobile-log-open')) this.closeMobileDrawers();
      else this.openMobileDrawer('log');
    });
    document.getElementById('btn-close-mobile-log')?.addEventListener('click', () => this.closeMobileDrawers());

    document.getElementById('btn-mobile-inspector')?.addEventListener('click', () => {
      if (document.body.classList.contains('mobile-inspector-open')) this.closeMobileDrawers();
      else this.openMobileDrawer('inspector');
    });
    document.getElementById('btn-close-mobile-inspector')?.addEventListener('click', () => this.closeMobileDrawers());
    document.getElementById('btn-close-db-preview')?.addEventListener('click', () => this.closeMobileDrawers());
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', () => this.closeMobileDrawers());

    // Deck Builder mobile tabs & filter drawer
    const dbModal = document.getElementById('deck-builder-modal');
    const tabCol = document.getElementById('btn-db-tab-collection');
    const tabDeck = document.getElementById('btn-db-tab-deck');
    const btnFilt = document.getElementById('btn-db-mobile-filters');
    tabCol?.addEventListener('click', () => {
      dbModal?.classList.remove('db-tab-deck');
      tabCol.classList.add('active');
      tabDeck?.classList.remove('active');
    });
    tabDeck?.addEventListener('click', () => {
      dbModal?.classList.add('db-tab-deck');
      tabDeck.classList.add('active');
      tabCol?.classList.remove('active');
    });
    btnFilt?.addEventListener('click', () => {
      const open = dbModal?.classList.toggle('db-filters-open');
      btnFilt.textContent = open ? 'BỘ LỌC ▴' : 'BỘ LỌC ▾';
    });

    // Long-press any card on court playmat to open Mobile Card Inspector Sheet
    const board = document.getElementById('vobaca-board');
    if (board) {
      let courtHoldTimer = null;
      let courtHoldStart = null;
      const clearCourtHold = () => {
        if (courtHoldTimer) { clearTimeout(courtHoldTimer); courtHoldTimer = null; }
        courtHoldStart = null;
      };
      board.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch' || window.innerWidth > 900) return;
        const cardEl = e.target.closest('.card, .zone-card');
        if (!cardEl) return;
        courtHoldStart = { x: e.clientX, y: e.clientY };
        courtHoldTimer = setTimeout(() => {
          cardEl.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
          if (this.currentPreviewCard) this.openMobileDrawer('inspector');
          clearCourtHold();
        }, 380);
      });
      board.addEventListener('pointermove', (e) => {
        if (courtHoldStart && Math.hypot(e.clientX - courtHoldStart.x, e.clientY - courtHoldStart.y) > 10) {
          clearCourtHold();
        }
      });
      board.addEventListener('pointerup', clearCourtHold);
      board.addEventListener('pointercancel', clearCourtHold);
    }

    // Attempt Screen Orientation Portrait lock when supported (PWA / WebView)
    try {
      screen.orientation?.lock?.('portrait-primary').catch(() => {});
    } catch {}
  }

  escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  toast(msg, isError = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' error' : '');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }
}

document.addEventListener('DOMContentLoaded', () => new VobacaApp());
