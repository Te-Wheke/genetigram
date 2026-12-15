import { sequenceOf, strandResidues, type PdbResidue, type PdbStructure } from "./pdb.ts";
import { hBondCount, reverseComplement } from "./sequence.ts";
import type { Base, Evidence, FormId, ProcessState, Vec3 } from "./types.ts";

export type AtomRole = "phosphate" | "sugar" | "base";

export type RenderAtom = {
  id: string;
  nucId: string;
  strand: "A" | "B";
  name: string;
  element: string;
  role: AtomRole;
  pos: Vec3;
  schematic: boolean;
};

export type RenderBond = {
  id: string;
  from: string;
  to: string;
  kind: "covalent" | "hbond";
  distance: number;
  pairIndex: number | null;
  spread: number;
};

export type RenderSlab = {
  nucId: string;
  strand: "A" | "B";
  base: Base;
  center: Vec3;
  x: Vec3;
  y: Vec3;
  z: Vec3;
};

export type RenderNucleotide = {
  id: string;
  strand: "A" | "B";
  index: number;
  base: Base;
  pairIndex: number;
  anchor: Vec3;
  outward: Vec3;
  slab: RenderSlab;
  label: Vec3;
  end: "5" | "3" | null;
  missingPhosphate: boolean;
  resSeq: number | null;
};

export type TubePoint = { pos: Vec3; nucId: string };

export type MoleculeFacts = {
  basePairs: number;
  residues: number;
  strands: 2;
  phosphorus: number;
  waters: number;
  resolution: number | null;
  meanRise: number | null;
  meanTwist: number | null;
  meanDiameter: number | null;
  bpPerTurn: number | null;
  pitch: number | null;
  handedness: "right" | "left";
  method: string;
  evidence: Evidence;
  limitations: string[];
};

export type Molecule = {
  form: Exclude<FormId, "compare">;
  evidence: Evidence;
  title: string;
  subtitle: string;
  sequenceA: string;
  sequenceB: string;
  nucleotides: RenderNucleotide[];
  atoms: RenderAtom[];
  bonds: RenderBond[];
  tubes: { strand: "A" | "B"; points: TubePoint[] }[];
  axis: Vec3[];
  grooves: { kind: "major" | "minor"; position: Vec3 }[];
  waters: Vec3[];
  facts: MoleculeFacts;
};

export type HelixForm = "B" | "A" | "Z";

export const HELIX_PARAMETERS: Record<
  HelixForm,
  {
    name: string;
    handedness: "right" | "left";
    rise: number;
    twistDeg: number;
    bpPerTurn: number;
    phosphateRadius: number;
    diameter: number;
    pitch: number;
    notes: string[];
  }
> = {
  B: {
    name: "Idealised B-DNA",
    handedness: "right",
    rise: 3.38,
    twistDeg: 36,
    bpPerTurn: 10,
    phosphateRadius: 10,
    diameter: 20,
    pitch: 33.8,
    notes: [
      "Generated from round geometric parameters: 3.38 Å rise and 36° twist (10 bp/turn).",
      "Aqueous cellular B-DNA is often described near 10.5 bp/turn, about 0.34 nm rise and about 2 nm diameter. Those figures are context-dependent reference values, not constants.",
      "Major and minor grooves are drawn by placing the backbones about 140° apart rather than 180°.",
    ],
  },
  A: {
    name: "Idealised A-DNA",
    handedness: "right",
    rise: 2.56,
    twistDeg: 32.7,
    bpPerTurn: 11,
    phosphateRadius: 11.5,
    diameter: 23,
    pitch: 28.2,
    notes: [
      "Shorter rise (~2.6 Å), wider diameter (~23 Å) and about 11 bp/turn. Bases are inclined and displaced from the axis in this drawing.",
      "A-DNA is favoured by dehydrating conditions and by some sequences. It is not the dominant form of DNA in a watery cell.",
    ],
  },
  Z: {
    name: "Idealised Z-DNA",
    handedness: "left",
    rise: 3.7,
    twistDeg: -30,
    bpPerTurn: 12,
    phosphateRadius: 9,
    diameter: 18,
    pitch: 44.4,
    notes: [
      "Left-handed, about 12 bp/turn, rise near 3.7 Å and a narrower diameter than B-DNA.",
      "The zigzag here alternates two backbone radii. It is a teaching sketch of the zigzag, not a crystal structure.",
      "Z-DNA is associated with alternating purine–pyrimidine sequence and with negative supercoiling or high salt. It is not a colour theme.",
    ],
  },
};

