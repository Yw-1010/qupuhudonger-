/* ==========================================================================
   弦落 · 宿敌 —— 手势感应
   方案 A（首选）：MediaPipe HandLandmarker 手部关键点，追踪食指与拇指——
                    在目标琴弦前「轻捏」，即拨动该弦。
   方案 B（兜底）：纯本地帧差「光感手势」，在四列琴弦区域挥手即可拨弦。
   所有画面仅在本机浏览器内处理，不上传。
   ========================================================================== */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

  const CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17]
  ];

  const VISION_VER = '0.10.14';
  const CDN_MJS = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VER}/vision_bundle.mjs`;
  const CDN_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VER}/wasm`;
  const CDN_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  function withTimeout(promise, ms, label) {
    return new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        reject(new Error((label || 'operation') + ' timeout'));
      }, ms);
      promise.then((v) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(v);
      }, (e) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  function friendlyCameraError(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return '摄像头权限未开启';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return '没有检测到摄像头';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return '摄像头正被其他程序占用';
    }
    if (name === 'OverconstrainedError') {
      return '摄像头不支持所需参数';
    }
    if (name === 'NotSupportedError' || name === 'TypeError') {
      return '当前浏览器或环境不支持摄像头';
    }
    return (err && err.message) ? err.message : '无法打开摄像头';
  }

  class GestureSensor {
    constructor(opts) {
      opts = opts || {};
      this.onTrigger = opts.onTrigger || function () {};
      this.onState = opts.onState || function () {};
      this.mode = 'idle';            // 'landmark' | 'motion'
      this.state = 'idle';           // idle | loading | ready | error | stopped
      this.stream = null;
      this.video = null;
      this.detector = null;
      this._raf = 0;
      this._stopped = true;
      this._lastTs = 0;
      this._handStates = new Map();
      this._hands = [];
      this._lastVideoTime = -1;
      this._errors = 0;
      this._prevGray = null;
      this._energy = [0, 0, 0, 0];
      this._baseline = [0, 0, 0, 0];
      this._lastMotionTrigger = [0, 0, 0, 0];
      this._motionFrame = 0;
      this._lastTriggerInfo = null;
      this._pulse = [0, 0, 0, 0];
      this._off = null;
      this._fpsSmooth = 30;
    }

    _setState(state, text) {
      this.state = state;
      this.statusText = text || '';
      try { this.onState(state, text || ''); } catch (e) { console.warn(e); }
    }

    /* ------------------------------------------------------------------ */
    async start() {
      if (!this._stopped) this.stop();
      this._stopped = false;
      this._setState('loading', '正在打开摄像头…');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg = '当前环境无法使用摄像头（请通过 localhost 或 HTTPS 打开）';
        this._setState('error', msg);
        this._stopped = true;
        const e = new Error(msg); e.userFacing = true; throw e;
      }

      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30, max: 60 }
          }
        });
      } catch (err) {
        if (err && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
          try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
          catch (err2) { err = err2; }
        }
        if (!stream) {
          const msg = friendlyCameraError(err);
          this._setState('error', msg);
          this._stopped = true;
          const e = new Error(msg); e.userFacing = true; e.cause = err; throw e;
        }
      }

      // 若在等待授权期间已被取消，立刻释放摄像头
      if (this._stopped) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* noop */ }
        return null;
      }

      this.stream = stream;
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
      document.body.appendChild(video);
      this.video = video;
      video.srcObject = stream;
      try { await withTimeout(video.play(), 2500, 'video.play'); } catch (e) { /* 某些浏览器 autoplay 由后续帧驱动 */ }
      if (!video.videoWidth) {
        await new Promise((resolve) => {
          let settled = false;
          const done = () => { if (!settled) { settled = true; resolve(); } };
          video.addEventListener('loadeddata', done, { once: true });
          video.addEventListener('canplay', done, { once: true });
          setTimeout(done, 1800);
        });
      }

      if (this._stopped) return null;

      this._setState('loading', '正在唤醒手势星轨…');
      let detector = null;
      try {
        detector = await this._loadLandmarker();
      } catch (err) {
        console.warn('[gesture] landmarker unavailable', err);
        detector = null;
      }
      if (this._stopped) {
        try { if (detector) detector.close(); } catch (e) { /* noop */ }
        return null;
      }

      if (detector) {
        this.detector = detector;
        this.mode = 'landmark';
        this._setState('ready', '轻捏食指与拇指 · 拨动琴弦');
      } else {
        // 离线 / 模型不可用：退到帧差光感手势
        this.mode = 'motion';
        this._initMotion();
        this._setState('ready', '光感模式 · 在琴弦对应区域挥手');
      }

      this._lastVideoTime = -1;
      this._loop();
      return { mode: this.mode };
    }

    async _loadLandmarker() {
      const attempts = [];
      if (/^https?:/.test(location.protocol)) {
        attempts.push(async () => {
          const base = new URL('assets/gesture/', document.baseURI).href;
          const vision = await import(base + 'vision_bundle.mjs');
          return this._createLandmarker(vision, base + 'wasm', base + 'hand_landmarker.task');
        });
      }
      attempts.push(async () => {
        const vision = await import(CDN_MJS);
        return this._createLandmarker(vision, CDN_WASM, CDN_MODEL);
      });

      for (let i = 0; i < attempts.length; i++) {
        if (this._stopped) return null;
        try {
          const lm = await withTimeout(attempts[i](), i === 0 ? 11000 : 12000, 'landmarker');
          if (lm) return lm;
        } catch (err) {
          console.warn('[gesture] detector attempt ' + (i + 1) + ' failed:', err && err.message);
        }
      }
      return null;
    }

    async _createLandmarker(vision, wasmPath, modelPath) {
      const fileset = await vision.FilesetResolver.forVisionTasks(wasmPath);
      const make = async (delegate) => vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelPath, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5
      });
      try {
        return await make('GPU');
      } catch (err) {
        console.warn('[gesture] GPU delegate failed, trying CPU', err && err.message);
        return await make('CPU');
      }
    }

    _initMotion() {
      this._off = document.createElement('canvas');
      this._off.width = 128; this._off.height = 96;
      this._offCtx = this._off.getContext('2d', { willReadFrequently: true });
      this._prevGray = null;
      this._energy = [0, 0, 0, 0];
      this._baseline = [0, 0, 0, 0];
      this._lastMotionTrigger = [0, 0, 0, 0];
      this._motionFrame = 0;
    }

    /* ------------------------------------------------------------------ */
    _loop() {
      if (this._stopped) return;
      this._raf = requestAnimationFrame(() => this._loop());
      const v = this.video;
      if (!v || v.readyState < 2) return;
      const now = performance.now();
      if (this.mode === 'landmark') {
        if (v.currentTime === this._lastVideoTime) { this._ageHands(now); return; }
        this._lastVideoTime = v.currentTime;
        this._stepLandmark(now);
      } else {
        this._stepMotion(now);
      }
    }

    /* ------------------------------------------------------------------ */
    /* MediaPipe 关键点识别                                                */
    /* ------------------------------------------------------------------ */
    _stepLandmark(now) {
      let res;
      try {
        if (this._lastTs && now <= this._lastTs) now = this._lastTs + 1;
        this._lastTs = now;
        res = this.detector.detectForVideo(this.video, now);
        this._errors = 0;
      } catch (err) {
        this._errors++;
        console.warn('[gesture] detect error', err && err.message);
        if (this._errors >= 6 && !this._stopped) {
          // 识别器持续异常：无缝退到光感手势
          try { this.detector.close(); } catch (e) { /* noop */ }
          this.detector = null;
          this.mode = 'motion';
          this._initMotion();
          this._hands = [];
          this._setState('ready', '光感模式 · 在琴弦对应区域挥手');
        }
        return;
      }
      const landmarks = (res && res.landmarks) || [];
      const handed = (res && res.handedness) || [];
      const seen = new Set();
      const hands = [];

      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (!lm || lm.length < 21) continue;
        let key = (handed[i] && handed[i][0] && handed[i][0].categoryName) || ('H' + i);
        if (seen.has(key)) key = key + '#' + i;
        seen.add(key);

        const wrist = lm[0], midMcp = lm[9];
        const handSize = Math.max(0.04, dist(wrist, midMcp));
        const pinchDist = dist(lm[4], lm[8]);
        const ratio = pinchDist / handSize;
        const index = lm[8];
        const mx = 1 - index.x;
        const lane = clamp(Math.floor(mx * 4), 0, 3);

        let st = this._handStates.get(key);
        if (!st) {
          st = { pinching: false, lastTrigger: 0, missing: 0 };
          this._handStates.set(key, st);
        }
        st.missing = 0;
        const wasPinching = st.pinching;
        if (!st.pinching && ratio < 0.36) st.pinching = true;
        else if (st.pinching && ratio > 0.56) st.pinching = false;

        if (st.pinching && !wasPinching && now - st.lastTrigger > 140) {
          st.lastTrigger = now;
          this._lastTriggerInfo = { lane, source: 'pinch', x: mx, y: index.y, t: now };
          this._pulse[lane] = 1;
          try { this.onTrigger(lane, this._lastTriggerInfo); } catch (e) { console.warn(e); }
        }

        hands.push({ key, lm, mx, lane, ratio, pinching: st.pinching, index });
      }

      // 清理消失的手
      this._handStates.forEach((st, key) => {
        if (!seen.has(key)) {
          st.missing++;
          if (st.missing > 10) this._handStates.delete(key);
        }
      });

      this._hands = hands;
      const dt = 0.033;
      for (let i = 0; i < 4; i++) this._pulse[i] = Math.max(0, this._pulse[i] - dt * 3.2);
    }

    _ageHands(now) {
      // 视频帧未更新时不再重复检测，但让视觉反馈自然衰减
      const dt = 0.033;
      for (let i = 0; i < 4; i++) this._pulse[i] = Math.max(0, this._pulse[i] - dt * 3.2);
      this._handStates.forEach((st, key) => {
        st.missing++;
        if (st.missing > 14) { this._handStates.delete(key); }
      });
    }

    /* ------------------------------------------------------------------ */
    /* 帧差光感手势（兜底）                                                */
    /* ------------------------------------------------------------------ */
    _stepMotion(now) {
      const off = this._off, c = this._offCtx, w = off.width, h = off.height;
      const v = this.video;
      if (!v.videoWidth) return;
      this._motionFrame++;
      // 镜像绘制，使列号与画面左右一致
      c.save();
      c.translate(w, 0); c.scale(-1, 1);
      // cover 裁剪（9 参数：源整幅 → 目标居中放大）
      const vs = v.videoWidth / v.videoHeight, ds = w / h;
      let dw = w, dh = h, dx = 0, dy = 0;
      if (vs > ds) { dw = h * vs; dx = (w - dw) / 2; }
      else { dh = w / vs; dy = (h - dh) / 2; }
      c.drawImage(v, 0, 0, v.videoWidth, v.videoHeight, dx, dy, dw, dh);
      c.restore();
      let img;
      try { img = c.getImageData(0, 0, w, h); } catch (e) { return; }
      const data = img.data;
      const gray = new Float32Array(w * h);
      for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
        gray[i] = data[p] * 0.3 + data[p + 1] * 0.59 + data[p + 2] * 0.11;
      }
      if (!this._prevGray) { this._prevGray = gray; return; }
      const prev = this._prevGray;
      this._prevGray = gray;

      const y0 = Math.floor(h * 0.16), y1 = Math.floor(h * 0.97);
      const laneW = w / 4;
      const energy = [0, 0, 0, 0];
      for (let y = y0; y < y1; y += 2) {
        const row = y * w;
        for (let l = 0; l < 4; l++) {
          const xa = Math.floor(l * laneW) + 2, xb = Math.floor((l + 1) * laneW) - 2;
          let sum = 0, cnt = 0;
          for (let x = xa; x < xb; x += 2) {
            const d = Math.abs(gray[row + x] - prev[row + x]);
            if (d > 7) sum += Math.min(d, 70);
            cnt++;
          }
          energy[l] += cnt ? sum / cnt : 0;
        }
      }
      const rows = Math.max(1, Math.floor((y1 - y0) / 2));
      for (let l = 0; l < 4; l++) {
        const e = energy[l] / rows;
        // 平滑
        this._energy[l] = this._energy[l] * 0.45 + e * 0.55;
        if (this._motionFrame < 14) {
          this._baseline[l] = this._energy[l];
        } else {
          this._baseline[l] = this._baseline[l] * 0.975 + this._energy[l] * 0.025;
        }
        const rising = this._energy[l] > Math.max(4.2, this._baseline[l] * 2.0 + 2.2);
        if (rising && this._motionFrame > 8 && now - this._lastMotionTrigger[l] > 300) {
          this._lastMotionTrigger[l] = now;
          this._lastTriggerInfo = { lane: l, source: 'motion', energy: this._energy[l], t: now };
          this._pulse[l] = 1;
          try { this.onTrigger(l, this._lastTriggerInfo); } catch (err) { console.warn(err); }
        }
        this._pulse[l] = Math.max(0, this._pulse[l] - 0.08);
      }
    }

    /* ------------------------------------------------------------------ */
    /* 预览画面                                                            */
    /* ------------------------------------------------------------------ */
    drawPreview(canvas) {
      if (!canvas) return;
      const c = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      c.clearRect(0, 0, w, h);
      // 底色
      c.fillStyle = '#0a0f4a';
      c.fillRect(0, 0, w, h);
      const v = this.video;
      if (v && v.readyState >= 2 && v.videoWidth) {
        const vs = v.videoWidth / v.videoHeight, ds = w / h;
        let sw = w, sh = h, ox = 0, oy = 0;
        if (vs > ds) { sw = h * vs; ox = (w - sw) / 2; }
        else { sh = w / vs; oy = (h - sh) / 2; }
        c.save();
        c.translate(w, 0); c.scale(-1, 1);
        c.globalAlpha = 0.9;
        c.drawImage(v, ox, oy, sw, sh);
        c.restore();
        c.globalAlpha = 1;
      }

      // 压暗 + 四列分区
      const laneColors = ['#cfd4ff', '#8fe8ff', '#d2a6ff', '#ffd684'];
      const lw = w / 4;
      for (let l = 0; l < 4; l++) {
        const pulse = this._pulse[l] || 0;
        c.fillStyle = pulse > 0.02 ? `rgba(255,255,255,${0.10 + pulse * 0.22})` : 'rgba(7,10,58,0.34)';
        c.fillRect(l * lw, 0, lw, h);
        c.fillStyle = laneColors[l];
        c.globalAlpha = 0.55 + pulse * 0.45;
        c.fillRect(l * lw + lw / 2 - 0.75, 0, 1.5, h);
        c.globalAlpha = 1;
        // 底部能量条（光感模式）
        if (this.mode === 'motion') {
          const e = clamp((this._energy[l] || 0) / 18, 0, 1);
          c.fillStyle = laneColors[l];
          c.globalAlpha = 0.35 + e * 0.6;
          c.fillRect(l * lw + 3, h - 4 - e * (h - 12), lw - 6, e * (h - 12));
          c.globalAlpha = 1;
        }
        // 顶部弦名
        c.font = '600 10px ui-monospace, Consolas, monospace';
        c.textAlign = 'center';
        c.fillStyle = 'rgba(240,244,255,' + (0.62 + pulse * 0.38) + ')';
        c.fillText(['D', 'F', 'J', 'K'][l], l * lw + lw / 2, 12);
      }

      if (this.mode === 'landmark') {
        // 手部骨架
        for (let hi = 0; hi < this._hands.length; hi++) {
          const hand = this._hands[hi];
          const pts = hand.lm.map((p) => ({
            x: ox + (1 - p.x) * sw,
            y: oy + p.y * sh
          }));
          c.lineWidth = 1.6;
          c.strokeStyle = 'rgba(236,242,255,0.62)';
          c.beginPath();
          for (let k = 0; k < CONNECTIONS.length; k++) {
            const [a, b] = CONNECTIONS[k];
            c.moveTo(pts[a].x, pts[a].y);
            c.lineTo(pts[b].x, pts[b].y);
          }
          c.stroke();
          // 关节点
          for (let k = 0; k < pts.length; k++) {
            const isTip = k === 4 || k === 8;
            c.beginPath();
            c.arc(pts[k].x, pts[k].y, isTip ? 3.2 : 1.7, 0, Math.PI * 2);
            c.fillStyle = isTip ? laneColors[hand.lane] : 'rgba(255,255,255,0.82)';
            c.fill();
          }
          // 食指准星 + 捏合环
          const tip = pts[8];
          c.strokeStyle = laneColors[hand.lane];
          c.lineWidth = hand.pinching ? 2.6 : 1.4;
          c.globalAlpha = hand.pinching ? 1 : 0.8;
          c.beginPath();
          c.arc(tip.x, tip.y, hand.pinching ? 13 : 9 + Math.sin(performance.now() / 180) * 1.5, 0, Math.PI * 2);
          c.stroke();
          c.globalAlpha = 1;
          if (hand.pinching) {
            c.fillStyle = 'rgba(255,255,255,0.28)';
            c.beginPath(); c.arc(tip.x, tip.y, 9, 0, Math.PI * 2); c.fill();
          }
          // 准星贯穿线
          c.strokeStyle = laneColors[hand.lane];
          c.globalAlpha = 0.35;
          c.setLineDash([3, 5]);
          c.beginPath(); c.moveTo(tip.x, 14); c.lineTo(tip.x, h); c.stroke();
          c.setLineDash([]);
          c.globalAlpha = 1;
        }
      }

      // 触发涟漪
      for (let l = 0; l < 4; l++) {
        const p = this._pulse[l] || 0;
        if (p > 0.04) {
          const cx = l * lw + lw / 2, cy = h * 0.68;
          c.strokeStyle = laneColors[l];
          c.globalAlpha = p * 0.8;
          c.lineWidth = 2;
          c.beginPath(); c.arc(cx, cy, (1 - p) * 34 + 6, 0, Math.PI * 2); c.stroke();
          c.globalAlpha = 1;
        }
      }

      // 边框
      c.strokeStyle = 'rgba(236,242,255,0.42)';
      c.lineWidth = 1;
      c.strokeRect(0.5, 0.5, w - 1, h - 1);
    }

    /* ------------------------------------------------------------------ */
    stop() {
      this._stopped = true;
      if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
      if (this.stream) {
        try { this.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* noop */ }
        this.stream = null;
      }
      if (this.detector) {
        try { this.detector.close(); } catch (e) { /* noop */ }
        this.detector = null;
      }
      if (this.video) {
        try { this.video.pause(); } catch (e) { /* noop */ }
        try { this.video.srcObject = null; } catch (e) { /* noop */ }
        if (this.video.parentNode) this.video.parentNode.removeChild(this.video);
        this.video = null;
      }
      this._hands = [];
      this._handStates.clear();
      this._prevGray = null;
      this.mode = 'idle';
      if (this.state !== 'error') this._setState('stopped', '');
    }
  }

  global.Tianqin = global.Tianqin || {};
  global.Tianqin.GestureSensor = GestureSensor;
})(window);
