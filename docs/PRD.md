# PRD — GRX Relo Depot (demo)

## 1. Goal and audience
A polished, self-contained demo that is shown to other people (clients, investors, employers). It shows how a London removals depot:
1. schedules crews to collect household goods,
2. receives the goods into wooden storage vaults,
3. consolidates several groupage jobs into 40ft HC containers for weekly sailings from London Gateway to Sydney.

It runs on dummy data and has no backend and no login. It should feel like playing a strategy game, not like using industrial software.

## 2. Scope
**In:**
- Dashboard
- Collections & crew scheduling
- Warehouse receiving + 3D warehouse
- Container consolidation / 3D load planner
- "On the water" sea tracking (read-only)
- Job/customer detail
- Simulated clock
- localStorage persistence + "Reset demo"

**Out (v1):**
- documents (B534 customs form, manifests)
- billing
- the Australian side after sailing (arrival, delivery)
- auth and multiple users
- guided tour
- mobile/tablet layouts
- route optimisation and holidays
- real backend

**Platform:** desktop and laptop only (≥1280px).

## 3. Domain model
| Entity | Key fields |
|---|---|
| **Job** | ref (GRX-24xxx), customer name, collection address (London suburbs, postcode), Sydney delivery suburb, survey volume m³, est. weight kg, vault count, status, dates, notes / damage flag |
| **Vault** | id, jobId, rack slot or container position, cargo m³ (≤7 nominal), gross kg (400–900) |
| **RackSlot** | rack A–J × bay 1–13 × level 1–3 (390 slots) + 10 floor quarantine bays = **400 positions** |
| **Crew** | A–E, 2–4 named members with roles (driver / porter / packer), crew lead |
| **Truck** | 4 trucks: 2 × 7.5t (~35 m³), 2 × 18t (~60 m³) |
| **Sailing** | weekly London Gateway → Sydney, fictional vessel names, cut-off = sail date − 3 days, transit ~45 days |
| **Container** | GRXU-4xx, type 40HC, 8 vault positions, ~56 m³ nominal vault cargo, max payload 26,500 kg, sailingId, status (Open / Loaded / Sailed) |
| **Alert** | type, severity, target object, created sim-time |

**Job lifecycle (interactive up to Sailed):**
`Booked → Collection scheduled → Collected (inbound at dock) → In warehouse → Allocated → Loaded → Sailed`
After Sailed, jobs appear only in sea tracking.

**Fill rule:** container fill % = cargo m³ ÷ nominal capacity. Hard limits: 8 vault positions and the max payload. All containers go to one destination port (Sydney), so jobs are grouped **by sailing**.

## 4. Seed scenario (deterministic generator, fixed random seed)
- **Sim start:** Monday 5 Oct 2026, 07:00. Depot **LDN-01, Park Royal**.
- **In store:** ~287 of 400 vaults occupied, which works out to ~95 jobs in store at an average of 3 vaults each.
- **Collections:** 14 scheduled this week across crews A–E. One truck is deliberately double-booked so the conflict alert appears.
- **Inbound at dock:** 2 jobs already Collected and waiting to be received, so receiving can be demoed immediately. They are not counted in the 287.
- **Next sailing:** cut-off Wed 7 Oct 13:00 (2d 6h away), sails Sat 10 Oct. **GRXU-401** (40HC) is **78%** full.
- **Following sailing:** cut-off Wed 14 Oct, sails Sat 17 Oct. **GRXU-402** (40HC) is **31%** full.
- **On the water:** ~6 previously sailed containers spread along the route.
- **Pre-seeded alerts:** one job stored for over 30 days and one damage note.
- **Data sources:** UK surnames, real London suburbs and postcodes, real Sydney suburbs.

## 5. UX: one continuous 3D world, game-style everywhere
The 3D scene is always the background. Frosted-white floating cards sit on top of it.

**Visual language (from `screenshots/`):**
- pale lavender-grey background and pale white/blue-grey low-poly 3D
- periwinkle/indigo primary colour
- status colours: lime green (ok/delivered), orange (warning/delay), red (critical/cancelled), light blue (in transit)
- white rounded cards with soft shadows and backdrop blur
- progress bars with a diagonal-hatch texture
- KPI chips along the top
- slim icon sidebar on the left
- zoom slider and +/- on the right
- font: Plus Jakarta Sans (or Inter)

