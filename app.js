(() => {
const { TRAIT_CATEGORIES, ACTRESSES, VIDEOS } = window.DailyPickData;
const {
  getPhotoUrl,
  getVideoCoverPhoto,
  hasCustomVideoCover,
  setCustomPhoto,
  setCustomVideoCover,
  mergeServerCovers,
  prefetchAllPhotos
} = window.DailyPickPhotos;
const {
  formatDateKey,
  getCountdownToMidnight,
  getDailyRecommendations,
  drawDailyFortune
} = window.DailyPickRecommender;

const STORAGE_KEY = 'dailypick_user_state_v2';
const LEGACY_STORAGE_KEY = 'dailypick_user_state_v1';
const LAST_UID_KEY = 'dailypick_last_uid_v1';
const CloudAuth = window.DailyPickCloudAuth;

function getAccountStorageKey(uid) {
  return uid ? `dailypick_user_state_v2_uid_${uid}` : STORAGE_KEY;
}

function randomMemberId() {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeDefaultState() {
  return {
    ageVerified: false,
    authPrompted: false,
    onboardingDone: false,
    memberId: randomMemberId(),
    nickname: `深夜鑑賞家#${Math.floor(Math.random() * 90 + 10)}`,
    favoriteActressIds: [], // 預設完全不預選，等使用者自己勾選
    favoriteTags: [],
    watchlistIds: [],
    watchedIds: [],
    dismissedIds: [],
    firedCounts: {}, // { [videoId]: personalCount }
    myTotalFires: 0,
    fortuneHistory: []
  };
}

function hydrateState(rawObj, { migratedFromLegacy = false } = {}) {
  const base = makeDefaultState();
  const parsed = { ...base, ...(rawObj || {}) };
  if (migratedFromLegacy) {
    // 從舊版升級：保留收藏/發射紀錄，但重設喜好女優為空並顯示進入前詢問視窗
    parsed.favoriteActressIds = [];
    parsed.onboardingDone = false;
  }
  if (!parsed.memberId) parsed.memberId = randomMemberId();
  if (!parsed.nickname) parsed.nickname = base.nickname;
  if (!parsed.firedCounts || typeof parsed.firedCounts !== 'object') parsed.firedCounts = {};

  const validActIds = new Set(ACTRESSES.map((a) => a.id));
  parsed.favoriteActressIds = Array.from(
    new Set(
      (parsed.favoriteActressIds || [])
        .map((id) => (/^act-\d{2}$/.test(id) ? id.replace('act-', 'act-0') : id))
        .filter((id) => validActIds.has(id))
    )
  );
  const videoById = new Map(VIDEOS.map((v) => [v.id, v]));
  const actressById = new Map(ACTRESSES.map((a) => [a.id, a]));
  parsed.favoriteTags = Array.from(new Set(parsed.favoriteTags || []));
  parsed.watchlistIds = Array.from(new Set(parsed.watchlistIds || [])).filter((id) => videoById.has(id));
  parsed.watchedIds = Array.from(new Set(parsed.watchedIds || []));
  parsed.dismissedIds = Array.from(new Set(parsed.dismissedIds || []));
  parsed.myTotalFires = Number(parsed.myTotalFires || 0);
  parsed.fortuneHistory = (parsed.fortuneHistory || [])
    .map((item) => {
      if (!item || !item.video) return null;
      const freshVideo = videoById.get(item.video.id);
      const actId = freshVideo?.actressId || item.video.actressId;
      const freshAct = actressById.get(actId) || item.video.actress;
      const watchFallback = `https://www.google.com/search?q=${encodeURIComponent(
        `${freshAct?.jaName || freshAct?.name || ''} ${item.video.code || ''} 作品`
      )}`;
      return {
        ...item,
        userInput: item.userInput || '',
        poem: item.poem || '',
        fortuneParagraph: item.fortuneParagraph || '',
        luckyColor: item.luckyColor || '星夜藍',
        luckyKeyword: item.luckyKeyword || '命定相遇',
        tier: item.tier || { level: '吉', badge: 'tier-mid' },
        video: {
          ...(freshVideo || {}),
          ...item.video,
          actress: freshAct,
          backdrop: item.video.backdrop || freshVideo?.backdrop || freshAct?.backdrop || 'assets/mood-idol.jpg',
          links: item.video.links || freshVideo?.links || {
            watch: watchFallback,
            fanza: freshAct?.links?.fanza || watchFallback,
            coverSearch: watchFallback,
            youtube: watchFallback
          }
        }
      };
    })
    .filter(Boolean)
    .slice(0, 8);
  return parsed;
}

function loadState(storageKey = STORAGE_KEY) {
  try {
    let raw = localStorage.getItem(storageKey);
    let migratedFromLegacy = false;
    if (!raw && storageKey === STORAGE_KEY) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      migratedFromLegacy = Boolean(raw);
    }
    if (!raw) return makeDefaultState();
    return hydrateState(JSON.parse(raw), { migratedFromLegacy });
  } catch {
    return makeDefaultState();
  }
}

function serializeCloudState(st, user) {
  return {
    ageVerified: Boolean(st.ageVerified),
    authPrompted: true,
    onboardingDone: Boolean(st.onboardingDone),
    nickname: st.nickname || user?.displayName || '會員',
    favoriteActressIds: Array.from(new Set(st.favoriteActressIds || [])),
    favoriteTags: Array.from(new Set(st.favoriteTags || [])),
    watchlistIds: Array.from(new Set(st.watchlistIds || [])),
    watchedIds: Array.from(new Set(st.watchedIds || [])),
    dismissedIds: Array.from(new Set(st.dismissedIds || [])),
    firedCounts: st.firedCounts || {},
    myTotalFires: Number(st.myTotalFires || 0),
    fortuneHistory: (st.fortuneHistory || []).slice(0, 8).map((item) => ({
      dateKey: item.dateKey || '',
      userInput: item.userInput || '',
      tier: item.tier ? { level: item.tier.level || '吉', badge: item.tier.badge || 'tier-mid' } : { level: '吉', badge: 'tier-mid' },
      poem: item.poem || '',
      fortuneParagraph: item.fortuneParagraph || '',
      luckyColor: item.luckyColor || '',
      luckyKeyword: item.luckyKeyword || '',
      video: item.video ? { id: item.video.id, code: item.video.code || '', actressId: item.video.actressId || '' } : null
    })),
    profile: user
      ? {
          displayName: user.displayName || '',
          email: user.email || '',
          photoURL: user.photoURL || ''
        }
      : null
  };
}

function replaceStateInPlace(nextObj) {
  Object.keys(state).forEach((k) => {
    delete state[k];
  });
  Object.assign(state, nextObj);
}

function mergeGuestIntoCloud(cloudSt, guestSt) {
  const mergedFired = { ...(cloudSt.firedCounts || {}) };
  Object.entries(guestSt.firedCounts || {}).forEach(([vid, cnt]) => {
    mergedFired[vid] = Math.max(mergedFired[vid] || 0, Number(cnt || 0));
  });
  const computedFireSum = Object.values(mergedFired).reduce((sum, n) => sum + Number(n || 0), 0);

  return hydrateState({
    ...cloudSt,
    ageVerified: true,
    authPrompted: true,
    onboardingDone: Boolean(cloudSt.onboardingDone || guestSt.onboardingDone),
    favoriteActressIds: Array.from(new Set([...(cloudSt.favoriteActressIds || []), ...(guestSt.favoriteActressIds || [])])),
    favoriteTags: Array.from(new Set([...(cloudSt.favoriteTags || []), ...(guestSt.favoriteTags || [])])),
    watchlistIds: Array.from(new Set([...(cloudSt.watchlistIds || []), ...(guestSt.watchlistIds || [])])),
    watchedIds: Array.from(new Set([...(cloudSt.watchedIds || []), ...(guestSt.watchedIds || [])])),
    dismissedIds: Array.from(new Set([...(cloudSt.dismissedIds || []), ...(guestSt.dismissedIds || [])])),
    firedCounts: mergedFired,
    myTotalFires: Math.max(Number(cloudSt.myTotalFires || 0), Number(guestSt.myTotalFires || 0), computedFireSum),
    fortuneHistory:
      (cloudSt.fortuneHistory || []).length > 0 ? cloudSt.fortuneHistory : guestSt.fortuneHistory || []
  });
}

let currentGoogleUser = null;
let cloudReadyForWrite = false;
let cloudSyncState = { status: 'idle', message: '', syncedAt: 0 };
let authBootResolved = false;
let explicitSignInFromGuest = false;
let authModalCanClose = false;

function saveState({ immediateCloud = false, skipCloud = false } = {}) {
  try {
    const activeKey = getAccountStorageKey(currentGoogleUser?.uid);
    localStorage.setItem(activeKey, JSON.stringify(state));

    // 同步記錄已滿 18 歲與登入提示狀態到訪客層，避免重整閃出門檻
    if (currentGoogleUser?.uid) {
      const guestCache = loadState(STORAGE_KEY);
      guestCache.ageVerified = Boolean(guestCache.ageVerified || state.ageVerified);
      guestCache.authPrompted = true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(guestCache));
    }
  } catch {
    // 忽略儲存限制
  }

  if (!skipCloud && currentGoogleUser?.uid && cloudReadyForWrite && CloudAuth?.isReady()) {
    CloudAuth.saveCloudState(currentGoogleUser.uid, serializeCloudState(state, currentGoogleUser), {
      immediate: immediateCloud
    });
  }
}

const initialUidHint = (() => {
  try {
    return localStorage.getItem(LAST_UID_KEY) || '';
  } catch {
    return '';
  }
})();
const state = loadState(initialUidHint && CloudAuth?.isConfigured() ? getAccountStorageKey(initialUidHint) : STORAGE_KEY);
let serverFireCounts = {};
let serverPublicUrl = '';
let activeRoom = null;
let lastRenderedMsgId = '';
const Relay = window.DailyPickRelay;
const IS_LOCAL_HOST = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/i.test(window.location.hostname);

let currentView = 'daily';
let dayOffset = 0;
let shuffleOffset = 0;
let videoSearchQuery = '';
let dailyVisibleLimit = 24;
let actressSearchQuery = '';
let selectedTraits = { style: '', body: '', specialty: '', era: '' };
let quickFilterValue = 'ALL';
let showFavActressesOnly = false;
let currentFortune = null;
let toastTimer = null;

// DOM Elements
const ageGate = document.getElementById('age-gate');
const authModal = document.getElementById('auth-modal');
const btnAuthClose = document.getElementById('btn-auth-close');
const btnGoogleSignin = document.getElementById('btn-google-signin');
const btnGoogleSigninLabel = document.getElementById('btn-google-signin-label');
const btnAuthGuest = document.getElementById('btn-auth-guest');
const authErrorBox = document.getElementById('auth-error-box');
const firebaseSetupBox = document.getElementById('firebase-setup-box');
const firebaseConfigInput = document.getElementById('firebase-config-input');
const btnSaveFirebaseConfig = document.getElementById('btn-save-firebase-config');

const accountModal = document.getElementById('account-modal');
const btnAccountClose = document.getElementById('btn-account-close');
const btnAccount = document.getElementById('btn-account');
const accountAvatarImg = document.getElementById('account-avatar-img');
const accountModalTitle = document.getElementById('account-modal-title');
const accountEmailText = document.getElementById('account-email-text');
const accountSyncBadge = document.getElementById('account-sync-badge');
const accountStatsRow = document.getElementById('account-stats-row');
const btnSyncNow = document.getElementById('btn-sync-now');
const btnSwitchGoogle = document.getElementById('btn-switch-google');
const btnSignoutGoogle = document.getElementById('btn-signout-google');

const onboardingModal = document.getElementById('onboarding-modal');
const onboardingSearchInput = document.getElementById('onboarding-search');
const onboardingPillsEl = document.getElementById('onboarding-pills');
const onboardingGridEl = document.getElementById('onboarding-grid');
const onboardingSelectedInfoEl = document.getElementById('onboarding-selected-info');
const btnOnboardingDone = document.getElementById('btn-onboarding-done');
const btnOnboardingSkip = document.getElementById('btn-onboarding-skip');
let onboardingSearchQuery = '';
let onboardingTraitFilter = 'ALL';
const navTabs = document.querySelectorAll('.nav-tab');
const viewDaily = document.getElementById('view-daily');
const viewParty = document.getElementById('view-party');
const viewFortune = document.getElementById('view-fortune');
const viewActresses = document.getElementById('view-actresses');
const viewWatchlist = document.getElementById('view-watchlist');

const favActressCountEl = document.getElementById('fav-actress-count');
const watchlistCountEl = document.getElementById('watchlist-count');
const partyNavBadgeEl = document.getElementById('party-nav-badge');
const myFireTotalEl = document.getElementById('my-fire-total');
const countdownTimerEl = document.getElementById('countdown-timer');
const currentDateLabelEl = document.getElementById('current-date-label');

const actressStoriesEl = document.getElementById('actress-stories');
const heroPickEl = document.getElementById('hero-pick');
const dailyGridEl = document.getElementById('daily-grid');
const loadMoreWrap = document.getElementById('load-more-wrap');
const btnLoadMore = document.getElementById('btn-load-more');
const videoSearchInput = document.getElementById('video-search');

// Party DOM
const partyLobbyEl = document.getElementById('party-lobby');
const partyRoomViewEl = document.getElementById('party-room-view');
const partyNicknameInput = document.getElementById('party-nickname-input');
const partyCodeInput = document.getElementById('party-code-input');
const roomCodeDisplayEl = document.getElementById('room-code-display');
const roomMemberCountEl = document.getElementById('room-member-count');
const roomFireTotalEl = document.getElementById('room-fire-total');
const partySharedVideoEl = document.getElementById('party-shared-video');
const partyMembersListEl = document.getElementById('party-members-list');
const partyMessagesEl = document.getElementById('party-messages');
const partyChatForm = document.getElementById('party-chat-form');
const partyChatInput = document.getElementById('party-chat-input');

// Fortune & Actresses DOM
const fortuneInputEl = document.getElementById('fortune-input');
const fortuneResultEl = document.getElementById('fortune-result');
const fortuneHistorySection = document.getElementById('fortune-history-section');
const fortuneHistoryList = document.getElementById('fortune-history-list');

const quickTraitBarEl = document.getElementById('quick-trait-bar');
const advancedTraitPanelEl = document.getElementById('advanced-trait-panel');
const traitGroupsEl = document.getElementById('trait-category-groups');
const actressMatchCountEl = document.getElementById('actress-match-count');
const chkFavOnlyEl = document.getElementById('chk-fav-only');
const actressSearchInput = document.getElementById('actress-search');
const actressGridEl = document.getElementById('actress-grid');

const watchlistGridEl = document.getElementById('watchlist-grid');
const videoModal = document.getElementById('video-modal');
const modalBody = document.getElementById('modal-body');
const toastEl = document.getElementById('toast');

const actressByIdMap = new Map(ACTRESSES.map((a) => [a.id, a]));
const videoByIdMap = new Map(VIDEOS.map((v) => [v.id, v]));

function getActiveDate() {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  return d;
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function toggleArrayItem(arr, item) {
  const idx = arr.indexOf(item);
  if (idx >= 0) {
    arr.splice(idx, 1);
    return false;
  }
  arr.push(item);
  return true;
}

function getDisplayFireCount(videoId) {
  return Math.max(serverFireCounts[videoId] || 0, state.firedCounts[videoId] || 0);
}

function isVideoFiredByMe(videoId) {
  return (state.firedCounts[videoId] || 0) > 0;
}

function spawnSplashEffect(x, y) {
  const cx = x || window.innerWidth / 2;
  const cy = y || window.innerHeight / 2;
  const icons = ['💦', '💧', '✨', '💦', '🌊'];
  for (let i = 0; i < 8; i++) {
    const el = document.createElement('span');
    el.className = 'splash-particle';
    el.textContent = icons[i % icons.length];
    const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.5;
    const dist = 42 + Math.random() * 55;
    el.style.left = `${cx}px`;
    el.style.top = `${cy}px`;
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * dist - 28}px`);
    el.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 80)}deg`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
}

function photoImgTag(actressId, className, alt) {
  const url = getPhotoUrl(actressId);
  if (url) {
    return `<img class="${className} loaded" data-actress-photo="${actressId}" src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" onerror="this.classList.remove('loaded')" />`;
  }
  return `<img class="${className}" data-actress-photo="${actressId}" alt="${escapeHtml(alt)}" loading="lazy" onerror="this.classList.remove('loaded')" />`;
}

function videoCoverImgTag(video, className) {
  const url = getVideoCoverPhoto(video);
  const isCustom = hasCustomVideoCover(video.id);
  const extraClass = `${className}${isCustom ? ' custom-cover-fit' : ''}${url ? ' loaded' : ''}`;
  return `<img class="${extraClass}" data-actress-photo="${video.actressId}" data-video-cover="${video.id}" data-cover-index="${video.coverIndex || 0}" data-has-custom-cover="${isCustom}" ${url ? `src="${escapeHtml(url)}"` : ''} alt="${escapeHtml(video.title)}" loading="lazy" onerror="this.classList.remove('loaded')" />`;
}

function switchView(viewName) {
  currentView = viewName;
  navTabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.view === viewName));
  viewDaily.classList.toggle('hidden', viewName !== 'daily');
  viewParty.classList.toggle('hidden', viewName !== 'party');
  viewFortune.classList.toggle('hidden', viewName !== 'fortune');
  viewActresses.classList.toggle('hidden', viewName !== 'actresses');
  viewWatchlist.classList.toggle('hidden', viewName !== 'watchlist');
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function getRecommendationsForActiveDate() {
  const dateKey = formatDateKey(getActiveDate());
  return getDailyRecommendations({
    videos: VIDEOS,
    actresses: ACTRESSES,
    favoriteActressIds: state.favoriteActressIds,
    favoriteTags: state.favoriteTags,
    dismissedVideoIds: state.dismissedIds,
    watchedVideoIds: state.watchedIds,
    dateKey,
    shuffleOffset
  });
}

function renderAccountPill() {
  if (!btnAccount) return;
  if (!currentGoogleUser) {
    btnAccount.classList.remove('signed-in');
    btnAccount.title = '登入 Google 帳號以跨裝置同步紀錄';
    btnAccount.innerHTML = `
      <span class="account-g-dot" aria-hidden="true">G</span>
      <span class="account-pill-label">登入</span>
    `;
    return;
  }

  const name = (currentGoogleUser.displayName || currentGoogleUser.email || '會員').split(' ')[0];
  const photo = currentGoogleUser.photoURL || '';
  const dotClass =
    cloudSyncState.status === 'syncing'
      ? 'account-sync-dot syncing'
      : cloudSyncState.status === 'error'
      ? 'account-sync-dot error'
      : 'account-sync-dot';

  btnAccount.classList.add('signed-in');
  btnAccount.title = `${currentGoogleUser.displayName || ''} (${currentGoogleUser.email || ''})・點擊管理或切換帳號`;
  btnAccount.innerHTML = `
    ${
      photo
        ? `<img class="account-pill-avatar" src="${escapeHtml(photo)}" alt="" referrerpolicy="no-referrer" />`
        : `<span class="account-g-dot" aria-hidden="true">${escapeHtml(name.slice(0, 1).toUpperCase())}</span>`
    }
    <span class="account-pill-label">${escapeHtml(name)}</span>
    <span class="${dotClass}" aria-hidden="true"></span>
  `;
}

function renderAccountModal() {
  if (!currentGoogleUser) return;
  accountModalTitle.textContent = currentGoogleUser.displayName || 'Google 會員';
  accountEmailText.textContent = currentGoogleUser.email || '';
  if (currentGoogleUser.photoURL) {
    accountAvatarImg.src = currentGoogleUser.photoURL;
    accountAvatarImg.referrerPolicy = 'no-referrer';
    accountAvatarImg.classList.remove('hidden');
  } else {
    accountAvatarImg.classList.add('hidden');
  }

  accountSyncBadge.classList.remove('synced', 'syncing', 'error');
  if (cloudSyncState.status === 'syncing') {
    accountSyncBadge.classList.add('syncing');
    accountSyncBadge.textContent = `⏳ ${cloudSyncState.message || '雲端同步中...'}`;
  } else if (cloudSyncState.status === 'error') {
    accountSyncBadge.classList.add('error');
    accountSyncBadge.textContent = `⚠️ ${cloudSyncState.message || '同步異常'}`;
  } else {
    accountSyncBadge.classList.add('synced');
    const timeStr = cloudSyncState.syncedAt
      ? new Date(cloudSyncState.syncedAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
      : '';
    accountSyncBadge.textContent = timeStr ? `☁️ 已雲端同步 · ${timeStr}` : '☁️ 雲端同步已開啟';
  }

  accountStatsRow.innerHTML = `
    <div class="account-stat-box">
      <div class="account-stat-num">${state.favoriteActressIds.length}</div>
      <div class="account-stat-lbl">❤️ 喜好女優</div>
    </div>
    <div class="account-stat-box">
      <div class="account-stat-num">${state.watchlistIds.length}</div>
      <div class="account-stat-lbl">⭐ 收藏影片</div>
    </div>
    <div class="account-stat-box">
      <div class="account-stat-num">${state.myTotalFires || 0}</div>
      <div class="account-stat-lbl">💦 累計發射</div>
    </div>
  `;
}

function renderHeaderMeta() {
  favActressCountEl.textContent = state.favoriteActressIds.length;
  watchlistCountEl.textContent = state.watchlistIds.length;
  myFireTotalEl.textContent = state.myTotalFires || 0;
  renderAccountPill();
  if (!accountModal.classList.contains('hidden')) {
    renderAccountModal();
  }

  if (activeRoom) {
    partyNavBadgeEl.textContent = activeRoom.members?.length || 1;
    partyNavBadgeEl.classList.remove('hidden');
  } else {
    partyNavBadgeEl.classList.add('hidden');
  }

  const dateKey = formatDateKey(getActiveDate());
  currentDateLabelEl.textContent =
    dayOffset === 0
      ? `今天 (${dateKey.slice(5)})`
      : dayOffset > 0
      ? `${dateKey.slice(5)} (+${dayOffset}天)`
      : `${dateKey.slice(5)} (${dayOffset}天)`;
}

/* API Helpers */
async function apiPost(path, payload) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '連線失敗');
  return data;
}

