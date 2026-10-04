/**
 * Static isometric picture of the depot that stands in for the 3D scene
 * (PRD §7 SSR caveat). World units are metres: x runs along the depot front
 * towards the yard, y runs from the back wall towards the road, z is up.
 */

const COS30 = Math.cos(Math.PI / 6);
const r = (n: number) => Math.round(n * 10) / 10;
const pt = (x: number, y: number, z: number) => `${r((x - y) * COS30)},${r((x + y) * 0.5 - z)}`;
const poly = (...points: [number, number, number][]) => points.map((p) => pt(...p)).join(" ");

interface Shade {
  top: string;
  left: string;
  right: string;
}

const PLATE: Shade = { top: "#f3f4f9", left: "#dcdeeb", right: "#c9cce0" };
const WALL: Shade = { top: "#ffffff", left: "#eceef7", right: "#d7daec" };
const CUT: Shade = { top: "#b4b6d4", left: "#eceef7", right: "#d7daec" };
const TRIM: Shade = { top: "#a9a8fa", left: "#8e8cf5", right: "#6e6cf0" };
const FLOOR: Shade = { top: "#fafafd", left: "#e3e5f0", right: "#d3d6e8" };
const UPRIGHT: Shade = { top: "#c7cae0", left: "#b9bdd6", right: "#a5a9c6" };
const VAULT: Shade = { top: "#ece2cf", left: "#dfcfb3", right: "#cbb894" };
const TRUCK_BODY: Shade = { top: "#ffffff", left: "#eef0f8", right: "#d9dcee" };
const TRUCK_CAB: Shade = { top: "#a9a8fa", left: "#8e8cf5", right: "#6e6cf0" };
const CONTAINER_A: Shade = { top: "#9d9bf7", left: "#7f7df2", right: "#6563de" };
const CONTAINER_B: Shade = { top: "#a6daf7", left: "#82c9f1", right: "#62b3e2" };
const TRUNK: Shade = { top: "#c9b59a", left: "#b9a283", right: "#a38c6d" };

function Box({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  shade,
}: {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  shade: Shade;
}) {
  return (
    <g>
      <polygon points={poly([x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h])} fill={shade.left} />
      <polygon points={poly([x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h])} fill={shade.right} />
      <polygon points={poly([x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h])} fill={shade.top} />
    </g>
  );
}

/** A flat patch on the ground. */
const Patch = ({ x, y, w, d, fill }: { x: number; y: number; w: number; d: number; fill: string }) => (
  <polygon points={poly([x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0])} fill={fill} />
);

// ── Depot building with a cut-away roof ────────────────────────────────────
const DEPOT = { w: 36, d: 28, wallH: 7, cutH: 3 };
const RACK = { x: 4, bays: 13, bayW: 2, levels: 3, levelH: 1, depth: 0.9 };

/** Deterministic ~70% occupancy; racks A and B are full. */
const occupied = (rack: number, bay: number, level: number) => rack < 2 || (rack * 31 + bay * 17 + level * 7) % 10 < 7;

function Racks() {
  const rackLength = RACK.bays * RACK.bayW;
  return (
    <g>
      {Array.from({ length: 10 }, (_, rack) => {
        const y = 3 + rack * 2.3;
        return (
          <g key={rack}>
            <Box x={RACK.x - 0.2} y={y} z={0.3} w={0.2} d={RACK.depth} h={3.3} shade={UPRIGHT} />
            {Array.from({ length: RACK.levels }, (_, level) => (
              <g key={level}>
                <polyline
                  points={poly([RACK.x, y + RACK.depth, 0.3 + level], [RACK.x + rackLength, y + RACK.depth, 0.3 + level])}
                  stroke="#9ea2c2"
                  strokeWidth={0.12}
                />
                {Array.from({ length: RACK.bays }, (_, bay) =>
                  occupied(rack, bay, level) ? (
                    <Box
                      key={bay}
                      x={RACK.x + bay * RACK.bayW + 0.1}
                      y={y}
                      z={0.35 + level * RACK.levelH}
                      w={RACK.bayW - 0.2}
                      d={RACK.depth}
                      h={RACK.levelH - 0.1}
                      shade={VAULT}
                    />
                  ) : null,
                )}
              </g>
            ))}
            <Box x={RACK.x + rackLength} y={y} z={0.3} w={0.2} d={RACK.depth} h={3.3} shade={UPRIGHT} />
          </g>
        );
      })}
    </g>
  );
}

function Depot() {
  const { w, d, wallH, cutH } = DEPOT;
  return (
    <g>
      <Box x={0} y={0} w={w} d={d} h={0.3} shade={FLOOR} />
      {/* Back walls at full height with a periwinkle coping. */}
      <Box x={-0.6} y={-0.6} w={w + 0.6} d={0.6} h={wallH} shade={WALL} />
      <Box x={-0.6} y={0} w={0.6} d={d} h={wallH} shade={WALL} />
      <Box x={-0.6} y={-0.6} w={w + 0.6} d={0.6} z={wallH} h={0.5} shade={TRIM} />
      <Box x={-0.6} y={0} w={0.6} d={d} z={wallH} h={0.5} shade={TRIM} />
      <Racks />
      {/* Front walls cut down so the racks show. */}
      <Box x={-0.6} y={d} w={w + 0.6} d={0.6} h={cutH} shade={CUT} />
      <Box x={w} y={0} w={0.6} d={d + 0.6} h={cutH} shade={CUT} />
      {/* Two loading docks on the yard side. */}
      {[5, 12].map((dy) => (
        <polygon
          key={dy}
          points={poly([w + 0.6, dy, 0.2], [w + 0.6, dy + 3, 0.2], [w + 0.6, dy + 3, 2.6], [w + 0.6, dy, 2.6])}
          fill="#5d5bd0"
          opacity={0.85}
        />
      ))}
    </g>
  );
}

