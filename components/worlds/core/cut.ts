/** A shape as plain numbers, so that a worker can take it apart. */
export type Shape = {
  corner: Uint16Array | Uint32Array;
  place: Float32Array;
  uv?: Float32Array;
  /** Wind and material of scripts/worlds/bake.py, counted downwards from one. */
  uv1?: Float32Array;
  normal?: Float32Array;
  /** How far the wind may push it out of its piece, in metres. */
  room: number;
  /** Mostly leaves: the only things there without a material. */
  leafy: boolean;
};
export type Cut = {
  uv?: Uint16Array;
  uv1?: Int16Array;
  normal?: Int8Array;
  pieces: {
    corners: Uint16Array | Uint32Array;
    /** For each face that is no leaf, how large the thing is that it is part of. */
    sizes: Float32Array;
    /** How many faces after those are leaves. */
    leaves: number;
    centre: [number, number, number];
    radius: number;
  }[];
};

/** The side of one piece, in metres. */
const wide = 14;
/** Small shapes stay whole: another call would cost more than it saves. */
const few = 12000;
/** `uv1` is stored divided by this, to fit between minus one and one. */
export const reach = 32;

/**
 * Cuts a large shape into pieces by where they stand, so whatever is behind
 * the visitor is not drawn. In each piece the faces are sorted so that `thin`
 * in pieces.ts can leave out the end.
 */
export function cut({ corner, place, room, leafy, ...rest }: Shape): Cut {
  const { uv, uv1, normal } = rest;
  const faces = corner.length / 3;
  const { thing, size } = things(corner, place);
  const loose = (face: number) =>
    leafy && !!uv1 && uv1[corner[face * 3] * 2 + 1] > 0;

  const cells = new Map<number, number[]>();
  for (let face = 0; face < faces; face++) {
    const at = corner[face * 3] * 3;
    const cell =
      faces < few
        ? 0
        : Math.round(place[at] / wide) * 1000 +
          Math.round(place[at + 2] / wide);
    const own = cells.get(cell);
    if (own) own.push(face);
    else cells.set(cell, [face]);
  }

  // In no order, so that any share of the leaves is an even one. Each stays in
  // one: the card then works its corners out once and not three times.
  const turn = (face: number) => (thing[face] * 0.6180339887) % 1;
  const pieces = [...cells.values()].map((all) => {
    const solid = all
      .filter((face) => !loose(face))
      .sort((a, b) => size[thing[b]] - size[thing[a]]);
    const leaves = all.filter(loose).sort((a, b) => turn(a) - turn(b));
    const own = [...solid, ...leaves];
    const corners = new (place.length / 3 > 65535 ? Uint32Array : Uint16Array)(
      own.length * 3
    );
    own.forEach((face, i) => {
      for (let k = 0; k < 3; k++) corners[i * 3 + k] = corner[face * 3 + k];
    });
    return {
      corners,
      sizes: Float32Array.from(solid, (face) => size[thing[face]]),
      leaves: leaves.length,
      ...around(corners, place, room),
    };
  });
  return {
    pieces,
    // Everything but the places in a third of the room: a card that shares its
    // memory with the computer spends much of a frame on fetching corners.
    uv: uv && Uint16Array.from(uv, (value) => Math.round(value * 65535)),
    uv1:
      uv1 &&
      Int16Array.from(uv1, (value) => Math.round((value / reach) * 32767)),
    normal: normal && inFours(normal),
  };
}

/** Which faces hang together, and how large that thing is, in metres. */
function things(corner: Shape["corner"], place: Float32Array) {
  const count = place.length / 3;
  const parent = Uint32Array.from({ length: count }, (_, i) => i);
  const top = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < corner.length; i += 3) {
    const first = top(corner[i]);
    parent[top(corner[i + 1])] = first;
    parent[top(corner[i + 2])] = first;
  }
  const thing = new Uint32Array(corner.length / 3);
  const size = new Float32Array(count);
  for (let face = 0; face < thing.length; face++) {
    const a = corner[face * 3] * 3;
    const b = corner[face * 3 + 1] * 3;
    const c = corner[face * 3 + 2] * 3;
    const side = (to: number, k: number) => place[to + k] - place[a + k];
    thing[face] = top(a / 3);
    size[thing[face]] +=
      Math.hypot(
        side(b, 1) * side(c, 2) - side(b, 2) * side(c, 1),
        side(b, 2) * side(c, 0) - side(b, 0) * side(c, 2),
        side(b, 0) * side(c, 1) - side(b, 1) * side(c, 0)
      ) / 2;
  }
  return { thing, size: size.map(Math.sqrt) };
}

/** Four small numbers and not three: a card reads them in fours. */
function inFours(normal: Float32Array) {
  const to = new Int8Array((normal.length / 3) * 4);
  for (let i = 0; i < normal.length; i++)
    to[Math.floor(i / 3) * 4 + (i % 3)] = Math.round(normal[i] * 127);
  return to;
}

function around(
  corners: Shape["corner"],
  place: Float32Array,
  room: number
): { centre: [number, number, number]; radius: number } {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const corner of corners)
    for (let k = 0; k < 3; k++) {
      const value = place[corner * 3 + k];
      if (value < low[k]) low[k] = value;
      if (value > high[k]) high[k] = value;
    }
  const middle = (k: number) => (low[k] + high[k]) / 2;
  return {
    centre: [middle(0), middle(1), middle(2)],
    radius: Math.hypot(...low.map((value, k) => (high[k] - value) / 2)) + room,
  };
}
