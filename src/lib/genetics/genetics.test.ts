import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildExperimental, buildIdeal } from "./model.ts";
import { parsePdb, sequenceOf, strandResidues } from "./pdb.ts";
import { annotateTeaching, classifyEdit, complement, hBondCount, reverseComplement, translate } from "./sequence.ts";
import { LESSONS, lessonRequirementMet } from "./lessons.ts";

const pdbText = readFileSync(new URL("../../data/1bna.pdb", import.meta.url), "utf8");

test("1BNA is 12 base pairs, 24 residues, not 24 base pairs", () => {
  const pdb = parsePdb(pdbText);
  const a = strandResidues(pdb, "A");
  const b = strandResidues(pdb, "B");
  assert.equal(pdb.id, "1BNA");
  assert.equal(pdb.resolution, 1.9);
  assert.equal(a.length, 12);
  assert.equal(b.length, 12);
  assert.equal(sequenceOf(a), "CGCGAATTCGCG");
  assert.equal(sequenceOf(b), "CGCGAATTCGCG");
  assert.equal(pdb.waters.length, 80);
  const model = buildExperimental(pdb);
  assert.equal(model.facts.basePairs, 12);
  assert.equal(model.facts.residues, 24);
  assert.equal(model.facts.phosphorus, 22);
  assert.equal(model.nucleotides.filter((nuc) => nuc.missingPhosphate).length, 2);
  assert.ok(model.facts.meanRise && model.facts.meanRise > 2.8 && model.facts.meanRise < 4);
  assert.ok(model.facts.meanTwist && model.facts.meanTwist > 28 && model.facts.meanTwist < 45);
  assert.ok(model.facts.meanDiameter && model.facts.meanDiameter > 15 && model.facts.meanDiameter < 26);
  const hbonds = model.bonds.filter((bond) => bond.kind === "hbond");
  assert.ok(hbonds.length >= 28 && hbonds.length <= 32);
  for (let i = 0; i < 12; i++) {
    const left = model.nucleotides.find((nuc) => nuc.strand === "A" && nuc.pairIndex === i)!;
    const right = model.nucleotides.find((nuc) => nuc.strand === "B" && nuc.pairIndex === i)!;
    assert.equal(right.base, complement(left.base));
    assert.equal(model.bonds.filter((bond) => bond.kind === "hbond" && bond.pairIndex === i).length, hBondCount(left.base));
  }
});

test("ideal B-DNA keeps the typed rise and antiparallel ends", () => {
  const model = buildIdeal("B", "ATGCATGCAT");
  const a0 = model.nucleotides.find((nuc) => nuc.strand === "A" && nuc.index === 0)!;
  const a1 = model.nucleotides.find((nuc) => nuc.strand === "A" && nuc.index === 1)!;
  const b0 = model.nucleotides.find((nuc) => nuc.strand === "B" && nuc.index === 0)!;
  assert.ok(Math.abs(a1.anchor[2] - a0.anchor[2] - 3.38) < 1e-6);
  assert.equal(a0.end, "5");
  assert.equal(b0.end, "5");
  assert.notEqual(a0.pairIndex, b0.pairIndex);
  assert.equal(model.sequenceB, reverseComplement(model.sequenceA));
  assert.equal(model.facts.evidence, "parameterised");
  assert.equal(model.facts.handedness, "right");
});

test("Z-DNA parameters are left-handed and distinct from the crystal", () => {
  const model = buildIdeal("Z", "CGCGCGCGCGCG");
  assert.equal(model.facts.handedness, "left");
  assert.equal(model.evidence, "parameterised");
  assert.ok(model.atoms.every((atom) => atom.schematic));
});

test("teaching ORF and a silent versus nonsense edit", () => {
  const seq = "TATAAAATGAAACCGTTTTAGCGT";
  const ann = annotateTeaching(seq);
  assert.equal(ann.orfStart, 6);
  assert.equal(translate(seq, 6).protein, "MKPF*");
  const silent = `${seq.slice(0, 11)}G${seq.slice(12)}`;
  assert.equal(classifyEdit(seq, silent).kind, "silent");
  const nonsense = `${seq.slice(0, 9)}T${seq.slice(10)}`;
  assert.equal(classifyEdit(seq, nonsense).kind, "nonsense");
  assert.equal(classifyEdit("ATGAAACCC", "ATGTAACCC").kind, "nonsense");
  assert.equal(classifyEdit("ATGTAA", "ATGCAA").kind, "readthrough");
  const frameshift = `${seq.slice(0, 9)}A${seq.slice(9)}`;
  assert.equal(classifyEdit(seq, frameshift).kind, "frameshift");
  const promoterInsertion = `${seq.slice(0, 3)}A${seq.slice(3)}`;
  assert.equal(classifyEdit(seq, promoterInsertion, 3).kind, "noncoding");
  const startBoundaryInsertion = `${seq.slice(0, 6)}A${seq.slice(6)}`;
  assert.equal(classifyEdit(seq, startBoundaryInsertion, 6).kind, "noncoding");
  const downstreamDeletion = seq.slice(0, -1);
  assert.equal(classifyEdit(seq, downstreamDeletion).kind, "noncoding");
  const inFrameDeletion = `${seq.slice(0, 12)}${seq.slice(15)}`;
  assert.equal(classifyEdit(seq, inFrameDeletion).kind, "in-frame-indel");
});


test("eight guided lessons have staged interactions and distinct action gates", () => {
  assert.equal(LESSONS.length, 8);
  assert.ok(LESSONS.every((lesson) => lesson.steps.length >= 3));
  const context = {
    assembly: { active: true, base: "A" as const, sugarAttached: false, phosphateAttached: false },
    separation: 0,
    teachingSeq: "ATGAAACCC",
    lessonBaseline: "ATGAAACCC",
  };
  assert.equal(lessonRequirementMet("base-attached", context), false);
  assert.equal(lessonRequirementMet("base-attached", { ...context, assembly: { ...context.assembly, sugarAttached: true } }), true);
  assert.equal(lessonRequirementMet("phosphate-attached", { ...context, assembly: { ...context.assembly, sugarAttached: true } }), false);
  assert.equal(lessonRequirementMet("strands-separated", { ...context, separation: 0.4 }), true);
  assert.equal(lessonRequirementMet("sequence-edited", { ...context, teachingSeq: "ATGAAACCA" }), true);
});
