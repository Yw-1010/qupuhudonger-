/* ==========================================================================
   弦落 · 宿敌 —— 曲谱 / 编曲 / 谱面数据
   原谱：《天龙八部之宿敌》（许嵩 曲）第一页 12 小节，4/4 拍，♩ = 90
   说明：旋律与低音伴奏按原谱逐音转写；A2 / B / A3 / Outro 为在原谱素材上
        做的同风格扩展编曲，由 Web Audio 实时合成，不含任何原曲录音。
   ========================================================================== */
(function (global) {
  'use strict';

  const BPM = 90;
  const BEAT = 60 / BPM;
  const BAR = 4;

  /* ------------------------------------------------------------------------
     1. 原谱：旋律（高音谱表）与伴奏（低音谱表）
     MELODY: [midi, 时值(拍), 小节内起拍, 可选标记]
     ------------------------------------------------------------------------ */
  const SHEET_MELODY = [
    [[77, 2, 0], [77, 1, 2], [76, 1, 3]],                                           // 1  F F E
    [[77, 3, 0], [76, 1, 3]],                                                       // 2  F. E
    [[74, 4, 0]],                                                                   // 3  D
    [[72, 4, 0]],                                                                   // 4  C
    [[74, 1, 0], [72, 3, 1]],                                                       // 5  D C.
    [[76, 1, 1], [76, .5, 2], [74, .5, 2.5], [76, .5, 3], [79, .5, 3.5]],           // 6  0 E E D E G
    [[81, 1.5, 0], [81, .5, 1.5], [81, 1, 2], [83, .5, 3], [84, .5, 3.5, 'tie']],   // 7  A. A A B C~
    [[84, .5, 0, 'tieIn'], [83, 1, .5], [83, .5, 1.5], [83, .5, 2], [81, .5, 2.5], [83, .5, 3], [81, .5, 3.5]], // 8  ~C B B B A B A
    [[79, 1.5, 0], [79, .5, 1.5], [79, 1, 2], [76, .5, 3], [74, .5, 3.5, 'tie']],   // 9  G. G G E D~
    [[74, .5, 0, 'tieIn'], [72, 1, .5], [72, .5, 1.5], [72, .5, 2], [71, .5, 2.5], [72, .5, 3], [74, .5, 3.5]], // 10 ~D C C C B C D
    [[76, 1.5, 0], [74, .25, 1.5], [72, .25, 1.75], [74, 2, 2]],                    // 11 E. D C D
    [[81, 1.5, 0], [79, .5, 1.5], [79, 1, 2], [76, .5, 3], [74, .5, 3.5]]            // 12 A. G G E D
  ];

  // 每个旋律起音对应的琴弦（0 = 最左 / D 键 → 3 = 最右 / K 键），已跳过延音线
  const A_LANES = [
    [2, 2, 1],
    [2, 1],
    [1],
    [0],
    [1, 0],
    [1, 1, 0, 1, 2],
    [2, 3, 2, 3, 3],
    [2, 3, 2, 3, 2, 3],
    [2, 3, 2, 1, 1],
    [0, 1, 0, 1, 2, 3],
    [2, 1, 0, 1],
    [3, 2, 3, 2, 1]
  ];

  const BASS = [
    [50, 57, 62, 57, 65, 57, 62, 57],   // 1  Dm
    [41, 50, 53, 50, 57, 50, 53, 50],   // 2  Dm/F
    [43, 50, 53, 50, 59, 50, 53, 50],   // 3  G7
    [48, 55, 60, 55, 64, 55, 60, 55],   // 4  C
    [48, 55, 60, 55, 64, 55, 60, 55],   // 5  C
    [48, 55, 60, 55, 64, 55, 60, 55],   // 6  C
    [41, 48, 53, 48, 57, 48, 53, 48],   // 7  F
    [43, 50, 53, 50, 59, 50, 53, 50],   // 8  G7
    [52, 59, 64, 59, 67, 59, 64, 59],   // 9  Em
    [45, 52, 57, 52, 60, 52, 57, 52],   // 10 Am
    [50, 57, 62, 57, 65, 57, 62, 57],   // 11 Dm
    [52, 59, 68, 59, 55, 59, 62, 59]    // 12 Em7（含 G#4 经过音）
  ];

  const A_CHORDS = ['Dm', 'Dm/F', 'G7', 'C', 'C', 'C', 'F', 'G7', 'Em', 'Am', 'Dm', 'Em7'];

  /* ------------------------------------------------------------------------
     2. 扩展编曲素材
     B 段「间奏 · 夜行」：8 小节，和声 F – G – Em – Am – Dm – G – C – C
     ------------------------------------------------------------------------ */
  const B_MELODY = [
    [[81, 1.5, 0], [84, .5, 1.5], [81, 1, 2], [79, 1, 3]],                          // F   A. C A G
    [[79, 1.5, 0], [81, .5, 1.5], [83, 1, 2], [81, 1, 3]],                          // G   G. A B A
    [[79, 1, 0], [76, .5, 1], [79, .5, 1.5], [83, 1, 2], [81, 1, 3]],               // Em  G E G B A
    [[81, 1.5, 0], [79, .5, 1.5], [76, 2, 2]],                                      // Am  A. G E.
    [[81, 1, 0], [79, .5, 1], [77, .5, 1.5], [81, 1, 2], [84, 1, 3]],               // Dm  A G F A C
    [[83, 1.5, 0], [81, .5, 1.5], [79, 1, 2], [81, .5, 3], [83, .5, 3.5]],          // G   B. A G A B
    [[84, 1.5, 0], [83, .5, 1.5], [81, 1, 2], [79, 1, 3]],                          // C   C. B A G
    [[76, 1, 0], [79, .5, 1], [81, .5, 1.5], [84, 2, 2]]                            // C   E G A C.
  ];
  const B_LANES = [
    [2, 3, 2, 1],
    [1, 2, 3, 2],
    [2, 1, 2, 3, 2],
    [3, 2, 1],
    [2, 1, 0, 2, 3],
    [3, 2, 1, 2, 3],
    [3, 2, 1, 0],
    [0, 1, 2, 3]
  ];
  const B_BASS = [
    [41, 48, 53, 48, 57, 48, 53, 48],   // F
    [43, 50, 55, 50, 59, 50, 55, 50],   // G
    [40, 47, 52, 47, 56, 47, 52, 47],   // Em
    [45, 52, 57, 52, 60, 52, 57, 52],   // Am
    [50, 57, 62, 57, 65, 57, 62, 57],   // Dm
    [43, 50, 55, 50, 59, 50, 55, 50],   // G
    [48, 55, 60, 55, 64, 55, 60, 55],   // C
    [48, 55, 60, 55, 64, 55, 60, 55]    // C
  ];
  const B_CHORDS = ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'];

  // 尾声：Dm9 两小节 → Cadd9 两小节
  const OUTRO_BASS = [
    [50, 57, 62, 64, 65, 64, 62, 57],
    [50, 57, 62, 64, 65, 64, 62, 57],
    [48, 55, 60, 62, 64, 62, 60, 55],
    [48, 55, 60, 62, 64, 62, 60, 55]
  ];
  const OUTRO_CHIMES = [
    [74, 77, 81, 84, 86, 84, 81, 77],
    [74, 77, 81, 84, 86, 84, 81, 77],
    [72, 76, 79, 84, 86, 84, 79, 76],
    [72, 76, 79, 84, 86, 84, 79, 76]
  ];

  const PAD_VOICINGS = {
    'Dm':   [50, 57, 62, 65, 69],
    'Dm/F': [41, 53, 57, 62, 65, 69],
    'G7':   [43, 50, 59, 62, 65],
    'C':    [48, 55, 60, 64, 67],
    'F':    [41, 53, 57, 60, 64, 67],
    'Em':   [40, 52, 59, 64, 67],
    'Am':   [45, 52, 57, 60, 64],
    'Em7':  [40, 50, 59, 62, 67],
    'Dm9':  [38, 50, 57, 64, 65, 69],
    'Cadd9':[48, 55, 62, 64, 67, 72]
  };

  /* ------------------------------------------------------------------------
     3. 段落结构
     ------------------------------------------------------------------------ */
  const SECTIONS = [
    { id: 'A',  kind: 'A', start: 0,   bars: 12, name: '星落',   tag: '原谱 · 主歌' },
    { id: 'A2', kind: 'A', start: 48,  bars: 12, name: '流弦',   tag: '复沓' },
    { id: 'B',  kind: 'B', start: 96,  bars: 8,  name: '夜行',   tag: '间奏' },
    { id: 'A3', kind: 'A', start: 128, bars: 12, name: '天琴',   tag: '终章' }
  ];
  const OUTRO_START = 176;
  const OUTRO_BARS = 4;
  const TOTAL_BEATS = OUTRO_START + OUTRO_BARS * BAR; // 192 拍 ≈ 128 秒
  const LAST_NOTE_BEAT = 175.5;                        // A3 最后一枚起音
  const RESULT_BEAT = OUTRO_START + 2;                 // 尾音响起后片刻出结算

  const DIFFICULTIES = {
    easy: {
      key: 'easy', name: '清音', en: 'EASY',
      desc: '只奏主旋律 · 手势友好',
      approach: 2.25, perfect: 0.060, good: 0.118, late: 0.160, gestureBonus: 0.020,
      arp: 'none', arpSections: []
    },
    normal: {
      key: 'normal', name: '流弦', en: 'NORMAL',
      desc: '旋律与伴奏交织 · 推荐',
      approach: 1.90, perfect: 0.052, good: 0.102, late: 0.142, gestureBonus: 0.018,
      arp: 'offbeat', arpSections: ['A2', 'B', 'A3']
    },
    hard: {
      key: 'hard', name: '天琴', en: 'HARD',
      desc: '双手合奏琶音 · 星落如雨',
      approach: 1.58, perfect: 0.045, good: 0.090, late: 0.128, gestureBonus: 0.015,
      arp: 'all', arpSections: ['A', 'A2', 'B', 'A3']
    }
  };

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function noteName(midi) {
    return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  /* ------------------------------------------------------------------------
     4. 生成整首“总谱”（音频与谱面共用）
     ------------------------------------------------------------------------ */
  function buildScore() {
    const melodyEvents = [];
    const bassEvents = [];
    const padEvents = [];
    const chimeEvents = [];
    const percEvents = [];

    function pushMelody(section, bars, lanes, opts) {
      bars.forEach((bar, bi) => {
        let onset = 0;
        bar.forEach((ev) => {
          const [midi, dur, b, mark] = ev;
          const beat = section.start + bi * BAR + b;
          const lane = lanes[bi] && lanes[bi][onset] != null ? lanes[bi][onset] : 1;
          if (mark !== 'tieIn') {
            melodyEvents.push({
              beat, midi, dur, lane, section: section.id, bar: bi, vel: opts.vel,
              double: !!opts.double, chime: !!opts.chime, tieOut: mark === 'tie'
            });
            onset++;
          }
        });
      });
    }

    function pushBass(section, bars, opts) {
      bars.forEach((bar, bi) => {
        bar.forEach((midi, i) => {
          const pos = i;
          const accent = pos % 2 === 0;
          bassEvents.push({
            beat: section.start + bi * BAR + pos * 0.5,
            midi, pos, bar: bi, section: section.id,
            vel: opts.vel * (accent ? 1.12 : 0.92)
          });
        });
      });
    }

    function pushPads(section, chords, opts) {
      chords.forEach((ch, bi) => {
        const notes = PAD_VOICINGS[ch];
        if (!notes) return;
        padEvents.push({
          beat: section.start + bi * BAR, dur: BAR, notes, chord: ch,
          vel: opts.vel, section: section.id, brightness: opts.brightness || 0.5
        });
      });
    }

    function pushShaker(section, bars, vel, sixteenth) {
      for (let bi = 0; bi < bars.length; bi++) {
        if (!bars[bi]) continue;
        const steps = sixteenth ? 16 : 8;
        for (let s = 0; s < steps; s++) {
          const even = s % 2 === 0;
          percEvents.push({
            beat: section.start + bi * BAR + s * (BAR / steps),
            type: 'shaker', vel: vel * (even ? 1.0 : 0.55)
          });
        }
      }
    }

    function pushDrum(section, beats, vel) {
      beats.forEach((b) => percEvents.push({ beat: section.start + b, type: 'drum', vel }));
    }

    // ---- A 段：原谱变奏三次 ----
    const A = SECTIONS[0], A2 = SECTIONS[1], B = SECTIONS[2], A3 = SECTIONS[3];

    // A：原谱，最素
    pushMelody(A, SHEET_MELODY, A_LANES, { vel: 0.80 });
    pushBass(A, BASS, { vel: 0.40 });
    pushPads(A, A_CHORDS, { vel: 0.42, brightness: 0.42 });

    // A2：加琶音高光、和声垫、沙锤
    pushMelody(A2, SHEET_MELODY, A_LANES, { vel: 0.86, chime: true });
    pushBass(A2, BASS, { vel: 0.46 });
    pushPads(A2, A_CHORDS, { vel: 0.55, brightness: 0.55 });
    pushShaker(A2, [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1], 0.11, false);
    pushDrum(A2, [32, 34, 36, 38, 40, 42, 44, 46], 0.26);

    // B：间奏，节奏稍推
    pushMelody(B, B_MELODY, B_LANES, { vel: 0.88, chime: true });
    pushBass(B, B_BASS, { vel: 0.48 });
    pushPads(B, B_CHORDS, { vel: 0.60, brightness: 0.6 });
    pushShaker(B, [1, 1, 1, 1, 1, 1, 1, 1], 0.12, false);
    pushDrum(B, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30], 0.32);

    // A3：终章，旋律叠高八度，全部琶音，十六分沙锤
    pushMelody(A3, SHEET_MELODY, A_LANES, { vel: 0.95, chime: true, double: true });
    pushBass(A3, BASS, { vel: 0.52 });
    pushPads(A3, A_CHORDS, { vel: 0.68, brightness: 0.7 });
    pushShaker(A3, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 0.13, true);
    for (let b = 0; b < 48; b += 2) {
      percEvents.push({ beat: A3.start + b, type: 'drum', vel: b % 4 === 0 ? 0.42 : 0.30 });
    }

    // 尾声
    const outroSection = { id: 'OUTRO', start: OUTRO_START };
    OUTRO_BASS.forEach((bar, bi) => {
      bar.forEach((midi, i) => {
        bassEvents.push({
          beat: OUTRO_START + bi * BAR + i * 0.5, midi, pos: i, bar: bi,
          section: 'OUTRO', vel: (i === 0 ? 0.42 : 0.30) * (1 - bi * 0.12)
        });
      });
      OUTRO_CHIMES[bi].forEach((midi, i) => {
        chimeEvents.push({
          beat: OUTRO_START + bi * BAR + i * 0.5, midi,
          vel: (bi < 2 ? 0.30 : 0.22) * (1 - Math.max(0, bi - 1) * 0.22)
        });
      });
    });
    padEvents.push({ beat: OUTRO_START, dur: 8, notes: PAD_VOICINGS['Dm9'], chord: 'Dm9', vel: 0.58, brightness: 0.45, section: 'OUTRO' });
    padEvents.push({ beat: OUTRO_START + 8, dur: 8.5, notes: PAD_VOICINGS['Cadd9'], chord: 'Cadd9', vel: 0.52, brightness: 0.42, section: 'OUTRO' });
    percEvents.push({ beat: OUTRO_START, type: 'drum', vel: 0.34 });
    pushShaker(outroSection, [1, 0, 1, 0], 0.07, false);

    // ---- 高光铃音 / 星尘 ----
    melodyEvents.forEach((m) => {
      if (m.chime && m.dur >= 1.5 && Math.abs(m.dur - Math.round(m.dur * 4) / 4) < 1e-6) {
        chimeEvents.push({ beat: m.beat + 0.25, midi: m.midi + 12, vel: m.section === 'A3' ? 0.15 : 0.12 });
      }
    });
    bassEvents.forEach((b) => {
      if (b.section === 'A2' && (b.pos === 2 || b.pos === 6)) {
        chimeEvents.push({ beat: b.beat, midi: b.midi + 24, vel: 0.09 });
      }
      if (b.section === 'B' && (b.pos === 1 || b.pos === 5)) {
        chimeEvents.push({ beat: b.beat, midi: b.midi + 24, vel: 0.11 });
      }
      if (b.section === 'A3' && (b.pos === 1 || b.pos === 5)) {
        chimeEvents.push({ beat: b.beat, midi: b.midi + 24, vel: 0.10 });
      }
      if (b.section === 'A3' && b.bar === 11 && b.pos === 7) {
        chimeEvents.push({ beat: b.beat, midi: 96, vel: 0.16 }); // 终章末端一声高音星铃
      }
    });

    melodyEvents.sort((a, b) => a.beat - b.beat);
    bassEvents.sort((a, b) => a.beat - b.beat);
    padEvents.sort((a, b) => a.beat - b.beat);
    chimeEvents.sort((a, b) => a.beat - b.beat);
    percEvents.sort((a, b) => a.beat - b.beat);

    return {
      bpm: BPM, beatSec: BEAT, totalBeats: TOTAL_BEATS, beats: TOTAL_BEATS,
      lastNoteBeat: LAST_NOTE_BEAT, resultBeat: RESULT_BEAT,
      sections: SECTIONS, outroStart: OUTRO_START,
      melodyEvents, bassEvents, padEvents, chimeEvents, percEvents,
      chordsBySection: { A: A_CHORDS, A2: A_CHORDS, B: B_CHORDS }
    };
  }

  /* ------------------------------------------------------------------------
     5. 谱面生成
     ------------------------------------------------------------------------ */
  const ARP_LANE = { 1: 0, 3: 1, 5: 0, 7: 1 };

  function buildChart(score, diffKey) {
    const cfg = DIFFICULTIES[diffKey] || DIFFICULTIES.normal;
    const notes = [];

    // 主旋律：每个起音一枚星音
    score.melodyEvents.forEach((m, i) => {
      if (m.beat >= OUTRO_START) return;
      notes.push({
        id: 'm' + i, beat: m.beat, time: m.beat * BEAT, lane: m.lane, midi: m.midi,
        section: m.section, kind: 'melody', dur: m.dur
      });
    });

    // 伴奏琶音：按难度追加
    if (cfg.arp !== 'none') {
      const wantPositions = cfg.arp === 'all' ? [1, 3, 5, 7] : [1, 5];
      score.bassEvents.forEach((b, i) => {
        if (!cfg.arpSections.includes(b.section)) return;
        if (!wantPositions.includes(b.pos)) return;
        const beat = b.beat;
        if (beat >= OUTRO_START) return;
        // 与已有音符（任意弦）过近则跳过
        const near = notes.some((n) => Math.abs(n.beat - beat) < 0.26);
        if (near) return;
        // 流弦：两枚低音点缀分居第 0 / 1 弦；天琴：左手指法 0-1-0-1
        let lane = cfg.arp === 'all' ? ARP_LANE[b.pos] : (b.pos === 1 ? 0 : 1);
        // 若与同弦邻音过近，换另一条低音弦；仍不行则跳过
        const laneBusy = (ln) => notes.some((n) => n.lane === ln && Math.abs(n.beat - beat) < 0.30);
        if (laneBusy(lane)) lane = 1 - lane;
        if (laneBusy(lane)) return;
        notes.push({
          id: 'b' + i, beat, time: beat * BEAT, lane, midi: b.midi + 12,
          section: b.section, kind: 'arp', dur: 0.5
        });
      });
    }

    notes.sort((a, b) => a.beat - b.beat || a.lane - b.lane);
    notes.forEach((n, i) => { n.index = i; n.judged = false; n.result = null; n.hitAt = 0; n.lateAt = 0; });

    // 各段落首音（用于 HUD 显示段落名）
    const sections = SECTIONS.map((s) => ({
      ...s, startTime: s.start * BEAT, endTime: (s.start + s.bars * BAR) * BEAT
    }));

    return {
      diff: cfg,
      notes,
      total: notes.length,
      sections,
      approachSec: cfg.approach * BEAT,
      windows: {
        perfect: cfg.perfect, good: cfg.good, late: cfg.late,
        gestureBonus: cfg.gestureBonus
      },
      endBeat: RESULT_BEAT,
      endTime: RESULT_BEAT * BEAT,
      totalBeats: TOTAL_BEATS,
      totalTime: TOTAL_BEATS * BEAT,
      count: {
        melody: notes.filter((n) => n.kind === 'melody').length,
        arp: notes.filter((n) => n.kind === 'arp').length
      }
    };
  }

  global.Tianqin = global.Tianqin || {};
  global.Tianqin.chart = {
    BPM, BEAT, BAR, SECTIONS, DIFFICULTIES, OUTRO_START, TOTAL_BEATS, RESULT_BEAT,
    buildScore, buildChart, noteName, PAD_VOICINGS
  };
})(window);
