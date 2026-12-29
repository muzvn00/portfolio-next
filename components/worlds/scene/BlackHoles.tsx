import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Camera,
  DataTexture,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MirroredRepeatWrapping,
  NearestFilter,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { seeded } from "../../audio/synth";
import { quality } from "../core/quality";
import { rig } from "../core/rig";
import {
  enlarge,
  haze,
  matter,
  paths,
  settle,
  shade,
  vertexShader,
} from "./gate-shaders";
import Shader from "./Shader";

/**
 * Both discs lie along the line between the holes, so their matter meets in one
 * sheet. It is seen from low above: light from the far side bends over and under
 * each shadow, which gives every hole its ring.
 */
const discs = [
  new Vector3(-0.2, 1, 0.03).normalize(),
  new Vector3(-0.23, 1, 0.05).normalize(),
];
const home = new Vector3(-1, 5.6, 30);
const middle = new Vector3(0.1, 0, 0);
/** Where each hole rests. The pair is close enough to share its matter. */
const gaze = new Vector3();
const zero = new Vector2();
/** The same two, wide and stacked: one above the other they lie level. */
const level = discs.map((n) => n.clone());
const stacked = [
  new Vector3(-0.03, 1, 0.1).normalize(),
  new Vector3(0.03, 1, 0.09).normalize(),
];
const rest = [new Vector3(-4.55, -1.15, 1), new Vector3(4.75, 1.2, -1.3)];

