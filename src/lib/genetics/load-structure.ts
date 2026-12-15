import pdbText from "@/data/1bna.pdb?raw";
import { setCachedStructure } from "./model";
import { parsePdb } from "./pdb";

let loaded = false;

export function loadBundledStructure() {
  if (loaded) return;
  setCachedStructure(parsePdb(pdbText));
  loaded = true;
}

export const PDB_1BNA_TEXT = pdbText;
