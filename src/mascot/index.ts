/**
 * GitHub Helper - 看板娘
 * 作者：Aurorp1g
 */
import style from "./style.css?raw";
import { isExtensionContextAlive, safeRuntimeGetURL } from "../lib/messaging";
import { detectPageContext, type PageContext } from "./context";
import {
  clickLine,
  greetingLine,
  idleLine,
  longReadmeLine,
  pageLine,
  scrollFastLine,
  sleepLine,
  timeLine,
  visitLine,
} from "./lines";

const HOST_ID = "github-helper-mascot";
const STYLE_ID = "github-helper-mascot-style";
const TEXTURE_DIR = "mascot";

const RIG = {
  cx: 540,
  foot: [540, 1717] as [number, number],
  neck: [540, 500] as [number, number],
  mouth: [523, 431] as [number, number],
  wrist: [1015, 655] as [number, number],
  W: 1330,
  H: 1773,
};

const EYE_RECT: [number, number, number, number] = [402, 306, 660, 424];
const ARM_RECT: [number, number, number, number] = [662, 336, 1162, 764];

const NX = 64;
const NY = 86;
const COLS = NX + 1;
const ROWS = NY + 1;
const VCOUNT = COLS * ROWS;
const ANCHOR_X = 720;
const TYPE_SPEED = 26;

const W_SWING = 0.2;
const W_HOLD = 1.7;
const W_BACK = 0.24;

const LINES = [
  "Hello, world!",
  "今天也要 commit 哦",
  "README 写了吗？",
  "这个 bug 真不是我写的",
  "摸鱼五分钟，回神两小时",
  "PR 已合并",
  "记得 push 一下",
  "先跑通，再优化",
  "要不要看看 star 数？",
  "代码是写给未来的自己看的",
];

interface MascotParams {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  bz: number;
  breath: number;
  lid: number;
  mouth: number;
  wave: number;
  waggle: number;
  hair: number;
  jelly: number;
  squash: number;
  lift: number;
}

const DEFAULT_PARAMS: MascotParams = {
  ax: 0,
  ay: 0,
  az: 0,
  bx: 0,
  bz: 0,
  breath: 0.35,
  lid: 0,
  mouth: 0,
  wave: 0,
  waggle: 0,
  hair: 0,
  jelly: 0.3,
  squash: 1,
  lift: 0,
};

const RATE: Record<keyof MascotParams, number> = {
  ax: 7.5,
  ay: 7.5,
  az: 6.5,
  bx: 4.2,
  bz: 3.6,
  breath: 3.2,
  mouth: 34,
  wave: 15,
  waggle: 26,
  hair: 8,
  jelly: 2.6,
  squash: 20,
  lift: 11,
  lid: 8,
};

const basePos = new Float32Array(VCOUNT * 2);
const dynPos = new Float32Array(VCOUNT * 2);
const uvArr = new Float32Array(VCOUNT * 2);
const idxArr = new Uint16Array(NX * NY * 6);

for (let j = 0; j < ROWS; j++) {
  for (let i = 0; i < COLS; i++) {
    const k = (j * COLS + i) * 2;
    const x = (RIG.W * i) / NX;
    const y = (RIG.H * j) / NY;
    basePos[k] = x;
    basePos[k + 1] = y;
    uvArr[k] = x / RIG.W;
    uvArr[k + 1] = y / RIG.H;
  }
}

{
  let p = 0;
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const a = j * COLS + i;
      const b = a + 1;
      const c = a + COLS;
      const d = c + 1;
      idxArr[p++] = a;
      idxArr[p++] = b;
      idxArr[p++] = d;
      idxArr[p++] = a;
      idxArr[p++] = d;
      idxArr[p++] = c;
    }
  }
}

const VS = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform vec2 u_res;
uniform vec2 u_off;
uniform float u_scale;
varying highp vec2 v_uv;
void main(){
  vec2 p = a_pos * u_scale + u_off;
  vec2 c = vec2(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0);
  gl_Position = vec4(c, 0.0, 1.0);
  v_uv = a_uv;
}`;

const FS = `
precision mediump float;
varying highp vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_eye;
uniform sampler2D u_arm;
uniform sampler2D u_sup;
uniform sampler2D u_phase;
uniform vec4 u_eyeRect;
uniform vec4 u_armRect;
uniform float u_lid;
uniform float u_wave;
uniform float u_alpha;

