import { useEffect, useMemo } from "react";
import {
  BookOpen,
  Eye,
  EyeOff,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Undo2,
  Redo2,
} from "lucide-react";
import { Stage } from "./Stage";
import type { StageSnapshot } from "./stage-runtime";
import { environmentCopy, formBlurb, topicForSelection } from "@/lib/genetics/content";
import { LESSONS, lessonRequirementMet } from "@/lib/genetics/lessons";
import { loadBundledStructure } from "@/lib/genetics/load-structure";
import {
  buildExperimental,
  buildIdeal,
  dist,
  formatLength,
  HELIX_PARAMETERS,
  lookupPoint,
  openness,
  processGhosts,
  type HelixForm,
} from "@/lib/genetics/model";
import { annotateTeaching, classifyEdit, complement, dnaToRna, reverseComplement, translate } from "@/lib/genetics/sequence";
import { parseHash, useGeneti, writeHash } from "@/lib/genetics/store";
import { TEACHING_SEQUENCE, type Base, type FormId, type PanelId, type Representation, type Scale } from "@/lib/genetics/types";

loadBundledStructure();

const PANELS: { id: PanelId; label: string }[] = [
  { id: "explore", label: "Explore" },
  { id: "sequence", label: "Sequence" },
  { id: "structure", label: "Structure" },
  { id: "processes", label: "Processes" },
  { id: "environment", label: "Environment" },
  { id: "lens", label: "Lens" },
];

const EUK_SCALES: Scale[] = ["organism", "tissue", "cell", "nucleus", "chromosome", "chromatin", "nucleosome", "helix"];
const PRO_SCALES: Scale[] = ["organism", "cell", "nucleoid", "helix"];

const REPS: { id: Representation; label: string }[] = [
  { id: "teaching", label: "Teaching" },
  { id: "backbone", label: "Backbone" },
  { id: "bases", label: "Bases" },
  { id: "ballstick", label: "Ball and stick" },
  { id: "spacefill", label: "Space fill" },
];

const BASES: Base[] = ["A", "T", "G", "C"];

