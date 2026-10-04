"use client";

import { useMemo } from "react";
import { trackedShips, type Voyage } from "@/domain/sea";
import { useDepot } from "@/store/provider";
import { Block } from "./Block";
import { Label } from "./Label";
import { CONTAINER, RIVER, SHIP, shipPose, SITE, type Vec3 } from "./layout";
import { CONTAINER_COLOUR, PALETTE } from "./palette";
import { SelectionMarker, useIsSelected, useSelectable } from "./SelectionMarker";

const { length: L, beam: B } = SHIP;
/** The hull's freeboard above the waterline, and its draft below it. */
const FREEBOARD = 1.3;
const DRAFT = 1.1;
/** The straight-sided hull runs from the stern to where the bow starts to taper. */
const BOW_START = L / 2 - 3.6;
const HULL_LENGTH = BOW_START + L / 2;
const DECK = FREEBOARD;
const BRIDGE = { x: -L / 2 + 2.6, length: 3.4, height: 3.4 };
/** The one 40ft box on deck, forward of the bridge. */
const BOX_X = BRIDGE.x + BRIDGE.length / 2 + 1 + CONTAINER.length / 2;

/** The river: water lapping the quay along the site plate's front edge, and a far bank. */
export function River() {
  const centre: Vec3 = [(RIVER.x0 + RIVER.x1) / 2, RIVER.level, (RIVER.z0 + RIVER.z1) / 2];
  return (
    <group>
      <mesh position={centre} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[RIVER.x1 - RIVER.x0, RIVER.z1 - RIVER.z0]} />
        <meshStandardMaterial color={PALETTE.water} roughness={0.35} metalness={0.05} />
      </mesh>
      {/* A darker fairway down the middle, where the ships sail. */}
      <mesh position={[centre[0], RIVER.level + 0.01, 75.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[RIVER.x1 - RIVER.x0, 20]} />
        <meshStandardMaterial color={PALETTE.waterDeep} roughness={0.35} metalness={0.05} />
      </mesh>
      {/* The far bank: a low strip of grass, the same height as the site plate. */}
      <Block
        position={[centre[0], RIVER.level - 0.2, RIVER.z1 + 5]}
        size={[RIVER.x1 - RIVER.x0, 1.7, 10]}
        color={PALETTE.lawn}
      />
      {/* The quay's edge along the site plate, picked out in the trim. */}
      <Block position={[(SITE.x0 + SITE.x1) / 2, -0.1, SITE.z1 - 0.15]} size={[SITE.x1 - SITE.x0, 0.12, 0.3]} color={PALETTE.trim} />
    </group>
  );
}

/** A low-poly feeder ship built in code, bow towards +x, its waterline at the origin, with one 40HC on deck. */
function ShipModel({ boxColour }: { boxColour: string }) {
  const bow = Math.SQRT1_2 * B;
  return (
    <>
      {/* Hull: straight sides, a white band at the deck, and a pointed bow. */}
      <Block position={[-L / 2 + HULL_LENGTH / 2, (FREEBOARD - DRAFT) / 2 - 0.2, 0]} size={[HULL_LENGTH, FREEBOARD + DRAFT - 0.4, B]} color={PALETTE.hull} />
      <Block position={[-L / 2 + HULL_LENGTH / 2, FREEBOARD - 0.2, 0]} size={[HULL_LENGTH, 0.4, B + 0.02]} color={PALETTE.hullBand} />
      <mesh position={[BOW_START, (FREEBOARD - DRAFT) / 2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <boxGeometry args={[bow, FREEBOARD + DRAFT, bow]} />
        <meshStandardMaterial color={PALETTE.hull} roughness={0.9} />
      </mesh>
      <mesh position={[BOW_START, FREEBOARD - 0.2, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[bow + 0.02, 0.4, bow + 0.02]} />
        <meshStandardMaterial color={PALETTE.hullBand} roughness={0.9} />
      </mesh>
      <Block position={[-L / 2 + HULL_LENGTH / 2, DECK + 0.05, 0]} size={[HULL_LENGTH - 0.4, 0.1, B - 0.4]} color={PALETTE.floor} />

      {/* Bridge at the stern, with its windows and wings, and the funnel behind it. */}
      <Block position={[BRIDGE.x, DECK + BRIDGE.height / 2, 0]} size={[BRIDGE.length, BRIDGE.height, B - 1.4]} color={PALETTE.wall} />
      <Block position={[BRIDGE.x + 0.4, DECK + BRIDGE.height + 0.15, 0]} size={[BRIDGE.length - 0.8, 0.3, B]} color={PALETTE.wall} />
      <Block position={[BRIDGE.x + BRIDGE.length / 2 + 0.01, DECK + BRIDGE.height - 0.6, 0]} size={[0.04, 0.6, B - 1.8]} color={PALETTE.bridgeGlass} />
      <Block position={[BRIDGE.x - 1.2, DECK + BRIDGE.height + 0.9, 0]} size={[1.1, 1.8, 1.2]} color={PALETTE.trim} />
      <Block position={[BRIDGE.x - 1.2, DECK + BRIDGE.height + 1.85, 0]} size={[1.15, 0.2, 1.25]} color={PALETTE.tyre} />

      {/* The container, and a mast at the bow. */}
      <Block position={[BOX_X, DECK + 0.1 + CONTAINER.height / 2, 0]} size={[CONTAINER.length, CONTAINER.height, CONTAINER.width]} color={boxColour} />
      <Block position={[BOX_X, DECK + 0.1 + CONTAINER.height + 0.02, 0]} size={[CONTAINER.length - 0.1, 0.04, CONTAINER.width - 0.1]} color={PALETTE.cut} />
      <Block position={[BOW_START + 0.6, DECK + 1.6, 0]} size={[0.14, 3.2, 0.14]} color={PALETTE.upright} />
    </>
  );
}

/** One ship on the river, clickable for its voyage and ETA. */
function Ship({ voyage }: { voyage: Voyage }) {
  const selection = useMemo(() => ({ kind: "ship" as const, containerId: voyage.containerId }), [voyage.containerId]);
  const selected = useIsSelected(selection);
  const handlers = useSelectable(selection);
  // Alternate weekly sailings take alternate lanes, so a ship keeps its lane all voyage.
  const week = Number.parseInt(voyage.voyage, 10);
  const { position, heading } = shipPose(voyage.progress, week % 2);
  return (
    <group position={position} rotation={[0, heading, 0]}>
      <group {...handlers}>
        <ShipModel boxColour={CONTAINER_COLOUR[week % CONTAINER_COLOUR.length]} />
      </group>
      {selected ? (
        <SelectionMarker selection={selection} footprint={[L, B]} height={DECK + BRIDGE.height + 3} />
      ) : (
        <Label text={`${voyage.vessel} · ${voyage.containerId}`} position={[0, DECK + BRIDGE.height + 3, 0]} />
      )}
    </group>
  );
}

/**
 * The ships at sea (Sea tracking), each a feeder with its one container,
 * sailing down the river as their voyages go on: the river stands in for the
 * whole passage to Sydney, so a ship nearly there is near the river mouth.
 */
export function Ships() {
  const depot = useDepot((s) => s.depot);
  const voyages = useMemo(() => trackedShips(depot), [depot]);
  return (
    <>
      {voyages.map((v) => (
        <Ship key={v.containerId} voyage={v} />
      ))}
    </>
  );
}