const WC: Record<Base, [string, string][]> = {
  A: [["N1", "N3"], ["N6", "O4"]],
  T: [["N3", "N1"], ["O4", "N6"]],
  G: [["O6", "N4"], ["N1", "N3"], ["N2", "O2"]],
  C: [["N4", "O6"], ["N3", "N1"], ["O2", "N2"]],
};

const SUGAR = new Set(["O5'", "C5'", "C4'", "O4'", "C3'", "C2'", "C1'", "O3'"]);
const PHOSPHATE = new Set(["P", "OP1", "OP2"]);

let cached: PdbStructure | null = null;

export function setCachedStructure(structure: PdbStructure) {
  cached = structure;
}

export function buildExperimental(structure?: PdbStructure): Molecule {
  const pdb = structure ?? cached;
  if (!pdb) throw new Error("1BNA coordinates are not loaded");
  const chainA = strandResidues(pdb, "A");
  const chainB = strandResidues(pdb, "B");
  const n = Math.min(chainA.length, chainB.length);
  const sequenceA = sequenceOf(chainA);
  const sequenceB = sequenceOf(chainB);

  const atoms: RenderAtom[] = [];
  const mids: Vec3[] = [];

  for (let i = 0; i < n; i++) {
    const resA = chainA[i]!;
    const resB = chainB[n - 1 - i]!;
    const c1A = resA.atoms["C1'"];
    const c1B = resB.atoms["C1'"];
    if (!c1A || !c1B) continue;
    const mid = mul(add(xyz(c1A), xyz(c1B)), 0.5);
    mids.push(mid);
  }

  const axisDir = n >= 2 ? norm(sub(mids[mids.length - 1]!, mids[0]!)) : ([0, 0, 1] as Vec3);
  const nucleotidesA: RenderNucleotide[] = [];
  const nucleotidesB: RenderNucleotide[] = [];

  for (let i = 0; i < n; i++) {
    const pairMid = mids[i]!;
    nucleotidesA.push(residueGlyph(chainA[i]!, "A", i, i, pairMid, axisDir, n));
    nucleotidesB.push(residueGlyph(chainB[i]!, "B", i, n - 1 - i, mids[n - 1 - i]!, axisDir, n));
  }

  const nucleotides = [...nucleotidesA, ...nucleotidesB];
  for (const nuc of nucleotides) {
    const residue = (nuc.strand === "A" ? chainA : chainB)[nuc.index]!;
    for (const atom of Object.values(residue.atoms)) {
      const role = roleOf(atom.name);
      atoms.push({
        id: `atom:${nuc.id}:${atom.name}`,
        nucId: nuc.id,
        strand: nuc.strand,
        name: atom.name,
        element: atom.element,
        role,
        pos: xyz(atom),
        schematic: false,
      });
    }
  }

  const bonds = covalentBonds(atoms, nucleotides);
  hbonds(chainA, chainB, nucleotidesA, nucleotidesB, bonds);

  const center = centroid(atoms.map((atom) => atom.pos));
  shiftMoleculeParts(nucleotides, atoms, mids, center);
  const waters = pdb.waters.map((water) => sub([water.x, water.y, water.z], center));

  const measured = measureAxis(mids, atoms, nucleotides, axisDir);
  const phosphorus = atoms.filter((atom) => atom.name === "P").length;

  return {
    form: "experimental",
    evidence: "experimentally-observed",
    title: "PDB 1BNA",
    subtitle: "Drew–Dickerson dodecamer · X-ray · 12 base pairs",
    sequenceA,
    sequenceB,
    nucleotides,
    atoms,
    bonds,
    tubes: tubesFrom(nucleotides, atoms),
    axis: mids,
    grooves: grooveLabels(nucleotides, mids),
    waters,
    facts: {
      basePairs: n,
      residues: chainA.length + chainB.length,
      strands: 2,
      phosphorus,
      waters: pdb.waters.length,
      resolution: pdb.resolution,
      meanRise: measured.rise,
      meanTwist: measured.twist,
      meanDiameter: measured.diameter,
      bpPerTurn: measured.twist ? 360 / measured.twist : null,
      pitch: measured.rise && measured.twist ? measured.rise * (360 / measured.twist) : null,
      handedness: "right",
      method: "Distances fitted in this app from 1BNA C1′ pair midpoints and phosphorus atoms. Handedness is the established B-DNA classification of this entry, not a chirality algorithm.",
      evidence: "experimentally-derived",
      limitations: [
        "24 nucleotide residues form 12 base pairs. Residue count is not base-pair count.",
        "The 5′ residue of each chain has no phosphorus atom in this coordinate file (22 P atoms, not 24).",
        "Hydrogens are absent. Bond lines inside a residue are distance inferences below 1.85 Å, not a deposited bond-order table.",
        "Hydrogen-bond lines are drawn only for Watson–Crick atom pairs under 3.4 Å. Bond count is not a full account of duplex stability.",
        "Crystal packing, temperature factors and the ordered spine of hydration are not a picture of DNA in a living nucleus.",
        `Resolution reported for 1BNA: ${pdb.resolution ?? "unavailable"} Å.`,
      ],
    },
  };
}

