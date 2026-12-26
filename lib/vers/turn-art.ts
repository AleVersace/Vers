// Drawing primitives for the two synchronized parts of a turn. Coordinates
// are in CSS pixels on the initiative strip and in local units on the token.
type Context = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
type Point = { x: number; y: number };
export type TurnPortrait = Point & { w: number; h: number; foot: number };

const tau = Math.PI * 2;
const { sin, cos } = Math;
const TOKEN_RADIUS = 28;
export const SEAL_SIZE = TOKEN_RADIUS * 8;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x)),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (t: number, a: number, b: number) => clamp01((t - a) / (b - a)),
  smooth = (t: number, a = 0, b = 1) => {
    const u = step(t, a, b);
    return u * u * (3 - 2 * u);
  };
const bell = (t: number, a: number, b: number, c: number, d: number) =>
    smooth(t, a, b) * (1 - smooth(t, c, d)),
  ease = (t: number, a: number, b: number) => 1 - (1 - step(t, a, b)) ** 3;
// Keep the same dust particles throughout the animation and across clients.
const particleSeed = (n: number) => {
  const x = sin(n * 73.8274 + 1) * 347.511;
  return x - Math.floor(x);
};
const cream = "#fff8dc",
  gilt = "#fbd094",
  amber = "#e6a14e";
const place = (c: Context, x = 0, y = 0, k = 1, angle = 0) => {
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  if (k !== 1) c.scale(k, k);
};
const paint = (c: Context, alpha: number, mode?: GlobalCompositeOperation) => {
  c.save();
  c.globalAlpha *= clamp01(alpha);
  if (mode) c.globalCompositeOperation = mode;
};
const stops = (g: CanvasGradient, s: string[]) => {
  s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v));
  return g;
};
const gradient = (c: Context, x: number, y: number, w: number, h: number, ...s: string[]) =>
  stops(c.createLinearGradient(x, y, w, h), s);

function line(c: Context, x: number, y: number, u: number, v: number, col: Ink, w = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}

function arc(c: Context, x: number, y: number, r: number, col: Ink, w = 1, a = 0, b = tau) {
  if (r < 0.1 || a === b) return;
  c.beginPath();
  c.arc(x, y, r, a, b);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}

function fill(c: Context, path: Path2D, col: Ink) {
  c.fillStyle = col;
  c.fill(path);
}

function trace(c: Context, path: Path2D, col: Ink, w = 1) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke(path);
}

function dot(c: Context, x: number, y: number, r: number, col: Ink) {
  if (r < 0.1) return;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = col;
  c.fill();
}
// Reuse a small radial texture for each light color.
const glows = new Map<string, HTMLCanvasElement>();

function halo(c: Context, x: number, y: number, r: number, col: string, opacity = 1, aspect = 1) {
  if (opacity < 0.003 || r <= 0) return;
  let tile = glows.get(col);
  if (!tile) {
    tile = document.createElement("canvas");
    tile.width = tile.height = 192;
    const q = tile.getContext("2d");
    if (!q) return;
    const g = q.createRadialGradient(96, 96, 0, 96, 96, 96);
    (
      [
        [0, "ff"],
        [0.11, "cb"],
        [0.3, "79"],
        [0.54, "36"],
        [0.77, "0d"],
        [1, "00"],
      ] as const
    ).forEach(([s, v]) => g.addColorStop(s, col + v));
    q.fillStyle = g;
    q.fillRect(0, 0, 192, 192);
    glows.set(col, tile);
  }
  const prev = c.globalAlpha;
  c.globalAlpha = prev * clamp01(opacity);
  c.drawImage(tile, x - r, y - r * aspect, 2 * r, 2 * r * aspect);
  c.globalAlpha = prev;
}

