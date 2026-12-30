import { archivedPortfolios } from "../../../lib/catalog/archive";
import type { Content } from "../../../lib/catalog/content";
import { worlds, type World } from "../../../lib/catalog/world";
import { trinkets, type Secret } from "./secrets";
import {
  follow,
  houses,
  towers,
  villages,
  type Badge,
  type Spot,
} from "./villages";
import { inn, settle, type Solid } from "./walking";

/** Something to step up to and use. */
export type Exhibit = {
  id: string;
  /** What the key does here, said to the visitor. */
  label: string;
  /** The middle of its face, the way it looks and the size to keep in frame. */
  at: readonly [x: number, y: number, z: number];
  yaw: number;
  pitch?: number;
  /** Seen from this much to the side, past the columns in front of it. */
  slant?: number;
  /** The same for the eye behind a visitor who is walked up to it. */
  aside?: number;
  size: readonly [width: number, height: number];
  /** Where one stands to use it, and how close that has to be. */
  stand: Spot;
  reach: number;
  /** Found instead of read, and gone once it has been found. */
  secret?: Secret;
  /** Only says something. Nothing happens here. */
  sign?: boolean;
  /** What has to be found first, and what is said until then. */
  needs?: Secret;
  without?: string;
  /** Ways to follow, each offered on its own. */
  links?: Badge[];
};

/**
 * The rooms of scripts/worlds/rooms.py, where Blender's y is our -z. The door
 * is at the origin and the room lies toward -z.
 */
export type Room = {
  /** Half the width and the depth, or the radius around a centre. */
  box?: readonly [half: number, deep: number];
  round?: readonly [z: number, radius: number];
  high: number;
  solids: Solid[];
  exhibits: Exhibit[];
  /** The colour a visitor takes on in here. */
  light: string;
  shade: string;
};

const stood = (at: Exhibit["at"], yaw: number, away: number): Spot => [
  at[0] + Math.sin(yaw) * away,
  at[2] + Math.cos(yaw) * away,
];
const hung = (
  id: string,
  label: string,
  at: Exhibit["at"],
  yaw: number,
  size: Exhibit["size"]
): Exhibit => ({
  id,
  label,
  at,
  yaw,
  size,
  stand: stood(at, yaw, 1.5),
  reach: 1.5,
});

const right = Math.PI / 2;
/** Where the earlier portfolios stand: three easels across the aisle. */
export const easels: Exhibit["at"][] = [-1.25, 0, 1.25].map((x) => [
  x,
  1.5,
  -5.9,
]);
/** The five frames of About: the far one first, then from the door inward. */
const frames = (
  [
    [[0, 2.75, -10.83], 0, [2.7, 1.9]],
    [[-4.63, 2.55, -3.3], right, [2.1, 1.5]],
    [[4.63, 2.55, -3.3], -right, [2.1, 1.5]],
    [[-4.63, 2.55, -7.7], right, [2.1, 1.5]],
    [[4.63, 2.55, -7.7], -right, [2.1, 1.5]],
  ] as const
).map(([at, yaw, size], index) => ({
  ...hung(`frame ${index}`, "Read", at, yaw, size),
  // The eye stays between the columns, at the middle of the court.
  slant: yaw ? 0.5 * Math.sign((at[2] + 5.5) * yaw) : 0,
  // Beside the far frame, or the way there from the door ends at the basin.
  ...(!yaw && { stand: [0.9, -9.33] as const }),
}));

/** Left wall, end wall, right wall: a walk around the gallery. */
const walls: [x: number, z: number, yaw: number][] = [
  ...[2.9, 5.9, 8.9, 11.9, 14.9].map((z): [number, number, number] => [
    -4.83,
    -z,
    right,
  ]),
  [-2.1, -17.83, 0],
  [2.1, -17.83, 0],
  ...[14.9, 11.9, 8.9, 5.9, 2.9].map((z): [number, number, number] => [
    4.83,
    -z,
    -right,
  ]),
];

/** The seven stands under the dome, from one side of the door to the other. */
const stands = Array.from({ length: 7 }, (_, index) => {
  const angle = ((index * 42 - 126) * Math.PI) / 180;
  const at = [
    4.15 * Math.sin(angle),
    0.42,
    -6.1 - 4.15 * Math.cos(angle),
  ] as const;
  return {
    at: [at[0], 1.05, at[2]] as const,
    yaw: -angle,
    pitch: 0.28,
    size: [1.9, 1.75] as const,
    stand: stood(at, -angle, 1.75),
    reach: 1.15,
  };
});

