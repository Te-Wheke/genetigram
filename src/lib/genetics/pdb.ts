import type { Base } from "./types.ts";

export type PdbAtom = {
  name: string;
  element: string;
  x: number;
  y: number;
  z: number;
};

export type PdbResidue = {
  chain: string;
  resSeq: number;
  resName: string;
  base: Base;
  atoms: Record<string, PdbAtom>;
};

export type PdbWater = { x: number; y: number; z: number };

export type PdbStructure = {
  id: string;
  title: string;
  method: string;
  resolution: number | null;
  residues: PdbResidue[];
  waters: PdbWater[];
};

const BASE_BY_RES: Record<string, Base> = {
  A: "A", DA: "A", ADE: "A",
  T: "T", DT: "T", THY: "T",
  G: "G", DG: "G", GUA: "G",
  C: "C", DC: "C", CYT: "C",
};

export function parsePdb(text: string): PdbStructure {
  let id = "unknown";
  let title = "";
  let method = "";
  let resolution: number | null = null;
  const residues: PdbResidue[] = [];
  const index = new Map<string, PdbResidue>();
  const waters: PdbWater[] = [];

  for (const line of text.split(/\r?\n/)) {
    const rec = line.slice(0, 6).trim();
    if (rec === "HEADER") {
      id = line.slice(62, 66).trim() || id;
    } else if (rec === "TITLE") {
      title = `${title} ${line.slice(10).trim()}`.trim();
    } else if (rec === "EXPDTA") {
      method = line.slice(10).trim();
    } else if (line.startsWith("REMARK   2 RESOLUTION.")) {
      const match = line.match(/([0-9]+(?:\.[0-9]+)?)\s+ANGSTROM/i);
      if (match) resolution = Number(match[1]);
    } else if (rec === "ATOM" || rec === "HETATM") {
      const alt = line[16] ?? " ";
      if (alt !== " " && alt !== "A") continue;
      const name = line.slice(12, 16).trim();
      const resName = line.slice(17, 20).trim();
      const chain = (line[21] ?? " ").trim() || "?";
      const resSeq = Number(line.slice(22, 26));
      const x = Number(line.slice(30, 38));
      const y = Number(line.slice(38, 46));
      const z = Number(line.slice(46, 54));
      const element = (line.slice(76, 78).trim() || elementFromName(name)).toUpperCase();
      if (resName === "HOH" || name === "O" && resName === "HOH") {
        waters.push({ x, y, z });
        continue;
      }
      if (rec === "HETATM") continue;
      const base = BASE_BY_RES[resName];
      if (!base || Number.isNaN(resSeq)) continue;
      const key = `${chain}:${resSeq}:${resName}`;
      let residue = index.get(key);
      if (!residue) {
        residue = { chain, resSeq, resName, base, atoms: {} };
        index.set(key, residue);
        residues.push(residue);
      }
      residue.atoms[name] = { name, element, x, y, z };
    }
  }

  return { id, title: title.replace(/\s+/g, " "), method, resolution, residues, waters };
}

function elementFromName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (letters.startsWith("OP") || letters === "P") return "P";
  if (letters.startsWith("N")) return "N";
  if (letters.startsWith("O")) return "O";
  if (letters.startsWith("C")) return "C";
  return letters.slice(0, 1) || "C";
}

export function strandResidues(structure: PdbStructure, chain: string): PdbResidue[] {
  return structure.residues
    .filter((residue) => residue.chain === chain)
    .slice()
    .sort((a, b) => a.resSeq - b.resSeq);
}

export function sequenceOf(residues: PdbResidue[]): string {
  return residues.map((residue) => residue.base).join("");
}
