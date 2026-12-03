// 物件配置：外形、参数、零件、场景道具与专属流程。art 为 null 时沿用页面里的收音机 SVG。

// 桌面道具按物件切换，避免三件旧物共用同一张台面。
const PROPS = {
  radio: `
    <div class="prop prop-calendar" aria-hidden="true"><span>1994 年</span><strong>6</strong><small>六月 · 夏</small></div>
    <div class="prop prop-pen" aria-hidden="true"><i></i><b></b></div>
  `,
  alarm: `
    <div class="prop prop-ticket" aria-hidden="true"><span>工厂宿舍 · 夜班</span><strong>壹元贰角</strong><small>1987.11.03</small></div>
    <div class="prop prop-mug" aria-hidden="true"><span>劳动光荣</span></div>
    <div class="prop prop-bolt" aria-hidden="true"></div>
  `,
  flashlight: `
    <div class="prop prop-ticket prop-boat" aria-hidden="true"><span>海安轮 · 三等舱</span><strong>船票</strong><small>往 南浦</small></div>
    <div class="prop prop-shell" aria-hidden="true"></div>
    <div class="prop prop-key-tag" aria-hidden="true"><b>7</b><span>海员旅社</span></div>
  `,
};

// 零件外形各异：旋钮 / 铃锤 / 电池。installed 后仍沿用同一套拖动逻辑。
const PART_MARKUP = {
  knob: '<span class="knob-ridge"></span><span class="knob-mark"></span>',
  hammer: '<span class="hammer-head"></span><span class="hammer-handle"></span>',
  battery: '<span class="battery-cap"></span><span class="battery-body"><b>+</b><i></i></span>',
  winder: '<span class="winder-loop"></span><span class="winder-stem"></span>',
};

const RADIO_RUST = [
  [
    { x: 165, y: 137, rx: 100, ry: 36 },
    { x: 714, y: 202, rx: 42, ry: 103 },
    { x: 438, y: 414, rx: 188, ry: 23 },
    { x: 103, y: 310, rx: 26, ry: 69 },
  ],
  [
    { x: 220, y: 150, rx: 86, ry: 30 },
    { x: 682, y: 245, rx: 38, ry: 88 },
    { x: 380, y: 402, rx: 150, ry: 22 },
    { x: 126, y: 270, rx: 24, ry: 62 },
  ],
  [
    { x: 320, y: 130, rx: 110, ry: 34 },
    { x: 735, y: 175, rx: 35, ry: 82 },
    { x: 520, y: 410, rx: 145, ry: 24 },
    { x: 148, y: 340, rx: 30, ry: 58 },
  ],
];

const RADIO_DUST = [
  { x: 210, y: 168, rx: 122, ry: 52 },
  { x: 470, y: 210, rx: 96, ry: 46 },
  { x: 668, y: 300, rx: 78, ry: 84 },
  { x: 300, y: 392, rx: 150, ry: 40 },
];