function flare(c: Context, x: number, y: number, rad: number, col = gilt, a = 1, rot = 0) {
  if (a <= 0.001 || rad <= 0) return;
  place(c, x, y, rad / 12, rot);
  c.globalAlpha *= clamp01(a);
  halo(c, 0, 0, 26, col, 0.44);
  halo(c, 0, 0, 10, col, 0.82);
  halo(c, 0, 0, 32, col, 0.71, 0.075);
  const star = new Path2D(
    "M0 -12 Q.55 -2 1.8 -1.35 Q3.3 -.38 14 0 Q3 .38 1.8 1.35 Q.55 2 0 12 Q-.55 2 -1.8 1.35 Q-3 .38 -14 0 Q-3 -.38 -1.8 -1.35 Q-.55 -2 0 -12",
  );
  fill(c, star, cream);
  dot(c, 0, 0, 1.9, "#ffffff");
  c.restore();
}

function jewel(c: Context, x: number, y: number, r: number) {
  const diamond = new Path2D("M0 -1 L.59 0 0 1 -.59 0Z");
  place(c, x, y, r);
  fill(
    c,
    diamond,
    gradient(c, -0.5, -1, 0.5, 1, "#e6ab63", "#fff9da", "#ae7c45", "#603a22", gilt, "#fffada"),
  );
  c.scale(0.56, 0.64);
  fill(c, diamond, "#5e382d");
  c.scale(0.52, 0.56);
  fill(c, diamond, gilt);
  c.restore();
}

function dust(
  c: Context,
  x: number,
  y: number,
  r: number,
  t: number,
  n: number,
  color: string,
  seed: number,
) {
  if (t <= 0 || t >= 1) return;
  for (let j = 0; j < n; j++) {
    const k = seed + j * 4.32,
      start = 0.23 * particleSeed(k),
      age = step(t, start, 0.55 + particleSeed(k + 5) * 0.45);
    if (age <= 0 || age >= 1) continue;
    const a = tau * particleSeed(k + 2),
      rr =
        r * (0.33 + 0.36 * particleSeed(k + 1) + ease(age, 0, 1) * (0.33 + 0.32 * particleSeed(k + 3)));
    const u = x + cos(a + age * 0.07) * rr,
      v = y + sin(a) * rr - r * age * (0.18 + particleSeed(k + 4) * 0.36);
    const v0 = particleSeed(k + 21),
      amp = sin(age * Math.PI) * (0.38 + 0.55 * (0.5 + 0.5 * cos(age * 11 + j))) * (0.6 + v0 * 0.4);
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * amp;
    halo(c, u, v, 3 + v0 * 4, color, 0.52);
    dot(c, u, v, 0.43 + v0 ** 3 * 1.04, cream);
    if (j % 9 === 1) flare(c, u, v, 4.2, color, 0.9, 0.13);
    c.globalAlpha = alpha;
  }
}

function bevel(c: Context, r = 62) {
  return gradient(
    c,
    -r * 0.6,
    -r,
    r * 0.53,
    r,
    "#a26a43",
    "#fff8cb",
    "#cd9352",
    "#774624",
    "#ffd293",
    "#fff4d8",
    "#a96d37",
  );
}