/** Grain for the noise in gate-shaders.ts: green repeats red one slice on. */
function makeNoise() {
  const size = 256;
  const at = (x: number, y: number) =>
    grain[(y & (size - 1)) * size + (x & (size - 1))];
  const random = seeded(7);
  const grain = Uint8Array.from({ length: size * size }, () => random() * 256);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      data.set([at(x, y), at(x + 37, y + 17), 0, 255], (y * size + x) * 4);
  const texture = new DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** What the shader reads. */
function makeGate() {
  return {
    uTime: { value: 0 },
    uAim: { value: 0 },
    uRoll: { value: 0 },
    uLook: { value: new Vector3() },
    uReach: { value: 10.4 },
    uN1: { value: discs[0] },
    uN2: { value: discs[1] },
    uDive: { value: 0 },
    uWide: { value: 1 },
    uCam: { value: home.clone() },
    uTarget: { value: middle.clone() },
    uP1: { value: rest[0].clone() },
    uP2: { value: rest[1].clone() },
    /** The pointer as a ray, how much it is over a hole and how hard it moves. */
    uRay: { value: new Vector3(0, 0, -1) },
    uFelt: { value: 0 },
    uEnergy: { value: 0 },
    /** 0 in the dark, 1 once both discs burn. */
    uBorn: { value: 0 },
    /** Where in its pixel this frame looks, and where in each step. */
    uShift: { value: new Vector2() },
    uGrain: { value: 0 },
    /** How far the finer picture has taken over from the moving one. */
    uShown: { value: 1 },
  };
}

const warmed = new WeakMap<WebGLRenderer, PMREMGenerator>();
/**
 * Every world blurs its sky for reflections. Those shaders are slow to compile,
 * so they are compiled here, before anybody sees the gate.
 */
function warmUp(gl: WebGLRenderer) {
  if (warmed.has(gl)) return;
  const blur = new PMREMGenerator(gl);
  blur.fromScene(new Scene(), 0, 0.1, 10, { size: 128 }).dispose();
  warmed.set(gl, blur);
}

/** The most pixels whose ways of light are kept: 32 bytes each. */
const most = 5.6e6;
/** Ways that are followed in one frame while the still picture is prepared. */
const portion = 1.6e5;

/**
 * The picture of the gate. It is kept after the gate is left: its shader takes
 * seconds to compile on some machines, and nobody should wait for that twice.
 *
 * While the eye moves, every frame follows the light anew in a small picture,
 * and the last ones make up for what it lacks. Once the eye rests, the ways of
 * light are followed one last time for every pixel of the screen and kept.
 */
function makePicture(gl: WebGLRenderer) {
  const uniforms = makeGate();
  const scene = new Scene();
  const eye = new Camera();
  const pass = (
    uniforms: Record<string, { value: unknown }>,
    fragmentShader: string,
    modern = false
  ) =>
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      ...(modern && { glslVersion: GLSL3 }),
    });
  const noise = { value: makeNoise() };
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  const draw = (material: ShaderMaterial, to: WebGLRenderTarget) => {
    const clears = gl.autoClear;
    gl.autoClear = false;
    quad.material = material;
    gl.setRenderTarget(to);
    gl.render(scene, eye);
    gl.setRenderTarget(null);
    gl.autoClear = clears;
  };

  const disc = new WebGLRenderTarget(2048, 1024, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    wrapS: RepeatWrapping,
    wrapT: MirroredRepeatWrapping,
    anisotropy: 8,
  });
  const once = pass(
    { uNoise: noise, uSize: { value: new Vector2(2048, 1024) } },
    matter
  );
  draw(once, disc);
  once.dispose();

  // More light than a screen can show, so the glare knows what truly burns.
  const light = { depthBuffer: false, type: HalfFloatType };
  const ways = () =>
    new WebGLRenderTarget(4, 4, {
      ...light,
      count: 4,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    });
  const quick = ways();
  /** The ways that are shown, and the ones being followed to replace them. */
  let fine = ways();
  let coming = ways();
  const now = new WebGLRenderTarget(4, 4, light);
  const gas = new WebGLRenderTarget(4, 4, light);
  const pictures = [0, 1].map(
    () =>
      new WebGLRenderTarget(4, 4, {
        ...light,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
      })
  );
  /** Both the followed and the coloured picture are this large. */
  const uRes = { value: new Vector2(4, 4) };
  const seen = {
    uFirst: { value: quick.textures[0] },
    uSecond: { value: quick.textures[1] },
    uSlopes: { value: quick.textures[2] },
    uSky: { value: quick.textures[3] },
  };
  const followed = {
    quick: pass({ ...uniforms, uRes }, paths(110, ".11", 1), true),
    fine: pass({ ...uniforms, uRes }, paths(320, ".05", 10), true),
  };
  const shared = {
    ...uniforms,
    ...seen,
    uRes,
    uNoise: noise,
    uMatter: { value: disc.texture },
    uGas: { value: gas.texture },
  };
  const coloured = pass(shared, shade(2), true);
  coloured.transparent = true;
  const hazed = pass(shared, haze, true);
  const past = {
    uNow: { value: now.texture },
    uPast: { value: pictures[0].texture },
    uKeep: { value: 0 },
    uMove: { value: 0 },
    uShift: uniforms.uShift,
    uFine: { value: new Vector2(4, 4) },
  };
  const settled = pass(past, settle);
  const shown = {
    uPicture: { value: pictures[0].texture },
    uSize: { value: new Vector2(1, 1) },
    uRes: { value: new Vector2(1, 1) },
    uNear: { value: 1 },
    /** Where the pointer bends the picture, from its middle, and how much. */
    uTip: { value: new Vector2() },
    uBent: { value: 0 },
  };
  const colour = (from: WebGLRenderTarget, to: WebGLRenderTarget) => {
    Object.values(seen).forEach((each, i) => (each.value = from.textures[i]));
    const { x, y } = uRes.value;
    const wide = Math.ceil(x / 2);
    const high = Math.ceil(y / 2);
    if (gas.width !== wide || gas.height !== high) gas.setSize(wide, high);
    draw(hazed, gas);
    draw(coloured, to);
  };

  // All of them compile side by side, and only the longest is not waited for:
  // until it is there, the moving picture is shown.
  let able = false;
  const waiting = new Scene();
  const compile = (material: ShaderMaterial) => {
    waiting.clear();
    waiting.add(new Mesh(quad.geometry, material));
    gl.setRenderTarget(now);
    const done = gl.compileAsync(waiting, eye);
    gl.setRenderTarget(null);
    return done;
  };
  for (const each of [followed.quick, hazed, coloured, settled]) compile(each);
  void compile(followed.fine).then(() => (able = true));

  let frame = 0;
  /** How many rows of the coming ways have been followed, and for what view. */
  let rows = 0;
  let view = "";
  let kept = "";
  /** How far the still picture has taken over from the moving one. */
  let ready = 0;
  const want = new Vector2();
  const small = new Vector2();
  /** Draws the gate, at rest from one place or on the way somewhere. */
  const render = (still: string | null, delta: number, move: number) => {
    const { x: wide, y: high } = shown.uRes.value;
    want
      .set(wide, high)
      .multiplyScalar(
        Math.min(1, Math.sqrt(most / (wide * high))) * quality.share.still
      )
      .round();
    frame++;

    // The finer ways, a few rows in each frame, so that none of them is late.
    const wanted = still && `${still} ${wide} ${high}`;
    if (!wanted || !kept.startsWith(wanted)) {
      kept = "";
      ready = 0;
    }
    const goal = wanted && `${wanted} ${want.x}`;
    if (goal !== view) {
      view = goal ?? "";
      rows = 0;
    }
    const follows = !!goal && kept !== goal;
    if (follows && able) {
      if (coming.width !== want.x || coming.height !== want.y)
        coming.setSize(want.x, want.y);
      // Hurry while there is only the softer picture to look at.
      const some = kept ? portion / 3 : portion;
      const tall = Math.min(want.y - rows, Math.ceil(some / want.x));
      coming.scissorTest = true;
      coming.scissor.set(0, rows, want.x, tall);
      uRes.value.copy(want);
      uniforms.uShift.value.set(0, 0);
      draw(followed.fine, coming);
      rows += tall;
      if (rows >= want.y) {
        [fine, coming] = [coming, fine];
        coming.setSize(4, 4);
        kept = goal;
      }
    } else if (goal && !follows) ready = Math.min(1, ready + delta * 3);

    // A size once chosen stays until the ways for the next one are there.
    const size = past.uFine.value;
    if (kept) size.set(fine.width, fine.height);
    else size.copy(want);
    const fresh = pictures[0].width !== size.x || pictures[0].height !== size.y;
    if (fresh) for (const each of pictures) each.setSize(size.x, size.y);
    shown.uSize.value.copy(size);
    const next = pictures[frame % 2];
    if (ready < 1) {
      const pixels = 9e5 * quality.share.fall ** 2;
      small
        .copy(size)
        .multiplyScalar(Math.min(1, Math.sqrt(pixels / (size.x * size.y))))
        .ceil();
      if (now.width !== small.x || now.height !== small.y) {
        now.setSize(small.x, small.y);
        quick.setSize(small.x, small.y);
      }
      uRes.value.copy(small);
      uniforms.uShift.value.set(halton(frame % 32, 2), halton(frame % 32, 3));
      uniforms.uShown.value = 1;
      draw(followed.quick, quick);
      colour(quick, now);
      past.uMove.value = fresh ? 1 : move;
      past.uPast.value = pictures[(frame + 1) % 2].texture;
      past.uKeep.value = fresh ? 0 : Math.exp(-delta * 10) * (1 - 0.3 * move);
      draw(settled, next);
    }
    if (kept) {
      uRes.value.copy(size);
      uniforms.uShift.value.set(0, 0);
      uniforms.uShown.value = ready;
      colour(fine, next);
    }
    shown.uPicture.value = next.texture;
    quality.load = follows
      ? null
      : ready === 1
        ? "still"
        : goal
          ? null
          : "fall";
  };
  return { uniforms, shown, render };
}
const kept = new WeakMap<WebGLRenderer, ReturnType<typeof makePicture>>();
function pictureOf(gl: WebGLRenderer) {
  if (!kept.has(gl)) kept.set(gl, makePicture(gl));
  return kept.get(gl)!;
}