// 动态注入的 art 不依赖页面 defs（innerHTML 注入后 url(#id) 引用会失效），
// 因此下列 art 全部使用实色与静态阴影。
const ALARM_ART = `
  <ellipse cx="420" cy="470" rx="250" ry="22" fill="#3c281b" opacity=".18"/>
  <path d="M420 66v34" stroke="#6b5c48" stroke-width="10" stroke-linecap="round"/>
  <path d="M300 130q30-52 78-52M540 130q-30-52-78-52" stroke="#7a6a53" stroke-width="9" fill="none" stroke-linecap="round"/>
  <ellipse cx="286" cy="140" rx="58" ry="46" fill="#c8b184" stroke="#5c4c38" stroke-width="5"/>
  <ellipse cx="554" cy="140" rx="58" ry="46" fill="#c8b184" stroke="#5c4c38" stroke-width="5"/>
  <path d="M258 138q28-26 56 0M526 138q28-26 56 0" stroke="#8c7756" stroke-width="3" fill="none" opacity=".7"/>
  <g>
    <circle cx="420" cy="292" r="176" fill="#2f271f"/>
    <circle cx="420" cy="286" r="170" fill="#6b4d38" stroke="#36291f" stroke-width="5"/>
    <circle cx="420" cy="286" r="146" fill="#b7a479" stroke="#4b3828" stroke-width="7"/>
    <circle cx="420" cy="286" r="130" fill="#e6dcc0" stroke="#9a8763" stroke-width="3"/>
    <circle id="power-glow" cx="420" cy="286" r="58" fill="#ffd997" opacity="0"/>
    <g stroke="#5b4e38" stroke-width="4" opacity=".8">
      <path d="M420 166v14M420 392v14M300 286h14M526 286h14M335 201l10 10M495 361l10 10M505 201l-10 10M345 361l-10 10"/>
    </g>
    <g fill="#4d3e2b" font-family="Georgia,serif" font-size="19" text-anchor="middle">
      <text x="420" y="192">12</text><text x="516" y="293">3</text><text x="420" y="392">6</text><text x="324" y="293">9</text>
    </g>
    <text x="420" y="252" fill="#8c7150" font-size="13" letter-spacing="3" text-anchor="middle" font-family="Songti SC,STSong,serif">利民</text>
    <g id="clock-targets">
      <circle id="target-minute" cx="420" cy="398" r="13" fill="none" stroke="#c9563d" stroke-width="5" opacity=".65"/>
      <circle id="target-hour" cx="402" cy="354" r="10" fill="none" stroke="#3f6b5a" stroke-width="5" opacity=".65"/>
    </g>
    <g id="hand-hour"><path d="M420 286l62 34" stroke="#4d3e2b" stroke-width="6" stroke-linecap="round"/></g>
    <g id="hand-minute"><path d="M420 286V188" stroke="#a84c3f" stroke-width="5" stroke-linecap="round"/></g>
    <circle cx="420" cy="286" r="8" fill="#3b3027"/>
    <circle id="power-lamp" cx="420" cy="286" r="6" fill="#71634b"/>
    <path d="M315 444l-16 26m226-26 16 26" stroke="#3b3027" stroke-width="20" stroke-linecap="round"/>
    <path d="M286 140q-14-8-26-2M554 140q14-8 26-2" stroke="#e7d6a9" stroke-width="3" opacity=".35" stroke-linecap="round"/>
  </g>`;

const FLASHLIGHT_ART = `
  <ellipse cx="420" cy="392" rx="300" ry="22" fill="#3c281b" opacity=".18"/>
  <g>
    <rect x="150" y="222" width="66" height="112" rx="14" fill="#6b4d38" stroke="#36291f" stroke-width="5"/>
    <rect x="210" y="228" width="392" height="100" rx="18" fill="#6b4d38" stroke="#36291f" stroke-width="5"/>
    <rect x="222" y="240" width="368" height="14" rx="7" fill="#d0ad82" opacity=".3"/>
    <path d="M250 228v100m34-100v100m34-100v100" stroke="#2e241d" stroke-width="3" opacity=".35"/>
    <rect x="596" y="206" width="128" height="144" rx="28" fill="#6b4d38" stroke="#36291f" stroke-width="5"/>
    <rect x="604" y="214" width="112" height="128" rx="24" fill="#b7a479" stroke="#4b3828" stroke-width="5"/>
    <circle cx="660" cy="278" r="70" fill="#2b261f" stroke="#7e6c52" stroke-width="6"/>
    <circle cx="660" cy="278" r="56" fill="#d9cba2" opacity=".85"/>
    <circle id="power-glow" cx="660" cy="278" r="62" fill="#ffd997" opacity="0"/>
    <g id="tuning-needle">
      <rect x="648" y="232" width="24" height="92" rx="11" fill="#b9a473" stroke="#6d5b42" stroke-width="3"/>
      <path d="M660 232v92" stroke="#f0e3ba" stroke-width="2" opacity=".7"/>
    </g>
    <circle id="power-lamp" cx="660" cy="278" r="7" fill="#71634b"/>
    <circle cx="176" cy="278" r="9" fill="#b9a473" stroke="#5c4c38" stroke-width="3"/>
    <text x="410" y="272" fill="#3d3125" font-size="17" font-weight="700" letter-spacing="4" text-anchor="middle" font-family="Songti SC,STSong,serif">光明牌</text>
    <text x="410" y="295" fill="#6a5a42" font-size="9" letter-spacing="2" text-anchor="middle" font-family="Georgia,serif">MODEL 88 · TORCH</text>
    <path d="M212 240h6v76h-6z" stroke="#e0c29a" stroke-width="2" opacity=".22"/>
  </g>`;