void main(){
  vec4 col = texture2D(u_tex, v_uv);
  float a = col.a;

  vec2 auv = (v_uv - u_armRect.xy) / u_armRect.zw;
  vec4 armC = texture2D(u_arm, auv);
  float supM = texture2D(u_sup, auv).r;
  float inArm = step(0.0, auv.x) * step(auv.x, 1.0) * step(0.0, auv.y) * step(auv.y, 1.0);
  float aEdge = min(min(auv.x, 1.0 - auv.x), min(auv.y, 1.0 - auv.y));
  inArm *= smoothstep(0.0, 0.05, aEdge);
  float kOld = smoothstep(0.0, 0.42, u_wave);
  float proj = dot(v_uv, vec2(3.5913, 2.9369)) - 3.2281;
  float bnd = -0.05 + 1.15 * smoothstep(0.06, 0.62, u_wave);
  float kNew = (1.0 - smoothstep(bnd - 0.06, bnd + 0.06, proj))
             * smoothstep(0.06, 0.48, u_wave) * inArm;

  a *= 1.0 - supM * kOld;
  float pa = armC.a * kNew;
  float na = pa + a * (1.0 - pa);
  col.rgb = (armC.rgb * pa + col.rgb * a * (1.0 - pa)) / max(na, 0.0001);
  a = na;

  vec2 euv = (v_uv - u_eyeRect.xy) / u_eyeRect.zw;
  vec4 eyeC = texture2D(u_eye, euv);
  float inEye = step(0.0, euv.x) * step(euv.x, 1.0) * step(0.0, euv.y) * step(euv.y, 1.0);
  float eEdge = min(min(euv.x, 1.0 - euv.x), min(euv.y, 1.0 - euv.y));
  inEye *= smoothstep(0.0, 0.07, eEdge);
  float ph = texture2D(u_phase, euv).r;
  col.rgb = mix(col.rgb, eyeC.rgb, inEye * smoothstep(ph - 0.055, ph + 0.055, u_lid));

  if (a < 0.004) discard;
  gl_FragColor = vec4(col.rgb, a * u_alpha);
}`;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const gauss = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): number => {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return Math.exp(-(dx * dx + dy * dy) * 1.2);
};
const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const _out: [number, number] = [0, 0];

function deform(x: number, y: number, p: MascotParams, t: number): [number, number] {
  const R = RIG;

  {
    const w = smooth(760, 900, y) * (1 - smooth(1150, 1320, y));
    if (w > 0.001) {
      const side = 0.45 + 0.55 * clamp01(Math.abs(x - R.cx) / 240);
      const ph = t * 1.9 + y * 0.0075 + x * 0.0035;
      x += Math.sin(ph) * (6 + p.jelly * 7) * w * side;
      y += Math.cos(ph * 0.8) * 3 * w * side;
    }
  }

  {
    const w = gauss(x, y, R.cx, 690, 300, 210);
    y -= p.breath * 9 * w;
    x += (x - R.cx) * 0.01 * p.breath * w;
  }

  {
    const w =
      clamp01((Math.abs(x - R.cx) - 70) / 110) *
      clamp01((580 - y) / 240) *
      clamp01((y - 110) / 80);
    if (w > 0.001) {
      x += p.hair * 9 * w;
      y += p.hair * 2 * w;
    }
  }

  if (p.waggle > 0.001 || p.waggle < -0.001) {
    const w = smooth(972, 1032, x) * (1 - smooth(700, 745, y));
    if (w > 0.001) {
      const a = p.waggle * 0.19 * w;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = x - R.wrist[0];
      const ry = y - R.wrist[1];
      x = R.wrist[0] + rx * ca - ry * sa;
      y = R.wrist[1] + rx * sa + ry * ca;
    }
  }

  if (p.mouth > 0.001) {
    const w = gauss(x, y, R.mouth[0], R.mouth[1], 26, 15);
    if (w > 0.01) {
      const top = R.mouth[1] - 7;
      y = top + (y - top) * (1 + 0.85 * p.mouth * w);
      x = R.mouth[0] + (x - R.mouth[0]) * (1 - 0.22 * p.mouth * w);
    }
  }

  {
    const w = clamp01((580 - y) / 100);
    if (w > 0.001) {
      const a = p.az * 0.15 * w;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = x - R.neck[0];
      const ry = y - R.neck[1];
      x = R.neck[0] + rx * ca - ry * sa + p.ax * 16 * w;
      y = R.neck[1] + rx * sa + ry * ca + p.ay * 10 * w;
    }
  }

  {
    const d = clamp01((R.foot[1] - y) / 1717);
    if (d > 0.001) {
      const a = p.bz * 0.06 * Math.pow(d, 1.4);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = x - R.foot[0];
      const ry = y - R.foot[1];
      x = R.foot[0] + rx * ca - ry * sa + p.bx * 22 * Math.pow(d, 1.7);
      y = R.foot[1] + rx * sa + ry * ca;
    }
  }

  if (p.squash !== 1) {
    const s = p.squash;
    x = R.foot[0] + (x - R.foot[0]) / Math.sqrt(s);
    y = R.foot[1] - (R.foot[1] - y) * s;
  }

  if (p.lift > 0) y -= p.lift * 46;

  _out[0] = x;
  _out[1] = y;
  return _out;
}

let enabled = false;
let mirrored = false;
let session = 0;
let host: HTMLDivElement | null = null;
let canvas: HTMLCanvasElement | null = null;
let shadowEl: HTMLDivElement | null = null;
let bubbleEl: HTMLDivElement | null = null;
let bubbleTextEl: HTMLSpanElement | null = null;

let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
let isGL2 = false;
let prog: WebGLProgram | null = null;
let locPos = -1;
let locUv = -1;
let locRes: WebGLUniformLocation | null = null;
let locOff: WebGLUniformLocation | null = null;
let locScale: WebGLUniformLocation | null = null;
let locAlpha: WebGLUniformLocation | null = null;
let locTex: WebGLUniformLocation | null = null;
let locEye: WebGLUniformLocation | null = null;
let locArm: WebGLUniformLocation | null = null;
let locSup: WebGLUniformLocation | null = null;
let locPhase: WebGLUniformLocation | null = null;
let locEyeRect: WebGLUniformLocation | null = null;
let locArmRect: WebGLUniformLocation | null = null;
let locLid: WebGLUniformLocation | null = null;
let locWave: WebGLUniformLocation | null = null;
let posBuf: WebGLBuffer | null = null;
let uvBuf: WebGLBuffer | null = null;
let idxBuf: WebGLBuffer | null = null;
let texReady = false;

let P: MascotParams = { ...DEFAULT_PARAMS };
let T: MascotParams = { ...DEFAULT_PARAMS };

let follow = true;
let hasMouse = false;
let mx = 0.5;
let my = 0.5;
let hairLag = 0;

let blinkWait = 1.6;
let blinkPhase = 0;
let blinkT = 0;
let waveStart = -1;
let talkEnd = 0;
let talkAmp = 0;
let jumpStart = -1;
const jumpDur = 0.62;

let typeTarget = "";
let typeShown = 0;
let typeAcc = 0;
let bubbleHoldUntil = 0;
let bubbleVisible = false;
let bubbleW = 190;

let scale = 1;
let offX = 0;
let offY = 0;
let cssW = 1;
let cssH = 1;
let hostLeft = 0;
let lastT = 0;
let frameId = 0;
let listenersRegistered = false;

let pageContext: PageContext | null = null;
let visits = 0;
let lastPath = "";
let pathWatchId = 0;
let popStateHandler: (() => void) | null = null;
let greetingTimer = 0;
let readmeTimer = 0;
let readmeChecked = false;

let lastActivity = 0;
let sleeping = false;
let sleepMurmurAt = 0;
let idleTalked = false;
let lineCooldownUntil = 0;

let lastScrollY = 0;
let lastScrollAt = 0;
let scrollBurstUntil = 0;

let lastClickAt = 0;
let petStart = -1;

const IDLE_SLEEP = 30;
const IDLE_TALK = 16;
const VISIT_KEY = "mascot_visit_count";

export function applyMascot(position: string = "left"): void {
  if (window.location.hostname !== "github.com") {
    removeMascot();
    return;
  }

  const nextMirrored = position === "right";

  if (enabled) {
    if (nextMirrored !== mirrored) {
      mirrored = nextMirrored;
      host?.classList.toggle("gh-mascot-mirrored", mirrored);
      if (texReady) resize();
    }
    ensureMounted(true);
    return;
  }

  enabled = true;
  resetState();
  mirrored = nextMirrored;
  const token = ++session;
  mount(token);
  registerListeners();
}

export function removeMascot(): void {
  enabled = false;
  session += 1;

  if (frameId) {
    window.cancelAnimationFrame(frameId);
    frameId = 0;
  }

  unregisterListeners();
  stopPathWatch();
  clearTimers();

  for (const element of document.querySelectorAll(`#${HOST_ID}`)) {
    element.remove();
  }
  host = null;
  canvas = null;
  shadowEl = null;
  bubbleEl = null;
  bubbleTextEl = null;

  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  gl = null;
  prog = null;
  posBuf = null;
  uvBuf = null;
  idxBuf = null;
  texReady = false;

  document.getElementById(STYLE_ID)?.remove();
}