export function drawTurnThread(c: Context, t: number, a: TurnPortrait, b: TurnPortrait, round?: Point) {
  // The old gold marker contracts; a hammered line in the existing track leads into the next arch.
  const scale = Math.min(1.2, b.w / 56);
  const alpha = bell(t, 0.002, 0.07, 0.63, 1);
  if (alpha < 0.001) return;
  paint(c, alpha, "lighter");
  const along = smooth(t, 0.01, 0.412),
    u = lerp(a.x, b.x, along),
    y = a.foot;
  const dir = Math.sign(b.x - a.x) || 1,
    tail = lerp(a.x, b.x, smooth(t, 0.12, 0.58));
  const thick = 1.6;
  if (Math.abs(tail - u) > 0.2) {
    const shine = gradient(c, tail, y, u, y, "#b8651e00", "#eb9d4c82", cream);
    line(c, tail, y, u, y, shine, thick);
    line(c, tail, y + 1.5, u, y + 1.5, shine, 0.42);
  }
  const sb = bell(t, 0.005, 0.11, 0.44, 0.67);
  flare(c, u, y, 13, gilt, sb);
  {
    const head = lerp(a.x, b.x, smooth(t, 0.03, 0.43)),
      drag = lerp(a.x, b.x, smooth(t, 0.19, 0.61));
    const spanY = a.y + 0.03 * a.h;
    const source = bell(t, 0.002, 0.07, 0.14, 0.42);
    flare(c, a.x, y, 7, gilt, source);
    for (const s of [-1, 1]) {
      const burn = smooth(t, 0.0, 0.32);
      const z = lerp(a.x + s * a.w * 0.45, a.x, burn);
      line(c, z, y, a.x, y, gradient(c, z, y, a.x, y, amber + "00", cream), 0.96);
    }
    for (let j = 0; j < 2; j++) {
      const chord = 1.5 + 3 * j;
      const path = new Path2D();
      path.moveTo(tail, y);
      path.quadraticCurveTo((tail + u) / 2, y + (j === 0 ? -2 : 2) * chord, u, y);
      if (Math.abs(tail - u) > 0.4)
        trace(
          c,
          path,
          gradient(c, tail, y, u, y, "#b8651e00", "#eb9d4c82", cream),
          j === 0 ? 0.85 : 0.58,
        );
    }
    for (let j = 0; j < 2; j++) {
      const col = j === 0 ? amber : cream;
      const px = head - dir * a.w * 0.45,
        py = drag + dir * a.w * 0.45;
      line(
        c,
        px,
        spanY + j * 1.8,
        py,
        spanY + j * 1.8,
        gradient(c, px, spanY, py, spanY, "#e28f4400", col + "cb", "#e28f4400"),
        0.84,
      );
    }
    for (let i = 0; i < 16; i++) {
      const tt = step(t, particleSeed(i) * 0.27, 0.53 + particleSeed(i + 24) * 0.36);
      const q = lerp(a.x, b.x, smooth(tt)),
        h = sin(tt * Math.PI);
      const v = y - h * (4 + 22 * particleSeed(i + 38));
      halo(c, q, v, 3.8, amber, h * 0.6);
      dot(c, q, v, h * 0.78, cream);
    }
  }
  const mark = bell(t, 0.214, 0.4, 0.66, 1),
    p = ease(t, 0.268, 0.71);
  if (mark > 0.001) {
    halo(c, b.x, b.y, 0.86 * b.h, amber, mark * 0.26);
    // Trace both halves of the arch, then sweep across the portrait.
    for (const s of [-1, 1]) {
      place(c, b.x, b.y);
      c.scale(s * b.w, b.h);
      const path = new Path2D(
        "M.338 .442 Q.459 .435 .46 .328 L.46 -.161 Q.451 -.319 .252 -.38 Q.043 -.431 0 -.49",
      );
      c.setLineDash([0.001 + 1.32 * p, 3]);
      c.globalAlpha *= mark;
      trace(c, path, "#faa95553", 0.051);
      trace(c, path, "#ffecb9", 0.013);
      c.restore();
    }
    {
      const q = step(t, 0.242, 0.8),
        x = b.x + (q - 0.5) * b.w * 1.68;
      place(c, b.x, b.y);
      c.beginPath();
      c.moveTo(0, -b.h * 0.44);
      c.quadraticCurveTo(b.w * 0.4, -b.h * 0.32, b.w * 0.42, -b.h * 0.16);
      c.lineTo(b.w * 0.42, b.h * 0.32);
      c.lineTo(-b.w * 0.42, b.h * 0.32);
      c.lineTo(-b.w * 0.42, -b.h * 0.16);
      c.quadraticCurveTo(-b.w * 0.4, -b.h * 0.32, 0, -b.h * 0.44);
      c.clip();
      const g = gradient(
        c,
        x - b.x - 19,
        9,
        x - b.x + 19,
        -9,
        "#fbd08b00",
        "#ffcf7730",
        "#fff3cf66",
        "#fbd08b00",
      );
      c.fillStyle = g;
      c.fillRect(-b.w * 0.5, -b.h * 0.5, b.w, b.h);
      c.restore();
    }
    flare(c, b.x, b.y - b.h * 0.456, 13 * scale, gilt, bell(t, 0.42, 0.61, 0.68, 1));
    flare(c, b.x, y, 9 * scale, gilt, bell(t, 0.27, 0.39, 0.48, 0.85));
    dust(c, b.x, b.y, b.w * 0.62, step(t, 0.22, 1), 21, gilt, 52);
  }
  c.restore();
  if (round) {
    const box = round;
    paint(c, bell(t, 0.02, 0.22, 0.59, 1), "lighter");
    halo(c, box.x, box.y, 32, gilt, 0.48);
    for (const s of [-1, 1]) {
      const x = box.x + s * 19;
      line(
        c,
        x,
        box.y - 16,
        x,
        box.y + 13,
        gradient(c, x, box.y - 16, x, box.y + 13, "#ffca7300", gilt, "#ffca7300"),
        0.8,
      );
      flare(c, x, box.y + 15 - 30 * ease(t, 0.1, 0.79), 6, amber, 0.85);
    }
    c.restore();
  }
}

