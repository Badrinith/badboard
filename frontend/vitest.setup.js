import '@testing-library/jest-dom';

// jsdom ships no canvas backend: getContext('2d') returns null and logs a
// "Not implemented" error for every call. Returning null would keep the tests
// quiet but would also skip every drawing path, so instead hand out a minimal
// recording 2D context. Canvas code then really runs under test, and specs can
// assert on `canvas.getContext('2d').countOf('arc')`.
function makeRecordingContext() {
  const ctx = {
    calls: [],
    canvas: null,
    fillStyle: '',
    globalAlpha: 1,
  };
  const record = (name) => (...args) => { ctx.calls.push([name, ...args]); };
  for (const m of ['clearRect', 'beginPath', 'arc', 'fill', 'setTransform', 'moveTo', 'lineTo', 'stroke']) {
    ctx[m] = record(m);
  }
  ctx.countOf = (name) => ctx.calls.filter((c) => c[0] === name).length;
  return ctx;
}

if (typeof HTMLCanvasElement !== 'undefined') {
  const CTX = new WeakMap(); // one stable context per canvas, as in a browser
  HTMLCanvasElement.prototype.getContext = function getContext(type) {
    if (type !== '2d') return null;
    if (!CTX.has(this)) {
      const ctx = makeRecordingContext();
      ctx.canvas = this;
      CTX.set(this, ctx);
    }
    return CTX.get(this);
  };
}
