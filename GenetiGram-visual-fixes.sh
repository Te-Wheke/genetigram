#!/usr/bin/env bash
set -euo pipefail

ROOT="$(pwd)"
if [[ ! -f "$ROOT/package.json" || ! -f "$ROOT/src/components/geneti/stage-runtime.ts" ]]; then
  echo "ERROR: Run this script from the GenetiGram project root."
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="../GenetiGram-visual-backup-$STAMP"
mkdir -p "$BACKUP/src/components/geneti" "$BACKUP/src/lib/genetics"
cp src/components/geneti/GenetiGram.tsx "$BACKUP/src/components/geneti/"
cp src/components/geneti/stage-runtime.ts "$BACKUP/src/components/geneti/"
cp src/lib/genetics/store.ts "$BACKUP/src/lib/genetics/"
cp src/styles.css "$BACKUP/src/"
echo "Backup created: $BACKUP"

python3 <<'PY'
from pathlib import Path

files = {
    "src/components/geneti/GenetiGram.tsx": Path("src/components/geneti/GenetiGram.tsx").read_text(),
    "src/components/geneti/stage-runtime.ts": Path("src/components/geneti/stage-runtime.ts").read_text(),
    "src/lib/genetics/store.ts": Path("src/lib/genetics/store.ts").read_text(),
}

def replace_once(file, old, new, label):
    text = files[file]
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"STOP: {label}: expected one matching source block, found {count}. No source files were written.")
    files[file] = text.replace(old, new, 1)

# 1. Expose form and representation controls directly in the 3D viewport.
replace_once(
    "src/components/geneti/GenetiGram.tsx",
    'import { TEACHING_SEQUENCE, type Base, type PanelId, type Representation, type Scale } from "@/lib/genetics/types";',
    'import { TEACHING_SEQUENCE, type Base, type FormId, type PanelId, type Representation, type Scale } from "@/lib/genetics/types";',
    "GenetiGram FormId import",
)

stage_block = '''            <Stage
              snapshot={snapshot}
              onPick={(id) => s.select(id)}
              onDescend={(scale) => {
                s.setScale(scale);
                s.patch({ workbench: scale === "helix" ? "molecule" : "context" });
              }}
            />
            <div className="stage-tools">'''
stage_replacement = '''            <Stage
              snapshot={snapshot}
              onPick={(id) => s.select(id)}
              onDescend={(scale) => {
                s.setScale(scale);
                s.patch({ workbench: scale === "helix" ? "molecule" : "context" });
              }}
            />
            <div className="stage-model-controls" aria-label="3D model display controls">
              <label className="stage-select">
                <span>DNA form</span>
                <select aria-label="DNA form" value={s.form} onChange={(event) => s.setForm(event.target.value as FormId)}>
                  <option value="experimental">Experimental 1BNA</option>
                  <option value="B">B-DNA</option>
                  <option value="A">A-DNA</option>
                  <option value="Z">Z-DNA</option>
                  <option value="compare">Compare forms</option>
                </select>
              </label>
              <label className="stage-select">
                <span>Representation</span>
                <select aria-label="Molecular representation" value={s.representation} onChange={(event) => s.setRepresentation(event.target.value as Representation)}>
                  <option value="teaching">Teaching</option>
                  <option value="backbone">Backbone</option>
                  <option value="bases">Bases</option>
                  <option value="ballstick">Ball and stick</option>
                  <option value="spacefill">Space fill</option>
                </select>
              </label>
            </div>
            <div className="stage-tools">'''
replace_once("src/components/geneti/GenetiGram.tsx", stage_block, stage_replacement, "viewport model controls insertion")

# Make the rotation control explicit about yaw and accessible state.
replace_once(
    "src/components/geneti/GenetiGram.tsx",
    '''              <button type="button" className={`btn btn-tool ${s.autoRotate ? "is-on" : ""}`} onClick={() => s.patch({ autoRotate: !s.autoRotate })}>
                {s.autoRotate ? <Pause aria-hidden /> : <Play aria-hidden />} Spin
              </button>''',
    '''              <button
                type="button"
                className={`btn btn-tool ${s.autoRotate ? "is-on" : ""}`}
                onClick={() => s.patch({ autoRotate: !s.autoRotate })}
                aria-pressed={s.autoRotate}
                title={s.autoRotate ? "Pause automatic yaw rotation" : "Resume automatic yaw rotation"}
              >
                {s.autoRotate ? <Pause aria-hidden /> : <Play aria-hidden />}
                {s.autoRotate ? "Pause yaw" : "Resume yaw"}
              </button>''',
    "yaw control label and accessibility",
)

# 2. Enable yaw rotation by default for newly initialized sessions.
replace_once(
    "src/lib/genetics/store.ts",
    "  autoRotate: false,",
    "  autoRotate: true,",
    "default automatic yaw rotation",
)

