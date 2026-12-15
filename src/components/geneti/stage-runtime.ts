import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { type Ghost, type Molecule, type RenderAtom, type RenderBond } from "@/lib/genetics/model";
import type { AssemblyState, CellKind, Representation, Scale, Vec3, Visibility } from "@/lib/genetics/types";

export type StageSnapshot = {
  key: string;
  cameraKey: string;
  mode: "molecule" | "compare" | "context" | "assembly" | "topology" | "translation";
  molecule: Molecule | null;
  compare: { label: string; molecule: Molecule }[] | null;
  open: Record<number, number>;
  ghosts: Ghost[];
  visibility: Visibility;
  representation: Representation;
  selection: string | null;
  measureIds: string[];
  scale: Scale;
  cellKind: CellKind;
  historicalFiber: boolean;
  isolate: boolean;
  assembly: AssemblyState;
  translation: { rna: string; protein: string; step: number } | null;
  autoRotate: boolean;
};

type Hooks = {
  getSnapshot: () => StageSnapshot;
  onPick: (id: string | null) => void;
  onDescend: (scale: Scale) => void;
  onFail: (message: string) => void;
};

const BASE_COLOR: Record<string, number> = {
  A: 0xe15a4a,
  T: 0xe2b657,
  G: 0x3dbea8,
  C: 0x7aa2e3,
  U: 0xc98bd0,
};
const ELEMENT: Record<string, number> = { C: 0xd5dbd8, N: 0x7aa2e3, O: 0xe15a4a, P: 0xe2a04a };
const STRAND: Record<"A" | "B", number> = { A: 0x8fd9cf, B: 0xe0b08a };
const STICK: Record<string, number> = { C: 0.32, N: 0.33, O: 0.31, P: 0.4 };
const VDW: Record<string, number> = { C: 1.7, N: 1.55, O: 1.52, P: 1.8 };

const DESCEND: Record<string, Scale> = {
  organism: "tissue",
  tissue: "cell",
  cell: "nucleus",
  nucleus: "chromosome",
  nucleoid: "helix",
  chromosome: "chromatin",
  chromatin: "nucleosome",
  nucleosome: "helix",
  mitochondrion: "helix",
};

