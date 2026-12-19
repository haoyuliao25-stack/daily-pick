// Google 帳號登入 + Firestore 跨裝置雲端同步模組（純前端 Firebase Compat SDK）
(() => {
  const COLLECTION = 'dailypick_users';
  const CLIENT_SESSION_ID = `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  let appInstance = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let authUnsub = null;
  let snapshotUnsub = null;
  let saveTimer = null;
  let pendingSave = null;
  let lastSyncedAt = 0;

  let callbacks = {
    onAuthChange: () => {},
    onSyncStatus: () => {},
    onRemoteUpdate: () => {}
  };

  function mapAuthError(err) {
    const code = err?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { silent: true, message: '已取消 Google 登入' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        silent: false,
        message: `此網域（${window.location.hostname}）尚未加入 Firebase 授權網域，請到 Firebase Authentication → Settings → Authorized domains 新增。`
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        silent: false,
        message: '尚未在 Firebase Authentication 開啟「Google」登入方式，請先到 Firebase 後台啟用。'
      };
    }
    if (code === 'auth/invalid-api-key') {
      return { silent: false, message: 'Firebase apiKey 格式錯誤，請檢查設定碼是否完整。' };
    }
    if (code === 'auth/network-request-failed') {
      return { silent: false, message: '網路連線異常，暫時無法連接 Google 登入伺服器。' };
    }
    return { silent: false, message: err?.message || 'Google 登入失敗，請稍後再試。' };
  }

  function isReady() {
    return Boolean(auth && db);
  }

  function isConfigured() {
    return Boolean(window.DailyPickFirebaseConfig?.isConfigured());
  }

  function init(opts = {}) {
    callbacks = { ...callbacks, ...opts };

    const cfg = window.DailyPickFirebaseConfig?.getConfig();
    if (!cfg) {
      callbacks.onSyncStatus('unconfigured', '尚未設定 Firebase');
      return false;
    }
    if (!window.firebase) {
      callbacks.onSyncStatus('error', 'Firebase SDK 載入失敗，請檢查網路連線');
      return false;
    }

    try {
      if (!appInstance) {
        if (window.firebase.apps && window.firebase.apps.length > 0) {
          appInstance = window.firebase.apps[0];
        } else {
          appInstance = window.firebase.initializeApp(cfg);
        }
      }
      auth = window.firebase.auth(appInstance);
      db = window.firebase.firestore(appInstance);

      // 處理手機瀏覽器 Redirect 登入回傳結果
      auth.getRedirectResult().catch((err) => {
        const mapped = mapAuthError(err);
        if (!mapped.silent) callbacks.onSyncStatus('error', mapped.message);
      });

      if (authUnsub) authUnsub();
      authUnsub = auth.onAuthStateChanged((user) => {
        currentUser = user || null;
        if (!currentUser) {
          unsubscribeCloudState();
        }
        callbacks.onAuthChange(currentUser);
      });

      return true;
    } catch (err) {
      callbacks.onSyncStatus('error', err?.message || 'Firebase 初始化失敗');
      return false;
    }
  }

  function reinitWithSnippet(rawSnippet) {
    window.DailyPickFirebaseConfig.saveLocalOverride(rawSnippet);
    if (appInstance) {
      // 若之前曾初始化過不同專案，重新載入頁面最乾淨
      window.location.reload();
      return true;
    }
    return init(callbacks);
  }

  async function signInWithGoogle({ forceSelectAccount = false } = {}) {
    if (!isReady()) {
      const ok = init(callbacks);
      if (!ok) {
        throw new Error('尚未設定 Firebase 專案金鑰，請先貼上 firebaseConfig 設定碼。');
      }
    }

    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    if (forceSelectAccount) {
      provider.setCustomParameters({ prompt: 'select_account' });
    }

    try {
      const result = await auth.signInWithPopup(provider);
      return result.user;
    } catch (err) {
      const code = err?.code || '';
      // 手機內建瀏覽器或阻擋彈窗時自動改用 Redirect 登入
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await auth.signInWithRedirect(provider);
        return null;
      }
      const mapped = mapAuthError(err);
      const out = new Error(mapped.message);
      out.silent = mapped.silent;
      out.code = code;
      throw out;
    }
  }

  async function signOut() {
    await flushPendingSave();
    unsubscribeCloudState();
    if (auth && currentUser) {
      await auth.signOut();
    }
    currentUser = null;
  }

  async function loadCloudState(uid) {
    if (!db || !uid) return null;
    try {
      callbacks.onSyncStatus('syncing', '正在同步雲端紀錄...');
      const snap = await db.collection(COLLECTION).doc(uid).get();
      lastSyncedAt = Date.now();
      callbacks.onSyncStatus('synced', '雲端同步已完成', lastSyncedAt);
      return snap.exists ? snap.data() : null;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'permission-denied') {
        callbacks.onSyncStatus('error', 'Firestore 權限未開放，請檢查 Security Rules');
      } else {
        callbacks.onSyncStatus('error', '暫時無法讀取雲端資料（已先使用本機快取）');
      }
      return null;
    }
  }

  async function writeNow(uid, payload) {
    if (!db || !uid) return false;
    try {
      callbacks.onSyncStatus('syncing', '正在儲存至雲端...');
      await db
        .collection(COLLECTION)
        .doc(uid)
        .set(
          {
            ...payload,
            updatedAt: Date.now(),
            lastClientSessionId: CLIENT_SESSION_ID
          },
          { merge: true }
        );
      lastSyncedAt = Date.now();
      callbacks.onSyncStatus('synced', '已自動雲端同步', lastSyncedAt);
      return true;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'permission-denied') {
        callbacks.onSyncStatus('error', 'Firestore 寫入被拒，請設定使用者讀寫規則');
      } else {
        callbacks.onSyncStatus('error', '雲端同步失敗，稍後會自動重試');
      }
      return false;
    }
  }

  function saveCloudState(uid, payload, { immediate = false } = {}) {
    if (!db || !uid) return Promise.resolve(false);
    pendingSave = { uid, payload };
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (immediate) {
      const target = pendingSave;
      pendingSave = null;
      return writeNow(target.uid, target.payload);
    }
    return new Promise((resolve) => {
      saveTimer = setTimeout(async () => {
        saveTimer = null;
        const target = pendingSave;
        pendingSave = null;
        if (!target) return resolve(false);
        resolve(await writeNow(target.uid, target.payload));
      }, 650);
    });
  }

  async function flushPendingSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (pendingSave) {
      const target = pendingSave;
      pendingSave = null;
      await writeNow(target.uid, target.payload);
    }
  }

  function subscribeCloudState(uid, onRemoteUpdate) {
    unsubscribeCloudState();
    if (!db || !uid) return;
    snapshotUnsub = db
      .collection(COLLECTION)
      .doc(uid)
      .onSnapshot(
        (doc) => {
          if (!doc.exists || doc.metadata.hasPendingWrites) return;
          const data = doc.data();
          if (!data || data.lastClientSessionId === CLIENT_SESSION_ID) return;
          lastSyncedAt = Date.now();
          callbacks.onSyncStatus('synced', '已同步其他裝置更新', lastSyncedAt);
          if (typeof onRemoteUpdate === 'function') {
            onRemoteUpdate(data);
          } else {
            callbacks.onRemoteUpdate(data);
          }
        },
        () => {
          // 忽略離線監聽中斷
        }
      );
  }

  function unsubscribeCloudState() {
    if (snapshotUnsub) {
      try {
        snapshotUnsub();
      } catch {
        // ignore
      }
      snapshotUnsub = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPendingSave();
    }
  });

  window.DailyPickCloudAuth = {
    init,
    isReady,
    isConfigured,
    getCurrentUser: () => currentUser,
    getLastSyncedAt: () => lastSyncedAt,
    reinitWithSnippet,
    signInWithGoogle,
    signOut,
    loadCloudState,
    saveCloudState,
    flushPendingSave,
    subscribeCloudState,
    unsubscribeCloudState
  };
})();
