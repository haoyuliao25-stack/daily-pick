/**
 * 每日推薦演算法引擎
 * - 依據「日期字串 (YYYY-MM-DD)」產生確定性亂數種子，確保同一天推薦結果穩定，隔天自動更新。
 * - 結合使用者收藏的「喜好女優」與「偏好標籤」計算契合度分數與推薦理由。
 */

(() => {
// 字串雜湊 (FNV-1a 變體) -> 32-bit seed
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Mulberry32 確定性偽亂數產生器
function createSeededRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 計算每日推薦清單
 * @param {Object} params
 * @param {Array} params.videos - 全部影片資料
 * @param {Array} params.actresses - 全部女優資料
 * @param {Array<string>} params.favoriteActressIds - 使用者喜歡的女優 ID 陣列
 * @param {Array<string>} params.favoriteTags - 使用者喜歡的標籤陣列
 * @param {Array<string>} params.dismissedVideoIds - 使用者標記「不感興趣」的影片 ID
 * @param {Array<string>} params.watchedVideoIds - 使用者已看過的影片 ID
 * @param {string} params.dateKey - 日期鍵值 (YYYY-MM-DD)
 * @param {number} params.shuffleOffset - 額外換一批偏移量 (預設 0)
 */
function getDailyRecommendations({
  videos,
  actresses,
  favoriteActressIds = [],
  favoriteTags = [],
  dismissedVideoIds = [],
  watchedVideoIds = [],
  dateKey,
  shuffleOffset = 0
}) {
  const actressMap = new Map(actresses.map((a) => [a.id, a]));
  const favActressSet = new Set(favoriteActressIds);
  const favTagSet = new Set(favoriteTags);
  const dismissedSet = new Set(dismissedVideoIds);
  const watchedSet = new Set(watchedVideoIds);

  // 從使用者喜歡的女優身上自動推導隱性偏好標籤
  const inferredTagWeights = new Map();
  favoriteActressIds.forEach((id) => {
    const act = actressMap.get(id);
    if (act) {
      act.tags.forEach((tag) => {
        inferredTagWeights.set(tag, (inferredTagWeights.get(tag) || 0) + 1);
      });
    }
  });

  const scored = videos
    .filter((v) => !dismissedSet.has(v.id))
    .map((video) => {
      const actress = actressMap.get(video.actressId);
      const rng = createSeededRandom(
        hashString(`${dateKey}::${video.id}::${shuffleOffset}`)
      );
      const dailyJitter = rng() * 18; // 0 ~ 18 分的每日浮動，讓每天排序都有新鮮感

      let score = 45 + video.rating * 5 + dailyJitter;
      const reasons = [];

      // 1. 直接命中喜好女優
      if (favActressSet.has(video.actressId)) {
        score += 42;
        reasons.push(`喜好女優：${actress ? actress.name : ''}`);
      }

      // 2. 命中使用者手動勾選的偏好標籤
      const matchedExplicitTags = video.tags.filter((t) => favTagSet.has(t));
      if (matchedExplicitTags.length > 0) {
        score += matchedExplicitTags.length * 10;
        reasons.push(`符合標籤：${matchedExplicitTags.slice(0, 2).join('、')}`);
      }

      // 3. 命中喜好女優的相似風格（幫助探索新女優）
      if (!favActressSet.has(video.actressId) && inferredTagWeights.size > 0) {
        let styleBonus = 0;
        const matchedStyleTags = [];
        video.tags.forEach((t) => {
          if (inferredTagWeights.has(t)) {
            styleBonus += 6;
            matchedStyleTags.push(t);
          }
        });
        if (styleBonus > 0) {
          score += Math.min(styleBonus, 18);
          reasons.push(`相似風格探索：${matchedStyleTags.slice(0, 2).join('、')}`);
        }
      }

      // 4. 若已看過，略微降權，優先推沒看過的
      if (watchedSet.has(video.id)) {
        score -= 22;
      }

      if (reasons.length === 0) {
        reasons.push(video.rating >= 4.8 ? '今日高分人氣精選' : '每日編輯精選推薦');
      }

      // 轉換為易讀的契合度百分比 (65% ~ 99%)
      const matchPercent = Math.max(
        65,
        Math.min(99, Math.round(58 + (score / 135) * 41))
      );

      return {
        ...video,
        actress,
        score,
        matchPercent,
        reasons,
        isWatched: watchedSet.has(video.id)
      };
    });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

/**
 * 計算距離明天 00:00:00 的剩餘時間文字
 */
function getCountdownToMidnight(now = new Date()) {
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, tomorrow.getTime() - now.getTime());
  const hours = Math.floor(diffMs / 3600000);
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  const seconds = Math.floor((diffMs % 60000) / 1000);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0'
  )}:${String(seconds).padStart(2, '0')}`;
}

/**
 * 每日一籤引擎：根據使用者輸入的今日內容 + 日期種子
 * 1. 分析心情與關鍵字偏好，從 105 位女優與影片庫中抽出最適合的專屬推薦
 * 2. 生成一段專屬今日運勢（籤等、籤語、運勢解析、幸運色與解籤理由）
 */
function drawDailyFortune({
  userInput = '',
  dateKey,
  videos,
  actresses,
  favoriteActressIds = []
}) {
  const cleanText = userInput.trim() || '平靜自在的一天';
  const lowerText = cleanText.toLowerCase();
  const rng = createSeededRandom(hashString(`FORTUNE::${dateKey}::${cleanText}`));
  const actressMap = new Map(actresses.map((a) => [a.id, a]));
  const favSet = new Set(favoriteActressIds);

  // 關鍵字情境對照表
  const moodRules = [
    {
      keywords: ['累', '疲', '壓力', '加班', '煩', '放鬆', '治癒', '療癒', '溫柔', '休息', '平靜', '雨'],
      traits: ['清新自然', '純愛互動', '嬌小可愛'],
      moodLabel: '療癒放鬆',
      advice: '今天的你需要放慢腳步、卸下防備。適合讓柔和自然的氛圍包圍自己，把緊繃的思緒暫時擱置，好好犒賞辛苦了一天的自己。'
    },
    {
      keywords: ['上班', '工作', '公司', '職場', '老闆', '開會', '成熟', '御姐', '都會', '大人', '姊'],
      traits: ['成熟御姐', '職場都會', '高冷氣質'],
      moodLabel: '都會成熟',
      advice: '你在理性與感性之間找到了微妙的平衡。今天特別容易被從容自信的魅力吸引，適合在夜色中享受帶點大人韻味的沉浸時光。'
    },
    {
      keywords: ['開心', '快樂', '甜蜜', '戀愛', '約會', '幸福', '可愛', '甜', '粉', '初戀', '心動'],
      traits: ['偶像甜美', '純愛互動', '嬌小可愛'],
      moodLabel: '甜蜜心動',
      advice: '今天你的好運磁場特別明亮！正向的能量會吸引令人會心一笑的小確幸，適合重溫純粹又充滿甜度的悸動氛圍。'
    },
    {
      keywords: ['刺激', '嗨', '週末', '派對', '狂歡', '辣', '華麗', '熱情', '無聊', '想看猛的', '興奮'],
      traits: ['辣妹時尚', '華麗企劃', '豐滿曲線'],
      moodLabel: '熱烈華麗',
      advice: '今日能量值滿點，平淡的日常已經滿足不了你的好奇心！大膽擁抱鮮明強烈的視覺體驗，會為今晚帶來意想不到的暢快感。'
    },
    {
      keywords: ['幻想', '角色', '變裝', 'cos', '有趣', '新鮮', '特別', '夢', '創意'],
      traits: ['角色扮演', '混血立體', '偶像甜美'],
      moodLabel: '奇幻探索',
      advice: '你的靈感與想像力今天特別活躍，適合跳脫日常框架，透過不同情境與造型轉換心情，發掘前所未見的新鮮樂趣。'
    },
    {
      keywords: ['故事', '劇情', '電影', '深夜', '微醺', '喝酒', '感性', '孤單', '失眠', '夜晚'],
      traits: ['演技劇情', '高冷氣質', '成熟御姐'],
      moodLabel: '深夜劇情',
      advice: '夜深人靜時，細膩的情感最能觸動心弦。今天適合沉浸在有層次、有溫度的故事節奏裡，讓思緒隨著劇情慢慢沉澱。'
    },
    {
      keywords: ['長腿', '高挑', '模特', '時尚', '高冷', '氣質', '女神'],
      traits: ['高挑長腿', '高冷氣質', '職場都會'],
      moodLabel: '優雅氣質',
      advice: '今天的你審美雷達格外敏銳，對俐落線條與高質感畫面特別有共鳴。保持這份挑剔的好品味，今晚的選擇絕不會讓你失望。'
    },
    {
      keywords: ['經典', '懷舊', '以前', '傳奇', '老牌', '回憶'],
      traits: ['傳奇經典', '演技劇情'],
      moodLabel: '經典回味',
      advice: '偶爾回望經典總能帶來踏實的滿足感。歷久彌新的魅力最能撫慰人心，今天適合向經典致敬，找回最初的感動。'
    },
    {
      keywords: ['新人', '新生代', '青春', '年輕', '清新', '活力'],
      traits: ['新生代人氣', '清新自然'],
      moodLabel: '青春煥新',
      advice: '今天象徵著嶄新的開始與探索運！不妨打開心胸認識新面孔，說不定會就此遇見下一位讓你一見鍾情的專屬本命。'
    }
  ];

  const matchedMoods = [];
  const boostedTraits = new Set();

  moodRules.forEach((rule) => {
    if (rule.keywords.some((kw) => lowerText.includes(kw))) {
      matchedMoods.push(rule);
      rule.traits.forEach((t) => boostedTraits.add(t));
    }
  });

  // 為每部有明確主演女優的影片計算「今日一籤契合度」
  const scored = videos.filter((v) => actressMap.has(v.actressId)).map((video) => {
    const actress = actressMap.get(video.actressId);
    const vRng = createSeededRandom(hashString(`${dateKey}::${cleanText}::${video.id}`));
    let score = 35 + video.rating * 4 + vRng() * 26;
    const hitNotes = [];

    // 1. 直接點名女優
    if (
      actress &&
      (lowerText.includes(actress.name.toLowerCase()) ||
        lowerText.includes(actress.romaji.toLowerCase()))
    ) {
      score += 90;
      hitNotes.push(`你今日的心念直接呼喚了「${actress.name}」`);
    }

    // 2. 命中文字推導出的特點
    if (actress && boostedTraits.size > 0) {
      const actressTraits = Object.values(actress.traits);
      const matchedT = actressTraits.filter((t) => boostedTraits.has(t));
      if (matchedT.length > 0) {
        score += matchedT.length * 18;
        hitNotes.push(`契合今日氣場：${matchedT.join('、')}`);
      }
    }

    // 3. 偏好女優微幅加權（讓抽籤偶爾能抽到本命，也保留驚喜探索感）
    if (favSet.has(video.actressId)) {
      score += 10;
    }

    const matchPercent = Math.max(76, Math.min(99, Math.round(68 + (score / 120) * 31)));

    return {
      ...video,
      actress,
      score,
      matchPercent,
      hitNotes
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked = scored[0];
  const act = picked.actress;

  // 運勢籤等
  const tiers = [
    { level: '大吉', badge: 'fortune-great', weight: 0.25 },
    { level: '緣分上吉', badge: 'fortune-love', weight: 0.28 },
    { level: '中吉', badge: 'fortune-good', weight: 0.30 },
    { level: '小吉・驚喜運', badge: 'fortune-surprise', weight: 0.17 }
  ];
  let roll = rng();
  let chosenTier = tiers[0];
  for (const t of tiers) {
    roll -= t.weight;
    if (roll <= 0) {
      chosenTier = t;
      break;
    }
  }

  const luckyColors = ['微光玫瑰紅', '午夜星空藍', '香檳琥珀金', '靜謐薰衣草紫', '初夏薄荷綠', '絲絨酒紅'];
  const luckyColor = luckyColors[Math.floor(rng() * luckyColors.length)];

  const poems = [
    `微光映夜色，心緒自相逢；今日逢「${act.traits.style}」，佳作解千愁。`,
    `忙碌暫停步，星辰照案頭；巧遇「${act.name}」緣，良夜最溫柔。`,
    `隨心書一念，靈籤引芳蹤；「${act.traits.specialty}」合此景，好運正當中。`,
    `雲淡風輕處，心動不期逢；一賞「${act.traits.body}」韻，自在樂融融。`
  ];
  const poem = poems[Math.floor(rng() * poems.length)];

  const primaryMood = matchedMoods[0];
  const fortuneParagraph = primaryMood
    ? `【${primaryMood.moodLabel}運勢】${primaryMood.advice} 今日靈籤特別為你牽線「${act.name}」（${act.traits.style}・${act.traits.body}），她的代表作《${picked.title}》正好呼應你寫下的「${cleanText.slice(0, 24)}${cleanText.length > 24 ? '…' : ''}」，建議今晚給自己一段不被打擾的專屬時光，運氣與好心情都會隨之升溫。`
    : `【自在隨緣運勢】今天你的能量沉穩而開放，適合交給命運帶來一點意想不到的驚喜。靈籤感應到你今日的心情「${cleanText.slice(0, 24)}${cleanText.length > 24 ? '…' : ''}」，為你點名具備「${act.traits.style}」與「${act.traits.specialty}」魅力的「${act.name}」。放下白天的瑣事，細細品味這份為你抽出的專屬推薦，說不定會成為今天最愉悅的亮點！`;

  const decodeReason =
    picked.hitNotes.length > 0
      ? picked.hitNotes.join(' ・ ')
      : `依今日日期與你的心境關鍵字感應，推薦「${act.traits.style} × ${act.traits.specialty}」風格`;

  return {
    dateKey,
    userInput: cleanText,
    tier: chosenTier,
    poem,
    fortuneParagraph,
    luckyColor,
    luckyKeyword: act.traits.specialty,
    decodeReason,
    video: picked
  };
}

window.DailyPickRecommender = {
  formatDateKey,
  getDailyRecommendations,
  getCountdownToMidnight,
  drawDailyFortune
};
})();