export const OBJECTS = [
  {
    id: 'radio',
    name: '岁月牌收音机',
    meta: '1994 · 巷口裁缝铺',
    fault: '无声 / 缺旋钮',
    art: null, // 使用页面内已有 SVG
    flow: ['dust', 'rust', 'install', 'tune'],
    partKind: 'knob',
    partMarkup: PART_MARKUP.knob,
    props: PROPS.radio,
    bodyShapes: [{ type: 'rect', x: 79, y: 101, w: 682, h: 341, r: 43 }],
    dustPatches: RADIO_DUST,
    rustLayouts: RADIO_RUST,
    knobHome: { x: 716, y: 466 },
    knobTarget: { x: 650, y: 345 },
    partLabel: '旋钮',
    tuneTarget: 0.68,
    tuneTolerance: 0.045,
    tuneDwell: 650,
    caption: '巷里的晚风',
    story: '它曾摆在裁缝铺窗边，陪着嗒嗒声和街坊的闲话。铺子关了以后，它在纸箱里安静了很多年。',
    hints: {
      dust: '擦掉机身上的灰尘',
      rust: '锈迹还在，继续擦干净',
      install: '把旋钮拖到发光的圆形底座',
      tune: '左右拖动旋钮，找清晰的声音',
      complete: '修好了，看看它的故事',
    },
    needleTransform: (freq) => `translate(${(freq - 0.14) * 113} 0)`,
    knobRotation: (freq) => `${-135 + freq * 270}deg`,
    lampOn: '#ffd28a',
    lampOff: '#71634b',
  },
  {
    id: 'alarm',
    name: '双铃闹钟',
    meta: '1987 · 工厂宿舍楼',
    fault: '不响 / 发条松 / 缺铃锤',
    art: ALARM_ART,
    flow: ['dust', 'rust', 'wind', 'install', 'setTime'],
    partKind: 'hammer',
    partMarkup: PART_MARKUP.hammer,
    props: PROPS.alarm,
    windTurns: 2.2,
    windPosition: { x: 420, y: 432 },
    windMarkup: PART_MARKUP.winder,
    clock: { cx: 420, cy: 286, minuteTarget: 180, hourTarget: 195, minuteTolerance: 10, hourTolerance: 14 },
    bodyShapes: [
      { type: 'circle', cx: 420, cy: 286, r: 170 },
      { type: 'ellipse', cx: 286, cy: 140, rx: 58, ry: 46 },
      { type: 'ellipse', cx: 554, cy: 140, rx: 58, ry: 46 },
    ],
    dustPatches: [
      { x: 360, y: 250, rx: 120, ry: 92 },
      { x: 286, y: 140, rx: 48, ry: 38 },
      { x: 554, y: 140, rx: 48, ry: 38 },
    ],
    rustLayouts: [
      [
        { x: 320, y: 220, rx: 60, ry: 44 },
        { x: 520, y: 340, rx: 52, ry: 56 },
        { x: 420, y: 420, rx: 90, ry: 22 },
      ],
      [
        { x: 480, y: 200, rx: 56, ry: 42 },
        { x: 340, y: 350, rx: 64, ry: 50 },
        { x: 286, y: 140, rx: 34, ry: 26 },
      ],
      [
        { x: 380, y: 180, rx: 70, ry: 40 },
        { x: 560, y: 300, rx: 40, ry: 52 },
        { x: 300, y: 360, rx: 54, ry: 30 },
      ],
    ],
    knobHome: { x: 722, y: 452 },
    knobTarget: { x: 420, y: 96 },
    partLabel: '铃锤',
    tuneTarget: 4 / 12,
    tuneTolerance: 0.03,
    tuneDwell: 700,
    caption: '六点半的起床铃',
    story: '它每天早上准点响，催着整栋楼的人上班。后来电子表多了，它就停在六点半，再没动过。',
    hints: {
      dust: '擦掉钟面和铃铛上的灰尘',
      rust: '锈迹还在，继续擦干净',
      wind: '按住发条钥匙，绕着中心画圈拧紧',
      install: '把铃锤装到两个铃铛中间',
      setTime: '按住钟面拨针：外圈拨分针到 6，内圈拨时针到 6 和 7 之间',
      complete: '修好了，看看它的故事',
    },
    needleTransform: (freq) => `rotate(${-130 + freq * 260} 420 286)`,
    knobRotation: (freq) => `${-135 + freq * 270}deg`,
    lampOn: '#ffd28a',
    lampOff: '#71634b',
  },
  {
    id: 'flashlight',
    name: '光明牌手电筒',
    meta: '1979 · 海边小旅馆',
    fault: '不亮 / 缺电池',
    art: FLASHLIGHT_ART,
    flow: ['dust', 'rust', 'install', 'press'],
    partKind: 'battery',
    partMarkup: PART_MARKUP.battery,
    props: PROPS.flashlight,
    polarity: true,
    switchPosition: { x: 176, y: 278 },
    batterySlots: [{ x: 330, y: 278 }, { x: 470, y: 278 }],
    bodyShapes: [
      { type: 'rect', x: 150, y: 222, w: 66, h: 112, r: 14 },
      { type: 'rect', x: 210, y: 228, w: 392, h: 100, r: 18 },
      { type: 'rect', x: 596, y: 206, w: 128, h: 144, r: 28 },
    ],
    dustPatches: [
      { x: 300, y: 268, rx: 110, ry: 42 },
      { x: 500, y: 280, rx: 90, ry: 40 },
      { x: 660, y: 278, rx: 56, ry: 60 },
    ],
    rustLayouts: [
      [
        { x: 190, y: 278, rx: 30, ry: 50 },
        { x: 470, y: 250, rx: 70, ry: 26 },
        { x: 640, y: 320, rx: 44, ry: 30 },
      ],
      [
        { x: 250, y: 310, rx: 46, ry: 24 },
        { x: 520, y: 280, rx: 60, ry: 34 },
        { x: 660, y: 240, rx: 38, ry: 26 },
      ],
      [
        { x: 180, y: 250, rx: 32, ry: 30 },
        { x: 400, y: 300, rx: 80, ry: 28 },
        { x: 620, y: 300, rx: 48, ry: 40 },
      ],
    ],
    knobHome: { x: 726, y: 456 },
    knobTarget: { x: 660, y: 278 },
    partLabel: '电池',
    tuneTarget: 0.55,
    tuneTolerance: 0.08,
    tuneDwell: 520,
    caption: '照亮楼梯间的光',
    story: '停电的夜里，它照亮过旅馆的每一级楼梯。住客记不住它的样子，只记得那束光很暖。',
    hints: {
      dust: '擦掉筒身和灯头上的灰尘',
      rust: '锈迹还在，继续擦干净',
      install: '两节电池分别装：正极朝灯头，反了先轻点翻面',
      press: '按下尾部开关，点亮它',
      complete: '修好了，看看它的故事',
    },
    needleTransform: (freq) => `translate(${(freq - 0.55) * 46} 0)`,
    knobRotation: (freq) => `${-135 + freq * 270}deg`,
    lampOn: '#ffe6a8',
    lampOff: '#71634b',
  },
];

export function findObject(id) {
  return OBJECTS.find((item) => item.id === id) || OBJECTS[0];
}
