import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from "three";
import { cut, type Cut, type Shape } from "./cut";

/** A thing this large, one metre away, is about a pixel. */
const pixel = 0.0016;

const known = new WeakMap<BufferGeometry, Promise<BufferGeometry[]>>();
/**
 * The pieces of a shape, see cut.ts. All of them share the same corners on the
 * card. Always the same promise for the same shape, so a component can wait.
 */
export function inPieces(whole: BufferGeometry, room = 0, leafy = false) {
  let pieces = known.get(whole);
  if (!pieces) {
    const shape = numbers(whole, room, leafy);
    pieces = aside(shape)
      .catch(() => cut(shape))
      .then((done) => together(whole, done));
    known.set(whole, pieces);
  }
  return pieces;
}

function numbers(
  { index, attributes }: BufferGeometry,
  room: number,
  leafy: boolean
): Shape {
  const { position, uv, uv1, normal } = attributes;
  return {
    corner: index!.array as Shape["corner"],
    place: position.array as Float32Array,
    uv: uv?.array as Float32Array,
    uv1: uv1?.array as Float32Array,
    normal: normal?.array as Float32Array,
    room,
    leafy,
  };
}

let worker: Worker | undefined;
let asked = 0;
/** Cuts in a thread of its own: on a slow computer it takes half a second. */
function aside(shape: Shape): Promise<Cut> {
  return new Promise((resolve, reject) => {
    worker ??= new Worker(new URL("./cut.worker.ts", import.meta.url), {
      type: "module",
    });
    const own = worker;
    const id = asked++;
    const answer = ({ data }: MessageEvent<{ id: number; done: Cut }>) => {
      if (data.id !== id) return;
      own.removeEventListener("message", answer);
      own.removeEventListener("error", fail);
      resolve(data.done);
    };
    const fail = () => {
      // A broken worker never answers again, so the next shape gets a new one.
      if (worker === own) worker = undefined;
      reject(new Error("The worker that cuts shapes has stopped."));
    };
    own.addEventListener("message", answer);
    own.addEventListener("error", fail);
    own.postMessage({ ...shape, id });
  });
}

/** Makes shapes again out of the numbers. */
export function together(whole: BufferGeometry, done: Cut) {
  const shared = {
    position: whole.attributes.position,
    ...(done.uv && { uv: new BufferAttribute(done.uv, 2, true) }),
    ...(done.uv1 && { uv1: new BufferAttribute(done.uv1, 2, true) }),
    ...(done.normal && { normal: new BufferAttribute(done.normal, 4, true) }),
  };
  return done.pieces.map(({ corners, sizes, leaves, centre, radius }) => {
    const piece = new BufferGeometry();
    Object.assign(piece.attributes, shared);
    piece.setIndex(new BufferAttribute(corners, 1));
    piece.boundingSphere = new Sphere(new Vector3(...centre), radius);
    piece.userData = { sizes, leaves };
    return piece;
  });
}

/** Leaves out what nobody can see from `away` metres. */
export function thin(piece: BufferGeometry, away: number) {
  const { sizes, leaves } = piece.userData as Cut["pieces"][number];
  if (leaves) {
    // From afar a tree needs fewer leaves than it has.
    const share = Math.min(1, Math.max(0.3, 16 / Math.max(away, 1)));
    piece.setDrawRange(0, (sizes.length + Math.floor(leaves * share)) * 3);
    return;
  }
  const least = away * pixel;
  let low = 0;
  let high = sizes.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sizes[middle] >= least) low = middle + 1;
    else high = middle;
  }
  piece.setDrawRange(0, low * 3);
}
