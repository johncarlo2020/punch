import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { PoseFrame } from "../types";

export interface PunchHitEvent {
  x: number;
  y: number;
  hand: "left" | "right";
}

interface PunchTargetProps {
  pose: PoseFrame | null;
  onPunch: (event: PunchHitEvent) => void;
  bagDepth: number;
  punchMultiplier: number;
  debug?: boolean;
}

export function PunchTarget({ pose, onPunch, bagDepth, punchMultiplier, debug = false }: PunchTargetProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugRef = useRef<HTMLDivElement | null>(null);
  const hitUntilRef = useRef(0);
  const poseRef = useRef<PoseFrame | null>(pose);
  const onPunchRef = useRef(onPunch);
  const bagDepthRef = useRef(bagDepth);
  const punchMultiplierRef = useRef(punchMultiplier);

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);

  useEffect(() => {
    onPunchRef.current = onPunch;
  }, [onPunch]);

  useEffect(() => {
    bagDepthRef.current = bagDepth;
  }, [bagDepth]);

  useEffect(() => {
    punchMultiplierRef.current = punchMultiplier;
  }, [punchMultiplier]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (canvas === null) {
      return undefined;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.15, 6);
    camera.lookAt(0, 0.1, 0);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    const target = new THREE.Group();
    // Keep the bag slightly behind the fist plane so reaching forward is visible.
    target.position.set(0, 0.15, -2.5);
    scene.add(target);

    const bagMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xc91018,
      roughness: 0.26,
      metalness: 0.62,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.98,
    });
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 2.35, 48), bagMaterial);
    target.add(bag);

    const topRedBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.724, 0.724, 0.19, 48),
      new THREE.MeshStandardMaterial({
        color: 0xe0171f,
        roughness: 0.25,
        metalness: 0.52,
      }),
    );
    topRedBand.position.y = 0.79;
    target.add(topRedBand);

    const chromeBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.726, 0.726, 0.15, 48),
      new THREE.MeshStandardMaterial({
        color: 0xd8dee6,
        roughness: 0.14,
        metalness: 0.96,
      }),
    );
    chromeBand.position.y = 0.58;
    target.add(chromeBand);

    const bottomBlackBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.726, 0.726, 0.1, 48),
      new THREE.MeshStandardMaterial({
        color: 0x0e1218,
        roughness: 0.42,
        metalness: 0.55,
      }),
    );
    bottomBlackBand.position.y = -0.98;
    target.add(bottomBlackBand);

    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.025, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x17212d, transparent: true, opacity: 0.85 }),
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 1.175;
    target.add(topRing);

    const bottomRing = topRing.clone();
    bottomRing.position.y = -1.175;
    target.add(bottomRing);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.035, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xeef4ff, transparent: true, opacity: 0.38 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.z = 0.03;
    target.add(rim);

    const rightFist = createFistSphere(0xff8a5b);
    const leftFist = createFistSphere(0x66f2ff);
    scene.add(rightFist);
    scene.add(leftFist);

    // Debug: wireframe collision cylinder so the hit-box is visible.
    const BAG_RADIUS = 0.72;
    const BAG_HALF_HEIGHT = 1.175;
    const debugColliderGeo = new THREE.CylinderGeometry(BAG_RADIUS, BAG_RADIUS, BAG_HALF_HEIGHT * 2, 16, 1, true);
    const debugColliderMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, wireframe: true, transparent: true, opacity: 0.6 });
    const debugCollider = new THREE.Mesh(debugColliderGeo, debugColliderMat);

    if (debug) {
      scene.add(debugCollider);
    }

    scene.add(new THREE.HemisphereLight(0xfff0ea, 0x101820, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(-2, 3, 4);
    scene.add(keyLight);

    const resize = (): void => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;

      if (width === 0 || height === 0) {
        return;
      }

      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    let animationFrame = 0;

    // Bag collision constants — shared by debug collider and collision detection.
    const SPHERE_BASE_RADIUS = 0.1;
    const HIT_COOLDOWN_MS = 600;

    // Per-hand state for collision tracking (lives in the closure, not React state).
    const contact = { left: false, right: false };
    const lastHitTime = { left: -Infinity, right: -Infinity };
    const prevSpherePos = {
      left: new THREE.Vector3(),
      right: new THREE.Vector3(),
    };

    const animate = (time: number): void => {
      // Read live slider values every frame.
      const currentBagDepth = bagDepthRef.current;
      const BAG_WORLD_POS = new THREE.Vector3(0, 0.15, currentBagDepth);

      // Sync visual bag and debug collider to live depth.
      target.position.set(0, 0.15, currentBagDepth);
      if (debug) {
        debugCollider.position.copy(BAG_WORLD_POS);
      }

      const hitActive = time < hitUntilRef.current;
      const pulse = hitActive ? 1 + Math.sin(time * 0.045) * 0.08 : 1;
      target.scale.set(pulse, pulse, pulse);
      bagMaterial.color.setHex(hitActive ? 0xff3e37 : 0xc91018);
      bagMaterial.emissive.setHex(hitActive ? 0x8a0a0a : 0x2c0000);
      bagMaterial.emissiveIntensity = hitActive ? 0.95 : 0.35;
      target.rotation.y = Math.sin(time * 0.00035) * 0.035;
      updateFistSphere(leftFist, poseRef.current, "left", camera, punchMultiplierRef.current);
      updateFistSphere(rightFist, poseRef.current, "right", camera, punchMultiplierRef.current);

      // Live debug readout — updated directly to avoid React re-renders.
      if (debug && debugRef.current !== null) {
        const lZ = leftFist.position.z.toFixed(2);
        const rZ = rightFist.position.z.toFixed(2);
        const bagZ = currentBagDepth.toFixed(1);
        debugRef.current.textContent =
          `L sphere Z: ${lZ}  |  R sphere Z: ${rZ}  |  Bag Z: ${bagZ}  |  reach ×${punchMultiplierRef.current}`;
      }

      // ── 3D collision detection ────────────────────────────────────────────
      // Punch is triggered purely by the Three.js sphere intersecting the
      // cylinder bag — MediaPipe only drives position/scale of the spheres.
      for (const [hand, sphere] of [["left", leftFist], ["right", rightFist]] as const) {
        if (sphere.visible) {
          const sphereRadius = SPHERE_BASE_RADIUS * sphere.scale.x;
          const pos = sphere.position;

          const yOk = Math.abs(pos.y - BAG_WORLD_POS.y) <= BAG_HALF_HEIGHT + sphereRadius;
          const xzDist = Math.hypot(pos.x - BAG_WORLD_POS.x, pos.z - BAG_WORLD_POS.z);
          const touching = yOk && xzDist <= BAG_RADIUS + sphereRadius;

          // Require the sphere to be actively approaching the bag in XZ so a
          // sphere resting against the surface does not re-trigger on jitter.
          const prevXZDist = Math.hypot(
            prevSpherePos[hand].x - BAG_WORLD_POS.x,
            prevSpherePos[hand].z - BAG_WORLD_POS.z,
          );
          const approaching = xzDist < prevXZDist;

          if (
            touching &&
            !contact[hand] &&
            approaching &&
            time - lastHitTime[hand] >= HIT_COOLDOWN_MS
          ) {
            lastHitTime[hand] = time;
            hitUntilRef.current = time + 260;
            const projectedHit = sphere.position.clone().project(camera);
            const hitX = Math.min(1, Math.max(0, (projectedHit.x + 1) / 2));
            const hitY = Math.min(1, Math.max(0, (1 - projectedHit.y) / 2));
            onPunchRef.current({ x: hitX, y: hitY, hand });
          }

          contact[hand] = touching;
        }

        prevSpherePos[hand].copy(sphere.position);
      }
      // ─────────────────────────────────────────────────────────────────────

      renderer.render(scene, camera);
      animationFrame = requestAnimationFrame(animate);
    };

    animationFrame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      bag.geometry.dispose();
      bagMaterial.dispose();
      topRedBand.geometry.dispose();
      (topRedBand.material as THREE.Material).dispose();
      chromeBand.geometry.dispose();
      (chromeBand.material as THREE.Material).dispose();
      bottomBlackBand.geometry.dispose();
      (bottomBlackBand.material as THREE.Material).dispose();
      topRing.geometry.dispose();
      topRing.material.dispose();
      rim.geometry.dispose();
      rim.material.dispose();
      rightFist.geometry.dispose();
      (rightFist.material as THREE.Material).dispose();
      leftFist.geometry.dispose();
      (leftFist.material as THREE.Material).dispose();
      debugColliderGeo.dispose();
      debugColliderMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="punch-target" aria-hidden="true" />
      {debug && (
        <div
          ref={debugRef}
          style={{
            position: "absolute",
            top: 8,
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(0,0,0,0.55)",
            color: "#0f0",
            fontFamily: "monospace",
            fontSize: 12,
            padding: "4px 10px",
            borderRadius: 6,
            zIndex: 20,
            pointerEvents: "none",
            whiteSpace: "nowrap",
          }}
        />
      )}
    </>
  );
}

