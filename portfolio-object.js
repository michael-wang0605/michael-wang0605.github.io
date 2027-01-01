(() => {
  'use strict';
  // One field of particles that re-forms into a different object for each entry.
  // Shapes are generic drawings. Which entry uses which shape stays in the encrypted archive.
  const COUNT = 60000, DUST = 900, TAU = Math.PI * 2;
  const { sin, cos, PI, abs, sqrt, min, max, hypot, floor, atan2 } = Math;
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const random = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  /* ---- surfaces: every part maps (u, v) in the unit square to a point, or null for a gap ---- */
  const surf = (at, { b = 1, w = 1, grid = 40, glass = false } = {}) => ({ at, b, w, grid, glass });
  const place = (parts, fn) => [parts].flat(9).map(part => ({ ...part, at: (u, v) => { const p = part.at(u, v); return p && fn(p); } }));
  const move = (parts, x, y, z = 0) => place(parts, p => [p[0] + x, p[1] + y, p[2] + z]);
  const scale = (parts, x, y = x, z = x) => place(parts, p => [p[0] * x, p[1] * y, p[2] * z]);
  const turn = (parts, axis, angle) => {
    const c = cos(angle), s = sin(angle), i = (axis + 1) % 3, j = (axis + 2) % 3;
    return place(parts, p => { const q = [...p]; q[i] = p[i] * c - p[j] * s; q[j] = p[i] * s + p[j] * c; return q; });
  };
  const along = points => t => {
    const x = min(.99999, max(0, t)) * (points.length - 1), i = floor(x);
    return points[i].map((value, k) => mix(value, points[i + 1][k], x - i));
  };
  const sphere = (r = 1, options) => surf((u, v) => [r * sin(v * PI) * cos(u * TAU), r * cos(v * PI), r * sin(v * PI) * sin(u * TAU)], options);
  const lathe = (profile, options) => { const at = along(profile); return surf((u, v) => { const [r, y] = at(v); return [r * cos(u * TAU), y, r * sin(u * TAU)]; }, options); };
  const tube = (path, r, options = {}) => {
    const at = typeof path === 'function' ? path : along(path);
    return surf((u, v) => {
      const p = at(v), a = at(max(0, v - .002)), b = at(min(1, v + .002));
      const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...t) || 1;
      const up = abs(t[1] / l) > .9 ? [1, 0, 0] : [0, 1, 0];
      let n = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]];
      const m = hypot(...n) || 1; n = n.map(x => x / m);
      const k = [(t[1] * n[2] - t[2] * n[1]) / l, (t[2] * n[0] - t[0] * n[2]) / l, (t[0] * n[1] - t[1] * n[0]) / l];
      return p.map((x, i) => x + r * (cos(u * TAU) * n[i] + sin(u * TAU) * k[i]));
    }, { w: max(1, .03 / r), ...options });
  };
  const ring = (r, thickness, options) => tube(t => [r * cos(t * TAU), r * sin(t * TAU), 0], thickness, options);
  const edge = (b, size = .05) => (u, v) => b * (min(u, 1 - u, v, 1 - v) < size ? 2.4 : .5);
  const box = (x, y, z, sx, sy, sz, { b = 1, ...options } = {}) => [0, 1, 2].flatMap(axis => [-1, 1].map(side => surf((u, v) => {
    const q = [0, 0, 0]; q[axis] = side; q[(axis + 1) % 3] = u * 2 - 1; q[(axis + 2) % 3] = v * 2 - 1;
    return [x + q[0] * sx / 2, y + q[1] * sy / 2, z + q[2] * sz / 2];
  }, { b: edge(b), grid: 14, ...options })));

  /* ---- flat outlines with thickness, from a signed distance ---- */
  const capsule = (ax, ay, bx, by, r) => (x, y) => { const dx = bx - ax, dy = by - ay, t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return hypot(x - ax - dx * t, y - ay - dy * t) - r; };
  const disc = (cx, cy, r) => (x, y) => hypot(x - cx, y - cy) - r;
  const either = (...f) => (x, y) => min(...f.map(g => g(x, y)));
  const without = (f, g) => (x, y) => max(f(x, y), -g(x, y));
  const outline = points => (x, y) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[i], [bx, by] = points[j];
      d = min(d, capsule(ax, ay, bx, by, 0)(x, y));
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -d : d;
  };
  const slab = (f, half, depth, { b = 1 } = {}) => {
    const layer = (z, rim) => surf((u, v) => {
      const x = (u * 2 - 1) * half, y = (v * 2 - 1) * half, d = f(x, y);
      return d < 0 && (!rim || d > -.022) ? [x, y, z] : null;
    }, { grid: 110, w: rim ? 1.3 : 1, b: rim ? b * 1.5 : (u, v) => b * (f((u * 2 - 1) * half, (v * 2 - 1) * half) > -.022 ? 1.7 : .7) });
    return [layer(-depth, false), layer(depth, false), ...[-.6, -.2, .2, .6].map(t => layer(depth * t, true))];
  };

  const shapes = {
    pentagon: () => {
      const radius = a => cos(PI / 5) / cos((((a - PI / 2) % (TAU / 5)) + TAU / 5) % (TAU / 5) - PI / 5);
      const wall = (r, h) => surf((u, v) => { const k = r * radius(u * TAU); return [k * cos(u * TAU), v * h, -k * sin(u * TAU)]; }, { grid: 90, b: (u, v) => v > .86 ? 1.9 : .75 });
      const parts = [1.12, .96, .8, .64, .48].flatMap(r => [wall(r, .2), wall(r - .09, .2), surf((u, v) => { const k = (r - .09 * v) * radius(u * TAU); return [k * cos(u * TAU), .2, -k * sin(u * TAU)]; }, { grid: 90, b: .8 })]);
      for (let i = 0; i < 5; i += 1) parts.push(...turn(box(.72, .1, 0, .7, .19, .05, { b: .8 }), 1, i * TAU / 5 + PI / 2));
      return { parts, pitch: .78, yaw: .1, scale: .98 };
    },
    temple: () => {
      const parts = [box(0, -.78, 0, 2.2, .09, 1.2), box(0, -.69, 0, 2.06, .09, 1.06), box(0, -.6, 0, 1.92, .09, .94), box(0, .42, 0, 1.84, .15, .86), box(0, -.07, -.16, 1.4, .88, .42, { b: .3 })];
      const column = lathe([[.105, -.555], [.105, -.51], [.08, -.49], [.068, .28], [.1, .31], [.1, .345]], { b: (u, v) => sin(u * TAU * 8) > -.2 ? 1.15 : .4, grid: 60 });
      for (let i = 0; i < 6; i += 1) parts.push(move(column, -.8 + i * .32, 0, .34));
      const gable = outline([[-.98, 0], [.98, 0], [0, .42]]);
      parts.push(move(slab(gable, 1, .43), 0, .5));
      parts.push(...[-1, 1].map(s => surf((u, v) => [s * u * 1.02, .93 - u * .43, (v - .5) * .94], { b: .6 })));
      return { parts, pitch: .16, yaw: -.42 };
    },
    terrain: () => {
      const height = (x, y) => .3 * sin(x * 2.1 + 1) * cos(y * 1.7 - .4) + .16 * sin(x * 4.3 - y * 3.1) + .07 * sin(x * 8.1 + y * 6.3) + .05 * cos(y * 9.7 - x * 3.3);
      const level = -.17;
      const land = surf((u, v) => { const r = sqrt(u) * 1.28, a = v * TAU, x = r * cos(a), z = r * sin(a); return [x, max(level, height(x, z)), z]; }, {
        grid: 90, b: (u, v) => { const r = sqrt(u) * 1.28, h = height(r * cos(v * TAU), r * sin(v * TAU)); return smooth(1.28, .8, r) * (h < level ? .28 : ((h + 2) * 15) % 1 < .24 ? 2.3 : .42); },
      });
      const corners = [-1, 1].flatMap(x => [-1, 1].map(z => [x * .34 + .1, z * .22])), wires = [];
      for (const [x, z] of corners) wires.push(tube([[x, .02, z], [x, .62, z]], .008, { b: 2 }));
      for (const y of [.02, .32, .62]) for (const [a, c] of [[0, 1], [2, 3], [0, 2], [1, 3]]) wires.push(tube([[corners[a][0], y, corners[a][1]], [corners[c][0], y, corners[c][1]]], .007, { b: 2 }));
      return { parts: [land, wires], pitch: .55, yaw: .3 };
    },
    houses: () => {
      const next = random(11), parts = [];
      for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) {
        const x = (i - 1) * .74, z = (j - 1) * .8, h = .3 + next() * .24, w = .42, d = .46, y = -.38;
        parts.push(box(x, y + h / 2, z, w, h, d, { b: .6 }));
        parts.push(...[-1, 1].map(s => surf((u, v) => [x + s * u * (w / 2 + .035), y + h + .19 - u * .21, z + (v - .5) * (d + .07)], { b: edge(1.15, .07), grid: 14 })));
        parts.push(...[-1, 1].map(s => surf((u, v) => { const k = (u - .5) * w; return [k, 0, 0] && v * .19 < .19 * (1 - abs(k) / (w / 2)) ? [x + k, y + h + v * .19, z + s * d / 2] : null; }, { b: .8, grid: 24 })));
        parts.push(...[-.1, .1].map(k => box(x + k, y + h * .55, z + d / 2 + .002, .08, .11, .012, { b: 1.5, w: 2 })));
        if (next() > .45) parts.push(box(x + .11, y + h + .17, z - .08, .05, .16, .05));
      }
      parts.push(surf((u, v) => [(u - .5) * 2.5, -.385, (v - .5) * 2.1], { b: (u, v) => .22 * smooth(.5, .25, max(abs(u - .5), abs(v - .5))) }));
      return { parts, pitch: .5, yaw: .55, scale: .84 };
    },
    telescope: () => {
      const barrel = turn([lathe([[.001, -.86], [.1, -.86], [.1, -.62], [.075, -.6], [.075, -.52], [.15, -.5], [.15, .1], [.18, .12], [.18, .82], [.22, .84], [.22, 1], [.19, 1], [.19, .86], [.001, .86]], { grid: 70 }), move(turn(ring(.152, .016, { b: 2 }), 0, PI / 2), 0, -.1), move(turn(ring(.224, .014, { b: 2 }), 0, PI / 2), 0, .95)], 2, -1.02);
      const legs = [0, 1, 2].map(i => { const a = i * TAU / 3 + .5; return tube([[0, .02, 0], [cos(a) * .62, -1.05, sin(a) * .62]], .03); });
      return { parts: [move(barrel, .02, .28), legs, move(sphere(.1), 0, .06), tube([[0, .06, 0], [0, -.42, 0]], .035)], pitch: .12, yaw: .4 };
    },
    brain: () => {
      const half = s => surf((u, v) => {
        const a = v * PI, o = u * TAU; let x = sin(a) * cos(o), y = cos(a), z = sin(a) * sin(o);
        const fold = abs(sin(5.2 * x + 3 * sin(3.1 * z + 2 * y)) * cos(5.6 * y + 2.6 * sin(3.4 * x + z * 2)) + .35 * sin(9 * z + 4 * y));
        const r = 1 - .1 * (1 - smooth(0, .42, fold)) ;
        x = x * .56 * r; y = (y * .7 - (y < 0 ? y * .16 : 0)) * r; z = z * .98 * r;
        return [s * max(.025, abs(x) * (x * s > 0 ? 1 : .1) + .03) , y + .1, z];
      }, { grid: 110, b: (u, v) => { const a = v * PI, o = u * TAU, x = sin(a) * cos(o), y = cos(a), z = sin(a) * sin(o); return .12 + 1.7 * smooth(0, .5, abs(sin(5.2 * x + 3 * sin(3.1 * z + 2 * y)) * cos(5.6 * y + 2.6 * sin(3.4 * x + z * 2)) + .35 * sin(9 * z + 4 * y))); } });
      const small = move(surf((u, v) => { const r = .3 + .012 * sin(v * 90); return [r * 1.35 * sin(v * PI) * cos(u * TAU), r * .8 * cos(v * PI), r * sin(v * PI) * sin(u * TAU)]; }, { grid: 80, b: (u, v) => sin(v * 90) > 0 ? 1.1 : .3 }), 0, -.42, -.58);
      return { parts: [half(1), half(-1), small, tube([[0, -.3, -.22], [0, -.62, -.34], [0, -.95, -.42]], .1)], pitch: .22, yaw: -1.05 };
    },
    hammer: () => {
      const handle = lathe([[.001, -1.08], [.1, -1.06], [.105, -.7], [.075, -.4], [.06, .5]], { grid: 60 });
      const head = turn(lathe([[.001, .6], [.16, .6], [.17, .57], [.17, .42], [.11, .38], [.11, .24], [.15, .2], [.15, -.14], [.001, -.14]], { grid: 60 }), 2, PI / 2);
      const claw = [-1, 1].map(s => surf((u, v) => { const t = v, a = u * TAU, r = mix(.13, .015, t * t); return [.12 + t * .62, .6 - t * t * .34 + cos(a) * r * .8, s * (.05 + t * .1) + sin(a) * r * .45]; }));
      return { parts: turn([scale(handle, 1, 1, .7), move(head, 0, .6), claw, box(0, .6, 0, .24, .32, .22)], 2, -.55), pitch: .12, yaw: .4 };
    },
    eye: () => {
      const front = (lon, lat, r) => [r * sin(lon) * cos(lat), r * sin(lat), r * cos(lon) * cos(lat)];
      const open = lon => .52 * max(0, cos(lon * 1.32)) ** .8;
      const ball = surf((u, v) => { const lon = (u - .5) * 2.4, lat = (v - .5) * 1.3; return abs(lat) < open(lon) + .02 && hypot(lon, lat * 1.02) > .47 ? front(lon, lat, 1) : null; }, { grid: 80, b: .5 });
      const iris = surf((u, v) => { const r = .2 + v * .27, a = u * TAU, lon = r * cos(a), lat = r * sin(a); return abs(lat) < open(lon) + .02 ? front(lon, lat, 1.01 - .05 * (1 - v)) : null; }, { grid: 110, w: 1.6, b: (u, v) => v > .9 ? .5 : .5 + 1.7 * abs(sin(u * TAU * 23 + 2 * sin(u * 90))) * (1 - .5 * v) });
      const glint = move(sphere(.05, { b: 3, w: 2 }), -.13, .15, .99);
      const lid = s => surf((u, v) => { const lon = (u - .5) * 2.36, edgeAt = open(lon), lat = s * (edgeAt + v * (.62 - edgeAt * .45)); return front(lon, lat, 1.06 + .05 * sin(v * PI)); }, { grid: 80, b: (u, v) => (v < .05 ? 2.4 : (s > 0 && v > .42 && v < .48) ? .1 : .8 * smooth(1, .15, v)) * smooth(.5, .4, abs(u - .5)) });
      const lashes = Array.from({ length: 30 }, (_, i) => { const lon = -1 + i * 2 / 29, lat = open(lon), a = front(lon, lat, 1.07); return tube(t => [a[0] * (1 + .12 * t) + lon * .07 * t, a[1] + .24 * t * t + .02 * t, a[2] + .16 * sin(t * PI / 2)], .006, { b: 1.5 }); });
      return { parts: move([ball, iris, glint, lid(1), lid(-1), lashes], 0, 0, -.45), pitch: .04, yaw: -.12, scale: 1.02, sway: .16 };
    },
    cell: () => {
      const wobble = (a, o) => 1 + .035 * sin(3 * o + 2 * a) + .025 * sin(5 * a - o);
      const skin = r => surf((u, v) => { const a = v * PI, o = u * TAU, k = r * wobble(a, o), p = [k * sin(a) * cos(o), k * cos(a) * .92, k * sin(a) * sin(o)]; return p[0] > -.15 && p[2] > 0 && p[1] > -.42 ? null : p; }, { b: r > 1 ? 1.15 : .5, grid: 80 });
      const mitochondrion = (x, y, z, a, b) => move(turn(turn([surf((u, v) => { const t = v * 2 - 1, r = .115 * sqrt(max(0, 1 - t ** 6)); return [t * .26, r * cos(u * TAU), r * sin(u * TAU)]; }, { b: (u, v) => sin(v * 50) > .1 ? 2.6 : .4, w: 2 })], 2, a), 1, b), x, y, z);
      const dots = random(5), grains = Array.from({ length: 26 }, () => { const o = dots() * 1.5 + .1, r = .45 + dots() * .4; return move(sphere(.022, { b: 1.4 }), r * cos(o) * .9, -.32 + dots() * .85, r * sin(o) * .8); });
      return { parts: [skin(1.06), skin(.99), move([sphere(.36, { b: 1.1, w: 1.5 })], -.12, .02, .12), move(sphere(.13, { b: 2 }), .06, .1, .4), mitochondrion(.5, .34, .3, .5, .4), mitochondrion(.56, -.2, .42, -.4, -.5), mitochondrion(.12, -.3, .7, .2, .3), mitochondrion(.02, .6, .34, -.3, .2), grains], pitch: .2, yaw: -.42 };
    },
    lattice: () => {
      const parts = [], s = .56;
      for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) {
        const p = [x * s, y * s, z * s]; parts.push(move(sphere((x + y + z) % 2 ? .1 : .165, { b: (x + y + z) % 2 ? 1.6 : .95, grid: 16 }), ...p));
        for (let k = 0; k < 3; k += 1) if ([x, y, z][k] < 1) { const q = [...p]; q[k] += s; parts.push(tube([p, q], .02, { b: .8 })); }
      }
      return { parts, pitch: .36, yaw: .55, scale: 1.12 };
    },
    flask: () => {
      const glass = lathe([[.001, -.86], [.68, -.86], [.76, -.78], [.72, -.66], [.2, .42], [.19, .86], [.25, .9], [.25, .94]], { glass: true, b: 1.2, grid: 70 });
      const wave = (x, z) => -.22 + .03 * sin(x * 7 + z * 3);
      const top = surf((u, v) => { const r = sqrt(u) * .49, x = r * cos(v * TAU), z = r * sin(v * TAU); return [x, wave(x, z), z]; }, { b: 1.4 });
      const body = lathe([[.001, -.82], [.66, -.82], [.72, -.76], [.68, -.66], [.485, -.24]], { b: .42 });
      const next = random(9), bubbles = Array.from({ length: 16 }, (_, i) => move(sphere(.02 + next() * .035, { b: 1.8 }), (next() - .5) * .34, -.12 + i * .08, (next() - .5) * .28));
      return { parts: [glass, top, body, bubbles, move(turn(ring(.25, .014, { b: 1.8 }), 0, PI / 2), 0, .94)], pitch: .2, yaw: .2, scale: 1.05 };
    },
    blocks: () => {
      // Cubes with a visible seam; faces hidden by a neighbour are left out.
      const k = .27, cells = new Map(), put = (x, y, z, b) => cells.set([x, y, z].join(), [x, y, z, b]);
      for (let x = -2; x <= 2; x += 1) for (let z = -2; z <= 2; z += 1) if (abs(x) + abs(z) < 4) put(x, 0, z, .75);
      put(2, 1, 1, .95); put(1, 1, 2, .95);
      for (let y = 1; y < 4; y += 1) put(0, y, 0, 1.25);
      for (let x = -1; x <= 1; x += 1) for (let z = -1; z <= 1; z += 1) { put(x, 4, z, 1.1); if (abs(x) + abs(z) < 2) put(x, 5, z, 1.25); }
      const parts = [...cells.values()].flatMap(([x, y, z, b]) => box(x * k, y * k - .7, z * k, k * .93, k * .93, k * .93, { b, grid: 12 }).filter((_, face) => {
        const step = [0, 0, 0]; step[floor(face / 2)] = face % 2 ? 1 : -1;
        return !cells.has([x + step[0], y + step[1], z + step[2]].join());
      }));
      return { parts, pitch: .36, yaw: .62, sway: .3 };
    },
    wrench: () => {
      const f = without(without(either(capsule(-.62, 0, .6, 0, .115), disc(.72, 0, .3), disc(-.74, 0, .25)), capsule(.78, 0, 1.3, .16, .135)), disc(-.74, 0, .135));
      const groove = capsule(-.36, 0, .32, 0, .055);
      const parts = slab(without(f, groove), 1.08, .075).concat(slab(groove, .5, .045, { b: .5 }));
      return { parts: turn(parts, 2, .78), pitch: .1, yaw: .45, scale: 1.12 };
    },
    lure: () => {
      const profile = [...Array.from({ length: 30 }, (_, i) => { const t = i / 29; return [.03 + .185 * sin(PI * t ** .8 * .62) ** 1.2, -.78 + t * 1.3]; }), [.2, .55], [.17, .55], [.1, .47], [.001, .44]];
      const body = scale(turn(lathe(profile, { grid: 80, b: (u, v) => v > .86 ? 1.9 : (sin(v * 70) * sin(u * TAU * 6) > .15 && v < .66 ? 1.9 : .55) }), 2, -PI / 2), 1.3, 1.3, 1.15);
      const hook = [0, 1, 2].map(i => turn(tube(t => t < .5 ? [0, -t * .5, 0] : [.09 - .09 * cos((t - .5) * TAU * .72), -.25 - .09 * sin((t - .5) * TAU * .72), 0], .012, { b: 1.8 }), 1, i * TAU / 3));
      const water = surf((u, v) => { const r = .1 + v * 1.3, a = u * TAU, x = r * cos(a), z = r * sin(a); const e = hypot(x / 1.25, z); return hypot(x / .86, z / .27) < 1 ? null : [x, .03 * sin(e * 24) * smooth(1.35, .2, e) - .12, z]; }, { grid: 120, b: (u, v) => { const r = .1 + v * 1.3, e = hypot(r * cos(u * TAU) / 1.25, r * sin(u * TAU)); return smooth(1.12, .3, e) * (sin(e * 24) > .3 ? 1.7 : .16); } });
      return { parts: [body, move(sphere(.07, { b: 2.4, w: 2 }), .52, .13, .22), move(sphere(.07, { b: 2.4, w: 2 }), .52, .13, -.22), move(scale(hook, 1.5), .1, -.3), move(scale(hook, 1.5), -.9, -.02), move(ring(.045, .012), .78, .06), tube(t => [.82 + t * .75, .06 + t * t * 1.25, 0], .005, { b: 1.4 }), water], pitch: .3, yaw: -.45, scale: 1.05 };
    },
    arm: () => {
      const joint = (x, y, r = .15) => move([turn(lathe([[.001, -.17], [r, -.17], [r, .17], [.001, .17]], { b: .9 }), 0, PI / 2), move(ring(r, .013, { b: 2 }), 0, 0, .17), move(ring(r * .5, .01, { b: 2 }), 0, 0, .172)], x, y);
      const link = (a, b, r1, r2) => tube([a, b], (r1 + r2) / 2, { b: (u, v) => abs(v - .22) < .02 || abs(v - .8) < .02 ? 2.2 : .75 });
      const a = [-.5, -.42, 0], b = [-.22, .46, 0], c = [.54, .3, 0], d = [.7, -.12, 0];
      return { parts: [move(lathe([[.001, -.9], [.42, -.9], [.42, -.8], [.3, -.76], [.24, -.6], [.24, -.48], [.001, -.48]]), -.5, 0), joint(-.5, -.42, .19), link(a, b, .11, .11), joint(-.22, .46, .17), link(b, c, .09, .08), joint(.54, .3, .12), link(c, d, .06, .06), box(.72, -.17, 0, .3, .07, .16), box(.61, -.31, 0, .035, .24, .11), box(.83, -.31, 0, .035, .24, .11), box(.72, -.4, 0, .16, .16, .16, { b: 1.5 }),
        surf((u, v) => { const r = sqrt(v) * 1.25; return [r * cos(u * TAU), -.905, r * sin(u * TAU)]; }, { b: (u, v) => .3 * smooth(1, .1, v), grid: 60 })], pitch: .2, yaw: -.35, scale: 1.05 };
    },
    badge: () => {
      const card = (x, y) => { const qx = abs(x) - .36, qy = abs(y) - .52; return hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - .07; };
      const slot = capsule(-.09, .5, .09, .5, .025);
      const light = [move(sphere(.13, { b: 2.6, w: 2 }), 0, .1, .02), ...[.25, .36, .47].map((r, i) => move(ring(r, .008, { b: 1.9 - i * .4 }), 0, .1, .055))];
      const strap = [-1, 1].map(s => surf((u, v) => [s * (.01 + v * .34) + (u - .5) * .09, .54 + v * .68, -.1 * v], { b: edge(.9, .12), w: 1.4 }));
      const lines = [-.2, -.29, -.38].map((y, i) => tube([[-.26, y - .08, .05], [.26 - i * .16, y - .08, .05]], .013, { b: 1.6 }));
      return { parts: move([slab(without(card, slot), .62, .035, { b: .75 }), light, strap, lines], 0, -.22), pitch: .06, yaw: -.5, scale: 1.12 };
    },
    state: () => {
      const map = [[-85.61, 34.98], [-83.11, 35], [-83.35, 34.71], [-82.9, 34.48], [-82.55, 33.95], [-81.95, 33.48], [-81.49, 33.01], [-81.42, 32.7], [-81.12, 32.12], [-80.89, 32.03], [-81.15, 31.7], [-81.3, 31.25], [-81.45, 30.71], [-82.05, 30.75], [-82.05, 30.36], [-82.21, 30.57], [-83.5, 30.65], [-84.86, 30.71], [-85, 31], [-85.07, 31.55], [-85.06, 32.1], [-84.96, 32.42], [-85.18, 32.87]].map(([x, y]) => [(x + 83.3) * .84 * .4, (y - 32.7) * .4]);
      const inside = outline(map), next = random(31), pins = [];
      while (pins.length < 150) { const x = next() * 2 - 1, y = next() * 2 - 1; if (inside(x, y) < -.05) pins.push(tube([[x, y, .06], [x, y, .2]], .006, { b: .9 }), move(sphere(.02, { b: 2.4, w: 2 }), x, y, .21)); }
      return { parts: turn([slab(inside, 1, .06, { b: .8 }), pins], 0, -.62), pitch: .06, yaw: -.3, scale: 1.08 };
    },
    lens: () => {
      const height = (x, z) => .05 * sin(x * 9 + 2 * sin(z * 5)) * cos(z * 8) + .16 * Math.exp(-((x + .2) ** 2 + (z - .05) ** 2) * 14);
      const skin = surf((u, v) => { const r = sqrt(u) * 1.15, x = r * cos(v * TAU), z = r * sin(v * TAU); return [x, height(x, z) - .5, z]; }, { grid: 90, b: (u, v) => { const r = sqrt(u) * 1.15, x = r * cos(v * TAU), z = r * sin(v * TAU); return smooth(1.15, .5, r) * (hypot(x + .2, z - .05) < .25 ? 1.8 : .55); } });
      const glass = turn([ring(.46, .045, { b: 1.4 }), surf((u, v) => { const r = sqrt(u) * .43; return [r * cos(v * TAU), r * sin(v * TAU), .04 * (1 - u)]; }, { glass: true, b: .5 }), tube([[.36, -.36, 0], [.84, -.84, 0]], .055, { b: 1 })], 0, -.75);
      return { parts: [skin, move(glass, -.12, .3, .15)], pitch: .4, yaw: .2, scale: 1.05 };
    },
    book: () => {
      const lift = t => .2 * sin(PI * t ** .55) + .05 * (1 - t);
      const page = s => [
        surf((u, v) => [s * u * .98, lift(u), (v - .5) * 1.36], { grid: 110, w: 1.3, b: (u, v) => { const row = (v - .1) * 17; return u > .13 && u < (.86 - .2 * abs(sin(floor(row) * 5.1))) && v > .1 && v < .9 && row % 1 < .42 ? 1.9 : .42; } }),
        ...[-1, 1].map(e => surf((u, v) => [s * u * .98, lift(u) - v * (lift(u) + .1), e * .68], { b: (u, v) => sin(v * 40) > 0 ? 1.1 : .3 })),
        surf((u, v) => [s * .98, lift(1) - v * (lift(1) + .1), (u - .5) * 1.36], { b: 1 }),
        box(s * .52, -.12, 0, 1.06, .035, 1.46, { b: .9 }),
      ];
      return { parts: [page(1), page(-1)], pitch: .72, yaw: .3, scale: 1.05 };
    },
    drop: () => {
      const profile = Array.from({ length: 40 }, (_, i) => { const t = i / 39, y = 1.05 - 1.85 * t; return [.66 * sin(PI * t ** 1.75) ** .92 + .001, y]; });
      const discCell = lathe([[.001, .025], [.06, .035], [.12, .06], [.165, .035], [.17, 0], [.165, -.035], [.12, -.06], [.06, -.035], [.001, -.025]], { b: 1.3, grid: 24 });
      const next = random(23), cells = [[0, -.42, .1], [.28, -.2, .05], [-.29, -.24, .12], [.02, -.02, .2], [-.14, -.56, -.2], [.26, -.55, -.05], [-.12, .22, 0], [.1, .42, .02]].map(p => move(turn(turn(discCell, 0, next() * 2.4), 2, next() * 2), ...p));
      return { parts: [lathe(profile, { glass: true, b: 1.35, grid: 80 }), cells], pitch: .08, yaw: 0, scale: 1.08 };
    },
    pan: () => {
      const pan = lathe([[.001, -.1], [.68, -.1], [.76, .08], [.79, .08], [.7, -.14], [.001, -.14]], { grid: 80, b: (u, v) => v > .42 && v < .56 ? 1.9 : .2 });
      const egg = (x, z, k, a) => { const edgeAt = o => k * (.27 + .035 * sin(3 * o + a) + .025 * sin(5 * o + a * 2)); return [
        surf((u, v) => { const r = v * edgeAt(u * TAU); return [x + r * cos(u * TAU), -.085 + .035 * sqrt(1 - v * v), z + r * sin(u * TAU)]; }, { b: (u, v) => v > .9 ? 2 : 1.05, w: 1.5 }),
        surf((u, v) => { const a2 = v * PI / 2; return [x + .1 * sin(a2) * cos(u * TAU), -.05 + .085 * cos(a2), z + .1 * sin(a2) * sin(u * TAU)]; }, { b: 2.2, w: 2 })]; };
      return { parts: move([pan, egg(-.24, .14, 1.05, 1), egg(.27, -.1, .95, 3), tube([[.76, .04, 0], [1, .1, 0], [1.55, .16, 0]], .055)], -.32, 0), pitch: .8, yaw: .45, scale: 1.08 };
    },
    fingerprint: () => {
      const phase = (x, y) => { const bend = y + .16 * sin(x * 2.4) + .42 * x * x; return 56 * hypot(x * 1.28, (bend + .05) * (bend > -.05 ? .82 : .62)) + 1.6 * sin(4 * y + 5 * x) + 1.1 * sin(9 * x - 3 * y); };
      const gaps = (x, y) => sin(23 * x + 17 * y + 4 * sin(9 * y)) > -.93;
      const print = surf((u, v) => { const x = (u * 2 - 1) * .8, y = (v * 2 - 1) * 1.05, d = hypot(x / .74, y / 1); return d < 1 && sin(phase(x, y)) > .05 && gaps(x, y) ? [x, y, .3 * sqrt(1 - d * d * .85) - .15] : null; }, { grid: 170, b: (u, v) => { const x = (u * 2 - 1) * .8, y = (v * 2 - 1) * 1.05; return 1.5 * smooth(1.02, .72, hypot(x / .74, y)); } });
      return { parts: turn(print, 2, -.14), pitch: 0, yaw: -.3, scale: 1.12 };
    },
    turntable: () => {
      const record = surf((u, v) => { const r = .22 + v * .46; return [r * cos(u * TAU) - .16, .1, r * sin(u * TAU)]; }, { grid: 120, w: 1.4, b: (u, v) => (sin(v * 60) > 0 ? .5 : .08) * (.35 + 4 * abs(cos(u * TAU + .6)) ** 10) });
      const label = surf((u, v) => { const r = .03 + v * .16; return [r * cos(u * TAU) - .16, .105, r * sin(u * TAU)]; }, { b: 1.7 });
      return { parts: [box(0, -.05, 0, 1.9, .16, 1.5, { b: .55 }), move(lathe([[.7, .03], [.72, .05], [.72, .085], [.69, .095]], { b: 1.6 }), -.16, 0), record, label, tube([[-.16, .09, 0], [-.16, .17, 0]], .014, { b: 2 }), move(lathe([[.001, .2], [.09, .2], [.1, .03]], { b: 1.1 }), .74, 0, -.5), tube([[.74, .22, -.62], [.74, .22, -.4], [.72, .2, .16], [.46, .13, .42]], .018, { b: 2.2 }), box(.44, .125, .44, .08, .035, .13, { b: 2 }), ...[.18, .36, .54].map(z => move(lathe([[.001, .08], [.045, .08], [.045, .03]], { b: 1.8 }), .82, 0, z))], pitch: .72, yaw: .35, scale: 1.05 };
    },
    scissors: () => {
      const blade = s => {
        const shape = outline([[-.065, -.12], [.075, -.12], [.085, .3], [.012, 1.12], [-.045, .4]]);
        return turn([scale(move(slab(shape, 1.14, .018), 0, 0, s * .024), s, 1, 1), tube([[0, -.08, s * .024], [s * .03, -.32, 0], [s * .13, -.5, 0]], .045), scale(move(ring(.2, .042, { b: 1.1 }), s * .24, -.7, 0), 1, 1.12, 1)], 2, s * .24);
      };
      return { parts: turn(move([blade(1), blade(-1), turn(lathe([[.001, .07], [.05, .07], [.055, .05], [.055, -.07]], { b: 2 }), 0, PI / 2)], 0, -.12), 2, -.45), pitch: .08, yaw: .38, scale: 1.1 };
    },
    crowd: () => {
      const next = random(17), figure = h => [lathe([[.05, 0], [.075, .02], [.085, .2], [.12, .42], [.13, .54], [.085, .61], [.04, .63], [.04, .66]].map(([r, y]) => [r, y * h]), { b: 1.25, grid: 22 }), move(sphere(.082, { b: 2, grid: 14 }), 0, .735 * h, 0)];
      const parts = [];
      for (let row = 0; row < 3; row += 1) { const n = 3 + row * 2; for (let i = 0; i < n; i += 1) { const a = (i / (n - 1) - .5) * 2.1, r = .55 + row * .42; parts.push(move(scale(figure(.95 + next() * .22), .92, 1.12, .75), r * sin(a) * .86, -.42, .7 - r * cos(a))); } }
      parts.push(surf((u, v) => { const r = sqrt(v) * 1.35; return [r * cos(u * TAU), -.425, r * sin(u * TAU)]; }, { b: (u, v) => .26 * smooth(1, .2, v), grid: 60 }));
      return { parts, pitch: .3, yaw: .25, scale: .98 };
    },
    ball: () => {
      const seam = t => { const o = t * TAU; return [.75 * sin(o) - .25 * sin(3 * o), .75 * cos(o) + .25 * cos(3 * o), .866 * sin(2 * o)]; };
      const stitches = Array.from({ length: 96 }, (_, i) => {
        const t = i / 96, p = seam(t), q = seam((t + .004) % 1), f = p.map((x, k) => q[k] - x), l = hypot(...f), d = f.map(x => x / l);
        const side = [p[1] * d[2] - p[2] * d[1], p[2] * d[0] - p[0] * d[2], p[0] * d[1] - p[1] * d[0]];
        return [-1, 1].map(s => { const end = p.map((x, k) => x + s * side[k] * .085 + d[k] * .04), m = hypot(...end); return tube([p.map(x => x * 1.005), end.map(x => x / m * 1.012)], .0085, { b: 2.6 }); });
      });
      return { parts: scale([sphere(1, { b: .62 }), tube(seam, .009, { b: .5 }), stitches], .94), pitch: .25, yaw: .75 };
    },
    saddle: () => {
      const line = x => abs(((x * 7 + 70) % 1) - .5) > .43;
      const at = (u, v) => { const r = sqrt(u) * 1.15; return [r * cos(v * TAU), r * sin(v * TAU)]; };
      const sheet = surf((u, v) => { const [x, z] = at(u, v); return [x, .52 * (x * x - z * z), z]; }, { grid: 110, b: (u, v) => { const [x, z] = at(u, v); return smooth(1.18, .85, hypot(x, z)) * (line(x) || line(z) ? 1.9 : .3); } });
      return { parts: [sheet, move(sphere(.045, { b: 3, w: 3 }), 0, .03, 0)], pitch: .48, yaw: .6 };
    },
    hourglass: () => {
      const glass = lathe(Array.from({ length: 61 }, (_, i) => { const y = .84 - i * .028; return [.045 + .47 * smooth(0, .62, abs(y)) - .05 * smooth(.7, .86, abs(y)), y]; }), { glass: true, b: 1.1, grid: 70 });
      const posts = [0, 1, 2].map(i => { const a = i * TAU / 3 + .3; return tube([[.6 * cos(a), -.86, .6 * sin(a)], [.6 * cos(a), .86, .6 * sin(a)]], .03, { b: .9 }); });
      const plate = y => lathe([[.001, y - .05], [.7, y - .05], [.72, y], [.7, y + .05], [.001, y + .05]], { b: .9 });
      return { parts: [glass, posts, plate(.9), plate(-.9), lathe([[.03, .06], [.09, .16], [.24, .31], [.001, .24]], { b: 1.6 }), lathe([[.001, -.36], [.42, -.7], [.44, -.84]], { b: 1.6 }), tube([[0, .06, 0], [0, -.4, 0]], .011, { b: 2.4 })], pitch: .16, yaw: .2 };
    },
  };

  /* ---- sampling: spread particles evenly over the visible area of every part ---- */
  function pack(points, view) {
    // Ordering by height keeps neighbours together, so one object pours into the next.
    points.sort((a, b) => a[8] - b[8]);
    const position = new Float32Array(COUNT * 4), normal = new Float32Array(COUNT * 3);
    points.forEach((p, i) => { position.set([p[0], p[1], p[2], p[6]], i * 4); normal.set([p[3], p[4], p[5]], i * 3); });
    return { position, normal, pitch: view.pitch || 0, yaw: view.yaw || 0, scale: view.scale || 1, sway: view.sway ?? .42 };
  }
  function dust(points, next) {
    while (points.length < COUNT) {
      const a = next() * TAU, y = next() * 2 - 1, r = 1.15 + next() ** 2 * .9, k = sqrt(1 - y * y) * r;
      points.push([k * cos(a), y * r * .85, k * sin(a), 0, 0, 0, -.12 - next() * .5, 0, next() * 2 - 1]);
    }
  }
  function build(name) {
    const view = shapes[name](), parts = [view.parts].flat(9), next = random(97);
    const measured = parts.map(part => {
      const n = part.grid, sum = new Float64Array(n * n + 1), points = [];
      for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) points.push(part.at(min(i / n, .99999), min(j / n, .99999)));
      for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
        const k = j * n + i, a = points[j * (n + 1) + i], b = points[j * (n + 1) + i + 1], c = points[(j + 1) * (n + 1) + i];
        let area = 0;
        if (a && b && c) { const x = [0, 1, 2].map(q => b[q] - a[q]), y = [0, 1, 2].map(q => c[q] - a[q]); area = hypot(x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]); }
        sum[k + 1] = sum[k] + area;
      }
      return { part, sum, total: sum[n * n] };
    });
    const whole = measured.reduce((t, m) => t + m.total * m.part.w, 0), points = [];
    for (const { part, sum, total } of measured) {
      const wanted = floor((COUNT - DUST) * total * part.w / whole), n = part.grid;
      let cell = 0;
      for (let i = 0; i < wanted; i += 1) {
        const target = (i + .5) / wanted * total;
        while (cell < n * n - 1 && sum[cell + 1] < target) cell += 1;
        let u, v, p = null;
        for (let attempt = 0; attempt < 6 && !p; attempt += 1) { u = min(.99999, (cell % n + next()) / n); v = min(.99999, (floor(cell / n) + next()) / n); p = part.at(u, v); }
        if (!p) continue;
        const e = .002, su = u > .5 ? -e : e, sv = v > .5 ? -e : e, a = part.at(u + su, v), b = part.at(u, v + sv);
        let normal = [0, 0, 1];
        if (a && b) {
          const x = [0, 1, 2].map(q => a[q] - p[q]), y = [0, 1, 2].map(q => b[q] - p[q]), c = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = hypot(...c);
          if (l > 1e-12) normal = c.map(q => q / l);
        }
        const glow = typeof part.b === 'function' ? part.b(u, v) : part.b;
        points.push([...p, ...normal, part.glass ? -glow : max(.001, glow), 0, p[1] + (next() - .5) * .3]);
      }
    }
    dust(points, next);
    return pack(points, view);
  }
  async function buildPhoto(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const total = COUNT - DUST, ratio = image.naturalWidth / image.naturalHeight, rows = floor(sqrt(total / ratio)), columns = floor(total / rows);
    const canvas = document.createElement('canvas');
    canvas.width = columns; canvas.height = rows;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, columns, rows);
    const pixels = context.getImageData(0, 0, columns, rows).data, next = random(41), points = [], size = 1.75 / sqrt(ratio * ratio + 1);
    const light = Array.from({ length: rows * columns }, (_, i) => (pixels[i * 4] * .3 + pixels[i * 4 + 1] * .59 + pixels[i * 4 + 2] * .11) / 255);
    const sorted = [...light].sort((a, b) => a - b), low = sorted[floor(sorted.length * .02)], high = sorted[floor(sorted.length * .98)];
    light.forEach((value, i) => {
      const t = min(1, max(0, (value - low) / (high - low || 1))), x = ((i % columns + .5) / columns * 2 - 1) * size * ratio, y = (1 - (floor(i / columns) + .5) / rows * 2) * size;
      const fade = smooth(1, .86, abs(x) / (size * ratio)) * smooth(1, .88, abs(y) / size);
      points.push([x, y, t * .2, 0, 0, 0, max(.01, t ** 1.5 * .95 * fade), 0, y + (next() - .5) * .3]);
    });
    dust(points, next);
    return pack(points, { yaw: -.12, sway: .1, scale: .82 });
  }

  if (typeof document === 'undefined') {
    // The same file runs as a worker, so building a shape never interrupts scrolling.
    self.onmessage = ({ data }) => {
      const shape = build(data);
      self.postMessage({ name: data, shape }, [shape.position.buffer, shape.normal.buffer]);
    };
    return;
  }

  /* ---- drawing ---- */
  const VERTEX = `
    attribute vec4 aFrom, aTo; attribute vec3 aFromN, aToN; attribute float aSeed;
    uniform vec2 uResolution, uCenter; uniform vec3 uView; uniform float uScale, uMorph, uTime, uSize, uSolid;
    varying float vLight;
    vec3 spin(vec3 p, float yaw, float pitch) {
      p = vec3(p.x * cos(yaw) + p.z * sin(yaw), p.y, p.z * cos(yaw) - p.x * sin(yaw));
      return vec3(p.x, p.y * cos(pitch) - p.z * sin(pitch), p.y * sin(pitch) + p.z * cos(pitch));
    }
    void main() {
      float t = smoothstep(0.0, 1.0, clamp((uMorph - aSeed * .42) / .58, 0.0, 1.0));
      vec3 p = mix(aFrom.xyz, aTo.xyz, t);
      float loose = sin(t * 3.14159);
      vec3 drift = vec3(sin(aSeed * 91.7 + p.y * 3.0), cos(aSeed * 57.3 + p.x * 3.0), sin(aSeed * 133.1 + p.x * 2.0));
      p += drift * loose * .3;
      float value = mix(aFrom.w, aTo.w, t);
      if (value < 0.0) p += drift * .012 * sin(uTime * .6 + aSeed * 40.0);
      vec3 n = mix(aFromN, aToN, t);
      p = spin(p, uView.x, uView.y); n = spin(n, uView.x, uView.y);
      float perspective = 4.2 / (4.2 - p.z);
      vec2 pixel = uCenter + p.xy * uScale * perspective;
      float depth = -p.z * .3 + uSolid * .02;
      bool hidden = uSolid > .5 && (value <= 0.0 || loose > .15 || length(n) < .2);
      gl_Position = hidden ? vec4(3.0, 3.0, 3.0, 1.0) : vec4(pixel / uResolution * 2.0 - 1.0, depth, 1.0);
      gl_PointSize = uSolid > .5 ? uScale * .019 * perspective : uSize * perspective * (.8 + .5 * fract(aSeed * 7.0));
      float lit = 1.0, size = length(n);
      if (size > .2) {
        n /= size; if (n.z < 0.0) n = -n;
        float rim = pow(1.0 - n.z, 2.5);
        lit = value < 0.0 ? .09 + rim * 1.2 : .13 + .95 * pow(max(0.0, dot(n, normalize(vec3(-.6, .68, .72)))), 1.5) + rim * .35;
      }
      vLight = clamp(1.4 * abs(value) * mix(lit, .5, loose * .6), 0.0, 1.0) * (.72 + .28 * smoothstep(-1.0, .7, p.z));
    }`;
  const FRAGMENT = `
    precision highp float; varying float vLight; uniform float uOpacity, uSolid;
    void main() {
      float d = length(gl_PointCoord - .5);
      if (d > .5) discard;
      gl_FragColor = vec4(vec3(vLight * uOpacity * (uSolid > .5 ? 0.0 : smoothstep(.5, .25, d))), 1.0);
    }`;

  const lifecycle = window.MWPageLifecycle;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 1000px)');
  const cache = new Map(), attributes = {}, uniforms = {};
  let canvas, gl, program, main, frame = 0, wanted = null, from = null, to = null, seeds = null;
  let morphStart = 0, morph = 1, opacity = 0, yaw = 0, pitch = 0, size = 1, px = 0, py = 0, tx = 0, ty = 0, previous = 0, failed = false;

  function setup() {
    if (canvas || failed) return Boolean(gl);
    canvas = document.createElement('canvas');
    canvas.className = 'portfolio-object-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) { failed = true; return false; }
    program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('Portfolio objects are unavailable.', gl.getProgramInfoLog(program)); failed = true; gl = null; return false; }
    gl.useProgram(program);
    for (const name of ['uResolution', 'uCenter', 'uView', 'uScale', 'uMorph', 'uTime', 'uSize', 'uSolid', 'uOpacity']) uniforms[name] = gl.getUniformLocation(program, name);
    const next = random(53);
    seeds = Float32Array.from({ length: COUNT }, next);
    // Start as loose stars, continuing the entrance.
    from = { position: new Float32Array(COUNT * 4), normal: new Float32Array(COUNT * 3) };
    for (let i = 0; i < COUNT; i += 1) from.position.set([(next() - .5) * 5, (next() - .5) * 3, (next() - .5) * 2.5, .3], i * 4);
    for (const [name, width] of [['aFrom', 4], ['aTo', 4], ['aFromN', 3], ['aToN', 3], ['aSeed', 1]]) {
      const location = gl.getAttribLocation(program, name), buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(location); gl.vertexAttribPointer(location, width, gl.FLOAT, false, 0, 0);
      attributes[name] = buffer;
    }
    upload('aSeed', seeds);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    document.body.insertBefore(canvas, document.querySelector('.portfolio-main'));
    main = document.querySelector('.portfolio-main');
    window.addEventListener('pointermove', pointer, { passive: true });
    window.addEventListener('resize', wake);
    main.addEventListener('scroll', wake, { passive: true });
    document.addEventListener('visibilitychange', wake);
    return true;
  }
  function upload(name, data) { gl.bindBuffer(gl.ARRAY_BUFFER, attributes[name]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); }
  const pointer = event => { tx = event.clientX / window.innerWidth - .5; ty = event.clientY / window.innerHeight - .5; };
  const wake = () => { if (canvas && !document.hidden && !frame) { previous = performance.now(); frame = window.requestAnimationFrame(draw); } };

  function settle() {
    // A new object can interrupt a change: continue from wherever the particles are.
    if (!to) return;
    if (morph >= 1) { from = to; return; }
    const position = new Float32Array(COUNT * 4), normal = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i += 1) {
      const t = smooth(0, 1, (morph - seeds[i] * .42) / .58);
      for (let k = 0; k < 4; k += 1) position[i * 4 + k] = mix(from.position[i * 4 + k], to.position[i * 4 + k], t);
      for (let k = 0; k < 3; k += 1) normal[i * 3 + k] = mix(from.normal[i * 3 + k], to.normal[i * 3 + k], t);
    }
    from = { position, normal };
  }
  function present(shape) {
    if (shape === to) { wake(); return; }
    settle();
    const first = !to;
    to = shape;
    upload('aFrom', from.position); upload('aFromN', from.normal); upload('aTo', to.position); upload('aToN', to.normal);
    morph = reduced.matches ? 1 : 0;
    morphStart = performance.now();
    if (first || reduced.matches) { yaw = to.yaw; pitch = to.pitch; size = to.scale; }
    canvas.dataset.object = wanted;
    wake();
  }

  function draw(now) {
    frame = 0;
    if (!canvas || document.hidden) return;
    const elapsed = min(.05, (now - previous) / 1000); previous = now;
    const ratio = min(window.devicePixelRatio || 1, 2), width = window.innerWidth, height = window.innerHeight;
    if (canvas.width !== floor(width * ratio) || canvas.height !== floor(height * ratio)) { canvas.width = floor(width * ratio); canvas.height = floor(height * ratio); }
    if (to && morph < 1) morph = min(1, (now - morphStart) / 1500);
    opacity += ((wanted ? 1 : 0) - opacity) * (reduced.matches ? 1 : min(1, elapsed * 5));
    if (to) {
      const ease = min(1, elapsed * 3), sway = reduced.matches ? 0 : sin(now / 1000 * .32) * to.sway;
      yaw += (to.yaw - yaw) * ease; pitch += (to.pitch - pitch) * ease; size += (to.scale - size) * ease;
      if (!reduced.matches) { px += (tx - px) * ease; py += (ty - py) * ease; }
      const reading = document.body.dataset.portfolioView === 'entry';
      const top = narrow.matches ? 104 : 0;
      const centerX = narrow.matches ? width / 2 : width * .655;
      const centerY = narrow.matches ? top + (reading ? 48 : 0) + height * .17 - (reading ? main.scrollTop : 0) : height * .47;
      const radius = (narrow.matches ? min(width * .37, height * .155) : min(width * .222, height * .34)) * size;
      const visible = centerY + radius * 1.6 > 0;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (visible && opacity > .01) {
        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform2f(uniforms.uCenter, centerX * ratio, (height - centerY) * ratio);
        gl.uniform3f(uniforms.uView, yaw + sway + px * .5, pitch + py * .3, 0);
        gl.uniform1f(uniforms.uScale, radius * ratio);
        gl.uniform1f(uniforms.uMorph, morph);
        gl.uniform1f(uniforms.uTime, reduced.matches ? 0 : now / 1000);
        gl.uniform1f(uniforms.uSize, max(1.35, radius * ratio * .0058));
        gl.uniform1f(uniforms.uOpacity, opacity);
        // First hide whatever sits behind a surface, then draw the lit particles.
        gl.disable(gl.BLEND); gl.colorMask(false, false, false, false); gl.uniform1f(uniforms.uSolid, 1);
        gl.drawArrays(gl.POINTS, 0, COUNT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.colorMask(true, true, true, true); gl.depthMask(false); gl.uniform1f(uniforms.uSolid, 0);
        gl.drawArrays(gl.POINTS, 0, COUNT);
      }
    }
    if (reduced.matches && morph >= 1) return;
    if (!wanted && opacity < .01) return;
    frame = window.requestAnimationFrame(draw);
  }

  const source = document.currentScript?.src;
  const waiting = new Map();
  let worker = null, workerFailed = false;
  function request(name) {
    if (waiting.has(name)) return waiting.get(name).promise;
    if (!worker && !workerFailed && source && window.Worker) {
      try {
        worker = new Worker(source);
        worker.onmessage = ({ data }) => { waiting.get(data.name)?.resolve(data.shape); waiting.delete(data.name); };
        worker.onerror = () => {
          worker?.terminate(); worker = null; workerFailed = true;
          for (const [key, item] of waiting) item.resolve(build(key));
          waiting.clear();
        };
      } catch { workerFailed = true; }
    }
    if (!worker) return Promise.resolve(build(name));
    const item = {};
    item.promise = new Promise(resolve => { item.resolve = resolve; });
    waiting.set(name, item);
    worker.postMessage(name);
    return item.promise;
  }

  async function show(name, { url, warm = [] } = {}) {
    const key = url ? `${name}:photo` : name;
    if (!url && !Object.hasOwn(shapes, name || '')) return;
    wanted = key;
    if (!setup()) return;
    try {
      if (!cache.has(key)) cache.set(key, url ? await buildPhoto(url) : await request(name));
      if (wanted === key && canvas) present(cache.get(key));
    } catch { cache.delete(key); }
    // Prepare the neighbours in the background.
    if (!worker) return;
    for (const item of warm) if (Object.hasOwn(shapes, item || '') && !cache.has(item)) request(item).then(shape => { if (canvas) cache.set(item, shape); });
  }
  function hide() {
    wanted = null;
    // A photograph is private content, so its particles are discarded on lock.
    for (const key of cache.keys()) if (key.endsWith(':photo')) cache.delete(key);
    if (canvas) { delete canvas.dataset.object; wake(); }
  }
  function destroy() {
    hide();
    window.cancelAnimationFrame(frame); frame = 0;
    document.removeEventListener('mw:portfolio-locked', hide);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('pointermove', pointer);
    window.removeEventListener('resize', wake);
    main?.removeEventListener('scroll', wake);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas?.remove();
    canvas = gl = to = from = null;
    worker?.terminate(); worker = null; waiting.clear();
    cache.clear();
    if (window.MWPortfolioObject === api) delete window.MWPortfolioObject;
  }
  const api = Object.freeze({ show, hide, names: Object.freeze(Object.keys(shapes)) });
  window.MWPortfolioObject = api;
  document.addEventListener('mw:portfolio-locked', hide);
  lifecycle.addCleanup(destroy);
})();
