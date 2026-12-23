/* ==========================================================================
   弦落 · 宿敌 —— 主程序：状态机 / 下落谱面 / 天琴绘制 / 判定与结算
   ========================================================================== */
(function () {
  'use strict';

  const T = window.Tianqin;
  const { chart, AudioEngine, GestureSensor, COUNT_IN_BEATS } = T;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  const SCORE_DATA = chart.buildScore();
  const BEAT = SCORE_DATA.beatSec;
  const engine = new AudioEngine(SCORE_DATA);

  /* ------------------------------------------------------------------------
     画布逻辑坐标与琴弦
     ------------------------------------------------------------------------ */
  const FW = 480, FH = 900;
  const LANE_X = [96, 192, 288, 384];
  const KEY_LABELS = ['D', 'F', 'J', 'K'];
  const SPAWN_Y = 136;
  const HIT_Y = 742;
  const ORB_X = 240, ORB_Y = 812, ORB_R = 106;
  const STORE_KEY = 'tianqin-xianluo-best-v1';

  const LANE_STYLE = [
    { rgb: '198,210,255', light: '#f5f7ff', mid: '#c6d0f6', deep: '#8794d8' }, // 银
    { rgb: '128,226,255', light: '#eafcff', mid: '#a9ecff', deep: '#5ab9e2' }, // 青
    { rgb: '201,158,255', light: '#f5eaff', mid: '#d5b4ff', deep: '#986de0' }, // 紫
    { rgb: '255,214,130', light: '#fff5da', mid: '#ffdd96', deep: '#dfa94c' }  // 金
  ];

  const MILESTONES = {
    25: '星辉初绽', 50: '弦音绕梁', 75: '星河倒悬', 100: '天琴共鸣'
  };

  const GOOD_WEIGHT = 0.7;

  /* ------------------------------------------------------------------------
     DOM
     ------------------------------------------------------------------------ */
  const app = $('#app');
  const fieldCanvas = $('#field');
  const fctx = fieldCanvas.getContext('2d');
  const landing = $('#landing');
  const hud = $('#hud');
  const scoreEl = $('#score');
  const comboEl = $('#combo');
  const comboBox = $('#comboBox');
  const accEl = $('#acc');
  const hudDiff = $('#hudDiff');
  const hudMode = $('#hudMode');
  const timeNow = $('#timeNow');
  const sectionName = $('#sectionName');
  const progressFill = $('#progressFill');
  const progressHead = $('#progressHead');
  const progressTicks = $('#progressTicks');
  const countin = $('#countin');
  const countinText = $('#countinText');
  const milestone = $('#milestone');
  const toastEl = $('#toast');
  const gesturePanel = $('#gesturePanel');
  const gestureCanvas = $('#gestureCanvas');
  const gpTitle = $('#gpTitle');
  const gpText = $('#gpText');
  const btnMute = $('#btnMute');
  const btnPause = $('#btnPause');

  const segMode = $('#segMode');
  const segDiff = $('#segDiff');
  const diffDesc = $('#diffDesc');
  const btnStart = $('#btnStart');
  const startSub = $('#startSub');
  const bestScoreEl = $('#bestScore');
  const bestMetaEl = $('#bestMeta');
  const landingStatus = $('#landingStatus');

  const pauseScreen = $('#pauseScreen');
  const pauseMeta = $('#pauseMeta');
  const btnResume = $('#btnResume');
  const btnRestart = $('#btnRestart');
  const btnSwitchKeys = $('#btnSwitchKeys');
  const btnQuit = $('#btnQuit');

  const resultScreen = $('#resultScreen');
  const resRank = $('#resRank');
  const resSub = $('#resSub');
  const resScore = $('#resScore');
  const resCombo = $('#resCombo');
  const resAcc = $('#resAcc');
  const resPerfect = $('#resPerfect');
  const resGood = $('#resGood');
  const resMiss = $('#resMiss');
  const resNew = $('#resNew');
  const resMeta = $('#resMeta');
  const btnRetry = $('#btnRetry');
  const btnHome = $('#btnHome');

  const gestureLoading = $('#gestureLoading');
  const glText = $('#glText');
  const btnGestureCancel = $('#btnGestureCancel');

  /* ------------------------------------------------------------------------
     全局状态
     ------------------------------------------------------------------------ */
  const state = {
    screen: 'landing',      // landing | loadingGesture | starting | playing | paused | result
    launching: false,
    mode: 'keys',           // keys | gesture
    diffKey: 'normal',
    sensor: null,
    gestureKind: '',
    gestureCancel: false,
    chart: null,
    score: 0, combo: 0, maxCombo: 0,
    counts: { perfect: 0, good: 0, miss: 0 },
    judged: 0, accSum: 0,
    finishing: false, resultTimer: 0, resultShownAt: 0,
    countIdx: -99, sectionKey: '',
    milestoneTimer: 0, toastTimer: 0,
    demo: null, bot: false, demoSeek: 0
  };
  T.game = { state, engine };

  const fx = {
    particles: [], rings: [], pops: [],
    stringVib: [0, 0, 0, 0], laneFlash: [0, 0, 0, 0],
    orbPulse: 0, orbLane: 1, wing: 0, shake: 0, look: 0, lookTarget: 0, lastLane: 1,
    blink: 0, blinkT: 0, blinkNext: 2.4, blinkOn: false, blinkPhase: 0,
    idleNext: 0, idleIdx: 0
  };

  let patStipLight = null, patStipDark = null, patStipSilver = null;
  let lastFrameTs = performance.now();

  /* ------------------------------------------------------------------------
     工具
     ------------------------------------------------------------------------ */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function starPath(ctx, cx, cy, r, inner, rot) {
    inner = inner == null ? 0.26 : inner;
    rot = rot || 0;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = rot + i * Math.PI / 4 - Math.PI / 2;
      const rad = (i % 2 === 0) ? r : r * inner;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fmtScore(n) {
    return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function modeLabel() {
    if (state.mode === 'keys') return '键盘拨弦';
    return state.gestureKind === 'motion' ? '光感手势' : '手势感应';
  }

  function makePattern(size, count, colors, minR, maxR) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    let seed = 20261;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < count; i++) {
      x.fillStyle = colors[Math.floor(rnd() * colors.length)];
      x.beginPath();
      x.arc(rnd() * size, rnd() * size, minR + rnd() * (maxR - minR), 0, TAU);
      x.fill();
    }
    return fctx.createPattern(c, 'repeat');
  }

  function buildPatterns() {
    patStipLight = makePattern(84, 190, ['rgba(255,255,255,0.55)', 'rgba(220,232,255,0.45)', 'rgba(190,208,255,0.4)'], 0.5, 1.25);
    patStipDark = makePattern(72, 160, ['rgba(20,26,74,0.42)', 'rgba(12,16,58,0.36)', 'rgba(40,48,110,0.3)'], 0.5, 1.3);
    patStipSilver = makePattern(80, 200, ['rgba(255,255,255,0.52)', 'rgba(225,232,255,0.4)', 'rgba(40,46,100,0.28)'], 0.5, 1.35);
  }

  /* ------------------------------------------------------------------------
     天琴绘制
     ------------------------------------------------------------------------ */
  function resizeField() {
    const rect = fieldCanvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (fieldCanvas.width !== w || fieldCanvas.height !== h) {
      fieldCanvas.width = w;
      fieldCanvas.height = h;
    }
  }

  function beginFieldFrame(t) {
    const ctx = fctx;
    ctx.setTransform(fieldCanvas.width / FW, 0, 0, fieldCanvas.height / FH, 0, 0);
    ctx.clearRect(0, 0, FW, FH);
    ctx.save();
    if (fx.shake > 0.05) {
      const s = fx.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return ctx;
  }

  function drawLaneAura(ctx, t) {
    // 给琴弦一层深靛色玻璃底，让星音更醒目
    const g = ctx.createLinearGradient(0, 124, 0, 772);
    g.addColorStop(0, 'rgba(8,10,56,0)');
    g.addColorStop(0.1, 'rgba(9,11,60,0.34)');
    g.addColorStop(0.72, 'rgba(8,10,56,0.40)');
    g.addColorStop(1, 'rgba(7,9,50,0.50)');
    ctx.fillStyle = g;
    rr(ctx, 34, 122, 412, 650, 46);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,206,255,0.13)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 两侧气韵光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(70, 500, 10, 70, 500, 220);
    lg.addColorStop(0, 'rgba(116,86,246,0.20)');
    lg.addColorStop(1, 'rgba(116,86,246,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 260, 380, 500);
    const rg = ctx.createRadialGradient(410, 470, 10, 410, 470, 220);
    rg.addColorStop(0, 'rgba(88,126,255,0.18)');
    rg.addColorStop(1, 'rgba(88,126,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(100, 230, 380, 500);
    ctx.restore();

    // 两侧细轨
    ctx.strokeStyle = 'rgba(196,210,255,0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(42, 168); ctx.lineTo(42, 726);
    ctx.moveTo(438, 168); ctx.lineTo(438, 726);
    ctx.stroke();
  }

  function drawOrb(ctx, t, pulse, pulseLane, idle) {
    const style = LANE_STYLE[pulseLane] || LANE_STYLE[0];
    const idleBreath = idle ? 0.12 + 0.10 * Math.sin(t * 1.2) : 0;
    // 外晕
    let g = ctx.createRadialGradient(ORB_X, ORB_Y, ORB_R * 0.55, ORB_X, ORB_Y, ORB_R * 1.95);
    g.addColorStop(0, `rgba(${style.rgb},${0.16 + 0.22 * pulse + idleBreath * 0.5})`);
    g.addColorStop(0.5, `rgba(120,138,255,${0.06 + 0.10 * pulse + idleBreath * 0.4})`);
    g.addColorStop(1, 'rgba(90,110,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ORB_X, ORB_Y, ORB_R * 1.95, 0, TAU);
    ctx.fill();

    // 外环（银灰点彩）
    ctx.save();
    ctx.beginPath();
    ctx.arc(ORB_X, ORB_Y, ORB_R, 0, TAU);
    ctx.closePath();
    g = ctx.createRadialGradient(ORB_X - 38, ORB_Y - 42, 10, ORB_X, ORB_Y, ORB_R);
    g.addColorStop(0, '#f3f5ff');
    g.addColorStop(0.32, '#c3caea');
    g.addColorStop(0.64, '#858dc0');
    g.addColorStop(0.9, '#4b5395');
    g.addColorStop(1, '#2e3478');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = patStipSilver;
    ctx.fillRect(ORB_X - ORB_R, ORB_Y - ORB_R, ORB_R * 2, ORB_R * 2);
    ctx.restore();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(240,244,255,0.55)';
    ctx.stroke();
    ctx.restore();

    // 环上刻度星点
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * TAU + t * 0.05;
      const rad = ORB_R - 14;
      const x = ORB_X + Math.cos(a) * rad;
      const y = ORB_Y + Math.sin(a) * rad;
      const tw = 0.34 + 0.30 * Math.sin(t * 1.8 + i * 1.3);
      ctx.fillStyle = `rgba(255,255,255,${(tw * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 2.3 : 1.3, 0, TAU);
      ctx.fill();
    }

    // 内盘
    const innerR = ORB_R - 30;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ORB_X, ORB_Y, innerR, 0, TAU);
    ctx.closePath();
    g = ctx.createRadialGradient(ORB_X - 18, ORB_Y - 22, 6, ORB_X, ORB_Y, innerR);
    g.addColorStop(0, '#3d46aa');
    g.addColorStop(0.5, '#1b206e');
    g.addColorStop(1, '#0a0d44');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = patStipLight;
    ctx.fillRect(ORB_X - ORB_R, ORB_Y - ORB_R, ORB_R * 2, ORB_R * 2);
    if (pulse > 0.02) {
      const lg = ctx.createRadialGradient(ORB_X, ORB_Y, 4, ORB_X, ORB_Y, innerR);
      lg.addColorStop(0, `rgba(${style.rgb},${(0.62 * pulse).toFixed(3)})`);
      lg.addColorStop(0.55, `rgba(${style.rgb},${(0.25 * pulse).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(ORB_X, ORB_Y, innerR, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(190,206,255,0.42)';
    ctx.stroke();
    ctx.restore();

    // 旋转星轨
    ctx.save();
    ctx.translate(ORB_X, ORB_Y);
    ctx.rotate(t * 0.22);
    ctx.strokeStyle = 'rgba(205,220,255,0.30)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, innerR - 12, 0, TAU);
    ctx.stroke();
    ctx.rotate(-t * 0.5);
    ctx.strokeStyle = 'rgba(205,220,255,0.22)';
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, innerR - 24, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(t * 0.12);
    ctx.fillStyle = `rgba(235,240,255,${(0.4 + 0.45 * pulse).toFixed(3)})`;
    starPath(ctx, 0, 0, 12 + pulse * 5, 0.22, 0);
    ctx.fill();
    ctx.restore();

    if (pulse > 0.02) {
      const rad = innerR + (1 - pulse) * 62;
      ctx.strokeStyle = `rgba(${style.rgb},${(pulse * 0.6).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ORB_X, ORB_Y, rad, 0, TAU);
      ctx.stroke();
    }
  }

  function drawWing(ctx, ax, ay, dir, angle) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(dir, 1);
    ctx.rotate(-angle);

    // 翼下辉光
    let g = ctx.createLinearGradient(0, 0, 168, -14);
    g.addColorStop(0, 'rgba(255,255,255,0.24)');
    g.addColorStop(1, 'rgba(170,190,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(84, -12, 92, 36, -0.14, 0, TAU);
    ctx.fill();

    // 银色羽翼（两端收尖）
    const p = new Path2D();
    p.moveTo(0, 10);
    p.bezierCurveTo(28, -20, 96, -46, 158, -30);
    p.bezierCurveTo(122, -10, 60, 12, 0, 22);
    p.closePath();
    g = ctx.createLinearGradient(6, 0, 152, -16);
    g.addColorStop(0, '#dfe5ff');
    g.addColorStop(0.42, '#f9faff');
    g.addColorStop(0.78, '#c2caee');
    g.addColorStop(1, '#8892cf');
    ctx.fillStyle = g;
    ctx.fill(p);
    // 点彩阴影
    ctx.save();
    ctx.clip(p);
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = patStipDark;
    ctx.fillRect(-10, -62, 184, 104);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke(p);
    // 羽纹
    ctx.strokeStyle = 'rgba(58,68,138,0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(22, 1); ctx.quadraticCurveTo(72, -24, 132, -25);
    ctx.moveTo(26, 9); ctx.quadraticCurveTo(76, -10, 118, -9);
    ctx.stroke();
    ctx.restore();
  }

  function drawCrest(ctx, t, o) {
    const blink = o.blink || 0;
    const wing = o.wing || 0;
    const look = clamp(o.look || 0, -1, 1);
    const breath = 0.5 + 0.5 * Math.sin(t * 1.15);

    // 光晕
    let g = ctx.createRadialGradient(286, 74, 10, 286, 74, 160);
    g.addColorStop(0, 'rgba(150,172,255,0.22)');
    g.addColorStop(0.5, 'rgba(120,140,255,0.08)');
    g.addColorStop(1, 'rgba(120,140,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(110, -50, 360, 260);

    // 双翼
    drawWing(ctx, 258, 92, -1, 0.05 + breath * 0.03 + wing * 0.30);
    drawWing(ctx, 320, 96, 1, 0.045 + breath * 0.025 + wing * 0.27);

    // 颈与头
    const neck = new Path2D();
    neck.moveTo(210, 142);
    neck.bezierCurveTo(212, 118, 226, 98, 246, 82);
    neck.bezierCurveTo(258, 72, 272, 64, 282, 56);
    neck.bezierCurveTo(286, 42, 300, 32, 318, 34);
    neck.bezierCurveTo(336, 36, 346, 50, 344, 66);
    neck.bezierCurveTo(342, 82, 330, 94, 312, 96);
    neck.bezierCurveTo(292, 100, 276, 114, 268, 128);
    neck.bezierCurveTo(264, 136, 262, 142, 260, 142);
    neck.closePath();

    g = ctx.createLinearGradient(240, 140, 310, 36);
    g.addColorStop(0, '#070a30');
    g.addColorStop(0.5, '#0c124c');
    g.addColorStop(1, '#131a5e');
    ctx.fillStyle = g;
    ctx.fill(neck);
    ctx.save();
    ctx.clip(neck);
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = patStipLight;
    ctx.fillRect(190, 16, 190, 140);
    // 颈侧银色高光带
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#e9eeff';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(222, 142);
    ctx.bezierCurveTo(224, 118, 236, 100, 254, 86);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(190,206,255,0.40)';
    ctx.lineWidth = 1.6;
    ctx.stroke(neck);

    // 头顶翎羽
    const tuft = new Path2D();
    tuft.moveTo(288, 38);
    tuft.bezierCurveTo(278, 24, 266, 12, 248, 4);
    tuft.bezierCurveTo(266, 8, 288, 14, 304, 28);
    tuft.closePath();
    ctx.fillStyle = '#070a30';
    ctx.fill(tuft);
    ctx.strokeStyle = 'rgba(190,206,255,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke(tuft);
    const tuft2 = new Path2D();
    tuft2.moveTo(306, 34);
    tuft2.bezierCurveTo(308, 18, 318, 8, 334, 2);
    tuft2.bezierCurveTo(324, 14, 322, 24, 326, 38);
    tuft2.closePath();
    ctx.fill(tuft2);
    ctx.stroke(tuft2);

    // 长喙（随翅翼微启）
    const open = 2 + wing * 9 + breath * 1.5;
    const beakU = new Path2D();
    beakU.moveTo(336, 54);
    beakU.bezierCurveTo(366, 55, 396, 64, 424, 82);
    beakU.bezierCurveTo(392, 78, 360, 78, 330, 78);
    beakU.closePath();
    ctx.fillStyle = '#05082c';
    ctx.fill(beakU);
    ctx.strokeStyle = 'rgba(196,212,255,0.42)';
    ctx.lineWidth = 1.3;
    ctx.stroke(beakU);
    // 喙上高光
    ctx.strokeStyle = 'rgba(220,232,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(340, 57); ctx.quadraticCurveTo(374, 60, 404, 74);
    ctx.stroke();

    ctx.save();
    ctx.translate(334, 78);
    ctx.rotate(open * 0.012);
    const beakL = new Path2D();
    beakL.moveTo(0, 0);
    beakL.bezierCurveTo(28, 2, 56, 8, 78, 20);
    beakL.bezierCurveTo(48, 16, 22, 14, -6, 10);
    beakL.closePath();
    ctx.fillStyle = '#060929';
    ctx.fill(beakL);
    ctx.strokeStyle = 'rgba(196,212,255,0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke(beakL);
    ctx.restore();

    // 眼睛
    const eyeOpen = Math.max(0.05, 1 - blink);
    ctx.save();
    ctx.translate(304, 63);
    ctx.rotate(-0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.5, 19, 0, 0, TAU);
    ctx.fillStyle = '#05082c';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.6, 16.2 * eyeOpen, 0, 0, TAU);
    ctx.fillStyle = '#f8f9ff';
    ctx.fill();
    if (eyeOpen > 0.22) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.6, 16.2 * eyeOpen, 0, 0, TAU);
      ctx.clip();
      const px = 2.6 + look * 5.4, py = 2.0;
      ctx.beginPath();
      ctx.ellipse(px, py, 6.6, 9.0, 0, 0, TAU);
      ctx.fillStyle = '#0a0d36';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px - 2.4, py - 3.2, 2.2, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 颈底银质琴枕
    ctx.save();
    ctx.translate(236, 140);
    g = ctx.createLinearGradient(-38, -10, 38, 10);
    g.addColorStop(0, '#f4f6ff');
    g.addColorStop(0.5, '#c5cdec');
    g.addColorStop(1, '#7e86bf');
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 8.5, 0, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
  }

  function drawStrings(ctx, t, vib) {
    for (let l = 0; l < 4; l++) {
      const x0 = LANE_X[l];
      const st = LANE_STYLE[l];
      const amp = 0.26 + (vib ? vib[l] : 0);
      ctx.beginPath();
      for (let y = 142; y <= HIT_Y - 2; y += 10) {
        const u = (y - 142) / (HIT_Y - 142);
        const env = Math.sin(Math.PI * u);
        const ph = (y - 142) * 0.055;
        const x = x0 + env * (Math.sin(ph - t * 42) * amp * 0.95 + Math.sin(y * 0.02 + t * 1.3 + l) * 0.55);
        if (y === 142) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${st.rgb},0.15)`;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(238,243,255,0.74)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
  }

  function drawBridge(ctx, t, flash) {
    // 琴桥柔光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createLinearGradient(0, HIT_Y - 20, 0, HIT_Y + 20);
    g.addColorStop(0, 'rgba(160,185,255,0)');
    g.addColorStop(0.5, 'rgba(190,210,255,0.20)');
    g.addColorStop(1, 'rgba(160,185,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(40, HIT_Y - 20, 400, 40);
    ctx.restore();

    // 主线
    const lg = ctx.createLinearGradient(40, 0, 440, 0);
    lg.addColorStop(0, 'rgba(210,222,255,0)');
    lg.addColorStop(0.1, 'rgba(226,234,255,0.82)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.96)');
    lg.addColorStop(0.9, 'rgba(226,234,255,0.82)');
    lg.addColorStop(1, 'rgba(210,222,255,0)');
    ctx.strokeStyle = lg;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(42, HIT_Y);
    ctx.lineTo(438, HIT_Y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(190,205,255,0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, HIT_Y + 7);
    ctx.lineTo(416, HIT_Y + 7);
    ctx.stroke();

    for (let l = 0; l < 4; l++) {
      const x = LANE_X[l];
      const st = LANE_STYLE[l];
      const f = flash ? flash[l] : 0;

      // 命中光晕
      const hg = ctx.createRadialGradient(x, HIT_Y, 2, x, HIT_Y, 36 + f * 26);
      hg.addColorStop(0, `rgba(${st.rgb},${(0.32 + f * 0.58).toFixed(3)})`);
      hg.addColorStop(1, `rgba(${st.rgb},0)`);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(x, HIT_Y, 36 + f * 26, 0, TAU);
      ctx.fill();

      // 菱形琴码
      ctx.save();
      ctx.translate(x, HIT_Y);
      ctx.rotate(Math.PI / 4);
      const s = 7 + f * 3.5;
      rr(ctx, -s, -s, s * 2, s * 2, 3);
      ctx.fillStyle = f > 0.05 ? '#ffffff' : st.light;
      ctx.fill();
      ctx.strokeStyle = `rgba(${st.rgb},0.95)`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // 键位徽记（置于琴鼓内盘上部）
      const by = HIT_Y + 46;
      const bs = 1 + f * 0.16;
      ctx.save();
      ctx.translate(x, by);
      ctx.scale(bs, bs);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.fillStyle = `rgba(8,11,52,${(0.62 + 0.26 * f).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${st.rgb},${(0.55 + 0.45 * f).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = f > 0.3 ? '#ffffff' : `rgba(${st.rgb},0.94)`;
      ctx.font = '700 15px ui-monospace, "SFMono-Regular", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(KEY_LABELS[l], 0, 1);
      ctx.restore();
    }
  }

  function drawNote(ctx, n, y, alpha, missed) {
    const st = LANE_STYLE[n.lane];
    const x = LANE_X[n.lane];
    const isArp = n.kind === 'arp';
    const w = isArp ? 60 : 76;
    const h = isArp ? 21 : 27;

    if (missed) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.55;
      rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
      ctx.fillStyle = 'rgba(88,94,150,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,196,230,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    // 光晕
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gg = ctx.createRadialGradient(x, y, 4, x, y, 68);
    gg.addColorStop(0, `rgba(${st.rgb},0.40)`);
    gg.addColorStop(0.5, `rgba(${st.rgb},0.15)`);
    gg.addColorStop(1, `rgba(${st.rgb},0)`);
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(x, y, 64, 40, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 拖尾
    const tg = ctx.createLinearGradient(0, y - 92, 0, y);
    tg.addColorStop(0, `rgba(${st.rgb},0)`);
    tg.addColorStop(1, `rgba(${st.rgb},0.36)`);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.28, y - 92);
    ctx.lineTo(x + w * 0.28, y - 92);
    ctx.lineTo(x + w * 0.46, y);
    ctx.lineTo(x - w * 0.46, y);
    ctx.closePath();
    ctx.fill();

    // 主体
    ctx.save();
    rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    const bg = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.28, st.light);
    bg.addColorStop(0.7, st.mid);
    bg.addColorStop(1, st.deep);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = patStipDark;
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.restore();
    ctx.shadowColor = `rgba(${st.rgb},0.9)`;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 高光
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.28, y - h * 0.24);
    ctx.lineTo(x + w * 0.28, y - h * 0.24);
    ctx.stroke();

    // 中心徽记
    ctx.fillStyle = '#182055';
    if (isArp) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      rr(ctx, -3.6, -3.6, 7.2, 7.2, 1.5);
      ctx.fill();
      ctx.restore();
    } else {
      starPath(ctx, x, y, 8.4, 0.25, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEffects(ctx) {
    // 光环
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < fx.rings.length; i++) {
      const r = fx.rings[i];
      if (r.life < 0) continue;
      const k = clamp(r.life / r.max, 0, 1);
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2));
      ctx.strokeStyle = `rgba(${r.rgb},${((1 - k) * 0.9).toFixed(3)})`;
      ctx.lineWidth = r.lw * (1 - k * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, TAU);
      ctx.stroke();
    }
    // 星屑
    for (let i = 0; i < fx.particles.length; i++) {
      const p = fx.particles[i];
      const k = clamp(p.life / p.max, 0, 1);
      const a = Math.pow(1 - k, 1.15) * (p.a == null ? 1 : p.a);
      if (a <= 0.01) continue;
      if (p.type === 'star') {
        ctx.fillStyle = `rgba(${p.rgb},${a.toFixed(3)})`;
        starPath(ctx, p.x, p.y, p.size * 2.1 + 2.4, 0.24, p.rot);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(${p.rgb},${(a * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // 判定字
    for (let i = 0; i < fx.pops.length; i++) {
      const p = fx.pops[i];
      const k = clamp(p.life / p.max, 0, 1);
      const rise = 36 * (1 - Math.pow(1 - k, 2));
      const alpha = k < 0.14 ? k / 0.14 : (1 - k) / 0.86;
      const sc = 0.82 + 0.28 * Math.min(1, k * 6);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(p.x, p.y - rise);
      ctx.scale(sc, sc);
      ctx.font = '700 40px "STKaiti", "KaiTi", "Kaiti SC", "Songti SC", "SimSun", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (p.glow) {
        ctx.shadowColor = `rgba(${p.rgb},0.9)`;
        ctx.shadowBlur = 18;
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(8,10,52,0.6)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = `rgb(${p.rgb})`;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     特效步进
     ------------------------------------------------------------------------ */
  function stepFx(dt, t) {
    // 眨眼
    fx.blinkT += dt;
    if (fx.blinkT >= fx.blinkNext && !fx.blinkOn) {
      fx.blinkT = 0;
      fx.blinkNext = 2.6 + Math.random() * 3.4;
      fx.blinkOn = true;
      fx.blinkPhase = 0;
    }
    if (fx.blinkOn) {
      fx.blinkPhase += dt / 0.17;
      if (fx.blinkPhase >= 1) { fx.blinkOn = false; fx.blink = 0; }
      else fx.blink = Math.sin(clamp(fx.blinkPhase, 0, 1) * Math.PI);
    }

    // 眼神与衰减
    fx.look += (fx.lookTarget - fx.look) * Math.min(1, dt * 8);
    for (let l = 0; l < 4; l++) {
      fx.stringVib[l] = Math.max(0, fx.stringVib[l] - dt * 9.5);
      fx.laneFlash[l] = Math.max(0, fx.laneFlash[l] - dt * 3.3);
    }
    fx.orbPulse = Math.max(0, fx.orbPulse - dt * 2.1);
    fx.wing = Math.max(0, fx.wing - dt * 2.7);
    fx.shake = Math.max(0, fx.shake - dt * 30);

    // 粒子
    for (let i = fx.particles.length - 1; i >= 0; i--) {
      const p = fx.particles[i];
      p.life += dt;
      if (p.life >= p.max) { fx.particles.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vy *= p.type === 'dot' ? drag : drag;
      p.rot += p.vr * dt;
    }
    for (let i = fx.rings.length - 1; i >= 0; i--) {
      const r = fx.rings[i];
      r.life += dt;
      if (r.life >= r.max) fx.rings.splice(i, 1);
    }
    for (let i = fx.pops.length - 1; i >= 0; i--) {
      const p = fx.pops[i];
      p.life += dt;
      if (p.life >= p.max) fx.pops.splice(i, 1);
    }
  }

  function spawnBurst(lane, quality) {
    const st = LANE_STYLE[lane];
    const x = LANE_X[lane], y = HIT_Y;
    const perfect = quality === 'perfect';
    const n = perfect ? 26 : 15;
    const palette = perfect ? [st.rgb, st.rgb, '255,255,255', '255,226,156'] : [st.rgb, st.rgb, '236,242,255'];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * (perfect ? 2.7 : 2.1);
      const sp = 70 + Math.random() * (perfect ? 390 : 270);
      fx.particles.push({
        x: x + (Math.random() - 0.5) * 54,
        y: y - 3 + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        g: 300 + Math.random() * 280,
        drag: 1.9,
        life: 0,
        max: 0.42 + Math.random() * 0.48,
        size: 1.5 + Math.random() * 2.6,
        rgb: palette[Math.floor(Math.random() * palette.length)],
        type: Math.random() < 0.3 ? 'star' : 'dot',
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 8
      });
    }
    fx.rings.push({ x, y, r0: 14, r1: perfect ? 96 : 70, life: 0, max: 0.44, rgb: st.rgb, lw: perfect ? 2.8 : 2 });
    if (perfect) {
      fx.rings.push({ x, y, r0: 30, r1: 126, life: -0.05, max: 0.56, rgb: '255,255,255', lw: 1.4 });
    }
    // 同一根琴弦上只保留最新的判定字，避免叠字
    for (let i = fx.pops.length - 1; i >= 0; i--) {
      if (Math.abs(fx.pops[i].x - x) < 24) fx.pops.splice(i, 1);
    }
    fx.pops.push({
      text: perfect ? '天籁' : '合拍',
      rgb: perfect ? '255,224,150' : st.rgb,
      x, y: HIT_Y - 58, life: 0, max: perfect ? 0.68 : 0.56, glow: perfect
    });
    if (fx.pops.length > 6) fx.pops.shift();
    if (fx.particles.length > 460) fx.particles.splice(0, fx.particles.length - 460);
    if (fx.rings.length > 18) fx.rings.splice(0, fx.rings.length - 18);
  }

  function spawnMissFx(lane) {
    fx.rings.push({ x: LANE_X[lane], y: HIT_Y, r0: 10, r1: 48, life: 0, max: 0.36, rgb: '126,116,190', lw: 1.6 });
    fx.pops.push({ text: '失弦', rgb: '176,166,230', x: LANE_X[lane], y: HIT_Y - 54, life: 0, max: 0.66, glow: false });
    if (fx.pops.length > 6) fx.pops.shift();
    fx.shake = Math.max(fx.shake, 4.5);
  }

  /* ------------------------------------------------------------------------
     整帧渲染
     ------------------------------------------------------------------------ */
  function drawCommonField(ctx, t) {
    drawLaneAura(ctx, t);
    drawOrb(ctx, t, fx.orbPulse, fx.orbLane, state.screen === 'landing' || state.screen === 'loadingGesture');
    drawCrest(ctx, t, { blink: fx.blink, wing: fx.wing, look: fx.look });
    drawStrings(ctx, t, fx.stringVib);
    drawBridge(ctx, t, fx.laneFlash);
  }

  function renderIdleField(t, dt) {
    // 自动拨弦演示
    if (t >= fx.idleNext) {
      const seq = [2, 3, 1, 2, 0, 1, 3, 2];
      const lane = seq[fx.idleIdx % seq.length];
      fx.idleIdx++;
      fx.idleNext = t + 0.95;
      fx.stringVib[lane] = 6.2;
      fx.laneFlash[lane] = 0.85;
      fx.orbPulse = 1;
      fx.orbLane = lane;
      fx.wing = 0.85;
      fx.lookTarget = (LANE_X[lane] - 304) / 42;
      for (let i = 0; i < 7; i++) {
        fx.particles.push({
          x: LANE_X[lane] + (Math.random() - 0.5) * 40,
          y: HIT_Y - 6,
          vx: (Math.random() - 0.5) * 80,
          vy: -40 - Math.random() * 120,
          g: -34,
          drag: 1.5,
          life: 0,
          max: 0.6 + Math.random() * 0.5,
          size: 1.3 + Math.random() * 1.8,
          rgb: LANE_STYLE[lane].rgb,
          type: Math.random() < 0.42 ? 'star' : 'dot',
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 5
        });
      }
      if (fx.particles.length > 80) fx.particles.splice(0, fx.particles.length - 80);
    }
    stepFx(dt, t);
    const ctx = beginFieldFrame(t);
    drawCommonField(ctx, t);
    drawEffects(ctx);
    ctx.restore();
  }

  function renderPlayingField(now, t, dt) {
    stepFx(dt, t);
    const ctx = beginFieldFrame(t);
    drawCommonField(ctx, t);

    const ch = state.chart;
    if (ch) {
      const approach = ch.approachSec;
      const late = getWindows().late;
      for (let i = 0; i < ch.notes.length; i++) {
        const n = ch.notes[i];
        const dtN = n.time - now;
        if (dtN > approach) break;
        if (dtN < -0.75) continue;
        const prog = clamp(dtN / approach, -0.45, 1);
        const y = HIT_Y - prog * (HIT_Y - SPAWN_Y);
        if (!n.judged) {
          const alpha = clamp((y - SPAWN_Y + 6) / 30, 0, 1);
          if (alpha > 0.01) drawNote(ctx, n, y, alpha, false);
        } else if (n.result === 'miss') {
          const age = now - (n.time + late);
          if (age >= 0 && age < 0.5) {
            drawNote(ctx, n, y, 1 - age / 0.5, true);
          }
        }
      }
    }
    drawEffects(ctx);
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     HUD
     ------------------------------------------------------------------------ */
  function getWindows() {
    const w = state.chart.windows;
    const bonus = state.mode === 'gesture' ? w.gestureBonus : 0;
    return { perfect: w.perfect + bonus, good: w.good + bonus, late: w.late + bonus };
  }

  function updateHudStats(bump) {
    scoreEl.textContent = String(Math.max(0, Math.round(state.score))).padStart(6, '0');
    comboEl.textContent = state.combo;
    comboBox.classList.toggle('hot', state.combo >= 10);
    const acc = state.judged ? (state.accSum / state.judged) * 100 : 100;
    accEl.textContent = acc.toFixed(1) + '%';
    if (bump && state.combo > 0) {
      comboBox.classList.remove('bump');
      void comboBox.offsetWidth;
      comboBox.classList.add('bump');
    }
  }

  function buildProgressTicks() {
    progressTicks.innerHTML = '';
    const ch = state.chart;
    if (!ch) return;
    ch.sections.forEach((s) => {
      const tick = document.createElement('i');
      tick.style.left = (s.startTime / ch.totalTime * 100).toFixed(2) + '%';
      tick.title = s.name;
      progressTicks.appendChild(tick);
    });
    const outro = document.createElement('i');
    outro.style.left = (SCORE_DATA.outroStart * BEAT / ch.totalTime * 100).toFixed(2) + '%';
    outro.title = '尾声';
    progressTicks.appendChild(outro);
  }

  function updateHudTime(now) {
    const ch = state.chart;
    if (!ch) return;
    const total = ch.totalTime;
    const p = clamp(now / total, 0, 1);
    progressFill.style.width = (p * 100).toFixed(2) + '%';
    progressHead.style.left = (p * 100).toFixed(2) + '%';
    timeNow.textContent = fmtTime(clamp(now, 0, total)) + ' / ' + fmtTime(total);
    const beat = Math.max(0, now / BEAT);
    let key = 'outro', label = '尾声';
    if (beat < SCORE_DATA.outroStart) {
      for (let i = ch.sections.length - 1; i >= 0; i--) {
        if (beat >= ch.sections[i].start) {
          key = ch.sections[i].id;
          label = ch.sections[i].name;
          break;
        }
      }
    }
    if (key !== state.sectionKey) {
      state.sectionKey = key;
      sectionName.textContent = label;
      sectionName.classList.remove('flip');
      void sectionName.offsetWidth;
      sectionName.classList.add('flip');
    }
  }

  function updateCountIn(now) {
    const beat = now / BEAT;
    let idx = -1, label = '';
    if (beat < -COUNT_IN_BEATS) { idx = -2; }
    else if (beat < -3) { idx = 0; label = '准备'; }
    else if (beat < -2) { idx = 1; label = '三'; }
    else if (beat < -1) { idx = 2; label = '二'; }
    else if (beat < 0) { idx = 3; label = '一'; }
    else if (beat < 0.62) { idx = 4; label = '拨弦'; }
    if (idx === state.countIdx) return;
    state.countIdx = idx;
    if (label) {
      countinText.textContent = label;
      countinText.classList.toggle('go', idx === 4);
      countinText.classList.toggle('ready', idx === 0);
      countinText.classList.remove('pop');
      void countinText.offsetWidth;
      countinText.classList.add('pop');
      countin.classList.add('show');
    } else {
      countin.classList.remove('show');
    }
  }

  function showMilestone(text) {
    milestone.textContent = text;
    milestone.classList.remove('show');
    void milestone.offsetWidth;
    milestone.classList.add('show');
    clearTimeout(state.milestoneTimer);
    state.milestoneTimer = setTimeout(() => milestone.classList.remove('show'), 1600);
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1500);
  }

  /* ------------------------------------------------------------------------
     判定
     ------------------------------------------------------------------------ */
  function applyHit(n, quality, delta, lane, via) {
    n.judged = true;
    n.result = quality;
    n.hitAt = engine.songTime();
    state.counts[quality]++;
    state.judged++;
    state.combo++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const base = quality === 'perfect' ? 1000 : 600;
    const bonus = Math.min(100, state.combo) * (quality === 'perfect' ? 5 : 2);
    state.score += base + bonus;
    state.accSum += quality === 'perfect' ? 1 : GOOD_WEIGHT;

    fx.stringVib[lane] = quality === 'perfect' ? 8.4 : 6.2;
    fx.laneFlash[lane] = 1;
    fx.orbPulse = Math.min(1, fx.orbPulse + (quality === 'perfect' ? 0.62 : 0.42));
    fx.orbLane = lane;
    fx.wing = Math.min(1, fx.wing + (quality === 'perfect' ? 0.65 : 0.45));
    fx.lookTarget = (LANE_X[lane] - 304) / 36;
    fx.lastLane = lane;
    spawnBurst(lane, quality);
    if (via !== 'bot') engine.sfxHit(lane, n.midi, quality);

    if (state.combo > 0 && state.combo % 25 === 0) {
      const msg = MILESTONES[state.combo] || '余音不绝';
      showMilestone(state.combo + ' 连击 · ' + msg);
      fx.rings.push({ x: ORB_X, y: ORB_Y, r0: ORB_R - 20, r1: ORB_R + 96, life: 0, max: 0.95, rgb: '255,226,156', lw: 3 });
      fx.rings.push({ x: ORB_X, y: ORB_Y, r0: ORB_R - 10, r1: ORB_R + 150, life: 0.06, max: 1.15, rgb: '200,216,255', lw: 1.6 });
      if (state.combo >= 25) engine.sfxCombo();
    }
    updateHudStats(true);
  }

  function applyMiss(n) {
    n.judged = true;
    n.result = 'miss';
    n.lateAt = engine.songTime();
    state.counts.miss++;
    state.judged++;
    state.combo = 0;
    spawnMissFx(n.lane);
    engine.sfxMiss();
    updateHudStats(false);
  }

  function pressLane(lane, source) {
    if (state.screen !== 'playing' || state.finishing || !state.chart) return;
    let now = engine.songTime();
    if (source === 'gesture') now -= 0.03; // 摄像头识别的固有延迟补偿
    const win = getWindows();
    let best = null, bestAbs = 1e9;
    const notes = state.chart.notes;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (n.lane !== lane || n.judged) continue;
      const d = now - n.time;
      if (d > win.good) continue; // 这枚已经错过判定窗口，继续看后面的音符
      if (d < -win.good) continue;
      const ad = Math.abs(d);
      if (ad <= win.good && ad < bestAbs) {
        bestAbs = ad;
        best = n;
      }
    }
    if (best) {
      const quality = bestAbs <= win.perfect ? 'perfect' : 'good';
      applyHit(best, quality, now - best.time, lane, source);
    } else {
      // 空拨：只留下琴弦余振，不扣分
      fx.stringVib[lane] = Math.max(fx.stringVib[lane], 3.2);
      fx.laneFlash[lane] = Math.max(fx.laneFlash[lane], 0.42);
      fx.lookTarget = (LANE_X[lane] - 304) / 42;
      if (source !== 'bot') engine.sfxUi('tick');
    }
  }

  /* ------------------------------------------------------------------------
     游玩更新
     ------------------------------------------------------------------------ */
  function updatePlaying(now, dt, t) {
    const ch = state.chart;
    if (!ch) return;
    updateCountIn(now);

    // 自动演示
    if (state.bot) {
      for (let i = 0; i < ch.notes.length; i++) {
        const n = ch.notes[i];
        if (!n.judged && n.time <= now + 0.004) {
          applyHit(n, 'perfect', 0, n.lane, 'bot');
        }
      }
    }

    const win = getWindows();
    for (let i = 0; i < ch.notes.length; i++) {
      const n = ch.notes[i];
      if (n.judged) continue;
      if (n.time - now > win.late + 0.02) break;
      if (now > n.time + win.late) applyMiss(n);
    }

    updateHudTime(now);

    if (now >= ch.endTime && !state.finishing) {
      state.finishing = true;
      countin.classList.remove('show');
      stopGesture();
      state.resultTimer = setTimeout(showResult, state.bot ? 40 : 640);
    }
  }

  /* ------------------------------------------------------------------------
     流程：开始 / 暂停 / 结算 / 回主页
     ------------------------------------------------------------------------ */
  function resetRunState() {
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.counts = { perfect: 0, good: 0, miss: 0 };
    state.judged = 0;
    state.accSum = 0;
    state.finishing = false;
    state.countIdx = -99;
    state.sectionKey = '';
    if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = 0; }
    fx.particles.length = 0;
    fx.rings.length = 0;
    fx.pops.length = 0;
    for (let l = 0; l < 4; l++) { fx.stringVib[l] = 0; fx.laneFlash[l] = 0; }
    fx.orbPulse = 0;
    fx.wing = 0;
    fx.shake = 0;
    fx.look = 0;
    fx.lookTarget = 0;
    fx.blink = 0;
    fx.blinkOn = false;
    fx.blinkT = 0;
    fx.blinkNext = 2.2;
    milestone.classList.remove('show');
    countin.classList.remove('show');
  }

  function hideOverlays() {
    pauseScreen.hidden = true;
    resultScreen.hidden = true;
    gestureLoading.hidden = true;
  }

  // 手势模式：连续十六分音只保留第一枚，让捏合手势跟得上（分数与准度按简化后的谱面计算）
  function simplifyChartForGesture(ch) {
    const kept = [];
    for (let i = 0; i < ch.notes.length; i++) {
      const n = ch.notes[i];
      if (kept.length && n.time - kept[kept.length - 1].time < 0.21) continue;
      kept.push(n);
    }
    kept.forEach((n, i) => { n.index = i; });
    ch.notes = kept;
    ch.total = kept.length;
    ch.count = {
      melody: kept.filter((n) => n.kind === 'melody').length,
      arp: kept.filter((n) => n.kind === 'arp').length
    };
    return ch;
  }

  async function beginSong() {
    hideOverlays();
    state.chart = chart.buildChart(SCORE_DATA, state.diffKey);
    if (state.mode === 'gesture') simplifyChartForGesture(state.chart);
    resetRunState();
    state.demo = null;

    app.classList.remove('mode-landing', 'mode-result', 'mode-paused');
    app.classList.add('mode-playing');
    landing.classList.remove('enter');
    landing.classList.add('hidden');
    hud.classList.add('show');
    gesturePanel.hidden = !(state.mode === 'gesture' && state.sensor && state.sensor.state === 'ready');
    hudDiff.textContent = state.chart.diff.name;
    hudMode.textContent = modeLabel();
    buildProgressTicks();
    updateHudStats(false);
    scoreEl.textContent = '000000';
    accEl.textContent = '100.0%';
    timeNow.textContent = '0:00 / ' + fmtTime(state.chart.totalTime);
    resizeField();

    state.screen = 'starting';
    try {
      await engine.startRun();
    } catch (err) {
      console.warn('[audio] startRun failed', err);
    }
    state.screen = 'playing';
    state.countIdx = -99;
    fx.idleNext = 0;
    lastFrameTs = performance.now();
    updateHudTime(engine.songTime());
  }

  function showLandingStatus(text, isError) {
    landingStatus.textContent = text || '';
    landingStatus.classList.toggle('error', !!isError);
    landingStatus.classList.toggle('neutral', !isError);
  }

  function setMode(mode, silent) {
    state.mode = mode === 'gesture' ? 'gesture' : 'keys';
    $$('.seg-btn', segMode).forEach((b) => {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if (startSub) startSub.textContent = state.mode === 'gesture' ? '将请求摄像头权限' : 'Enter';
    if (!silent) {
      if (state.mode === 'gesture') {
        setModeNote('开始时将请求摄像头权限 · 画面仅在本机识别，不会上传');
      } else {
        showLandingStatus('', false);
      }
    }
  }

  function setModeNote(text) {
    landingStatus.textContent = text;
    landingStatus.classList.remove('error');
    landingStatus.classList.add('neutral');
  }

  function setDiff(key, silent) {
    if (!chart.DIFFICULTIES[key]) key = 'normal';
    state.diffKey = key;
    $$('.diff-btn', segDiff).forEach((b) => {
      const on = b.dataset.diff === state.diffKey;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    diffDesc.textContent = chart.DIFFICULTIES[key].desc;
    updateBest();
  }

  function loadBest() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
  }

  function saveBest(map) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(map)); } catch (e) { /* 忽略隐私模式 */ }
  }

  function updateBest() {
    const map = loadBest();
    const b = map[state.diffKey];
    if (b && typeof b.score === 'number' && b.score > 0) {
      bestScoreEl.textContent = fmtScore(b.score);
      bestMetaEl.textContent = '准度 ' + (b.acc * 100).toFixed(1) + '% · 最大连击 ' + b.combo + (b.rank ? ' · ' + b.rank : '');
    } else {
      bestScoreEl.textContent = '—';
      bestMetaEl.textContent = '尚未留下弦音';
    }
  }

  function showLandingScreen() {
    hideOverlays();
    app.classList.remove('mode-playing', 'mode-paused', 'mode-result', 'mode-loading');
    app.classList.add('mode-landing');
    landing.classList.remove('hidden', 'enter');
    void landing.offsetWidth;
    landing.classList.add('enter');
    hud.classList.remove('show');
    gesturePanel.hidden = true;
    countin.classList.remove('show');
    milestone.classList.remove('show');
    state.screen = 'landing';
    state.finishing = false;
    if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = 0; }
    updateBest();
  }

  /* ---- 手势生命周期 ---- */
  function onGestureTrigger(lane, info) {
    if (state.screen === 'playing') pressLane(lane, 'gesture');
  }

  function onGestureState(st, text) {
    if (!state.sensor) return;
    if (gpText && text) gpText.textContent = text;
    if (state.screen === 'loadingGesture' && glText) {
      if (st === 'loading' && text === '正在唤醒手势星轨…') {
        glText.textContent = '正在加载手部识别模型（首次约需数秒）…';
      }
    }
  }

  function stopGesture() {
    if (state.sensor) {
      try { state.sensor.stop(); } catch (e) { /* noop */ }
      state.sensor = null;
    }
    gesturePanel.hidden = true;
  }

  function cancelGestureLoading() {
    if (state.screen !== 'loadingGesture') return;
    state.gestureCancel = true;
    gestureLoading.hidden = true;
    if (state.sensor) {
      try { state.sensor.stop(); } catch (e) { /* noop */ }
      state.sensor = null;
    }
    showLandingScreen();
    showLandingStatus('已取消手势感应。可重新开始，或改用键盘拨弦。', false);
  }

  async function launchSong() {
    if (state.launching) return;
    if (state.screen !== 'landing' && state.screen !== 'result' && state.screen !== 'paused') return;
    state.launching = true;
    // 在用户点击的同一调用栈内解锁音频（对 iOS Safari 等要求手势后才能发声的浏览器很重要）
    const actx = engine.ensure();
    if (actx && actx.state !== 'running') {
      try { actx.resume(); } catch (e) { /* noop */ }
    }

    try {
      if (state.mode === 'gesture') {
        state.screen = 'loadingGesture';
        state.gestureCancel = false;
        if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = 0; }
        hideOverlays();
        pauseScreen.hidden = true; resultScreen.hidden = true;
        if (state.resultTimer) clearTimeout(state.resultTimer);
        glText.textContent = '正在打开摄像头…';
        gestureLoading.hidden = false;
        app.classList.add('mode-loading');

        let sensor = state.sensor;
        if (!sensor || sensor.state !== 'ready') {
          if (sensor) { try { sensor.stop(); } catch (e) { /* noop */ } }
          sensor = new GestureSensor({ onTrigger: onGestureTrigger, onState: onGestureState });
          state.sensor = sensor;
          let res = null, failed = null;
          try {
            res = await sensor.start();
          } catch (err) {
            failed = err;
          }
          if (state.gestureCancel) {
            gestureLoading.hidden = true;
            state.launching = false;
            return;
          }
          if (failed || !res) {
            gestureLoading.hidden = true;
            if (state.sensor) { try { state.sensor.stop(); } catch (e) { /* noop */ } state.sensor = null; }
            state.launching = false;
            showLandingScreen();
            setMode('keys');
            const reason = failed && failed.userFacing ? failed.message : '摄像头或手势模型不可用';
            showLandingStatus('未能启用手势：' + reason + '。已切换为键盘拨弦，可再次开始。', true);
            return;
          }
          state.gestureKind = sensor.mode;
          gpTitle.textContent = sensor.mode === 'motion' ? '光感手势' : '手势感应';
          gpText.textContent = sensor.statusText || (sensor.mode === 'motion' ? '在琴弦对应区域挥手' : '轻捏食指与拇指 · 拨动琴弦');
        } else {
          state.gestureKind = sensor.mode;
        }
        if (state.screen !== 'loadingGesture') { state.launching = false; return; }
        gestureLoading.hidden = true;
      } else {
        gesturePanel.hidden = true;
      }
      await beginSong();
    } finally {
      state.launching = false;
      app.classList.remove('mode-loading');
    }
  }

  function pauseGame() {
    if (state.screen !== 'playing' || state.finishing) return;
    state.screen = 'paused';
    engine.pause();
    milestone.classList.remove('show');
    countin.classList.remove('show');
    pauseMeta.textContent = state.chart.diff.name + ' · ' + modeLabel() + ' · ' + state.chart.total + ' 音';
    btnSwitchKeys.hidden = state.mode !== 'gesture';
    pauseScreen.hidden = false;
    app.classList.add('mode-paused');
  }

  function resumeGame() {
    if (state.screen !== 'paused') return;
    pauseScreen.hidden = true;
    app.classList.remove('mode-paused');
    engine.resume();
    state.screen = 'playing';
    lastFrameTs = performance.now();
  }

  function retryFromPaused() {
    if (state.screen !== 'paused') return;
    pauseScreen.hidden = true;
    app.classList.remove('mode-paused');
    state.screen = 'starting';
    if (state.mode === 'gesture' && (!state.sensor || state.sensor.state !== 'ready')) {
      state.screen = 'paused';
      launchSong();
      return;
    }
    beginSong();
  }

  function switchToKeysWhilePaused() {
    if (state.screen !== 'paused') return;
    stopGesture();
    setMode('keys', true);
    state.gestureKind = '';
    hudMode.textContent = modeLabel();
    btnSwitchKeys.hidden = true;
    showToast('已改用键盘拨弦 · 继续弹奏');
    resumeGame();
  }

  function computeRank(acc, miss) {
    if (acc >= 0.95 && miss <= 2) return { rank: '天籁', sub: '弦音通神，星月为君停驻。', cls: 'rank-top' };
    if (acc >= 0.86) return { rank: '清越', sub: '四弦清响，已入佳境。', cls: 'rank-gold' };
    if (acc >= 0.70) return { rank: '合拍', sub: '星音相和，夜色渐明。', cls: 'rank-cyan' };
    return { rank: '余音', sub: '弦声未散，再奏一曲便熟。', cls: 'rank-soft' };
  }

  function showResult() {
    if (state.screen !== 'playing' && state.screen !== 'paused') return;
    state.resultTimer = 0;
    pauseScreen.hidden = true;
    countin.classList.remove('show');
    milestone.classList.remove('show');
    state.screen = 'result';
    const total = Math.max(1, state.chart.total);
    const acc = clamp(state.accSum / total, 0, 1);
    const rk = computeRank(acc, state.counts.miss);

    resRank.textContent = rk.rank;
    resRank.className = 'res-rank ' + rk.cls;
    resSub.textContent = rk.sub;
    resScore.textContent = fmtScore(state.score);
    resCombo.textContent = String(state.maxCombo);
    resAcc.textContent = (acc * 100).toFixed(1) + '%';
    resPerfect.textContent = String(state.counts.perfect);
    resGood.textContent = String(state.counts.good);
    resMiss.textContent = String(state.counts.miss);
    resMeta.textContent = state.chart.diff.name + ' · ' + modeLabel() + ' · 共 ' + total + ' 音';

    const map = loadBest();
    const prev = map[state.diffKey];
    const isNew = state.score > 0 && (!prev || state.score > prev.score);
    if (isNew && !state.bot) {
      map[state.diffKey] = {
        score: Math.round(state.score), acc: Number(acc.toFixed(4)), combo: state.maxCombo,
        rank: rk.rank, mode: modeLabel(), date: Date.now()
      };
      saveBest(map);
    }
    resNew.hidden = false;
    if (isNew) {
      resNew.textContent = '新纪录 · 已收入星笺';
    } else if (prev) {
      resNew.textContent = '最佳 ' + fmtScore(prev.score);
    } else {
      resNew.textContent = '再接再厉 · 已记下这一曲的弦音';
    }

    app.classList.remove('mode-playing', 'mode-paused');
    app.classList.add('mode-result');
    resultScreen.hidden = false;
    state.resultShownAt = performance.now();
    stopGesture();
  }

  function goHome() {
    if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = 0; }
    stopGesture();
    engine.stop(0.5);
    state.finishing = false;
    showLandingScreen();
    countin.classList.remove('show');
    fx.particles.length = 0;
    fx.rings.length = 0;
    fx.pops.length = 0;
    fx.idleNext = 0;
  }

  async function retry() {
    if (state.launching) return;
    resultScreen.hidden = true;
    pauseScreen.hidden = true;
    if (state.mode === 'gesture') {
      stopGesture();
      // 保持 result 状态作为 launchSong 的入口，重新获取摄像头后再开一局
      state.screen = 'result';
      await launchSong();
      return;
    }
    await beginSong();
  }

  /* ------------------------------------------------------------------------
     输入事件
     ------------------------------------------------------------------------ */
  const KEYMAP = {
    KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3,
    Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3,
    Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3
  };

  function toggleMute() {
    engine.ensure();
    engine.setMuted(!engine.muted);
    btnMute.classList.toggle('muted', engine.muted);
    btnMute.setAttribute('aria-pressed', engine.muted ? 'true' : 'false');
    btnMute.title = engine.muted ? '取消静音 (M)' : '静音 (M)';
    const use = $('#icoSound');
    if (use) use.setAttribute('href', engine.muted ? '#symMuted' : '#symSound');
    showToast(engine.muted ? '已静音' : '已开启声音');
  }

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const code = e.code;
    const onButton = e.target && e.target.closest && e.target.closest('button');

    if (state.screen === 'landing') {
      if (code === 'Enter' || code === 'Space') {
        if (onButton) return; // 焦点在按钮上时，交给按钮自身的点击行为
        e.preventDefault();
        if (!e.repeat) launchSong();
      } else if (code === 'KeyG') {
        setMode(state.mode === 'gesture' ? 'keys' : 'gesture');
        engine.ensure(); engine.sfxUi('tick');
      } else if (code === 'KeyM') {
        toggleMute();
      } else if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        setDiff(['easy', 'normal', 'hard'][Number(code.slice(-1)) - 1]);
        engine.ensure(); engine.sfxUi('tick');
      }
      return;
    }

    if (state.screen === 'loadingGesture') {
      if (code === 'Escape') { e.preventDefault(); cancelGestureLoading(); }
      return;
    }

    if (state.screen === 'playing') {
      if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); if (!e.repeat) pauseGame(); return; }
      if (code === 'KeyM') { if (!e.repeat) toggleMute(); return; }
      const lane = KEYMAP[code];
      if (lane != null) {
        e.preventDefault();
        if (!e.repeat) pressLane(lane, 'keys');
      }
      return;
    }

    if (state.screen === 'paused') {
      if (code === 'Escape' || code === 'KeyP' || code === 'Enter' || code === 'Space') {
        if (onButton && (code === 'Enter' || code === 'Space')) return; // 交给焦点按钮自身
        e.preventDefault();
        if (!e.repeat) resumeGame();
      } else if (code === 'KeyR') {
        e.preventDefault();
        if (!e.repeat) retryFromPaused();
      } else if (code === 'KeyM') {
        if (!e.repeat) toggleMute();
      }
      return;
    }

    if (state.screen === 'result') {
      if (performance.now() - state.resultShownAt < 450) return;
      if (code === 'Enter') {
        if (onButton) return;
        e.preventDefault();
        if (!e.repeat) retry();
      } else if (code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) goHome();
      } else if (code === 'KeyM') {
        if (!e.repeat) toggleMute();
      }
    }
  });

  function bindUi() {
    segMode.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      engine.ensure(); engine.sfxUi('tick');
      setMode(btn.dataset.mode);
    });
    segDiff.addEventListener('click', (e) => {
      const btn = e.target.closest('.diff-btn');
      if (!btn) return;
      engine.ensure(); engine.sfxUi('tick');
      setDiff(btn.dataset.diff);
    });
    btnStart.addEventListener('click', () => {
      engine.ensure(); engine.sfxUi('click');
      launchSong();
    });

    fieldCanvas.addEventListener('pointerdown', (e) => {
      if (state.screen !== 'playing') return;
      e.preventDefault();
      const rect = fieldCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * FW;
      const y = (e.clientY - rect.top) / rect.height * FH;
      if (y < 604) return;
      let lane = 0, bestD = 1e9;
      for (let l = 0; l < 4; l++) {
        const d = Math.abs(x - LANE_X[l]);
        if (d < bestD) { bestD = d; lane = l; }
      }
      if (bestD > 78) return;
      pressLane(lane, 'pointer');
    });

    btnMute.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
    btnPause.addEventListener('click', (e) => { e.stopPropagation(); pauseGame(); });
    btnResume.addEventListener('click', resumeGame);
    btnRestart.addEventListener('click', retryFromPaused);
    btnSwitchKeys.addEventListener('click', switchToKeysWhilePaused);
    btnQuit.addEventListener('click', goHome);
    btnRetry.addEventListener('click', retry);
    btnHome.addEventListener('click', goHome);
    btnGestureCancel.addEventListener('click', cancelGestureLoading);
    $('#gpHide').addEventListener('click', () => { gesturePanel.classList.add('collapsed'); });
    gesturePanel.addEventListener('click', (e) => {
      if (gesturePanel.classList.contains('collapsed') && e.target.id !== 'gpHide') {
        gesturePanel.classList.remove('collapsed');
      }
    });

    window.addEventListener('blur', () => {
      if (state.screen === 'playing' && !state.bot) pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.screen === 'playing' && !state.bot) pauseGame();
    });

    window.addEventListener('resize', resizeField);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => resizeField());
      const lyre = $('#lyre');
      if (lyre) ro.observe(lyre);
    }
  }

  /* ------------------------------------------------------------------------
     主循环
     ------------------------------------------------------------------------ */
  let gesturePreviewTick = 0;

  function frame(ts) {
    const rawDt = (ts - lastFrameTs) / 1000;
    const dt = clamp(rawDt, 0, 0.05);
    lastFrameTs = ts;
    const t = ts / 1000;

    if (state.screen === 'playing') {
      const now = engine.songTime();
      updatePlaying(now, dt, t);
      if (state.screen === 'playing') {
        renderPlayingField(now, t, dt);
      }
    } else if (state.screen === 'landing' || state.screen === 'loadingGesture') {
      renderIdleField(t, dt);
    }

    // 手势预览
    if (state.sensor && state.sensor.state === 'ready' && !gesturePanel.hidden && !gesturePanel.classList.contains('collapsed')) {
      gesturePreviewTick++;
      if (gesturePreviewTick % 2 === 0) {
        try { state.sensor.drawPreview(gestureCanvas); } catch (err) { /* noop */ }
      }
    }

    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
     调试 / 演示：?demo=game|result|landing&diff=hard&mode=keys
     ------------------------------------------------------------------------ */
  function setupDemo() {
    let params;
    try { params = new URLSearchParams(location.search); } catch (e) { return; }
    const demo = params.get('demo');
    if (!demo) return;
    const d = params.get('diff');
    if (d && chart.DIFFICULTIES[d]) setDiff(d, true);
    const m = params.get('mode');
    if (m === 'gesture') setMode('gesture', true);
    state.demo = demo;
    state.bot = true;
    if (demo === 'game' || demo === 'result') {
      const seekBeat = Number(params.get('beat'));
      setTimeout(async () => {
        await launchSong();
        const ch = state.chart;
        if (!ch) return;
        if (demo === 'result') {
          // 预先把所有音符判为天籁，直接展示结算面板（仅供截图 / 样式调试）
          ch.notes.forEach((n) => applyHit(n, 'perfect', 0, n.lane, 'bot'));
          fx.particles.length = 0; fx.rings.length = 0; fx.pops.length = 0;
          state.finishing = true;
          showResult();
        } else if (isFinite(seekBeat) && seekBeat > 0) {
          // 只把目标拍之前的音符补判，再跳到目标拍附近
          const target = seekBeat * BEAT;
          ch.notes.forEach((n) => {
            if (n.time < target - 2.0) applyHit(n, 'perfect', 0, n.lane, 'bot');
          });
          fx.particles.length = 0; fx.rings.length = 0; fx.pops.length = 0;
          engine.seekBy(target - engine.songTime());
        }
      }, 120);
    }
  }

  /* ------------------------------------------------------------------------
     启动
     ------------------------------------------------------------------------ */
  function init() {
    // 调试 / 截图：?noanim=1 关闭所有 CSS 动画与过渡（也方便对动效敏感的用户手动启用）
    try {
      if (new URLSearchParams(location.search).get('noanim') === '1') {
        document.documentElement.classList.add('no-anim');
      }
    } catch (e) { /* noop */ }
    T.Scenery.init();
    buildPatterns();
    setMode('keys', true);
    setDiff('normal', true);
    resizeField();
    bindUi();
    setupDemo();
    // 先同步画一帧，避免首帧闪烁（也让无 rAF 的环境至少有一幅完整画面）
    try { renderIdleField(0.2, 0); } catch (err) { console.warn(err); }
    requestAnimationFrame((ts) => { lastFrameTs = ts; frame(ts); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