function createFistSphere(color: number): THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> {
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 24, 16),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.42,
      wireframe: true,
    }),
  );
  sphere.visible = false;
  return sphere;
}

function updateFistSphere(
  sphere: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>,
  pose: PoseFrame | null,
  hand: "left" | "right",
  camera: THREE.PerspectiveCamera,
  punchMultiplier: number,
): void {
  updateFistObject(sphere, pose, hand, camera, punchMultiplier);
}

function updateFistObject(
  object: THREE.Object3D,
  pose: PoseFrame | null,
  hand: "left" | "right",
  camera: THREE.PerspectiveCamera,
  punchMultiplier: number,
): void {
  if (pose == null) {
    // Show the loaded glove at the target origin until pose tracking starts.
    object.visible = true;
    return;
  }

  const wrist = hand === "left" ? pose.keypoints.leftWrist : pose.keypoints.rightWrist;
  const shoulder = hand === "left" ? pose.keypoints.leftShoulder : pose.keypoints.rightShoulder;
  const elbow = hand === "left" ? pose.keypoints.leftElbow : pose.keypoints.rightElbow;

  if (wrist.visibility < 0.25) {
    object.visible = true;
    return;
  }

  // 2D arm foreshortening: when the arm extends toward the camera the
  // wrist-to-shoulder screen distance becomes shorter than the sum of the
  // two segments (shoulder→elbow + elbow→wrist). This is a reliable depth
  // proxy that only uses accurate X/Y coordinates, not the noisy pose Z.
  const elbowToWrist2D = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y);
  const shoulderToElbow2D = Math.hypot(shoulder.x - elbow.x, shoulder.y - elbow.y);
  const wristToShoulder2D = Math.hypot(wrist.x - shoulder.x, wrist.y - shoulder.y);
  const segmentSum = elbowToWrist2D + shoulderToElbow2D;
  const forwardExtension = segmentSum > 0.01
    ? Math.max(0, 1 - wristToShoulder2D / segmentSum)
    : 0;
  // forwardExtension: ~0 = arm at rest, ~0.3–0.5 = fist punching toward camera

  const viewDistance = camera.position.z;
  const viewHeight = 2 * Math.tan((camera.fov * Math.PI) / 360) * viewDistance;
  const viewWidth = viewHeight * camera.aspect;
  const screenX = Math.max(0, Math.min(1, 1 - wrist.x));
  const screenY = Math.max(0, Math.min(1, wrist.y));
  const worldX = (screenX - 0.5) * viewWidth;
  const worldY = (0.5 - screenY) * viewHeight + 0.15;
  // Sphere starts in front of the bag (Z=0.5) and moves toward the bag (Z≈-1.6)
  // as the arm extends forward. Positive forwardExtension → more negative Z.
  // (1 - forwardExtension): 0 when arm is bent/guard, grows as arm extends toward camera.
  // This is the correct direction: more extension → more negative worldZ → sphere approaches bag.
  const worldZ = Math.max(-8, Math.min(0.5, 0.5 - (1 - forwardExtension) * punchMultiplier));
  // Sphere grows as the arm extends, reinforcing the depth cue.
  const visualScale = 1 + forwardExtension * 2.5;

  const target = new THREE.Vector3(worldX, worldY, worldZ);

  // Dead zone: skip the lerp if the hand barely moved to suppress detector jitter.
  if (object.position.distanceTo(target) > 0.015) {
    object.position.lerp(target, 0.12);
  }
  object.scale.setScalar(visualScale);
  setObjectOpacity(object, pose.fists[hand] ? 0.9 : 0.55);
  object.visible = true;
}

function setObjectOpacity(object: THREE.Object3D, opacity: number): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }

    const materials = Array.isArray(child.material) ? child.material : [child.material];

    for (const material of materials) {
      material.transparent = true;
      material.opacity = opacity;
    }
  });
}