export function buildIdeal(form: HelixForm, sequenceA: string): Molecule {
  const params = HELIX_PARAMETERS[form];
  const seqA = sequenceA.toUpperCase();
  const seqB = reverseComplement(seqA);
  const n = seqA.length;
  const twist = (params.twistDeg * Math.PI) / 180;
  const groove = 0.35;
  const nucleotides: RenderNucleotide[] = [];
  const atoms: RenderAtom[] = [];
  const axis: Vec3[] = [];

  for (let i = 0; i < n; i++) {
    const theta = i * twist;
    const z = (i - (n - 1) / 2) * params.rise;
    const pairDir: Vec3 = [Math.cos(theta), Math.sin(theta), 0];
    const side: Vec3 = [-Math.sin(theta), Math.cos(theta), 0];
    const displace = form === "A" ? 4 : 0;
    const mid = add([0, 0, z], scale(side, displace));
    axis.push(mid);

    const radiusA = form === "Z" ? (i % 2 === 0 ? 8.2 : 10.6) : params.phosphateRadius;
    const radiusB = form === "Z" ? (i % 2 === 0 ? 10.6 : 8.2) : params.phosphateRadius;
    const phA = add(mid, scale(angleVec(theta + groove), radiusA - displace * 0));
    const phB = add(mid, scale(angleVec(theta + Math.PI - groove), radiusB));
    // Keep phosphates relative to the helix axis rather than the displaced midpoint's extra shift twice.
    phA[0] = Math.cos(theta + groove) * radiusA;
    phA[1] = Math.sin(theta + groove) * radiusA;
    phA[2] = z;
    phB[0] = Math.cos(theta + Math.PI - groove) * radiusB;
    phB[1] = Math.sin(theta + Math.PI - groove) * radiusB;
    phB[2] = z;

    const baseA = seqA[i] as Base;
    const baseB = seqB[n - 1 - i] as Base;
    // Strand B 5′ index j sits at pair (n-1-j). Build A at pair i and B at its 5′ index.
    nucleotides.push(idealNuc("A", i, i, baseA, pairDir, side, mid, phA, form));
    const bIndex = n - 1 - i;
    const bDir = scale(pairDir, -1);
    nucleotides.push(idealNuc("B", bIndex, i, baseB, bDir, side, mid, phB, form));
  }

  nucleotides.sort((a, b) => a.strand.localeCompare(b.strand) || a.index - b.index);
  for (const nuc of nucleotides) {
    nuc.end = nuc.index === 0 ? "5" : nuc.index === n - 1 ? "3" : null;
  }

  for (const nuc of nucleotides) {
    const p = nuc.anchor;
    const sugar = lerp(p, nuc.slab.center, 0.48);
    const base = nuc.slab.center;
    atoms.push(schematicAtom(nuc, "P", "P", "phosphate", p));
    atoms.push(schematicAtom(nuc, "SUGAR", "C", "sugar", sugar));
    atoms.push(schematicAtom(nuc, "BASE", "N", "base", base));
    if (nuc.index === 0) nuc.missingPhosphate = false;
  }

  const bonds: RenderBond[] = [];
  for (const nuc of nucleotides) {
    const ids = atoms.filter((atom) => atom.nucId === nuc.id);
    const p = ids.find((atom) => atom.role === "phosphate")!;
    const s = ids.find((atom) => atom.role === "sugar")!;
    const b = ids.find((atom) => atom.role === "base")!;
    bonds.push(link(p, s, "covalent", nuc.pairIndex, 0));
    bonds.push(link(s, b, "covalent", nuc.pairIndex, 0));
    const partner = nucleotides.find((other) => other.strand !== nuc.strand && other.pairIndex === nuc.pairIndex);
    if (partner && nuc.strand === "A") {
      const count = hBondCount(nuc.base);
      const partnerBase = atoms.find((atom) => atom.nucId === partner.id && atom.name === "BASE");
      if (!partnerBase) continue;
      for (let k = 0; k < count; k++) {
        bonds.push({
          id: `hb:${nuc.pairIndex}:${k}`,
          from: b.id,
          to: partnerBase.id,
          kind: "hbond",
          distance: count === 3 ? 2.9 : 2.8,
          pairIndex: nuc.pairIndex,
          spread: k - (count - 1) / 2,
        });
      }
    }
  }

  // The loop above pushes one bond per Watson–Crick indicator. Identical ids are dropped.
  const seen = new Set<string>();
  const uniqueBonds = bonds.filter((bond) => {
    if (seen.has(bond.id)) return false;
    seen.add(bond.id);
    return true;
  });

  const measuredDiameter = params.diameter;
  return {
    form,
    evidence: "parameterised",
    title: params.name,
    subtitle: `${params.handedness === "right" ? "Right" : "Left"}-handed · parameterised · ${n} bp`,
    sequenceA: seqA,
    sequenceB: seqB,
    nucleotides,
    atoms,
    bonds: uniqueBonds,
    tubes: [
      { strand: "A", points: nucleotides.filter((nuc) => nuc.strand === "A").map((nuc) => ({ pos: nuc.anchor, nucId: nuc.id })) },
      { strand: "B", points: nucleotides.filter((nuc) => nuc.strand === "B").slice().reverse().map((nuc) => ({ pos: nuc.anchor, nucId: nuc.id })) },
    ],
    axis,
    grooves: idealGrooves(nucleotides, params.phosphateRadius),
    waters: [],
    facts: {
      basePairs: n,
      residues: n * 2,
      strands: 2,
      phosphorus: n * 2,
      waters: 0,
      resolution: null,
      meanRise: params.rise,
      meanTwist: Math.abs(params.twistDeg),
      meanDiameter: measuredDiameter,
      bpPerTurn: params.bpPerTurn,
      pitch: params.pitch,
      handedness: params.handedness,
      method: "Parameters typed into the generator. They are not fitted from 1BNA and not taken from a coordinate file.",
      evidence: "parameterised",
      limitations: params.notes.concat([
        "Placeholder spheres mark phosphate, sugar and base. They are not chemical elements at experimental coordinates.",
        "No hydrogens, no sequence-dependent flexibility, no solvent.",
      ]),
    },
  };
}

