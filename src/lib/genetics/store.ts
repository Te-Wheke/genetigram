import { create } from "zustand";
import { LESSONS, lessonRequirementMet, type LessonPatch } from "./lessons";
import { classifyEdit, isBase, parseBases } from "./sequence";
import {
  CG_SEQUENCE,
  TEACHING_SEQUENCE,
  type AssemblyState,
  type Base,
  type CellKind,
  type DamageId,
  type FormId,
  type PanelId,
  type PathwayId,
  type ProcessState,
  PROCESS_STEPS,
  type Representation,
  type Scale,
  type Visibility,
} from "./types";

export type LogEntry = { id: number; ok: boolean; message: string };

export type GenetiState = {
  scale: Scale;
  form: FormId;
  representation: Representation;
  panel: PanelId;
  cellKind: CellKind;
  selection: string | null;
  visibility: Visibility;
  separation: number;
  process: ProcessState | null;
  teachingSeq: string;
  preset: "teaching" | "cg";
  measure: boolean;
  measureIds: string[];
  workbench: "molecule" | "context" | "assembly";
  assembly: AssemblyState;
  historicalFiber: boolean;
  autoRotate: boolean;
  isolate: boolean;
  env: { temp: number; pH: number; salt: number; water: number; crowding: number };
  lessonId: string | null;
  lessonBaseline: string | null;
  lessonStep: number;
  lessonChoice: number | null;
  lessonRevealed: boolean;
  completed: string[];
  log: LogEntry[];
  past: string[];
  future: string[];
  logId: number;
};

type Actions = {
  patch: (partial: Partial<GenetiState>, reason?: string) => void;
  select: (id: string | null) => void;
  setScale: (scale: Scale) => void;
  setForm: (form: FormId) => void;
  setRepresentation: (representation: Representation) => void;
  toggleVisibility: (key: keyof Visibility) => void;
  setSeparation: (value: number) => void;
  setProcess: (process: ProcessState | null) => void;
  bumpProcess: (delta: number) => void;
  rejectReverseSynthesis: () => void;
  choosePathway: (pathway: PathwayId) => void;
  chooseDamage: (damage: DamageId) => void;
  editBase: (index: number, base: Base) => void;
  insertBase: (index: number, base: Base) => void;
  deleteBase: (index: number) => void;
  setPreset: (preset: "teaching" | "cg") => void;
  toggleMeasure: () => void;
  addMeasure: (id: string) => void;
  clearMeasure: () => void;
  setAssembly: (partial: Partial<AssemblyState>) => void;
  openLesson: (id: string) => void;
  closeLesson: () => void;
  nextLesson: () => void;
  answerLesson: (choice: number) => void;
  undo: () => void;
  redo: () => void;
  resetExplore: () => void;
  hydrate: (partial: Partial<GenetiState>) => void;
};

const visibilityDefault: Visibility = {
  strandA: true,
  strandB: true,
  hbonds: true,
  labels: true,
  axis: false,
  grooves: true,
  waters: false,
};

export const initialState: GenetiState = {
  scale: "helix",
  form: "experimental",
  representation: "teaching",
  panel: "explore",
  cellKind: "eukaryote",
  selection: null,
  visibility: visibilityDefault,
  separation: 0,
  process: null,
  teachingSeq: TEACHING_SEQUENCE,
  preset: "teaching",
  measure: false,
  measureIds: [],
  workbench: "molecule",
  assembly: { active: false, base: "A", sugarAttached: false, phosphateAttached: false },
  historicalFiber: false,
  autoRotate: true,
  isolate: false,
  env: { temp: 37, pH: 7.4, salt: 150, water: 80, crowding: 50 },
  lessonId: null,
  lessonBaseline: null,
  lessonStep: 0,
  lessonChoice: null,
  lessonRevealed: false,
  completed: [],
  log: [],
  past: [],
  future: [],
  logId: 1,
};

function pushLog(state: GenetiState, ok: boolean, message: string): Pick<GenetiState, "log" | "logId"> {
  const entry = { id: state.logId, ok, message };
  return { logId: state.logId + 1, log: [entry, ...state.log].slice(0, 24) };
}

