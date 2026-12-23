/* ==========================================================================
   弦落 · 宿敌 —— 夜色画卷（背景 SVG） + 星尘氛围粒子 + 颗粒叠层
   画面意象取自参考插画：金色月亮、冰蓝留白、紫色火焰、白色鹿角般的枝杈、
   黄色月牙、山峦、青蓝沙丘、蜿蜒河流、两只小兽与棋子般的灵体。
   ========================================================================== */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STAR_PATH = 'M0,-1 L0.17,-0.17 L1,0 L0.17,0.17 L0,1 L-0.17,0.17 L-1,0 L-0.17,-0.17 Z';

  function star4(x, y, r, cls, delay, color, op) {
    const rot = ((x * 7 + y * 3) % 30) - 15;
    return `<path class="star ${cls || ''}" d="${STAR_PATH}" transform="translate(${x} ${y}) rotate(${rot}) scale(${r})" fill="${color || '#f7f4ff'}" opacity="${op == null ? 0.95 : op}" style="animation-delay:${delay || 0}s"/>`;
  }

  function buildScenery() {
    // ---- 星星（四芒星 + 细点）----
    const bigStars = [
      [565, 82, 15, 'tw-a', -0.4], [706, 44, 14, 'tw-b', -1.8], [838, 128, 12, 'tw-c', -0.9],
      [978, 58, 15, 'tw-a', -2.4], [1122, 158, 11, 'tw-b', -0.2], [1312, 92, 13, 'tw-c', -1.1],
      [1348, 228, 9, 'tw-a', -2.0], [1178, 262, 10, 'tw-b', -0.7], [1052, 318, 9, 'tw-c', -1.5],
      [900, 246, 9, 'tw-a', -0.5], [806, 392, 9, 'tw-b', -1.9], [902, 512, 10, 'tw-c', -0.3],
      [636, 478, 8, 'tw-a', -1.2], [856, 600, 8, 'tw-b', -2.2], [1250, 446, 8, 'tw-c', -0.8],
      [1216, 676, 8, 'tw-a', -1.6], [1120, 730, 7, 'tw-b', -0.4], [610, 268, 7, 'tw-c', -1.0]
    ].map((s) => star4(s[0], s[1], s[2], s[3], s[4], '#f8f5ff', 0.96)).join('');

    const tinyStars = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 54; i++) {
      const x = 560 + rnd() * 860;
      const y = 24 + rnd() * 700;
      const r = 0.9 + rnd() * 1.8;
      const col = rnd() > 0.78 ? '#ffe9a8' : (rnd() > 0.5 ? '#d8e4ff' : '#c9c2ff');
      tinyStars.push(`<circle class="star-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" opacity="${(0.35 + rnd() * 0.5).toFixed(2)}" style="animation-delay:-${(rnd() * 4).toFixed(2)}s"/>`);
    }

    // ---- 小兽（跃起的狐/鹿剪影），100×48 局部坐标 ----
    const leaper = `
      <g class="leaper">
        <path d="M0,18 C8,8 22,5 38,9 C46,11 54,9 60,4 L65,-6 L68,6 L79,10 L67,14 L65,22 L58,14 C52,19 44,19 38,17 L54,36 L46,38 L33,22 C23,24 14,26 6,29 Z"/>
        <path d="M24,22 L8,40 L15,42 L32,26 Z"/>
      </g>`;

    return `
<svg id="scenery" xmlns="${SVG_NS}" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#05072f"/>
      <stop offset="0.34" stop-color="#0a1260"/>
      <stop offset="0.68" stop-color="#121e8a"/>
      <stop offset="1" stop-color="#0a0f5c"/>
    </linearGradient>
    <radialGradient id="gBlueHaze" cx="0.52" cy="0.78" r="0.62">
      <stop offset="0" stop-color="#2c48dc" stop-opacity="0.65"/>
      <stop offset="0.55" stop-color="#1b2cae" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#0a1260" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gPale" x1="0" y1="0" x2="0.82" y2="0.9">
      <stop offset="0" stop-color="#fbfdff"/>
      <stop offset="0.42" stop-color="#eaf2ff"/>
      <stop offset="0.8" stop-color="#c9d9ff"/>
      <stop offset="1" stop-color="#aabcf8" stop-opacity="0.25"/>
    </linearGradient>
    <radialGradient id="gMoon" cx="0.4" cy="0.34" r="0.78">
      <stop offset="0" stop-color="#ffe8a6"/>
      <stop offset="0.42" stop-color="#e5b254"/>
      <stop offset="0.8" stop-color="#bd7e2a"/>
      <stop offset="1" stop-color="#915e20"/>
    </radialGradient>
    <radialGradient id="gMoonGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#f7d680" stop-opacity="0.55"/>
      <stop offset="0.6" stop-color="#e6b24e" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#e6b24e" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gFlameOuter" x1="0.2" y1="0" x2="0.75" y2="1">
      <stop offset="0" stop-color="#5a1fd6"/>
      <stop offset="0.45" stop-color="#4a28da"/>
      <stop offset="1" stop-color="#2a38d2"/>
    </linearGradient>
    <linearGradient id="gFlameMid" x1="0.25" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#7a33ee"/>
      <stop offset="0.5" stop-color="#4a3ee6"/>
      <stop offset="1" stop-color="#3148e4"/>
    </linearGradient>
    <radialGradient id="gFlameCore" cx="0.45" cy="0.52" r="0.62">
      <stop offset="0" stop-color="#7f98ff" stop-opacity="0.95"/>
      <stop offset="0.5" stop-color="#4f63f2" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#2c39d2" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gFlameRight" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#6426e2"/>
      <stop offset="0.55" stop-color="#4d31dc"/>
      <stop offset="1" stop-color="#2f3ed4"/>
    </linearGradient>
    <linearGradient id="gFlameRightCore" x1="0.3" y1="0" x2="0.7" y2="1">
      <stop offset="0" stop-color="#5a6cf6"/>
      <stop offset="1" stop-color="#3148e0"/>
    </linearGradient>
    <linearGradient id="gPeakFar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1c2da6"/>
      <stop offset="1" stop-color="#0f1a74"/>
    </linearGradient>
    <linearGradient id="gPeakNear" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#101866"/>
      <stop offset="1" stop-color="#090e50"/>
    </linearGradient>
    <linearGradient id="gDuneBack" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1c2b92"/>
      <stop offset="0.5" stop-color="#111c72"/>
      <stop offset="1" stop-color="#0b115a"/>
    </linearGradient>
    <linearGradient id="gDuneFront" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1058"/>
      <stop offset="1" stop-color="#05062b"/>
    </linearGradient>
    <radialGradient id="gHorizon" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#7fe4ff" stop-opacity="0.6"/>
      <stop offset="0.5" stop-color="#3aa4f6" stop-opacity="0.24"/>
      <stop offset="1" stop-color="#2a62e0" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gPiece" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f4feff"/>
      <stop offset="0.5" stop-color="#96e4ff"/>
      <stop offset="1" stop-color="#2f66e6"/>
    </linearGradient>
    <linearGradient id="gRiver" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2c46ff" stop-opacity="0.1"/>
      <stop offset="0.3" stop-color="#2f55ff"/>
      <stop offset="0.75" stop-color="#3d7dff"/>
      <stop offset="1" stop-color="#2f55ff" stop-opacity="0.2"/>
    </linearGradient>

    <!-- 点彩颗粒 -->
    <pattern id="stipLight" width="18" height="18" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="3" r="1" fill="#ffffff" opacity="0.30"/>
      <circle cx="9" cy="7" r="0.8" fill="#ffffff" opacity="0.22"/>
      <circle cx="14" cy="12" r="1.1" fill="#dfe4ff" opacity="0.26"/>
      <circle cx="5" cy="14" r="0.7" fill="#ffffff" opacity="0.2"/>
      <circle cx="16" cy="2" r="0.7" fill="#ffffff" opacity="0.18"/>
    </pattern>
    <pattern id="stipDark" width="16" height="16" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#3a2208" opacity="0.34"/>
      <circle cx="8" cy="6" r="0.8" fill="#2c1805" opacity="0.3"/>
      <circle cx="13" cy="11" r="1.1" fill="#3a2208" opacity="0.32"/>
      <circle cx="4" cy="13" r="0.8" fill="#2c1805" opacity="0.28"/>
      <circle cx="15" cy="3" r="0.6" fill="#3a2208" opacity="0.25"/>
    </pattern>
    <pattern id="stipCyan" width="13" height="13" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="3" r="1.1" fill="#a6e9ff" opacity="0.55"/>
      <circle cx="8" cy="1" r="0.7" fill="#8fdfff" opacity="0.42"/>
      <circle cx="11" cy="8" r="1" fill="#b8efff" opacity="0.5"/>
      <circle cx="5" cy="10" r="0.8" fill="#8fdfff" opacity="0.45"/>
      <circle cx="1" cy="11" r="0.6" fill="#d0f5ff" opacity="0.34"/>
    </pattern>
    <pattern id="stipBlue" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="4" r="1.5" fill="#9ab0ff" opacity="0.22"/>
      <circle cx="12" cy="9" r="1.1" fill="#7f96ff" opacity="0.18"/>
      <circle cx="18" cy="17" r="1.4" fill="#b6c4ff" opacity="0.2"/>
      <circle cx="7" cy="18" r="1" fill="#8ea4ff" opacity="0.16"/>
    </pattern>

    <filter id="fGlow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="7" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="fSoft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="16"/>
    </filter>
    <filter id="fWhiteGlow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="fMist" x="-30%" y="-60%" width="160%" height="220%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>

    <mask id="mMoonCut">
      <rect x="-80" y="-80" width="160" height="160" fill="#fff"/>
      <circle cx="26" cy="-4" r="26" fill="#000"/>
    </mask>

    <g id="pieceShape">
      <path d="M-25,0 L25,0 L20,-11 L-20,-11 Z"/>
      <path d="M-19,-11 C-15,-27 -10,-42 -8,-53 L8,-53 C10,-42 15,-27 19,-11 Z"/>
      <ellipse cx="0" cy="-55" rx="14" ry="4.2"/>
      <circle cx="0" cy="-68" r="13.5"/>
      <path d="M-13,-73 L-18,-91 L-4,-81 Z"/>
      <path d="M13,-73 L18,-91 L4,-81 Z"/>
    </g>
  </defs>

  <!-- 夜空 -->
  <rect x="0" y="0" width="1440" height="900" fill="url(#gSky)"/>
  <rect x="0" y="0" width="1440" height="900" fill="url(#gBlueHaze)"/>

  <!-- 左上：冰蓝留白 + 金色月亮 -->
  <g class="pale-group">
    <path d="M0,0 H486 C444,40 402,62 348,92 C302,118 264,150 212,176 C156,202 92,210 0,240 Z" fill="url(#gPale)"/>
    <path d="M0,214 C64,200 128,192 190,168 C150,196 84,216 0,240 Z" fill="#b7c9ff" opacity="0.45"/>
  </g>
  <g class="moon-wrap">
    <circle cx="88" cy="90" r="118" fill="url(#gMoonGlow)"/>
    <circle cx="88" cy="90" r="62" fill="url(#gMoon)"/>
    <circle cx="88" cy="90" r="62" fill="url(#stipDark)"/>
    <circle cx="88" cy="90" r="62" fill="none" stroke="#f6d888" stroke-width="4" opacity="0.58"/>
    <path d="M132,48 A62,62 0 0 1 132,130" fill="none" stroke="#ffe8a8" stroke-width="5" stroke-linecap="round" opacity="0.65"/>
  </g>

  <!-- 远景星点 -->
  <g class="stars-group">${tinyStars}${bigStars}</g>

  <!-- 黄色月牙 -->
  <g class="pacman float-slow" transform="translate(1216 336) rotate(-24)">
    <ellipse cx="0" cy="0" rx="62" ry="50" fill="#ece36e" opacity="0.24" filter="url(#fSoft)"/>
    <ellipse cx="0" cy="0" rx="46" ry="37" fill="#ece477" mask="url(#mMoonCut)"/>
    <ellipse cx="-8" cy="-12" rx="26" ry="14" fill="#fbf6a8" opacity="0.45"/>
  </g>

  <!-- 紫色火焰（左主焰 + 右副焰） -->
  <g class="flames">
    <!-- 左侧火舌 -->
    <path class="flame-tongue-a" d="M128,566 C84,516 80,438 122,382 C114,430 150,448 164,488 C174,522 158,556 128,566 Z" fill="#4b1ac6"/>
    <path class="flame-tongue-a" d="M62,474 C34,432 44,372 88,338 C76,378 102,394 110,430 C116,454 96,470 62,474 Z" fill="#5a22d8"/>
    <path class="flame-tongue-b" d="M196,404 C170,360 186,304 228,276 C220,314 246,332 246,366 C246,392 224,406 196,404 Z" fill="#6a2ae6" opacity="0.9"/>
    <path class="flame-tongue-b" d="M506,198 C530,160 544,116 538,74 C562,120 590,150 616,166 C580,182 540,198 506,198 Z" fill="#6f2be8" opacity="0.86"/>

    <!-- 主焰：光晕 → 外焰 → 中焰 → 点彩 -->
    <path d="M210,790 C120,730 118,640 196,574 C148,584 108,544 118,488 C160,530 224,512 252,458 C222,424 200,372 214,312 C246,360 296,346 316,294 C286,242 292,170 356,112 C372,90 392,60 400,28 C432,98 420,142 468,168 C520,196 566,172 600,118 C600,180 646,216 690,224 C672,292 716,334 768,338 C744,414 786,470 798,540 C810,640 740,760 640,796 C560,820 360,822 210,790 Z"
      fill="url(#gFlameCore)" opacity="0.7" filter="url(#fSoft)" transform="translate(40 12)"/>
    <path class="flame-main-a" d="M210,790 C120,730 118,640 196,574 C148,584 108,544 118,488 C160,530 224,512 252,458 C222,424 200,372 214,312 C246,360 296,346 316,294 C286,242 292,170 356,112 C372,90 392,60 400,28 C432,98 420,142 468,168 C520,196 566,172 600,118 C600,180 646,216 690,224 C672,292 716,334 768,338 C744,414 786,470 798,540 C810,640 740,760 640,796 C560,820 360,822 210,790 Z"
      fill="url(#gFlameOuter)" stroke="#3a14a4" stroke-width="2.5" stroke-opacity="0.55"/>
    <path class="flame-main-b" d="M210,790 C120,730 118,640 196,574 C148,584 108,544 118,488 C160,530 224,512 252,458 C222,424 200,372 214,312 C246,360 296,346 316,294 C286,242 292,170 356,112 C372,90 392,60 400,28 C432,98 420,142 468,168 C520,196 566,172 600,118 C600,180 646,216 690,224 C672,292 716,334 768,338 C744,414 786,470 798,540 C810,640 740,760 640,796 C560,820 360,822 210,790 Z"
      fill="url(#gFlameMid)" transform="translate(70 132) scale(0.84)" opacity="0.92"/>
    <path class="flame-main-b" d="M210,790 C120,730 118,640 196,574 C148,584 108,544 118,488 C160,530 224,512 252,458 C222,424 200,372 214,312 C246,360 296,346 316,294 C286,242 292,170 356,112 C372,90 392,60 400,28 C432,98 420,142 468,168 C520,196 566,172 600,118 C600,180 646,216 690,224 C672,292 716,334 768,338 C744,414 786,470 798,540 C810,640 740,760 640,796 C560,820 360,822 210,790 Z"
      fill="url(#stipLight)" transform="translate(70 132) scale(0.84)" opacity="0.9"/>
    <path d="M300,700 C270,600 330,520 380,470 C400,560 470,580 480,660 C488,730 420,770 300,700 Z" fill="#6d84ff" opacity="0.35" filter="url(#fSoft)"/>

    <!-- 焰尖青色露珠 -->
    <g class="droplet" transform="translate(400 34)">
      <path d="M0,0 C9,14 9,26 0,36 C-9,26 -9,14 0,0 Z" fill="#57d6ff" filter="url(#fGlow)"/>
      <path d="M-1,12 C-4,18 -4,24 -1,29" fill="none" stroke="#d6f6ff" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
    </g>
    <g class="droplet" transform="translate(600 122) scale(0.82)">
      <path d="M0,0 C9,14 9,26 0,36 C-9,26 -9,14 0,0 Z" fill="#57d6ff" filter="url(#fGlow)"/>
      <path d="M-1,12 C-4,18 -4,24 -1,29" fill="none" stroke="#d6f6ff" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
    </g>

    <!-- 右侧副焰 -->
    <g class="flame-right">
      <path d="M1010,770 C958,708 980,640 1036,590 C1006,560 1010,500 1050,470 C1052,512 1096,520 1118,560 C1128,500 1170,470 1216,474 C1200,520 1244,548 1274,570 C1310,488 1358,410 1406,356 C1402,430 1438,470 1420,544 C1448,620 1400,728 1312,770 C1220,806 1080,806 1010,770 Z"
        fill="url(#gFlameRight)" stroke="#3b1aa6" stroke-width="2" stroke-opacity="0.45"/>
      <path d="M1010,770 C958,708 980,640 1036,590 C1006,560 1010,500 1050,470 C1052,512 1096,520 1118,560 C1128,500 1170,470 1216,474 C1200,520 1244,548 1274,570 C1310,488 1358,410 1406,356 C1402,430 1438,470 1420,544 C1448,620 1400,728 1312,770 C1220,806 1080,806 1010,770 Z"
        fill="url(#gFlameRightCore)" transform="translate(352 208) scale(0.72)" opacity="0.9"/>
      <path d="M1010,770 C958,708 980,640 1036,590 C1006,560 1010,500 1050,470 C1052,512 1096,520 1118,560 C1128,500 1170,470 1216,474 C1200,520 1244,548 1274,570 C1310,488 1358,410 1406,356 C1402,430 1438,470 1420,544 C1448,620 1400,728 1312,770 C1220,806 1080,806 1010,770 Z"
        fill="url(#stipLight)" opacity="0.75"/>
      <path d="M1100,760 C1060,700 1090,640 1140,620 C1140,660 1190,680 1200,720 C1210,760 1150,780 1100,760 Z" fill="#4a68f6" opacity="0.55" filter="url(#fSoft)"/>
      <g class="droplet" transform="translate(1406 362) scale(0.72)">
        <path d="M0,0 C9,14 9,26 0,36 C-9,26 -9,14 0,0 Z" fill="#57d6ff" filter="url(#fGlow)"/>
      </g>
    </g>
  </g>

  <!-- 跃起的小兽 -->
  <g class="animal animal-dark" transform="translate(286 178) rotate(-10) scale(1.02)" fill="#14247f">
    ${leaper}
  </g>
  <g class="animal animal-violet" transform="translate(1186 424) rotate(-12) scale(0.86)" fill="#9a5cf2" opacity="0.9">
    ${leaper}
  </g>

  <!-- 远处山峦 -->
  <g class="peaks">
    <path d="M0,740 L0,650 C60,640 100,600 160,606 C214,610 240,652 286,650 C342,646 368,590 430,586 C492,584 520,646 574,668 C622,688 668,650 724,660 C780,670 820,706 870,700 C930,692 980,620 1050,600 C1110,584 1150,640 1208,650 C1270,660 1320,620 1380,620 C1410,620 1430,632 1440,636 L1440,820 L0,820 Z" fill="url(#gPeakFar)"/>
    <path d="M0,740 L0,650 C60,640 100,600 160,606 C214,610 240,652 286,650 C342,646 368,590 430,586 C492,584 520,646 574,668 C622,688 668,650 724,660 C780,670 820,706 870,700 C930,692 980,620 1050,600 C1110,584 1150,640 1208,650 C1270,660 1320,620 1380,620 C1410,620 1430,632 1440,636 L1440,820 L0,820 Z" fill="url(#stipBlue)"/>
    <path d="M0,800 L0,722 C70,712 120,690 176,700 C236,710 262,742 322,738 C390,734 420,676 486,676 C548,676 580,730 638,748 C700,766 746,728 806,730 C868,732 900,760 956,752 C1010,744 1046,700 1100,692 C1160,684 1200,724 1260,730 C1320,736 1370,708 1440,714 L1440,860 L0,860 Z" fill="url(#gPeakNear)"/>
    <path d="M486,676 C520,676 548,700 566,722" fill="none" stroke="#69d3ff" stroke-width="3" stroke-linecap="round" opacity="0.35"/>
    <path d="M1100,692 C1120,688 1140,692 1156,704" fill="none" stroke="#69d3ff" stroke-width="3" stroke-linecap="round" opacity="0.32"/>
  </g>

  <!-- 地平线的青色辉光 -->
  <ellipse cx="760" cy="786" rx="520" ry="86" fill="url(#gHorizon)"/>
  <ellipse cx="1080" cy="792" rx="330" ry="64" fill="url(#gHorizon)" opacity="0.8"/>
  <ellipse cx="300" cy="800" rx="280" ry="56" fill="url(#gHorizon)" opacity="0.55"/>

  <!-- 白色鹿角 / 枝杈：右侧主枝 -->
  <g class="antler antler-right" fill="#f5f8ff" filter="url(#fWhiteGlow)">
    <path d="M1470,526 C1390,518 1340,556 1270,552 C1200,548 1130,592 1040,592 C980,592 925,620 868,654 C930,644 984,638 1040,636 C1120,632 1180,596 1250,596 C1320,596 1390,568 1470,592 Z"/>
    <path d="M1162,592 C1110,566 1068,546 1012,506 C1060,552 1098,588 1140,614 Z"/>
    <path d="M1222,576 C1204,546 1184,524 1140,498 C1170,536 1186,568 1200,592 Z"/>
    <path d="M1052,612 C1042,650 1058,688 1034,730 C1070,698 1074,654 1078,612 Z"/>
    <path d="M982,614 C970,644 986,666 948,694 C992,682 1006,650 1008,610 Z"/>
    <path d="M1320,572 C1338,546 1362,530 1392,522 C1366,544 1350,566 1344,588 Z" opacity="0.92"/>
  </g>

  <!-- 白色鹿角：左侧，横向伸向琴身 -->
  <g class="antler antler-left" fill="#f5f8ff" filter="url(#fWhiteGlow)">
    <path d="M-20,676 C60,696 118,728 196,720 C270,712 322,682 392,668 C344,696 292,742 220,754 C140,766 58,756 -20,772 Z"/>
    <path d="M228,732 C238,764 260,784 248,826 C276,794 272,752 264,726 Z"/>
    <path d="M150,744 C156,782 184,808 166,844 C198,814 196,770 186,740 Z"/>
    <path d="M306,698 C304,666 282,646 306,612 C320,646 330,672 334,690 Z"/>
    <path d="M76,714 C64,746 40,764 50,796 C36,770 38,738 46,716 Z" opacity="0.9"/>
  </g>

  <!-- 沙丘 -->
  <g class="dunes">
    <path d="M0,800 C140,760 260,776 380,800 C520,828 600,800 720,800 C840,800 980,772 1100,780 C1250,790 1360,764 1440,776 L1440,900 L0,900 Z" fill="url(#gDuneBack)"/>
    <path d="M0,800 C140,760 260,776 380,800 C520,828 600,800 720,800 C840,800 980,772 1100,780 C1250,790 1360,764 1440,776 L1440,900 L0,900 Z" fill="url(#stipCyan)" opacity="0.85"/>
    <!-- 岸边青色颗粒 -->
    <path d="M360,800 C520,828 600,800 720,800 C840,800 980,772 1100,780" fill="none" stroke="#9fe6ff" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 9" opacity="0.65"/>
    <path d="M0,800 C140,760 260,776 380,800" fill="none" stroke="#9fe6ff" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 10" opacity="0.5"/>

    <!-- 蓝色河流 -->
    <path d="M720,908 C760,862 860,876 916,846 C966,818 1052,832 1100,846 C1150,862 1238,864 1280,834 C1316,808 1376,806 1460,820" fill="none" stroke="url(#gRiver)" stroke-width="30" stroke-linecap="round" filter="url(#fGlow)" opacity="0.92"/>
    <path d="M720,908 C760,862 860,876 916,846 C966,818 1052,832 1100,846 C1150,862 1238,864 1280,834 C1316,808 1376,806 1460,820" fill="none" stroke="#7fa2ff" stroke-width="7" stroke-linecap="round" opacity="0.55"/>
    <path d="M760,900 C800,870 862,880 912,852" fill="none" stroke="#cfe2ff" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 12" opacity="0.6"/>

    <!-- 前景暗丘 -->
    <path d="M0,852 C160,820 300,832 440,858 C600,888 720,848 860,840 C1000,832 1100,852 1220,860 C1320,866 1390,848 1440,840 L1440,900 L0,900 Z" fill="url(#gDuneFront)"/>
    <path d="M0,852 C160,820 300,832 440,858 C600,888 720,848 860,840 C1000,832 1100,852 1220,860" fill="none" stroke="#6f8cff" stroke-width="3" stroke-dasharray="1 8" opacity="0.4"/>
  </g>

  <!-- 棋子般的青色灵体 -->
  <g class="piece piece-blue float-slow" transform="translate(322 842) scale(1.08)" fill="url(#gPiece)" filter="url(#fGlow)" opacity="0.92">
    <use href="#pieceShape"/>
  </g>
  <g class="piece piece-white float-slow" transform="translate(1112 842) scale(0.98)" fill="url(#gPiece)" filter="url(#fGlow)" opacity="0.95">
    <use href="#pieceShape"/>
  </g>

  <!-- 近景小星 -->
  <g class="fore-stars">
    ${star4(1042, 892, 9, 'tw-b', -0.8)}
    ${star4(702, 884, 8, 'tw-c', -1.6)}
    ${star4(914, 876, 7, 'tw-a', -0.2)}
    ${star4(520, 884, 6, 'tw-b', -1.1)}
    ${star4(1348, 886, 7, 'tw-c', -2.0)}
  </g>

  <!-- 四角暗角 -->
  <rect x="0" y="0" width="1440" height="900" fill="url(#gVignette)"/>
  <defs>
    <radialGradient id="gVignette" cx="0.5" cy="0.5" r="0.72">
      <stop offset="0.55" stop-color="#03041c" stop-opacity="0"/>
      <stop offset="1" stop-color="#03041c" stop-opacity="0.62"/>
    </radialGradient>
  </defs>
</svg>`;
  }

  /* ---------------------------------------------------------------------- */
  /* 颗粒叠层（程序生成噪点贴图）                                            */
  /* ---------------------------------------------------------------------- */
  function makeGrainTile(size, alpha) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const img = x.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v; d[i + 1] = v; d[i + 2] = v;
      d[i + 3] = Math.floor(Math.random() * alpha);
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  function initGrain() {
    const fine = document.querySelector('.grain-fine');
    const coarse = document.querySelector('.grain-coarse');
    if (fine) fine.style.backgroundImage = `url(${makeGrainTile(128, 105)})`;
    if (coarse) coarse.style.backgroundImage = `url(${makeGrainTile(220, 80)})`;
    // 轻微跳动的胶片颗粒
    let tick = 0;
    setInterval(() => {
      tick++;
      const ox = (tick * 37) % 113, oy = (tick * 53) % 97;
      if (fine) fine.style.backgroundPosition = `${ox}px ${oy}px`;
      if (coarse) coarse.style.backgroundPosition = `${-ox * 0.6}px ${oy * 0.7}px`;
    }, 110);
  }

  /* ---------------------------------------------------------------------- */
  /* 星尘氛围粒子 + 流星                                                     */
  /* ---------------------------------------------------------------------- */
  function initAtmosphere(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1;
    const reduceMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const colors = ['#bfe6ff', '#b9a8ff', '#ffd98a', '#ffffff', '#8fd8ff', '#d7b3ff'];
    const N = 46;
    const parts = [];
    let seed = 1234;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    function spawn(p, initial) {
      p.type = rnd() > 0.62 ? 'ember' : 'mote';
      p.x = rnd() * w;
      p.y = initial ? rnd() * h : (p.type === 'ember' ? h + 12 : h * (0.25 + rnd() * 0.6));
      p.r = p.type === 'ember' ? 1.2 + rnd() * 2.1 : 0.9 + rnd() * 2.0;
      p.vy = p.type === 'ember' ? -(9 + rnd() * 20) : -(3 + rnd() * 9);
      p.vx = (rnd() - 0.5) * 8;
      p.phase = rnd() * Math.PI * 2;
      p.speed = 0.4 + rnd() * 0.9;
      p.sway = 6 + rnd() * 16;
      p.color = colors[Math.floor(rnd() * colors.length)];
      p.alpha = p.type === 'ember' ? 0.42 + rnd() * 0.4 : 0.22 + rnd() * 0.36;
      p.star = rnd() > 0.72;
      p.life = 0;
    }

    function resize() {
      dpr = Math.min(2, global.devicePixelRatio || 1);
      w = canvas.clientWidth || global.innerWidth;
      h = canvas.clientHeight || global.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!parts.length) {
        for (let i = 0; i < N; i++) {
          const p = {};
          spawn(p, true);
          p.y = rnd() * h;
          parts.push(p);
        }
      }
    }

    function drawStar(x, y, r, color, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(0, -r * 2.6);
      ctx.quadraticCurveTo(r * 0.35, -r * 0.35, r * 2.6, 0);
      ctx.quadraticCurveTo(r * 0.35, r * 0.35, 0, r * 2.6);
      ctx.quadraticCurveTo(-r * 0.35, r * 0.35, -r * 2.6, 0);
      ctx.quadraticCurveTo(-r * 0.35, -r * 0.35, 0, -r * 2.6);
      ctx.fill();
      ctx.restore();
    }

    let last = performance.now();
    let time = 0;
    let nextShoot = 5 + Math.random() * 6;
    let shoot = null;

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.life += dt;
        if (!reduceMotion) {
          p.y += p.vy * dt;
          p.x += (p.vx + Math.sin(time * p.speed + p.phase) * p.sway) * dt;
          if (p.y < -20) spawn(p, false);
          if (p.x < -20) p.x = w + 20;
          if (p.x > w + 20) p.x = -20;
        }
        const tw = 0.62 + 0.38 * Math.sin(time * p.speed * 1.6 + p.phase);
        const fadeIn = Math.min(1, p.life / 1.5);
        const a = p.alpha * tw * fadeIn;
        // 外晕 + 内核
        ctx.globalAlpha = a * 0.22;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, a * 1.15);
        if (p.star) {
          drawStar(p.x, p.y, p.r, p.color, Math.min(1, a * 1.25));
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 流星
      if (!reduceMotion) {
        if (!shoot) {
          nextShoot -= dt;
          if (nextShoot <= 0) {
            nextShoot = 9 + Math.random() * 11;
            shoot = {
              x: w * (0.55 + Math.random() * 0.4), y: h * (0.05 + Math.random() * 0.22),
              vx: -(w * 0.36), vy: h * 0.16, t: 0, dur: 0.85
            };
          }
        }
        if (shoot) {
          shoot.t += dt;
          const k = shoot.t / shoot.dur;
          if (k >= 1) shoot = null;
          else {
            const x = shoot.x + shoot.vx * shoot.t;
            const y = shoot.y + shoot.vy * shoot.t;
            const len = 0.13;
            const gx = x - shoot.vx * len, gy = y - shoot.vy * len;
            const grad = ctx.createLinearGradient(x, y, gx, gy);
            const al = Math.sin(k * Math.PI) * 0.85;
            grad.addColorStop(0, 'rgba(255,255,255,' + al.toFixed(3) + ')');
            grad.addColorStop(0.35, 'rgba(190,215,255,' + (al * 0.55).toFixed(3) + ')');
            grad.addColorStop(1, 'rgba(160,190,255,0)');
            ctx.globalAlpha = 1;
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(gx, gy);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,' + al.toFixed(3) + ')';
            ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (!reduceMotion) requestAnimationFrame(frame);
    }

    resize();
    global.addEventListener('resize', resize);
    requestAnimationFrame((t) => { last = t; frame(t); });
  }

  /* ---------------------------------------------------------------------- */
  function init() {
    const host = document.getElementById('sceneryMount');
    if (host) host.innerHTML = buildScenery();
    initGrain();
    const atmos = document.getElementById('atmos');
    if (atmos) initAtmosphere(atmos);
  }

  global.Tianqin = global.Tianqin || {};
  global.Tianqin.Scenery = { init };
})(window);
