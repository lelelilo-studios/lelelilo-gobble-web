class Ears extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.x = new WebAssembly.Instance(options.processorOptions.module, {}).exports;
    this.x.begin(sampleRate);
    this.port.onmessage = e => this.hear(e.data);
  }
  numbers(v) { new Float32Array(this.x.memory.buffer, this.x.numbers(), 16).set(v); }
  hear(m) {
    if (m.cues) for (const c of m.cues) { this.numbers(c); this.x.cue(); }
    if (m.mood) { this.numbers(m.mood); this.x.mood(); }
    if (m.band) {
      const at = this.x.file(m.band.byteLength);
      new Uint8Array(this.x.memory.buffer).set(new Uint8Array(m.band), at);
      this.x.band();
    }
    if (m.voice) {
      const name = Uint8Array.from(m.name, c => c.charCodeAt(0)), head = (name.length + 3) & ~3;
      const at = this.x.file(head + m.voice.length * 4), all = new Uint8Array(this.x.memory.buffer);
      all.set(name, at);
      all.set(new Uint8Array(m.voice.buffer, m.voice.byteOffset, m.voice.length * 4), at + head);
      this.x.voice(name.length, m.rate);
    }
  }
  process(_, outputs) {
    const out = outputs[0], n = out[0].length;
    const s = new Float32Array(this.x.memory.buffer, this.x.render(n), n * 2);
    const l = out[0], r = out[1] || out[0];
    for (let i = 0; i < n; i++) { l[i] = s[2 * i]; r[i] = s[2 * i + 1]; }
    return true;
  }
}
registerProcessor('ears', Ears);