function echo(c: Context, x: number, y: number, r: number, t: number, col: string, bright: string) {
  if (t <= 0 || t >= 1) return;
  paint(c, bell(t, 0, 0.18, 0.4, 1), "lighter");
  const q = ease(t, 0, 1),
    rad = r * (1.04 + q * 0.96);
  arc(c, x, y, rad, col + "ab", 0.45 + (1 - q) * 1.5);
  arc(c, x, y, rad + 2.6, col + "6b", 0.5);
  for (let j = 0; j < 2; j++) {
    const a = 2.1 + t + j * Math.PI;
    arc(c, x, y, rad, bright, 0.94, a, a + 0.23);
    halo(c, x + cos(a) * rad, y + sin(a) * rad, 9, col, 0.87);
  }
  c.restore();
}

function arrival(c: Context, t: number, g: Point, hue = gilt) {
  const alpha = bell(t, 0, 0.22, 0.41, 1);
  if (alpha < 0.001) return;
  paint(c, alpha, "lighter");
  const q = ease(t, 0, 0.72),
    rad = TOKEN_RADIUS * 1.19;
  for (const j of [1, -1]) {
    const u = -Math.PI * 0.5 * j + q * 0.35;
    arc(c, g.x, g.y, rad, hue + "9e", 2, u, u + q * 3.13);
    arc(c, g.x, g.y, rad + 1.2, cream + "cc", 0.72, u, u + q * 3.13);
    flare(c, g.x + cos(u + q * 3.13) * rad, g.y + sin(u + q * 3.13) * rad, 8, hue, 0.85);
  }
  c.restore();
}