function resetState(): void {
  P = { ...DEFAULT_PARAMS };
  T = { ...DEFAULT_PARAMS };
  follow = true;
  hasMouse = false;
  mx = 0.5;
  my = 0.5;
  hairLag = 0;
  blinkWait = 1.6;
  blinkPhase = 0;
  blinkT = 0;
  waveStart = -1;
  talkEnd = 0;
  talkAmp = 0;
  jumpStart = -1;
  typeTarget = "";
  typeShown = 0;
  typeAcc = 0;
  bubbleHoldUntil = 0;
  bubbleVisible = false;
  bubbleW = 190;
  scale = 1;
  offX = 0;
  offY = 0;
  cssW = 1;
  cssH = 1;
  hostLeft = 0;
  mirrored = false;
  lastT = 0;
  frameId = 0;
  texReady = false;

  pageContext = null;
  visits = 0;
  lastPath = "";
  readmeChecked = false;
  lastActivity = performance.now() / 1000;
  sleeping = false;
  sleepMurmurAt = 0;
  idleTalked = false;
  lineCooldownUntil = 0;
  lastScrollY = window.scrollY;
  lastScrollAt = 0;
  scrollBurstUntil = 0;
  lastClickAt = 0;
  petStart = -1;
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const styleElement = document.createElement("style");
  styleElement.id = STYLE_ID;
  styleElement.textContent = style;
  (document.head ?? document.documentElement).appendChild(styleElement);
}

