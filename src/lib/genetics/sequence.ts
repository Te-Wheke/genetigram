import type { Base } from "./types.ts";

const COMP: Record<Base, Base> = { A: "T", T: "A", G: "C", C: "G" };

export function isBase(value: string): value is Base {
  return value === "A" || value === "T" || value === "G" || value === "C";
}

export function parseBases(value: string): Base[] | null {
  const clean = value.toUpperCase().replace(/\s+/g, "");
  const out: Base[] = [];
  for (const char of clean) {
    if (!isBase(char)) return null;
    out.push(char);
  }
  return out;
}

export function complement(seq: string, rna = false): string {
  return seq
    .split("")
    .map((base) => {
      if (!isBase(base)) return "N";
      const pair = COMP[base];
      return rna && pair === "T" ? "U" : pair;
    })
    .join("");
}

/** Reverse complement, written 5′ → 3′ like the input. */
export function reverseComplement(seq: string): string {
  return complement(seq).split("").reverse().join("");
}

export function dnaToRna(seq: string): string {
  return seq.replaceAll("T", "U");
}

const CODON: Record<string, string> = {
  TTT: "F", TTC: "F", TTA: "L", TTG: "L",
  CTT: "L", CTC: "L", CTA: "L", CTG: "L",
  ATT: "I", ATC: "I", ATA: "I", ATG: "M",
  GTT: "V", GTC: "V", GTA: "V", GTG: "V",
  TCT: "S", TCC: "S", TCA: "S", TCG: "S",
  CCT: "P", CCC: "P", CCA: "P", CCG: "P",
  ACT: "T", ACC: "T", ACA: "T", ACG: "T",
  GCT: "A", GCC: "A", GCA: "A", GCG: "A",
  TAT: "Y", TAC: "Y", TAA: "*", TAG: "*",
  CAT: "H", CAC: "H", CAA: "Q", CAG: "Q",
  AAT: "N", AAC: "N", AAA: "K", AAG: "K",
  GAT: "D", GAC: "D", GAA: "E", GAG: "E",
  TGT: "C", TGC: "C", TGA: "*", TGG: "W",
  CGT: "R", CGC: "R", CGA: "R", CGG: "R",
  AGT: "S", AGC: "S", AGA: "R", AGG: "R",
  GGT: "G", GGC: "G", GGA: "G", GGG: "G",
};

export const AA_NAME: Record<string, string> = {
  A: "Ala", R: "Arg", N: "Asn", D: "Asp", C: "Cys", E: "Glu", Q: "Gln",
  G: "Gly", H: "His", I: "Ile", L: "Leu", K: "Lys", M: "Met", F: "Phe",
  P: "Pro", S: "Ser", T: "Thr", W: "Trp", Y: "Tyr", V: "Val", "*": "stop",
};

export type CodonSpan = { index: number; codon: string; aa: string };

export function translate(seq: string, start = 0): { codons: CodonSpan[]; protein: string; complete: boolean } {
  const codons: CodonSpan[] = [];
  let protein = "";
  let complete = false;
  for (let i = start; i + 2 < seq.length; i += 3) {
    const codon = seq.slice(i, i + 3);
    const aa = CODON[codon] ?? "?";
    codons.push({ index: i, codon, aa });
    protein += aa;
    if (aa === "*") {
      complete = true;
      break;
    }
  }
  return { codons, protein, complete };
}

export type Feature = {
  name: string;
  start: number;
  end: number;
  kind: "promoter" | "start" | "codon" | "stop" | "downstream" | "utr";
  note: string;
};

/** Annotations follow the current string. Fixed textbook coordinates are not assumed after an edit. */
export function annotateTeaching(seq: string): { features: Feature[]; orfStart: number | null; note: string } {
  const features: Feature[] = [];
  if (seq.startsWith("TATAAA")) {
    features.push({
      name: "TATA-like motif",
      start: 0,
      end: 6,
      kind: "promoter",
      note: "Illustrative motif only. A working eukaryotic promoter needs more than these six bases.",
    });
  }
  const atg = seq.indexOf("ATG");
  if (atg < 0) {
    return {
      features,
      orfStart: null,
      note: "No ATG start codon in this fragment. Nothing is translated in the teaching model.",
    };
  }
  const { codons, protein, complete } = translate(seq, atg);
  features.push({
    name: "Start codon",
    start: atg,
    end: atg + 3,
    kind: "start",
    note: "ATG in this coding-strand fragment. Real initiation also depends on context, not on ATG alone.",
  });
  for (const codon of codons) {
    if (codon.aa === "*") {
      features.push({
        name: "Stop codon",
        start: codon.index,
        end: codon.index + 3,
        kind: "stop",
        note: "Stops translation in the standard genetic code. It does not encode an amino acid.",
      });
    } else if (codon.index !== atg) {
      features.push({
        name: `${codon.codon} · ${AA_NAME[codon.aa] ?? codon.aa}`,
        start: codon.index,
        end: codon.index + 3,
        kind: "codon",
        note: "Read from the coding strand in this exercise. The mRNA uses U where DNA has T.",
      });
    }
  }
  const translatedEnd = codons.length ? codons[codons.length - 1]!.index + 3 : atg;
  if (translatedEnd < seq.length) {
    features.push({
      name: "Downstream of the teaching ORF",
      start: translatedEnd,
      end: seq.length,
      kind: "downstream",
      note: "Not translated by the simple ORF reader used here.",
    });
  }
  const proteinLabel = protein || "—";
  return {
    features,
    orfStart: atg,
    note: complete
      ? `Teaching translation ${proteinLabel}. This is a hypothetical fragment, not a characterised gene.`
      : `Teaching translation ${proteinLabel} runs off the end of the fragment without a stop.`,
  };
}