export function mountStage(host: HTMLElement, hooks: Hooks): () => void {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  } catch {
    hooks.onFail("WebGL could not start. A flat diagram is shown instead.");
    return () => undefined;
  }
  if (!renderer.getContext()) {
    hooks.onFail("WebGL is unavailable in this browser. A flat diagram is shown instead.");
    renderer.dispose();
    return () => undefined;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000206, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.className = "stage-canvas";
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "Interactive DNA model. Drag to orbit, scroll or pinch to zoom, click to select.");
  renderer.domElement.tabIndex = 0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 800);
  camera.position.set(0, 0, 42);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  // Left mouse drag: horizontal yaw and vertical pitch.
  controls.enableRotate = true;
  controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;

  // Allow unrestricted horizontal rotation.
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;

  // Allow vertical rotation without flipping through the poles.
  controls.minPolarAngle = 0.01;
  controls.maxPolarAngle = Math.PI - 0.01;

  controls.rotateSpeed = 1.0;


  controls.target.set(0, 0, 0);
  let manualCameraInteraction = false;
  controls.addEventListener("start", () => { manualCameraInteraction = true; });
  controls.addEventListener("end", () => { manualCameraInteraction = false; });

  scene.add(new THREE.HemisphereLight(0xd7efe9, 0x0b1214, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.45);
  key.position.set(24, 32, 18);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9eb8c6, 0.4);
  fill.position.set(-20, -8, -12);
  scene.add(fill);

  const spin = new THREE.Group();
  scene.add(spin);

  // Compare mode: each displayed form spins in place about its own
  // longitudinal (helical) axis, at its own fixed display slot, instead of
  // the whole trio rotating together about the shared bounding-box centre
  // (which reads as the three models orbiting one another) and instead of
  // a single world-vertical axis (which, unless a form's helix happens to
  // already run vertically, reads as the form pitching/tumbling rather
  // than spinning along its own backbone). Repopulated on every rebuild();
  // empty outside compare mode.
  let compareSpinTargets: { group: THREE.Object3D; axis: THREE.Vector3 }[] = [];

  // Fixed local vertical axis for upright model yaw.
  const autoRotationAxis = new THREE.Vector3(0, 1, 0);
  const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");

  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const box = new THREE.BoxGeometry(1, 1, 1);

  let lastKey = "";
  let lastCam = "";
  let lastMark = "";
  let frame = 0;
  let stopped = false;
  let previousFrameTime = 0;

  const resize = () => {
    const rect = host.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  const reset = () => {
    lastCam = "";
  };
  window.addEventListener("geneti-reset-camera", reset);

  let pointer: { x: number; y: number } | null = null;
  const down = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY };
  };
  const up = (event: PointerEvent) => {
    if (!pointer) return;
    const moved = Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y);
    pointer = null;
    if (moved > 6) return;
    const id = pick(event);
    if (event.detail >= 2 && id && DESCEND[id]) {
      const snap = hooks.getSnapshot();
      const target = snap.cellKind === "prokaryote" && id === "cell" ? "nucleoid" : DESCEND[id];
      if (snap.cellKind === "prokaryote" && (id === "chromosome" || id === "chromatin" || id === "nucleosome")) return;
      hooks.onDescend(target);
      return;
    }
    hooks.onPick(id);
  };
  renderer.domElement.addEventListener("pointerdown", down);
  renderer.domElement.addEventListener("pointerup", up);
  let keyboardPickIndex = -1;
  const onCanvasKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowLeft") return;
    const ids = new Set<string>();
    spin.traverse((object) => {
      const id = object.userData.pick;
      if (typeof id === "string") ids.add(id);
    });
    const options = [...ids];
    if (!options.length) return;
    event.preventDefault();
    const direction = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
    keyboardPickIndex = (keyboardPickIndex + direction + options.length) % options.length;
    hooks.onPick(options[keyboardPickIndex] ?? null);
  };
  renderer.domElement.addEventListener("keydown", onCanvasKeyDown);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(event: PointerEvent): string | null {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(spin.children, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (typeof obj.userData.pick === "string") return obj.userData.pick;
        obj = obj.parent;
      }
    }
    return null;
  }

  function loop() {
    if (stopped) return;
    frame = requestAnimationFrame(loop);
    const snap = hooks.getSnapshot();
    if (snap.key !== lastKey) {
      rebuild(snap);
      lastKey = snap.key;
      lastMark = "";
    }
    if (snap.cameraKey !== lastCam) {
      fit(snap);
      lastCam = snap.cameraKey;
    }
    const mark = `${snap.selection ?? ""}|${snap.measureIds.join(",")}|${snap.isolate}`;
    if (mark !== lastMark) {
      highlight(snap);
      lastMark = mark;
    }
    const now = performance.now();
    const deltaSeconds = previousFrameTime === 0 ? 0 : Math.min((now - previousFrameTime) / 1000, 0.05);
    previousFrameTime = now;
    const reduceMotion = motionPreference?.matches ?? false;
    // Positive Y rotation is yaw. Delta-time keeps the speed consistent
    // across displays with different refresh rates.
    if (snap.autoRotate && !reduceMotion && !manualCameraInteraction) {
      if (snap.mode === "compare" && compareSpinTargets.length) {
        // Spin each compared form about its own helical axis, in place.
        // `spin` itself is left unrotated so the trio's shared layout
        // (and the camera's orbit target) stays put; only the mouse-driven
        // OrbitControls move the viewpoint around the group.
        for (const target of compareSpinTargets) {
          target.group.rotateOnAxis(target.axis, deltaSeconds * 0.32);
        }
      } else {
        // Explicit world-Y yaw. No pitch or roll components.
        // Default rotation: vertical yaw.
        autoRotationAxis.set(0, 1, 0);

        // Molecular structures: longitudinal rotation.
        const molecule = snap.molecule;
        const axis = molecule?.axis;

        if (snap.mode === "molecule" && molecule && axis && axis.length > 1) {
          const first = axis[0]!;
          const last = axis[axis.length - 1]!;

          const dx = last[0] - first[0];
          const dy = last[1] - first[1];
          const dz = last[2] - first[2];
          const length = Math.hypot(dx, dy, dz);

          if (length > 1e-6) {
            autoRotationAxis.set(
              dx / length,
              dy / length,
              dz / length
            );
          }
        }

        spin.rotateOnAxis(autoRotationAxis, deltaSeconds * 0.32);
      }
    }
    controls.update();
    renderer.render(scene, camera);
  }
  loop();

  function rebuild(snap: StageSnapshot) {
    while (spin.children.length) {
      const child = spin.children[0]!;
      spin.remove(child);
      disposeNode(child);
    }

    compareSpinTargets = [];

    // `spin` is the yaw pivot. Keep all rendered geometry in a child group
    // translated so the chosen structural centre sits at the pivot origin.
    spin.position.set(0, 0, 0);
    spin.rotation.set(0, 0, 0);
    spin.quaternion.identity();

    const content = new THREE.Group();
    if (snap.mode === "molecule" && snap.molecule) content.add(moleculeGroup(snap.molecule, snap));
    else if (snap.mode === "compare" && snap.compare) content.add(compareGroup(snap, compareSpinTargets));
    else if (snap.mode === "assembly") content.add(assemblyGroup(snap.assembly));
    else if (snap.mode === "topology") content.add(topologyGroup());
    else if (snap.mode === "translation" && snap.translation) content.add(translationGroup(snap.translation));
    else content.add(contextGroup(snap));

    const bounds = new THREE.Box3().setFromObject(content);
    const pivot = bounds.isEmpty() ? new THREE.Vector3() : bounds.getCenter(new THREE.Vector3());

    // DNA rotates about the midpoint of its longitudinal structural axis,
    // not about an endpoint or the global scene origin.
    if (snap.mode === "molecule" && snap.molecule && snap.molecule.axis.length > 1) {
      const axis = snap.molecule.axis;
      const first = new THREE.Vector3(axis[0]![0], axis[0]![1], axis[0]![2]);
      const lastPoint = axis[axis.length - 1]!;
      const last = new THREE.Vector3(lastPoint[0], lastPoint[1], lastPoint[2]);
      pivot.copy(first).add(last).multiplyScalar(0.5);
    }

    content.position.sub(pivot);
    spin.position.copy(pivot);
    spin.add(content);
  }

  function fit(snap: StageSnapshot) {
    const box = new THREE.Box3().setFromObject(spin);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 4);
    const dist = (maxDim / (2 * Math.tan((camera.fov * Math.PI) / 360))) * 1.28;
    controls.target.copy(center);
    camera.position.set(center.x, center.y, center.z + dist);
    camera.near = Math.max(0.05, dist / 80);
    camera.far = dist * 40;
    camera.updateProjectionMatrix();
    controls.update();
    if (snap.mode === "context") controls.autoRotate = false;
  }

  function highlight(snap: StageSnapshot) {
    spin.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const material = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!material || !material.emissive || material.userData.base === undefined) return;
      const pickId = mesh.userData.pick as string | undefined;
      const nucId = mesh.userData.nucId as string | undefined;
      const selected = matches(snap.selection, pickId, nucId) || snap.measureIds.some((id) => matches(id, pickId, nucId));
      material.emissive.setHex(selected ? 0x14584c : 0x000000);
      material.emissiveIntensity = selected ? 0.85 : 0;
      if (snap.isolate && nucId && snap.selection && !matches(snap.selection, pickId, nucId)) {
        material.opacity = 0.12;
        material.transparent = true;
      } else if (material.userData.baseOpacity !== undefined) {
        material.opacity = material.userData.baseOpacity as number;
        material.transparent = (material.userData.baseOpacity as number) < 0.99;
      }
    });
  }

  function moleculeGroup(molecule: Molecule, snap: StageSnapshot): THREE.Group {
    const group = new THREE.Group();
    const showAtoms = snap.representation === "ballstick" || snap.representation === "spacefill";
    const showSlabs = snap.representation === "teaching" || snap.representation === "bases";
    const showTubes = snap.representation === "teaching" || snap.representation === "backbone";
    const showBonds = snap.representation === "ballstick";
    const showH = snap.visibility.hbonds && snap.representation !== "spacefill" && snap.representation !== "backbone";
    const pos = new Map<string, THREE.Vector3>();
    const nucById = new Map(molecule.nucleotides.map((nuc) => [nuc.id, nuc]));

    const visual = (point: Vec3, nucId: string) => {
      const nuc = nucById.get(nucId);
      const open = nuc ? (snap.open[nuc.pairIndex] ?? 0) : 0;
      const out = nuc?.outward ?? [0, 0, 0];
      return new THREE.Vector3(point[0] + out[0] * open, point[1] + out[1] * open, point[2] + out[2] * open);
    };

    for (const atom of molecule.atoms) {
      if (atom.name.startsWith("HB")) continue;
      const nuc = nucById.get(atom.nucId);
      if (!nuc) continue;
      if (!strandOn(snap.visibility, nuc.strand)) continue;
      pos.set(atom.id, visual(atom.pos, atom.nucId));
      if (!showAtoms) continue;
      if (snap.representation === "backbone" && atom.role !== "phosphate") continue;
      const radius = snap.representation === "spacefill" ? (VDW[atom.element] ?? 1.5) : atom.schematic ? (atom.role === "base" ? 1.15 : 0.72) : (STICK[atom.element] ?? 0.3);
      const color = atom.schematic && atom.role === "base" ? (BASE_COLOR[nuc.base] ?? 0xffffff) : (ELEMENT[atom.element] ?? 0xcccccc);
      const mesh = new THREE.Mesh(sphere, makeMat(color));
      mesh.scale.setScalar(radius);
      mesh.position.copy(pos.get(atom.id)!);
      tag(mesh, atom.id, atom.nucId);
      group.add(mesh);
    }

    if (showSlabs) {
      for (const nuc of molecule.nucleotides) {
        if (!strandOn(snap.visibility, nuc.strand)) continue;
        const mesh = new THREE.Mesh(box, makeMat(BASE_COLOR[nuc.base] ?? 0xffffff));
        mesh.scale.set(4.5, 4.2, 1.35);
        mesh.position.copy(visual(nuc.slab.center, nuc.id));
        const basis = new THREE.Matrix4().makeBasis(vec(nuc.slab.x), vec(nuc.slab.y), vec(nuc.slab.z));
        mesh.quaternion.setFromRotationMatrix(basis);
        tag(mesh, nuc.id, nuc.id);
        group.add(mesh);
      }
    }

    const bonds = molecule.bonds.filter((bond) => (bond.kind === "hbond" ? showH : showBonds));
    for (const bond of bonds) {
      const a = endpoint(bond, molecule, pos, "from", snap);
      const b = endpoint(bond, molecule, pos, "to", snap);
      if (!a || !b) continue;
      group.add(bondMesh(a, b, bond.kind === "hbond" ? 0.07 : 0.13, bond.kind === "hbond" ? 0xb7fff3 : 0xc5d0cc, bond.kind === "hbond" ? 0.75 : 1));
    }

    if (showTubes) {
      for (const tube of molecule.tubes) {
        if (!strandOn(snap.visibility, tube.strand)) continue;
        const points = tube.points.map((point) => visual(point.pos, point.nucId));
        if (points.length < 2) continue;
        const curve = new THREE.CatmullRomCurve3(points);
        const geo = new THREE.TubeGeometry(curve, points.length * 6, snap.representation === "backbone" ? 0.72 : 0.42, 8, false);
        const mesh = new THREE.Mesh(geo, makeMat(STRAND[tube.strand], 0.92));
        mesh.userData.pick = `strand:${tube.strand}`;
        group.add(mesh);
      }
    }

    if (snap.visibility.labels) {
      for (const nuc of molecule.nucleotides) {
        if (!nuc.end || !strandOn(snap.visibility, nuc.strand)) continue;
        const sprite = label(`${nuc.end}′ ${nuc.strand}`, nuc.strand === "A" ? "#c8fff4" : "#ffd7bf", 7);
        sprite.position.copy(visual(nuc.label, nuc.id));
        group.add(sprite);
      }
    }
    if (snap.visibility.grooves) {
      for (const groove of molecule.grooves) {
        const sprite = label(groove.kind === "major" ? "major groove" : "minor groove", "#d5e6e1", 9);
        sprite.position.set(groove.position[0], groove.position[1], groove.position[2]);
        group.add(sprite);
      }
    }
    if (snap.visibility.axis && molecule.axis.length > 1) {
      const geo = new THREE.BufferGeometry().setFromPoints(molecule.axis.map((point) => new THREE.Vector3(...point)));
      group.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x3de0c4, transparent: true, opacity: 0.7 })));
    }
    if (snap.visibility.waters) {
      for (const water of molecule.waters) {
        const mesh = new THREE.Mesh(sphere, makeMat(0x9ecbff, 0.45));
        mesh.scale.setScalar(0.28);
        mesh.position.set(water[0], water[1], water[2]);
        mesh.userData.pick = "water";
        group.add(mesh);
      }
    }
    for (const ghost of snap.ghosts) {
      const a = molecule.nucleotides.find((nuc) => nuc.strand === "A" && nuc.pairIndex === ghost.pairIndex);
      const b = molecule.nucleotides.find((nuc) => nuc.strand === "B" && nuc.pairIndex === ghost.pairIndex);
      if (!a || !b) continue;
      const pa = visual(a.slab.center, a.id);
      const pb = visual(b.slab.center, b.id);
      const mesh = new THREE.Mesh(box, makeMat(ghost.kind === "rna" ? 0xc98bd0 : ghost.kind === "primer" ? 0xe2b657 : 0x3de0c4, 0.85));
      mesh.scale.set(3.2, 2.4, 1.1);
      mesh.position.lerpVectors(pa, pb, ghost.strand === "A" ? 0.32 : 0.68);
      mesh.userData.pick = `ghost:${ghost.kind}:${ghost.pairIndex}`;
      group.add(mesh);
    }
    return group;
  }

  function compareGroup(snap: StageSnapshot, spinTargets: { group: THREE.Object3D; axis: THREE.Vector3 }[]): THREE.Group {
    const group = new THREE.Group();
    const offsets = [-34, 0, 34];
    snap.compare?.forEach((entry, index) => {
      const child = moleculeGroup(entry.molecule, { ...snap, representation: "teaching", ghosts: [], open: {} });
      child.traverse((obj) => {
        if (obj.userData.pick) obj.userData.pick = `compare:${entry.label}`;
      });

      // Recentre this form on its own structural axis midpoint, and derive
      // its own longitudinal direction — the same rule the single-molecule
      // view uses for both. Centring makes it spin about its own centre
      // rather than an arbitrary point in its raw coordinate data; using
      // its own axis direction (rather than a fixed world-up axis) makes it
      // spin along its own backbone rather than tumbling/pitching, since a
      // form's helix is not guaranteed to run world-vertical.
      const axisPoints = entry.molecule.axis;
      let localPivot = new THREE.Vector3();
      let spinAxis = new THREE.Vector3(0, 1, 0);
      if (axisPoints.length > 1) {
        const first = axisPoints[0]!;
        const last = axisPoints[axisPoints.length - 1]!;
        localPivot = new THREE.Vector3((first[0] + last[0]) / 2, (first[1] + last[1]) / 2, (first[2] + last[2]) / 2);
        const dx = last[0] - first[0];
        const dy = last[1] - first[1];
        const dz = last[2] - first[2];
        const length = Math.hypot(dx, dy, dz);
        if (length > 1e-6) spinAxis = new THREE.Vector3(dx / length, dy / length, dz / length);
      } else {
        const box = new THREE.Box3().setFromObject(child);
        if (!box.isEmpty()) localPivot = box.getCenter(new THREE.Vector3());
      }
      child.position.sub(localPivot);

      // This pivot group sits at the form's fixed display slot and is what
      // actually spins (see loop()); its own position never changes, so the
      // form yaws in place instead of the trio orbiting a shared centre.
      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(offsets[index] ?? 0, 0, 0);
      pivotGroup.add(child);
      group.add(pivotGroup);
      spinTargets.push({ group: pivotGroup, axis: spinAxis });

      const sprite = label(`${entry.label}-DNA`, "#e7f2ef", 12);
      sprite.position.set(offsets[index] ?? 0, 22, 0);
      group.add(sprite);
    });
    return group;
  }

  function contextGroup(snap: StageSnapshot): THREE.Group {
    const group = new THREE.Group();
    const pro = snap.cellKind === "prokaryote";
    const scale = snap.scale;
    if (scale === "organism") {
      group.add(blob(8, 18, 0x16343a, "organism", 0.35));
      const cell = new THREE.Mesh(sphere, makeMat(0x3de0c4, 0.9));
      cell.scale.setScalar(1.1);
      cell.position.set(2.2, 4, 3);
      tag(cell, "cell", "");
      group.add(cell);
      group.add(at(label("Representative animal · not anatomy", "#d7ebe6", 16), 0, 24, 0));
    } else if (scale === "tissue") {
      for (let i = 0; i < 8; i++) {
        const mesh = new THREE.Mesh(sphere, makeMat(i === 3 ? 0x1c4a46 : 0x12343a, 0.55));
        mesh.scale.setScalar(4.2);
        mesh.position.set((i % 4) * 9 - 13, Math.floor(i / 4) * 9 - 4, (i % 3) * 1.5);
        tag(mesh, "cell", "");
        group.add(mesh);
      }
      group.add(at(label("Tissue · schematic cells", "#d7ebe6", 14), 0, 12, 0));
    } else if (scale === "cell" && !pro) {
      const membrane = new THREE.Mesh(sphere, makeMat(0x8fd9cf, 0.16));
      membrane.scale.setScalar(16);
      tag(membrane, "cell", "");
      group.add(membrane);
      const nucleus = new THREE.Mesh(sphere, makeMat(0x3de0c4, 0.38));
      nucleus.scale.setScalar(6.2);
      tag(nucleus, "nucleus", "");
      group.add(nucleus);
      const mito = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 3.2, 4, 10), makeMat(0xe0b08a, 0.8));
      mito.position.set(8, -3, 2);
      mito.rotation.z = 0.8;
      tag(mito, "mitochondrion", "");
      group.add(mito);
      group.add(at(label("Animal cell", "#e7f2ef", 14), 0, 18, 0));
    } else if (scale === "cell" && pro) {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(6, 14, 6, 16), makeMat(0x8fd9cf, 0.2));
      body.rotation.z = Math.PI / 2;
      tag(body, "cell", "");
      group.add(body);
      group.add(tangle(-2, 0, 0, "nucleoid"));
      const plasmid = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.18, 8, 24), makeMat(0xe2b657, 0.9));
      plasmid.position.set(6, 2, 1);
      plasmid.userData.pick = "topology";
      group.add(plasmid);
      group.add(at(label("Bacterium · nucleoid, no nucleus", "#e7f2ef", 12), 0, 10, 0));
    } else if (scale === "nucleoid" || (scale === "nucleus" && pro)) {
      group.add(tangle(0, 0, 0, "nucleoid"));
      group.add(at(label("Nucleoid · not a nucleus", "#e7f2ef", 12), 0, 8, 0));
    } else if (scale === "nucleus") {
      const shell = new THREE.Mesh(sphere, makeMat(0x8fd9cf, 0.18));
      shell.scale.setScalar(12);
      tag(shell, "nucleus", "");
      group.add(shell);
      group.add(chromatinFiber(4, false));
      group.add(at(label("Nucleus · interphase sketch", "#e7f2ef", 12), 0, 14, 0));
    } else if (scale === "chromosome") {
      group.add(chromatid(-1.2));
      group.add(chromatid(1.2));
      const cen = new THREE.Mesh(sphere, makeMat(0xe2b657, 1));
      cen.scale.setScalar(0.7);
      tag(cen, "chromosome", "");
      group.add(cen);
      group.add(at(label("Mitotic chromosome · schematic", "#e7f2ef", 11), 0, 8, 0));
    } else if (scale === "chromatin") {
      group.add(chromatinFiber(7, false));
      if (snap.historicalFiber) {
        const old = chromatinFiber(3, true);
        old.position.set(10, -2, 0);
        group.add(old);
        group.add(at(label("Historical 30-nm drawing", "#e2b657", 8), 10, 6, 0));
      }
      group.add(at(label("Chromatin · irregular", "#e7f2ef", 11), -2, 8, 0));
    } else if (scale === "nucleosome") {
      group.add(nucleosomeMesh());
    } else {
      group.add(at(label(scale, "#e7f2ef", 10), 0, 0, 0));
    }
    return group;
  }

  function nucleosomeMesh(): THREE.Group {
    const group = new THREE.Group();
    const names = ["H2A", "H2B", "H3", "H4"];
    names.forEach((name, i) => {
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(sphere, makeMat(i % 2 ? 0xe0b08a : 0x8fd9cf, 0.95));
        mesh.scale.setScalar(1.15);
        const a = (i / 4) * Math.PI + side * 0.4;
        mesh.position.set(Math.cos(a) * 1.4, (i - 1.5) * 0.7, Math.sin(a) * 1.4 * side);
        tag(mesh, "histone", "");
        group.add(mesh);
      }
    });
    class Wrap extends THREE.Curve<THREE.Vector3> {
      constructor() {
        super();
      }
      getPoint(t: number) {
        const turns = 1.7;
        const a = t * Math.PI * 2 * turns;
        return new THREE.Vector3(Math.cos(a) * 3.3, (t - 0.5) * 3.4, Math.sin(a) * 3.3);
      }
    }
    const dna = new THREE.Mesh(new THREE.TubeGeometry(new Wrap(), 80, 0.28, 8, false), makeMat(0x3de0c4, 1));
    tag(dna, "nucleosome", "");
    group.add(dna);
    group.add(at(label("Nucleosome · ~147 bp reference", "#e7f2ef", 8), 0, 5.5, 0));
    return group;
  }

  function translationGroup(info: { rna: string; protein: string; step: number }): THREE.Group {
    const group = new THREE.Group();
    const letters = info.rna.slice(0, 24).split("");
    letters.forEach((letter, i) => {
      const mesh = new THREE.Mesh(box, makeMat(BASE_COLOR[letter] ?? 0xaaaaaa, 1));
      mesh.scale.set(1.1, 1.1, 0.4);
      mesh.position.set(i * 1.5 - 16, 0, 0);
      mesh.userData.pick = "mrna";
      group.add(mesh);
    });
    const large = new THREE.Mesh(sphere, makeMat(0x8fd9cf, 0.35));
    large.scale.set(4.5, 3.2, 3.2);
    const index = Math.min(letters.length - 3, Math.max(0, info.step * 3));
    large.position.set(index * 1.5 - 16, 0.2, 1.2);
    tag(large, "ribosome", "");
    group.add(large);
    const small = new THREE.Mesh(sphere, makeMat(0xe0b08a, 0.55));
    small.scale.set(2.4, 1.8, 2);
    small.position.set(index * 1.5 - 16, -0.4, -1.4);
    tag(small, "ribosome", "");
    group.add(small);
    group.add(at(label(info.protein || "peptide", "#e7f2ef", 10), index * 1.5 - 16, 5, 0));
    group.add(at(label("Translation schematic · not a ribosome structure", "#d7ebe6", 9), 0, -5, 0));
    return group;
  }

  function assemblyGroup(assembly: AssemblyState): THREE.Group {
    const group = new THREE.Group();
    const sugarOn = assembly.sugarAttached;
    const phosOn = assembly.phosphateAttached;
    const baseX = sugarOn ? 2.2 : 8;
    const phosX = phosOn ? -2.4 : -8;
    const phosphate = cluster([-0.3, 0.4, 0.2, -0.2], 0xe2a04a, 0.55);
    phosphate.position.set(phosX, 0, 0);
    tag(phosphate, "phosphate", "");
    group.add(phosphate);
    const sugar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.35, 5), makeMat(0xe7d7c3, 1));
    sugar.position.set(0, 0, 0);
    tag(sugar, "sugar", "");
    group.add(sugar);
    const base = new THREE.Mesh(box, makeMat(BASE_COLOR[assembly.base] ?? 0xe15a4a, 1));
    base.scale.set(2.2, 2.6, 0.5);
    base.position.set(baseX, 0.2, 0);
    tag(base, "base", "");
    group.add(base);
    if (sugarOn) group.add(bondMesh(new THREE.Vector3(1.2, 0, 0), new THREE.Vector3(baseX - 1.1, 0.2, 0), 0.12, 0xd5dbd8, 1));
    if (phosOn) group.add(bondMesh(new THREE.Vector3(phosX + 0.8, 0, 0), new THREE.Vector3(-1.3, 0, 0), 0.12, 0xd5dbd8, 1));
    group.add(at(label(phosOn && sugarOn ? "Nucleotide" : sugarOn ? "Nucleoside" : "Separate parts", "#e7f2ef", 8), 0, 4, 0));
    return group;
  }

  function topologyGroup(): THREE.Group {
    const group = new THREE.Group();
    const linear = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 8, 10), makeMat(0x8fd9cf, 1));
    linear.rotation.z = Math.PI / 2;
    linear.position.x = -12;
    tag(linear, "topology", "");
    group.add(linear);
    group.add(at(label("Linear", "#e7f2ef", 7), -12, 6, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.32, 10, 28), makeMat(0x3de0c4, 1));
    tag(ring, "topology", "");
    group.add(ring);
    group.add(at(label("Relaxed circle", "#e7f2ef", 7), 0, 6, 0));
    class Writhe extends THREE.Curve<THREE.Vector3> {
      constructor() {
        super();
      }
      getPoint(t: number) {
        const a = t * Math.PI * 2;
        return new THREE.Vector3(12 + Math.cos(a) * 3.1, Math.sin(a * 2) * 1.3, Math.sin(a) * 3.1);
      }
    }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new Writhe(), 90, 0.28, 8, false), makeMat(0xe0b08a, 1));
    tag(coil, "topology", "");
    group.add(coil);
    group.add(at(label("Supercoil · schematic", "#e7f2ef", 7), 12, 6, 0));
    return group;
  }

  function chromatinFiber(spread: number, regular: boolean): THREE.Group {
    const group = new THREE.Group();
    const rand = rng(regular ? 2 : 9);
    let x = -spread * 2;
    let y = 0;
    let z = 0;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < 14; i++) {
      const bead = new THREE.Mesh(sphere, makeMat(0x8fd9cf, 0.9));
      bead.scale.setScalar(0.85);
      if (regular) {
        const a = i * 0.7;
        x = Math.cos(a) * 2.2;
        y = i * 0.55 - 3;
        z = Math.sin(a) * 2.2;
      } else {
        x += 1.4 + rand() * 1.6;
        y += (rand() - 0.5) * spread * 0.35;
        z += (rand() - 0.5) * 2.2;
      }
      bead.position.set(x, y, z);
      tag(bead, "nucleosome", "");
      group.add(bead);
      points.push(bead.position.clone());
    }
    if (points.length > 1) {
      const link = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.12, 6, false), makeMat(0x3de0c4, 0.8));
      link.userData.pick = "chromatin";
      group.add(link);
    }
    return group;
  }

  function chromatid(side: number): THREE.Mesh {
    class Arm extends THREE.Curve<THREE.Vector3> {
      constructor() {
        super();
      }
      getPoint(t: number) {
        const y = (t - 0.5) * 10;
        const bow = Math.sin(t * Math.PI) * 1.4 * side;
        return new THREE.Vector3(side * 0.35 + bow, y, 0);
      }
    }
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new Arm(), 20, 0.45, 8, false), makeMat(0x8fd9cf, 1));
    tag(mesh, "chromosome", "");
    return mesh;
  }

  function tangle(x: number, y: number, z: number, id: string): THREE.Mesh {
    class Knot extends THREE.Curve<THREE.Vector3> {
      constructor() {
        super();
      }
      getPoint(t: number) {
        const a = t * Math.PI * 8;
        return new THREE.Vector3(x + Math.cos(a) * (2 + Math.sin(a * 0.7)), y + Math.sin(a * 3) * 1.4, z + Math.sin(a) * 2);
      }
    }
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new Knot(), 80, 0.22, 6, false), makeMat(0x3de0c4, 1));
    tag(mesh, id, "");
    return mesh;
  }

  function blob(rx: number, ry: number, color: number, id: string, opacity: number): THREE.Mesh {
    const mesh = new THREE.Mesh(sphere, makeMat(color, opacity));
    mesh.scale.set(rx, ry, rx * 0.72);
    tag(mesh, id, "");
    return mesh;
  }

  function cluster(offsets: number[], color: number, r: number): THREE.Group {
    const group = new THREE.Group();
    offsets.forEach((offset, i) => {
      const mesh = new THREE.Mesh(sphere, makeMat(color, 1));
      mesh.scale.setScalar(i === 0 ? r * 1.2 : r);
      mesh.position.set(offset, (i - 1.5) * 0.45, 0);
      group.add(mesh);
    });
    return group;
  }

  function bondMesh(a: THREE.Vector3, b: THREE.Vector3, radius: number, color: number, opacity: number): THREE.Mesh {
    const mesh = new THREE.Mesh(cyl, makeMat(color, opacity));
    const delta = new THREE.Vector3().subVectors(b, a);
    const length = Math.max(0.05, delta.length());
    mesh.scale.set(radius, length, radius);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return mesh;
  }

  function endpoint(
    bond: RenderBond,
    molecule: Molecule,
    pos: Map<string, THREE.Vector3>,
    end: "from" | "to",
    snap: StageSnapshot,
  ): THREE.Vector3 | null {
    const id = bond[end];
    const base = pos.get(id);
    if (!base) return null;
    if (bond.kind !== "hbond" || bond.spread === 0) return base.clone();
    const atom = molecule.atoms.find((item) => item.id === id) as RenderAtom | undefined;
    const nuc = atom ? molecule.nucleotides.find((item) => item.id === atom.nucId) : undefined;
    if (!nuc) return base.clone();
    const y = vec(nuc.slab.y).multiplyScalar(bond.spread * 0.85);
    const open = snap.open[nuc.pairIndex] ?? 0;
    y.add(vec(nuc.outward).multiplyScalar(0));
    return base.clone().add(y).add(vec(nuc.outward).multiplyScalar(0 * open));
  }

  function makeMat(color: number, opacity = 1): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.04,
      transparent: opacity < 0.99,
      opacity,
      emissive: 0x000000,
    });
    material.userData.base = color;
    material.userData.baseOpacity = opacity;
    return material;
  }

  function label(text: string, color: string, width: number): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext("2d");
    if (g) {
      g.clearRect(0, 0, 512, 128);
      g.font = "500 42px 'IBM Plex Sans', sans-serif";
      g.fillStyle = color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 256, 64);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.scale.set(width, width * 0.25, 1);
    sprite.raycast = () => undefined;
    return sprite;
  }

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("geneti-reset-camera", reset);
    renderer.domElement.removeEventListener("pointerdown", down);
    renderer.domElement.removeEventListener("pointerup", up);
    renderer.domElement.removeEventListener("keydown", onCanvasKeyDown);
    observer.disconnect();
    controls.dispose();
    disposeNode(scene);
    sphere.dispose();
    cyl.dispose();
    box.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