function mount(token: number): void {
  if (token !== session || !enabled) return;
  if (host) return;

  if (!document.body) {
    document.addEventListener("DOMContentLoaded", () => mount(token), { once: true });
    return;
  }

  injectStyle();

  const container = document.createElement("div");
  container.id = HOST_ID;
  container.classList.toggle("gh-mascot-mirrored", mirrored);

  const shadow = document.createElement("div");
  shadow.className = "gh-mascot-shadow";

  const canvasElement = document.createElement("canvas");
  canvasElement.className = "gh-mascot-canvas";

  const bubble = document.createElement("div");
  bubble.className = "gh-mascot-bubble hide";
  const bubbleText = document.createElement("span");
  bubble.append(bubbleText);

  container.append(shadow, canvasElement, bubble);
  document.body.appendChild(container);

  host = container;
  shadowEl = shadow;
  canvas = canvasElement;
  bubbleEl = bubble;
  bubbleTextEl = bubbleText;

  void setup(token);
}

async function setup(token: number): Promise<void> {
  if (token !== session || !enabled || !canvas) return;

  let images: TexImageSource[];
  try {
    images = await Promise.all([
      loadTexture(`${TEXTURE_DIR}/base.png`),
      loadTexture(`${TEXTURE_DIR}/eye.png`),
      loadTexture(`${TEXTURE_DIR}/arm.png`),
      loadTexture(`${TEXTURE_DIR}/sup.png`),
      loadTexture(`${TEXTURE_DIR}/phase.png`),
    ]);
  } catch (error) {
    console.warn("[GitHub Helper] 看板娘纹理载入失败", error);
    removeMascot();
    return;
  }

  if (token !== session || !enabled || !canvas) return;

  try {
    if (!initGL()) throw new Error("WebGL 不可用");
    const [base, eye, arm, sup, phase] = images;
    makeTex(base, 0);
    makeTex(eye, 1);
    makeTex(arm, 2);
    makeTex(sup, 3);
    makeTex(phase, 4);
    texReady = true;
    resize();
    canvas.classList.add("ready");
    lastT = 0;
    frameId = window.requestAnimationFrame(frame);
    startPathWatch(token);
    void startSession(token);
  } catch (error) {
    console.warn("[GitHub Helper] 看板娘初始化失败", error);
    removeMascot();
  }
}

async function loadTexture(path: string): Promise<TexImageSource> {
  const url = safeRuntimeGetURL(path);
  if (!url) throw new Error("扩展上下文已失效");
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  return createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
}

function compile(type: number, src: string): WebGLShader {
  if (!gl) throw new Error("WebGL 不可用");
  const shader = gl.createShader(type);
  if (!shader) throw new Error("无法创建着色器");
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "着色器编译失败");
  }
  return shader;
}

function initGL(): boolean {
  if (!canvas) return false;

  const options: WebGLContextAttributes = {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
  };

  const context2 = canvas.getContext("webgl2", options);
  if (context2) {
    gl = context2;
    isGL2 = true;
  } else {
    gl = canvas.getContext("webgl", options);
    isGL2 = false;
  }
  if (!gl) return false;

  prog = gl.createProgram();
  if (!prog) throw new Error("无法创建着色器程序");
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) ?? "着色器链接失败");
  }
  gl.useProgram(prog);

  locPos = gl.getAttribLocation(prog, "a_pos");
  locUv = gl.getAttribLocation(prog, "a_uv");
  locRes = gl.getUniformLocation(prog, "u_res");
  locOff = gl.getUniformLocation(prog, "u_off");
  locScale = gl.getUniformLocation(prog, "u_scale");
  locAlpha = gl.getUniformLocation(prog, "u_alpha");
  locTex = gl.getUniformLocation(prog, "u_tex");
  locEye = gl.getUniformLocation(prog, "u_eye");
  locArm = gl.getUniformLocation(prog, "u_arm");
  locSup = gl.getUniformLocation(prog, "u_sup");
  locPhase = gl.getUniformLocation(prog, "u_phase");
  locEyeRect = gl.getUniformLocation(prog, "u_eyeRect");
  locArmRect = gl.getUniformLocation(prog, "u_armRect");
  locLid = gl.getUniformLocation(prog, "u_lid");
  locWave = gl.getUniformLocation(prog, "u_wave");

  gl.uniform1i(locTex, 0);
  gl.uniform1i(locEye, 1);
  gl.uniform1i(locArm, 2);
  gl.uniform1i(locSup, 3);
  gl.uniform1i(locPhase, 4);
  gl.uniform4f(
    locEyeRect,
    EYE_RECT[0] / RIG.W,
    EYE_RECT[1] / RIG.H,
    (EYE_RECT[2] - EYE_RECT[0]) / RIG.W,
    (EYE_RECT[3] - EYE_RECT[1]) / RIG.H
  );
  gl.uniform4f(
    locArmRect,
    ARM_RECT[0] / RIG.W,
    ARM_RECT[1] / RIG.H,
    (ARM_RECT[2] - ARM_RECT[0]) / RIG.W,
    (ARM_RECT[3] - ARM_RECT[1]) / RIG.H
  );

  posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dynPos, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(locPos);
  gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

  uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, uvArr, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(locUv);
  gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 0, 0);

  idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  return true;
}