async function fetchBootstrapFromServer() {
  // 僅在本機伺服器或臨時通道環境嘗試讀取 /api/bootstrap；GitHub Pages 純靜態環境不發送多餘請求
  if (!IS_LOCAL_HOST && !/trycloudflare\.com$/i.test(window.location.hostname)) return;
  try {
    const res = await fetch('/api/bootstrap');
    if (!res.ok) return;
    const data = await res.json();
    if (data.fires) serverFireCounts = data.fires;
    if (data.covers) mergeServerCovers(data.covers);
    if (data.publicUrl) serverPublicUrl = data.publicUrl;
    render();
  } catch {
    // 離線或靜態開啟時略過
  }
}

/* 💦 已發射動作 */
async function triggerFire(videoId, clientX, clientY) {
  const video = videoByIdMap.get(videoId);
  const act = video ? actressByIdMap.get(video.actressId) : null;

  spawnSplashEffect(clientX, clientY);
  if (window.DailyPickSplatter) {
    window.DailyPickSplatter.triggerSplatter(clientX, clientY);
  }
  state.firedCounts[videoId] = (state.firedCounts[videoId] || 0) + 1;
  state.myTotalFires = (state.myTotalFires || 0) + 1;
  saveState();

  const funMsgs = [
    `💦 已發射！記得補充水分～（累計第 ${state.myTotalFires} 發）`,
    `💦 發射完成！聖人模式啟動中...（累計 ${state.myTotalFires} 發）`,
    `💦 ${act?.name || '這部'} 太頂了吧！（今日第 ${state.myTotalFires} 發）`,
    `💦 戰力驚人！已記錄到你的發射戰績（累計 ${state.myTotalFires} 發）`
  ];
  showToast(funMsgs[state.myTotalFires % funMsgs.length]);

  if (activeRoom && Relay) {
    Relay.publish(activeRoom.code, {
      type: 'fire',
      videoId,
      actressName: act?.name || '',
      videoCode: video?.code || '',
      memberId: state.memberId,
      nickname: state.nickname
    }).catch(() => {});
  }

  render();
  if (!videoModal.classList.contains('hidden')) openVideoDetail(videoId);
}

