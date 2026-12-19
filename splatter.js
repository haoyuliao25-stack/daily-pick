(() => {
/**
 * 高黏稠度白色乳液噴濺螢幕特效引擎 v2 (一體成形平滑液面 + 方向性飛濺條紋 + 緩慢黏稠垂流)
 * - 使用單一封閉貝茲平滑液體輪廓，徹底消除重疊泡泡感，呈現真實乳液在玻璃上的融合光澤
 * - 模擬略帶微透與象牙奶白的乳液質感、玻璃表面微陰影、表面濕潤高光與高黏度拉絲垂流
 * - 支援多次疊加、手機震動、一鍵「🧻 擦乾淨螢幕」與自動淡出（不阻擋任何頁面點擊）
 */

let canvas = null;
let ctx = null;
let wipeBtn = null;
let dpr = 1;
let width = 0;
let height = 0;
let animId = null;

const splats = [];
const streaks = [];
const drips = [];
let lastTriggerTime = 0;
let globalAlpha = 1;
const HOLD_MS = 4600;
const FADE_MS = 1400;

function ensureCanvas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.id = 'viscous-splatter-canvas';
  canvas.className = 'splatter-canvas';
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');

  wipeBtn = document.createElement('button');
  wipeBtn.id = 'btn-wipe-screen';
  wipeBtn.className = 'wipe-screen-btn hidden';
  wipeBtn.textContent = '🧻 擦乾淨螢幕';
  wipeBtn.addEventListener('click', clearAll);
  document.body.appendChild(wipeBtn);

  resize();
  window.addEventListener('resize', resize);
}

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clearAll() {
  splats.length = 0;
  streaks.length = 0;
  drips.length = 0;
  globalAlpha = 1;
  if (ctx) ctx.clearRect(0, 0, width, height);
  if (wipeBtn) wipeBtn.classList.add('hidden');
  if (animId) {
    cancelAnimationFrame(animId);
    animId = null;
  }
}

// 建立「單一封閉平滑有機液體輪廓」（無內部圓圈接縫）
function createSeamlessSplat(cx, cy, baseR, sprayAngle) {
  const numPts = 18;
  const pts = [];
  for (let i = 0; i < numPts; i++) {
    const a = (Math.PI * 2 * i) / numPts;
    // 沿著噴濺方向稍微拉長，並隨機產生不規則液體觸角
    const dirAlign = Math.cos(a - sprayAngle);
    const directionalStretch = 1 + Math.max(0, dirAlign) * 0.42;
    const isTendril = Math.random() < 0.26;
    const radialFactor = isTendril
      ? 1.25 + Math.random() * 0.55
      : 0.72 + Math.random() * 0.42;
    const r = baseR * radialFactor * directionalStretch;
    pts.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r
    });
  }

  return {
    x: cx,
    y: cy,
    baseR,
    pts,
    scale: 0.22,
    targetScale: 1,
    spreadRate: 0.26 + Math.random() * 0.1,
    alpha: 0.84 + Math.random() * 0.12
  };
}

// 建立方向性噴濺拉絲條紋（像高速乳液斜噴到玻璃上的拉長水滴）
function createSplashStreak(x, y, angle, len, thickness) {
  return {
    x,
    y,
    angle,
    len,
    thickness,
    progress: 0.15,
    alpha: 0.78 + Math.random() * 0.18
  };
}

// 建立高黏稠度重力垂流（起初緩慢下滑，隨黏著阻力漸緩，留下一條半透明乳白淚滴道）
function createViscousDrip(x, y, radius) {
  return {
    x,
    y,
    radius,
    headR: radius * (1.1 + Math.random() * 0.28),
    vy: 0.45 + Math.random() * 0.55,
    maxDist: 75 + Math.random() * Math.min(height * 0.34, 210),
    traveled: 0,
    phase: Math.random() * Math.PI * 2,
    wobble: 0.28 + Math.random() * 0.3,
    delay: 110 + Math.random() * 240,
    createdAt: performance.now(),
    pts: [{ x, y }]
  };
}

function traceSmoothClosedLoop(cx, cy, pts, scale) {
  const n = pts.length;
  const firstMidX = cx + ((pts[n - 1].x + pts[0].x) * 0.5) * scale;
  const firstMidY = cy + ((pts[n - 1].y + pts[0].y) * 0.5) * scale;
  ctx.beginPath();
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const next = pts[(i + 1) % n];
    const midX = cx + ((p.x + next.x) * 0.5) * scale;
    const midY = cy + ((p.y + next.y) * 0.5) * scale;
    ctx.quadraticCurveTo(cx + p.x * scale, cy + p.y * scale, midX, midY);
  }
  ctx.closePath();
}