export const lecterns: Exhibit[] = (
  [
    [-3, 4.6, 0.95],
    [-1.75, 7, 0.5],
    [0, 7.9, 0],
    [1.75, 7, -0.5],
    [3, 4.6, -0.95],
  ] as const
).map(([x, y, yaw], index) => {
  const at = [x, 1.125, -y] as const;
  return {
    id: String(index),
    label: "Open the book",
    at,
    yaw,
    pitch: 0.98,
    size: [0.95, 0.66],
    stand: stood(at, yaw, 0.95),
    reach: 0.95,
  };
});

export const desk: Exhibit = {
  id: "letter",
  label: "Write a letter",
  at: [0, 0.88, -5.5],
  yaw: 0,
  pitch: 0.72,
  size: [1.5, 1.2],
  stand: [0, -4.5],
  reach: 1.4,
};
export const television: Exhibit = {
  id: "tv",
  label: "Turn on the TV",
  at: [0, 1.62, -9.585],
  yaw: 0,
  size: [3.72, 2.12],
  stand: [0, -6.2],
  reach: 3.2,
};
/** The phone box stands outside, in the rain. */
export const phone: Exhibit = {
  id: "phone",
  label: "Lift the receiver",
  at: [4.6, 1.3, -50.6],
  yaw: 0,
  pitch: 0.06,
  size: [1.5, 1.6],
  stand: [4.6, -49],
  reach: 1.9,
};

/** The cats. Each one keeps its own place up to date, see Cat.tsx. */
type Pet = Exhibit & { stand: [x: number, z: number] };
const pet = (x: number, z: number): Pet => ({
  id: "cat",
  label: "Pet the cat",
  at: [x, 0.3, z],
  yaw: 0,
  size: [1, 1],
  stand: [x, z],
  reach: 0,
});
export const pets: Record<World, Pet> = {
  anas: pet(-3.83, -41.74),
  muzvn00: pet(-5.36, -27.18),
};

const pot = (x: number, z: number): Solid => [x, z, 0, 0, 0.42];
const bench = (x: number, z: number, long = 0.75): Solid => [
  x,
  z,
  0.2,
  long,
  0.05,
];
const both = <T>(make: (side: number) => T) => [make(-1), make(1)];

export const rooms: Record<string, Room> = {
  about: {
    box: [4.8, 11],
    high: 5,
    light: "#ffd9b0",
    shade: "#9a5f48",
    exhibits: [],
    solids: [
      ...both((side) => [side * 1.95, -3.6, 0, 0, 0.26] as Solid),
      ...both((side) => [side * 1.95, -7.4, 0, 0, 0.26] as Solid),
      [0, -5.5, 0, 0, 1.12],
      ...both((side) => bench(side * 4.2, -5.5)),
      ...both((side) => pot(side * 4.2, -10.3)),
      ...both((side) => pot(side * 4.1, -0.8)),
    ],
  },
  projects: {
    box: [5, 18],
    high: 8,
    light: "#ffc48a",
    shade: "#9c4a22",
    exhibits: [],
    solids: [
      bench(0, -9, 1.1),
      pot(-4.3, -0.8),
      pot(4.2, -0.9),
      pot(0, -17.3),
      ...easels.map(([x, , z]): Solid => [x, z - 0.2, 0.4, 0.25, 0.05]),
    ],
  },
  skills: {
    round: [-6.1, 5.75],
    high: 6.4,
    light: "#ffcfa0",
    shade: "#8f5436",
    exhibits: [],
    solids: [
      ...stands.map(({ at }): Solid => [at[0], at[2], 0, 0, 0.9]),
      pot(2.54, -1.68),
      pot(-2.54, -1.68),
    ],
  },
  writing: {
    box: [4.05, 10.6],
    high: 4.7,
    light: "#ffc890",
    shade: "#6b3a1e",
    exhibits: lecterns,
    solids: [
      ...lecterns.map(({ at }): Solid => [at[0], at[2], 0, 0, 0.36]),
      pot(-3.6, -2.2),
      pot(3.5, -8.9),
      pot(2.7, -9.3),
    ],
  },
  contact: {
    round: [-5, 4.5],
    high: 5.4,
    light: "#ffd3c4",
    shade: "#8c5a78",
    exhibits: [desk],
    solids: [
      [0, -5.6, 1.1, 0.48, 0.05],
      [0, -8.9, 1.25, 0.3, 0.05],
      ...both((side) => pot(side * 3.4, -7.2)),
      ...both((side) => bench(side * 3.7, -4.2)),
    ],
  },
  gameplay: {
    box: [4.4, 10],
    high: 3.3,
    light: "#bcd8ff",
    shade: "#6a3f22",
    exhibits: [television],
    solids: [
      [0, -9.4, 2.6, 0.4, 0.05],
      [0.6, -6.4, 0.95, 0.45, 0.05],
    ],
  },
};

