export const vertexShader = `void main() { gl_Position = vec4(position.xy, 0., 1.); }`;

/**
 * Noise from a small picture instead of arithmetic: one look-up for what used
 * to take eight hashes. Green repeats red one slice further along z.
 */
const noiseGLSL = `
uniform sampler2D uNoise;
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 two = textureLod(uNoise, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 256., 0.).rg;
  return mix(two.x, two.y, f.z);
}`;

/**
 * The matter of a disc, drawn once: round it from left to right, outward from
 * bottom to top. Red is where it gathers, green the threads it is torn into.
 * One look-up in here replaces the eight that drew far less.
 */
export const matter = `
${noiseGLSL}
uniform vec2 uSize;
float cloud(vec3 p) { return noise(p) * .52 + noise(p * 2.03 + 11.) * .27 + noise(p * 4.1 + 23.) * .14 + noise(p * 8.3 + 5.) * .07; }
float thread(vec3 p) { float n = 1. - abs(noise(p) * 2. - 1.); return n * n; }
void main() {
  vec2 at = gl_FragCoord.xy / uSize; float turn = at.x * 6.28318, out1 = at.y * 2.63;
  vec2 k = vec2(cos(turn), sin(turn));
  // Stirred before it is torn, so no thread runs straight for long.
  float a = cloud(vec3(k * 2.1, out1 * 3.)), b = cloud(vec3(k * 4.3 + 9., out1 * 7.));
  float o = out1 + (a - .5) * .15 + (b - .5) * .05;
  vec2 w = k + (vec2(b, a) - .5) * .22;
  float wide = cloud(vec3(w * 1.5 + 31., o * 6.4));
  float fine = thread(vec3(w * 1.9, o * 14.)) * .36 + thread(vec3(w * 4.1 + 3., o * 33.)) * .28
    + thread(vec3(w * 8.7 + 7., o * 72.)) * .21 + thread(vec3(w * 18. + 1., o * 131.)) * .15;
  gl_FragColor = vec4(smoothstep(.24, .76, wide), smoothstep(.10, .82, fine), 0., 1.);
}`;

/** Everything about the scene that both passes below need to agree on. */
const sceneGLSL = `
precision highp float; precision highp sampler2D;
uniform vec2 uRes;
uniform float uRoll, uWide, uReach;
uniform vec3 uCam, uTarget, uP1, uP2, uN1, uN2;
// The eye: which way a pixel looks, and the two directions across the picture.
void look(vec2 at, out vec2 uv, out vec3 v, out vec3 s, out vec3 u) {
  uv = (at - .5 * uRes) / uRes.y * uWide;
  uv = mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * uv;
  vec3 f = normalize(uTarget - uCam); s = normalize(cross(f, vec3(.06, 1, 0))); u = cross(s, f);
  v = normalize(f * 1.62 + uv.x * s + uv.y * u);
}
// Where the ribbon of matter lies: along the holes and across.
void ribbon(out vec3 C, out vec3 ax, out vec3 side, out float apart) {
  vec3 across = uP2 - uP1; C = .5 * (uP1 + uP2); apart = length(across); ax = across / apart;
  side = normalize(cross(normalize(uN1 + uN2), ax));
}
// Out of the discs, and two ways along them, however the pair stands.
void sheet(out vec3 up, out vec3 e1, out vec3 e2) { up = normalize(uN1 + uN2); e1 = normalize(cross(up, vec3(0, 0, 1))); e2 = cross(up, e1); }
// Which of the two tilts it has at one place along the holes.
float leaning(float za, float apart) { return smoothstep(-.42, .42, za / apart); }
`;

/**
 * The way of light, and nothing else. A pixel's light is bent by both masses
 * and falls through the ribbon of matter once or twice; where, and how
 * steeply, never changes while the eye keeps still. So this slow part is drawn
 * once and kept, and every frame after it only colours what flows there.
 */