**World layout:**
- **depot building** with a cut-away roof showing racks A–J and vaults
- **yard** with 2 loading docks, truck parking, a gate onto the road and trees
- **container loading bay** holding GRXU-401 and GRXU-402 (open doors, cut-away so the vaults inside are visible)

**3D assets:** CC0 low-poly models (Kenney) for trucks, forklifts and trees, recoloured to the palette. Buildings, racks, vaults and containers are built in code. Vaults are rendered with instancing.

**Sidebar = camera presets.** Each item flies the camera to an area and swaps the floating cards. The app never changes route.
1. **Overview / Dashboard**
   - KPI cards and Status Overview (jobs by stage)
   - Alerts card
   - mini "Next sailing" card
   - Shipping forecast: vaults inbound vs outbound per week
2. **Warehouse**
   - "Inbound at dock" card and occupancy by rack
   - vault colour mode: by status or by sailing
   - click a vault to open its job card
3. **Yard / Fleet**
   - trucks and crews today, dock status
4. **Load Planner**
   - camera on the container bay
   - floating Load Planner card (see §6.3)
5. **Sea tracking**
   - floating card with a 2D route map (London Gateway → Suez → Sydney)
   - ship icons positioned by sim time, with ETA
6. **Crews** and **Jobs**
   - open large glass panels (§5.1)

**Top bar:**
- logo "GRX Relo"
- KPI chips: Vaults in store 287/400 · Collections this week 14 · Next sailing fill 78% · Cut-off in 2d 6h
- search (`/` shortcut): jobs, customers, vaults, containers. Selecting a result flies the camera to it and highlights it.
- notifications bell (alerts)
- profile "Ops Manager"
- sim clock control: pause/play, 1× / 10× / 60×, +1 day, Reset demo

### 5.1 Flat screens over the 3D
The crew board, job list and job detail open as a frosted-glass panel covering ~85% of the screen. The 3D scene stays visible behind it, blurred. Esc closes the panel.

## 6. Functional requirements

### 6.1 Collections & crew scheduling
- Weekly board: crews (rows) × Mon–Sat (columns). Unscheduled "Booked" jobs sit in a side tray.
- Drag a job onto a crew/day to schedule it and assign a truck.
- Warnings:
  - job m³ exceeds truck capacity
  - crew or truck double-booked
  - crew has no lead/driver
- When a collection runs under the sim clock, the truck drives out of the yard gate and comes back at the end time. The job becomes "Collected" and appears in "Inbound at dock". There is no London road map.

### 6.2 Receiving
On a "Collected" job, **Receive** does the following:
1. Asks to confirm the vault count (pre-filled from the survey, editable).
2. Auto-assigns the nearest free rack slots. The user can re-pick by clicking empty slots in 3D.
3. Accepts an optional damage/exception note. A note raises an alert and can route the vault to quarantine.
4. Sets status to "In warehouse" and animates the vaults into the racks.

### 6.3 Consolidation / Load Planner
- Container selector: GRXU-401 or GRXU-402. Shows sailing, cut-off countdown, fill % (m³), weight vs limit, and vault positions used out of 8.
- Two lists: **Ready jobs in store** (sortable by days in storage and m³) and **Container contents**. Drag jobs between them, or between the two containers.
- **Suggest load** fills the selected container automatically: oldest jobs in storage first, best fit within m³, positions and weight. The user can still edit by drag-and-drop afterwards.
- The 3D scene follows: allocated vaults glow in the racks.
- **Load & seal** (allowed before cut-off) plays a forklift animation moving the vaults into the container and sets the container to Loaded.
- At sail time the container becomes Sailed and moves to sea tracking. A new empty container is then opened for the next sailing.

### 6.4 Job detail
Customer, addresses, volume, weight, vaults and their locations, status timeline (WareTrack-style stepper), assigned crew, truck and container, and notes.

### 6.5 Alerts
| Alert | Trigger |
|---|---|
| Cut-off approaching | container under 85% full within 48 h of cut-off |
| Scheduling conflict | crew/truck double-booked, or truck over m³ capacity |
| Long storage | job stored over 30 days and not allocated |
| Damage | damage noted at receiving |
| Overweight | container over max payload |

Clicking an alert flies the camera to its target or opens its panel.