function TruckModel({ x, y, length, cabColor = TRUCK_CAB }: { x: number; y: number; length: number; cabColor?: Shade }) {
  return (
    <g>
      <Box x={x} y={y} z={0.5} w={length} d={2.5} h={3.2} shade={TRUCK_BODY} />
      <Box x={x + length + 0.1} y={y + 0.1} z={0.5} w={2.1} d={2.3} h={2.5} shade={cabColor} />
    </g>
  );
}

function ShippingContainer({ x, y, shade }: { x: number; y: number; shade: Shade }) {
  const length = 12.2;
  return (
    <g>
      <Box x={x} y={y} w={length} d={2.4} h={2.6} shade={shade} />
      {Array.from({ length: 11 }, (_, i) => (
        <polyline
          key={i}
          points={poly([x + 1 + i, y + 2.4, 0.15], [x + 1 + i, y + 2.4, 2.45])}
          stroke="#ffffff"
          strokeOpacity={0.25}
          strokeWidth={0.12}
        />
      ))}
    </g>
  );
}

function Tree({ x, y, size = 1.4 }: { x: number; y: number; size?: number }) {
  const [cx, cy] = pt(x + 0.2, y + 0.2, 1 + size * 1.2).split(",").map(Number);
  const [sx, sy] = pt(x + 0.2, y + 0.2, 0).split(",").map(Number);
  return (
    <g>
      <ellipse cx={sx} cy={sy} rx={size} ry={size / 2} fill="#23253a" opacity={0.08} />
      <Box x={x} y={y} w={0.4} d={0.4} h={1.4} shade={TRUNK} />
      <circle cx={cx} cy={cy} r={size} fill="#b3d885" />
      <circle cx={cx - size * 0.3} cy={cy - size * 0.3} r={size * 0.45} fill="#c9e6a5" />
    </g>
  );
}

const TREES: [number, number, number?][] = [
  [-6, 4], [-6, 12, 1.2], [-6, 22], [-5, 34, 1.6], [-6, 44], [70, -5, 1.2], [73, 4],
  [72, 14, 1.6], [73, 26], [70, 38], [64, -5], [40, 40, 1.2], [44, 44], [-2, 47, 1.2],
];

/** Things standing on the plate, drawn back to front. */
function sceneObjects() {
  const objects: { depth: number; node: React.ReactNode }[] = [
    { depth: 0, node: <Depot key="depot" /> },
    { depth: 43, node: <TruckModel key="dock-1" x={37} y={5.2} length={7} /> },
    { depth: 50, node: <TruckModel key="dock-2" x={37} y={12.2} length={7} /> },
    { depth: 69, node: <TruckModel key="park-1" x={50} y={19} length={5.5} cabColor={TRUCK_BODY} /> },
    { depth: 73, node: <TruckModel key="park-2" x={50} y={23} length={5.5} /> },
    { depth: 40, node: <ShippingContainer key="grxu-401" x={4} y={35} shade={CONTAINER_A} /> },
    { depth: 56, node: <ShippingContainer key="grxu-402" x={20} y={35} shade={CONTAINER_B} /> },
  ];
  for (const [x, y, size] of TREES) {
    objects.push({ depth: x + y, node: <Tree key={`tree-${x}-${y}`} x={x} y={y} size={size} /> });
  }
  return objects.sort((a, b) => a.depth - b.depth).map((o) => o.node);
}

export function IsoPlaceholder({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="-62 -30 140 104"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Isometric view of the Park Royal depot: warehouse racks, yard with trucks, and the container bay"
    >
      <defs>
        <filter id="plate-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
      </defs>
      <rect x={-62} y={-30} width={140} height={104} fill="var(--color-canvas)" />
      <polygon
        points={poly([-8, -8, -4], [76, -8, -4], [76, 58, -4], [-8, 58, -4])}
        fill="#6e6cf0"
        opacity={0.12}
        filter="url(#plate-shadow)"
      />
      <Box x={-8} y={-8} z={-1.5} w={84} d={66} h={1.5} shade={PLATE} />
      {/* Yard, container bay, driveway and the road out through the gate. */}
      <Patch x={38} y={-2} w={24} d={32} fill="#e9eaf3" />
      <Patch x={-2} y={31} w={38} d={14} fill="#e9eaf3" />
      <Patch x={50} y={30} w={8} d={20} fill="#e1e3ee" />
      <Patch x={-8} y={50} w={84} d={6} fill="#e1e3ee" />
      {Array.from({ length: 12 }, (_, i) => (
        <Patch key={i} x={-6 + i * 7} y={52.8} w={3.5} d={0.4} fill="#ffffff" />
      ))}
      {[17, 21, 25].map((y) => (
        <Patch key={y} x={49} y={y + 1.5} w={9} d={0.25} fill="#ffffff" />
      ))}
      <Box x={49.4} y={48.5} w={0.5} d={0.5} h={1.6} shade={TRIM} />
      <Box x={58.1} y={48.5} w={0.5} d={0.5} h={1.6} shade={TRIM} />
      <Box x={49.9} y={48.65} z={1.2} w={8.2} d={0.2} h={0.25} shade={WALL} />
      {sceneObjects()}
    </svg>
  );
}
