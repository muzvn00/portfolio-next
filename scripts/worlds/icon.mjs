// Makes the site's icon from its own entrance: the two black holes, laid over
// each other so that one is lit violet from Anas' side and teal from Muzvn00's.
// Needs the site running and a graphics card:
// node scripts/worlds/icon.mjs http://localhost:3001 [path to Chrome]
import { writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const [site = "http://localhost:3000", executablePath] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath,
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
});
await page.goto(site);
await page.waitForSelector('.worlds[data-dawn="rise"]', { timeout: 60_000 });
// Until both discs burn and the still picture has replaced the moving one.
await page.waitForTimeout(6000);
await page.addStyleTag({
  content: ".worlds > :not(:has(canvas)) { visibility: hidden !important }",
});
const home = await page.screenshot();
await browser.close();

const side = 1024;
const draw = (body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">${body}</svg>`
  );
const all = `width="${side}" height="${side}"`;

/** The square around a hole. Teal is the smaller one, so it is cut closer. */
const cut = (x, y, half) =>
  sharp(home)
    .extract({
      left: Math.round(x - half),
      top: Math.round(y - half),
      width: Math.round(half * 2),
      height: Math.round(half * 2),
    })
    .resize(side, side);

/** Both holes as one, with the night closing in around it. */
async function hole(half, light, corner) {
  const violet = await cut(1321, 1215, half)
    .modulate({ saturation: 1.55, brightness: light * 1.06, hue: -6 })
    .toBuffer();
  const teal = await cut(2521, 774, half / 1.103)
    .modulate({ saturation: 1.2, brightness: light * 0.94 })
    .ensureAlpha()
    .toBuffer();
  const fade = draw(
    `<linearGradient id="a" x1=".3" y1=".36" x2=".74" y2=".62"><stop offset=".42" stop-opacity="0"/><stop offset=".8"/></linearGradient><rect ${all} fill="url(#a)"/>`
  );
  const night = draw(
    `<radialGradient id="a" r=".72"><stop offset=".6" stop-color="#07050d" stop-opacity="0"/><stop offset="1" stop-color="#07050d" stop-opacity=".92"/></radialGradient><rect ${all} fill="url(#a)"/>`
  );
  const right = await sharp(teal)
    .composite([{ input: fade, blend: "dest-in" }])
    .png()
    .toBuffer();
  return sharp(violet)
    .ensureAlpha()
    .composite([
      { input: right },
      { input: night },
      { input: draw(`<rect ${all} rx="${corner}"/>`), blend: "dest-in" },
    ])
    .png()
    .toBuffer();
}

const png = (from, size) => {
  const small = sharp(from).resize(size, size, { kernel: "lanczos3" });
  if (size < 64) small.sharpen({ sigma: 0.6 });
  return small.png({ compressionLevel: 9 }).toBuffer();
};
await writeFile("app/icon.png", await png(await hole(560, 1.12, 236), 192));
// Apple rounds the corners itself.
await writeFile("app/apple-icon.png", await png(await hole(580, 1.12, 0), 180));
// Closer and brighter, for the 16 px of a tab.
const near = await hole(470, 1.3, 220);
// An .ico is a list of sizes in front of ordinary PNG files.
const sizes = [16, 32, 48];
const files = await Promise.all(sizes.map((size) => png(near, size)));
const head = Buffer.alloc(6 + 16 * files.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(files.length, 4);
let at = head.length;
files.forEach((file, i) => {
  const entry = 6 + 16 * i;
  head[entry] = head[entry + 1] = sizes[i];
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(file.length, entry + 8);
  head.writeUInt32LE(at, entry + 12);
  at += file.length;
});
await writeFile("app/favicon.ico", Buffer.concat([head, ...files]));