/** Spreads the looks evenly over a pixel, around its middle. */
function halton(index: number, base: number) {
  let part = 1;
  let sum = 0;
  for (let i = index + 1; i > 0; i = Math.floor(i / base)) {
    part /= base;
    sum += part * (i % base);
  }
  return sum - 0.5;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The entrance: two black holes about to merge, feeding one fire. */
export default function BlackHoles({
  still,
  onReady,
}: {
  /** For those who asked for less motion: lit from the first frame. */
  still: boolean;
  onReady: () => void;
}) {
  const frames = useRef(0);
  const told = useRef(false);
  const { gl, scene, camera } = useThree();
  const small = useMemo(() => pictureOf(gl), [gl]);
  const { uniforms } = small;
  const state = useMemo(
    () => ({
      last: new Vector2(9, 9),
      lead: new Vector2(),
      look: new Vector2(),
      dive: 0,
      old: still,
      want: new Vector3(),
      hole: new Vector3(),
      forward: new Vector3(),
      right: new Vector3(),
      up: new Vector3(),
    }),
    [still]
  );
  useEffect(() => {
    warmUp(gl);
    // The wormhole waits in the scene, so its shader is ready when it opens.
    gl.compile(scene, camera);
  }, [gl, scene, camera]);
  useFrame(({ gl, size }, rawDelta) => {
    const u = uniforms;
    const delta = Math.min(rawDelta, 0.05);
    const ease = (rate: number) => 1 - Math.exp(-rate * delta);
    // The wheel only says how deep. A spring takes the eye there, so the fall
    // has no first jolt, and whoever takes over finds it already moving.
    if (rig.sink === null)
      rig.plunge = delta ? (rig.dive - state.dive) / delta : 0;
    else {
      rig.plunge += ((rig.sink - rig.dive) * 9 - rig.plunge * 6) * delta;
      rig.dive = Math.max(0, rig.dive + rig.plunge * delta);
    }
    state.dive = rig.dive;
    // Whoever comes back from a world finds them burning already.
    if (state.old || rig.dive > 0.2) u.uBorn.value = 1;
    else if (told.current) u.uBorn.value += (1.02 - u.uBorn.value) * ease(1.15);
    if (u.uBorn.value >= 1) state.old = true;
    const { dive, pointer } = rig;
    // Slow and heavy. The dive itself is what makes time run.
    u.uTime.value += delta * (0.4 + u.uEnergy.value * 0.25 + dive * 0.9);
    const { shown } = small;
    gl.getDrawingBufferSize(shown.uRes.value);
    u.uAim.value += (rig.aim - u.uAim.value) * ease(2.4);
    u.uDive.value = dive;

    // Upright screens turn the pair on its side, one world above the other.
    const tall = size.width < size.height;
    const roll = tall ? 1.42 : 0;
    const wide = tall ? 1.7 : 1;
    u.uRoll.value = roll;
    // Stacked on a phone, each disc ends before the seam would cut it in a straight line.
    u.uReach.value = tall ? 5.6 : 10.4;
    // The discs turn with the screen, so a phone sees them as a desktop does.
    gaze.copy(u.uTarget.value).sub(u.uCam.value).normalize();
    discs.forEach((n, i) =>
      n.copy((tall ? stacked : level)[i]).applyAxisAngle(gaze, -roll)
    );
    u.uWide.value = wide;

    // The pointer: where it is and how fast it goes.
    const here = pointer.x < 5;
    if (here) {
      if (state.last.x > 5) {
        state.last.copy(pointer);
        state.lead.copy(pointer);
      }
      const speed = state.last.distanceTo(pointer) / Math.max(delta, 0.001);
      u.uEnergy.value += Math.min(1, speed * 0.2) * ease(4);
      state.last.copy(pointer);
      state.lead.lerp(pointer, ease(4));
    }
    u.uEnergy.value = Math.min(1, u.uEnergy.value * Math.exp(-delta * 1.7));
    u.uEnergy.value = Math.max(u.uEnergy.value, Math.min(0.8, rig.pull));
    rig.pull *= Math.exp(-delta * 2.2);
    // The shape holds still until the pointer passes over a hole, and comes
    // back to rest once it has left.
    const near = Math.min(
      ...rig.holes.map((hole) =>
        Math.hypot(
          hole.x - ((pointer.x + 1) / 2) * size.width,
          hole.y - ((1 - pointer.y) / 2) * size.height
        )
      )
    );
    const over = here
      ? 1 - smooth(clamp((near * wide) / size.height / 0.16 - 1.25))
      : 0;
    u.uFelt.value += (over * (1 - dive) - u.uFelt.value) * ease(over ? 4 : 2.2);

    // Never a jump from one hole to the other, even when the mind changes late.
    const hole = state.hole.lerpVectors(
      u.uP1.value,
      u.uP2.value,
      (u.uAim.value + 1) / 2
    );
    const turn = Math.min(1, dive * 1.7);
    u.uTarget.value.copy(middle).lerp(hole, smooth(turn));
    u.uCam.value.copy(home);
    // At first the picture itself comes closer, so the eye can rest already.
    shown.uNear.value = 1 + 0.07 * (1 - Math.min(1, u.uBorn.value)) ** 2;
    u.uCam.value.lerp(hole, 0.97 * (1 - (1 - dive) ** 1.6));

    // The same basis the shader builds, to turn the pointer into a ray.
    const { forward, right, up } = state;
    forward.subVectors(u.uTarget.value, u.uCam.value).normalize();
    right.set(0.06, 1, 0);
    right.crossVectors(forward, right).normalize();
    up.crossVectors(right, forward);
    const px = ((state.lead.x * size.width) / size.height / 2) * wide;
    const py = (state.lead.y / 2) * wide;
    const cos = Math.cos(roll);
    const sin = Math.sin(roll);
    u.uRay.value
      .copy(forward)
      .multiplyScalar(1.62)
      .addScaledVector(right, cos * px - sin * py)
      .addScaledVector(up, sin * px + cos * py)
      .normalize();
    // The sky follows the pointer slowly and from far away; the holes do not.
    state.look.lerp(here ? state.lead : zero, ease(0.8));
    u.uLook.value
      .copy(right)
      .multiplyScalar(state.look.x)
      .addScaledVector(up, state.look.y);
    // And back: where each hole is on screen, for the names that fall into it.
    [u.uP1.value, u.uP2.value].forEach((each, i) => {
      state.want.subVectors(each, u.uCam.value);
      const far = Math.max(0.1, state.want.dot(forward));
      const x = ((state.want.dot(right) / far) * 1.62) / wide;
      const y = ((state.want.dot(up) / far) * 1.62) / wide;
      rig.holes[i].set(
        size.width / 2 + (cos * x + sin * y) * size.height,
        size.height / 2 - (cos * y - sin * x) * size.height
      );
    });
    shown.uTip.value
      .copy(state.lead)
      .multiply(shown.uRes.value)
      .multiplyScalar(0.5);
    shown.uBent.value = u.uFelt.value * (0.16 + u.uEnergy.value * 0.26);
    // The faster the eye falls, the less the last pictures still say.
    const move = clamp(Math.abs(rig.plunge) * 3);
    const rests = dive < 1e-4 && Math.abs(rig.plunge) < 1e-3;
    small.render(rests ? `${tall} ${roll}` : null, delta, move);
    frames.current++;
    if (!told.current && frames.current > 2) {
      told.current = true;
      onReady();
    }
  });
  return (
    <>
      <mesh frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <Shader
          uniforms={small.shown}
          vertexShader={vertexShader}
          fragmentShader={enlarge}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