/** A quiet thing to find. It stands in the open and has no words to read. */
const find = (
  secret: Secret,
  label: string,
  at: Exhibit["at"],
  stand: Spot,
  reach = 1.8
): Exhibit => ({
  id: secret,
  label,
  at,
  yaw: 0,
  size: [1, 1],
  stand,
  reach,
  secret,
});
const say = (id: string, label: string, stand: Spot, reach = 1.9): Exhibit => ({
  id,
  label,
  at: [stand[0], 1.5, stand[1]],
  yaw: 0,
  size: [1, 1],
  stand,
  reach,
  sign: true,
});

rooms.dojo = {
  box: [4.8, 12],
  high: 4.7,
  light: "#b9c8ff",
  shade: "#5a3424",
  exhibits: [
    {
      ...find("stone", "Cut the stone", [0, 1, -8.6], [0, -6], 1.7),
      needs: "sword",
      without: "Too hard for bare hands. The desert hides a sword",
    },
    {
      ...say("hook", "One mask is out there in the rain", [-3.6, -5.5], 1.3),
      secret: "mask",
    },
  ],
  solids: [
    [0, -8.6, 2.15, 1.65, 0.05],
    [3.4, -10.4, 0, 0, 0.45],
    [-3.4, -2.2, 0, 0, 0.45],
    [4.4, -4.9, 0.25, 0.85, 0.05],
  ],
};

/** What can be used outdoors. */
export const outdoors: Record<World, Exhibit[]> = {
  anas: [
    pets.anas,
    find("sword", "Pull out the sword", [-14.6, 1.2, -20.9], [-14.6, -22.2]),
    find("box", "Knock back", [-10.9, 0.5, -55.1], [-10.9, -56.5]),
  ],
  muzvn00: [
    phone,
    pets.muzvn00,
    find("mask", "Put on the mask", [19.5, 1.1, -18.4], [19.5, -19.5]),
    say("window", "Only a window. A pagoda has one door", [-15.5, -39.6], 2.2),
  ],
};
for (const world of worlds) {
  const { at, yaw, badges } = follow[world];
  outdoors[world].push({
    id: "follow",
    label: "Follow",
    at: [at[0], 1.8, at[1]],
    yaw,
    size: [1, 3],
    stand: [at[0] + Math.sin(yaw) * 0.9, at[1] + Math.cos(yaw) * 0.9],
    reach: 1.5,
    links: badges,
  });
}
for (const [id, { world, label, at }] of trinkets)
  outdoors[world].push(find(id, label, [at[0], 0.4, at[1]], at, 1.7));

/** A way into a house. */
export type Door = {
  room: string;
  label: string;
  at: Spot;
  /** Where one looks from when stepping out: 0 in front, half a turn behind. */
  out: number;
  /** The exhibit that waits behind this very door. */
  before?: string;
};
const front = ([x, z]: Spot, away: number): Spot => [x, z + away];
/** Every paper wall of the inn slides, on both sides. */
const slides = [-6, -3, 0, 3, 6].flatMap((along) =>
  [4.1, -3.6].map((across): Door => {
    const [x, z, , , , , turn = 0] = inn;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    return {
      room: "gameplay",
      label: "Enter Gameplay",
      at: [x + along * cos + across * sin, z - along * sin + across * cos],
      out: across > 0 ? 0 : Math.PI,
    };
  })
);
/** What looks like a door is one. The first of each room is the guide's. */
export const doors: Record<World, Door[]> = {
  anas: [
    { room: "about", label: "Enter About", at: [6, -9.7], out: 0 },
    { room: "about", label: "Enter About", at: [-3.95, -9.65], out: 0 },
    ...towers.map(
      (tower): Door => ({
        room: "projects",
        label: "Enter Projects",
        at: front(tower, 2.1),
        out: 0,
      })
    ),
    ...houses.map(
      (house): Door => ({
        room: "skills",
        label: "Enter Skills",
        at: front(house, 2.3),
        out: 0,
      })
    ),
    { room: "writing", label: "Enter Writing", at: [5.1, -95.1], out: 0 },
    { room: "contact", label: "Enter Contact", at: [6, -121.1], out: 0 },
  ],
  muzvn00: [
    ...slides.sort(
      (a, b) => a.out - b.out || Math.abs(a.at[0] - 8) - Math.abs(b.at[0] - 8)
    ),
    {
      room: "dojo",
      label: "Slip inside",
      at: [-15.5, -48.5],
      out: Math.PI,
    },
  ],
};
/** What the worlds show, once `furnish` has put it in its places. */
export const content: Content = { projects: [], skills: [], about: [] };
/** The frames of a room that nothing hangs in. */
export const bare: Record<string, Exhibit[]> = { about: [], projects: [] };

