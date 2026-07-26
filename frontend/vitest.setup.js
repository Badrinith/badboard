import '@testing-library/jest-dom';

// jsdom has no canvas backend and logs a "Not implemented" error for every
// getContext('2d') call. The particle-field hero degrades gracefully on a null
// context, so stub it out to keep test output readable.
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = () => null;
}