/* 👥 無伺服器即時多人同樂房間（GitHub Pages 24小時雲端同步） */
function applyRoomState(room) {
  activeRoom = room;
  if (room.globalFires) {
    Object.entries(room.globalFires).forEach(([k, v]) => {
      serverFireCounts[k] = Math.max(serverFireCounts[k] || 0, v);
    });
  }
  if (room.customCovers) mergeServerCovers(room.customCovers);
  renderHeaderMeta();
  if (currentView === 'party') renderPartyView();
}

function handleLiveRoomEvent(ev) {
  if (!ev || ev.memberId === state.memberId) return;
  if (ev.type === 'fire') {
    showToast(`💦 ${ev.nickname} 對【${ev.actressName}・${ev.videoCode}】按了已發射！`);
  } else if (ev.type === 'share' && ev.video) {
    showToast(`📺 ${ev.nickname} 推送了「${ev.video.actressName}」到大螢幕！`);
  } else if (ev.type === 'join') {
    showToast(`👋 ${ev.nickname} 加入了同樂房間！`);
  }
}

function stopRoomPolling() {
  if (Relay) Relay.disconnect();
}

function updateUrlRoomParam(code) {
  try {
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore
  }
}

async function createPartyRoom() {
  const nick = (partyNicknameInput.value || state.nickname || '房主同學').trim().slice(0, 16);
  state.nickname = nick;
  saveState();
  const code = String(Math.floor(1000 + Math.random() * 9000));
  try {
    await Relay.connect(code, {
      memberId: state.memberId,
      nickname: nick,
      onUpdate: applyRoomState,
      onLiveEvent: handleLiveRoomEvent
    });
    await Relay.publish(code, {
      type: 'create',
      memberId: state.memberId,
      nickname: nick
    });
    updateUrlRoomParam(code);
    renderPartyView();
    showToast(`🎉 已建立雲端同樂房 #${code}！快複製連結給同學`);
    return activeRoom;
  } catch (err) {
    showToast(`無法建立房間：${err.message}`);
    return null;
  }
}

async function joinPartyRoom(code) {
  const cleanCode = String(code || '').trim();
  if (!cleanCode || !/^\d{4,6}$/.test(cleanCode)) {
    showToast('請輸入 4~6 位數房號（例如 8824）');
    return null;
  }
  const nick = (partyNicknameInput.value || state.nickname || '神秘同學').trim().slice(0, 16);
  state.nickname = nick;
  saveState();
  try {
    await Relay.connect(cleanCode, {
      memberId: state.memberId,
      nickname: nick,
      onUpdate: applyRoomState,
      onLiveEvent: handleLiveRoomEvent
    });
    await Relay.publish(cleanCode, {
      type: 'join',
      memberId: state.memberId,
      nickname: nick
    });
    updateUrlRoomParam(cleanCode);
    renderPartyView();
    showToast(`👋 已加入同樂房間 #${cleanCode}！`);
    return activeRoom;
  } catch (err) {
    showToast(`加入失敗：${err.message}`);
    return null;
  }
}

async function shareVideoToRoom(videoId) {
  const video = videoByIdMap.get(videoId);
  if (!video) return;
  const act = actressByIdMap.get(video.actressId);

  if (!activeRoom) {
    const room = await createPartyRoom();
    if (!room) return;
  }

  try {
    await Relay.publish(activeRoom.code, {
      type: 'share',
      memberId: state.memberId,
      nickname: state.nickname,
      video: {
        id: video.id,
        code: video.code,
        title: video.title,
        subtitle: video.subtitle,
        actressId: video.actressId,
        actressName: act?.name || '',
        actressJaName: act?.jaName || '',
        studio: video.studio,
        duration: video.duration,
        backdrop: video.backdrop,
        coverIndex: video.coverIndex || 0,
        coverBadge: video.coverBadge || '人氣必看',
        links: video.links
      }
    });
    switchView('party');
    showToast(`📺 已推送「${act?.name}・${video.code}」給房內所有同學！`);
  } catch (err) {
    showToast(`推送失敗：${err.message}`);
  }
}

async function sendRoomChat(text) {
  if (!activeRoom || !text.trim()) return;
  try {
    await Relay.publish(activeRoom.code, {
      type: 'chat',
      memberId: state.memberId,
      nickname: state.nickname,
      text: text.trim()
    });
  } catch {
    showToast('訊息送出失敗');
  }
}

