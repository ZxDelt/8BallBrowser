import type { Cloth, Kind } from "@/lib/types";

// The balls are the clock: see DESIGN.md, section 5.
type Ball = { id: string; color: string; stripe?: boolean; label?: string; home: Point; play: Point };
type Point = readonly [number, number];

const POOL_COLORS = ["#f6b91a", "#1f55a5", "#c92a2a", "#5a3286", "#e8691b", "#1c7a45", "#7c1f2c"];
const POCKETS: Point[] = [[25, 25], [220, 17], [415, 25], [25, 215], [220, 223], [415, 215]];

const POOL_RACK = [1, 9, 2, 10, 8, 3, 11, 7, 14, 4, 5, 13, 15, 6, 12];
const POOL_PLAY: Point[] = [
  [262, 60], [300, 48], [345, 62], [388, 52], [340, 126], [280, 92], [320, 88], [368, 96],
  [248, 124], [296, 130], [390, 134], [268, 164], [312, 172], [354, 164], [386, 184],
];

function triangle(apexX: number, dx: number, dy: number): Point[] {
  const spots: Point[] = [];
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++) spots.push([apexX + row * dx, 120 + (i - row / 2) * dy]);
  return spots;
}

// Listed in the order they are potted. The last one stays until time is up.
const POOL: Ball[] = [3, 12, 6, 9, 1, 14, 5, 10, 2, 15, 7, 11, 4, 13, 8].map((n) => {
  const i = POOL_RACK.indexOf(n);
  return {
    id: `p${n}`,
    color: n === 8 ? "#17211d" : POOL_COLORS[(n - 1) % 8],
    stripe: n > 8,
    label: String(n),
    home: triangle(288, 19, 22)[i],
    play: POOL_PLAY[i],
  };
});

const RED_PLAY: Point[] = [
  [256, 50], [322, 56], [390, 58], [276, 78], [342, 82], [248, 90], [308, 90], [374, 92],
  [296, 118], [360, 122], [262, 118], [392, 116], [284, 152], [350, 158], [318, 146],
];
const SNOOKER: Ball[] = [
  ...triangle(313, 15.2, 17.6).map((home, i) => ({ id: `r${i}`, color: "#c92a2a", home, play: RED_PLAY[i] })),
  { id: "yellow", color: "#f6b91a", home: [100, 148], play: [288, 44] },
  { id: "green", color: "#0c8f5a", home: [100, 92], play: [356, 44] },
  { id: "brown", color: "#7a4a24", home: [100, 120], play: [250, 150] },
  { id: "blue", color: "#2263b8", home: [220, 120], play: [384, 152] },
  { id: "pink", color: "#ef8fa9", home: [295, 120], play: [300, 184] },
  { id: "black", color: "#17211d", home: [400, 120], play: [330, 114] },
];

const GAME = {
  pool: { balls: POOL, r: 11, cueHome: [110, 120], cuePlay: [244, 194] },
  snooker: { balls: SNOOKER, r: 8.6, cueHome: [80, 134], cuePlay: [252, 190] },
} as const;

function pocketFor([x, y]: Point): Point {
  return POCKETS.reduce((best, p) =>
    Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best,
  );
}

export type Play = { name: string; clock: string; amount: string; paused: boolean; /** 0 to 1 */ progress: number };

export function TableTop({ kind, cloth, play }: { kind: Kind; cloth: Cloth; play: Play | null }) {
  const { balls, r, cueHome, cuePlay } = GAME[kind];
  // All but the last ball are potted exactly when time is up.
  const potted = play ? Math.floor(Math.min(1, play.progress) * (balls.length - 1)) : 0;

  return (
    <svg className={`table-top cloth-${cloth}${play?.paused ? " is-paused" : ""}`} viewBox="0 0 440 240" aria-hidden="true">
      <rect className="rail" width="440" height="240" rx="20" />
      <rect className="rail-edge" x="5" y="5" width="430" height="230" rx="16" />
      <rect className="cushion" x="17" y="17" width="406" height="206" rx="5" />
      <rect className="cloth" x="25" y="25" width="390" height="190" rx="2" />
      {[72, 121, 170, 270, 319, 368].map((x) => (
        <g key={x} className="sight">
          <circle cx={x} cy="10" r="1.8" />
          <circle cx={x} cy="230" r="1.8" />
        </g>
      ))}
      {kind === "snooker" && (
        <path className="baulk" d="M100 25V215M100 92A28 28 0 0 0 100 148" style={{ opacity: play ? 0 : 0.5 }} />
      )}
      {POCKETS.map(([x, y]) => (
        <circle key={`${x}-${y}`} className="pocket" cx={x} cy={y} r={kind === "pool" ? 12.5 : 10.5} />
      ))}

      {[...balls, { id: "cue", color: "#fffdf8", home: cueHome, play: cuePlay } as Ball].map((b, i) => {
        const gone = i < potted;
        const [x, y] = gone ? pocketFor(b.play) : play ? b.play : b.home;
        return (
          <g
            key={b.id}
            className="ball"
            style={{ transform: `translate(${x}px, ${y}px) scale(${gone ? 0.5 : 1})`, opacity: gone ? 0 : 1 }}
          >
            <ellipse cx="1.5" cy="3" rx={r} ry={r} fill="#000" opacity=".22" />
            <circle r={r} fill={b.color} />
            {b.stripe && (
              <path fill="#fffdf8" d="M-9.2-6A11 11 0 0 1 9.2-6ZM-9.2 6A11 11 0 0 0 9.2 6Z" />
            )}
            {b.label && (
              <>
                <circle r="5.2" fill="#fffdf8" />
                <text className="ball-no" y="2.9" textAnchor="middle">{b.label}</text>
              </>
            )}
            <circle cx={-r * 0.35} cy={-r * 0.45} r={r * 0.2} fill="#fff" opacity=".65" />
          </g>
        );
      })}

      {play && (
        <g className="readout">
          <text className="r-name" x="42" y="72">{play.name.length > 19 ? `${play.name.slice(0, 18)}…` : play.name}</text>
          <Digits text={play.clock} x={42} y={128} />
          <text className="r-amount" x="42" y="174">{play.amount}</text>
        </g>
      )}
    </svg>
  );
}

/** One fixed slot per digit, so the clock never jitters. */
function Digits({ text, x, y }: { text: string; x: number; y: number }) {
  let at = x;
  return (
    <text className="r-clock" y={y}>
      {[...text].map((c, i) => {
        const w = c === ":" ? 14 : 29;
        const cx = at + w / 2;
        at += w;
        return <tspan key={i} x={cx} textAnchor="middle">{c}</tspan>;
      })}
    </text>
  );
}