export const useGeneti = create<GenetiState & Actions>((set, get) => ({
  ...initialState,
  patch: (partial, reason) => {
    set((state) => ({
      ...partial,
      ...(reason ? pushLog(state, true, reason) : {}),
    }));
  },
  hydrate: (partial) => set(partial),
  select: (id) => {
    const state = get();
    if (state.measure && id) {
      get().addMeasure(id);
      return;
    }
    set({ selection: id, isolate: false });
  },
  setScale: (scale) => {
    const context = scale !== "helix" && scale !== "topology";
    set({
      scale,
      workbench: scale === "topology" ? "context" : context ? "context" : "molecule",
      selection: null,
      process: scale === "helix" ? get().process : null,
    });
  },
  setForm: (form) => {
    set({
      form,
      scale: "helix",
      workbench: "molecule",
      selection: null,
      process: null,
    });
    get().patch({}, form === "experimental" ? "Opened 1BNA coordinates." : `Opened ${form === "compare" ? "the conformation comparison" : `${form}-DNA parameters`}.`);
  },
  setRepresentation: (representation) => set({ representation }),
  toggleVisibility: (key) => set((state) => ({ visibility: { ...state.visibility, [key]: !state.visibility[key] } })),
  setSeparation: (value) => set({ separation: value }),
  setProcess: (process) => {
    set({
      process,
      panel: "processes",
      scale: "helix",
      workbench: "molecule",
      form: "B",
    });
    if (process) {
      get().patch({}, "Process views use the parameterised helix so 1BNA is not animated as if it were replicating.");
    }
  },
  bumpProcess: (delta) => {
    const process = get().process;
    if (!process) return;
    const max = PROCESS_STEPS[process.id] - 1;
    const step = Math.min(max, Math.max(0, process.step + delta));
    set({ process: { ...process, step } });
  },
  rejectReverseSynthesis: () => {
    set((state) => pushLog(state, false, "Rejected. DNA chains in this model are extended only at a 3′ end. A 3′ to 5′ polymerase step is not available."));
  },
  choosePathway: (pathway) => {
    const process = get().process;
    if (!process) return;
    const damage = process.damage;
    const match =
      (damage === "mismatch" && pathway === "mmr") ||
      (damage === "uracil" && pathway === "ber") ||
      (damage === "dimer" && pathway === "ner") ||
      (damage === "dsb" && (pathway === "hr" || pathway === "nhej"));
    set((state) => ({
      process: { ...process, pathway, step: 0 },
      ...pushLog(
        state,
        match,
        match
          ? `Pathway ${pathway.toUpperCase()} matches this damage class as a teaching example.`
          : `${pathway.toUpperCase()} is not the illustrative match for this damage. The stages still open so the difference can be read. Nothing was simulated.`,
      ),
    }));
  },
  chooseDamage: (damage) => {
    const process = get().process ?? { id: "repair" as const, step: 0, damage, pathway: "ner" as const };
    const pathway = damage === "mismatch" ? "mmr" : damage === "uracil" ? "ber" : damage === "dimer" ? "ner" : "hr";
    set({ process: { ...process, id: "repair", damage, pathway, step: 0 }, panel: "processes", scale: "helix", workbench: "molecule" });
  },
  editBase: (index, base) => {
    const state = get();
    if (state.form === "experimental") {
      set(pushLog(state, false, "Rejected. The 1BNA sequence is the crystal's sequence. Edit the teaching fragment instead."));
      return;
    }
    if (!isBase(base) || index < 0 || index >= state.teachingSeq.length) return;
    const next = `${state.teachingSeq.slice(0, index)}${base}${state.teachingSeq.slice(index + 1)}`;
    const effect = classifyEdit(state.teachingSeq, next, index);
    set({
      teachingSeq: next,
      preset: "teaching",
      past: [...state.past, state.teachingSeq].slice(-40),
      future: [],
      ...pushLog(state, true, `Substitution at ${index + 1}: ${state.teachingSeq[index]} → ${base}. ${effect.text}`),
    });
  },
  insertBase: (index, base) => {
    const state = get();
    if (state.form === "experimental") {
      set(pushLog(state, false, "Rejected. Insertions are not written into the 1BNA coordinates."));
      return;
    }
    if (!isBase(base) || !Number.isInteger(index) || index < 0 || index > state.teachingSeq.length) return;
    if (state.teachingSeq.length >= 36) {
      set(pushLog(state, false, "Rejected. The teaching helix stops at 36 base pairs so the view stays readable."));
      return;
    }
    const next = `${state.teachingSeq.slice(0, index)}${base}${state.teachingSeq.slice(index)}`;
    const effect = classifyEdit(state.teachingSeq, next, index);
    set({
      teachingSeq: next,
      past: [...state.past, state.teachingSeq].slice(-40),
      future: [],
      ...pushLog(state, true, `Insertion of ${base} at ${index + 1}. ${effect.text}`),
    });
  },
  deleteBase: (index) => {
    const state = get();
    if (state.form === "experimental") {
      set(pushLog(state, false, "Rejected. Deletions are not written into the 1BNA coordinates."));
      return;
    }
    if (!Number.isInteger(index) || index < 0 || index >= state.teachingSeq.length) return;
    if (state.teachingSeq.length <= 8) {
      set(pushLog(state, false, "Rejected. The fragment is kept at least 8 base pairs long."));
      return;
    }
    const next = `${state.teachingSeq.slice(0, index)}${state.teachingSeq.slice(index + 1)}`;
    const effect = classifyEdit(state.teachingSeq, next, index);
    set({
      teachingSeq: next,
      past: [...state.past, state.teachingSeq].slice(-40),
      future: [],
      selection: null,
      ...pushLog(state, true, `Deletion at ${index + 1}. ${effect.text}`),
    });
  },
  setPreset: (preset) => {
    const state = get();
    const teachingSeq = preset === "cg" ? CG_SEQUENCE : TEACHING_SEQUENCE;
    set({
      preset,
      teachingSeq,
      form: state.form === "experimental" ? "Z" : state.form,
      past: [...state.past, state.teachingSeq].slice(-40),
      future: [],
      ...pushLog(
        state,
        true,
        preset === "cg"
          ? "Loaded a hypothetical alternating CG fragment for the Z-DNA illustration. It is not a gene."
          : "Restored the hypothetical teaching fragment with a short open reading frame.",
      ),
    });
  },
  toggleMeasure: () => set((state) => ({ measure: !state.measure, measureIds: [] })),
  addMeasure: (id) => {
    const state = get();
    const measureIds = state.measureIds.length >= 2 ? [id] : [...state.measureIds, id];
    set({
      measureIds,
      ...pushLog(state, true, measureIds.length === 2 ? "Distance uses model coordinates in ångströms, including when the strands are pulled apart on screen." : "First point recorded."),
    });
  },
  clearMeasure: () => set({ measureIds: [] }),
  setAssembly: (partial) => set((state) => ({ assembly: { ...state.assembly, ...partial }, workbench: "assembly" })),
  openLesson: (id) => {
    const lesson = LESSONS.find((item) => item.id === id);
    if (!lesson) return;
    set({ lessonId: id, lessonBaseline: get().teachingSeq, lessonStep: 0, lessonChoice: null, lessonRevealed: false });
    applyPatch(get(), set, lesson.steps[0]?.patch);
  },
  closeLesson: () => set({ lessonId: null, lessonBaseline: null }),
  answerLesson: (choice) => set({ lessonChoice: choice, lessonRevealed: true }),
  nextLesson: () => {
    const state = get();
    const lesson = LESSONS.find((item) => item.id === state.lessonId);
    if (!lesson) return;
    const step = lesson.steps[state.lessonStep];
    if (step?.prompt && !state.lessonRevealed) return;
    if (!lessonRequirementMet(step?.requires, state)) return;
    if (state.lessonStep + 1 >= lesson.steps.length) {
      const completed = state.completed.includes(lesson.id) ? state.completed : [...state.completed, lesson.id];
      try {
        localStorage.setItem("genetigram-lessons", JSON.stringify(completed));
      } catch {
        /* ignore quota */
      }
      set({ completed, lessonId: null, lessonBaseline: null, ...pushLog(state, true, `Finished “${lesson.title}”.`) });
      return;
    }
    const next = state.lessonStep + 1;
    set({ lessonStep: next, lessonChoice: null, lessonRevealed: false });
    applyPatch(get(), set, lesson.steps[next]?.patch);
  },
  undo: () => {
    const state = get();
    const prev = state.past[state.past.length - 1];
    if (!prev) return;
    set({
      teachingSeq: prev,
      past: state.past.slice(0, -1),
      future: [state.teachingSeq, ...state.future],
      ...pushLog(state, true, "Undid the last sequence edit."),
    });
  },
  redo: () => {
    const state = get();
    const next = state.future[0];
    if (!next) return;
    set({
      teachingSeq: next,
      future: state.future.slice(1),
      past: [...state.past, state.teachingSeq],
      ...pushLog(state, true, "Redid the sequence edit."),
    });
  },
  resetExplore: () => {
    set({
      ...initialState,
      completed: get().completed,
      log: [],
    });
    set((state) => pushLog(state, true, "Reset the exploration. Lesson completion was kept on this device."));
  },
}));