function renderPartyView() {
  partyNicknameInput.value = state.nickname;
  if (!activeRoom) {
    partyLobbyEl.classList.remove('hidden');
    partyRoomViewEl.classList.add('hidden');
    return;
  }

  partyLobbyEl.classList.add('hidden');
  partyRoomViewEl.classList.remove('hidden');

  roomCodeDisplayEl.textContent = activeRoom.code;
  roomMemberCountEl.textContent = activeRoom.members?.length || 1;
  roomFireTotalEl.textContent = activeRoom.totalFires || 0;

  // 成員戰績列表
  partyMembersListEl.innerHTML = (activeRoom.members || [])
    .map((m, idx) => {
      const isMe = m.id === state.memberId;
      const crown = idx === 0 && m.fires > 0 ? '👑 ' : '';
      return `<span class="member-chip ${isMe ? 'me' : ''}">${crown}${escapeHtml(m.nickname)} <span>💦${m.fires || 0}</span></span>`;
    })
    .join('');

  // 共享影片大螢幕
  const sv = activeRoom.sharedVideo;
  if (!sv) {
    partySharedVideoEl.innerHTML = `
      <div class="empty-state" style="padding:36px 16px;">
        <div style="font-size:38px; margin-bottom:8px;">📺</div>
        <div style="font-weight:700; color:#fff; margin-bottom:6px;">大螢幕目前空著，還沒推片！</div>
        <div style="font-size:13px;">點右上「🎲 隨機推一部給大家」或在任何片單按「📺」推給同學一起看</div>
      </div>
    `;
  } else {
    const fullVideo = videoByIdMap.get(sv.id) || sv;
    const fireCnt = getDisplayFireCount(sv.id);
    const firedMe = isVideoFiredByMe(sv.id);
    partySharedVideoEl.innerHTML = `
      <div class="party-shared-box">
        <div class="party-shared-poster" data-action="open-detail" data-id="${sv.id}" style="cursor:pointer;">
          <img class="card-poster-bg" src="${escapeHtml(sv.backdrop || 'assets/mood-idol.jpg')}" alt="" />
          ${videoCoverImgTag(fullVideo, 'card-poster-portrait')}
          <div class="card-poster-vignette"></div>
          <div class="cover-dvd-spine">
            <span class="cover-ribbon">📺 ${escapeHtml(sv.sharedBy || '同學')} 推薦</span>
            <span class="cover-big-name">${escapeHtml(sv.actressName || '')}</span>
            <span class="cover-sub-edition">${escapeHtml(sv.code || '')} ・ ${escapeHtml(sv.studio || '')}</span>
          </div>
          <div class="poster-play-btn">▶</div>
        </div>

        <div>
          <div style="font-size:18px; font-weight:900; margin-bottom:4px;">${escapeHtml(sv.title)}</div>
          <div style="font-size:13px; color:var(--text-muted); margin-bottom:12px;">
            主演：${escapeHtml(sv.actressName)}（${escapeHtml(sv.actressJaName || '')}） ・ ⏱ ${escapeHtml(sv.duration || '')}
          </div>
          <div class="hero-cta-row">
            <a class="btn btn-primary" href="${escapeHtml(sv.links?.watch || '#')}" target="_blank" rel="noopener noreferrer">▶ 一起前往看片</a>
            <button class="btn btn-fire ${firedMe ? 'fired' : ''}" data-action="fire-video" data-id="${sv.id}">💦 已發射 (${fireCnt})</button>
            <button class="btn btn-secondary" data-action="open-detail" data-id="${sv.id}">🖼️ 換封面 / 更多連結</button>
          </div>
        </div>
      </div>
    `;
  }

  // 聊天與播報訊息
  const msgs = activeRoom.messages || [];
  partyMessagesEl.innerHTML = msgs
    .map(
      (m) => `
      <div class="chat-msg type-${escapeHtml(m.type || 'chat')}">
        ${m.type === 'chat' ? `<span class="chat-author">${escapeHtml(m.nickname)}:</span>` : `<span class="chat-author">${escapeHtml(m.nickname)}</span>`}
        <span>${escapeHtml(m.text)}</span>
      </div>
    `
    )
    .join('');
  partyMessagesEl.scrollTop = partyMessagesEl.scrollHeight;
}

/* 1. 頂部女優頭像橫排 */
function renderActressStories() {
  const favSet = new Set(state.favoriteActressIds);
  const ordered = [
    ...ACTRESSES.filter((a) => favSet.has(a.id)),
    ...ACTRESSES.filter((a) => !favSet.has(a.id)).slice(0, 22)
  ];

  actressStoriesEl.innerHTML = ordered
    .map((act) => {
      const selected = favSet.has(act.id);
      return `
        <button class="story-item ${selected ? 'selected' : ''}" data-action="toggle-fav-actress" data-actress-id="${act.id}" title="${escapeHtml(act.name)}">
          <div class="story-ring">
            <div class="story-avatar" style="background: linear-gradient(135deg, ${act.accent[0]}, ${act.accent[1]});">
              <span>${escapeHtml(act.name.slice(0, 1))}</span>
              ${photoImgTag(act.id, '', act.name)}
            </div>
            ${selected ? '<span class="story-heart">♥</span>' : ''}
          </div>
          <span class="story-name">${escapeHtml(act.name)}</span>
        </button>
      `;
    })
    .join('');
}

/* 2. 滿版主推 Hero */
function renderHero(topPick) {
  if (!topPick) {
    heroPickEl.innerHTML = `<div class="empty-state" style="width:100%;">目前沒有可顯示的影片。</div>`;
    return;
  }

  const act = topPick.actress;
  const isSaved = state.watchlistIds.includes(topPick.id);
  const isFav = state.favoriteActressIds.includes(topPick.actressId);
  const fireCnt = getDisplayFireCount(topPick.id);
  const firedMe = isVideoFiredByMe(topPick.id);

  heroPickEl.innerHTML = `
    <img class="hero-bg-img" src="${escapeHtml(topPick.backdrop)}" alt="" />
    <div class="hero-scrim"></div>
    <div class="hero-inner">
      <div>
        <div class="hero-badges">
          <span class="match-badge">🔥 今日主推 #1 ・ ${topPick.matchPercent}% 契合</span>
          <span class="pill-dark">${escapeHtml(topPick.code)}</span>
          <span class="pill-dark">⏱ ${escapeHtml(topPick.duration)}</span>
        </div>
        <div class="hero-actress-line">${escapeHtml(act?.name || '')}（${escapeHtml(act?.jaName || '')}） ・ ${escapeHtml(topPick.studio)}</div>
        <h1 class="hero-title">${escapeHtml(topPick.title)}</h1>
        <p class="hero-one-liner">💡 ${escapeHtml(topPick.reasons[0])} — ${escapeHtml(topPick.summary)}</p>
        <div class="hero-cta-row">
          <a class="btn btn-primary btn-lg" href="${escapeHtml(topPick.links.watch)}" target="_blank" rel="noopener noreferrer">▶ 立即前往找片</a>
          <button class="btn btn-fire btn-lg ${firedMe ? 'fired' : ''}" data-action="fire-video" data-id="${topPick.id}">💦 已發射 ${fireCnt > 0 ? `(${fireCnt})` : ''}</button>
          <button class="btn btn-glass" data-action="share-to-room" data-id="${topPick.id}">📺 推給同學看</button>
          <button class="btn btn-glass" data-action="toggle-watchlist" data-id="${topPick.id}">${isSaved ? '★ 已收藏' : '☆ 收藏'}</button>
        </div>
      </div>

      <div class="hero-portrait-frame" style="background: linear-gradient(135deg, ${topPick.gradient[0]}, ${topPick.gradient[1]});" data-action="open-detail" data-id="${topPick.id}">
        <div class="hero-portrait-fallback">${escapeHtml(act?.name?.slice(0, 1) || '')}</div>
        ${videoCoverImgTag(topPick, '')}
        <div class="hero-portrait-caption">
          <span>${escapeHtml(act?.name || '')}</span>
          <span>${isFav ? '❤️' : '🤍'}</span>
        </div>
      </div>
    </div>
  `;
}

/* 3. DVD 視覺封面影片卡（含 💦 已發射 + 📺 推給同學） */
function renderVideoCard(video) {
  const act = video.actress;
  const displayActress = act?.name || video.actressDisplayOverride || '備忘錄番號';
  const isSaved = state.watchlistIds.includes(video.id);
  const fireCnt = getDisplayFireCount(video.id);
  const firedMe = isVideoFiredByMe(video.id);

  return `
    <article class="video-card">
      <div class="card-poster" data-action="open-detail" data-id="${video.id}">
        <img class="card-poster-bg" src="${escapeHtml(video.backdrop)}" alt="" loading="lazy" />
        ${videoCoverImgTag(video, 'card-poster-portrait')}
        <div class="card-poster-vignette"></div>
        <div class="poster-top-bar">
          <span class="match-badge">${video.matchPercent}% 推薦</span>
          <span class="code-badge">${escapeHtml(video.code)}</span>
        </div>
        <div class="cover-dvd-spine">
          <span class="cover-ribbon">${escapeHtml(video.coverBadge || '真實作品')}</span>
          <span class="cover-big-name">${escapeHtml(displayActress)}</span>
          <span class="cover-sub-edition">${escapeHtml(video.subtitle || '')}</span>
        </div>
        <div class="poster-play-btn" aria-hidden="true">▶</div>
        <div class="poster-bottom-bar">
          <span>${escapeHtml(video.studio)}</span>
          <span>${escapeHtml(video.releaseDate || video.duration)}</span>
        </div>
      </div>

      <div class="card-footer">
        <div class="card-actress-row">
          <div class="mini-avatar" style="background: linear-gradient(135deg, ${video.gradient[0]}, ${video.gradient[1]});">
            <span>${escapeHtml(displayActress.slice(0, 1))}</span>
            ${act ? photoImgTag(video.actressId, '', displayActress) : ''}
          </div>
          <div class="card-actress-meta">
            <div class="card-actress-name" ${act ? `data-action="filter-by-actress" data-name="${escapeHtml(act.name)}"` : ''}>${escapeHtml(displayActress)}</div>
            <div class="card-title-short" title="${escapeHtml(video.title)}">${escapeHtml(video.title)}</div>
          </div>
        </div>

        <div class="card-btn-row">
          <a class="btn btn-primary card-watch-btn" href="${escapeHtml(video.links.watch)}" target="_blank" rel="noopener noreferrer">▶ 看片</a>
          <button class="btn btn-fire ${firedMe ? 'fired' : ''}" style="padding:7px 9px; font-size:12px;" data-action="fire-video" data-id="${video.id}" title="已發射💦">💦 ${fireCnt > 0 ? fireCnt : '發射'}</button>
          <button class="btn btn-secondary icon-action-btn" data-action="share-to-room" data-id="${video.id}" title="推到多人房間給同學看">📺</button>
          <button class="btn ${isSaved ? 'btn-gold' : 'btn-secondary'} icon-action-btn" data-action="toggle-watchlist" data-id="${video.id}" title="收藏">${isSaved ? '★' : '☆'}</button>
          <button class="btn btn-secondary icon-action-btn" data-action="open-detail" data-id="${video.id}" title="換封面與更多片源連結">⋯</button>
        </div>
      </div>
    </article>
  `;
}