function makeTex(image: TexImageSource, unit: number): void {
  if (!gl) return;
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (isGL2) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}

function resize(): void {
  if (!gl || !canvas) return;

  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width <= 0 || height <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cssW = width;
  cssH = height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);

  scale = Math.min((cssH * 0.88) / RIG.H, cssW / 1048);
  offX = cssW * 0.5 - ANCHOR_X * scale;
  offY = cssH * 0.91 - RIG.H * scale;
  hostLeft = host?.getBoundingClientRect().left ?? 0;

  if (shadowEl) {
    const shadowX = offX + RIG.cx * scale;
    shadowEl.style.left = `${mirrored ? cssW - shadowX : shadowX}px`;
    shadowEl.style.bottom = `${cssH - (offY + RIG.H * scale)}px`;
    shadowEl.style.width = `${Math.round(330 * scale)}px`;
    shadowEl.style.height = `${Math.round(56 * scale)}px`;
  }
}

function frame(ms: number): void {
  if (!enabled || !gl || !canvas) return;

  const now = ms / 1000;
  const dt = Math.min(0.05, lastT ? now - lastT : 0.016);
  lastT = now;

  updateBehavior(now);
  updateParams(dt, now);

  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const k = (j * COLS + i) * 2;
      const r = deform(basePos[k], basePos[k + 1], P, now);
      dynPos[k] = r[0];
      dynPos[k + 1] = r[1];
    }
  }

  if (texReady) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniform2f(locRes, cssW, cssH);
    gl.uniform2f(locOff, offX, offY);
    gl.uniform1f(locScale, scale);
    gl.uniform1f(locAlpha, 1);
    gl.uniform1f(locWave, P.wave);
    gl.uniform1f(locLid, P.lid);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, dynPos);

    gl.drawElements(gl.TRIANGLES, idxArr.length, gl.UNSIGNED_SHORT, 0);
  }

  updateBubblePosition();
  updateShadow();
  updateTyping(dt, now);

  frameId = window.requestAnimationFrame(frame);
}