export type Consequence =
  | { kind: "unchanged"; text: string }
  | { kind: "silent"; text: string }
  | { kind: "missense"; text: string }
  | { kind: "nonsense"; text: string }
  | { kind: "readthrough"; text: string }
  | { kind: "frameshift"; text: string }
  | { kind: "in-frame-indel"; text: string }
  | { kind: "noncoding"; text: string }
  | { kind: "no-orf"; text: string };

export function classifyEdit(original: string, edited: string, changedAt?: number): Consequence {
  if (original === edited) {
    return { kind: "unchanged", text: "The sequence matches the current reference fragment." };
  }
  const before = annotateTeaching(original);
  const after = annotateTeaching(edited);
  if (before.orfStart === null) {
    return { kind: "no-orf", text: "The reference fragment has no ATG, so a coding consequence is not defined." };
  }
  if (after.orfStart === null) {
    return {
      kind: "no-orf",
      text: "The edit removes every ATG. This teaching model no longer translates a peptide. That is not a clinical prediction.",
    };
  }
  const orf = before.orfStart;
  const beforeTranslation = translate(original, orf);
  const afterTranslation = translate(edited, after.orfStart);
  const translatedEnd = beforeTranslation.codons.length
    ? beforeTranslation.codons[beforeTranslation.codons.length - 1]!.index + 3
    : orf;
  const delta = edited.length - original.length;
  const changed = changedSpan(original, edited, changedAt);

  if (delta !== 0) {
    // A length change is coding only when it intersects the translated ORF.
    // The previous implementation hard-coded this to true, so an insertion
    // in a promoter/UTR was incorrectly called a frameshift.
    const changeStart = changed.originalStart;
    const changeEnd = changed.originalEnd;
    const inCoding = delta > 0
      ? changeStart > orf && changeStart < translatedEnd
      : changeStart < translatedEnd && changeEnd > orf;
    if (!inCoding) {
      return { kind: "noncoding", text: "Length changed outside the translated region of this fragment." };
    }
    if (Math.abs(delta) % 3 !== 0) {
      return {
        kind: "frameshift",
        text: "The length change is not a multiple of three. Codons downstream of the edit are read in a new frame until a stop or the end of the fragment. Effect on a real gene would depend on where this happened.",
      };
    }
    return {
      kind: "in-frame-indel",
      text: `In-frame length change. Teaching peptide ${beforeTranslation.protein} → ${afterTranslation.protein}. Amino acids may be gained or lost without a frameshift.`,
    };
  }

  // If the first ATG has moved, the simple teaching reader is now following a
  // different ORF. Do not compare those two translations as though they were
  // the same gene.
  if (after.orfStart !== orf) {
    return {
      kind: "no-orf",
      text: "The edit changes which ATG this simple reader selects. It cannot compare the same teaching ORF before and after the edit.",
    };
  }

  const proteinBefore = beforeTranslation.protein;
  const proteinAfter = afterTranslation.protein;
  if (proteinBefore === proteinAfter) {
    const pos = firstDiff(original, edited);
    if (pos !== null && (pos < orf || pos >= translatedEnd)) {
      return {
        kind: "noncoding",
        text: "The base change sits outside the codons this reader translates. The app does not predict whether a motif change would alter expression.",
      };
    }
    return {
      kind: "silent",
      text: "The DNA letter changed, but the teaching peptide did not. Several codons encode the same amino acid. Silent does not mean biologically irrelevant.",
    };
  }

  const beforeStop = beforeTranslation.codons.findIndex((codon) => codon.aa === "*");
  const afterStop = afterTranslation.codons.findIndex((codon) => codon.aa === "*");
  if (afterStop >= 0 && (beforeStop < 0 || afterStop < beforeStop)) {
    return {
      kind: "nonsense",
      text: `A codon became a stop. Teaching peptide ${proteinBefore} → ${proteinAfter}. An early stop can truncate a protein; this fragment is not evidence of disease.`,
    };
  }
  if (beforeStop >= 0 && (afterStop < 0 || afterStop > beforeStop)) {
    return {
      kind: "readthrough",
      text: `The teaching stop changed. Peptide ${proteinBefore} → ${proteinAfter}.`,
    };
  }
  return {
    kind: "missense",
    text: `One coding letter changes an amino acid in this fragment: ${proteinBefore} → ${proteinAfter}. The app does not decide whether that change is harmful.`,
  };
}

function changedSpan(original: string, edited: string, changedAt?: number): {
  originalStart: number;
  originalEnd: number;
  editedStart: number;
  editedEnd: number;
} {
  if (changedAt !== undefined && Number.isInteger(changedAt) && changedAt >= 0) {
    const index = Math.min(changedAt, original.length);
    const delta = edited.length - original.length;
    if (delta > 0) {
      return {
        originalStart: index,
        originalEnd: index,
        editedStart: index,
        editedEnd: index + delta,
      };
    }
    if (delta < 0) {
      return {
        originalStart: index,
        originalEnd: Math.min(original.length, index - delta),
        editedStart: index,
        editedEnd: index,
      };
    }
  }
  let prefix = 0;
  while (prefix < original.length && prefix < edited.length && original[prefix] === edited[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < original.length - prefix &&
    suffix < edited.length - prefix &&
    original[original.length - 1 - suffix] === edited[edited.length - 1 - suffix]
  ) {
    suffix++;
  }
  return {
    originalStart: prefix,
    originalEnd: original.length - suffix,
    editedStart: prefix,
    editedEnd: edited.length - suffix,
  };
}

function firstDiff(a: string, b: string): number | null {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
  return a.length === b.length ? null : n;
}

export const BASE_PAIRS: Record<Base, Base> = COMP;

export function hBondCount(base: Base): 2 | 3 {
  return base === "G" || base === "C" ? 3 : 2;
}