function renderDailyView() {
  renderActressStories();
  const allRecs = getRecommendationsForActiveDate();
  const heroPick = allRecs.find((v) => v.actress) || allRecs[0];
  renderHero(heroPick);

  const query = videoSearchQuery.trim().toLowerCase();
  const basePool = allRecs.filter((v) => v.id !== heroPick?.id);
  const list = basePool.filter((v) => {
    if (!query) return true;
    return [v.title, v.code, v.studio, v.actress?.name || '', v.actress?.jaName || '', v.actress?.romaji || '', ...v.tags]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  if (list.length === 0) {
    dailyGridEl.innerHTML = `<div class="empty-state">找不到「${escapeHtml(videoSearchQuery)}」相關影片。</div>`;
    loadMoreWrap.classList.add('hidden');
    return;
  }

  const visibleList = list.slice(0, dailyVisibleLimit);
  dailyGridEl.innerHTML = visibleList.map(renderVideoCard).join('');

  const remaining = list.length - visibleList.length;
  if (remaining > 0) {
    loadMoreWrap.classList.remove('hidden');
    btnLoadMore.textContent = `載入更多影片（還有 ${remaining} 部）`;
  } else {
    loadMoreWrap.classList.add('hidden');
  }
}

/* 4. 🔮 每日一籤 */
function renderFortuneView() {
  const history = state.fortuneHistory || [];
  if (!currentFortune && history.length > 0) currentFortune = history[0];

  if (!currentFortune) {
    fortuneResultEl.innerHTML = `
      <div class="fortune-placeholder">
        <div class="fortune-placeholder-icon">🎋</div>
        <h3>寫一句今天的心情</h3>
        <p style="margin-top:6px;">立即抽出今日運勢 ＋ 直接推薦一支專屬女優影片！</p>
      </div>
    `;
  } else {
    const f = currentFortune;
    const v = videoByIdMap.get(f.video.id) || f.video;
    const act = actressByIdMap.get(v.actressId) || f.video.actress;
    const fireCnt = getDisplayFireCount(v.id);
    const firedMe = isVideoFiredByMe(v.id);

    fortuneResultEl.innerHTML = `
      <div class="fortune-result-card">
        <div class="fortune-top-bar">
          <span class="fortune-tier ${escapeHtml(f.tier.badge)}">🎋 ${escapeHtml(f.tier.level)}</span>
          <span class="pill-dark">📅 ${escapeHtml(f.dateKey)}</span>
        </div>

        <div class="fortune-poem">「${escapeHtml(f.poem)}」</div>
        <p class="fortune-paragraph">${escapeHtml(f.fortuneParagraph)}</p>

        <div class="fortune-lucky-row">
          <span class="lucky-pill">🎨 幸運色：${escapeHtml(f.luckyColor)}</span>
          <span class="lucky-pill">✨ 關鍵字：${escapeHtml(f.luckyKeyword)}</span>
        </div>

        <div class="fortune-pick-card">
          <div class="fortune-pick-thumb" style="background: linear-gradient(135deg, ${v.gradient[0]}, ${v.gradient[1]});" data-action="open-detail" data-id="${v.id}">
            <img src="${escapeHtml(v.backdrop)}" alt="" style="filter:brightness(0.75);" />
            ${videoCoverImgTag(v, 'actress-poster-photo')}
            <div class="actress-poster-scrim"></div>
            <span class="code-badge" style="position:absolute; bottom:8px; left:8px; z-index:2;">${escapeHtml(v.code)}</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:7px;">
            <div style="font-size:12px; color:#fcd34d; font-weight:800;">🔮 今日命定推薦：${escapeHtml(act?.name || '')}</div>
            <div style="font-size:16px; font-weight:800; line-height:1.3;">${escapeHtml(v.title)}</div>
            <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(act?.traits?.style || '')} ・ ${escapeHtml(act?.traits?.body || '')} ・ ${escapeHtml(v.duration)}</div>
            <div class="hero-cta-row" style="margin-top:4px;">
              <a class="btn btn-primary btn-sm" href="${escapeHtml(v.links.watch)}" target="_blank" rel="noopener noreferrer">▶ 立即看片</a>
              <button class="btn btn-fire btn-sm ${firedMe ? 'fired' : ''}" data-action="fire-video" data-id="${v.id}">💦 已發射 ${fireCnt > 0 ? `(${fireCnt})` : ''}</button>
              <button class="btn btn-secondary btn-sm" data-action="share-to-room" data-id="${v.id}">📺 推給同學</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (history.length > 0) {
    fortuneHistorySection.classList.remove('hidden');
    fortuneHistoryList.innerHTML = history
      .map(
        (item, idx) => `
        <div class="history-card" data-action="load-fortune-history" data-index="${idx}">
          <div style="display:flex; justify-content:space-between; font-size:12px; color:var(--text-muted); margin-bottom:4px;">
            <span>${escapeHtml(item.dateKey)}</span>
            <span style="color:#fcd34d; font-weight:800;">${escapeHtml(item.tier.level)}</span>
          </div>
          <div style="font-size:13px; font-weight:700; margin-bottom:4px;">「${escapeHtml(item.userInput.slice(0, 26))}${item.userInput.length > 26 ? '…' : ''}」</div>
          <div style="font-size:12px; color:#fda4af;">👉 ${escapeHtml(item.video.actress?.name || '')}（${escapeHtml(item.video.code)}）</div>
        </div>
      `
      )
      .join('');
  } else {
    fortuneHistorySection.classList.add('hidden');
  }
}

function executeFortuneDraw(inputText) {
  const dateKey = formatDateKey(getActiveDate());
  const result = drawDailyFortune({
    userInput: inputText,
    dateKey,
    videos: VIDEOS,
    actresses: ACTRESSES,
    favoriteActressIds: state.favoriteActressIds
  });
  currentFortune = result;
  if (!Array.isArray(state.fortuneHistory)) state.fortuneHistory = [];
  state.fortuneHistory = [
    result,
    ...state.fortuneHistory.filter((h) => !(h.dateKey === result.dateKey && h.userInput === result.userInput))
  ].slice(0, 8);
  saveState();
  renderFortuneView();
  showToast(`🎋 抽出「${result.tier.level}」・命定女優：${result.video.actress?.name}`);
}

/* 5. ❤️ 選女優 */
const QUICK_TRAITS = [
  { val: 'ALL', label: `全部 ${ACTRESSES.length}` },
  { val: 'FAV', label: '❤️ 已喜歡' },
  { val: '偶像甜美', label: '🍬 偶像甜美' },
  { val: '高冷氣質', label: '❄️ 高冷氣質' },
  { val: '清新自然', label: '🌿 清新自然' },
  { val: '成熟御姐', label: '🍷 成熟御姐' },
  { val: '混血立體', label: '✨ 混血立體' },
  { val: '辣妹時尚', label: '🔥 辣妹時尚' },
  { val: '高挑長腿', label: '👠 高挑長腿' },
  { val: '嬌小可愛', label: '🎀 嬌小可愛' },
  { val: '豐滿曲線', label: '💎 豐滿曲線' },
  { val: '新生代人氣', label: '🌟 新生代' },
  { val: '傳奇經典', label: '👑 傳奇經典' }
];

function renderActressesView() {
  quickTraitBarEl.innerHTML = QUICK_TRAITS.map(
    (item) =>
      `<button class="quick-pill ${quickFilterValue === item.val ? 'active' : ''}" data-action="quick-trait" data-val="${escapeHtml(item.val)}">${escapeHtml(item.label)}</button>`
  ).join('');

  traitGroupsEl.innerHTML = TRAIT_CATEGORIES.map((cat) => {
    const opts = cat.options
      .map((opt) => {
        const count = ACTRESSES.filter((a) => a.traits[cat.key] === opt).length;
        const active = selectedTraits[cat.key] === opt;
        return `<button class="trait-btn ${active ? 'active' : ''}" data-action="select-trait" data-cat="${cat.key}" data-val="${escapeHtml(opt)}">${escapeHtml(opt)} (${count})</button>`;
      })
      .join('');
    return `<div class="trait-group-row"><div class="trait-group-label">${escapeHtml(cat.label)}</div><div class="trait-options">${opts}</div></div>`;
  }).join('');

  const query = actressSearchQuery.trim().toLowerCase();
  const filtered = ACTRESSES.filter((a) => {
    if ((showFavActressesOnly || quickFilterValue === 'FAV') && !state.favoriteActressIds.includes(a.id)) {
      return false;
    }
    if (quickFilterValue !== 'ALL' && quickFilterValue !== 'FAV') {
      if (!Object.values(a.traits).includes(quickFilterValue)) return false;
    }
    for (const cat of TRAIT_CATEGORIES) {
      if (selectedTraits[cat.key] && a.traits[cat.key] !== selectedTraits[cat.key]) return false;
    }
    if (!query) return true;
    return [a.name, a.jaName, a.romaji, a.studio, ...a.tags].join(' ').toLowerCase().includes(query);
  });

  actressMatchCountEl.textContent = filtered.length;

  if (filtered.length === 0) {
    actressGridEl.innerHTML = `<div class="empty-state">沒有符合條件的女優，點上方「全部 ${ACTRESSES.length}」重置。</div>`;
    return;
  }

  actressGridEl.innerHTML = filtered
    .map((act) => {
      const isFav = state.favoriteActressIds.includes(act.id);
      const count = VIDEOS.filter((v) => v.actressId === act.id).length;
      return `
        <article class="actress-poster-card ${isFav ? 'favorited' : ''}" data-action="toggle-fav-actress" data-actress-id="${act.id}">
          <img class="actress-poster-bg" src="${escapeHtml(act.backdrop)}" alt="" loading="lazy" />
          <div class="actress-poster-letter">${escapeHtml(act.name.slice(0, 1))}</div>
          ${photoImgTag(act.id, 'actress-poster-photo', act.name)}
          <div class="actress-poster-scrim"></div>

          <button class="actress-fav-fab ${isFav ? 'active' : ''}" data-action="toggle-fav-actress" data-actress-id="${act.id}" aria-label="喜歡">${isFav ? '♥' : '♡'}</button>

          <div class="actress-poster-content">
            <div class="actress-poster-name">${escapeHtml(act.name)}</div>
            <div class="actress-poster-tags">
              <span class="tiny-tag">${escapeHtml(act.traits.style)}</span>
              <span class="tiny-tag">${escapeHtml(act.traits.body)}</span>
            </div>
            <div class="actress-poster-actions">
              ${count > 0
                ? `<button class="btn btn-primary" data-action="filter-by-actress" data-name="${escapeHtml(act.name)}">▶ 看片 (${count})</button>`
                : `<a class="btn btn-primary" href="${escapeHtml(act.links.watchSearch)}" target="_blank" rel="noopener noreferrer" data-stop="true">🔍 搜她番號</a>`
              }
              <a class="btn btn-glass" href="${escapeHtml(act.links.photos)}" target="_blank" rel="noopener noreferrer" data-stop="true" title="搜尋女優照片">📷</a>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

/* 6. ⭐ 我的收藏 */
function renderWatchlistView() {
  const recMap = new Map(getRecommendationsForActiveDate().map((r) => [r.id, r]));
  const saved = state.watchlistIds.map((id) => recMap.get(id)).filter(Boolean);

  if (saved.length === 0) {
    watchlistGridEl.innerHTML = `<div class="empty-state">還沒收藏任何影片，看到喜歡的點一下 ☆ 就會收在這裡！</div>`;
    return;
  }
  watchlistGridEl.innerHTML = saved.map(renderVideoCard).join('');
}

/* 7. 影片詳情 + 封面網址設定 + 全部片源連結 */
function openVideoDetail(videoId) {
  const video = getRecommendationsForActiveDate().find((v) => v.id === videoId) || videoByIdMap.get(videoId);
  if (!video) return;
  const act = actressByIdMap.get(video.actressId);
  const displayActress = act?.name || video.actressDisplayOverride || '備忘錄收藏番號';
  const isSaved = state.watchlistIds.includes(video.id);
  const isFav = act ? state.favoriteActressIds.includes(video.actressId) : false;
  const fireCnt = getDisplayFireCount(video.id);
  const firedMe = isVideoFiredByMe(video.id);

  modalBody.innerHTML = `
    <div class="modal-hero" style="background: linear-gradient(135deg, ${video.gradient[0]}, ${video.gradient[1]});">
      <img class="card-poster-bg" src="${escapeHtml(video.backdrop)}" alt="" />
      ${videoCoverImgTag(video, 'card-poster-portrait')}
      <div class="card-poster-vignette"></div>
      <div class="cover-dvd-spine">
        <span class="cover-ribbon">${escapeHtml(video.coverBadge || '真實作品')}</span>
        <span class="cover-big-name">${escapeHtml(displayActress)}</span>
        <span class="cover-sub-edition">${escapeHtml(video.code)}</span>
      </div>
      <div class="poster-bottom-bar" style="bottom:14px; left:14px; right:14px;">
        <span class="match-badge">${video.matchPercent || 92}% 契合</span>
        <span class="code-badge">${escapeHtml(video.code)} ・ ${escapeHtml(video.releaseDate || video.duration)}</span>
      </div>
    </div>

    <div style="font-size:14px; color:#fda4af; font-weight:700; margin-bottom:4px;">
      ${escapeHtml(displayActress)}${act?.jaName ? `（${escapeHtml(act.jaName)}）` : ''} ・ ${escapeHtml(video.studio)} ・ ${escapeHtml(video.releaseDate || '')}
    </div>
    <h2 id="modal-title" style="font-size:20px; margin-bottom:8px;">${escapeHtml(video.title)}</h2>
    <p style="font-size:13px; color:var(--text-muted); margin-bottom:14px;">${escapeHtml(video.summary)}</p>

    <div class="modal-links-grid">
      <a class="btn btn-primary" href="${escapeHtml(video.links.watch)}" target="_blank" rel="noopener noreferrer">▶ Google 立即找片</a>
      <a class="btn btn-gold" href="${escapeHtml(video.links.fanza)}" target="_blank" rel="noopener noreferrer">🎬 FANZA 正版片單</a>
      <a class="btn btn-secondary" href="${escapeHtml(video.links.coverSearch || act?.links?.photos || video.links.watch)}" target="_blank" rel="noopener noreferrer">🖼️ 找這部片的封面圖</a>
      ${act ? `<a class="btn btn-secondary" href="${escapeHtml(act.links.photos)}" target="_blank" rel="noopener noreferrer">📸 看「${escapeHtml(act.name)}」寫真</a>` : `<a class="btn btn-secondary" href="${escapeHtml(video.links.youtube)}" target="_blank" rel="noopener noreferrer">🔎 YouTube 相關搜尋</a>`}
    </div>

    <div class="hero-cta-row">
      <button class="btn btn-fire btn-sm ${firedMe ? 'fired' : ''}" data-action="fire-video" data-id="${video.id}">💦 已發射 (${fireCnt})</button>
      <button class="btn btn-secondary btn-sm" data-action="share-to-room" data-id="${video.id}">📺 推給同學看</button>
      <button class="btn btn-secondary btn-sm" data-action="toggle-watchlist" data-id="${video.id}">${isSaved ? '★ 已收藏' : '☆ 收藏'}</button>
      ${act ? `<button class="btn btn-secondary btn-sm" data-action="toggle-fav-actress" data-actress-id="${video.actressId}">${isFav ? '❤️ 已喜歡女優' : '🤍 喜歡女優'}</button>` : ''}
    </div>

    <div class="custom-photo-box">
      <input id="custom-cover-input" type="url" placeholder="貼上這部片的封面圖網址（套用後同學也會同步看到！）" value="${escapeHtml(hasCustomVideoCover(video.id) ? getVideoCoverPhoto(video) : '')}" />
      <button class="btn btn-sm btn-primary" data-action="save-custom-cover" data-id="${video.id}">套用封面</button>
    </div>
    ${act ? `
    <div class="custom-photo-box" style="border-top:none; padding-top:8px; margin-top:4px;">
      <input id="custom-photo-input" type="url" placeholder="或貼上「${escapeHtml(act.name)}」大頭照網址" value="${escapeHtml(getPhotoUrl(video.actressId))}" />
      <button class="btn btn-sm btn-secondary" data-action="save-custom-photo" data-actress-id="${video.actressId}">換女優照</button>
    </div>` : ''}
  `;

  videoModal.classList.remove('hidden');
}

function render() {
  renderHeaderMeta();
  if (currentView === 'daily') renderDailyView();
  if (currentView === 'party') renderPartyView();
  if (currentView === 'fortune') renderFortuneView();
  if (currentView === 'actresses') renderActressesView();
  if (currentView === 'watchlist') renderWatchlistView();
}

// Event Listeners
navTabs.forEach((tab) => tab.addEventListener('click', () => switchView(tab.dataset.view)));

document.getElementById('btn-my-fire-stats').addEventListener('click', () => {
  const topEntry = Object.entries(state.firedCounts || {}).sort((a, b) => b[1] - a[1])[0];
  if (!topEntry) {
    showToast('💦 目前還沒發射紀錄，快挑一部喜歡的按下 💦 吧！');
    return;
  }
  const topVid = videoByIdMap.get(topEntry[0]);
  const topAct = topVid ? actressByIdMap.get(topVid.actressId) : null;
  showToast(`💦 累計 ${state.myTotalFires} 發！最常看：${topAct?.name || ''}（${topEntry[1]} 發）`);
});

document.getElementById('btn-prev-day').addEventListener('click', () => {
  dayOffset -= 1;
  shuffleOffset = 0;
  render();
});
document.getElementById('btn-today').addEventListener('click', () => {
  dayOffset = 0;
  shuffleOffset = 0;
  render();
  showToast('已切回今日推薦');
});
document.getElementById('btn-next-day').addEventListener('click', () => {
  dayOffset += 1;
  shuffleOffset = 0;
  render();
});
document.getElementById('btn-shuffle').addEventListener('click', () => {
  shuffleOffset += 1;
  render();
  showToast('🎲 已換一批今日推薦！');
});

videoSearchInput.addEventListener('input', (e) => {
  videoSearchQuery = e.target.value;
  dailyVisibleLimit = 24;
  renderDailyView();
});

btnLoadMore.addEventListener('click', () => {
  dailyVisibleLimit += 24;
  renderDailyView();
});

// Party Events
document.getElementById('btn-create-room').addEventListener('click', createPartyRoom);
document.getElementById('btn-join-room').addEventListener('click', () => joinPartyRoom(partyCodeInput.value));
partyCodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') joinPartyRoom(partyCodeInput.value);
});

document.getElementById('btn-copy-invite').addEventListener('click', async () => {
  if (!activeRoom) return;
  const isLocal = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/i.test(window.location.hostname);
  const base = isLocal && serverPublicUrl ? serverPublicUrl : `${window.location.origin}${window.location.pathname.replace(/\/$/, '')}`;
  const inviteUrl = `${base}/?room=${activeRoom.code}`;
  try {
    await navigator.clipboard.writeText(inviteUrl);
    showToast(`📋 已複製公開邀請連結！直接丟給同學即可進房 #${activeRoom.code}`);
  } catch {
    prompt('請複製以下公開邀請連結傳給同學：', inviteUrl);
  }
});

document.getElementById('btn-leave-room').addEventListener('click', () => {
  stopRoomPolling();
  activeRoom = null;
  updateUrlRoomParam('');
  renderHeaderMeta();
  renderPartyView();
  showToast('已離開同樂房間');
});

document.getElementById('btn-party-random-share').addEventListener('click', () => {
  const recs = getRecommendationsForActiveDate();
  const pick = recs[Math.floor(Math.random() * Math.min(recs.length, 40))];
  if (pick) shareVideoToRoom(pick.id);
});

partyChatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const txt = partyChatInput.value.trim();
  if (!txt) return;
  partyChatInput.value = '';
  sendRoomChat(txt);
});