function drawSeamlessSplat(s, a) {
  const alpha = s.alpha * a;
  ctx.save();

  // 1. 底部微柔和玻璃陰影（立體液膜厚度感）
  ctx.shadowColor = `rgba(0, 0, 0, ${0.32 * alpha})`;
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 4;

  // 2. 融合半透明乳白／象牙奶白漸層（中心偏濃白、邊緣微透出底下畫面）
  const r = s.baseR * 1.35 * s.scale;
  const grad = ctx.createRadialGradient(
    s.x - r * 0.18,
    s.y - r * 0.22,
    r * 0.08,
    s.x,
    s.y,
    r
  );
  grad.addColorStop(0, `rgba(255, 254, 249, ${0.92 * alpha})`);
  grad.addColorStop(0.58, `rgba(245, 242, 232, ${0.86 * alpha})`);
  grad.addColorStop(0.86, `rgba(232, 229, 218, ${0.72 * alpha})`);
  grad.addColorStop(1, `rgba(248, 246, 240, ${0.42 * alpha})`);

  traceSmoothClosedLoop(s.x, s.y, s.pts, s.scale);
  ctx.fillStyle = grad;
  ctx.fill();

  // 3. 細緻玻璃邊緣折射描邊
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 * alpha})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 4. 濕潤表面月牙反光高光（讓液體看起來滑潤有黏稠光澤）
  const hlR = s.baseR * 0.42 * s.scale;
  ctx.fillStyle = `rgba(255, 255, 255, ${0.78 * alpha})`;
  ctx.beginPath();
  ctx.ellipse(
    s.x - hlR * 0.55,
    s.y - hlR * 0.65,
    Math.max(3, hlR * 0.62),
    Math.max(1.8, hlR * 0.24),
    -0.55,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.restore();
}

