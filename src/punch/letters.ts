// Letters for the punched headings. Each one is a set of centre lines that a round tool follows, the
// way a turret punch press nibbles a long cut out of overlapping round holes. Units: baseline is y = 0,
// y grows downwards, lowercase letters are 5.2 tall and capitals 8.
type Point = [number, number];
type Stroke = Point[];

const line = (...points: Point[]): Stroke => points;
// An elliptical arc. Angles in degrees: 0 points right, 90 points down.
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Stroke {
  const n = Math.max(6, Math.round(Math.abs(to - from) / 12));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Point;
  });
}
const join = (...parts: Stroke[]): Stroke => parts.flat();
const bowl = (cx = 2) => arc(cx, -2.6, 2, 2.6, 0, 360);
const zero = [arc(2.3, -4, 2.3, 4, 0, 360)];

const glyphs: Record<string, { w: number; strokes: Stroke[] }> = {
  ' ': { w: 1.5, strokes: [] },
  I: { w: 0, strokes: [line([0, -8], [0, 0])] },
  G: { w: 4.8, strokes: [join(arc(2.5, -4, 2.5, 4, -40, -360), line([5, -4], [3, -4]))] },
  a: { w: 4, strokes: [bowl(), line([4, -5.2], [4, 0])] },
  b: { w: 4, strokes: [line([0, -8], [0, 0]), bowl()] },
  e: { w: 4, strokes: [join(line([0.2, -2.6], [4, -2.6]), arc(2, -2.6, 2, 2.6, 0, -310))] },
  f: { w: 2.6, strokes: [join(arc(2.5, -6.4, 1.6, 1.6, -80, -180), line([0.9, -6.4], [0.9, 0])), line([-0.4, -5.1], [2.4, -5.1])] },
  g: { w: 4, strokes: [bowl(), join(line([4, -5.2], [4, 0.6]), arc(2, 0.6, 2, 2, 0, 140))] },
  h: { w: 4, strokes: [line([0, -8], [0, 0]), join(arc(2, -3.1, 2, 2.1, -180, 0), line([4, -3.1], [4, 0]))] },
  i: { w: 0, strokes: [line([0, -5.2], [0, 0]), line([0, -7.7], [0, -7.69])] },
  j: { w: 1, strokes: [join(line([1, -5.2], [1, 1]), arc(-0.6, 1, 1.6, 1.6, 0, 80)), line([1, -7.7], [1, -7.69])] },
  m: {
    w: 6.6,
    strokes: [
      line([0, -5.2], [0, 0]),
      join(arc(1.65, -3.4, 1.65, 1.8, -180, 0), line([3.3, -3.4], [3.3, 0])),
      join(arc(4.95, -3.4, 1.65, 1.8, -180, 0), line([6.6, -3.4], [6.6, 0])),
    ],
  },
  n: { w: 4, strokes: [line([0, -5.2], [0, 0]), join(arc(2, -3.1, 2, 2.1, -180, 0), line([4, -3.1], [4, 0]))] },
  o: { w: 4, strokes: [bowl()] },
  p: { w: 4, strokes: [line([0, -5.2], [0, 2.6]), bowl()] },
  r: { w: 3, strokes: [line([0, -5.2], [0, 0]), arc(2, -3.1, 2, 2.1, -180, -70)] },
  s: { w: 3.4, strokes: [join(arc(1.7, -3.85, 1.6, 1.35, -30, -270), arc(1.7, -1.25, 1.75, 1.25, -90, 150))] },
  t: { w: 3.2, strokes: [join(line([1.3, -7.4], [1.3, -1.4]), arc(2.7, -1.4, 1.4, 1.4, 180, 85)), line([0.1, -5.1], [2.8, -5.1])] },
  u: { w: 4, strokes: [join(line([0, -5.2], [0, -2.1]), arc(2, -2.1, 2, 2.1, 180, 0)), line([4, -5.2], [4, 0])] },
  '.': { w: 0, strokes: [line([0, 0], [0.01, 0])] },
  '?': { w: 3.8, strokes: [join(arc(1.9, -6.1, 1.9, 1.9, -170, 70), line([1.9, -3.6], [1.9, -2.5])), line([1.9, 0], [1.91, 0])] },
  '0': { w: 4.6, strokes: zero },
  '1': { w: 2, strokes: [line([0, -6.4], [2, -8], [2, 0])] },
  '2': { w: 4.4, strokes: [join(arc(2.2, -5.8, 2.1, 2.2, -170, 30), line([0, 0], [4.5, 0]))] },
  '4': { w: 4.8, strokes: [line([3.2, -8], [0, -2.2], [4.9, -2.2]), line([3.6, -4.4], [3.6, 0])] },
  '8': { w: 4.4, strokes: [arc(2.2, -6.1, 1.8, 1.9, 0, 360), arc(2.2, -2.1, 2.2, 2.1, 0, 360)] },
  '%': { w: 6.2, strokes: [arc(1.2, -6.6, 1.2, 1.4, 0, 360), arc(5, -1.4, 1.2, 1.4, 0, 360), line([5.2, -8], [1, 0])] },
  '~': { w: 4.2, strokes: [join(arc(1.05, -3.2, 1.05, 1, -180, 0), arc(3.15, -3.2, 1.05, 1, 180, 0))] },
};

/** Tool diameter and the gap between hits. The gap is what leaves the scalloped edge. */
export const TOOL = 1.5;
const STEP = 0.74;
const TRACK = 1.95;

export interface Cut {
  d: string;
  /** Number of steps along the line, so a dash pattern lands one round hit on each. */
  hits: number;
}
export interface PunchedLine {
  letters: { x: number; cuts: Cut[] }[];
  width: number;
}

const cut = (s: Stroke): Cut => {
  let length = 0;
  for (let i = 1; i < s.length; i++) length += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  return {
    d: 'M' + s.map(([x, y]) => `${+x.toFixed(2)} ${+y.toFixed(2)}`).join('L'),
    hits: Math.max(1, Math.round(length / STEP)),
  };
};

export function punchLine(text: string): PunchedLine {
  let x = TOOL / 2;
  const letters: PunchedLine['letters'] = [];
  for (const ch of text) {
    const g = glyphs[ch];
    if (!g) throw new Error(`No punched letter for "${ch}". Add it to src/punch/letters.ts.`);
    if (g.strokes.length) letters.push({ x: +x.toFixed(2), cuts: g.strokes.map(cut) });
    x += g.w + TRACK;
  }
  return { letters, width: +(x - TRACK + TOOL / 2).toFixed(2) };
}