# 3. Add a structural pivot. For molecular models, use the midpoint of the
#    molecular axis; for other models, use the visual bounds centre.
replace_once(
    "src/components/geneti/stage-runtime.ts",
    '''  function rebuild(snap: StageSnapshot) {
    while (spin.children.length) {
      const child = spin.children[0]!;
      spin.remove(child);
      disposeNode(child);
    }
    spin.rotation.y = 0;
    if (snap.mode === "molecule" && snap.molecule) spin.add(moleculeGroup(snap.molecule, snap));
    else if (snap.mode === "compare" && snap.compare) spin.add(compareGroup(snap));
    else if (snap.mode === "assembly") spin.add(assemblyGroup(snap.assembly));
    else if (snap.mode === "topology") spin.add(topologyGroup());
    else if (snap.mode === "translation" && snap.translation) spin.add(translationGroup(snap.translation));
    else spin.add(contextGroup(snap));
  }''',
    '''  function rebuild(snap: StageSnapshot) {
    while (spin.children.length) {
      const child = spin.children[0]!;
      spin.remove(child);
      disposeNode(child);
    }

    // `spin` is the yaw pivot. Keep all rendered geometry in a child group
    // translated so the chosen structural centre sits at the pivot origin.
    spin.position.set(0, 0, 0);
    spin.rotation.set(0, 0, 0);

    const content = new THREE.Group();
    if (snap.mode === "molecule" && snap.molecule) content.add(moleculeGroup(snap.molecule, snap));
    else if (snap.mode === "compare" && snap.compare) content.add(compareGroup(snap));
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
  }''',
    "structural yaw pivot rebuild",
)

# 4. Pause automatic yaw while the user is actively orbiting the camera.
replace_once(
    "src/components/geneti/stage-runtime.ts",
    '''  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 0, 0);''',
    '''  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 0, 0);
  let manualCameraInteraction = false;
  controls.addEventListener("start", () => { manualCameraInteraction = true; });
  controls.addEventListener("end", () => { manualCameraInteraction = false; });''',
    "manual camera interaction state",
)

replace_once(
    "src/components/geneti/stage-runtime.ts",
    '''  let frame = 0;
  let stopped = false;''',
    '''  let frame = 0;
  let stopped = false;
  let previousFrameTime = 0;''',
    "frame timing state",
)

replace_once(
    "src/components/geneti/stage-runtime.ts",
    '''    const reduceMotion = motionPreference?.matches ?? false;
    if (snap.autoRotate && !reduceMotion) spin.rotation.y += 0.0024;
    controls.update();''',
    '''    const now = performance.now();
    const deltaSeconds = previousFrameTime === 0 ? 0 : Math.min((now - previousFrameTime) / 1000, 0.05);
    previousFrameTime = now;
    const reduceMotion = motionPreference?.matches ?? false;
    // Positive Y rotation is yaw. Delta-time keeps the speed consistent
    // across displays with different refresh rates.
    if (snap.autoRotate && !reduceMotion && !manualCameraInteraction) {
      spin.rotation.y += deltaSeconds * 0.32;
    }
    controls.update();''',
    "frame-rate independent yaw rotation",
)

# Write only after every source replacement has been validated.
for name, text in files.items():
    Path(name).write_text(text)

print("Applied viewport controls, default yaw, structural pivot and interaction pause.")
PY

cat >> src/styles.css <<'CSS'

/* GenetiGram visual workspace refinement: viewport controls and non-overlapping inspector. */
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(15rem, 1fr) minmax(10rem, 36dvh);
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.stage-col {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.stage-frame {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  isolation: isolate;
}

.stage-model-controls {
  position: absolute;
  z-index: 4;
  top: 0.75rem;
  left: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 0.5rem;
  max-width: calc(100% - 1.5rem);
  padding: 0.5rem;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  background: color-mix(in oklab, var(--color-surface) 94%, transparent);
  box-shadow: 0 8px 28px rgb(0 0 0 / 24%);
  backdrop-filter: blur(12px);
}

.stage-select {
  display: grid;
  gap: 0.2rem;
  min-width: 9rem;
  color: var(--color-muted);
  font-size: 0.68rem;
  line-height: 1.2;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.stage-select select {
  width: 100%;
  min-height: 2.35rem;
  padding: 0.35rem 2rem 0.35rem 0.55rem;
  color: var(--color-fg);
  background: var(--color-surface-2);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-sm);
  font: 500 0.82rem var(--font-sans);
  text-transform: none;
}

.stage-tools {
  z-index: 4;
  right: 0.75rem;
  max-width: calc(100% - 1.5rem);
}

.guide {
  z-index: 5;
  top: 4.8rem;
  max-height: calc(100% - 9.5rem);
  width: min(23rem, calc(100% - 1.5rem));
  box-shadow: 0 12px 36px rgb(0 0 0 / 32%);
}

.panel {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.tabs {
  flex: 0 0 auto;
  min-width: 0;
}

.panel-body {
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  overflow: auto;
  overscroll-behavior: contain;
}

@media (min-width: 960px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr) minmax(19rem, 23rem);
    grid-template-rows: minmax(0, 1fr);
  }

  .panel {
    width: auto;
    border-top: 0;
    border-left: 1px solid var(--color-line);
  }
}

@media (max-width: 959px) {
  .panel {
    border-top: 1px solid var(--color-line);
    border-left: 0;
  }

  .stage-select {
    min-width: min(8rem, 38vw);
  }

  .stage-model-controls {
    gap: 0.35rem;
    padding: 0.4rem;
  }

  .stage-tools .btn {
    min-height: 2.4rem;
    padding-inline: 0.55rem;
    font-size: 0.78rem;
  }
}
CSS

echo
echo "Visual fixes applied. Running TypeScript and tests..."
npx tsc --noEmit
npm run test
npm run build
