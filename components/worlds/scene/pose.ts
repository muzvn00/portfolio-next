import type { Object3D } from "three";

export type Joints = Record<string, Object3D | undefined>;

export const turn = (object: Object3D | undefined, x: number, y = 0, z = 0) =>
  object?.rotation.set(x, y, z);
export const ease = (rate: number, delta: number) =>
  1 - Math.exp(-rate * delta);
export const shortest = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle));

/** What a walk remembers from step to step. */
export const makeGait = () => ({ phase: 0, run: 0, lean: 0, facing: 0 });
export type Gait = ReturnType<typeof makeGait>;

/**
 * One frame of standing, walking or running, for the visitor and for everybody
 * else. It comes from the distance walked, never from time, so no foot slides.
 */
export function pose(
  joints: Joints,
  gait: Gait,
  {
    speed,
    facing,
    t,
    delta,
    low = 0,
    stroke = 0,
  }: {
    speed: number;
    facing: number;
    t: number;
    delta: number;
    /** Down on the knees for a cat on the ground, a bow for one on a stool. */
    low?: number;
    /** How far the hand has gone down to it. */
    stroke?: number;
  }
) {
  const walk = Math.min(1, speed / 2.4);
  gait.run +=
    (Math.min(1, Math.max(0, (speed - 3.4) / 3.5)) - gait.run) * ease(6, delta);
  const { run } = gait;
  const swing = (0.52 + 0.3 * run) * walk;
  const stride = 1.75 + 1.5 * run;
  gait.phase += ((speed * delta) / stride) * Math.PI * 2;
  const p = gait.phase;
  const still = 1 - walk;
  const breath = Math.sin(t * 1.7) * still;

  for (const [side, shift] of [
    ["L", 0],
    ["R", Math.PI],
  ] as const) {
    const a = p + shift;
    const thigh = Math.sin(a) * swing + 0.08 * run * walk;
    const knee =
      -(0.1 + Math.max(0, Math.cos(a + 0.35)) * (0.85 + 0.75 * run)) * walk -
      0.04;
    turn(joints[`leg${side}`], thigh + low * (side === "L" ? 1.15 : 0.85));
    turn(joints[`shin${side}`], knee - low * 2);
    turn(
      joints[`foot${side}`],
      Math.max(-0.5, Math.min(0.5, -(thigh + knee) * 0.75)) +
        0.1 * walk +
        low * (side === "L" ? 0.85 : 1.15)
    );
    const out = side === "L" ? -1 : 1;
    turn(
      joints[`arm${side}`],
      -Math.sin(a) * swing * 0.95 + breath * 0.015,
      0,
      out * (0.1 + 0.05 * run + 0.02 * breath)
    );
    turn(
      joints[`fore${side}`],
      0.22 +
        walk * (0.22 + 0.85 * run) +
        Math.max(0, -Math.sin(a)) * 0.35 * walk
    );
    // The coat follows the leg beneath it, and the wind.
    const back = Math.min(0, Math.sin(a) * swing) * 0.7;
    turn(
      joints[`tail${side}`],
      back -
        (0.1 + 0.42 * run) * walk -
        0.03 * (1 + Math.sin(t * 2.1 + shift)) -
        0.05 * run * Math.sin(t * 13 + shift),
      0,
      out * (0.03 + 0.06 * run)
    );
  }
  const bob =
    (Math.cos(2 * p) * 0.028 -
      0.03 -
      0.03 * run +
      Math.max(0, Math.cos(2 * p + 0.6)) * 0.09 * run) *
      walk +
    breath * 0.006;
  const bend = shortest(facing - gait.facing) / Math.max(delta, 0.001);
  gait.facing = facing;
  gait.lean +=
    (Math.max(-0.16, Math.min(0.16, bend * 0.05)) * walk - gait.lean) *
    ease(7, delta);
  turn(joints.hips, 0, Math.sin(p) * 0.09 * walk, gait.lean);
  if (joints.hips) joints.hips.position.y = 0.93 + bob - low * 0.4;
  turn(
    joints.torso,
    -(0.05 + 0.17 * run) * walk + breath * 0.012 - stroke * 0.42,
    -Math.sin(p) * 0.16 * walk
  );
  return { walk, run, still, bob };
}