document.querySelectorAll('.react-chip').forEach((btn) => {
  btn.addEventListener('click', () => sendRoomChat(btn.dataset.react || ''));
});

// Fortune Events
document.getElementById('btn-draw-fortune').addEventListener('click', () => {
  const text = fortuneInputEl.value.trim();
  if (!text) {
    showToast('先寫一句心情或點上面的標籤吧！');
    fortuneInputEl.focus();
    return;
  }
  executeFortuneDraw(text);
});

document.getElementById('btn-random-fortune').addEventListener('click', () => {
  const moods = [
    '隨緣盲抽，期待今晚的命定驚喜',
    '下雨夜晚想看溫柔療癒純愛',
    '想看高顏值都會氣質長腿女神',
    '週末夜晚想看華麗又刺激的企劃',
    '深夜微醺想看演技派劇情作'
  ];
  const pick = moods[Math.floor(Math.random() * moods.length)];
  fortuneInputEl.value = pick;
  executeFortuneDraw(`${pick} #${Math.floor(Math.random() * 90 + 10)}`);
});

document.getElementById('btn-clear-fortune-history').addEventListener('click', () => {
  state.fortuneHistory = [];
  currentFortune = null;
  saveState();
  renderFortuneView();
  showToast('已清空紀錄');
});

document.querySelectorAll('.prompt-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    fortuneInputEl.value = chip.dataset.prompt || '';
    executeFortuneDraw(fortuneInputEl.value);
  });
});

// Actress Filter Events
document.getElementById('btn-toggle-advanced').addEventListener('click', () => {
  advancedTraitPanelEl.classList.toggle('hidden');
});

