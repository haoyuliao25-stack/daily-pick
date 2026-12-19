(() => {
/**
 * 自動載入女優真實照片 + 影片多樣化封面系統
 * - 透過維基百科 MediaWiki API (ja/zh/en) 抓取女優真實人像
 * - 透過 Wikimedia Commons API 為熱門女優抓取多張不同現場/活動照，讓同女優不同片子呈現不同封面
 * - 支援單部影片自訂封面圖網址（並與多人房間同步）
 */

const PHOTO_CACHE_KEY = 'dailypick_wiki_photos_v3';
const GALLERY_CACHE_KEY = 'dailypick_wiki_gallery_v1';
const CUSTOM_PHOTO_KEY = 'dailypick_custom_photos_v1';
const CUSTOM_COVER_KEY = 'dailypick_custom_covers_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // 忽略儲存空間限制
  }
}

const customPhotos = readJson(CUSTOM_PHOTO_KEY, {});
const customCovers = readJson(CUSTOM_COVER_KEY, {});
const cacheObj = readJson(PHOTO_CACHE_KEY, { updatedAt: 0, urls: {} });
const galleryObj = readJson(GALLERY_CACHE_KEY, { updatedAt: 0, lists: {} });

if (Date.now() - (cacheObj.updatedAt || 0) > CACHE_TTL_MS) {
  cacheObj.urls = {};
  cacheObj.updatedAt = Date.now();
}
if (Date.now() - (galleryObj.updatedAt || 0) > CACHE_TTL_MS) {
  galleryObj.lists = {};
  galleryObj.updatedAt = Date.now();
}

function isValidPhotoUrl(url) {
  if (!url) return false;
  return !/(sign|signature|autograph|%E7%BD%B2%E5%90%8D|logo|flag|icon|map|chart|\.svg|\.djvu|\.ogg|\.webm|\.pdf)/i.test(url);
}

function getPhotoUrl(actressId) {
  if (customPhotos[actressId]) return customPhotos[actressId];
  const preset = (window.DailyPickPresetPhotos || {})[actressId];
  if (preset) return preset;
  return cacheObj.urls[actressId] || '';
}

function getVideoCoverPhoto(video) {
  if (!video) return '';
  // 1. 優先使用該影片專屬自訂封面
  if (customCovers[video.id]) return customCovers[video.id];
  // 2. 若女優有多張 Wikimedia 公開照片，依影片索引切換不同張
  const list = galleryObj.lists[video.actressId];
  if (Array.isArray(list) && list.length > 0) {
    const idx = (video.coverIndex || 0) % list.length;
    return list[idx];
  }
  // 3. 退回女優主頭像
  return getPhotoUrl(video.actressId);
}

function hasCustomVideoCover(videoId) {
  return Boolean(customCovers[videoId]);
}

function setCustomPhoto(actressId, url) {
  const clean = (url || '').trim();
  if (!clean) {
    delete customPhotos[actressId];
  } else {
    customPhotos[actressId] = clean;
  }
  writeJson(CUSTOM_PHOTO_KEY, customPhotos);
  applyPhotoToDom(actressId, getPhotoUrl(actressId));
}

function setCustomVideoCover(videoId, url) {
  const clean = (url || '').trim();
  if (!clean) {
    delete customCovers[videoId];
  } else {
    customCovers[videoId] = clean;
  }
  writeJson(CUSTOM_COVER_KEY, customCovers);
  applyVideoCoverToDom(videoId, clean);
}

function mergeServerCovers(serverMap) {
  if (!serverMap || typeof serverMap !== 'object') return;
  let changed = false;
  Object.entries(serverMap).forEach(([vid, url]) => {
    if (url && customCovers[vid] !== url) {
      customCovers[vid] = url;
      applyVideoCoverToDom(vid, url);
      changed = true;
    }
  });
  if (changed) writeJson(CUSTOM_COVER_KEY, customCovers);
}

function applyPhotoToDom(actressId, url) {
  if (!url) return;
  document.querySelectorAll(`[data-actress-photo="${actressId}"]`).forEach((el) => {
    if (el.dataset.hasCustomCover === 'true') return;
    if (el.tagName === 'IMG') {
      if (el.src !== url) {
        el.src = url;
        el.classList.add('loaded');
      }
    }
  });
}

function applyVideoCoverToDom(videoId, url) {
  document.querySelectorAll(`[data-video-cover="${videoId}"]`).forEach((el) => {
    if (url) {
      el.dataset.hasCustomCover = 'true';
      el.src = url;
      el.classList.add('loaded', 'custom-cover-fit');
    } else {
      el.dataset.hasCustomCover = 'false';
      el.classList.remove('custom-cover-fit');
    }
  });
}

function applyGalleryToDom(actressId, urls) {
  if (!Array.isArray(urls) || urls.length === 0) return;
  document.querySelectorAll(`[data-actress-photo="${actressId}"][data-cover-index]`).forEach((el) => {
    if (el.dataset.hasCustomCover === 'true') return;
    const k = Number(el.dataset.coverIndex || 0);
    const picked = urls[k % urls.length];
    if (picked && el.src !== picked) {
      el.src = picked;
      el.classList.add('loaded');
    }
  });
}