export const paths = (steps: number, reach: string, looks: number) => `
${sceneGLSL}
uniform vec2 uShift;
layout(location = 0) out vec4 oFirst; layout(location = 1) out vec4 oSecond; layout(location = 2) out vec4 oSlopes; layout(location = 3) out vec4 oSky;
// The bend a ray still has ahead of it on its way out, from one hole at o.
vec3 tail(vec3 o, vec3 v) {
  float r = length(o), x = -dot(o, v) / r; vec3 near = o + v * x * r; float b = max(length(near), 1.6);
  return near / b * (2. / b + 2.95 / (b * b)) * (.5 - .75 * (x - x * x * x / 3.));
}
// Light that circled a hole once before it escaped: a thin line around it.
float ring(float near) { return exp(-max(0., near - 1.5) * 16.) * smoothstep(1.5, 1.62, near); }
void main() {
  vec4 met[2]; vec2 slope[2]; vec3 C, ax, side, up, e1, e2, turn, s, u; float apart; ribbon(C, ax, side, apart); sheet(up, e1, e2);
  vec2 edge = vec2(0.); float hole = 1.; bool thin = false; int count = 0, seen = 0, done = 0;
  met[0] = met[1] = vec4(0.); slope[0] = slope[1] = vec2(0.);
  // One look for every pixel, and more all over it where the line runs through.
  for (int j = 0; j < ${looks}; j++) {
  vec2 off = j == 0 ? vec2(0.) : (vec2((j - 1) % 3, (j - 1) / 3) - 1.) * .56;
  vec2 uv; vec3 v; look(gl_FragCoord.xy + uShift + off, uv, v, s, u);
  vec3 p = uCam, straight = v;
  float near1 = 99., near2 = 99.; bool eaten = false;
  // A ray that passes both holes at a distance only ever meets stars.
  vec3 o1 = uP1 - p, o2 = uP2 - p; float t1 = max(0., dot(o1, v)), t2 = max(0., dot(o2, v));
  float miss1 = length(o1 - v * t1), miss2 = length(o2 - v * t2);
  bool empty = min(miss1, miss2) > 11.6;
  vec3 rest = tail(o1, v) + tail(o2, v), shortcut = normalize(v + rest);
  if (empty) { near1 = miss1; near2 = miss2; v = shortcut; }
  else {
    p += v * max(0., min(distance(p, uP1), distance(p, uP2)) - 12.);
    v = normalize(v + rest - tail(uP1 - p, v) - tail(uP2 - p, v));
    float h = 0.;
    for (int i = 0; i < ${steps}; i++) {
      vec3 a = p - uP1, b = p - uP2, c = p - C;
      float r0 = min(length(a), length(b));
      // Nothing that falls this deep comes back.
      if (r0 < 1.45) { eaten = true; break; }
      if (r0 > 13. && dot(c, v) > 0.) break;
      float ds = clamp(r0 * ${reach}, .03, 1.5);
      // Half a step, then the bend felt in its middle, then the other half.
      vec3 m = p + v * ds * .5, am = m - uP1, bm = m - uP2, x1 = cross(am, v), x2 = cross(bm, v);
      float rr1 = dot(am, am), rr2 = dot(bm, bm);
      vec3 bend = am * (dot(x1, x1) / (rr1 * rr1 * sqrt(rr1))) + bm * (dot(x2, x2) / (rr2 * rr2 * sqrt(rr2)));
      vec3 w = normalize(v - 1.5 * ds * bend), q = m + w * ds * .5, go = q - p; float gone = dot(go, go);
      if (i == 0) { float lean = leaning(dot(c, ax), apart); h = mix(dot(a, uN1), dot(b, uN2), lean); }
      float lean = leaning(dot(q - C, ax), apart), k = mix(dot(q - uP1, uN1), dot(q - uP2, uN2), lean);
      // The closest each step comes, not only where it lands, so the shadow's edge is smooth.
      near1 = min(near1, length(a + go * clamp(-dot(a, go) / gone, 0., 1.))); near2 = min(near2, length(b + go * clamp(-dot(b, go) / gone, 0., 1.)));
      if (j == 0 && h * k < 0. && count < 2) {
        // The third time round a hole is thinner than a pixel: it would only leave dots.
        seen++;
        vec3 z = mix(p, q, h / (h - k)) - C; float d1 = distance(z + C, uP1), d2 = distance(z + C, uP2);
        // Only where matter is, or empty places would use up what can be kept.
          float za = dot(z, ax), zs = dot(z, side), seam = za + zs * .16 + sin(zs * .58) * .30, soft = .67 + .10 * zs * zs, near = min(d1, d2);
        if (near < 10.8 && (seen < 3 || min(near1, near2) > 2.) && ((near > 1.7 && (d1 < uReach && seam < soft || d2 < uReach && seam > -soft)) || (abs(seam) < 3. && abs(zs) < 4.9 && near > 2.1))) {
          vec3 way = mix(v, w, h / (h - k)); float steep = dot(way, up); steep = sign(steep) * max(abs(steep), .02);
          // Each hole shows its own disc, never a sliver of the other one.
          float whole = smoothstep(1.46, 1.78, min(near1, near2)) * (seen > 2 ? smoothstep(2., 2.7, min(near1, near2)) : 1.) * smoothstep(2.2, 3.6, d1 < d2 ? near2 : near1);
          met[count] = vec4(z, sign(steep) * max(whole, .001)); slope[count] = vec2(dot(way, e1), dot(way, e2)) / steep;
          count++;
        }
      }
      if (min(near1, near2) < 1.45) { eaten = true; break; }
      p = q; v = w; h = k;
    }
    v = normalize(v + tail(uP1 - p, v) + tail(uP2 - p, v));
    // Both ways of bending agree before one takes over from the other.
    v = normalize(mix(v, shortcut, smoothstep(8.8, 11.6, min(miss1, miss2))));
  }
  // Far from both, the sky keeps still: stars stay points instead of scratches.
  float pass = max(0., min(miss1, miss2) - 2.8) / 2.4;
  v = normalize(mix(straight, v, .10 + .90 * exp(-pass * pass)));
  float near = min(near1, near2); edge += vec2(eaten ? 0. : smoothstep(1.5, 1.85, near), eaten ? 0. : ring(near)); done++;
  if (j == 0) { turn = v - straight; hole = near1 < near2 ? 1. : -1.; thin = eaten ? max(miss1 < miss2 ? miss1 : miss2, 0.) > 1.9 : near < 2.3; }
  if (!thin) break;
  }
  edge /= float(done);
  // How much of the pixel is open, in 15 steps, and after the point the line.
  oFirst = met[0]; oSecond = met[1]; oSlopes = vec4(slope[0], slope[1]);
  oSky = vec4(dot(turn, s), dot(turn, u), hole * (.001 + floor(edge.x * 15. + .5) + min(edge.y, .98)), 0.);
}`;