function tag(mesh: THREE.Object3D, pick: string, nucId: string) {
  mesh.userData.pick = pick;
  if (nucId) mesh.userData.nucId = nucId;
}

function strandOn(visibility: Visibility, strand: "A" | "B"): boolean {
  return strand === "A" ? visibility.strandA : visibility.strandB;
}

function matches(selection: string | null, pickId?: string, nucId?: string): boolean {
  if (!selection || !pickId) return false;
  if (pickId === selection || nucId === selection) return true;
  if (selection.startsWith("nt:") && pickId.startsWith(`atom:${selection}:`)) return true;
  return false;
}

function vec(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v[0], v[1], v[2]);
}

function at(sprite: THREE.Sprite, x: number, y: number, z: number): THREE.Sprite {
  sprite.position.set(x, y, z);
  return sprite;
}

function rng(seed: number) {
  let s = seed % 2147483646;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function disposeNode(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && mesh.geometry.type !== "SphereGeometry" && mesh.geometry.type !== "CylinderGeometry" && mesh.geometry.type !== "BoxGeometry") {
      mesh.geometry.dispose();
    }
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (material) disposeMaterial(material);
  });
}

function disposeMaterial(material: THREE.Material) {
  const mapped = material as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
  mapped.map?.dispose();
  material.dispose();
}