/** Beside the easels the eye looks from the door instead of through them. */
const pictures = walls.map(([x, z, yaw], index): Exhibit => {
  const aside = yaw && z === easels[0][2] ? -0.5 * Math.sign(yaw) : 0;
  return {
    ...hung(`frame ${index}`, "", [x, 2.55, z], yaw, [1.75, 1.75]),
    slant: aside,
    aside,
  };
});

/**
 * Puts the rows of the database into the places the houses were built with, in
 * order. What finds no place is still on the plain pages, and a door with
 * nothing of its own behind it opens the room all the same.
 */
export function furnish({ projects, skills, about }: Content) {
  Object.assign(content, { projects, skills, about });
  rooms.about.exhibits = about
    .slice(0, frames.length)
    .map(({ id }, index) => ({ ...frames[index], id }));
  bare.about = frames.slice(about.length);
  rooms.projects.exhibits = [
    ...projects.slice(0, pictures.length).map(({ id, name }, index) => ({
      ...pictures[index],
      id,
      label: `Look at ${name}`,
    })),
    // The earlier portfolios stand on easels in the aisle, apart from the projects.
    ...archivedPortfolios.map(({ id, name }, index) =>
      hung(id, `Look at ${name}`, easels[index], 0, [1, 1])
    ),
  ];
  bare.projects = pictures.slice(projects.length);
  rooms.skills.exhibits = skills
    .slice(0, stands.length)
    .map(({ id, title }, index) => ({
      ...stands[index],
      id,
      label: `Open ${title}`,
    }));
  const lead = (room: string, rows: { id: string; name: string }[]) =>
    doors.anas
      .filter((door) => door.room === room)
      .forEach((door, index) => {
        const row = rows[index];
        door.label = `Enter ${row?.name ?? villages.anas.find(({ id }) => id === room)!.name}`;
        door.before = row?.id;
      });
  lead("projects", projects);
  lead(
    "skills",
    skills.map(({ id, title }) => ({ id, name: title }))
  );
}

/** Where one stands behind a door, and which way one looks. */
export function arrival({ room, before }: Door): [Spot, number] {
  const exhibit = rooms[room].exhibits.find(({ id }) => id === before);
  return exhibit
    ? [stood(exhibit.at, exhibit.yaw, 2.7), Math.PI + exhibit.yaw]
    : [entry, Math.PI];
}

/** One enters here, far enough inside for the camera to stand behind. */
export const entry: Spot = [0, -2.9];

/** Moves one step inside a room. */
export function roam(
  { box, round, solids }: Room,
  [x, z]: Spot,
  dx: number,
  dz: number
): Spot {
  const pad = 0.35;
  let [atX, atZ] = settle(solids, x + dx, z + dz);
  if (box) {
    atX = Math.min(box[0] - pad, Math.max(pad - box[0], atX));
    atZ = Math.min(-pad, Math.max(pad - box[1], atZ));
  } else if (round) {
    const far = Math.hypot(atX, atZ - round[0]);
    const most = round[1] - pad;
    if (far > most) {
      atX *= most / far;
      atZ = round[0] + ((atZ - round[0]) * most) / far;
    }
  }
  return [atX, atZ];
}

/** The doorway, seen from inside: whoever walks into it leaves. */
export const leaves = ([x, z]: Spot) => z > -0.95 && Math.abs(x) < 0.8;