### 6.6 Simulated clock
- One global sim time with pause/play, 1× / 10× / 60× (1× = 1 sim minute per real second) and +1 day.
- Time-based transitions: collection start/end → truck leaves/returns; cut-off passes → unloaded container is flagged; sail time → Sailed and moves on the map.

### 6.7 Persistence
- All state lives in a Zustand store persisted to localStorage (versioned key).
- "Reset demo" re-seeds from the deterministic generator.
- All localStorage access is wrapped in try/catch, so the app falls back to in-memory state.

## 7. Technical design
- **Next.js (App Router) + TypeScript + Tailwind**, pnpm.
- **3D:** `@react-three/fiber`, `@react-three/drei` (CameraControls, Html pins, useGLTF, Instances), `maath` easing for tweens. No physics.
- **SSR caveat:** the page shell and HUD render normally. The `<Canvas>` is loaded through `next/dynamic(..., { ssr: false })`, with a static isometric placeholder image and skeleton shown until the 3D is ready. GLB models are preloaded.
- **State:** Zustand with slices (jobs, warehouse, fleet, consolidation, sim, ui) + `persist`.
- **Drag-and-drop:** `@dnd-kit/core`.
- **Charts:** small hand-rolled SVG bars, matching the screenshots.
- **Domain logic** is pure TypeScript in `src/domain/`, with no React, so it can be unit tested:
  - `consolidation.ts` (`suggestLoad`, `fillStats`)
  - `scheduling.ts` (`findConflicts`)
  - `alerts.ts` (`deriveAlerts`)
  - `sim.ts` (`advance(state, minutes)` → state + events)
  - `slots.ts` (`nearestFreeSlots`)
- **Suggested structure:**
  ```
  src/app/            layout.tsx, page.tsx (shell)
  src/domain/         types + pure rules (above)
  src/data/seed.ts    deterministic generator (mulberry32)
  src/store/          zustand slices + persist
  src/scene/          World, Depot, Racks (instanced vaults), Yard, Trucks, Forklift,
                      ContainerBay, CameraRig (presets), Pins
  src/ui/             Sidebar, TopBar, SimClock, cards/*, panels/CrewBoard, panels/Jobs,
                      primitives (Card, Pill, HatchProgress)
  public/models/      Kenney GLBs
  ```
- **Performance:** instanced vaults, `dpr={[1, 2]}`, `frameloop="demand"` when the clock is paused and the camera is idle.

## 8. Acceptance criteria (demo walk)
1. The page loads with the HUD visible immediately and the 3D fading in. The top bar shows 287/400 · 14 · 78% · 2d 6h.
2. Dragging a booked job onto Crew B on Tuesday schedules it. Putting it on the double-booked truck shows a conflict alert.
3. Pressing play at 60×: the truck leaves the gate and returns, and the job appears in Inbound at dock.
4. Receive → 3 vaults animate into rack C, and occupancy becomes 290/400.
5. Load Planner → Suggest load on GRXU-401 reaches ≥ 90% without breaking the weight or position limits. Dragging a job to GRXU-402 updates both containers.
6. Load & seal → the forklift animation plays. After sail time the container appears on the sea map.
7. Clicking a vault opens the right job. Search finds a customer and flies the camera to their vaults.
8. Refreshing the page keeps the state. Reset demo restores the seed.


## 9. Build milestones
1. **Scaffold:** Next.js + Tailwind + R3F + Zustand + dnd-kit + Vitest. Write `docs/PRD.md`. Domain types, seed generator, pure rules **with unit tests**.
2. **HUD shell:** Sidebar, TopBar, sim clock, card primitives styled to the screenshots, over a static placeholder background.
3. **3D world:** depot, racks with instanced vaults, yard, container bay, camera presets, click-to-inspect, search fly-to.
4. **Workflows:** crew board, receiving, load planner, alerts, job detail.
5. **Simulation + animation:** truck trips, vault put-away, forklift loading, sailings, sea tracking card.
6. **Polish and perf:** loading states, frameloop tuning. Deploying to Vercel happens only if the user asks.

## 10. Verification
- `pnpm test`: Vitest on `src/domain/*`. Covers suggestLoad respecting limits, conflict detection, alert derivation, sim transitions and seed determinism.
- `pnpm build`: must pass with no SSR errors from the Canvas.
- `pnpm dev`, then walk through acceptance criteria 1–8 in the browser (Claude in Chrome), taking screenshots of each camera preset to compare against `screenshots/`.
