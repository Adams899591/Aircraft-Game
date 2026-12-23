import { ROADS, LOT, RUNWAY, SITES, TERMINAL, XC, XC2, DEST, isWater } from './layout.js';
import { clamp } from './math.js';

// All on-screen UI is plain DOM so the same code runs in the Next.js app and in the single-file preview.

export const HUD_CSS = `
.sw-root{position:absolute;inset:0;pointer-events:none;font-family:Inter,"SF Pro Text",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#eaf2ff;-webkit-user-select:none;user-select:none;overflow:hidden}
.sw-root *{box-sizing:border-box}
.sw-panel{background:linear-gradient(180deg,rgba(18,32,58,.62),rgba(8,16,32,.62));border:1px solid rgba(160,200,255,.18);border-radius:14px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 8px 30px rgba(0,0,0,.28)}
.sw-btn{pointer-events:auto;cursor:pointer;border:0;color:inherit;font:inherit}
.sw-controls{position:absolute;left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));width:236px;padding:12px 14px}
.sw-controls h4{margin:0 0 8px;font-size:12px;letter-spacing:.14em;font-weight:700;color:#cfe3ff;display:flex;align-items:center;gap:8px}
.sw-row{display:flex;gap:10px;font-size:12.5px;line-height:1.75;color:#d7e6fb}
.sw-row b{min-width:78px;font-weight:600;color:#fff;font-variant-numeric:tabular-nums}
.sw-row i{font-style:normal;color:#9db6d8;margin-right:2px}
.sw-controls.hide{display:none}
.sw-icons{position:absolute;left:max(14px,env(safe-area-inset-left));top:210px;display:flex;flex-direction:column;gap:12px}
.sw-ic{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:rgba(10,20,40,.7);border:1px solid rgba(160,200,255,.28);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.sw-ic:active{transform:scale(.94)}
.sw-ic svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.sw-status{position:absolute;right:max(14px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));display:flex;align-items:center;gap:6px;padding:8px 10px}
.sw-cell{display:flex;align-items:center;gap:10px;padding:2px 16px;border-left:1px solid rgba(160,200,255,.16)}
.sw-cell:first-child{border-left:0;padding-left:8px}
.sw-cell svg{width:30px;height:30px;stroke:#bcd6ff;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sw-cell small{display:block;font-size:10.5px;letter-spacing:.12em;color:#9db6d8;font-weight:600}
.sw-cell strong{display:block;font-size:19px;line-height:1.1;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.sw-cell strong em{font-style:normal;font-size:13px;font-weight:600;color:#cfe0f7;margin-left:3px}
.sw-map{position:absolute;right:max(14px,env(safe-area-inset-right));top:86px;width:234px;padding:10px 12px 12px}
.sw-map h4{margin:0 0 8px;font-size:14px;font-weight:700}
.sw-map canvas{display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(160,200,255,.18);pointer-events:auto;cursor:zoom-in}
.sw-legend{margin-top:8px;display:grid;gap:5px;font-size:12px;color:#dbe8fb}
.sw-legend div{display:flex;align-items:center;gap:8px}
.sw-dot{width:12px;height:12px;border-radius:50%;border:3px solid #3b9bff;background:#0a1a33}
.sw-pin{width:12px;height:14px;background:#ff3b3b;border-radius:50% 50% 50% 0;transform:rotate(-45deg) scale(.8)}
.sw-dash{width:14px;height:4px;border-radius:2px;background:#33a7ff}
.sw-objective{position:absolute;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);padding:9px 18px;text-align:center;max-width:min(46vw,460px)}
.sw-objective small{display:block;font-size:10px;letter-spacing:.16em;color:#7fb8ff;font-weight:700}
.sw-objective b{display:block;font-size:15px;margin-top:2px}
.sw-objective span{display:block;font-size:12px;color:#b9cde8;margin-top:2px;font-variant-numeric:tabular-nums}
.sw-warn{position:absolute;left:50%;top:104px;transform:translateX(-50%);padding:6px 16px;border-radius:999px;background:rgba(220,40,40,.88);font-weight:800;letter-spacing:.14em;font-size:13px;display:none}
.sw-warn.on{display:block;animation:swblink .7s steps(2,start) infinite}
@keyframes swblink{50%{opacity:.45}}
.sw-view{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);padding:7px 16px;font-size:13px;font-weight:600;display:flex;gap:8px;align-items:center}
.sw-view svg{width:17px;height:17px;stroke:#fff;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.sw-thr{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(90px,calc(env(safe-area-inset-bottom) + 90px));width:62px;padding:10px 10px 12px;display:none;text-align:center;pointer-events:auto;touch-action:none}
.sw-thr.on{display:block}
.sw-thr small{font-size:10px;letter-spacing:.12em;color:#b9cde8;font-weight:700}
.sw-thr strong{display:block;font-size:15px;margin:2px 0 8px;font-variant-numeric:tabular-nums}
.sw-thr .bar{position:relative;height:150px;width:16px;margin:0 auto;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden;border:1px solid rgba(160,200,255,.25)}
.sw-thr .fill{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(0deg,#22c55e,#a3e635);border-radius:9px}
.sw-prompt{position:absolute;left:0;top:0;display:none;transform:translate(-50%,-100%);text-align:center;pointer-events:auto;cursor:pointer}
.sw-prompt.on{display:block}
.sw-prompt .pill{display:inline-flex;align-items:center;gap:10px;padding:7px 16px 7px 8px;border-radius:12px;background:rgba(6,18,40,.82);border:2px solid #4cc2ff;box-shadow:0 0 18px rgba(76,194,255,.55);font-weight:700;font-size:16px;white-space:nowrap}
.sw-prompt .key{display:grid;place-items:center;width:28px;height:28px;border-radius:7px;background:#fff;color:#0a1a33;font-weight:800;font-size:15px}
.sw-prompt .beam{width:2px;height:46px;margin:0 auto;background:linear-gradient(180deg,#4cc2ff,rgba(76,194,255,0));box-shadow:0 0 12px #4cc2ff}
.sw-toast{position:absolute;left:50%;bottom:78px;transform:translate(-50%,10px);padding:9px 18px;font-size:14px;font-weight:600;opacity:0;transition:opacity .25s,transform .25s;white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis}
.sw-toast.on{opacity:1;transform:translate(-50%,0)}
.sw-touch{display:none}
.sw-root.touch .sw-touch{display:block}
.sw-joy{position:absolute;left:max(26px,env(safe-area-inset-left));bottom:max(26px,env(safe-area-inset-bottom));width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,rgba(20,34,60,.55),rgba(10,18,34,.7));border:1px solid rgba(160,200,255,.3);pointer-events:auto;touch-action:none}
.sw-joy .knob{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#4a5f86,#1a2740);border:1px solid rgba(190,220,255,.5);box-shadow:0 4px 14px rgba(0,0,0,.45)}
.sw-joy i{position:absolute;color:rgba(220,235,255,.8);font-style:normal;font-size:13px}
.sw-acts{position:absolute;right:max(20px,env(safe-area-inset-right));bottom:max(22px,env(safe-area-inset-bottom));width:210px;height:170px;pointer-events:none}
.sw-act{position:absolute;pointer-events:auto;touch-action:none;width:62px;height:62px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:17px;background:rgba(14,28,52,.72);border:1.5px solid rgba(160,205,255,.5);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.sw-act small{display:block;font-size:9px;font-weight:700;letter-spacing:.06em;color:#a9c4e8;margin-top:-2px}
.sw-act.p{background:rgba(20,120,220,.55);border-color:#6cc2ff}
.sw-act:active,.sw-act.down{transform:scale(.93);background:rgba(76,160,255,.6)}
.sw-overlay{position:absolute;inset:0;display:none;place-items:center;pointer-events:auto;background:radial-gradient(ellipse at 50% 30%,rgba(18,40,80,.78),rgba(3,8,18,.94));z-index:20}
.sw-overlay.on{display:grid}
.sw-card{width:min(520px,90vw);padding:28px 28px 24px;text-align:left;max-height:92vh;overflow:auto}
.sw-card .brand{font-size:12px;letter-spacing:.3em;color:#6cb6ff;font-weight:700}
.sw-card h1{margin:6px 0 8px;font-size:34px;line-height:1.05;letter-spacing:-.01em}
.sw-card p{margin:0 0 14px;color:#bcd0ec;font-size:14.5px;line-height:1.55}
.sw-card ul{margin:0 0 18px;padding:0;list-style:none;display:grid;gap:7px;font-size:13.5px;color:#dbe8fb}
.sw-card li{display:flex;gap:10px}
.sw-card li b{color:#6cc2ff;min-width:20px}
.sw-go{display:inline-block;padding:13px 28px;border-radius:12px;background:linear-gradient(180deg,#3aa0ff,#1c6fe0);font-weight:800;font-size:16px;color:#fff;box-shadow:0 8px 24px rgba(28,111,224,.45)}
.sw-go.alt{background:rgba(255,255,255,.1);box-shadow:none;margin-left:8px;font-weight:600}
.sw-go[disabled]{opacity:.5;cursor:wait}
.sw-hint{margin-top:14px;font-size:12px;color:#8fa9cc}
.sw-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 18px}
.sw-stats div{padding:10px;border-radius:10px;background:rgba(255,255,255,.06);font-size:11px;color:#9db6d8;letter-spacing:.08em}
.sw-stats strong{display:block;font-size:20px;color:#fff;margin-top:2px;letter-spacing:0}
.sw-bigmap{position:absolute;inset:0;display:none;place-items:center;background:rgba(3,8,18,.82);z-index:15;pointer-events:auto}
.sw-bigmap.on{display:grid}
.sw-bigmap canvas{width:min(94vw,1000px);height:min(78vh,640px);border-radius:14px;border:1px solid rgba(160,200,255,.3)}
.sw-bigmap p{position:absolute;bottom:18px;left:0;right:0;text-align:center;font-size:12px;color:#9db6d8;margin:0}
.sw-set{position:absolute;left:max(70px,env(safe-area-inset-left));top:150px;width:260px;padding:14px;display:none;pointer-events:auto;z-index:12}
.sw-set.on{display:block}
.sw-set label{display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:7px 0;gap:10px}
.sw-set input[type=range]{width:110px}
.sw-set .sw-btn{background:rgba(255,255,255,.1);border-radius:8px;padding:6px 12px;font-size:12px;margin-top:6px}
.sw-fade{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .45s;z-index:18}
.sw-fade.on{opacity:1}
.sw-err{position:absolute;left:12px;right:12px;bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(120,10,10,.92);font:12px/1.4 ui-monospace,Menlo,monospace;color:#fff;z-index:99;pointer-events:auto;white-space:pre-wrap;max-height:40vh;overflow:auto;display:none}
.sw-portrait{position:absolute;left:50%;top:60px;transform:translateX(-50%);padding:8px 14px;font-size:12px;display:none}
@media (max-width:900px),(max-height:560px){
 .sw-controls{width:196px;padding:9px 11px}.sw-row{font-size:11px;line-height:1.6}.sw-row b{min-width:64px}
 .sw-icons{top:178px;gap:9px}.sw-ic{width:40px;height:40px}
 .sw-status{padding:5px 6px}.sw-cell{padding:2px 9px;gap:6px}.sw-cell svg{width:22px;height:22px}.sw-cell strong{font-size:14px}.sw-cell small{font-size:9px}
 .sw-map{width:172px;top:62px;padding:8px}.sw-legend{display:none}.sw-map h4{font-size:12px;margin-bottom:5px}
 .sw-objective{padding:6px 12px;top:max(62px,calc(env(safe-area-inset-top) + 56px));max-width:60vw}.sw-objective b{font-size:13px}
 .sw-thr{bottom:max(110px,calc(env(safe-area-inset-bottom) + 110px));width:54px}.sw-thr .bar{height:110px}
 .sw-card{padding:20px}.sw-card h1{font-size:26px}
 .sw-warn{top:98px}
}
@media (max-width:640px){.sw-cell:nth-child(4){display:none}.sw-controls{display:none}.sw-icons{top:max(14px,env(safe-area-inset-top))}.sw-objective{left:62px;transform:none;max-width:38vw;text-align:left}}
@media (orientation:portrait) and (pointer:coarse){.sw-portrait{display:block}.sw-joy{width:128px;height:128px}}
`;