/** The sky behind the holes without its stars. It is soft, so half the size will do. */
export const haze = `
${sceneGLSL}
uniform float uTime; uniform vec3 uLook; uniform sampler2D uSky; uniform vec2 uShift;
out vec4 oGas;
${noiseGLSL}
// Everything behind the holes: our own galaxy seen from the side. Far stars
// thicken into a pale band, and cold dust lies in front of it in dark lanes.
vec4 gas(vec3 d) {
  vec3 deep = normalize(d - uLook * .012 + vec3(uTime * .0006, 0., 0.));
  vec3 w = deep * 4.2; w += 1.6 * (vec3(noise(w * .9 + 2.), noise(w * .9 + 17.), noise(w * .9 + 31.)) - .5);
  // Turned at every size, or the grid the noise is made on would show.
  const mat3 T = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
  vec3 w1 = T * w * 1.3, w2 = T * w1 * 2.1, w3 = T * w2 * 2.1, w4 = T * w3 * 2.1, w5 = T * w4 * 2.1;
  float a = noise(w1 + 5.), b = noise(w2 + 7.), c1 = noise(w3 + 13.), e = noise(w4 + 23.), g = noise(w5 + 3.), k = noise(T * w5 * 2.1 + 9.);
  float soft = a * .44 + b * .27 + c1 * .15 + e * .08 + g * .04 + k * .02;
  // Lanes of dust are torn, not round: folded noise keeps their edges sharp.
  float torn = abs(a - .5) * .9 + abs(b - .5) * .55 + abs(c1 - .5) * .32 + abs(e - .5) * .2 + abs(g - .5) * .12 + abs(k - .5) * .07;
  float lat = dot(deep, vec3(-.50, .85, -.16)) + (a - .5) * .10;
  float band = exp(-lat * lat * 26.), heart = exp(-lat * lat * 120.);
  float lane = smoothstep(.40, .10, torn * 1.15 + abs(lat + .015) * 1.2) * band;
  float side = smoothstep(-.4, .4, deep.x), core = exp(-dot(deep - vec3(-.62, -.40, -.68), deep - vec3(-.62, -.40, -.68)) * 3.4);
  vec3 dusk = mix(vec3(.40, .33, .50), vec3(.26, .38, .46), side), gold = vec3(.62, .44, .44);
  vec3 c = mix(dusk, gold, clamp(core * .85 + heart * .15, 0., 1.)) * (band * .55 + heart * .6) * smoothstep(.36, .72, soft) * (.024 + core * .006);
  // Here and there young stars set the gas alight.
  c += mix(vec3(.42, .12, .30), vec3(.07, .26, .34), side) * smoothstep(.54, .80, b * .5 + c1 * .3 + e * .2) * band * .022;
  float veil = 1. - lane * .86;
  return vec4(c * veil, veil);
}
void main() {
  ivec2 at = min(ivec2(gl_FragCoord.xy) * 2, ivec2(uRes) - 1); vec4 far = texelFetch(uSky, at, 0);
  vec2 uv; vec3 straight, s, u; look(vec2(at) + .5 + uShift, uv, straight, s, u);
  oGas = gas(normalize(straight + far.x * s + far.y * u));
}`;