function drawStreak(st, a) {
  const alpha = st.alpha * a;
  const curLen = st.len * st.progress;
  const headR = st.thickness;
  const tailR = Math.max(1.2, st.thickness * 0.28);

  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(st.angle);

  ctx.shadowColor = `rgba(0, 0, 0, ${0.26 * alpha})`;
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;

  const grad = ctx.createLinearGradient(0, 0, curLen, 0);
  grad.addColorStop(0, `rgba(244, 241, 232, ${0.45 * alpha})`);
  grad.addColorStop(0.65, `rgba(249, 247, 239, ${0.86 * alpha})`);
  grad.addColorStop(1, `rgba(255, 255, 252, ${0.95 * alpha})`);

  // 水滴拉長幾何體（尾端細長、前端圓潤飽滿）
  ctx.beginPath();
  ctx.arc(0, 0, tailR, Math.PI * 0.5, Math.PI * 1.5);
  ctx.quadraticCurveTo(curLen * 0.55, -tailR * 1.15, curLen, -headR);
  ctx.arc(curLen, 0, headR, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.quadraticCurveTo(curLen * 0.55, tailR * 1.15, 0, tailR);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();

  // 前端小反光
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * alpha})`;
  ctx.beginPath();
  ctx.ellipse(curLen - headR * 0.15, -headR * 0.32, Math.max(1.2, headR * 0.42), Math.max(0.8, headR * 0.2), -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDrip(d, a) {
  if (d.pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. 黏稠垂流底層主道（平滑單一連續曲線，無斷節）
  ctx.shadowColor = `rgba(0, 0, 0, ${0.28 * a})`;
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  ctx.moveTo(d.pts[0].x, d.pts[0].y);
  for (let i = 1; i < d.pts.length - 1; i++) {
    const mx = (d.pts[i].x + d.pts[i + 1].x) * 0.5;
    const my = (d.pts[i].y + d.pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(d.pts[i].x, d.pts[i].y, mx, my);
  }
  const last = d.pts[d.pts.length - 1];
  ctx.lineTo(last.x, last.y);

  ctx.strokeStyle = `rgba(246, 243, 234, ${0.84 * a})`;
  ctx.lineWidth = Math.max(3.5, d.radius * 1.25);
  ctx.stroke();

  // 2. 垂流表面細長高光反光線
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.52 * a})`;
  ctx.lineWidth = Math.max(1.2, d.radius * 0.3);
  ctx.save();
  ctx.translate(-d.radius * 0.22, 0);
  ctx.stroke();
  ctx.restore();

  // 3. 垂流最底端飽滿沉重液滴頭
  const hr = d.headR;
  const g = ctx.createRadialGradient(last.x - hr * 0.22, last.y - hr * 0.2, hr * 0.1, last.x, last.y, hr * 1.3);
  g.addColorStop(0, `rgba(255, 255, 253, ${0.96 * a})`);
  g.addColorStop(0.65, `rgba(244, 241, 231, ${0.88 * a})`);
  g.addColorStop(1, `rgba(225, 221, 210, ${0.55 * a})`);

  ctx.shadowColor = `rgba(0, 0, 0, ${0.32 * a})`;
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(last.x, last.y + hr * 0.15, hr * 0.9, hr * 1.25, 0, 0, Math.PI * 2);
  ctx.fill();

  // 液滴頭濕潤亮點
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * a})`;
  ctx.beginPath();
  ctx.ellipse(last.x - hr * 0.28, last.y - hr * 0.2, Math.max(1.5, hr * 0.32), Math.max(1.2, hr * 0.22), -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function renderFrame(now) {
  ctx.clearRect(0, 0, width, height);

  const elapsed = now - lastTriggerTime;
  if (elapsed > HOLD_MS) {
    globalAlpha = Math.max(0, 1 - (elapsed - HOLD_MS) / FADE_MS);
    if (globalAlpha <= 0.01) {
      clearAll();
      return;
    }
  } else {
    globalAlpha = 1;
  }

  // 繪製方向性飛濺條紋
  streaks.forEach((st) => {
    if (st.progress < 1) {
      st.progress = Math.min(1, st.progress + (1 - st.progress) * 0.26 + 0.03);
    }
    drawStreak(st, globalAlpha);
  });

  // 繪製融合平滑主乳液斑塊
  splats.forEach((s) => {
    if (s.scale < s.targetScale) {
      s.scale += (s.targetScale - s.scale) * s.spreadRate;
      if (s.targetScale - s.scale < 0.004) s.scale = s.targetScale;
    }
    drawSeamlessSplat(s, globalAlpha);
  });

  // 更新並繪製高黏稠重力垂流
  drips.forEach((d) => {
    if (now - d.createdAt > d.delay && d.traveled < d.maxDist) {
      const remain = Math.max(0.06, 1 - d.traveled / d.maxDist);
      // 高黏度流體：先受重力滑動，隨液體變薄阻力變大而緩停
      const stepY = (0.35 + d.vy * 1.9) * Math.pow(remain, 0.85);
      d.y += stepY;
      d.traveled += stepY;
      d.x += Math.sin(d.traveled * 0.05 + d.phase) * d.wobble * remain;

      const prev = d.pts[d.pts.length - 1];
      if (Math.hypot(d.x - prev.x, d.y - prev.y) >= 4) {
        d.pts.push({ x: d.x, y: d.y });
      }
    }
    drawDrip(d, globalAlpha);
  });

  animId = requestAnimationFrame(renderFrame);
}

function triggerSplatter(originX, originY) {
  ensureCanvas();
  lastTriggerTime = performance.now();
  globalAlpha = 1;
  wipeBtn.classList.remove('hidden');

  if (navigator.vibrate) {
    try {
      navigator.vibrate([35, 25, 65]);
    } catch {
      // ignore
    }
  }

  const isMobile = width <= 640;
  // 模擬一道斜向噴弧打在手機螢幕上（更真實、不平均散佈）
  const arcBaseAngle = -Math.PI * (0.28 + Math.random() * 0.44);
  const impactCount = isMobile ? 3 : 4;
  const startX = width * (0.2 + Math.random() * 0.6);
  const startY = height * (0.18 + Math.random() * 0.34);

  for (let i = 0; i < impactCount; i++) {
    const spreadX = (Math.random() - 0.5) * width * (isMobile ? 0.52 : 0.44);
    const spreadY = (Math.random() - 0.5) * height * 0.34;
    const tx = Math.max(45, Math.min(width - 45, startX + spreadX));
    const ty = Math.max(65, Math.min(height * 0.7, startY + spreadY));
    const baseR = (isMobile ? 22 : 28) + Math.random() * (isMobile ? 22 : 28);

    splats.push(createSeamlessSplat(tx, ty, baseR, arcBaseAngle));

    // 從主斑塊周圍射出 4~6 條飛濺拉絲水滴
    const streakCount = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < streakCount; k++) {
      const a = Math.random() * Math.PI * 2;
      const offsetDist = baseR * (0.75 + Math.random() * 0.45);
      const len = 14 + Math.random() * (isMobile ? 34 : 46);
      const thick = 2.6 + Math.random() * 4.2;
      streaks.push(
        createSplashStreak(tx + Math.cos(a) * offsetDist, ty + Math.sin(a) * offsetDist, a, len, thick)
      );
    }

    // 衍生 1~2 條明顯緩慢垂流的黏稠液道
    const dripCount = Math.random() > 0.3 ? 2 : 1;
    for (let j = 0; j < dripCount; j++) {
      const dx = (Math.random() - 0.5) * baseR * 0.85;
      const dy = baseR * (0.45 + Math.random() * 0.35);
      drips.push(createViscousDrip(tx + dx, ty + dy, 4.2 + Math.random() * 3.8));
    }
  }

  // 額外從按鈕附近斜飛上螢幕的細長噴濺線
  const bx = originX || width * 0.5;
  const by = originY || height * 0.72;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * (0.2 + Math.random() * 0.6);
    const d = 24 + Math.random() * 90;
    streaks.push(
      createSplashStreak(bx + Math.cos(a) * d, by + Math.sin(a) * d, a, 16 + Math.random() * 32, 2.5 + Math.random() * 3.2)
    );
  }

  while (splats.length > 18) splats.shift();
  while (streaks.length > 90) streaks.shift();
  while (drips.length > 28) drips.shift();

  if (!animId) {
    animId = requestAnimationFrame(renderFrame);
  }
}

window.DailyPickSplatter = {
  triggerSplatter,
  clearAll
};
})();