function updateParams(dt: number, now: number): void {
  T.breath = sleeping
    ? 0.5 + 0.5 * Math.sin(now * 0.42)
    : 0.5 + 0.5 * Math.sin(now * 1.15);
  T.jelly = 0.45 + 0.32 * Math.sin(now * 0.85 + 1.2);

  if (follow && hasMouse) {
    const look = clamp((mx - 0.5) * 2.2, -1, 1);
    const nx = mirrored ? -look : look;
    const ny = clamp((my - 0.5) * 2.0, -1, 1);
    T.ax = nx;
    T.ay = ny * 0.85;
    T.az = nx * 0.55;
    T.bx = nx * 0.5;
    T.bz = -nx * 0.42;
  } else {
    T.ax = Math.sin(now * 0.42) * 0.1;
    T.ay = Math.sin(now * 0.31 + 2) * 0.06;
    T.az = Math.sin(now * 0.37 + 1) * 0.12;
    T.bx = 0;
    T.bz = Math.sin(now * 0.55) * 0.16;
  }

  hairLag += (P.ax - hairLag) * (1 - Math.exp(-3.2 * dt));
  T.hair = clamp((P.ax - hairLag) * 9, -1.2, 1.2) + 0.16 * Math.sin(now * 0.75);

  if (sleeping) {
    blinkPhase = 0;
    blinkT = 0;
    blinkWait = 1.6;
    T.lid = 1;
  } else if (blinkPhase === 0) {
    blinkWait -= dt;
    T.lid = 0;
    if (blinkWait <= 0) {
      blinkPhase = 1;
      blinkT = 0;
    }
  } else {
    blinkT += dt;
    const c = 0.075;
    const h = 0.05;
    const o = 0.135;
    let v: number;
    if (blinkT < c) v = blinkT / c;
    else if (blinkT < c + h) v = 1;
    else if (blinkT < c + h + o) v = 1 - (blinkT - c - h) / o;
    else {
      v = 0;
      blinkPhase = 0;
      blinkWait = 2.2 + Math.random() * 4.6;
      if (Math.random() < 0.2) blinkWait = 0.2;
    }
    T.lid = v;
  }

  if (now < talkEnd && talkAmp > 0.02) {
    const env = Math.min(1, (talkEnd - now) * 3);
    T.mouth = (0.3 + 0.55 * Math.abs(Math.sin(now * 13.5))) * env * talkAmp;
  } else {
    T.mouth = 0;
  }

  if (waveStart >= 0) {
    const t = now - waveStart;
    if (t < W_SWING) {
      T.wave = easeInOut(t / W_SWING);
      T.waggle = 0;
    } else if (t < W_SWING + W_HOLD) {
      T.wave = 1;
      const u = (t - W_SWING) / W_HOLD;
      const env = Math.min(1, u * 8) * Math.min(1, (1 - u) * 8);
      T.waggle = Math.sin((t - W_SWING) * Math.PI * 2 * 2.2) * env;
    } else if (t < W_SWING + W_HOLD + W_BACK) {
      const u = (t - W_SWING - W_HOLD) / W_BACK;
      T.wave = 1 - easeInOut(u);
      T.waggle = 0;
    } else {
      T.wave = 0;
      T.waggle = 0;
      waveStart = -1;
    }
  } else {
    T.wave = 0;
    T.waggle = 0;
  }

  if (jumpStart >= 0) {
    const k = (now - jumpStart) / jumpDur;
    if (k >= 1) {
      jumpStart = -1;
      T.lift = 0;
      T.squash = 1;
    } else {
      T.lift = Math.sin(k * Math.PI) * 0.9;
      T.squash =
        1 - 0.11 * Math.sin(k * Math.PI) + 0.06 * Math.sin(k * Math.PI * 3) * (1 - k);
    }
  }

  if (petStart >= 0) {
    const k = now - petStart;
    if (k >= 0.5) {
      petStart = -1;
      T.squash = 1;
    } else {
      T.squash = 1 - 0.07 * Math.sin((k / 0.5) * Math.PI);
      T.hair += Math.sin(k * 26) * 0.35;
    }
  }

  for (const key of Object.keys(T) as Array<keyof MascotParams>) {
    if (key === "lid") {
      P.lid = T.lid;
      continue;
    }
    const rate = RATE[key] || 8;
    P[key] += (T[key] - P[key]) * (1 - Math.exp(-rate * dt));
  }
}

function updateBubblePosition(): void {
  if (!bubbleEl) return;
  const head = deform(540, 108, P, 0);
  const headX = head[0] * scale + offX;
  const sx = mirrored ? cssW - headX : headX;
  const sy = head[1] * scale + offY;
  const ty = sy - 8;

  const half = bubbleW * 0.5;
  const minX = half + 6 - hostLeft;
  const maxX = window.innerWidth - half - 6 - hostLeft;
  const bx = maxX > minX ? Math.min(Math.max(sx, minX), maxX) : sx;

  bubbleEl.style.transform = `translate(${bx}px, ${ty}px) translate(-50%, -100%)`;

  const arrowX = half + (sx - bx);
  bubbleEl.style.setProperty(
    "--gh-arrow-x",
    `${Math.min(Math.max(arrowX, 14), bubbleW - 14)}px`
  );
}

function updateShadow(): void {
  if (!shadowEl) return;
  const k = 1 - P.lift * 0.35;
  shadowEl.style.transform = `translate(-50%, 0) scale(${k}, ${k})`;
  shadowEl.style.opacity = String(0.85 - P.lift * 0.45);
}

function updateTyping(dt: number, now: number): void {
  if (!bubbleTextEl) return;

  if (typeShown < typeTarget.length) {
    typeAcc += dt;
    const step = Math.floor(typeAcc * TYPE_SPEED);
    if (step > typeShown) {
      typeShown = Math.min(typeTarget.length, step);
      bubbleTextEl.textContent = typeTarget.slice(0, typeShown);
      talkEnd = now + 0.12;
      talkAmp = 0.85;
    }
    if (typeShown >= typeTarget.length) bubbleTextEl.textContent = typeTarget;
  } else if (bubbleVisible && now > bubbleHoldUntil) {
    bubbleVisible = false;
    bubbleEl?.classList.add("hide");
  }
}