/** Colours what flows along the kept paths: this is all that runs every frame. */
export const shade = (layers: number) => `
${sceneGLSL}
uniform float uTime, uAim, uDive, uFelt, uEnergy, uBorn, uGrain, uShown;
uniform vec3 uRay, uLook;
uniform sampler2D uMatter, uFirst, uSecond, uSlopes, uSky, uGas; uniform vec2 uShift;
out vec4 oLight;
${noiseGLSL}
float bell(float x) { return exp(-x * x); }
// Nearest of all, drawn over the holes: thin dust sliding past the eye, and
// every few seconds a star that falls somewhere else.
vec3 front(vec2 uv) {
  vec2 q = uv * 1.3 - uLook.xy * .09 + vec2(uTime * .012, uTime * .004);
  float dust = smoothstep(.55, .95, noise(vec3(q * 1.6, uTime * .02)) * .65 + noise(vec3(q * 4.1, 3.)) * .35);
  vec3 c = mix(vec3(.30, .20, .40), vec3(.16, .28, .32), smoothstep(-.6, .6, uv.x)) * dust * .02;
  float at = uTime / 6.5, k = floor(at), t = fract(at) * 6.5;
  vec3 r = vec3(hash(vec3(k, 1., 2.)), hash(vec3(k, 5., 7.)), hash(vec3(k, 9., 3.)));
  if (t < .9 && r.z > .35) {
    vec2 from = vec2(r.x * 1.8 - .9, r.y * .5 + .2) * uWide, way = normalize(vec2(-.85, -.42 - r.z * .3));
    vec2 head = from + way * t * .9, o = uv - head;
    float back = clamp(-dot(o, way), 0., .22), side = length(o + way * back);
    float fade = smoothstep(0., .12, t) * smoothstep(.9, .5, t);
    c += vec3(1., .9, .78) * exp(-side * side * 9e4) * (1. - back / .22) * fade * 1.6;
  }
  return c;
}
// One layer of stars. A star is a point however its light was bent, so each is
// drawn round in pixels of the screen: gx and gy are one pixel's step.
vec3 stars(vec3 d, vec3 gx, vec3 gy, float fine, float share, float power) {
  vec3 q = d * fine, i = floor(q), f = fract(q) - .5; gx *= fine; gy *= fine;
  float r = hash(i);
  if (r < 1. - share) return vec3(0);
  float a = hash(i + 19.), b = hash(i + 47.);
  f += (vec3(a, b, fract(a * 7.3 + b)) - .5) * .86;
  float xx = dot(gx, gx), yy = dot(gy, gy), xy = dot(gx, gy), all = max(xx * yy - xy * xy, 1e-12);
  vec2 g = vec2(dot(f, gx), dot(f, gy)), off = vec2(g.x * yy - g.y * xy, g.y * xx - g.x * xy) / all;
  float size = 1.5 - power * .06, blink = .86 + .14 * sin(uTime * (.6 + b * 1.6) + a * 40.);
  vec3 tint = b < .5 ? mix(vec3(.60, .73, 1.), vec3(1.), b * 2.) : mix(vec3(1.), vec3(1., .72, .46), b * 2. - 1.);
  return tint * exp(-dot(off, off) * size) * (.04 + pow(a, 9.) * power) * blink * smoothstep(.9, .3, sqrt(max(xx, yy)));
}
// The stars themselves, sharp in front of the gas and dimmed by its dust.
vec3 lights(vec3 d, float veil, vec3 gx, vec3 gy) {
  vec3 far = normalize(d - uLook * .004); float lat = dot(far, vec3(-.50, .85, -.16)), band = exp(-lat * lat * 26.);
  return stars(far, gx, gy, 190., .03 + .26 * band, .35) * veil * (.35 + band * .8)
    + stars(far, gx, gy, 83., .035 + .04 * band, 2.6) * veil + stars(far, gx, gy, 37., .07, 10.);
}
// What lies at one place in a disc. seed moves on to matter not seen before.
vec2 lay(float turn, float r, float seed, vec2 gx, vec2 gy) {
  return textureGrad(uMatter, vec2(turn / 6.28318 + seed * .37, log2(r) * .38 + seed * .213), gx, gy).rg;
}
// Inner matter laps outer matter, so a single pattern would wind up into hair.
// Two of them take turns instead, each one fading before it is worn out.
// zx and zy say how far apart neighbouring pixels meet the disc. Light that was
// bent hard brings a wide strip of it into one pixel, which then shows its mean.
vec2 flow(vec3 q, vec3 n, float r, float spin, vec3 zx, vec3 zy) {
  vec3 u = normalize(cross(n, vec3(1, 0, 0))), v = cross(n, u);
  float x = dot(q, u), y = dot(q, v), turn = atan(y, x) + spin * 3.6 / sqrt(r), lap = uTime / 7.;
  float speed = spin * 3.4 * 7. / (r * sqrt(r)), a = fract(lap), b = fract(lap + .5), on = max(x * x + y * y, .1);
  vec2 dr = vec2(dot(q, zx), dot(q, zy)) / r;
  vec2 dt = vec2(x * dot(zx, v) - y * dot(zx, u), x * dot(zy, v) - y * dot(zy, u)) / on - dr * spin * 1.8 / (r * sqrt(r));
  vec2 dl = dr / r * .548, wa = (dt - dr * 1.5 * speed / r * (a - .5)) / 6.28318, wb = (dt - dr * 1.5 * speed / r * (b - .5)) / 6.28318;
  return mix(lay(turn + speed * (a - .5), r, floor(lap), vec2(wa.x, dl.x), vec2(wa.y, dl.y)),
    lay(turn + speed * (b - .5), r, floor(lap + .5) + .5, vec2(wb.x, dl.x), vec2(wb.y, dl.y)), abs(a * 2. - 1.));
}
// Hot matter is white whatever the hole. It cools on its way out: dusty violet
// round gold for Anas Masti, sea teal round ice for Muzvn00.
vec3 glowOf(float heat, float cold) {
  vec3 ember = mix(vec3(.13, .055, .20), vec3(.015, .085, .13), cold);
  vec3 warm = mix(vec3(.46, .17, .50), vec3(.06, .32, .42), cold);
  vec3 pale = mix(vec3(1., .54, .27), vec3(.36, .78, .92), cold), white = mix(vec3(1., .88, .70), vec3(.88, .97, 1.), cold);
  vec3 c = mix(ember, warm, smoothstep(.16, .46, heat));
  return mix(mix(c, pale, smoothstep(.42, .86, heat)), white, smoothstep(.78, 1.40, heat));
}
// How far a point is from the seam between the two streams. It never moves:
// only what flows along it does.
float seamAt(float ca, float cs) {
  return ca + cs * .16 + sin(cs * .58) * .30 + (noise(vec3(cs * .8, ca * .7, 9.)) - .5) * .24;
}
// How much of the ribbon a ray passes on its way through, and what it shows.
void gather(vec4 met, vec2 slope, vec3 zx, vec3 zy, vec3 C, vec3 ax, vec3 side, float apart, float burn, inout vec3 light, inout float through) {
  vec3 z0 = C + met.xyz, up, e1, e2; sheet(up, e1, e2);
  vec3 v = normalize(e1 * slope.x + e2 * slope.y + up) * sign(met.w);
  // How the ribbon itself lies here: between stacked holes it stands almost upright.
  vec3 g1 = z0 - uP1, g2 = z0 - uP2; float lt = clamp(dot(met.xyz, ax) / apart / .84 + .5, 0., 1.);
  vec3 n = mix(uN1, uN2, lt * lt * (3. - 2. * lt)) + ax * (dot(g2, uN2) - dot(g1, uN1)) * 6. * lt * (1. - lt) / .84 / apart;
  float tall = length(n), steep = dot(v, n) / tall, sense = sign(steep), way = min(1. / max(abs(steep), .02), 9.);
  // Where it folds away from the eye it thins out instead of ending in a cut.
  float shown = abs(met.w), fold = mix(1., smoothstep(0., .12 + .11 * smoothstep(.999, .96, dot(n, up) / tall), abs(steep)), smoothstep(.15, .5, abs(dot(ax, up))));
  // The pointer drags matter around with it.
  vec3 away = z0 - uCam - uRay * dot(z0 - uCam, uRay); float touch = exp(-dot(away, away) * .42) * uFelt;
  z0 += cross(uRay, away) * touch * (.35 + uEnergy * .45) - away * touch * .25;
  float r0 = min(distance(z0, uP1), distance(z0, uP2)), thick = .016 + .013 * r0;
  if (r0 > 10.6) return;
  // The bright inner rim ends over a pixel or two, however steeply it is seen.
  vec3 rim = (distance(z0, uP1) < distance(z0, uP2) ? z0 - uP1 : z0 - uP2) / r0;
  shown *= clamp((r0 - 1.95) / clamp(1.5 * (abs(dot(rim, zx)) + abs(dot(rim, zy))), 1e-4, .22), 0., 1.);
  zx *= min(1., 1.2 / (length(zx) + 1e-5)); zy *= min(1., 1.2 / (length(zy) + 1e-5));
  // Looked at in several depths, so what is torn there moves apart as it should.
  for (int i = 0; i < ${layers}; i++) {
    float high0 = (float(i) - .5 * float(${layers - 1})) * 1.1 * thick;
    vec3 z = z0 + v * way * high0, q1 = z - uP1, q2 = z - uP2, o = z - C; float d1 = length(q1), d2 = length(q2);
    float za = dot(o, ax), zs = dot(o, side), seam = seamAt(za, zs);
    // Each disc ends at the seam and is pressed together on its way there.
    float soft = .55 + .10 * zs * zs;
    float in1 = smoothstep(1.95, 2.75, d1) * smoothstep(uReach, uReach * .42, d1) * smoothstep(soft, -soft * .6, seam);
    float in2 = smoothstep(1.95, 2.75, d2) * smoothstep(uReach, uReach * .42, d2) * smoothstep(-soft, soft * .6, seam);
    // At the very first moment light runs outward from both edges.
    in1 *= smoothstep(0., 2.4, uBorn * 11. + .6 - d1); in2 *= smoothstep(0., 2.4, uBorn * 11. + .6 - d2);
    // Threads lean with their height, so the disc is torn through its depth too.
    vec2 f1 = in1 > .004 ? flow(q1, uN1, d1 + high0 * sense * .9, 1., zx, zy) : vec2(0.), f2 = in2 > .004 ? flow(q2, uN2, d2 + high0 * sense * .9, -1., zx, zy) : vec2(0.);
    float heat1 = 2.6 / max(d1, 1.9), heat2 = 2.6 / max(d2, 1.9);
    float b1 = (.16 + f1.x) * (.22 + 1.2 * f1.y) * in1 * (.5 + 1.1 * heat1), b2 = (.16 + f2.x) * (.22 + 1.2 * f2.y) * in2 * (.5 + 1.1 * heat2);
    // Closer in it orbits near half the speed of light, so the side coming
    // toward the eye is brighter and whiter than the side going away.
    vec3 o1 = cross(uN1, q1 / d1) * sqrt(.30 / max(.6, d1 - 1.)), o2 = -cross(uN2, q2 / d2) * sqrt(.30 / max(.6, d2 - 1.));
    float s1 = 1. / max(.4, 1. + dot(o1, v)), s2 = 1. / max(.4, 1. + dot(o2, v));
    float i1 = 2.6 / d1, i2 = 2.6 / d2, h1 = pow(i1, .92), h2 = pow(i2, .92);
    float a1 = 1. - .5 * smoothstep(0., 1., uAim), a2 = 1. - .5 * smoothstep(0., 1., -uAim);
    vec3 c1 = glowOf(h1 * s1 * (.55 + .7 * f1.y), 0.) * (h1 * h1 * h1 * .92 + h1 * .20) * (.16 + 1.5 * f1.y) * (.45 + .75 * f1.x) * s1 * s1 * a1;
    vec3 c2 = glowOf(h2 * s2 * (.55 + .7 * f2.y), 1.) * (h2 * h2 * h2 * .92 + h2 * .20) * (.16 + 1.5 * f2.y) * (.45 + .75 * f2.x) * s2 * s2 * a2;
    float body = b1 + b2; vec3 col = c1 * b1 + c2 * b2;
    // The river between them: strands drawn out along the seam.
    float held = max(0., exp(-zs * zs * .13) - .05) * smoothstep(2.1, 3.5, min(d1, d2)) * smoothstep(.6, 1., uBorn);
    if (held > 0.) {
      float wide = .52 + .16 * smoothstep(-1., 4., zs);
      float strand = noise(vec3(seam * 5.2, zs * .75 - uTime * 1.15, 5.)) * .6 + noise(vec3(seam * 13., zs * 1.6 - uTime * 2.1, 11.)) * .4;
      float river = exp(-abs(seam) / wide) * smoothstep(.26, .78, strand) * held;
      float core = (bell(seam / .06) * .3 + bell(seam / .24) * .18) * held * (.2 + 1. * strand);
      vec3 mixed = mix(vec3(.40, .16, .62), vec3(.10, .32, .38), smoothstep(-.34, .34, seam));
      col += (mixed * river * .8 + mix(mixed, vec3(1., .92, .82), .8) * core * 3.) * burn; body += river * .7 + core;
    }
    col *= 1. + touch * (.5 + uEnergy * .6);
    // Matter lies thickest in its middle plane; this is all of it along the way.
    float taken = fold * (1. - exp(-body * shown * way * 1.1 / float(${layers})));
    light += through * col / max(body, 1e-4) * taken;
    through *= 1. - taken;
  }
}
void main() {
  vec2 uv; vec3 straight, s, u; look(gl_FragCoord.xy + uShift, uv, straight, s, u);
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 far = texelFetch(uSky, at, 0);
  float open = floor(abs(far.z)) / 15., line = fract(abs(far.z));
  vec4 first = texelFetch(uFirst, at, 0), second = texelFetch(uSecond, at, 0), slopes = texelFetch(uSlopes, at, 0);
  // Neighbours are compared out here, where all four of them do the same.
  vec3 x1 = dFdx(first.xyz), y1 = dFdy(first.xyz), x2 = dFdx(second.xyz), y2 = dFdy(second.xyz);
  vec3 light = vec3(0); float through = 1.;
  if (first.w != 0.) {
    vec3 C, ax, side; float apart; ribbon(C, ax, side, apart);
    float burn = .78 + .22 * noise(vec3(uTime * .9, 3., 1.)) + uEnergy * .2;
    gather(first, slopes.xy, x1, y1, C, ax, side, apart, burn, light, through);
    if (second.w != 0.) gather(second, slopes.zw, x2, y2, C, ax, side, apart, burn, light, through);
  }
  // What lies beyond the holes: the sky and the photon ring, light that circled
  // a hole once before escaping. Only this fades at the shadow's edge; the disc
  // in front keeps its light, or the fade would draw a dark line across it.
  vec3 v = straight + far.x * s + far.y * u, gx = dFdx(v), gy = dFdy(v);
  if (open + line > .01 && through > .01) {
    vec4 soft = texture(uGas, gl_FragCoord.xy / uRes);
    vec3 beyond = soft.rgb + lights(normalize(v), soft.a, gx, gy); float cold = step(far.z, 0.);
    beyond += glowOf(1.2, cold) * (1. - .5 * smoothstep(0., 1., cold > .5 ? -uAim : uAim)) * line * .75;
    light += through * beyond * max(open, line);
  }
  light += front(uv) * (1. - uDive);
  light *= 1. - smoothstep(.90, 1., uDive);
  oLight = vec4(clamp(light, 0., 60.), uShown);

}`;

