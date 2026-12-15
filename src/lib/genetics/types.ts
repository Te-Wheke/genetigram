export type Base = "A" | "T" | "G" | "C";

export type Scale =
  | "organism"
  | "tissue"
  | "cell"
  | "nucleus"
  | "nucleoid"
  | "chromosome"
  | "chromatin"
  | "nucleosome"
  | "helix"
  | "topology";

export type FormId = "experimental" | "B" | "A" | "Z" | "compare";

export type Representation = "teaching" | "backbone" | "bases" | "ballstick" | "spacefill";

export type PanelId = "explore" | "sequence" | "structure" | "processes" | "environment" | "lens";

export type CellKind = "eukaryote" | "prokaryote";

export type ProcessId =
  | "replication"
  | "transcription"
  | "rna-processing"
  | "translation"
  | "repair"
  | "recombination"
  | "mutation"
  | "regulation";

export type DamageId = "mismatch" | "uracil" | "dimer" | "dsb";

export type PathwayId = "mmr" | "ber" | "ner" | "hr" | "nhej";

export type Evidence =
  | "experimentally-observed"
  | "experimentally-derived"
  | "established"
  | "parameterised"
  | "approximation"
  | "schematic"
  | "hypothetical"
  | "unavailable"
  | "unknown";

export type Vec3 = [number, number, number];

export type ProcessState = {
  id: ProcessId;
  step: number;
  damage: DamageId;
  pathway: PathwayId;
};

export type AssemblyState = {
  active: boolean;
  base: Base;
  sugarAttached: boolean;
  phosphateAttached: boolean;
};

export type Visibility = {
  strandA: boolean;
  strandB: boolean;
  hbonds: boolean;
  labels: boolean;
  axis: boolean;
  grooves: boolean;
  waters: boolean;
};

export const TEACHING_SEQUENCE = "TATAAAATGAAACCGTTTTAGCGT";
export const BNA_SEQUENCE = "CGCGAATTCGCG";
export const CG_SEQUENCE = "CGCGCGCGCGCGCGCGCGCGCGCG";

export const PROCESS_STEPS: Record<ProcessId, number> = {
  replication: 6,
  transcription: 5,
  "rna-processing": 5,
  translation: 5,
  repair: 4,
  recombination: 5,
  mutation: 4,
  regulation: 5,
};