function applyPatch(
  _state: GenetiState,
  set: (partial: Partial<GenetiState> | ((state: GenetiState) => Partial<GenetiState>)) => void,
  patch?: LessonPatch,
) {
  if (!patch) return;
  set((state) => {
    const next: Partial<GenetiState> = {};
    if (patch.scale) next.scale = patch.scale;
    if (patch.form) next.form = patch.form;
    if (patch.representation) next.representation = patch.representation;
    if (patch.cellKind) next.cellKind = patch.cellKind;
    if (patch.panel) next.panel = patch.panel;
    if (patch.workbench) next.workbench = patch.workbench;
    if (patch.historicalFiber !== undefined) next.historicalFiber = patch.historicalFiber;
    if (patch.selection !== undefined) next.selection = patch.selection;
    if (patch.separation !== undefined) next.separation = patch.separation;
    if (patch.process !== undefined) next.process = patch.process;
    if (patch.workbench === "assembly") {
      next.assembly = { ...state.assembly, active: true, sugarAttached: false, phosphateAttached: false };
    }
    return { ...next, ...pushLog(state, true, "Guide moved the view.") };
  });
}

export function activeSequence(state: Pick<GenetiState, "form" | "preset" | "teachingSeq">, experimental: string): string {
  if (state.form === "experimental") return experimental;
  return state.teachingSeq;
}