export function openness(process: ProcessState | null, separation: number, n: number): Record<number, number> {
  const open: Record<number, number> = {};
  for (let i = 0; i < n; i++) open[i] = separation * 16;
  if (!process) return open;
  const mid = (n - 1) / 2;
  if (process.id === "replication") {
    const width = process.step <= 1 ? 0.5 : n * 0.34;
    const amount = process.step === 0 ? 0 : process.step === 1 ? 4 : 14;
    for (let i = 0; i < n; i++) {
      const bubble = Math.max(0, 1 - Math.abs(i - mid) / width);
      open[i] = Math.max(open[i] ?? 0, bubble * amount);
    }
  } else if (process.id === "transcription" && process.step >= 2) {
    const center = Math.min(n - 1, 8);
    for (let i = 0; i < n; i++) {
      const bubble = Math.max(0, 1 - Math.abs(i - center) / 3.2);
      open[i] = Math.max(open[i] ?? 0, bubble * 12);
    }
  } else if (process.id === "repair" && process.step >= 1) {
    const center = Math.min(n - 1, 10);
    for (let i = 0; i < n; i++) {
      const bubble = Math.max(0, 1 - Math.abs(i - center) / 1.6);
      open[i] = Math.max(open[i] ?? 0, bubble * (process.step >= 2 ? 10 : 5));
    }
  }
  return open;
}

