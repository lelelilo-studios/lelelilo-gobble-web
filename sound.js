const get = async path => {
  const parts = [];
  await window.__lelelilo_get(path, part => parts.push(part));
  return new Blob(parts);
};
let context = null, node = null, waiting = [], mood = null, asleep = false;
const module = get('pkg/ears.wasm').then(b => b.arrayBuffer()).then(b => WebAssembly.compile(b));
module.catch(() => {});
const ears = get('ears.js').then(b => URL.createObjectURL(new Blob([b], { type: 'text/javascript' })));
let bag = null;
const gather = () => bag ??= get('packs/sound.bin').then(b => b.arrayBuffer()).then(chest);
function chest(all) {
  const v = new DataView(all), out = [];
  let at = 8;
  for (let i = v.getUint32(4, true); i > 0; i--) {
    const name = String.fromCharCode(...new Uint8Array(all, at + 5, v.getUint8(at + 4)));
    out.push([name, v.getUint32(at, true)]);
    at += 5 + name.length;
  }
  return out.map(([name, long]) => [name, all.slice(at, at += long)]);
}
async function open() {
  if (context) { if (context.state !== 'running' && !asleep) context.resume().catch(() => {}); return; }
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  try {
    context = new Context({ latencyHint: 'interactive' });
    context.resume().catch(() => {});
    const [m] = await Promise.all([module, ears.then(e => context.audioWorklet.addModule(e))]);
    const n = new AudioWorkletNode(context, 'ears', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { module: m } });
    n.connect(context.destination);
    node = n;
    if (mood) node.port.postMessage({ mood });
    node.port.postMessage({ cues: waiting.slice(-4) });
    waiting = [];
    const [[, band], ...voices] = await gather();
    node.port.postMessage({ band }, [band]);
    for (const [name, file] of voices) {
      try {
        const b = await context.decodeAudioData(file);
        const pcm = b.getChannelData(0).slice();
        node.port.postMessage({ voice: pcm, name, rate: b.sampleRate }, [pcm.buffer]);
      } catch { /* this browser cannot read it: the made-up voice stays */ }
    }
  } catch { context = null; }
}
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(type, open, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => {
  asleep = document.visibilityState === 'hidden';
  if (context) (asleep ? context.suspend() : context.resume()).catch(() => {});
});
window.__lelelilo_sound = {
  tell(cues, now) {
    gather();
    mood = now;
    const list = [];
    for (let i = 0; i + 5 <= cues.length; i += 5) list.push(cues.slice(i, i + 5));
    if (node) node.port.postMessage({ cues: list, mood });
    else if (list.length) waiting.push(...list);
  },
  state: () => (node ? context.state : 'none'),
};