async function queryWikiBatch(lang, titleToIds) {
  const titles = Object.keys(titleToIds);
  if (titles.length === 0) return;

  for (let i = 0; i < titles.length; i += 50) {
    const chunk = titles.slice(i, i + 50);
    const endpoint =
      `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
      `&redirects=1&prop=pageimages&pithumbsize=540&titles=${encodeURIComponent(chunk.join('|'))}`;

    try {
      const res = await fetch(endpoint);
      if (!res.ok) continue;
      const data = await res.json();
      const query = data.query || {};

      const aliasToOrig = new Map();
      chunk.forEach((t) => aliasToOrig.set(t, t));
      (query.normalized || []).forEach((n) => {
        if (aliasToOrig.has(n.from)) aliasToOrig.set(n.to, aliasToOrig.get(n.from));
      });
      (query.redirects || []).forEach((r) => {
        if (aliasToOrig.has(r.from)) aliasToOrig.set(r.to, aliasToOrig.get(r.from));
      });

      Object.values(query.pages || {}).forEach((page) => {
        const thumb = page?.thumbnail?.source;
        if (!isValidPhotoUrl(thumb)) return;
        const origTitle = aliasToOrig.get(page.title) || page.title;
        const ids = titleToIds[origTitle];
        if (!ids) return;
        ids.forEach((id) => {
          if (!cacheObj.urls[id]) {
            cacheObj.urls[id] = thumb;
            applyPhotoToDom(id, thumb);
          }
        });
      });
    } catch {
      // 忽略網路錯誤
    }
  }
}

async function fetchCommonsGalleryForActress(actress) {
  if (!actress || !actress.romaji || galleryObj.lists[actress.id]?.length >= 2) return;
  const endpoint =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=${encodeURIComponent(actress.romaji)}` +
    `&prop=imageinfo&iiprop=url&iiurlwidth=560`;
  try {
    const res = await fetch(endpoint);
    if (!res.ok) return;
    const data = await res.json();
    const pages = Object.values(data.query?.pages || {});
    const urls = [];
    const mainPhoto = getPhotoUrl(actress.id);
    if (mainPhoto) urls.push(mainPhoto);

    pages.forEach((p) => {
      const info = p.imageinfo?.[0];
      const u = info?.thumburl || info?.url;
      if (isValidPhotoUrl(u) && !urls.includes(u)) {
        urls.push(u);
      }
    });

    if (urls.length > 0) {
      galleryObj.lists[actress.id] = urls.slice(0, 6);
      applyGalleryToDom(actress.id, galleryObj.lists[actress.id]);
      if (!cacheObj.urls[actress.id]) {
        cacheObj.urls[actress.id] = urls[0];
        applyPhotoToDom(actress.id, urls[0]);
      }
    }
  } catch {
    // 忽略錯誤
  }
}

let fetchStarted = false;

async function prefetchAllPhotos(actresses, priorityIds = []) {
  if (fetchStarted) return;
  fetchStarted = true;

  actresses.forEach((a) => {
    const url = getPhotoUrl(a.id);
    if (url) applyPhotoToDom(a.id, url);
    if (galleryObj.lists[a.id]) applyGalleryToDom(a.id, galleryObj.lists[a.id]);
  });

  const needJa = {};
  actresses.forEach((a) => {
    if (!getPhotoUrl(a.id) && a.jaName) {
      needJa[a.jaName] = needJa[a.jaName] || [];
      needJa[a.jaName].push(a.id);
    }
  });
  await queryWikiBatch('ja', needJa);

  const needZh = {};
  actresses.forEach((a) => {
    if (!getPhotoUrl(a.id) && a.name) {
      needZh[a.name] = needZh[a.name] || [];
      needZh[a.name].push(a.id);
    }
  });
  await queryWikiBatch('zh', needZh);

  const needEn = {};
  actresses.forEach((a) => {
    if (!getPhotoUrl(a.id) && a.romaji) {
      needEn[a.romaji] = needEn[a.romaji] || [];
      needEn[a.romaji].push(a.id);
    }
  });
  await queryWikiBatch('en', needEn);

  cacheObj.updatedAt = Date.now();
  writeJson(PHOTO_CACHE_KEY, cacheObj);

  // 為優先女優與前 15 位人氣女優額外抓多張不同現場照作為多樣化封面
  const prioritySet = new Set(priorityIds);
  const targets = [
    ...actresses.filter((a) => prioritySet.has(a.id)),
    ...actresses.slice(0, 15).filter((a) => !prioritySet.has(a.id))
  ].slice(0, 18);

  await Promise.all(targets.map(fetchCommonsGalleryForActress));
  galleryObj.updatedAt = Date.now();
  writeJson(GALLERY_CACHE_KEY, galleryObj);
}

window.DailyPickPhotos = {
  getPhotoUrl,
  getVideoCoverPhoto,
  hasCustomVideoCover,
  setCustomPhoto,
  setCustomVideoCover,
  mergeServerCovers,
  applyPhotoToDom,
  prefetchAllPhotos,
  fetchCommonsGalleryForActress
};
})();