export function drawAstrolabe(c: Context, t: number) {
  const g = { x: SEAL_SIZE / 2, y: SEAL_SIZE / 2 };
  if (t <= 0 || t >= 1) return;
  const appear = ease(t, 0, 0.29),
    lock = ease(t, 0.045, 0.58),
    fade = 1 - smooth(t, 0.61, 1),
    shine = bell(t, 0.02, 0.28, 0.46, 0.78);
  const radius = TOKEN_RADIUS * (2.45 + 0.53 * (1 - lock) - 0.6 * smooth(t, 0.71, 0.99));
  paint(c, appear * fade);
  halo(c, g.x, g.y, TOKEN_RADIUS * 3.6, "#0e0716", 0.82);
  halo(c, g.x, g.y, TOKEN_RADIUS * 2.9, "#e29a42", shine * 0.7);
  // Twin arcs start from the north point as the thread reaches the portrait.
  const sweep = smooth(t, 0, 0.33),
    az = -Math.PI * 0.5,
    open = sweep * Math.PI;
  if (sweep < 1) {
    for (const s of [-1, 1]) {
      const a0 = az + open * s;
      paint(c, 1 - sweep * 0.64, "lighter");
      flare(c, g.x + cos(a0) * radius, g.y + sin(a0) * radius, 11, amber, 0.96);
      c.restore();
    }
    c.beginPath();
    c.moveTo(g.x, g.y);
    c.arc(g.x, g.y, radius * 1.72, az - open, az + open);
    c.closePath();
    c.clip();
  }
  place(c, g.x, g.y, radius / 64);
  const gold = bevel(c);
  arc(c, 0, 0, 60, "#140c14c2", 7.4);
  arc(c, 0, 0, 60, "#664520", 5.7);
  arc(c, 0, 0, 60, "#2e1c21", 4);
  arc(c, 0, 0, 64, gold, 1.7);
  arc(c, 0, 0, 66.8, gilt + "a8", 0.8);
  arc(c, 0, 0, 56.6, gold, 1.2);
  arc(c, 0, 0, 49, gold, 1);
  place(c, 0, 0, 1, (1 - lock) * 1.06);
  for (let j = 0; j < 96; j++) {
    const major = j % 12 === 0,
      mid = j % 3 === 0;
    line(
      c,
      0,
      -62.2,
      0,
      major ? -54 : mid ? -57 : -59.6,
      major ? cream : mid ? gilt : "#f9c880bb",
      major ? 1.4 : mid ? 0.96 : 0.63,
    );
    if (major) {
      jewel(c, 0, -60.4, 5);
      dot(c, 0, -51.8, 1.2, cream);
    }
    c.rotate(tau / 96);
  }
  c.restore();
  place(c, 0, 0, 1, -1.45 * (1 - lock));
  const petal = new Path2D("M-16 -42 Q-9 -52 0 -56 Q9 -52 16 -42 Q9 -45 0 -38 Q-9 -45 -16 -42Z");
  for (let i = 0; i < 8; i++) {
    const beat = smooth(t, 0.1 + 0.02 * i, 0.45 + 0.02 * i);
    fill(c, petal, "#301c23a0");
    trace(c, petal, gold, 0.78);
    trace(c, new Path2D("M-14 -43 Q-6 -44 0 -53 Q6 -44 14 -43 M-6 -43 L0 -49 6 -43"), gilt, 0.6);
    dot(c, 0, -46, 1.65, beat > 0.2 ? cream : gilt);
    c.rotate(tau / 8);
  }
  c.restore();
  const point = new Path2D("M0 -15 L2 -4 7 0 3 6 0 10 -3 6 -7 0 -2 -4Z");
  for (let i = 0; i < 4; i++) {
    const size = 15 + (1 - lock) * 16;
    place(c, 0, -63 - size * 0.6);

    fill(c, point, "#34202a");
    trace(c, point, gilt, 1.1);
    jewel(c, 0, 0, 8.5);
    line(c, 0, -25, 0, -13, gradient(c, 0, -25, 0, -13, "#fff5cd00", gilt), 0.73);
    c.restore();
    c.rotate(tau / 4);
  }
  c.restore();
  paint(c, 1, "lighter");
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4;
    const ang = a + tau * 0.25 * (1 - lock);
    arc(c, g.x, g.y, radius, cream, 1, ang - 0.21, ang + 0.21);
    halo(c, g.x + cos(ang) * radius, g.y + sin(ang) * radius, 23, amber, 0.69);
    flare(
      c,
      g.x + cos(a) * radius * 1.13,
      g.y + sin(a) * radius * 1.13,
      8 * (0.68 + shine),
      gilt,
      shine + 0.16,
    );
  }
  c.restore();
  c.restore();
  echo(c, g.x, g.y, TOKEN_RADIUS * 1.7, step(t, 0.24, 0.92), amber, gilt);
  paint(c, 1, "lighter");
  dust(c, g.x, g.y, TOKEN_RADIUS * 2.58, t, 54, gilt, 29);
  c.restore();
  arrival(c, step(t, 0.11, 0.955), g);
  // Keep portraits and HP rings readable, even when the map is magnified.
  paint(c, 1, "destination-out");
  dot(c, g.x, g.y, TOKEN_RADIUS * 1.07, "#000");
  c.restore();
}
