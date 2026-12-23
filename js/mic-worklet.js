/* Hands the microphone's samples to the page. They stay in memory and are dropped after the analysis. */
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const x = inputs[0]?.[0]; if (!x) return true;
    for (let i = 0; i < x.length; i++) { this.b[this.n++] = x[i]; if (this.n === 2048) { this.port.postMessage(this.b); this.b = new Float32Array(2048); this.n = 0; } }
    return true;
  }
}
registerProcessor('tap', Tap);
