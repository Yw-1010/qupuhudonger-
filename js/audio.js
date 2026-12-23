/* ==========================================================================
   弦落 · 宿敌 —— Web Audio 实时合成引擎
   - 拨弦（Karplus-Strong 物理建模）：天琴主旋律、低音琶音
   - 和声垫（振荡器叠加 + 低通 + 慢起音）
   - 星铃（非谐泛音加法合成）、沙锤、软鼓、倒数木鱼
   - 卷积混响（程序生成脉冲响应）→ 总线压缩
   本引擎不加载任何外部音频文件；整首曲子均由此实时合成。
   ========================================================================== */
(function (global) {
  'use strict';

  const COUNT_IN_BEATS = 4;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  class TianqinAudio {
    constructor(score) {
      this.score = score;
      this.ctx = null;
      this.master = null;
      this.comp = null;
      this.reverbIn = null;
      this.reverbOut = null;
      this.convolver = null;
      this.buffers = { pluck: new Map(), pluckSoft: new Map(), chime: new Map(), tickHi: null, tickLo: null, shaker: null, drum: null };
      this.run = null;
      this.mode = null;          // 'audio' | 'silent' | null
      this.t0 = 0;               // 音频上下文时间：第 0 拍对应的时刻
      this.fallbackT0 = 0;
      this.paused = false;
      this._fallbackPauseAt = 0;
      this._fallbackPausedTime = 0;
      this.muted = false;
      this.volume = 0.9;
      this.countInBeats = COUNT_IN_BEATS;
      this.sampleRate = 44100;
    }

    get supported() {
      return !!(global.AudioContext || global.webkitAudioContext);
    }

    /* ------------------------------------------------------------------ */
    /* 初始化                                                              */
    /* ------------------------------------------------------------------ */
    ensure() {
      if (this.ctx) return this.ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        const ctx = new AC({ latencyHint: 'interactive' });
        this.ctx = ctx;
        this.sampleRate = ctx.sampleRate;

        // 总输出：master → compressor → destination
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : this.volume;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -15;
        comp.knee.value = 18;
        comp.ratio.value = 3.2;
        comp.attack.value = 0.006;
        comp.release.value = 0.24;
        master.connect(comp);
        comp.connect(ctx.destination);
        this.master = master;
        this.comp = comp;

        // 混响
        const conv = ctx.createConvolver();
        conv.buffer = this._makeImpulse(2.7, 2.9);
        const rIn = ctx.createGain(); rIn.gain.value = 1;
        const rOut = ctx.createGain(); rOut.gain.value = 0.95;
        rIn.connect(conv); conv.connect(rOut); rOut.connect(master);
        this.convolver = conv; this.reverbIn = rIn; this.reverbOut = rOut;

        // 小件打击缓冲
        this.buffers.tickHi = this._makeTick(1568, 0.055, 0.9);
        this.buffers.tickLo = this._makeTick(1046, 0.05, 0.7);
        this.buffers.shaker = this._makeShaker();
        this.buffers.drum = this._makeDrum();
        return ctx;
      } catch (err) {
        console.warn('[audio] init failed', err);
        this.ctx = null;
        return null;
      }
    }

    /* ------------------------------------------------------------------ */
    /* 程序生成脉冲响应（可闻的星夜长混响）                                */
    /* ------------------------------------------------------------------ */
    _makeImpulse(seconds, decay) {
      const ctx = this.ctx;
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * seconds);
      const buf = ctx.createBuffer(2, len, sr);
      let seed = 20241223;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let y = 0;
        const pre = Math.floor(sr * 0.018);
        for (let i = 0; i < len; i++) {
          if (i < pre) { d[i] = 0; continue; }
          const t = (i - pre) / (len - pre);
          const w = rnd();
          // 一阶低通，让尾巴逐渐变暗
          const c = 0.42 - 0.28 * t;
          y += (w - y) * c;
          d[i] = y * Math.pow(1 - t, decay) * (0.6 + 0.4 * Math.cos(t * 22 + ch));
        }
        // 归一化
        let peak = 0;
        for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
        if (peak > 0) for (let i = 0; i < len; i++) d[i] = d[i] / peak * 0.7;
      }
      return buf;
    }

    _makeTick(freq, dur, level) {
      const ctx = this.ctx, sr = ctx.sampleRate;
      const n = Math.floor(sr * dur * 3);
      const buf = ctx.createBuffer(1, n, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const env = Math.exp(-t / dur) * Math.min(1, t / 0.002);
        d[i] = (Math.sin(2 * Math.PI * freq * t) * 0.8 + Math.sin(2 * Math.PI * freq * 2.0 * t) * 0.25) * env * level;
      }
      return buf;
    }

    _makeShaker() {
      const ctx = this.ctx, sr = ctx.sampleRate;
      const n = Math.floor(sr * 0.16);
      const buf = ctx.createBuffer(1, n, sr);
      const d = buf.getChannelData(0);
      let seed = 77, lp = 0, prev = 0;
      for (let i = 0; i < n; i++) {
        seed = (seed * 16807) % 2147483647;
        const w = (seed / 2147483647) * 2 - 1;
        const hp = w - prev * 0.92; prev = w;
        lp += (hp - lp) * 0.75;
        const t = i / sr;
        const env = Math.min(1, t / 0.006) * Math.exp(-t / 0.032);
        d[i] = lp * env * 0.55;
      }
      return buf;
    }

    _makeDrum() {
      const ctx = this.ctx, sr = ctx.sampleRate;
      const n = Math.floor(sr * 0.6);
      const buf = ctx.createBuffer(1, n, sr);
      const d = buf.getChannelData(0);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const f = 46 + 68 * Math.exp(-t / 0.045);
        phase += 2 * Math.PI * f / sr;
        const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.16);
        d[i] = (Math.sin(phase) * 0.95 + Math.sin(phase * 2.02) * 0.14 * Math.exp(-t / 0.04)) * env * 0.85;
      }
      return buf;
    }

    /* ------------------------------------------------------------------ */
    /* 拨弦：Karplus-Strong                                                */
    /* ------------------------------------------------------------------ */
    _pluck(midi, soft) {
      const cache = soft ? this.buffers.pluckSoft : this.buffers.pluck;
      if (cache.has(midi)) return cache.get(midi);
      const ctx = this.ctx, sr = ctx.sampleRate;
      const freq = mtof(midi);
      const t60 = soft ? 1.8 : 2.9;
      const dur = soft ? 1.7 : 2.9;
      const n = Math.floor(sr * dur);
      const N = Math.max(2, Math.round(sr / freq));
      let seed = ((midi * 104729 + (soft ? 17 : 91)) % 233279) + 1;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

      // 激励：低通噪声 + 拨点梳状
      const raw = new Float32Array(N);
      const bright = soft ? 0.36 : 0.58;
      let lp = 0;
      for (let i = 0; i < N; i++) {
        const w = rnd() * 2 - 1;
        lp += (w - lp) * (0.22 + 0.5 * bright);
        raw[i] = lp;
      }
      let mean = 0;
      for (let i = 0; i < N; i++) mean += raw[i];
      mean /= N;
      for (let i = 0; i < N; i++) raw[i] -= mean;
      const pick = Math.max(1, Math.round(N * 0.23));
      const delay = new Float32Array(N);
      for (let i = 0; i < N; i++) delay[i] = raw[i] - 0.58 * raw[(i + pick) % N];

      // 归一化激励能量
      let en = 0;
      for (let i = 0; i < N; i++) en += delay[i] * delay[i];
      if (en < 1e-7) { delay[0] = 0.6; en = 0.36; }
      const enScale = 0.42 / Math.sqrt(en / N);
      for (let i = 0; i < N; i++) delay[i] *= enScale;

      const loss = Math.pow(10, -3 / (t60 * freq));
      const alpha = soft ? 0.5 : 0.4;

      const buf = ctx.createBuffer(1, n, sr);
      const out = buf.getChannelData(0);
      let idx = 0, hpIn = 0, hpOut = 0;
      for (let i = 0; i < n; i++) {
        const cur = delay[idx];
        const nxt = delay[idx + 1 < N ? idx + 1 : 0];
        const y = (1 - alpha) * cur + alpha * nxt;
        delay[idx] = y * loss;
        // 约 28Hz 一阶高通，去掉直流
        const hp = 0.996 * (hpOut + cur - hpIn);
        hpIn = cur; hpOut = hp;
        out[i] = hp;
        idx++; if (idx >= N) idx = 0;
      }

      // 拨片触弦的细小噪声
      const clickN = Math.floor(sr * 0.014);
      let clp = 0;
      for (let i = 0; i < clickN && i < n; i++) {
        const w = rnd() * 2 - 1;
        clp += (w - clp) * 0.55;
        out[i] += clp * (soft ? 0.06 : 0.11) * Math.exp(-i / (sr * 0.0032));
      }

      // 归一化 + 首尾淡化
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
      const norm = 0.84 / (peak || 1);
      const fadeIn = Math.max(8, Math.floor(sr * 0.0025));
      const fadeOut = Math.floor(sr * 0.16);
      for (let i = 0; i < n; i++) {
        let e = norm;
        if (i < fadeIn) e *= i / fadeIn;
        if (i > n - fadeOut) e *= (n - i) / fadeOut;
        out[i] *= e;
      }
      cache.set(midi, buf);
      return buf;
    }

    /* ------------------------------------------------------------------ */
    /* 星铃：加法合成                                                      */
    /* ------------------------------------------------------------------ */
    _chime(midi) {
      if (this.buffers.chime.has(midi)) return this.buffers.chime.get(midi);
      const ctx = this.ctx, sr = ctx.sampleRate;
      const freq = mtof(midi);
      const dur = 2.2;
      const n = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, n, sr);
      const out = buf.getChannelData(0);
      const partials = [
        [1.0, 1.0, 0.62], [2.0, 0.34, 0.42], [3.01, 0.20, 0.28],
        [4.18, 0.11, 0.19], [5.43, 0.07, 0.13], [6.8, 0.035, 0.09]
      ];
      for (let p = 0; p < partials.length; p++) {
        const [ratio, amp, tau] = partials[p];
        const f = freq * ratio;
        if (f > sr * 0.45) continue;
        const w = 2 * Math.PI * f / sr;
        const phase0 = p * 0.7;
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          out[i] += Math.sin(w * i + phase0) * amp * Math.exp(-t / tau);
        }
      }
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
      const norm = 0.78 / (peak || 1);
      const fadeIn = Math.floor(sr * 0.003), fadeOut = Math.floor(sr * 0.25);
      for (let i = 0; i < n; i++) {
        let e = norm;
        if (i < fadeIn) e *= i / fadeIn;
        if (i > n - fadeOut) e *= (n - i) / fadeOut;
        out[i] *= e;
      }
      this.buffers.chime.set(midi, buf);
      return buf;
    }

    /* ------------------------------------------------------------------ */
    /* 路由与播放辅助                                                      */
    /* ------------------------------------------------------------------ */
    _voice(dest, buffer, when, gain, pan, rate) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      if (rate) src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = gain;
      let tail = g;
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = clamp(pan, -1, 1);
        g.connect(p);
        tail = p;
      }
      src.connect(g);
      tail.connect(dest);
      const t = Math.max(when, ctx.currentTime + 0.005);
      src.start(t);
      return src;
    }

    _schedulePad(run, when, durSec, notes, vel, brightness) {
      const ctx = this.ctx;
      const out = ctx.createGain();
      const level = vel * 0.52;
      const attack = 0.9, release = 1.6;
      const t0 = when, t1 = when + Math.max(0.8, durSec - 0.2);
      out.gain.setValueAtTime(0.0001, t0);
      out.gain.linearRampToValueAtTime(level, t0 + attack);
      out.gain.setValueAtTime(level, t1);
      out.gain.linearRampToValueAtTime(0.0001, t1 + release);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380 + brightness * 980;
      filter.Q.value = 0.5;
      filter.connect(out);
      out.connect(run.gain);

      const N = Math.max(3, notes.length);
      const base = 0.6 / N;
      for (let i = 0; i < notes.length; i++) {
        const f = mtof(notes[i]);
        const voices = [
          ['sine', -5, 1.0, (i % 2 ? 0.34 : -0.34)],
          ['triangle', 6, 0.5, (i % 2 ? -0.28 : 0.28)]
        ];
        for (let v = 0; v < voices.length; v++) {
          const [type, det, amp, pan] = voices[v];
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = f;
          o.detune.value = det + (i - 2) * 0.6;
          const g = ctx.createGain();
          g.gain.value = base * amp;
          o.connect(g);
          if (ctx.createStereoPanner) {
            const p = ctx.createStereoPanner();
            p.pan.value = pan;
            g.connect(p);
            p.connect(filter);
          } else {
            g.connect(filter);
          }
          o.start(t0);
          o.stop(t1 + release + 0.12);
          run.stoppables.push(o);
        }
      }
    }

    /* ------------------------------------------------------------------ */
    /* 开始一局                                                            */
    /* ------------------------------------------------------------------ */
    async startRun() {
      const score = this.score;
      const beatSec = score.beatSec;
      const ctx = this.ensure();
      this.stop(0.02);

      const nowSec = () => performance.now() / 1000;

      if (!ctx) {
        // 无音频环境：静默时钟，依然可以完整游玩
        this.mode = 'silent';
        this.paused = false;
        const startAt = nowSec() + 0.25;
        this.fallbackStartAt = startAt;
        this.fallbackT0 = startAt + COUNT_IN_BEATS * beatSec;
        return { mode: 'silent' };
      }

      try {
        if (ctx.state !== 'running') {
          await Promise.race([
            ctx.resume(),
            new Promise((resolve) => setTimeout(resolve, 350))
          ]);
        }
      } catch (err) { /* 忽略 */ }

      // 浏览器仍不允许发声（如无用户手势的自动演示）：退回静默时钟，保证可玩
      if (ctx.state !== 'running') {
        this.mode = 'silent';
        this.paused = false;
        const startAt = performance.now() / 1000 + 0.25;
        this.fallbackStartAt = startAt;
        this.fallbackT0 = startAt + COUNT_IN_BEATS * beatSec;
        return { mode: 'silent' };
      }

      // 预生成所有会用到的拨弦 / 星铃缓冲（在确定起奏时间前完成，避免卡顿）
      const melSet = new Set(), arpSet = new Set(), chimeSet = new Set();
      score.melodyEvents.forEach((m) => {
        const dbl = m.midi + 12;
        const key = m.double && dbl <= 100 ? dbl : m.midi;
        melSet.add(key);
        melSet.add(m.midi);
      });
      score.bassEvents.forEach((b) => arpSet.add(b.midi));
      score.chimeEvents.forEach((c) => chimeSet.add(c.midi));
      // 常用高音铃音，供命中反馈使用
      [88, 90, 91, 93, 96, 98, 100].forEach((m) => chimeSet.add(m));
      melSet.forEach((m) => this._pluck(m, false));
      arpSet.forEach((m) => this._pluck(m, true));
      chimeSet.forEach((m) => this._chime(m));

      const startAt = ctx.currentTime + 0.38;       // 倒数第一拍（第 -4 拍）
      const t0 = startAt + COUNT_IN_BEATS * beatSec; // 第 0 拍
      this.t0 = t0;
      this.mode = 'audio';
      this.paused = false;

      // 每次开始建立独立总线，便于整体淡出 / 丢弃
      const run = { gain: ctx.createGain(), wet: ctx.createGain(), stoppables: [] };
      run.gain.gain.value = 0.92;
      run.gain.connect(this.master);
      run.wet.gain.value = 0.34;
      run.gain.connect(run.wet);
      run.wet.connect(this.reverbIn);
      this.run = run;

      const at = (beat) => t0 + beat * beatSec;
      const push = (src) => { run.stoppables.push(src); return src; };
      const panOfMidi = (m) => clamp((m - 64) / 46, -0.42, 0.42);

      // 倒数：四拍
      for (let k = 0; k < COUNT_IN_BEATS; k++) {
        const isLast = k === COUNT_IN_BEATS - 1;
        push(this._voice(run.gain, isLast ? this.buffers.tickHi : this.buffers.tickLo,
          startAt + k * beatSec, isLast ? 0.34 : 0.22, 0));
      }

      // 拨弦低音 / 琶音
      score.bassEvents.forEach((b) => {
        const buf = this._pluck(b.midi, true);
        const pan = clamp((b.midi - 52) / 34, -0.55, 0.15);
        push(this._voice(run.gain, buf, at(b.beat), b.vel * 0.56, pan));
      });

      // 旋律
      score.melodyEvents.forEach((m) => {
        const buf = this._pluck(m.midi, false);
        const pan = panOfMidi(m.midi);
        push(this._voice(run.gain, buf, at(m.beat), m.vel * 0.78, pan));
        if (m.double) {
          const hi = this._pluck(Math.min(100, m.midi + 12), false);
          push(this._voice(run.gain, hi, at(m.beat) + 0.006, m.vel * 0.22, -pan * 0.8));
        }
        if (m.chime) {
          const ci = this._chime(Math.min(100, m.midi + 12));
          push(this._voice(run.gain, ci, at(m.beat) + 0.012, 0.085, -pan * 0.9));
        }
      });

      // 星铃
      score.chimeEvents.forEach((c, i) => {
        const ci = Math.min(100, c.midi);
        const buf = this._chime(ci);
        const pan = ((i * 37) % 100) / 100 * 0.7 - 0.35;
        push(this._voice(run.gain, buf, at(c.beat), c.vel * 0.62, pan));
      });

      // 和声垫
      score.padEvents.forEach((p) => {
        this._schedulePad(run, at(p.beat), p.dur * beatSec, p.notes, p.vel, p.brightness);
      });

      // 小件打击
      score.percEvents.forEach((p) => {
        if (p.type === 'shaker') {
          const pan = 0.18 + 0.1 * Math.sin(p.beat * 1.7);
          push(this._voice(run.gain, this.buffers.shaker, at(p.beat), p.vel * 0.42, pan, 0.94 + ((p.beat * 13) % 1) * 0.12));
        } else if (p.type === 'drum') {
          push(this._voice(run.gain, this.buffers.drum, at(p.beat), p.vel * 0.62, 0));
        }
      });

      // 若预生成耗时超过预期，保证起奏时刻仍在未来
      if (ctx.currentTime > startAt - 0.02) {
        const shift = ctx.currentTime - startAt + 0.06;
        this.t0 += shift;
        // 已排程的节点无法后移；极少发生，这里仅让时钟对齐（首拍可能略提前）
      }
      return { mode: 'audio' };
    }

    /* ------------------------------------------------------------------ */
    /* 时钟与暂停                                                          */
    /* ------------------------------------------------------------------ */
    countInSec() { return COUNT_IN_BEATS * this.score.beatSec; }

    songTime() {
      if (this.mode === 'audio' && this.ctx) {
        return this.ctx.currentTime - this.t0;
      }
      if (this.mode === 'silent') {
        if (this.paused) return this._fallbackPausedTime;
        return performance.now() / 1000 - this.fallbackT0;
      }
      return 0;
    }

    isRunning() { return this.mode !== null; }

    // 仅供演示 / 调试：整体平移歌曲时钟（已排程的音频不会跟着移动）
    seekBy(sec) {
      if (this.mode === 'audio' && this.ctx) this.t0 -= sec;
      else if (this.mode === 'silent') this.fallbackT0 -= sec;
    }

    pause() {
      if (this.paused || this.mode === null) return;
      this.paused = true;
      if (this.mode === 'audio' && this.ctx) {
        try { this.ctx.suspend(); } catch (e) { /* noop */ }
      } else if (this.mode === 'silent') {
        this._fallbackPausedTime = performance.now() / 1000 - this.fallbackT0;
      }
    }

    resume() {
      if (!this.paused) return;
      this.paused = false;
      if (this.mode === 'audio' && this.ctx) {
        try { this.ctx.resume(); } catch (e) { /* noop */ }
      } else if (this.mode === 'silent') {
        this.fallbackT0 = performance.now() / 1000 - this._fallbackPausedTime;
      }
    }

    stop(fadeSec) {
      const fade = fadeSec == null ? 0.06 : fadeSec;
      const run = this.run;
      this.run = null;
      this.mode = null;
      this.paused = false;
      if (!run || !this.ctx) return;
      const ctx = this.ctx;
      try {
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { /* noop */ }
      try {
        const g = run.gain.gain;
        const now = ctx.currentTime;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(0.0001, now + fade);
      } catch (e) { /* noop */ }
      setTimeout(() => {
        run.stoppables.forEach((s) => { try { s.stop(); } catch (e) { /* already stopped */ } });
        try { run.wet.disconnect(); } catch (e) { /* noop */ }
        try { run.gain.disconnect(); } catch (e) { /* noop */ }
      }, fade * 1000 + 90);
    }

    /* ------------------------------------------------------------------ */
    /* 音量 / 静音                                                         */
    /* ------------------------------------------------------------------ */
    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.03);
      }
    }

    setVolume(v) {
      this.volume = clamp(v, 0, 1);
      if (this.master && this.ctx && !this.muted) {
        const now = this.ctx.currentTime;
        this.master.gain.setTargetAtTime(this.volume, now, 0.03);
      }
    }

    /* ------------------------------------------------------------------ */
    /* 交互音效（直接路由到 master + 混响，不受 run 影响）                 */
    /* ------------------------------------------------------------------ */
    _sfxVoice(buffer, gain, pan, send) {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const when = ctx.currentTime + 0.004;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      let tail = g;
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = clamp(pan, -1, 1);
        g.connect(p);
        tail = p;
      }
      tail.connect(this.master);
      if (send > 0) {
        const sg = ctx.createGain();
        sg.gain.value = send;
        tail.connect(sg);
        sg.connect(this.reverbIn);
      }
      src.start(when);
    }

    sfxHit(lane, midi, quality) {
      if (!this.ctx) return;
      const pan = (lane - 1.5) / 1.5 * 0.45;
      const base = clamp(midi + 12, 72, 100);
      const buf = this._chime(base);
      if (quality === 'perfect') {
        this._sfxVoice(buf, 0.17, pan, 0.5);
        this._sfxVoice(this._chime(Math.min(100, base + 7)), 0.07, -pan, 0.6);
      } else {
        this._sfxVoice(buf, 0.105, pan, 0.4);
      }
      // 一声轻拨，让“接住”更有手感
      const pl = this._pluck(clamp(midi + 12, 60, 100), true);
      this._sfxVoice(pl, quality === 'perfect' ? 0.16 : 0.10, pan, 0.3);
    }

    sfxMiss() {
      if (!this.ctx) return;
      this._sfxVoice(this.buffers.tickLo, 0.10, 0, 0.5);
    }

    sfxCombo() {
      if (!this.ctx) return;
      const notes = [84, 88, 91, 96];
      notes.forEach((m, i) => {
        setTimeout(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          this._sfxVoice(this._chime(m), 0.10 - i * 0.012, (i - 1.5) / 3, 0.7);
        }, i * 70);
      });
    }

    sfxUi(kind) {
      if (!this.ctx) return;
      if (kind === 'back') this._sfxVoice(this.buffers.tickLo, 0.14, 0, 0.3);
      else this._sfxVoice(this.buffers.tickHi, 0.12 + Math.random() * 0.03, 0.1, 0.35);
    }

    sfxStart() {
      if (!this.ctx) return;
      const chord = [72, 76, 79, 84, 88];
      chord.forEach((m, i) => {
        setTimeout(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          this._sfxVoice(this._chime(m), 0.11, (i - 2) / 3, 0.8);
        }, i * 55);
      });
    }
  }

  global.Tianqin = global.Tianqin || {};
  global.Tianqin.AudioEngine = TianqinAudio;
  global.Tianqin.COUNT_IN_BEATS = COUNT_IN_BEATS;
})(window);