export function parseHash(hash: string): Partial<GenetiState> {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const partial: Partial<GenetiState> = {};
  const scale = params.get("scale");
  const form = params.get("form");
  const panel = params.get("panel");
  const cell = params.get("cell");
  const rep = params.get("rep");
  const seq = params.get("seq");
  if (scale) partial.scale = scale as Scale;
  if (form) partial.form = form as FormId;
  if (panel) partial.panel = panel as PanelId;
  if (cell === "eukaryote" || cell === "prokaryote") partial.cellKind = cell;
  if (rep) partial.representation = rep as Representation;
  if (seq && parseBases(seq) && seq.length >= 8 && seq.length <= 36) partial.teachingSeq = seq.toUpperCase();
  const sel = params.get("sel");
  if (sel) partial.selection = sel;
  return partial;
}

export function writeHash(state: GenetiState) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  params.set("scale", state.scale);
  params.set("form", state.form);
  params.set("panel", state.panel);
  params.set("cell", state.cellKind);
  params.set("rep", state.representation);
  if (state.selection) params.set("sel", state.selection);
  if (state.teachingSeq !== TEACHING_SEQUENCE) params.set("seq", state.teachingSeq);
  const next = `#${params.toString()}`;
  if (window.location.hash !== next) window.history.replaceState(null, "", next);
}