export function GenetiGram() {
  const s = useGeneti();

  useEffect(() => {
    const fromHash = parseHash(window.location.hash);
    if (Object.keys(fromHash).length) s.hydrate(fromHash);
    try {
      const saved = JSON.parse(localStorage.getItem("genetigram-lessons") || "[]") as unknown;
      if (Array.isArray(saved)) s.hydrate({ completed: saved.filter((item) => typeof item === "string") });
    } catch {
      /* ignore */
    }
    return useGeneti.subscribe((state) => writeHash(state));
    // Hydrate once. `s` identity changes, the effect must not re-read the hash after edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "Escape") useGeneti.getState().select(null);
      if (event.key === "r" && !event.metaKey && !event.ctrlKey) {
        window.dispatchEvent(new Event("geneti-reset-camera"));
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) useGeneti.getState().redo();
        else useGeneti.getState().undo();
      }
      const panelIndex = Number(event.key) - 1;
      if (panelIndex >= 0 && panelIndex < PANELS.length && !event.metaKey && !event.ctrlKey) {
        useGeneti.getState().patch({ panel: PANELS[panelIndex]!.id });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const molecule = useMemo(() => {
    if (s.form === "compare") return buildIdeal("B", s.teachingSeq.slice(0, 12));
    if (s.form === "experimental") return buildExperimental();
    return buildIdeal(s.form, s.teachingSeq);
  }, [s.form, s.teachingSeq]);

  const compare = useMemo(() => {
    if (s.form !== "compare") return null;
    const seq = s.teachingSeq.slice(0, 12);
    return (["A", "B", "Z"] as const).map((label) => ({ label, molecule: buildIdeal(label, seq) }));
  }, [s.form, s.teachingSeq]);

  const mode: StageSnapshot["mode"] =
    s.workbench === "assembly"
      ? "assembly"
      : s.scale === "topology"
        ? "topology"
        : s.scale === "helix" && s.form === "compare"
          ? "compare"
          : s.scale === "helix" && s.process?.id === "translation" && s.process.step >= 2
            ? "translation"
            : s.scale === "helix"
              ? "molecule"
              : "context";

  const open = openness(s.process, s.separation, molecule.facts.basePairs);
  const ghosts = processGhosts(s.process, molecule.facts.basePairs);
  const ann = annotateTeaching(s.teachingSeq);
  const protein = ann.orfStart === null ? "" : translate(s.teachingSeq, ann.orfStart).protein;

  const snapshot: StageSnapshot = {
    key: JSON.stringify({
      mode,
      form: s.form,
      seq: s.form === "experimental" ? "1bna" : s.teachingSeq,
      rep: s.representation,
      vis: s.visibility,
      sep: s.separation,
      proc: s.process,
      scale: s.scale,
      cell: s.cellKind,
      hist: s.historicalFiber,
      isolate: s.isolate,
      asm: s.assembly,
      wb: s.workbench,
    }),
    cameraKey: `${mode}|${s.scale}|${s.form}|${s.cellKind}|${s.workbench}|${s.process?.id ?? ""}`,
    mode,
    molecule,
    compare,
    open,
    ghosts,
    visibility: s.visibility,
    representation: s.representation,
    selection: s.selection,
    measureIds: s.measureIds,
    scale: s.scale,
    cellKind: s.cellKind,
    historicalFiber: s.historicalFiber,
    isolate: s.isolate,
    assembly: s.assembly,
    translation: { rna: dnaToRna(s.teachingSeq), protein: protein.replace("*", " stop"), step: s.process?.step ?? 0 },
    autoRotate: s.autoRotate,
  };

  const topic = topicForSelection(s.selection, molecule, s.cellKind, s.scale === "topology" ? "topology" : s.scale);
  const scales = s.cellKind === "prokaryote" ? PRO_SCALES : EUK_SCALES;
  const lesson = LESSONS.find((item) => item.id === s.lessonId) ?? null;
  const step = lesson?.steps[s.lessonStep];
  const canAdvanceLesson = lessonRequirementMet(step?.requires, s);
  const help = () => document.querySelector<HTMLDialogElement>("#geneti-help")?.showModal();

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          <div>
            <p className="brand-name">GenetiGram</p>
            <p className="brand-sub">{crumb(s.scale, s.cellKind)}</p>
          </div>
        </div>
        <p className="status-pill">{statusLine(s.form, molecule.facts.basePairs, mode)}</p>
        <div className="top-actions">
          <button type="button" className="btn btn-ghost" onClick={() => s.patch({ panel: "explore" })}>
            <BookOpen aria-hidden /> Guide
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => s.undo()} disabled={!s.past.length} aria-label="Undo sequence edit">
            <Undo2 aria-hidden />
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => s.redo()} disabled={!s.future.length} aria-label="Redo sequence edit">
            <Redo2 aria-hidden />
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => s.resetExplore()}>
            Reset
          </button>
          <button type="button" className="btn btn-ghost" onClick={help} aria-label="Help">
            <HelpCircle aria-hidden />
          </button>
        </div>
      </header>

      <div className="workspace">
        <section className="stage-col">
          <p className="epistemic">{epistemic(s.form, mode, molecule.evidence)}</p>
          <div className="stage-frame">
            <Stage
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
            <div className="stage-tools">
              <button type="button" className="btn btn-tool" onClick={() => window.dispatchEvent(new Event("geneti-reset-camera"))}>
                <RotateCcw aria-hidden /> Reset view
              </button>
              <button
                type="button"
                className={`btn btn-tool ${s.autoRotate ? "is-on" : ""}`}
                onClick={() => s.patch({ autoRotate: !s.autoRotate })}
                aria-pressed={s.autoRotate}
                title={s.autoRotate ? "Pause automatic yaw rotation" : "Resume automatic yaw rotation"}
              >
                {s.autoRotate ? <Pause aria-hidden /> : <Play aria-hidden />}
                {s.autoRotate ? "Pause yaw" : "Resume yaw"}
              </button>
              <button type="button" className={`btn btn-tool ${s.measure ? "is-on" : ""}`} onClick={() => s.toggleMeasure()}>
                <Ruler aria-hidden /> Measure
              </button>
              <button type="button" className={`btn btn-tool ${s.isolate ? "is-on" : ""}`} onClick={() => s.patch({ isolate: !s.isolate })} disabled={!s.selection}>
                {s.isolate ? <Eye aria-hidden /> : <EyeOff aria-hidden />} Isolate
              </button>
            </div>
            {lesson && step ? (
              <div className="guide" role="region" aria-label="Guided lesson">
                <div className="guide-head">
                  <p>
                    {lesson.title} · {s.lessonStep + 1}/{lesson.steps.length}
                  </p>
                  <button type="button" className="btn btn-ghost" onClick={() => s.closeLesson()}>
                    Close
                  </button>
                </div>
                <h2>{step.title}</h2>
                <p>{step.body}</p>
                {lesson.id === "nucleotide" ? (
                  <div className="row-wrap">
                    <button type="button" className="btn" onClick={() => s.setAssembly({ active: true, sugarAttached: true })}>
                      Attach base to sugar
                    </button>
                    <button type="button" className="btn" onClick={() => s.setAssembly({ active: true, phosphateAttached: true })}>
                      Attach phosphate
                    </button>
                    <button type="button" className="btn" onClick={() => s.setAssembly({ active: true, phosphateAttached: false })}>
                      Show nucleoside
                    </button>
                  </div>
                ) : null}
                {step.prompt && step.options ? (
                  <fieldset className="check">
                    <legend>{step.prompt}</legend>
                    {step.options.map((option, index) => {
                      const revealed = s.lessonRevealed && s.lessonChoice === index;
                      const right = s.lessonRevealed && index === step.correct;
                      return (
                        <button
                          key={option}
                          type="button"
                          className={`btn btn-choice ${right ? "is-right" : ""} ${revealed && !right ? "is-wrong" : ""}`}
                          onClick={() => s.answerLesson(index)}
                        >
                          {option}
                        </button>
                      );
                    })}
                    {s.lessonRevealed ? <p className="explain">{step.explain}</p> : null}
                  </fieldset>
                ) : null}
                <button type="button" className="btn btn-primary" onClick={() => s.nextLesson()} disabled={(Boolean(step.prompt) && !s.lessonRevealed) || !canAdvanceLesson}>
                  {s.lessonStep + 1 === lesson.steps.length ? "Finish" : "Continue"}
                </button>
              </div>
            ) : null}
          </div>
        </section>

        <aside className="panel" aria-label="Inspector">
          <div className="tabs" role="tablist">
            {PANELS.map((panel) => (
              <button
                key={panel.id}
                type="button"
                role="tab"
                aria-selected={s.panel === panel.id}
                className={`tab ${s.panel === panel.id ? "is-on" : ""}`}
                onClick={() => s.patch({ panel: panel.id })}
              >
                {panel.label}
              </button>
            ))}
          </div>
          <div className="panel-body" role="tabpanel">
            {s.panel === "explore" ? <Explore topic={topic} /> : null}
            {s.panel === "sequence" ? <SequencePanel moleculeSeq={molecule.sequenceA} note={ann.note} features={ann.features} /> : null}
            {s.panel === "structure" ? <StructurePanel facts={molecule.facts} /> : null}
            {s.panel === "processes" ? <ProcessPanel /> : null}
            {s.panel === "environment" ? <EnvironmentPanel /> : null}
            {s.panel === "lens" ? <LensPanel facts={molecule.facts} /> : null}
            {s.panel === "explore" ? (
              <div className="lesson-list">
                <h3>Guided paths</h3>
                {LESSONS.map((item) => (
                  <button key={item.id} type="button" className="lesson-link" onClick={() => s.openLesson(item.id)}>
                    <span>{item.title}</span>
                    <small>{s.completed.includes(item.id) ? "Done" : item.objective}</small>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      <footer className="dock">
        <div className="scales" aria-label="Biological scale">
          {scales.map((scale) => (
            <button key={scale} type="button" className={`chip ${s.scale === scale ? "is-on" : ""}`} onClick={() => s.setScale(scale)}>
              {scaleName(scale, s.cellKind)}
            </button>
          ))}
          <button type="button" className={`chip ${s.scale === "topology" ? "is-on" : ""}`} onClick={() => s.setScale("topology")}>
            Topology
          </button>
        </div>
        <p className="scale-readout">Reference scale · {scaleReference(s.scale, s.cellKind)}</p>
        <SequenceStrip sequence={s.form === "experimental" ? molecule.sequenceA : s.teachingSeq} editable={s.form !== "experimental" && s.form !== "compare"} />
      </footer>

      <dialog id="geneti-help" className="help">
        <h2>How to examine</h2>
        <p>Drag to orbit. Scroll or pinch to zoom. Click an object to read it. Double-click a biological object to go deeper. Focus the model and use the arrow keys to cycle through selectable objects.</p>
        <ul>
          <li>Keys 1–6 switch panels. Esc clears the selection. R resets the camera.</li>
          <li>Ctrl or Command Z undoes a sequence edit.</li>
          <li>1BNA is a 12-base-pair crystal. Edits happen on the separate teaching fragment.</li>
          <li>Process playback is a labelled illustration, not a physical simulation.</li>
        </ul>
        <button type="button" className="btn btn-primary" onClick={() => document.querySelector<HTMLDialogElement>("#geneti-help")?.close()}>
          Close
        </button>
      </dialog>
    </div>
  );
}

function Explore({ topic }: { topic: ReturnType<typeof topicForSelection> }) {
  const dims = [
    ["What", topic.what],
    ["How", topic.how],
    ["Why", topic.why],
    ["Who", topic.who],
    ["Where", topic.where],
    ["When", topic.when],
  ] as const;
  return (
    <article>
      <p className="kicker">{topic.kicker}</p>
      <h2>{topic.title}</h2>
      <p className="summary">{topic.summary}</p>
      {dims.map(([label, body], index) => (
        <details key={label} open={index === 0}>
          <summary>{label}</summary>
          <p>{body}</p>
        </details>
      ))}
      <ul className="limits">
        {topic.limitations.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </article>
  );
}

function SequencePanel({
  moleculeSeq,
  note,
  features,
}: {
  moleculeSeq: string;
  note: string;
  features: ReturnType<typeof annotateTeaching>["features"];
}) {
  const s = useGeneti();
  const seq = s.form === "experimental" ? moleculeSeq : s.teachingSeq;
  const effect = s.form === "experimental" ? null : classifyEdit(TEACHING_SEQUENCE, s.teachingSeq);
  return (
    <article>
      <p className="kicker">{s.form === "experimental" ? "1BNA sequence · read only" : "Teaching fragment · hypothetical"}</p>
      <h2>{seq.length} bp · 5′ to 3′</h2>
      <p className="mono strand-read">5′ {seq} 3′</p>
      <p className="mono strand-read dim">3′ {complement(seq)} 5′</p>
      <p className="mono strand-read">Other strand 5′ {reverseComplement(seq)} 3′</p>
      {s.form === "experimental" ? (
        <p>Both strands of this dodecamer are CGCGAATTCGCG. That is self-complementary. It is not the teaching gene.</p>
      ) : (
        <>
          <p>{note}</p>
          {effect ? <p className="callout">{effect.text}</p> : null}
          <p className="mono">mRNA {dnaToRna(seq)}</p>
          <div className="row-wrap">
            <button type="button" className="btn" onClick={() => s.setPreset("teaching")}>
              Restore ORF
            </button>
            <button type="button" className="btn" onClick={() => s.setPreset("cg")}>
              Alternating CG
            </button>
          </div>
          <ul className="limits">
            {features.map((feature) => (
              <li key={feature.name + feature.start}>
                {feature.start + 1}–{feature.end}: {feature.name}. {feature.note}
              </li>
            ))}
          </ul>
          <section className="gene-map" aria-label="Generic eukaryotic gene organisation schematic">
            <h3>Gene organisation · generic eukaryotic example</h3>
            <p>This is a separate schematic, not an annotation of the short teaching fragment above.</p>
            <div className="gene-map-track">
              <span className="gene-feature gene-reg">Regulatory DNA</span>
              <span className="gene-feature gene-prom">Promoter</span>
              <span className="gene-feature gene-utr">5′ UTR</span>
              <span className="gene-feature gene-exon">Exon 1</span>
              <span className="gene-feature gene-intron">Intron</span>
              <span className="gene-feature gene-exon">Exon 2</span>
              <span className="gene-feature gene-utr">3′ UTR</span>
            </div>
            <p>Transcription can include introns and exons in a primary transcript. RNA processing removes introns from many eukaryotic pre-mRNAs and joins exons. Enhancers and other regulatory elements may act upstream, downstream or within a gene.</p>
            <p>In many bacteria, genes can be organised in operons and translated from polycistronic mRNAs. This generic eukaryotic diagram does not represent that arrangement.</p>
          </section>
        </>
      )}
      {s.form === "experimental" ? (
        <button type="button" className="btn btn-primary" onClick={() => s.setForm("B")}>
          Edit on the teaching helix
        </button>
      ) : null}
    </article>
  );
}

function SequenceStrip({ sequence, editable }: { sequence: string; editable: boolean }) {
  const s = useGeneti();
  const comp = complement(sequence);
  return (
    <div className="seq" aria-label="Sequence linked to the model">
      <div className="seq-row">
        <span className="seq-end">5′</span>
        {sequence.split("").map((base, index) => (
          <button
            key={`a${index}`}
            type="button"
            className={`base text-base-${base.toLowerCase()} ${s.selection === `nt:A:${index}` ? "is-on" : ""}`}
            onClick={() => {
              s.select(`nt:A:${index}`);
              if (s.scale !== "helix") s.setScale("helix");
            }}
          >
            {base}
          </button>
        ))}
        <span className="seq-end">3′</span>
      </div>
      <div className="seq-row">
        <span className="seq-end">3′</span>
        {comp.split("").map((base, index) => (
          <button
            key={`b${index}`}
            type="button"
            className={`base text-base-${base.toLowerCase()} ${s.selection === `nt:B:${sequence.length - 1 - index}` ? "is-on" : ""}`}
            onClick={() => s.select(`nt:B:${sequence.length - 1 - index}`)}
          >
            {base}
          </button>
        ))}
        <span className="seq-end">5′</span>
      </div>
      {editable && s.selection?.startsWith("nt:A:") ? (
        <EditBar index={Number(s.selection.split(":")[2])} />
      ) : null}
    </div>
  );
}

function EditBar({ index }: { index: number }) {
  const s = useGeneti();
  return (
    <div className="row-wrap editbar">
      <span>Position {index + 1}</span>
      {BASES.map((base) => (
        <button key={base} type="button" className="btn" onClick={() => s.editBase(index, base)}>
          {base}
        </button>
      ))}
      <button type="button" className="btn" onClick={() => s.insertBase(index, "A")}>
        Insert A
      </button>
      <button type="button" className="btn" onClick={() => s.deleteBase(index)}>
        Delete
      </button>
    </div>
  );
}

function StructurePanel({ facts }: { facts: ReturnType<typeof buildExperimental>["facts"] }) {
  const s = useGeneti();
  const pointA = s.measureIds[0] && s.form !== "compare" ? lookup(s.measureIds[0]) : null;
  const pointB = s.measureIds[1] && s.form !== "compare" ? lookup(s.measureIds[1]) : null;
  return (
    <article>
      <p className="kicker">Representation</p>
      <h2>{formBlurb(s.form)}</h2>
      <div className="row-wrap">
        {(["experimental", "B", "A", "Z", "compare"] as const).map((form) => (
          <button key={form} type="button" className={`chip ${s.form === form ? "is-on" : ""}`} onClick={() => s.setForm(form)}>
            {form === "experimental" ? "1BNA" : form === "compare" ? "Compare" : `${form}-DNA`}
          </button>
        ))}
      </div>
      <div className="row-wrap">
        {REPS.map((rep) => (
          <button key={rep.id} type="button" className={`chip ${s.representation === rep.id ? "is-on" : ""}`} onClick={() => s.setRepresentation(rep.id)}>
            {rep.label}
          </button>
        ))}
      </div>
      {s.form !== "experimental" && (s.representation === "ballstick" || s.representation === "spacefill") ? (
        <p className="callout">These spheres are placeholders on a parameterised helix. They are not 1BNA atoms.</p>
      ) : null}
      <label className="slider">
        Separate strands
        <input type="range" min={0} max={1} step={0.05} value={s.separation} onChange={(event) => s.setSeparation(Number(event.target.value))} />
      </label>
      <div className="row-wrap">
        <Toggle k="strandA" label="Strand A" />
        <Toggle k="strandB" label="Strand B" />
        <Toggle k="hbonds" label="H-bond marks" />
        <Toggle k="labels" label="End labels" />
        <Toggle k="grooves" label="Grooves" />
        <Toggle k="axis" label="Axis" />
        <Toggle k="waters" label="1BNA waters" />
      </div>
      <h3>Measurements</h3>
      <MeasureList facts={facts} />
      {pointA && pointB ? (
        <p className="callout">
          {formatLength(dist(pointA, pointB))}. Model coordinates, not the on-screen explosion.{" "}
          {s.form === "experimental" ? "Experimental ångströms." : "Parameter distances, not a crystal measurement."}
        </p>
      ) : (
        <p>Turn on Measure, then pick two atoms or bases. The number ignores the visual separation.</p>
      )}
      {s.form !== "experimental" && s.form !== "compare" ? <ParamTable form={s.form} /> : null}
      <button type="button" className="btn" onClick={() => s.setAssembly({ active: true, sugarAttached: false, phosphateAttached: false, base: "A" })}>
        Build a nucleotide
      </button>
    </article>
  );
}

function lookup(id: string) {
  const state = useGeneti.getState();
  const molecule = state.form === "experimental" ? buildExperimental() : buildIdeal(state.form === "compare" ? "B" : state.form, state.teachingSeq);
  return lookupPoint(molecule, id);
}

function Toggle({ k, label }: { k: "strandA" | "strandB" | "hbonds" | "labels" | "grooves" | "axis" | "waters"; label: string }) {
  const on = useGeneti((state) => state.visibility[k]);
  return (
    <button type="button" className={`chip ${on ? "is-on" : ""}`} onClick={() => useGeneti.getState().toggleVisibility(k)} aria-pressed={on}>
      {label}
    </button>
  );
}

function MeasureList({ facts }: { facts: ReturnType<typeof buildExperimental>["facts"] }) {
  const rows = [
    ["Base pairs", String(facts.basePairs)],
    ["Residues", String(facts.residues)],
    ["Rise", facts.meanRise ? `${facts.meanRise.toFixed(2)} Å` : "Unavailable"],
    ["Twist", facts.meanTwist ? `${facts.meanTwist.toFixed(1)}°` : "Unavailable"],
    ["Diameter", facts.meanDiameter ? `${facts.meanDiameter.toFixed(1)} Å` : "Unavailable"],
    ["bp / turn", facts.bpPerTurn ? facts.bpPerTurn.toFixed(2) : "Unavailable"],
    ["Handedness", facts.handedness],
  ];
  return (
    <dl className="measures">
      {rows.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ParamTable({ form }: { form: HelixForm }) {
  const item = HELIX_PARAMETERS[form];
  return (
    <>
      <h3>{item.name}</h3>
      <ul className="limits">
        {item.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </>
  );
}

const REPLICATION = [
  "Closed duplex. Nothing has been copied.",
  "An origin is only a mark on this fragment. 1BNA is not a replication origin.",
  "The bubble opens base-pair indicators. The parental strands stay intact.",
  "Two forks would move apart on a longer molecule. This short helix has room for one teaching bubble.",
  "Leading-strand synthesis is drawn toward the fork, 5′ to 3′ only.",
  "Lagging-strand pieces and short primer marks appear. Joining them is the last illustration, still not a ligation simulation.",
];
const TRANSCRIPTION = [
  "The helix is closed. Transcription has not started.",
  "The TATA-like motif is a landmark on the teaching fragment, not a complete promoter.",
  "A short bubble marks where a polymerase would open the template.",
  "RNA is drawn 5′ to 3′ with U where the coding strand has T. The template strand is the other one.",
  "The transcript is a product, separate from the DNA. The helix is not converted into RNA.",
];
const TRANSLATION = [
  "Translation does not happen on DNA. This step still shows the gene.",
  "The coding strand resembles the mRNA. The template strand does not.",
  "The schematic ribosome sits on codons. It is not a ribosome structure.",
  "tRNA is implied by the genetic code, not drawn as a folded RNA.",
  "The peptide is the teaching translation, including the stop when one is present.",
];
const RNA_PROCESSING = [
  "A primary RNA transcript has been made from a DNA template. Its sequence is an RNA product, not a DNA strand.",
  "In many eukaryotes, a 5′ cap is added. The cap contributes to transcript stability, export and translation initiation.",
  "A spliceosome recognises splice sites and removes introns from many pre-mRNAs. Not all genes or organisms use the same RNA-processing pathway.",
  "Exons are joined to form a mature RNA. Alternative splicing can produce different transcript isoforms from one gene.",
  "A 3′ end is cleaved and often polyadenylated in eukaryotic mRNA. The mature transcript can then be exported for translation.",
];
const RECOMBINATION = [
  "Homologous recombination uses DNA sequences with substantial similarity. This is a pathway description, not a change to the displayed coordinates.",
  "A DNA break is processed to expose single-stranded 3′ ends in one common pathway.",
  "A single-stranded end can invade a homologous duplex and pair with a complementary sequence.",
  "DNA synthesis and branch migration can form or extend a Holliday-junction intermediate.",
  "Resolution or dissolution of the intermediate produces DNA molecules with pathway-dependent outcomes. The app does not calculate crossover products.",
];
const MUTATION = [
  "A mutation is a change in DNA sequence. It may occur through replication errors, damage, mobile elements or other mechanisms.",
  "A substitution changes one base. In a coding region it can be synonymous, missense or nonsense depending on the codon change.",
  "An insertion or deletion changes sequence length. A coding indel not divisible by three can shift the reading frame downstream.",
  "A sequence consequence is not a clinical outcome. Effects depend on genomic context, gene function, expression, organism and environment.",
];
const REGULATION = [
  "Gene regulation determines when, where and how strongly a gene is expressed. The displayed DNA sequence does not change when expression changes.",
  "Regulatory DNA can include promoters, enhancers, silencers and other control elements. These elements can act over different distances.",
  "Transcription factors and other proteins recognise DNA features and interact with one another and with regulatory machinery.",
  "In eukaryotes, chromatin state and nucleosome positioning influence DNA accessibility. Remodelling and histone modifications can alter access.",
  "RNA polymerase and associated factors initiate transcription. This model explains the stages but does not calculate expression levels.",
];

function processSteps(id: string | undefined, pathway: string): string[] {
  switch (id) {
    case "replication": return REPLICATION;
    case "transcription": return TRANSCRIPTION;
    case "rna-processing": return RNA_PROCESSING;
    case "translation": return TRANSLATION;
    case "recombination": return RECOMBINATION;
    case "mutation": return MUTATION;
    case "regulation": return REGULATION;
    case "repair": return repairSteps(pathway);
    default: return [];
  }
}

function ProcessPanel() {
  const s = useGeneti();
  const steps = processSteps(s.process?.id, s.process?.pathway ?? "ner");
  return (
    <article>
      <p className="kicker">Illustration, not a simulation</p>
      <h2>Operations</h2>
      <div className="row-wrap">
        {([
          ["replication", "Replication"],
          ["transcription", "Transcription"],
          ["rna-processing", "RNA processing"],
          ["translation", "Translation"],
          ["repair", "DNA repair"],
          ["recombination", "Recombination"],
          ["mutation", "Mutation"],
          ["regulation", "Gene regulation"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`chip ${s.process?.id === id ? "is-on" : ""}`}
            onClick={() => s.setProcess({ id, step: 0, damage: "dimer", pathway: id === "repair" ? "ner" : "mmr" })}
          >
            {label}
          </button>
        ))}
      </div>
      {s.process ? (
        <>
          <p>{steps[s.process.step] ?? steps[0]}</p>
          <div className="row-wrap">
            <button type="button" className="btn" onClick={() => s.bumpProcess(-1)}>
              Back
            </button>
            <button type="button" className="btn btn-primary" onClick={() => s.bumpProcess(1)}>
              Next stage
            </button>
            <button type="button" className="btn" onClick={() => s.setProcess(null)}>
              Leave process
            </button>
          </div>
          {s.process.id === "replication" ? (
            <button type="button" className="btn" onClick={() => s.rejectReverseSynthesis()}>
              Try synthesising 3′ to 5′
            </button>
          ) : null}
          {s.process.id === "repair" ? <RepairControls /> : null}
          <ForkNote id={s.process.id} />
        </>
      ) : (
        <p>Choose an operation. Starting one switches to the parameterised B helix so the crystal is not played as a cartoon of itself.</p>
      )}
    </article>
  );
}

function RepairControls() {
  const s = useGeneti();
  return (
    <>
      <h3>Damage class</h3>
      <div className="row-wrap">
        {(
          [
            ["mismatch", "Mismatch"],
            ["uracil", "Uracil"],
            ["dimer", "Thymine dimer"],
            ["dsb", "Double-strand break"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={`chip ${s.process?.damage === id ? "is-on" : ""}`} onClick={() => s.chooseDamage(id)}>
            {label}
          </button>
        ))}
      </div>
      <h3>Pathway</h3>
      <div className="row-wrap">
        {(
          [
            ["mmr", "Mismatch repair"],
            ["ber", "Base excision"],
            ["ner", "Nucleotide excision"],
            ["hr", "Homologous recombination"],
            ["nhej", "End joining"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={`chip ${s.process?.pathway === id ? "is-on" : ""}`} onClick={() => s.choosePathway(id)}>
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

function repairSteps(pathway: string): string[] {
  const common = "This is a stage list for the selected pathway. Proteins are not rendered and no bond is actually cut.";
  if (pathway === "mmr") return [common, "A mismatch is recognised after replication.", "A patch is marked for removal.", "The gap would be filled 5′ to 3′ and sealed."];
  if (pathway === "ber") return [common, "A damaged base, such as uracil, is recognised.", "An abasic site is the intermediate in this telling.", "A short patch restores the pair."];
  if (pathway === "hr") return [common, "Ends at a double-strand break are processed.", "A homologous duplex is the template in this pathway.", "Sequence can be restored without the trimming of end joining."];
  if (pathway === "nhej") return [common, "Broken ends are held together.", "Limited trimming may remove bases.", "Ligation can change the sequence. That is different from homologous repair."];
  return [common, "A bulky distortion, such as a pyrimidine dimer, is the example.", "A short oligonucleotide is the piece this pathway removes.", "The gap is filled using the undamaged strand."];
}

function ForkNote({ id }: { id: string }) {
  if (id !== "replication") return null;
  return (
    <p className="callout">
      Both new strands grow 5′ to 3′. The lagging strand is discontinuous because its template faces the other way. The parental helix is conservative in the sense that each daughter keeps one old strand — semiconservative replication.
    </p>
  );
}

function EnvironmentPanel() {
  const s = useGeneti();
  const lines = environmentCopy({ ...s.env, cellKind: s.cellKind });
  return (
    <article>
      <p className="kicker">Context, not a calculation</p>
      <h2>{s.cellKind === "eukaryote" ? "Animal cell conditions" : "Bacterial comparison"}</h2>
      <div className="row-wrap">
        <button type="button" className={`chip ${s.cellKind === "eukaryote" ? "is-on" : ""}`} onClick={() => s.patch({ cellKind: "eukaryote", scale: "cell", workbench: "context" })}>
          Animal cell
        </button>
        <button type="button" className={`chip ${s.cellKind === "prokaryote" ? "is-on" : ""}`} onClick={() => s.patch({ cellKind: "prokaryote", scale: "cell", workbench: "context" })}>
          Bacterium
        </button>
        <button type="button" className={`chip ${s.historicalFiber ? "is-on" : ""}`} onClick={() => s.patch({ historicalFiber: !s.historicalFiber, scale: "chromatin", cellKind: "eukaryote", workbench: "context" })}>
          Historical 30-nm drawing
        </button>
      </div>
      <Slider label={`Temperature ${s.env.temp.toFixed(0)} °C`} min={0} max={100} value={s.env.temp} onChange={(temp) => s.patch({ env: { ...s.env, temp } })} />
      <Slider label={`pH ${s.env.pH.toFixed(1)}`} min={2} max={12} step={0.1} value={s.env.pH} onChange={(pH) => s.patch({ env: { ...s.env, pH } })} />
      <Slider label={`Salt ${s.env.salt.toFixed(0)} mM`} min={0} max={1000} value={s.env.salt} onChange={(salt) => s.patch({ env: { ...s.env, salt } })} />
      <Slider label={`Water activity marker ${s.env.water.toFixed(0)}`} min={0} max={100} value={s.env.water} onChange={(water) => s.patch({ env: { ...s.env, water } })} />
      <Slider label={`Macromolecular crowding marker ${s.env.crowding.toFixed(0)}`} min={0} max={100} value={s.env.crowding} onChange={(crowding) => s.patch({ env: { ...s.env, crowding } })} />
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <h3>Biological partners</h3>
      <p>DNA exists with water, ions and proteins. Depending on the cell and process, relevant partners include histones, nucleoid-associated proteins, transcription factors, helicases, polymerases, ligases and topoisomerases. They influence packaging, access, copying and repair. This application names these interactions but does not simulate molecular binding or calculate forces.</p>
      {s.env.water < 35 ? (
        <button type="button" className="btn btn-primary" onClick={() => s.setForm("A")}>
          Compare A-DNA parameters
        </button>
      ) : null}
    </article>
  );
}

function Slider({
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="slider">
      {label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

function LensPanel({ facts }: { facts: ReturnType<typeof buildExperimental>["facts"] }) {
  const s = useGeneti();
  return (
    <article>
      <p className="kicker">Evidence</p>
      <h2>{facts.evidence}</h2>
      <p>{facts.method}</p>
      <ul className="limits">
        {facts.limitations.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h3>Sources</h3>
      <ul className="limits">
        <li>PDB 1BNA. Drew, Wing, Takano, Broka, Tanaka, Itakura and Dickerson, PNAS 78:2179, 1981. X-ray diffraction, 1.90 Å. DOI 10.1073/pnas.78.4.2179.</li>
        <li>PDB archive data are available under CC0 1.0. Attribution is shown even though CC0 does not require it.</li>
        <li>Ideal A, B and Z geometry is generated in this app from published round parameters. It is not a second copy of 1BNA and not the 33Science model.</li>
        <li>About 147 bp on a nucleosome is a structural reference for the core particle, not a sequence claim.</li>
      </ul>
      <h3>Evidence status key</h3>
      <ul className="limits">
        <li><strong>Experimentally observed:</strong> represented in a deposited experimental record.</li>
        <li><strong>Experimentally derived:</strong> calculated from measured or deposited observations.</li>
        <li><strong>Established:</strong> supported scientific knowledge stated without claiming this view is an experiment.</li>
        <li><strong>Parameterised / approximation / schematic / hypothetical:</strong> generated from stated parameters, simplified, diagrammatic or illustrative.</li>
        <li><strong>Unavailable:</strong> the information or source is not available in this application. <strong>Unknown:</strong> the status or answer has not been established here. These are not interchangeable.</li>
      </ul>
      <h3>Experiment log</h3>
      {s.log.length === 0 ? <p>Accepted and rejected edits appear here.</p> : null}
      <ol className="log">
        {s.log.map((entry) => (
          <li key={entry.id} className={entry.ok ? "ok" : "no"}>
            {entry.ok ? "Accepted" : "Rejected"}. {entry.message}
          </li>
        ))}
      </ol>
    </article>
  );
}

function statusLine(form: string, bp: number, mode: string): string {
  if (mode === "assembly") return "Nucleotide diagram";
  if (mode === "topology") return "Topology diagrams";
  if (mode === "translation") return "Translation schematic";
  if (mode === "context") return "Biological context";
  if (form === "experimental") return `1BNA · ${bp} bp · experimental`;
  if (form === "compare") return "A · B · Z comparison";
  return `${form}-DNA · ${bp} bp · parameterised`;
}

function epistemic(form: string, mode: string, evidence: string): string {
  if (mode === "context" || mode === "topology" || mode === "assembly" || mode === "translation") {
    return "Schematic. Sizes are not commensurate with the molecular view. Nothing here is a deposited coordinate set.";
  }
  if (form === "experimental") return `Experimental coordinates · ${evidence} · PDB 1BNA · not a 24-base-pair crystal.`;
  if (form === "compare") return "Three parameterised models. Generated geometry, not measured coordinates.";
  return "Parameterised model. Generated geometry. It is not PDB 1BNA.";
}

function crumb(scale: Scale, cell: "eukaryote" | "prokaryote"): string {
  if (scale === "topology") return "DNA topology";
  return `${cell === "eukaryote" ? "Animal cell path" : "Bacterial path"} · ${scaleName(scale, cell)}`;
}

function scaleName(scale: Scale, cell: "eukaryote" | "prokaryote"): string {
  if (scale === "nucleoid") return "Nucleoid";
  if (scale === "helix") return "DNA";
  return scale.charAt(0).toUpperCase() + scale.slice(1);
}

function scaleReference(scale: Scale, cell: "eukaryote" | "prokaryote"): string {
  if (scale === "organism") return "body scale · cm to m, depending on organism";
  if (scale === "tissue") return "tissue scale · commonly sub-mm to cm";
  if (scale === "cell") return cell === "prokaryote" ? "bacterial cell scale · commonly µm" : "animal cell scale · commonly µm to tens of µm";
  if (scale === "nucleus") return "nucleus scale · commonly several µm";
  if (scale === "nucleoid") return "nucleoid · variable region within a bacterial cell; no membrane boundary";
  if (scale === "chromosome") return "condensed chromosome · µm-scale; shape depends on cell-cycle state";
  if (scale === "chromatin") return "chromatin · heterogeneous organisation from nm to larger domains";
  if (scale === "nucleosome") return "nucleosome core · about 11 nm; roughly 147 bp of DNA";
  if (scale === "topology") return "topology · molecule-level organisation; size depends on the DNA molecule";
  return "B-DNA · about 2 nm in diameter; rise about 0.34 nm per base pair";
}