/**
 * Every frame looks through a slightly different corner of each pixel, and here
 * they are laid over each other on a finer grid than any of them was drawn on.
 * So thirty small pictures make one large one, with detail none of them had.
 * What the last ones say is held to what is there now, so nothing leaves a trail.
 */
export const settle = `
uniform sampler2D uNow, uPast; uniform float uKeep, uMove; uniform vec2 uShift, uFine;
vec3 low(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 back(vec3 c) { return c / max(.004, 1. - max(c.r, max(c.g, c.b))); }
void main() {
  vec2 size = vec2(textureSize(uNow, 0)), p = gl_FragCoord.xy / uFine * size - uShift;
  ivec2 at = clamp(ivec2(floor(p)), ivec2(0), ivec2(size) - 1);
  vec3 sum = vec3(0), both = vec3(0), now = low(texelFetch(uNow, at, 0).rgb);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec3 c = low(texelFetch(uNow, clamp(at + ivec2(x, y), ivec2(0), ivec2(size) - 1), 0).rgb); sum += c; both += c * c;
  }
  sum /= 9.; vec3 wide = sqrt(max(both / 9. - sum * sum, 0.)) * 2. + .002;
  // How close this look came to the middle of this finer pixel.
  vec2 off = (fract(p) - .5) * uFine / size; float close = exp(-dot(off, off) * 2.2);
  float fresh = (1. - uKeep) * mix(close * mix(1., 1.6, step(1.2, uFine.x / size.x)), 1., uMove);
  now = mix(now, low(textureLod(uNow, p / size, 0.).rgb), uMove);
  vec3 past = clamp(low(texelFetch(uPast, ivec2(gl_FragCoord.xy), 0).rgb), sum - wide, sum + wide);
  gl_FragColor = vec4(back(mix(past, now, clamp(fresh, 0., 1.))), 1.);
}`;