const SVG = {
  plane: '<svg viewBox="0 0 32 32"><path d="M16 3v26M16 12l11 7v2l-11-3-11 3v-2l11-7zM16 25l4 3v1l-4-1-4 1v-1l4-3z"/></svg>',
  alt: '<svg viewBox="0 0 32 32"><path d="M3 26l9-14 5 8 4-6 8 12H3z"/><path d="M13 7h6M16 4v6"/></svg>',
  hdg: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="3"/><path d="M16 2v5M16 25v5M2 16h5M25 16h5"/></svg>',
  sun: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="6" fill="#ffc83a" stroke="#ffc83a"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3" stroke="#ffc83a"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/></svg>',
  pad: '<svg viewBox="0 0 24 24"><path d="M6 8h12a4 4 0 0 1 4 4v3a3 3 0 0 1-5.2 2l-1.6-1.7H8.8L7.2 17A3 3 0 0 1 2 15v-3a4 4 0 0 1 4-4z"/><path d="M7 12h3M8.5 10.5v3"/><circle cx="16" cy="11.5" r=".6"/><circle cx="18" cy="13" r=".6"/></svg>',
  kb: '<svg viewBox="0 0 24 24" style="width:20px;height:20px;stroke:#fff;fill:none;stroke-width:1.6"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',
};

