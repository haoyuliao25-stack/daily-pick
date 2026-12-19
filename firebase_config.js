// Firebase 專案設定檔（免費 Spark 方案即可支援 Google 登入 + Firestore 跨裝置雲端同步）
// 取得方式：Firebase Console -> 專案設定 -> 你的應用程式 (Web) -> firebaseConfig
// 填入下方後推送至 GitHub Pages，所有裝置即可直接使用 Google 登入與雲端同步！
window.DAILYPICK_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCaTUkxqAxfdLFP4MPcXQLO8uCatwkfOWA',
  authDomain: 'daily-1097b.firebaseapp.com',
  projectId: 'daily-1097b',
  storageBucket: 'daily-1097b.firebasestorage.app',
  messagingSenderId: '1078395246605',
  appId: '1:1078395246605:web:a0531dc21cfce0fb5edd44',
  measurementId: 'G-H2XDQNMXBX'
};

(() => {
  const OVERRIDE_KEY = 'dailypick_firebase_config_override_v1';

  function isValidConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    const req = ['apiKey', 'authDomain', 'projectId'];
    return req.every((k) => {
      const v = String(cfg[k] || '').trim();
      return v.length > 4 && !v.startsWith('YOUR_') && !v.includes('請填入');
    });
  }

  function parseFirebaseSnippet(rawText) {
    const text = String(rawText || '').trim();
    if (!text) throw new Error('請貼上 Firebase 設定內容');

    // 先嘗試直接當 JSON 解析
    try {
      const obj = JSON.parse(text);
      if (isValidConfig(obj)) return obj;
    } catch {
      // 繼續用寬鬆物件解析（支援直接貼 Firebase Console 複製的 const firebaseConfig = { ... };）
    }

    const extracted = {};
    const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];
    keys.forEach((key) => {
      const re = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
      const m = text.match(re);
      if (m && m[1]) extracted[key] = m[1].trim();
    });

    if (!isValidConfig(extracted)) {
      throw new Error('找不到有效的 apiKey / authDomain / projectId，請確認貼上的是完整的 firebaseConfig 區塊');
    }
    return extracted;
  }

  function getConfig() {
    if (isValidConfig(window.DAILYPICK_FIREBASE_CONFIG)) {
      return window.DAILYPICK_FIREBASE_CONFIG;
    }
    try {
      const saved = localStorage.getItem(OVERRIDE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (isValidConfig(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }

  function saveLocalOverride(rawInput) {
    const cfg = typeof rawInput === 'string' ? parseFirebaseSnippet(rawInput) : rawInput;
    if (!isValidConfig(cfg)) {
      throw new Error('Firebase 設定缺少必要欄位（apiKey / authDomain / projectId）');
    }
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(cfg));
    return cfg;
  }

  function clearLocalOverride() {
    try {
      localStorage.removeItem(OVERRIDE_KEY);
    } catch {
      // ignore
    }
  }

  function isUsingLocalOverride() {
    return !isValidConfig(window.DAILYPICK_FIREBASE_CONFIG) && Boolean(getConfig());
  }

  window.DailyPickFirebaseConfig = {
    getConfig,
    isConfigured: () => Boolean(getConfig()),
    parseFirebaseSnippet,
    saveLocalOverride,
    clearLocalOverride,
    isUsingLocalOverride
  };
})();