function hitCharacter(clientX: number, clientY: number): boolean {
  if (!canvas) return false;
  const rect = canvas.getBoundingClientRect();
  let x = clientX - rect.left;
  const y = clientY - rect.top;
  if (mirrored) x = rect.width - x;
  const bx0 = 291 * scale + offX;
  const bx1 = 1130 * scale + offX;
  const by0 = 99 * scale + offY;
  const by1 = 1717 * scale + offY;
  return x > bx0 && x < bx1 && y > by0 && y < by1;
}

function clickZone(clientY: number): "head" | "body" {
  if (!canvas) return "body";
  const rect = canvas.getBoundingClientRect();
  const y = clientY - rect.top;
  return y < 540 * scale + offY ? "head" : "body";
}

function react(now: number, zone: "head" | "body"): void {
  if (zone === "body") {
    jumpStart = now;
    waveStart = now;
  } else {
    petStart = now;
  }
  if (canSpeak()) showBubble(clickLine(pageContext, zone), 2400);
  talkAmp = 1;
}

function petReact(now: number): void {
  jumpStart = now;
  petStart = now;
  if (canSpeak()) showBubble("❤️", 1400);
}

function pickLine(): string {
  let text = LINES[(Math.random() * LINES.length) | 0];
  if (text === typeTarget) text = LINES[(Math.random() * LINES.length) | 0];
  return text;
}

function canSpeak(): boolean {
  return performance.now() / 1000 >= lineCooldownUntil;
}

function markSpoke(seconds = 6): void {
  lineCooldownUntil = performance.now() / 1000 + seconds;
}

function showBubble(text: string, hold: number, instant = false): void {
  if (!text) return;
  const now = performance.now() / 1000;
  typeTarget = text;
  typeShown = instant ? text.length : 0;
  typeAcc = 0;
  bubbleVisible = true;
  bubbleEl?.classList.remove("hide");
  if (bubbleTextEl) {
    bubbleTextEl.textContent = text;
    bubbleW = bubbleEl?.offsetWidth ?? bubbleW;
    if (!instant) bubbleTextEl.innerHTML = '<span class="gh-mascot-caret"></span>';
  }
  bubbleHoldUntil =
    hold === Infinity
      ? Number.MAX_SAFE_INTEGER
      : now + hold / 1000 + text.length / TYPE_SPEED;
  markSpoke();
}

function markActivity(): void {
  if (!enabled) return;
  const now = performance.now() / 1000;
  lastActivity = now;
  idleTalked = false;
  if (sleeping) wakeUp(now);
}

function wakeUp(now: number): void {
  sleeping = false;
  bubbleVisible = false;
  bubbleHoldUntil = now;
  bubbleEl?.classList.add("hide");
  if (canSpeak()) showBubble("啊，我没睡！", 1600);
}

function enterSleep(now: number): void {
  sleeping = true;
  sleepMurmurAt = now + 18;
  showBubble(sleepLine(), Infinity, true);
}

function updateBehavior(now: number): void {
  const idle = now - lastActivity;

  if (!sleeping && idle >= IDLE_SLEEP) {
    enterSleep(now);
    return;
  }

  if (sleeping) {
    if (now >= sleepMurmurAt) {
      sleepMurmurAt = now + 20;
      showBubble(sleepLine(), Infinity, true);
    }
    return;
  }

  if (!idleTalked && idle >= IDLE_TALK && canSpeak()) {
    idleTalked = true;
    showBubble(Math.random() < 0.5 ? idleLine() : pickLine(), 2600);
  }
}

async function bumpVisits(): Promise<number> {
  if (!isExtensionContextAlive()) return 0;
  try {
    const stored = await chrome.storage.local.get(VISIT_KEY);
    const current = stored[VISIT_KEY];
    const next = typeof current === "number" ? current + 1 : 1;
    await chrome.storage.local.set({ [VISIT_KEY]: next });
    return next;
  } catch {
    return 0;
  }
}

async function startSession(token: number): Promise<void> {
  pageContext = detectPageContext();
  visits = await bumpVisits();
  if (token !== session || !enabled) return;

  const line =
    visits > 0 && visits % 10 === 0 ? visitLine(visits) : greetingLine(pageContext);
  greetingTimer = window.setTimeout(() => {
    greetingTimer = 0;
    if (token !== session || !enabled) return;
    showBubble(line, 3200);
  }, 1200);

  readmeTimer = window.setTimeout(() => {
    readmeTimer = 0;
    checkLongReadme(token);
  }, 2600);
}

function checkLongReadme(token: number): void {
  if (token !== session || !enabled || readmeChecked) return;
  readmeChecked = true;
  const kind = pageContext?.kind;
  if (kind !== "repo" && kind !== "code") return;
  const readme =
    document.querySelector("article.markdown-body") ?? document.querySelector(".readme");
  if (!readme) return;
  if (readme.getBoundingClientRect().height < 2600) return;
  if (!canSpeak()) return;
  showBubble(longReadmeLine(), 2400);
}

