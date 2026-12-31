// What a visitor is called until they choose a name themselves.
/** Stars whose names came to Europe from Arabic. */
const stars = [
  "Achernar",
  "Aldebaran",
  "Algol",
  "Alnilam",
  "Alnitak",
  "Alphard",
  "Altair",
  "Betelgeuse",
  "Deneb",
  "Fomalhaut",
  "Hamal",
  "Markab",
  "Mintaka",
  "Mizar",
  "Nashira",
  "Rigel",
  "Sabik",
  "Saiph",
  "Shaula",
  "Thuban",
  "Vega",
  "Zaurak",
];
export const longest = 16;

const anyone = () =>
  `${stars[Math.floor(Math.random() * stars.length)]} ${10 + Math.floor(Math.random() * 90)}`;

const key = "portfolio-name";
const aloneKey = "portfolio-alone";
/** The name of the last visit, or a new one. */
export function recallName() {
  try {
    const name = localStorage.getItem(key)?.trim().slice(0, longest);
    if (name) return name;
  } catch {
    // Private windows forget, and that is fine.
  }
  return rememberName(anyone());
}
export function rememberName(name: string) {
  try {
    localStorage.setItem(key, name);
  } catch {
    // See above.
  }
  return name;
}
/** Whether this visitor wants nobody around. */
export function recallAlone() {
  try {
    return localStorage.getItem(aloneKey) === "yes";
  } catch {
    return false;
  }
}
export function rememberAlone(alone: boolean) {
  try {
    if (alone) localStorage.setItem(aloneKey, "yes");
    else localStorage.removeItem(aloneKey);
  } catch {
    // See above.
  }
}