actressSearchInput.addEventListener('input', (e) => {
  actressSearchQuery = e.target.value;
  renderActressesView();
});

chkFavOnlyEl.addEventListener('change', (e) => {
  showFavActressesOnly = e.target.checked;
  renderActressesView();
});

document.getElementById('btn-clear-traits').addEventListener('click', () => {
  selectedTraits = { style: '', body: '', specialty: '', era: '' };
  quickFilterValue = 'ALL';
  showFavActressesOnly = false;
  chkFavOnlyEl.checked = false;
  actressSearchQuery = '';
  actressSearchInput.value = '';
  renderActressesView();
});

document.getElementById('btn-reset-dismissed').addEventListener('click', () => {
  state.dismissedIds = [];
  saveState();
  render();
  showToast('已還原隱藏影片');
});

document.getElementById('btn-close-modal').addEventListener('click', () => videoModal.classList.add('hidden'));
videoModal.addEventListener('click', (e) => {
  if (e.target === videoModal) videoModal.classList.add('hidden');
});

// Global Delegated Clicks
document.body.addEventListener('click', async (e) => {
  if (e.target.closest('[data-stop="true"]')) return;
  const target = e.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;

  if (action === 'goto-daily') {
    switchView('daily');
    return;
  }
  if (action === 'goto-actresses') {
    switchView('actresses');
    return;
  }
  if (action === 'open-detail') {
    openVideoDetail(target.dataset.id);
    return;
  }
  if (action === 'fire-video') {
    e.stopPropagation();
    const rect = target.getBoundingClientRect();
    triggerFire(target.dataset.id, e.clientX || rect.left + rect.width / 2, e.clientY || rect.top);
    return;
  }
  if (action === 'share-to-room') {
    e.stopPropagation();
    shareVideoToRoom(target.dataset.id);
    return;
  }
  if (action === 'toggle-watchlist') {
    e.stopPropagation();
    const id = target.dataset.id;
    const added = toggleArrayItem(state.watchlistIds, id);
    saveState();
    render();
    if (!videoModal.classList.contains('hidden')) openVideoDetail(id);
    showToast(added ? '⭐ 已加入收藏' : '已移出收藏');
    return;
  }
  if (action === 'toggle-fav-actress') {
    e.stopPropagation();
    const actressId = target.dataset.actressId;
    const act = actressByIdMap.get(actressId);
    const added = toggleArrayItem(state.favoriteActressIds, actressId);
    saveState();
    render();
    if (!videoModal.classList.contains('hidden')) {
      const btn = modalBody.querySelector('[data-action="toggle-watchlist"]');
      if (btn) openVideoDetail(btn.dataset.id);
    }
    showToast(added ? `❤️ 已喜歡「${act?.name}」，下面立刻推她的片！` : `已取消喜歡「${act?.name}」`);
    return;
  }
  if (action === 'quick-trait') {
    quickFilterValue = target.dataset.val;
    selectedTraits = { style: '', body: '', specialty: '', era: '' };
    showFavActressesOnly = quickFilterValue === 'FAV';
    chkFavOnlyEl.checked = showFavActressesOnly;
    renderActressesView();
    return;
  }
  if (action === 'select-trait') {
    const cat = target.dataset.cat;
    const val = target.dataset.val;
    quickFilterValue = 'ALL';
    selectedTraits[cat] = selectedTraits[cat] === val ? '' : val;
    renderActressesView();
    return;
  }
  if (action === 'filter-by-actress') {
    e.stopPropagation();
    const name = target.dataset.name || '';
    videoSearchQuery = name;
    videoSearchInput.value = name;
    dailyVisibleLimit = 24;
    switchView('daily');
    showToast(`🎬 顯示「${name}」的全部推薦作品`);
    return;
  }
  if (action === 'load-fortune-history') {
    const idx = Number(target.dataset.index);
    if (state.fortuneHistory?.[idx]) {
      currentFortune = state.fortuneHistory[idx];
      fortuneInputEl.value = currentFortune.userInput;
      renderFortuneView();
    }
    return;
  }
  if (action === 'save-custom-cover') {
    const videoId = target.dataset.id;
    const input = document.getElementById('custom-cover-input');
    const url = (input?.value || '').trim();
    setCustomVideoCover(videoId, url);
    if (activeRoom && Relay) {
      Relay.publish(activeRoom.code, {
        type: 'cover',
        videoId,
        coverUrl: url,
        memberId: state.memberId,
        nickname: state.nickname
      }).catch(() => {});
    }
    render();
    openVideoDetail(videoId);
    showToast(url ? '🖼️ 已套用影片封面（全房同步）！' : '已恢復預設封面');
    return;
  }
  if (action === 'save-custom-photo') {
    const actressId = target.dataset.actressId;
    const input = document.getElementById('custom-photo-input');
    setCustomPhoto(actressId, input?.value || '');
    showToast('📷 已更新女優大頭照！');
  }
});

// Age Gate & Pre-Entry Favorite Actress Onboarding
function updateOnboardingFooter() {
  const favSet = new Set(state.favoriteActressIds);
  const selectedNames = ACTRESSES.filter((a) => favSet.has(a.id)).map((a) => a.name);
  if (selectedNames.length === 0) {
    onboardingSelectedInfoEl.textContent = '目前尚未勾選（點選你喜歡的女優，之後隨時可改）';
    btnOnboardingDone.textContent = '🔥 進入系統';
  } else {
    const preview = selectedNames.slice(0, 4).join('、') + (selectedNames.length > 4 ? ` 等 ${selectedNames.length} 位` : '');
    onboardingSelectedInfoEl.textContent = `❤️ 已選 ${selectedNames.length} 位：${preview}`;
    btnOnboardingDone.textContent = `🔥 開始推薦（已選 ${selectedNames.length} 位）`;
  }
}

