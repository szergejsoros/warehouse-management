"use client";

import { CameraControls } from "@react-three/drei";
import { useEffect, useRef } from "react";
import { Spherical, Vector3 } from "three";
import { useDepot } from "@/store/provider";
import { CAMERA_DISTANCE, distanceToZoom, focusView, viewFor, zoomToDistance } from "./views";

/** Zoom changes smaller than this are the rig hearing its own echo, not a request. */
const ZOOM_EPSILON = 0.002;

/** Nearer than this (metres) to where it's heading, the camera has visibly arrived. */
const ARRIVED = 0.02;

const spherical = new Spherical();
const [now, end] = [new Vector3(), new Vector3()];
/** Whether both the camera and what it looks at are within `ARRIVED` of their destinations. */
const arrived = (controls: CameraControls) =>
  controls.getPosition(now, false).distanceTo(controls.getPosition(end, true)) < ARRIVED &&
  controls.getTarget(now, false).distanceTo(controls.getTarget(end, true)) < ARRIVED;
/** Where the camera is heading, not where it is mid-flight, so a click during a flight steps from its destination. */
const destinationZoom = (controls: CameraControls) => distanceToZoom(controls.getSpherical(spherical, true).radius);

/**
 * Orbit/pan/zoom controls that fly smoothly to the active sidebar preset (or
 * the search result picked within it), and
 * keep the store's zoom level and the camera distance in step both ways: the
 * HUD slider dollies the camera, and wheel zooms and preset flights move the slider.
 */
export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const preset = useDepot((s) => s.ui.activePreset);
  const flyTo = useDepot((s) => s.ui.flyTo);
  const zoom = useDepot((s) => s.ui.zoom);
  const setZoom = useDepot((s) => s.setZoom);
  const placed = useRef(false);

  useEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    const view = flyTo ? focusView(flyTo.target) : viewFor(preset);
    // Jump on first mount; fly on every change after that.
    void controls.setLookAt(...view.position, ...view.target, placed.current);
    placed.current = true;
    setZoom(destinationZoom(controls));
  }, [preset, flyTo, setZoom]);

  useEffect(() => {
    const controls = ref.current;
    // Null until the first placement reports in, so mounting never dollies away from the preset's framing.
    if (!controls || zoom === null || Math.abs(destinationZoom(controls) - zoom) < ZOOM_EPSILON) return;
    void controls.dollyTo(zoomToDistance(zoom), true);
  }, [zoom]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      smoothTime={0.7}
      draggingSmoothTime={0.12}
      minDistance={CAMERA_DISTANCE.min}
      maxDistance={CAMERA_DISTANCE.max}
      maxPolarAngle={Math.PI * 0.42}
      onChange={() => {
        // Damping creeps the last millimetres for seconds, re-rendering all the while;
        // once the camera is that close, land it so the frame loop can sleep.
        if (arrived(ref.current!)) ref.current!.stop();
        const next = destinationZoom(ref.current!);
        if (zoom === null || Math.abs(next - zoom) >= ZOOM_EPSILON) setZoom(next);
      }}
    />
  );
}
