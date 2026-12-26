// server/netsim.js
// One-way link model for the network test harness. Injects latency, jitter and
// packet loss symmetrically on both directions so round-trip is measurable.
// Default: no impairment (a clean localhost link).

export class Link {
  constructor(opts = {}) {
    this.latency = opts.latency || 0; // ms one-way
    this.jitter = opts.jitter || 0;   // ms additional random
    this.loss = opts.loss || 0;       // 0..1 fraction dropped
  }
  send(deliver) {
    if (this.loss > 0 && Math.random() < this.loss) return; // dropped
    const d = this.latency + Math.random() * this.jitter;
    if (d <= 0) deliver();
    else setTimeout(deliver, d);
  }
}