export type Ghost = { pairIndex: number; strand: "A" | "B"; kind: "new-dna" | "rna" | "primer" };

export function processGhosts(process: ProcessState | null, n: number): Ghost[] {
  if (!process) return [];
  const ghosts: Ghost[] = [];
  const mid = Math.floor(n / 2);
  if (process.id === "replication" && process.step >= 4) {
    for (let i = mid; i < n; i++) ghosts.push({ pairIndex: i, strand: "A", kind: "new-dna" });
    if (process.step >= 5) {
      const fragments = process.step >= 6 ? 1 : 2;
      for (let i = mid - 1; i >= 0; i--) {
        if (fragments === 2 && Math.floor((mid - i) / 3) % 2 === 1) {
          ghosts.push({ pairIndex: i, strand: "B", kind: "primer" });
        } else {
          ghosts.push({ pairIndex: i, strand: "B", kind: process.step === 5 && (mid - i) % 5 === 0 ? "primer" : "new-dna" });
        }
      }
    }
  }
  if (process.id === "transcription" && process.step >= 3) {
    const end = Math.min(n - 1, 6 + process.step * 3);
    for (let i = 6; i <= end; i++) ghosts.push({ pairIndex: i, strand: "A", kind: "rna" });
  }
  return ghosts;
}

function idealNuc(
  strand: "A" | "B",
  index: number,
  pairIndex: number,
  base: Base,
  pairDir: Vec3,
  side: Vec3,
  mid: Vec3,
  phosphate: Vec3,
  form: HelixForm,
): RenderNucleotide {
  let x = norm(pairDir);
  let y = norm(side);
  let z: Vec3 = [0, 0, 1];
  if (form === "A") {
    const tilted = incline(x, z, y, (20 * Math.PI) / 180);
    x = tilted.x;
    z = tilted.z;
    y = tilted.y;
  } else if (form === "Z") {
    const tilted = incline(x, z, y, ((index % 2 === 0 ? -12 : 12) * Math.PI) / 180);
    x = tilted.x;
    z = tilted.z;
    y = tilted.y;
  }
  const center = add(mid, scale(pairDir, 3.05));
  const outward = norm(sub(phosphate, [phosphate[0] * 0, phosphate[1] * 0, phosphate[2]]).map((v, idx) => (idx === 2 ? 0 : phosphate[idx])) as Vec3);
  const radial = norm([phosphate[0], phosphate[1], 0]);
  const n = pairIndex + index + 1;
  return {
    id: `nt:${strand}:${index}`,
    strand,
    index,
    base,
    pairIndex,
    anchor: phosphate,
    outward: radial,
    slab: { nucId: `nt:${strand}:${index}`, strand, base, center, x, y, z },
    label: add(phosphate, scale(radial, 2.4)),
    end: null,
    missingPhosphate: false,
    resSeq: null,
    ...(n ? {} : {}),
  };
}