function renderOnboardingModal() {
  const pills = [
    { val: 'ALL', label: `全部 ${ACTRESSES.length}` },
    { val: '偶像甜美', label: '🍬 偶像甜美' },
    { val: '高冷氣質', label: '❄️ 高冷氣質' },
    { val: '清新自然', label: '🌿 清新自然' },
    { val: '成熟御姐', label: '🍷 成熟御姐' },
    { val: '高挑長腿', label: '👠 高挑長腿' },
    { val: '嬌小可愛', label: '🎀 嬌小可愛' },
    { val: '豐滿曲線', label: '💎 豐滿曲線' },
    { val: '新生代人氣', label: '🌟 新生代' }
  ];

  onboardingPillsEl.innerHTML = pills
    .map(
      (p) =>
        `<button type="button" class="quick-pill ${onboardingTraitFilter === p.val ? 'active' : ''}" data-onboard-pill="${escapeHtml(p.val)}">${escapeHtml(p.label)}</button>`
    )
    .join('');

  const q = onboardingSearchQuery.trim().toLowerCase();
  const favSet = new Set(state.favoriteActressIds);
  const list = ACTRESSES.filter((a) => {
    if (onboardingTraitFilter !== 'ALL') {
      if (!Object.values(a.traits).includes(onboardingTraitFilter)) return false;
    }
    if (!q) return true;
    return [a.name, a.jaName, a.romaji, a.studio, ...a.tags].join(' ').toLowerCase().includes(q);
  });

  onboardingGridEl.innerHTML = list
    .map((a) => {
      const sel = favSet.has(a.id);
      const url = getPhotoUrl(a.id);
      return `
        <button type="button" class="onboard-tile ${sel ? 'selected' : ''}" data-onboard-actress="${a.id}">
          ${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(a.name)}" loading="lazy" />` : ''}
          <div class="onboard-tile-scrim"></div>
          <span class="onboard-check">${sel ? '♥' : '+'}</span>
          <div class="onboard-label">
            <div class="onboard-name">${escapeHtml(a.name)}</div>
            <div class="onboard-tag">${escapeHtml(a.traits.style)}</div>
          </div>
        </button>
      `;
    })
    .join('');

  updateOnboardingFooter();
}

function openOnboardingIfNeeded() {
  if (!state.onboardingDone) {
    renderOnboardingModal();
    onboardingModal.classList.remove('hidden');
  }
}

function finishOnboarding(skipped = false) {
  state.onboardingDone = true;
  saveState({ immediateCloud: true });
  onboardingModal.classList.add('hidden');
  render();
  if (!skipped && state.favoriteActressIds.length > 0) {
    showToast(`🔥 已依你挑選的 ${state.favoriteActressIds.length} 位喜好女優產生今日推薦！`);
  }
}

// Google Auth & Cloud Sync Flow
function showAuthError(msg) {
  if (!msg) {
    authErrorBox.classList.add('hidden');
    authErrorBox.textContent = '';
    return;
  }
  authErrorBox.textContent = msg;
  authErrorBox.classList.remove('hidden');
}

function openAuthModal({ canClose = false } = {}) {
  authModalCanClose = canClose;
  showAuthError('');
  btnAuthClose.classList.toggle('hidden', !canClose);
  btnAuthGuest.textContent = canClose ? '暫時不登入，繼續使用' : '先以訪客身分進入（僅存於本機）';
  const configured = Boolean(CloudAuth?.isConfigured());
  firebaseSetupBox.classList.toggle('hidden', configured);
  authModal.classList.remove('hidden');
}

function closeAuthModal() {
  authModal.classList.add('hidden');
  showAuthError('');
}

function continuePostAgeGateFlow() {
  if (!state.ageVerified) {
    ageGate.classList.remove('hidden');
    return;
  }
  if (currentGoogleUser) {
    openOnboardingIfNeeded();
    return;
  }
  if (!state.authPrompted) {
    openAuthModal({ canClose: Boolean(state.onboardingDone) });
    return;
  }
  openOnboardingIfNeeded();
}

async function handleGoogleSignInClick({ forceSelectAccount = false, fromGuest = true } = {}) {
  showAuthError('');
  if (!CloudAuth?.isConfigured()) {
    firebaseSetupBox.classList.remove('hidden');
    showAuthError('尚未設定 Firebase 專案金鑰，請先將 Firebase Console 的 firebaseConfig 貼在下方，或傳給開發助手寫入全站。');
    return;
  }

  explicitSignInFromGuest = fromGuest && !currentGoogleUser;
  btnGoogleSignin.disabled = true;
  btnGoogleSigninLabel.textContent = '正在開啟 Google 登入...';
  try {
    await CloudAuth.signInWithGoogle({ forceSelectAccount });
  } catch (err) {
    explicitSignInFromGuest = false;
    if (!err?.silent) {
      showAuthError(err?.message || 'Google 登入失敗，請稍後再試。');
      showToast(err?.message || 'Google 登入失敗');
    }
  } finally {
    btnGoogleSignin.disabled = false;
    btnGoogleSigninLabel.textContent = '使用 Google 帳號登入';
  }
}

async function handleAuthStateChange(user) {
  const isFirstCallback = !authBootResolved;
  authBootResolved = true;

  if (user) {
    const wasGuest = !currentGoogleUser;
    const guestSnapshot =
      wasGuest && explicitSignInFromGuest
        ? hydrateState(JSON.parse(JSON.stringify(state)))
        : null;
    explicitSignInFromGuest = false;

    currentGoogleUser = user;
    cloudReadyForWrite = false;
    try {
      localStorage.setItem(LAST_UID_KEY, user.uid);
    } catch {
      // ignore
    }

    // 先讀取此 Google 帳號在本機的快取讓介面不空窗
    const cachedAccountState = loadState(getAccountStorageKey(user.uid));
    cachedAccountState.ageVerified = true;
    cachedAccountState.authPrompted = true;
    replaceStateInPlace(cachedAccountState);

    closeAuthModal();
    accountModal.classList.add('hidden');
    ageGate.classList.add('hidden');
    renderAccountPill();

    // 從 Firestore 同步最新雲端紀錄
    const cloudDoc = await CloudAuth.loadCloudState(user.uid);
    let needWriteBack = false;

    if (cloudDoc) {
      let nextState = hydrateState(cloudDoc);
      nextState.ageVerified = true;
      nextState.authPrompted = true;

      const guestHasActivity =
        guestSnapshot &&
        (guestSnapshot.favoriteActressIds.length > 0 ||
          guestSnapshot.watchlistIds.length > 0 ||
          guestSnapshot.myTotalFires > 0);

      if (guestHasActivity) {
        nextState = mergeGuestIntoCloud(nextState, guestSnapshot);
        needWriteBack = true;
      }
      if ((!nextState.nickname || nextState.nickname.startsWith('深夜鑑賞家#')) && user.displayName) {
        nextState.nickname = user.displayName;
        needWriteBack = true;
      }
      replaceStateInPlace(nextState);
    } else {
      // 首次使用此 Google 帳號建立雲端檔案
      const baseNew =
        guestSnapshot &&
        (guestSnapshot.favoriteActressIds.length > 0 ||
          guestSnapshot.watchlistIds.length > 0 ||
          guestSnapshot.myTotalFires > 0)
          ? guestSnapshot
          : makeDefaultState();
      baseNew.ageVerified = true;
      baseNew.authPrompted = true;
      if ((!baseNew.nickname || baseNew.nickname.startsWith('深夜鑑賞家#')) && user.displayName) {
        baseNew.nickname = user.displayName;
      }
      replaceStateInPlace(hydrateState(baseNew));
      needWriteBack = true;
    }

    cloudReadyForWrite = true;
    saveState({ immediateCloud: needWriteBack, skipCloud: !needWriteBack });

    // 開啟即時跨裝置監聽（手機勾選女優，電腦畫面即時同步）
    CloudAuth.subscribeCloudState(user.uid, (remoteData) => {
      const next = hydrateState(remoteData);
      next.ageVerified = true;
      next.authPrompted = true;
      replaceStateInPlace(next);
      saveState({ skipCloud: true });
      render();
      if (!onboardingModal.classList.contains('hidden')) {
        if (state.onboardingDone) {
          onboardingModal.classList.add('hidden');
        } else {
          renderOnboardingModal();
        }
      }
    });

    render();
    prefetchAllPhotos(ACTRESSES, state.favoriteActressIds);

    if (state.onboardingDone) {
      onboardingModal.classList.add('hidden');
    } else {
      openOnboardingIfNeeded();
    }

    if (!isFirstCallback) {
      showToast(`☁️ 已登入 ${user.displayName || 'Google 帳號'}，雲端紀錄同步完成！`);
    }
    return;
  }

  // 未登入／已登出狀態
  const wasSignedIn = Boolean(currentGoogleUser);
  cloudReadyForWrite = false;
  currentGoogleUser = null;
  cloudSyncState = { status: 'idle', message: '', syncedAt: 0 };

  if (wasSignedIn) {
    try {
      localStorage.removeItem(LAST_UID_KEY);
    } catch {
      // ignore
    }
    const guestState = loadState(STORAGE_KEY);
    guestState.ageVerified = true;
    guestState.authPrompted = true;
    replaceStateInPlace(guestState);
    accountModal.classList.add('hidden');
    render();
    showToast('已登出 Google 帳號，切回訪客模式');
    return;
  }

  renderAccountPill();
  if (state.ageVerified) {
    continuePostAgeGateFlow();
  }
}

btnAccount.addEventListener('click', () => {
  if (currentGoogleUser) {
    renderAccountModal();
    accountModal.classList.remove('hidden');
  } else {
    openAuthModal({ canClose: true });
  }
});

btnAuthClose.addEventListener('click', () => {
  if (authModalCanClose) closeAuthModal();
});
authModal.addEventListener('click', (e) => {
  if (e.target === authModal && authModalCanClose) closeAuthModal();
});

btnGoogleSignin.addEventListener('click', () => {
  handleGoogleSignInClick({ forceSelectAccount: false, fromGuest: true });
});

btnAuthGuest.addEventListener('click', () => {
  state.authPrompted = true;
  saveState({ skipCloud: true });
  closeAuthModal();
  openOnboardingIfNeeded();
});

btnSaveFirebaseConfig.addEventListener('click', () => {
  showAuthError('');
  try {
    CloudAuth.reinitWithSnippet(firebaseConfigInput.value);
    firebaseSetupBox.classList.add('hidden');
    showToast('✅ Firebase 設定已套用！現在可點上方「使用 Google 帳號登入」');
  } catch (err) {
    showAuthError(err?.message || 'Firebase 設定解析失敗');
  }
});

btnAccountClose.addEventListener('click', () => accountModal.classList.add('hidden'));
accountModal.addEventListener('click', (e) => {
  if (e.target === accountModal) accountModal.classList.add('hidden');
});

btnSyncNow.addEventListener('click', async () => {
  if (!currentGoogleUser) return;
  btnSyncNow.disabled = true;
  btnSyncNow.textContent = '⏳ 同步中...';
  try {
    await CloudAuth.saveCloudState(currentGoogleUser.uid, serializeCloudState(state, currentGoogleUser), {
      immediate: true
    });
    const latest = await CloudAuth.loadCloudState(currentGoogleUser.uid);
    if (latest) {
      const hydrated = hydrateState(latest);
      hydrated.ageVerified = true;
      hydrated.authPrompted = true;
      replaceStateInPlace(hydrated);
      saveState({ skipCloud: true });
      render();
    }
    showToast('☁️ 雲端資料已同步完成！');
  } finally {
    btnSyncNow.disabled = false;
    btnSyncNow.textContent = '🔄 立即同步雲端資料';
  }
});

btnSwitchGoogle.addEventListener('click', async () => {
  accountModal.classList.add('hidden');
  await handleGoogleSignInClick({ forceSelectAccount: true, fromGuest: false });
});

btnSignoutGoogle.addEventListener('click', async () => {
  try {
    await CloudAuth.signOut();
  } catch (err) {
    showToast(err?.message || '登出失敗');
  }
});

onboardingSearchInput.addEventListener('input', (e) => {
  onboardingSearchQuery = e.target.value;
  renderOnboardingModal();
});

onboardingModal.addEventListener('click', (e) => {
  const pill = e.target.closest('[data-onboard-pill]');
  if (pill) {
    onboardingTraitFilter = pill.dataset.onboardPill;
    renderOnboardingModal();
    return;
  }
  const tile = e.target.closest('[data-onboard-actress]');
  if (tile) {
    const added = toggleArrayItem(state.favoriteActressIds, tile.dataset.onboardActress);
    saveState();
    tile.classList.toggle('selected', added);
    const badge = tile.querySelector('.onboard-check');
    if (badge) badge.textContent = added ? '♥' : '+';
    updateOnboardingFooter();
    renderHeaderMeta();
  }
});

btnOnboardingDone.addEventListener('click', () => finishOnboarding(false));
btnOnboardingSkip.addEventListener('click', () => finishOnboarding(true));

// 初始化 Firebase Google Auth（若已設定金鑰則等待自動還原登入狀態，否則直接走流程）
const firebaseInited = CloudAuth?.init({
  onAuthChange: handleAuthStateChange,
  onSyncStatus: (status, message, syncedAt) => {
    cloudSyncState = { status, message, syncedAt: syncedAt || cloudSyncState.syncedAt };
    renderAccountPill();
    if (!accountModal.classList.contains('hidden')) {
      renderAccountModal();
    }
  }
});

if (!state.ageVerified) {
  ageGate.classList.remove('hidden');
} else if (!firebaseInited) {
  continuePostAgeGateFlow();
} else {
  // 若離線導致 Firebase 逾時未回傳，1.8 秒後安全顯示畫面
  setTimeout(() => {
    if (!authBootResolved && state.ageVerified) {
      continuePostAgeGateFlow();
    }
  }, 1800);
}

document.getElementById('btn-age-confirm').addEventListener('click', () => {
  state.ageVerified = true;
  saveState({ skipCloud: true });
  ageGate.classList.add('hidden');
  continuePostAgeGateFlow();
});
document.getElementById('btn-age-leave').addEventListener('click', () => {
  window.location.href = 'about:blank';
});

// Countdown
function updateClock() {
  countdownTimerEl.textContent = getCountdownToMidnight(new Date());
}
updateClock();
setInterval(updateClock, 1000);

// Boot
render();
fetchBootstrapFromServer();
prefetchAllPhotos(ACTRESSES, state.favoriteActressIds);

// 若透過同學的邀請連結 (?room=XXXX) 進入，自動加入該房間！
const initRoomCode = new URLSearchParams(window.location.search).get('room');
if (initRoomCode) {
  partyCodeInput.value = initRoomCode;
  switchView('party');
  joinPartyRoom(initRoomCode);
}
})();
