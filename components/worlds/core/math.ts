export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));
/** How much of the way to go in this frame, the same at any frame rate. */
export const ease = (rate: number, delta: number) =>
  1 - Math.exp(-rate * delta);
/** The same angle, the short way round. */
export const shortest = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle));
/** A fixed scatter, so every visit draws the same air. */
export const scatter = (n: number) => {
  const value = Math.sin(n * 127.1) * 43758.5453;
  return value - Math.floor(value);
};