function residueGlyph(
  residue: PdbResidue,
  strand: "A" | "B",
  index: number,
  pairIndex: number,
  pairMid: Vec3,
  axisDir: Vec3,
  n: number,
): RenderNucleotide {
  const c1 = xyz(residue.atoms["C1'"]!);
  const baseAtoms = Object.values(residue.atoms).filter((atom) => roleOf(atom.name) === "base");
  const center = baseAtoms.length ? centroid(baseAtoms.map(xyz)) : c1;
  let x = norm(sub(center, c1));
  if (len(x) < 1e-4) x = norm(sub(c1, pairMid));
  let z = axisDir;
  let y = norm(cross(z, x));
  if (len(y) < 1e-4) y = [0, 1, 0];
  x = norm(cross(y, z));
  const phosphate = residue.atoms.P ? xyz(residue.atoms.P) : xyz(residue.atoms["O5'"] ?? residue.atoms["C5'"] ?? residue.atoms["C1'"]!);
  const away = sub(phosphate, pairMid);
  const outward = norm(sub(away, scale(axisDir, dot(away, axisDir))));
  return {
    id: `nt:${strand}:${index}`,
    strand,
    index,
    base: residue.base,
    pairIndex,
    anchor: phosphate,
    outward,
    slab: { nucId: `nt:${strand}:${index}`, strand, base: residue.base, center, x, y, z },
    label: add(phosphate, scale(outward, 2.2)),
    end: index === 0 ? "5" : index === n - 1 ? "3" : null,
    missingPhosphate: !residue.atoms.P,
    resSeq: residue.resSeq,
  };
}

function tubesFrom(nucleotides: RenderNucleotide[], atoms: RenderAtom[]): Molecule["tubes"] {
  return (["A", "B"] as const).map((strand) => {
    const points = nucleotides
      .filter((nuc) => nuc.strand === strand)
      .map((nuc) => {
        const p = atoms.find((atom) => atom.nucId === nuc.id && atom.name === "P");
        const o5 = atoms.find((atom) => atom.nucId === nuc.id && atom.name === "O5'");
        return { pos: p?.pos ?? o5?.pos ?? nuc.anchor, nucId: nuc.id };
      });
    return { strand, points: strand === "B" ? points : points };
  });
}

function covalentBonds(atoms: RenderAtom[], nucleotides: RenderNucleotide[]): RenderBond[] {
  const bonds: RenderBond[] = [];
  const byNuc = new Map<string, RenderAtom[]>();
  for (const atom of atoms) {
    const list = byNuc.get(atom.nucId) ?? [];
    list.push(atom);
    byNuc.set(atom.nucId, list);
  }
  for (const group of byNuc.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const distance = dist(group[i]!.pos, group[j]!.pos);
        if (distance > 0.4 && distance < 1.85) {
          bonds.push(link(group[i]!, group[j]!, "covalent", null, 0));
        }
      }
    }
  }
  for (const strand of ["A", "B"] as const) {
    const chain = nucleotides.filter((nuc) => nuc.strand === strand);
    for (let i = 0; i < chain.length - 1; i++) {
      const o3 = atoms.find((atom) => atom.nucId === chain[i]!.id && atom.name === "O3'");
      const p = atoms.find((atom) => atom.nucId === chain[i + 1]!.id && atom.name === "P");
      if (!o3 || !p) continue;
      const distance = dist(o3.pos, p.pos);
      if (distance < 2.15) bonds.push(link(o3, p, "covalent", null, 0));
    }
  }
  return bonds;
}