const HELP = {
  walk: [['W A S D', 'Walk'], ['Shift', 'Run'], ['E', 'Interact'], ['F', 'Enter vehicle'], ['R', 'View map'], ['Mouse', 'Look around']],
  car: [['W / S', 'Gas / brake'], ['A / D', 'Steer'], ['Space', 'Handbrake'], ['Shift', 'Boost'], ['H', 'Horn'], ['F', 'Get out'], ['C', 'Camera']],
  bike: [['W / S', 'Throttle / brake'], ['A / D', 'Lean and steer'], ['Space', 'Brake'], ['Shift', 'Boost'], ['F', 'Get off'], ['C', 'Camera']],
  plane: [['W / S', 'Pitch'], ['A / D', 'Roll / steer'], ['Q / E', 'Rudder'], ['Up / Down', 'Throttle'], ['Space', 'Wheel brakes'], ['G', 'Landing gear'], ['C', 'Camera view'], ['T', 'Flight assist'], ['F', 'Exit (parked)']],
};
const VIEW_LABEL = { walk: 'On foot', car: 'Car', bike: 'Motorbike', plane: 'Aircraft' };

export const HUD_SETTINGS_KEY = 'skyworld-settings-v1';

export function createHUD(root, input) {
  const el = document.createElement('div');
  el.className = 'sw-root';
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (coarse) el.classList.add('touch');
  el.innerHTML = `
  <div class="sw-panel sw-controls" id="swc"><h4>${SVG.kb} GAME CONTROLS</h4><div id="swcl"></div></div>
  <div class="sw-icons">
    <button class="sw-btn sw-ic" id="swset" aria-label="Settings">${SVG.gear}</button>
    <button class="sw-btn sw-ic" id="swcam" aria-label="Change camera">${SVG.cam}</button>
    <button class="sw-btn sw-ic" id="swhelp" aria-label="Show controls">${SVG.pad}</button>
  </div>
  <div class="sw-panel sw-set" id="swsp">
    <label>Sound <input type="checkbox" id="swmute" checked></label>
    <label>Flight assist <input type="checkbox" id="swassist" checked></label>
    <label>Invert pitch <input type="checkbox" id="swinv"></label>
    <label>Look speed <input type="range" id="swsens" min="0.4" max="2" step="0.1" value="1"></label>
    <label>Low quality mode <input type="checkbox" id="swlow"></label>
    <div style="font-size:11px;color:#9db6d8">Quality changes apply on reload.</div>
    <button class="sw-btn" id="swfs">Fullscreen</button>
  </div>
  <div class="sw-panel sw-status">
    <div class="sw-cell">${SVG.plane}<div><small>SPD</small><strong id="swspd">0<em>kts</em></strong></div></div>
    <div class="sw-cell">${SVG.alt}<div><small>ALT</small><strong id="swalt">0<em>ft</em></strong></div></div>
    <div class="sw-cell">${SVG.hdg}<div><small>HDG</small><strong id="swhdg">090&deg;</strong></div></div>
    <div class="sw-cell">${SVG.sun}<div><strong id="swtime">17:45</strong><small style="letter-spacing:0;font-weight:500">Clear Skies</small></div></div>
  </div>
  <div class="sw-panel sw-map"><h4 id="swmt">Map</h4><canvas id="swmc" width="420" height="300"></canvas>
    <div class="sw-legend"><div><span class="sw-dot"></span>Your Location</div><div><span class="sw-pin"></span>Destination</div><div><span class="sw-dash"></span>Recommended Route</div></div></div>
  <div class="sw-panel sw-objective" id="swobj"><small>OBJECTIVE</small><b id="swot"></b><span id="swod"></span></div>
  <div class="sw-warn" id="swwarn"></div>
  <div class="sw-panel sw-portrait" id="swport">Rotate your phone for the best view</div>
  <div class="sw-panel sw-view" id="swview">${SVG.plane}<span id="swvl"></span></div>
  <div class="sw-panel sw-thr" id="swthr"><small>THROTTLE</small><strong id="swtv">0%</strong><div class="bar"><div class="fill" id="swtf"></div></div></div>
  <div class="sw-prompt" id="swpr"><div class="pill"><span class="key" id="swpk">E</span><span id="swpl"></span></div><div class="beam"></div></div>
  <div class="sw-panel sw-toast" id="swtoast"></div>
  <div class="sw-touch">
    <div class="sw-joy" id="swjoy"><div class="knob" id="swknob"></div><i style="left:50%;top:6px;transform:translateX(-50%)">&#9650;</i><i style="left:50%;bottom:6px;transform:translateX(-50%)">&#9660;</i><i style="left:8px;top:50%;transform:translateY(-50%)">&#9664;</i><i style="right:8px;top:50%;transform:translateY(-50%)">&#9654;</i></div>
    <div class="sw-acts" id="swacts"></div>
  </div>
  <div class="sw-bigmap" id="swbm"><canvas id="swbc" width="1000" height="640"></canvas><p>Tap anywhere or press R to close</p></div>
  <div class="sw-overlay on" id="swstart"><div class="sw-panel sw-card"><div class="brand">SKYWORLD</div><h1>From the kerb to the clouds</h1>
    <p>Step out at the airport, drive or ride to the aircraft stand, board your SkyWorld airliner, take off and land it at Harbor Isle.</p>
    <ul><li><b>1</b>Walk, drive the car or ride the motorbike</li><li><b>2</b>Open the aircraft door and board</li><li><b>3</b>Taxi, take off, fly 21 km and land</li></ul>
    <button class="sw-btn sw-go" id="swgo" disabled>Loading&hellip;</button>
    <div class="sw-hint" id="swhint"></div></div></div>
  <div class="sw-overlay" id="swend"><div class="sw-panel sw-card" id="swendc"></div></div>
  <div class="sw-fade" id="swfade"></div>
  <div class="sw-err" id="swerr"></div>`;
  root.appendChild(el);
  const $ = (id) => el.querySelector('#' + id);

  const settings = { assist: true, invert: false, sens: 1, muted: false, low: false };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(HUD_SETTINGS_KEY) || '{}'));
  } catch (e) {
    /* storage is optional */
  }
  const listeners = [];
  const save = () => {
    try {
      localStorage.setItem(HUD_SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      /* ignore */
    }
    listeners.forEach((f) => f(settings));
  };
  $('swmute').checked = !settings.muted;
  $('swassist').checked = settings.assist;
  $('swinv').checked = settings.invert;
  $('swsens').value = settings.sens;
  $('swlow').checked = settings.low;
  $('swmute').onchange = (e) => ((settings.muted = !e.target.checked), save());
  $('swassist').onchange = (e) => ((settings.assist = e.target.checked), save());
  $('swinv').onchange = (e) => ((settings.invert = e.target.checked), save());
  $('swsens').oninput = (e) => ((settings.sens = +e.target.value), save());
  $('swlow').onchange = (e) => ((settings.low = e.target.checked), save());
  $('swset').onclick = () => $('swsp').classList.toggle('on');
  $('swhelp').onclick = () => $('swc').classList.toggle('hide');
  $('swfs').onclick = () => {
    try {
      const r = root.requestFullscreen ? root.requestFullscreen() : null;
      if (r && r.catch) r.catch(() => {});
    } catch (e) {
      /* optional */
    }
  };
  if (coarse) $('swc').classList.add('hide');

  // ---- touch controls ----------------------------------------------------------------------------
  const joy = $('swjoy');
  const knob = $('swknob');
  let joyId = null;
  const joyMove = (e) => {
    const r = joy.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) {
      dx /= m;
      dy /= m;
    }
    knob.style.transform = `translate(${dx * 44}px,${dy * 44}px)`;
    input.setStick(Math.abs(dx) < 0.08 ? 0 : dx, Math.abs(dy) < 0.08 ? 0 : -dy);
  };
  joy.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    joy.setPointerCapture(e.pointerId);
    joyMove(e);
  });
  joy.addEventListener('pointermove', (e) => e.pointerId === joyId && joyMove(e));
  const joyEnd = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    knob.style.transform = '';
    input.setStick(0, 0);
  };
  joy.addEventListener('pointerup', joyEnd);
  joy.addEventListener('pointercancel', joyEnd);

  const acts = $('swacts');
  const actDefs = {
    walk: [['E', 'KeyE', 'tap', 'p', 0, 98], ['F', 'KeyF', 'tap', '', 70, 100], ['RUN', 'ShiftLeft', 'hold', '', 0, 20], ['MAP', 'KeyR', 'tap', '', 70, 24]],
    car: [['F', 'KeyF', 'tap', 'p', 0, 98], ['BRAKE', 'Space', 'hold', '', 70, 100], ['BOOST', 'ShiftLeft', 'hold', '', 0, 20], ['HORN', 'KeyH', 'tap', '', 70, 24]],
    bike: [['F', 'KeyF', 'tap', 'p', 0, 98], ['BRAKE', 'Space', 'hold', '', 70, 100], ['BOOST', 'ShiftLeft', 'hold', '', 0, 20], ['CAM', 'KeyC', 'tap', '', 70, 24]],
    plane: [['GEAR', 'KeyG', 'tap', '', 0, 98], ['BRAKE', 'Space', 'hold', '', 70, 100], ['CAM', 'KeyC', 'tap', '', 0, 20], ['EXIT', 'KeyF', 'tap', '', 70, 24]],
  };
  let actMode = '';
  function buildActs(mode) {
    if (actMode === mode) return;
    actMode = mode;
    acts.innerHTML = '';
    (actDefs[mode] || []).forEach(([label, code, kind, cls, x, y]) => {
      const b = document.createElement('div');
      b.className = 'sw-act ' + cls;
      b.style.right = x + 'px';
      b.style.bottom = y + 'px';
      b.style.fontSize = label.length > 2 ? '11px' : '17px';
      b.textContent = label;
      if (kind === 'tap') b.addEventListener('pointerdown', (e) => (e.preventDefault(), input.tap(code)));
      else {
        b.addEventListener('pointerdown', (e) => (b.setPointerCapture(e.pointerId), b.classList.add('down'), input.setVirtual(code, true)));
        const up = () => (b.classList.remove('down'), input.setVirtual(code, false));
        b.addEventListener('pointerup', up);
        b.addEventListener('pointercancel', up);
      }
      acts.appendChild(b);
    });
  }

  // throttle bar doubles as a slider
  const thr = $('swthr');
  const setThr = (e) => {
    const bar = thr.querySelector('.bar').getBoundingClientRect();
    input.setThrottleSlider(clamp(1 - (e.clientY - bar.top) / bar.height, 0, 1));
  };
  let thrId = null;
  thr.addEventListener('pointerdown', (e) => ((thrId = e.pointerId), thr.setPointerCapture(e.pointerId), setThr(e)));
  thr.addEventListener('pointermove', (e) => e.pointerId === thrId && setThr(e));
  thr.addEventListener('pointerup', () => (thrId = null));

  $('swcam').onclick = () => input.tap('KeyC');
  $('swpr').onclick = () => input.tap(promptCode);
  $('swbm').onclick = () => input.tap('KeyR');
  $('swmc').onclick = () => input.tap('KeyR');

  // ---- map -------------------------------------------------------------------------------------------
  const mapC = $('swmc');
  const bigC = $('swbc');

  function drawMap(c, view, data, big) {
    const g = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const sx = (x) => w / 2 + (x - view.cx) / view.s;
    const sz = (z) => h / 2 + (z - view.cz) / view.s;
    g.fillStyle = '#26492f';
    g.fillRect(0, 0, w, h);
    // sea
    const step = big ? 12 : 10;
    g.fillStyle = '#1f5b8a';
    for (let py = 0; py < h; py += step) {
      for (let px = 0; px < w; px += step) {
        const wx = view.cx + (px + step / 2 - w / 2) * view.s;
        const wz = view.cz + (py + step / 2 - h / 2) * view.s;
        if (isWater(wx, wz)) g.fillRect(px, py, step, step);
      }
    }
    const R = (x0, z0, x1, z1, col) => {
      g.fillStyle = col;
      g.fillRect(sx(x0), sz(z0), Math.max(1, (x1 - x0) / view.s), Math.max(1, (z1 - z0) / view.s));
    };
    ROADS.forEach((r) => R(r.x0, r.z0, r.x1, r.z1, '#6b7380'));
    R(LOT.x0, LOT.z0, LOT.x1, LOT.z1, '#4a525e');
    SITES.forEach((s) => {
      R(s.ox - 320, s.oz - 180, s.ox + 760, s.oz - 76, '#59606c');
      R(s.ox - 700, s.oz - 74, s.ox + 400, s.oz - 50, '#707886');
      R(s.ox + XC - 12, s.oz - 62, s.ox + XC + 12, s.oz, '#707886');
      R(s.ox + XC2 - 12, s.oz - 62, s.ox + XC2 + 12, s.oz, '#707886');
      R(s.ox + RUNWAY.x0, s.oz - 23, s.ox + RUNWAY.x1, s.oz + 23, '#9aa3b2');
      if (s.terminal) R(TERMINAL.x0, TERMINAL.z0, TERMINAL.x1, TERMINAL.z1, '#c9d3e2');
    });
    // route
    if (data.route) {
      g.setLineDash([6, 5]);
      g.strokeStyle = '#33a7ff';
      g.lineWidth = big ? 3 : 2.5;
      g.beginPath();
      g.moveTo(sx(data.route.x0), sz(data.route.z0));
      g.lineTo(sx(data.route.x1), sz(data.route.z1));
      g.stroke();
      g.setLineDash([]);
    }
    if (data.target) {
      const tx = clamp(sx(data.target.x), 10, w - 10);
      const tz = clamp(sz(data.target.z), 18, h - 6);
      g.fillStyle = '#ff3b3b';
      g.beginPath();
      g.arc(tx, tz - 8, 7, Math.PI, 0);
      g.lineTo(tx, tz);
      g.closePath();
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(tx, tz - 8, 2.4, 0, 7);
      g.fill();
    }
    if (big) {
      g.fillStyle = '#fff';
      g.font = '600 13px system-ui,sans-serif';
      g.fillText('SkyWorld International', sx(220) - 70, sz(-300));
      g.fillText(DEST.name + ' (' + DEST.code + ')', sx(DEST.x) - 50, sz(DEST.z) + 50);
    }
    // player
    const px = sx(data.x);
    const pz = sz(data.z);
    g.save();
    g.translate(px, pz);
    g.rotate(Math.PI / 2 - data.yaw);
    g.fillStyle = '#3b9bff';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -9);
    g.lineTo(7, 8);
    g.lineTo(0, 4);
    g.lineTo(-7, 8);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    // north marker
    g.fillStyle = '#fff';
    g.font = '700 12px system-ui,sans-serif';
    g.fillText('N', 10, 18);
    g.fillRect(14, 22, 2, 12);
  }

  // ---- public API -----------------------------------------------------------------------------------------
  let promptCode = 'KeyE';
  let curMode = '';
  let toastT = 0;
  let mapOpen = false;
  let lastMapDraw = 0;
  let curLabel = '';
  const api = {
    el,
    settings,
    onSettings: (f) => listeners.push(f),
    setMode(mode, viewText) {
      if (mode !== curMode) {
        curMode = mode;
        $('swcl').innerHTML = HELP[mode].map(([k, t]) => `<div class="sw-row"><b>${k}</b><span>${t}</span></div>`).join('');
        buildActs(mode);
        thr.classList.toggle('on', mode === 'plane');
        $('swmt').textContent = mode === 'plane' ? 'Flight Map' : 'Map';
      }
      const label = viewText || VIEW_LABEL[mode];
      if (label !== curLabel) {
        curLabel = label;
        $('swvl').textContent = label;
      }
    },
    update(d) {
      $('swspd').innerHTML = `${d.spd}<em>${d.spdUnit}</em>`;
      $('swalt').innerHTML = `${d.alt}<em>ft</em>`;
      $('swhdg').innerHTML = `${String(d.hdg).padStart(3, '0')}&deg;`;
      $('swtime').textContent = d.time;
      if (d.mode === 'plane') {
        const t = Math.round(d.throttle * 100);
        $('swtv').textContent = t + '%';
        $('swtf').style.height = t + '%';
      }
      const now = performance.now();
      if (now - lastMapDraw > 120) {
        lastMapDraw = now;
        drawMap(mapC, d.mapView, d.map, false);
        if (mapOpen) drawMap(bigC, d.bigView, d.map, true);
      }
    },
    setObjective(title, detail) {
      $('swot').textContent = title;
      $('swod').textContent = detail || '';
      $('swod').style.display = detail ? 'block' : 'none';
    },
    setPrompt(p, sxy) {
      const pr = $('swpr');
      if (!p || !sxy) {
        pr.classList.remove('on');
        return;
      }
      pr.classList.add('on');
      promptCode = p.code;
      $('swpk').textContent = p.key;
      $('swpl').textContent = p.label;
      pr.style.left = sxy.x + 'px';
      pr.style.top = sxy.y + 'px';
    },
    toast(msg, ms = 2600) {
      const t = $('swtoast');
      t.textContent = msg;
      t.classList.add('on');
      clearTimeout(toastT);
      toastT = setTimeout(() => t.classList.remove('on'), ms);
    },
    warn(text) {
      const w = $('swwarn');
      if (text) {
        w.textContent = text;
        w.classList.add('on');
      } else w.classList.remove('on');
    },
    toggleBigMap() {
      mapOpen = !mapOpen;
      $('swbm').classList.toggle('on', mapOpen);
      return mapOpen;
    },
    isMapOpen: () => mapOpen,
    fade(on) {
      $('swfade').classList.toggle('on', on);
    },
    ready(onStart, hint) {
      const b = $('swgo');
      b.disabled = false;
      b.textContent = 'Start journey';
      $('swhint').textContent = hint;
      b.onclick = () => {
        $('swstart').classList.remove('on');
        onStart();
      };
    },
    showEnd({ eyebrow, title, text, stats, buttons }) {
      const c = $('swendc');
      c.innerHTML = `<div class="brand">${eyebrow}</div><h1>${title}</h1><p>${text}</p>` +
        (stats ? `<div class="sw-stats">${stats.map(([k, v]) => `<div>${k}<strong>${v}</strong></div>`).join('')}</div>` : '') +
        `<div id="swbtns"></div>`;
      buttons.forEach(([label, fn, alt], i) => {
        const b = document.createElement('button');
        b.className = 'sw-btn sw-go' + (alt ? ' alt' : '');
        b.textContent = label;
        b.onclick = () => {
          $('swend').classList.remove('on');
          fn();
        };
        c.querySelector('#swbtns').appendChild(b);
      });
      $('swend').classList.add('on');
    },
    showError(msg) {
      const e = $('swerr');
      e.style.display = 'block';
      e.textContent = msg;
    },
    isOverlayOpen: () => $('swstart').classList.contains('on') || $('swend').classList.contains('on'),
    dispose() {
      el.remove();
    },
  };
  return api;
}
