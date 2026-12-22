// Hands the microphone's samples to voice.js in small blocks (about 32 ms). Runs on the audio thread.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.block = new Float32Array(Math.round(sampleRate * 0.032)); this.n = 0; }
  process(inputs) {
    const ch = inputs[0]?.[0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.block[this.n++] = ch[i];
      if (this.n === this.block.length) { this.port.postMessage(this.block.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('wq-mic', Mic);