function hbonds(
  chainA: PdbResidue[],
  chainB: PdbResidue[],
  nucA: RenderNucleotide[],
  nucB: RenderNucleotide[],
  bonds: RenderBond[],
) {
  const n = Math.min(chainA.length, chainB.length);
  for (let i = 0; i < n; i++) {
    const a = chainA[i]!;
    const b = chainB[n - 1 - i]!;
    const pairs = WC[a.base];
    pairs.forEach(([left, right], k) => {
      const aa = a.atoms[left];
      const bb = b.atoms[right];
      if (!aa || !bb) return;
      const distance = dist(xyz(aa), xyz(bb));
      if (distance > 3.4) return;
      const from = `atom:${nucA[i]!.id}:${left}`;
      const to = `atom:${nucB[n - 1 - i]!.id}:${right}`;
      bonds.push({ id: `hb:${i}:${k}`, from, to, kind: "hbond", distance, pairIndex: i, spread: k - (pairs.length - 1) / 2 });
    });
  }
}

function measureAxis(
  mids: Vec3[],
  atoms: RenderAtom[],
  nucleotides: RenderNucleotide[],
  axisDir: Vec3,
): { rise: number | null; twist: number | null; diameter: number | null } {
  if (mids.length < 2) return { rise: null, twist: null, diameter: null };
  const rises: number[] = [];
  for (let i = 0; i < mids.length - 1; i++) rises.push(Math.abs(dot(sub(mids[i + 1]!, mids[i]!), axisDir)));
  const twists: number[] = [];
  for (let i = 0; i < mids.length - 1; i++) {
    const a = nucleotides.find((nuc) => nuc.strand === "A" && nuc.pairIndex === i);
    const b = nucleotides.find((nuc) => nuc.strand === "A" && nuc.pairIndex === i + 1);
    if (!a || !b) continue;
    const r1 = perp(sub(a.slab.center, mids[i]!), axisDir);
    const r2 = perp(sub(b.slab.center, mids[i + 1]!), axisDir);
    if (len(r1) < 0.2 || len(r2) < 0.2) continue;
    const cosine = Math.min(1, Math.max(-1, dot(norm(r1), norm(r2))));
    twists.push((Math.acos(cosine) * 180) / Math.PI);
  }
  const phosphates = atoms.filter((atom) => atom.name === "P");
  const diameters = phosphates.map((atom) => 2 * lineDistance(atom.pos, mids[0]!, axisDir));
  return {
    rise: avg(rises),
    twist: avg(twists),
    diameter: avg(diameters),
  };
}

function grooveLabels(nucleotides: RenderNucleotide[], mids: Vec3[]): Molecule["grooves"] {
  if (!mids.length) return [];
  const i = Math.floor(mids.length / 2);
  const a = nucleotides.find((nuc) => nuc.strand === "A" && nuc.pairIndex === i);
  const b = nucleotides.find((nuc) => nuc.strand === "B" && nuc.pairIndex === i);
  if (!a || !b) return [];
  const mid = mids[Math.min(i, mids.length - 1)]!;
  return [
    { kind: "major", position: add(mid, scale(norm(add(a.outward, b.outward)), 13)) },
    { kind: "minor", position: add(mid, scale(norm(sub(a.outward, b.outward)), 11)) },
  ];
}