/**
 * The holes are drawn small and enlarged here with a soft curve that keeps
 * edges firm (Catmull-Rom in five look-ups). Light is still counted as light up
 * to this point, far brighter than a screen can show; this is the lens and the
 * film it falls on. Dither hides what eight bits of darkness would show as bands.
 */
export const enlarge = `
uniform sampler2D uPicture; uniform vec2 uSize, uRes, uTip; uniform float uNear, uBent;
// What shines spills into the dark around it, as in a lens: the smaller copies
// of the picture, spread smoothly (B-spline in four look-ups each).
vec3 spill(int level) {
  vec2 s = vec2(textureSize(uPicture, level)), p = gl_FragCoord.xy / uRes * s - .5, i = floor(p), f = p - i, g = 1. - f;
  vec2 w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., a = g * g * g / 6. + w1, b = 1. - a;
  vec2 l = (i - .5 + w1 / a) / s, r = (i + 1.5 + w3 / b) / s; float n = float(level);
  return (textureLod(uPicture, l, n).rgb * a.x + textureLod(uPicture, vec2(r.x, l.y), n).rgb * b.x) * a.y
    + (textureLod(uPicture, vec2(l.x, r.y), n).rgb * a.x + textureLod(uPicture, r, n).rgb * b.x) * b.y;
}
// Light too bright to show must not outweigh its neighbours, or edges turn into steps.
vec4 near(vec2 at) { vec3 c = textureLod(uPicture, at, 0.).rgb; return vec4(c / (1. + max(c.r, max(c.g, c.b))), 1.); }
void main() {
  // Under the pointer light is bent once more, as if something heavy hung there.
  vec2 from = (gl_FragCoord.xy - .5 * uRes) / uNear, away = (from - uTip) / uRes.y; float close = dot(away, away);
  from -= away * uRes.y * uBent * exp(-close * 42.);
  vec2 at = (from / uRes + .5) * uSize, c = floor(at - .5) + .5, f = at - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w = w1 + w2, m = (c + w2 / w) / uSize, l = (c - 1.) / uSize, r = (c + 2.) / uSize;
  vec4 sum = near(vec2(m.x, l.y)) * w.x * w0.y + near(vec2(l.x, m.y)) * w0.x * w.y
    + near(m) * w.x * w.y + near(vec2(r.x, m.y)) * w3.x * w.y
    + near(vec2(m.x, r.y)) * w.x * w3.y;
  vec3 g = fract(vec3(gl_FragCoord.xyx) * .1031); g += dot(g, g.yzx + 33.33);
  vec3 mean = clamp(sum.rgb / sum.a, 0., .985);
  vec3 lit = mean / (1. - max(mean.r, max(mean.g, mean.b))) + spill(3) * .06 + spill(5) * .03 + spill(6) * .015;
  // Too bright for one colour spills into the others, so what burns turns white.
  lit += dot(max(lit - .8, 0.), vec3(.07));
  lit = clamp((lit * (2.51 * lit + .03)) / (lit * (2.43 * lit + .59) + .14), 0., 1.);
  gl_FragColor = vec4(pow(lit, vec3(1. / 2.2)) + (fract((g.x + g.y) * g.z) - .5) / 140., 1.);
}`;