function currentPath(): string {
  return window.location.pathname + window.location.search;
}

function startPathWatch(token: number): void {
  stopPathWatch();
  lastPath = currentPath();
  const check = (): void => {
    if (!enabled || token !== session) return;
    ensureMounted();
    const next = currentPath();
    if (next === lastPath) return;
    lastPath = next;
    onPageChange();
  };
  popStateHandler = check;
  window.addEventListener("popstate", check);
  pathWatchId = window.setInterval(check, 600);
}

function stopPathWatch(): void {
  if (pathWatchId) {
    window.clearInterval(pathWatchId);
    pathWatchId = 0;
  }
  if (popStateHandler) {
    window.removeEventListener("popstate", popStateHandler);
    popStateHandler = null;
  }
}

function ensureMounted(remeasure = false): void {
  if (!enabled || !host) return;

  injectStyle();

  for (const element of document.querySelectorAll(`#${HOST_ID}`)) {
    if (element !== host) element.remove();
  }

  let reattached = false;
  if (!host.isConnected) {
    if (!document.body) return;
    document.body.appendChild(host);
    reattached = true;
  }

  if (texReady && (reattached || remeasure)) resize();
}

function onBeforeRender(event: Event): void {
  if (!enabled || !host) return;
  const newBody = (event as CustomEvent<{ newBody?: Element | null }>).detail?.newBody;
  if (!newBody) return;

  for (const element of newBody.querySelectorAll(`#${HOST_ID}`)) {
    if (element !== host) element.remove();
  }

  if (host.parentNode !== newBody) newBody.appendChild(host);
}

function onNavigationSettled(): void {
  ensureMounted(true);
}

function clearTimers(): void {
  if (greetingTimer) {
    window.clearTimeout(greetingTimer);
    greetingTimer = 0;
  }
  if (readmeTimer) {
    window.clearTimeout(readmeTimer);
    readmeTimer = 0;
  }
}

function onPageChange(): void {
  pageContext = detectPageContext();
  readmeChecked = false;
  const now = performance.now() / 1000;
  jumpStart = now;
  if (canSpeak()) {
    const line = pageLine(pageContext) ?? timeLine(pageContext);
    if (line) showBubble(line, 2400);
  }
  readmeTimer = window.setTimeout(() => {
    readmeTimer = 0;
    checkLongReadme(session);
  }, 2400);
}

function onPointerMove(event: PointerEvent): void {
  if (!enabled) return;
  hasMouse = true;
  mx = event.clientX / window.innerWidth;
  my = event.clientY / window.innerHeight;
  markActivity();
}

function onPointerDown(event: PointerEvent): void {
  if (!enabled) return;
  if (!hitCharacter(event.clientX, event.clientY)) return;
  markActivity();
  const now = performance.now() / 1000;
  if (now - lastClickAt < 0.4) {
    lastClickAt = 0;
    petReact(now);
    return;
  }
  lastClickAt = now;
  react(now, clickZone(event.clientY));
}

function onMouseLeave(): void {
  hasMouse = false;
}

function onScroll(): void {
  if (!enabled) return;
  markActivity();
  const now = performance.now() / 1000;
  const y = window.scrollY;
  const delta = Math.abs(y - lastScrollY);
  const elapsed = now - lastScrollAt;
  lastScrollY = y;
  lastScrollAt = now;
  if (elapsed <= 0 || elapsed > 0.5) return;
  const speed = delta / elapsed;
  if (speed > 2600 && now >= scrollBurstUntil && canSpeak()) {
    scrollBurstUntil = now + 8;
    showBubble(scrollFastLine(), 1800);
  }
}

function onUserActivity(): void {
  markActivity();
}

function onResize(): void {
  if (!texReady) return;
  resize();
}

function registerListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("resize", onResize);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("keydown", onUserActivity, { passive: true });
  window.addEventListener("wheel", onUserActivity, { passive: true });
  document.addEventListener("pointerdown", onPointerDown, true);
  document.documentElement.addEventListener("mouseleave", onMouseLeave);
  document.addEventListener("turbo:before-render", onBeforeRender, true);
  document.addEventListener("turbo:render", onNavigationSettled);
  document.addEventListener("turbo:load", onNavigationSettled);
}

function unregisterListeners(): void {
  if (!listenersRegistered) return;
  listenersRegistered = false;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("resize", onResize);
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("keydown", onUserActivity);
  window.removeEventListener("wheel", onUserActivity);
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.documentElement.removeEventListener("mouseleave", onMouseLeave);
  document.removeEventListener("turbo:before-render", onBeforeRender, true);
  document.removeEventListener("turbo:render", onNavigationSettled);
  document.removeEventListener("turbo:load", onNavigationSettled);
}