function idealGrooves(nucleotides: RenderNucleotide[], radius: number): Molecule["grooves"] {
  const pairs = new Set(nucleotides.map((nuc) => nuc.pairIndex));
  const i = Math.floor((pairs.size - 1) / 2);
  const a = nucleotides.find((nuc) => nuc.strand === "A" && nuc.pairIndex === i);
  const b = nucleotides.find((nuc) => nuc.strand === "B" && nuc.pairIndex === i);
  if (!a || !b) return [];
  const mid: Vec3 = [0, 0, a.anchor[2]];
  const minor = norm(add(a.outward, b.outward));
  const major = scale(minor, -1);
  return [
    { kind: "minor", position: add(mid, scale(minor, radius + 3)) },
    { kind: "major", position: add(mid, scale(major, radius + 4)) },
  ];
}

function schematicAtom(nuc: RenderNucleotide, name: string, element: string, role: AtomRole, pos: Vec3): RenderAtom {
  return {
    id: `atom:${nuc.id}:${name}`,
    nucId: nuc.id,
    strand: nuc.strand,
    name,
    element,
    role,
    pos,
    schematic: true,
  };
}

function link(a: RenderAtom, b: RenderAtom, kind: RenderBond["kind"], pairIndex: number | null, spread: number): RenderBond {
  return { id: `${kind}:${a.id}:${b.id}`, from: a.id, to: b.id, kind, distance: dist(a.pos, b.pos), pairIndex, spread };
}

function roleOf(name: string): AtomRole {
  if (PHOSPHATE.has(name)) return "phosphate";
  if (SUGAR.has(name)) return "sugar";
  return "base";
}

function xyz(atom: { x: number; y: number; z: number }): Vec3 {
  return [atom.x, atom.y, atom.z];
}

function shiftMoleculeParts(nucleotides: RenderNucleotide[], atoms: RenderAtom[], mids: Vec3[], center: Vec3) {
  const move = (v: Vec3) => sub(v, center);
  for (const atom of atoms) atom.pos = move(atom.pos);
  for (const mid of mids) {
    mid[0] -= center[0];
    mid[1] -= center[1];
    mid[2] -= center[2];
  }
  for (const nuc of nucleotides) {
    nuc.anchor = move(nuc.anchor);
    nuc.label = move(nuc.label);
    nuc.slab.center = move(nuc.slab.center);
  }
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}
export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function len(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}
export function norm(a: Vec3): Vec3 {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export function dist(a: Vec3, b: Vec3): number {
  return len(sub(a, b));
}
export function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return add(a, scale(sub(b, a), t));
}
export function mul(a: Vec3, s: number): Vec3 {
  return scale(a, s);
}
function centroid(points: Vec3[]): Vec3 {
  const s = points.reduce((acc, p) => add(acc, p), [0, 0, 0] as Vec3);
  return scale(s, 1 / Math.max(1, points.length));
}
function avg(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}
function perp(v: Vec3, axis: Vec3): Vec3 {
  return sub(v, scale(axis, dot(v, axis)));
}
function lineDistance(point: Vec3, origin: Vec3, axis: Vec3): number {
  return len(cross(sub(point, origin), norm(axis)));
}
function angleVec(theta: number): Vec3 {
  return [Math.cos(theta), Math.sin(theta), 0];
}
function incline(x: Vec3, z: Vec3, y: Vec3, angle: number) {
  const x2 = norm(add(scale(x, Math.cos(angle)), scale(z, Math.sin(angle))));
  const z2 = norm(sub(scale(z, Math.cos(angle)), scale(x, Math.sin(angle))));
  const y2 = norm(cross(z2, x2));
  return { x: x2, y: y2, z: z2 };
}

export function lookupPoint(molecule: Molecule, id: string): Vec3 | null {
  const atom = molecule.atoms.find((item) => item.id === id);
  if (atom) return atom.pos;
  const nuc = molecule.nucleotides.find((item) => item.id === id);
  return nuc ? nuc.slab.center : null;
}

export function formatLength(angstrom: number): string {
  const nm = angstrom / 10;
  const pm = angstrom * 100;
  return `${angstrom.toFixed(2)} Å · ${nm.toFixed(3)} nm · ${pm.toFixed(0)} pm`;
}
