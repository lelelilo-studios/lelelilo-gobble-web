const build = window.__lelelilo_build || '';
const at = f => new URL(`${f}?v=${build}`, import.meta.url).href;
let context = null, node = null, waiting = [], mood = null, asleep = false;
const module = fetch(at('pkg/ears.wasm')).then(r => r.arrayBuffer()).then(b => WebAssembly.compile(b));
module.catch(() => {});
const ears = fetch(at('ears.js')).then(r => { if (!r.ok) throw new Error('ears'); return r.text(); })
  .then(t => URL.createObjectURL(new Blob([t], { type: 'text/javascript' }))).catch(() => at('ears.js'));
let bag = null;
const bytes = f => fetch(at(f)).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); });
function gather() {
  bag ??= {
    band: bytes('packs/band.bin'),
    voices: fetch(at('voice/list.json')).then(r => r.json()).catch(() => [])
      .then(names => names.map(name => [name, bytes(`voice/${name}.ogg`)])),
  };
  bag.band.catch(() => {});
  bag.voices.then(all => all.forEach(([, b]) => b.catch(() => {})));
  return bag;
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
    const { band, voices } = gather();
    band.then(b => node.port.postMessage({ band: b }, [b])).catch(() => {});
    for (const [name, file] of await voices) {
      try {
        const b = await context.decodeAudioData(await file);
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
