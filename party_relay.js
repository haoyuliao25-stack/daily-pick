(() => {
/**
 * 無伺服器即時多人同樂引擎（專為 GitHub Pages 靜態託管設計）
 * - 透過公開 CORS 即時通道 (ntfy.sh SSE + JSON) 同步房內成員、共享大螢幕影片、聊天室、自訂封面與 💦 已發射播報
 * - 電腦關機、無後端伺服器也能 24 小時全天候與同學跨手機即時同步
 */

const RELAY_BASE = 'https://ntfy.sh';
const TOPIC_PREFIX = 'dp18-party-v1-';

function getTopic(code) {
  return `${TOPIC_PREFIX}${String(code).replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function createEmptyRoom(code) {
  return {
    code: String(code),
    createdAt: Date.now() / 1000,
    membersMap: {},
    members: [],
    sharedVideo: null,
    messages: [],
    totalFires: 0,
    customCovers: {},
    globalFires: {}
  };
}

function finalizeRoom(room) {
  const now = Date.now() / 1000;
  // 2 分鐘內有加入或心跳的同學顯示在線上名單
  const activeMembers = Object.values(room.membersMap)
    .filter((m) => now - (m.lastSeen || 0) < 120)
    .sort((a, b) => (b.fires || 0) - (a.fires || 0) || (a.joinedAt || 0) - (b.joinedAt || 0));

  return {
    code: room.code,
    createdAt: room.createdAt,
    members: activeMembers,
    sharedVideo: room.sharedVideo,
    messages: room.messages.slice(-45),
    totalFires: room.totalFires,
    customCovers: { ...room.customCovers },
    globalFires: { ...room.globalFires }
  };
}

function applyEvent(room, ev, msgId, ts) {
  if (!ev || typeof ev !== 'object') return;
  const t = ts || Date.now() / 1000;
  const mid = ev.memberId || '';
  const nick = (ev.nickname || '神秘同學').slice(0, 16);

  if (mid) {
    if (!room.membersMap[mid]) {
      room.membersMap[mid] = {
        id: mid,
        nickname: nick,
        fires: 0,
        joinedAt: t,
        lastSeen: t
      };
    } else {
      room.membersMap[mid].nickname = nick;
      room.membersMap[mid].lastSeen = Math.max(room.membersMap[mid].lastSeen || 0, t);
    }
  }

  if (ev.type === 'create') {
    room.messages.push({
      id: msgId,
      type: 'system',
      nickname: '系統',
      text: `🎉 ${nick} 建立了同樂房間 #${room.code}，快把邀請連結丟給同學！`,
      ts: t
    });
  } else if (ev.type === 'join') {
    room.messages.push({
      id: msgId,
      type: 'system',
      nickname: '系統',
      text: `👋 ${nick} 加入了房間一起欣賞！`,
      ts: t
    });
  } else if (ev.type === 'share' && ev.video) {
    room.sharedVideo = {
      ...ev.video,
      sharedBy: nick,
      sharedAt: t
    };
    room.messages.push({
      id: msgId,
      type: 'share',
      nickname: nick,
      text: `📺 推送了 ${ev.video.actressName || ''}《${ev.video.title || ''}》（${ev.video.code || ''}）到大家的大螢幕！`,
      ts: t
    });
  } else if (ev.type === 'chat' && ev.text) {
    room.messages.push({
      id: msgId,
      type: 'chat',
      nickname: nick,
      text: String(ev.text).slice(0, 160),
      ts: t
    });
  } else if (ev.type === 'fire') {
    room.totalFires += 1;
    if (ev.videoId) {
      room.globalFires[ev.videoId] = (room.globalFires[ev.videoId] || 0) + 1;
    }
    if (mid && room.membersMap[mid]) {
      room.membersMap[mid].fires = (room.membersMap[mid].fires || 0) + 1;
    }
    room.messages.push({
      id: msgId,
      type: 'fire',
      nickname: nick,
      text: `💦 剛剛對【${ev.actressName || ''}・${ev.videoCode || ''}】按下了已發射！(全房累計 ${room.totalFires} 發)`,
      ts: t
    });
  } else if (ev.type === 'cover' && ev.videoId) {
    if (ev.coverUrl) {
      room.customCovers[ev.videoId] = ev.coverUrl;
      room.messages.push({
        id: msgId,
        type: 'system',
        nickname: '系統',
        text: `🖼️ ${nick} 更新了影片封面圖！`,
        ts: t
      });
    } else {
      delete room.customCovers[ev.videoId];
    }
  }
}

let activeSource = null;
let heartbeatTimer = null;
let currentRoomState = null;
let seenIds = new Set();

function disconnect() {
  if (activeSource) {
    activeSource.close();
    activeSource = null;
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  currentRoomState = null;
  seenIds = new Set();
}

async function publish(code, eventObj) {
  const url = `${RELAY_BASE}/${encodeURIComponent(getTopic(code))}`;
  const res = await fetch(url, {
    method: 'POST',
    body: JSON.stringify(eventObj)
  });
  if (!res.ok) throw new Error('雲端即時通道連線失敗');
  return res.json().catch(() => ({}));
}

async function connect(code, { memberId, nickname, onUpdate, onLiveEvent }) {
  disconnect();
  const topic = getTopic(code);
  currentRoomState = createEmptyRoom(code);
  seenIds = new Set();

  // 1. 先載入近 6 小時房內紀錄
  try {
    const res = await fetch(`${RELAY_BASE}/${encodeURIComponent(topic)}/json?poll=1&since=6h`);
    if (res.ok) {
      const text = await res.text();
      text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((line) => {
          try {
            const row = JSON.parse(line);
            if (row.event !== 'message' || !row.message || seenIds.has(row.id)) return;
            seenIds.add(row.id);
            const ev = JSON.parse(row.message);
            applyEvent(currentRoomState, ev, row.id, row.time);
          } catch {
            // 忽略非 JSON 訊息
          }
        });
    }
  } catch {
    // 忽略初次讀取錯誤，繼續開 SSE
  }

  onUpdate(finalizeRoom(currentRoomState));

  // 2. 開啟即時 SSE 推播監聽（跨手機毫秒級同步）
  const sseUrl = `${RELAY_BASE}/${encodeURIComponent(topic)}/sse?since=10m`;
  activeSource = new EventSource(sseUrl);
  activeSource.onmessage = (e) => {
    if (!currentRoomState) return;
    try {
      const row = JSON.parse(e.data);
      if (row.event !== 'message' || !row.message || seenIds.has(row.id)) return;
      seenIds.add(row.id);
      const ev = JSON.parse(row.message);
      applyEvent(currentRoomState, ev, row.id, row.time);
      const snapshot = finalizeRoom(currentRoomState);
      onUpdate(snapshot);
      if (onLiveEvent) onLiveEvent(ev, snapshot);
    } catch {
      // ignore
    }
  };

  // 3. 每 45 秒送出線上心跳維持名單
  heartbeatTimer = setInterval(() => {
    publish(code, { type: 'ping', memberId, nickname }).catch(() => {});
  }, 45000);

  return finalizeRoom(currentRoomState);
}

window.DailyPickRelay = {
  connect,
  disconnect,
  publish
};
})();
