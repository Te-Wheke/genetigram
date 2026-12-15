import type { Molecule } from "./model";
import { AA_NAME, annotateTeaching, hBondCount } from "./sequence";
import type { CellKind, Evidence, FormId, Scale } from "./types";

export type Topic = {
  id: string;
  kicker: string;
  title: string;
  summary: string;
  what: string;
  how: string;
  why: string;
  who: string;
  where: string;
  when: string;
  evidence: Evidence;
  limitations: string[];
};

const SCALE: Record<string, Topic> = {
  organism: {
    id: "organism",
    kicker: "Scale · schematic",
    title: "Representative animal",
    summary: "A size marker for a vertebrate body, not an anatomical model and not drawn to scale with the cell inside it.",
    what: "An organism is a living individual. Animals, plants, fungi and many other eukaryotes keep most of their DNA in cell nuclei. Bacteria and archaea do not.",
    how: "This view is a single volume standing in for a body. It does not contain organs, tissues or a real cell census.",
    why: "DNA only makes sense in a body that builds, maintains and reproduces itself. The molecule is not free-floating in empty space.",
    who: "Every nucleated cell in this representative animal carries a genome. Mitochondria inside those cells carry a separate, much smaller DNA.",
    where: "The next honest step is tissue, then a cell. The dot is not located in a real organ.",
    when: "DNA is present throughout life. Different cells use different parts of it as development and physiology change.",
    evidence: "schematic",
    limitations: ["Not to scale with cells.", "Not a species-specific anatomy.", "Does not show plants, fungi or microbes."],
  },
  tissue: {
    id: "tissue",
    kicker: "Scale · schematic",
    title: "Tissue",
    summary: "A tissue is a group of cells with a shared organisation. This cluster is a diagram of that idea.",
    what: "Cells in a tissue share a job — lining, muscle, blood, nerve — but they do not all express the same genes.",
    how: "The spheres are identical on purpose. Real tissues have more than one cell type and an extracellular matrix between them.",
    why: "Genetic information is read differently in different tissues. The DNA sequence is not the whole of that difference.",
    who: "Neighbouring cells exchange signals. Those signals can change which genes are transcribed.",
    where: "In this path the tissue sits between the organism and a single cell.",
    when: "Tissues are built and repaired over a lifetime. DNA replication is not happening in every cell at once.",
    evidence: "schematic",
    limitations: ["Uniform spheres are not histology.", "No extracellular matrix is shown."],
  },
  cell: {
    id: "cell",
    kicker: "Scale · schematic",
    title: "Eukaryotic cell",
    summary: "A representative animal cell. The nucleus is membrane-bound. Mitochondria, with their own DNA, sit in the cytoplasm.",
    what: "A eukaryotic cell keeps its main genome inside a nucleus. That is not true of bacteria or archaea.",
    how: "The outer sphere is a plasma membrane. The inner sphere is the nucleus. Capsules stand for mitochondria. None of these are to molecular scale.",
    why: "Compartments decide which molecules can reach the DNA and where gene products go.",
    who: "Nuclear pores, histones, polymerases and transcription factors are part of this story and are not drawn here at atomic detail.",
    where: "Nuclear DNA is the path down into chromosomes. Mitochondrial DNA is a separate circular molecule inside mitochondria.",
    when: "A cell copies nuclear DNA before it divides. Transcription happens in the nucleus; translation of most proteins happens in the cytosol.",
    evidence: "schematic",
    limitations: ["Diameters of animal cells are often roughly 10–30 µm. This drawing is not that measurement.", "Organelles besides the nucleus and mitochondria are omitted."],
  },
  "cell-pro": {
    id: "cell-pro",
    kicker: "Scale · schematic",
    title: "Bacterial cell",
    summary: "A representative bacterium. Its chromosome occupies a nucleoid. There is no membrane-bound nucleus.",
    what: "Prokaryotic cells, including bacteria, do not package their main chromosome inside a eukaryotic nucleus.",
    how: "The rod is the cell. The tangle is the nucleoid. A small ring stands for a plasmid, which many bacteria carry and many do not.",
    why: "Gene organisation, replication and transcription differ between bacteria and animals. A nucleus-only story is incomplete.",
    who: "Bacterial chromosomes are circular in many well-studied species and associate with nucleoid proteins, not eukaryotic histone octamers.",
    where: "The nucleoid is in the cytoplasm. There is no nuclear envelope in this comparison.",
    when: "Transcription and translation can occur in the same compartment and can overlap in time. That coupling is not the eukaryotic pattern.",
    evidence: "schematic",
    limitations: ["Not every prokaryote is a rod and not every chromosome is circular.", "Archaea are not shown. Some archaea use histone-like proteins."],
  },
  nucleus: {
    id: "nucleus",
    kicker: "Scale · schematic",
    title: "Nucleus",
    summary: "The compartment that holds the chromosomal genome in this animal cell.",
    what: "A nucleus is a double-membrane compartment. Chromosomal DNA lives here as chromatin, not as a naked helix.",
    how: "The drawing enlarges the nucleus and puts chromosome-like bodies inside it. Pore complexes and the lamina are omitted.",
    why: "Separating transcription from cytosolic translation is a defining eukaryotic arrangement.",
    who: "Polymerases, spliceosomes, histones and regulatory proteins work on the DNA here.",
    where: "Inside the cell, outside the mitochondria. Mitochondrial DNA is not in this compartment.",
    when: "The envelope breaks down during open mitosis in many animals. It is present during interphase, which is the state drawn here.",
    evidence: "schematic",
    limitations: ["Chromosome territories are simplified blobs.", "The drawing is an interphase cartoon, not a mitotic cell."],
  },
  nucleoid: {
    id: "nucleoid",
    kicker: "Scale · schematic",
    title: "Nucleoid",
    summary: "The region of a bacterial cell occupied by the chromosome. It is not a nucleus.",
    what: "A nucleoid is DNA plus associated proteins in the cytoplasm, without a surrounding membrane.",
    how: "The curve is a tangled circular chromosome drawn as a line, not as atomic coordinates.",
    why: "Compaction still matters. The nucleoid is organised and supercoiled, but it is not eukaryotic chromatin.",
    who: "Nucleoid-associated proteins and topoisomerases act here. Eukaryotic histone octamers do not.",
    where: "In the bacterial cytoplasm.",
    when: "Replication and transcription both use this chromosome. The drawing does not animate either.",
    evidence: "schematic",
    limitations: ["Supercoiling is described in the topology view, not calculated here."],
  },
  chromosome: {
    id: "chromosome",
    kicker: "Scale · schematic",
    title: "Chromosome",
    summary: "A duplicated chromosome drawn in the familiar X shape. That shape is a mitotic chromatid pair, not the everyday interphase form.",
    what: "A chromosome is one DNA molecule, with proteins, in a cell. The X appears after replication, when two sister chromatids are still joined.",
    how: "Two tubes meet at a centromere. Tips mark telomeres. Arms are smooth because this is not a banding map or a sequence.",
    why: "Chromosomes are how a eukaryotic genome is partitioned when a cell divides.",
    who: "Centromeres attach to the spindle. Telomeres protect ends. Neither is a gene in the everyday sense.",
    where: "In the nucleus of this animal cell. Bacterial chromosomes are not X-shaped.",
    when: "The X form is brief, around mitosis. For most of the cell cycle the chromosome is a decondensed chromatin fibre.",
    evidence: "schematic",
    limitations: ["No band pattern, no gene map, no measured length.", "One chromosome stands in for a whole karyotype."],
  },
  chromatin: {
    id: "chromatin",
    kicker: "Scale · schematic",
    title: "Chromatin",
    summary: "DNA with histone proteins. In cells it is irregular and dynamic. A neat 30-nm fibre is a historical textbook model, not a universal structure inside living cells.",
    what: "Chromatin is the material of chromosomes: DNA plus histones and other proteins.",
    how: "Beads are nucleosomes on a string of linker DNA. Spacing in the drawing is deliberately uneven. A separate toggle can show the old regular solenoid as a labelled historical drawing.",
    why: "Packaging changes which sequences are easy for polymerases and transcription factors to reach.",
    who: "Nucleosomes, linker histone H1, remodellers and transcription factors. They are named here, not simulated.",
    where: "In the eukaryotic nucleus, along each chromosome.",
    when: "Chromatin is remodelled as genes turn on and off. It condenses further as a cell enters mitosis.",
    evidence: "schematic",
    limitations: [
      "Euchromatin and heterochromatin are tendencies, not two uniform substances.",
      "The 30-nm fibre is not shown as the in-cell default.",
    ],
  },
  nucleosome: {
    id: "nucleosome",
    kicker: "Scale · schematic",
    title: "Nucleosome",
    summary: "A reference nucleosome has about 147 base pairs of DNA wrapped in about 1.7 turns around a histone octamer. That is a structural reference, not a claim that every nucleosome has the same sequence.",
    what: "The octamer contains two copies each of histones H2A, H2B, H3 and H4. Linker histone H1 is not part of that core.",
    how: "The tube is DNA. The cluster is the octamer. Neither uses deposited atomic coordinates in this view.",
    why: "Wrapping organises DNA and influences access. Chemical marks on histone tails are part of regulation and are not drawn atom by atom.",
    who: "Histones, the wrapped DNA, and proteins that slide, eject or chemically modify nucleosomes.",
    where: "Repeated along eukaryotic chromosomal DNA, with linker DNA between cores.",
    when: "Nucleosomes are present most of the time and are moved when replication or transcription needs a clearer template.",
    evidence: "schematic",
    limitations: ["About 147 bp is the common core-particle reference, not a universal sequence.", "No histone-tail coordinates."],
  },
  mitochondrion: {
    id: "mitochondrion",
    kicker: "Scale · schematic",
    title: "Mitochondrion",
    summary: "An organelle with its own small genome. Animal mitochondrial DNA is typically a circular molecule, separate from the nuclear chromosomes.",
    what: "Mitochondria produce much of a cell's ATP and carry DNA inherited, in many animals, through the egg.",
    how: "The capsule is the organelle. The ring is a stand-in for circular mtDNA, not a genome browser.",
    why: "A cell's genetic system is not only the nucleus. Mitochondrial genes encode a handful of proteins and RNAs; most mitochondrial proteins are encoded in the nucleus.",
    who: "Mitochondrial ribosomes and polymerases are distinct from the cytosolic and nuclear ones.",
    where: "In the cytoplasm, including in cells that also have a nucleus.",
    when: "Mitochondria can be replicated on a different schedule from the cell cycle.",
    evidence: "schematic",
    limitations: ["Genome size and shape differ among eukaryotes.", "Chloroplast DNA is not in this animal cell."],
  },
  topology: {
    id: "topology",
    kicker: "Topology · schematic",
    title: "Linear, relaxed, supercoiled",
    summary: "Three diagrams of DNA topology. None is a mechanics simulation and none reports a linking number.",
    what: "Linear DNA has ends. Circular DNA has none. Supercoiling is the coiling of the molecule's axis, distinct from the twist of the double helix itself.",
    how: "A short rod, a ring and a writhed curve. They are cartoons placed side by side, not three states computed from one coordinate set.",
    why: "Supercoiling changes tension and influences replication, transcription and the likelihood of forms such as Z-DNA.",
    who: "Topoisomerases cut one or both strands, allow rotation, and reseal. Gyrase in bacteria can introduce negative supercoils. They are not shown as structures.",
    where: "Bacterial chromosomes and plasmids are often circular. Eukaryotic chromosomes are linear, with local supercoiling as transcription and replication proceed.",
    when: "Unwinding at a fork or a transcription bubble forces compensatory supercoils if the ends cannot rotate.",
    evidence: "schematic",
    limitations: ["No linking number, twist or writhe is calculated.", "The curve is not an energy-minimised plectoneme."],
  },
  helix: {
    id: "helix",
    kicker: "Molecule",
    title: "DNA double helix",
    summary: "Two antiparallel strands. The sequence of bases is the stored information; the helix is the physical object that carries it.",
    what: "Each strand is a sugar-phosphate backbone with bases attached. A pairs with T, G with C. The strands run in opposite 5′ to 3′ directions.",
    how: "The backbone is covalent: phosphodiester links. The base pairs are hydrogen-bonded and stacked. Those are different kinds of interaction.",
    why: "The double strand stores information, supports repair, and gives each strand a template for the other.",
    who: "Polymerases, helicases, nucleosomes and transcription factors are partners. They are processes and proteins, not parts of the naked helix.",
    where: "In chromosomes, mitochondria or a bacterial nucleoid, depending on the cell you came from.",
    when: "The helix spends most of its time paired. It is opened locally during replication, transcription and some repair.",
    evidence: "established",
    limitations: ["A helix on screen is a model of a fragment, not a chromosome-length molecule."],
  },
};

export function scaleTopic(scale: Scale, cellKind: CellKind): Topic {
  if (scale === "cell" && cellKind === "prokaryote") return SCALE["cell-pro"]!;
  if (scale === "nucleoid") return SCALE.nucleoid!;
  return SCALE[scale] ?? SCALE.helix!;
}

export function topicForSelection(id: string | null, molecule: Molecule | null, cellKind: CellKind, scale: Scale): Topic {
  if (!id) return scaleTopic(scale, cellKind);
  if (SCALE[id]) return SCALE[id]!;
  if (id === "histone") {
    return {
      id,
      kicker: "Protein · schematic",
      title: "Histone octamer",
      summary: "Two each of H2A, H2B, H3 and H4. This cluster is a diagram, not a crystal structure of the histones.",
      what: "Histones are small, positively charged proteins that DNA wraps around in eukaryotes.",
      how: "Eight chains form the core. DNA contacts them over about 1.7 turns in the reference nucleosome.",
      why: "They compact DNA and carry chemical modifications that influence access.",
      who: "The DNA wrapped on the core, linker histone H1, and chromatin-remodelling complexes.",
      where: "On eukaryotic chromosomal DNA. Not on the bacterial nucleoid in this comparison.",
      when: "During interphase and, in a more compact form, as chromosomes condense.",
      evidence: "schematic",
      limitations: ["No atomic histone coordinates are loaded.", "Histone variants and modifications are named, not mapped."],
    };
  }
  if (id === "phosphate" || id === "sugar" || id === "base") {
    const topics: Record<"phosphate" | "sugar" | "base", Topic> = {
      phosphate: {
        id,
        kicker: "Nucleotide component · established chemistry",
        title: "Phosphate group",
        summary: "A phosphate-containing group forms part of the negatively charged sugar–phosphate backbone.",
        what: "A phosphate group contains phosphorus bonded to oxygen atoms. In DNA it links the 3′ oxygen of one sugar to the 5′ position of the next nucleotide.",
        how: "Phosphodiester bonds connect nucleotides into a strand. The phosphate groups contribute negative charge under ordinary cellular conditions.",
        why: "The backbone provides a stable, directional framework while the bases carry sequence information.",
        who: "DNA polymerases form phosphodiester bonds during synthesis; nucleases and repair enzymes can cleave DNA backbones.",
        where: "Along the outside of each DNA strand, alternating with deoxyribose sugars.",
        when: "It is part of the strand throughout DNA maintenance, replication, transcription and repair.",
        evidence: "established",
        limitations: ["The assembly workbench uses a schematic shape, not a quantum-chemical model."],
      },
      sugar: {
        id,
        kicker: "Nucleotide component · established chemistry",
        title: "Deoxyribose sugar",
        summary: "A five-carbon sugar connects the phosphate backbone to a nitrogenous base.",
        what: "Deoxyribose is the pentose sugar in DNA. It lacks the 2′ hydroxyl group found in ribose.",
        how: "The base attaches at the 1′ carbon. The 5′ and 3′ positions help define the direction of a DNA strand.",
        why: "The sugar chemistry contributes to DNA's structure and relative chemical stability compared with RNA.",
        who: "DNA polymerases and other nucleic-acid enzymes recognise the sugar-phosphate backbone as they act on DNA.",
        where: "Between phosphate groups along the backbone, with a base attached to each sugar.",
        when: "Every DNA nucleotide contains deoxyribose; RNA nucleotides contain ribose instead.",
        evidence: "established",
        limitations: ["The workbench represents the sugar as a simplified volume, not a full ring conformation."],
      },
      base: {
        id,
        kicker: "Nucleotide component · established chemistry",
        title: "Nitrogenous base",
        summary: "The base is the variable part of a DNA nucleotide and contributes to sequence information.",
        what: "DNA uses adenine, thymine, guanine and cytosine. Adenine and guanine are purines; thymine and cytosine are pyrimidines.",
        how: "Complementary base pairing favours A with T and G with C. Base stacking also contributes to duplex stability.",
        why: "The order of bases stores genetic information that can be copied and read by cellular machinery.",
        who: "DNA polymerases, transcription factors and other DNA-binding proteins interact with bases and the grooves of the helix.",
        where: "Attached to deoxyribose and oriented toward the interior of the double helix.",
        when: "Base identities are copied during replication and read during transcription; damage or chemical change can affect interpretation.",
        evidence: "established",
        limitations: ["The assembly workbench uses a flat placeholder; it is not an atomically detailed base structure."],
      },
    };
    return topics[id];
  }
  if (id === "water") {
    return {
      id,
      kicker: "Solvent · coordinate record",
      title: "Water molecule",
      summary: "Water molecules in the 1BNA coordinate file are part of the deposited crystal model, not a complete solvent simulation.",
      what: "Water is the solvent in which cellular DNA normally exists. Water participates in hydration networks around DNA and its grooves.",
      how: "Polar water molecules interact with charged phosphate groups and polar sites on bases and sugars. Ordered waters can be resolved in some crystal structures.",
      why: "Hydration influences DNA structure, stability and interactions with ions and proteins.",
      who: "Water, counterions and DNA-associated proteins form a shared molecular environment.",
      where: "The selectable points represent water oxygen coordinates included in the 1BNA deposited model.",
      when: "Hydration is dynamic in solution. A static crystal coordinate set captures only an observed model of part of that environment.",
      evidence: "experimentally-observed",
      limitations: ["The 80 waters in this file are not a complete solvent box or a full hydration shell in living cells."],
    };
  }
  if (id === "mrna" || id === "ribosome") {
    const mrna = id === "mrna";
    return {
      id,
      kicker: "Gene expression · schematic",
      title: mrna ? "Messenger RNA" : "Ribosome",
      summary: mrna
        ? "The RNA strand is a teaching illustration of a transcript, not an experimental RNA coordinate set."
        : "The ribosome is drawn as a simple two-part symbol to locate translation, not as a molecular structure.",
      what: mrna
        ? "Messenger RNA carries a transcribed copy of genetic information from DNA to a ribosome in organisms that use this pathway."
        : "A ribosome is a ribonucleoprotein complex that reads mRNA and helps catalyse peptide-bond formation.",
      how: mrna
        ? "RNA polymerase makes RNA from a DNA template. In eukaryotes, a primary transcript is processed before export for translation."
        : "The ribosome reads codons in mRNA; transfer RNAs bring amino acids that are joined into a polypeptide.",
      why: mrna ? "RNA separates the act of reading DNA from the production of protein." : "Ribosomes translate nucleotide sequence into an amino-acid sequence.",
      who: mrna ? "RNA polymerases and RNA-processing machinery produce and modify transcripts." : "Ribosomal RNA, ribosomal proteins, mRNA, tRNAs and translation factors work together.",
      where: mrna ? "The teaching view places the transcript beside DNA; real eukaryotic mRNA is processed in the nucleus and translated in the cytoplasm." : "In the cytosol or associated with the endoplasmic reticulum in eukaryotic cells; bacterial ribosomes operate in the cytoplasm.",
      when: mrna ? "Transcription and RNA processing precede translation in eukaryotes; bacterial transcription and translation can be coupled." : "Translation proceeds as the ribosome reads an mRNA in codons.",
      evidence: "schematic",
      limitations: ["No RNA or ribosome coordinates are loaded; this is an explanatory symbol, not a simulation."],
    };
  }
  if (id === "strand:A" || id === "strand:B") {
    const strand = id.endsWith("A") ? "A" : "B";
    return {
      id,
      kicker: "DNA strand · structural feature",
      title: `Strand ${strand}`,
      summary: "One polynucleotide chain of the antiparallel DNA duplex.",
      what: "A DNA strand is a chain of deoxyribonucleotides joined by phosphodiester bonds.",
      how: "Each strand has chemical polarity, with a 5′ end and a 3′ end. Complementary bases pair with the other strand.",
      why: "Either strand can serve as a template during replication; one strand is used as the template for a given transcription event.",
      who: "Polymerases, helicases, nucleases and DNA-binding proteins interact with strands or their exposed bases.",
      where: `This is strand ${strand} in the current coordinate or parameterised model.`,
      when: "Strand separation is local during replication, transcription and several repair pathways.",
      evidence: molecule?.form === "experimental" ? "experimentally-observed" : "parameterised",
      limitations: ["The strand label is a model identifier, not a universal biological name."],
    };
  }
  if (id.startsWith("ghost:")) {
    const kind = id.split(":")[1] ?? "new component";
    return {
      id,
      kicker: "Process marker · schematic",
      title: kind === "rna" ? "New RNA segment" : kind === "primer" ? "Primer marker" : "New DNA segment",
      summary: "A coloured marker used to explain a process stage on the teaching helix.",
      what: kind === "rna" ? "An RNA segment is shown as a separate product of transcription." : kind === "primer" ? "A primer provides a free 3′ end from which DNA polymerase can extend a new strand." : "A new DNA segment represents synthesis on a template strand.",
      how: "The renderer places a simple marker near the corresponding base-pair position. It does not model enzyme action or chemical bonds.",
      why: "The marker makes the direction and sequence of a process easier to examine without implying a molecular simulation.",
      who: "RNA polymerase produces RNA; primase and DNA polymerases participate in replication; ligase joins DNA fragments.",
      where: "At the selected index in the parameterised teaching fragment.",
      when: "Only during the corresponding selected process step.",
      evidence: "schematic",
      limitations: ["Markers are not experimentally measured molecular coordinates."],
    };
  }
  if (id.startsWith("nt:") || id.startsWith("atom:") || id.startsWith("part:")) {
    return nucleotideTopic(id, molecule);
  }
  if (id.startsWith("compare:")) {
    const form = id.split(":")[1] ?? "B";
    return {
      id,
      kicker: "Comparison · parameterised",
      title: `${form}-DNA in the comparison`,
      summary: "One of three generated helices. Open it on its own to inspect sequence and measurements.",
      what: "A-DNA, B-DNA and Z-DNA are families of helix geometry, not drawing styles.",
      how: "Each helix uses the parameter set documented in the structure panel.",
      why: "Seeing them together stops the B-form silhouette from being mistaken for the only DNA.",
      who: "Water, ions and proteins shift the balance among forms. This view does not include those partners.",
      where: "B-DNA is the usual form in watery cells. A-DNA is a drier or RNA-like geometry. Z-DNA is a left-handed form seen with particular sequences and negative supercoiling.",
      when: "A given sequence can adopt more than one form if the conditions change. The app does not compute that transition.",
      evidence: "parameterised",
      limitations: ["The three models are not fitted to one experiment."],
    };
  }
  return scaleTopic(scale, cellKind);
}

function nucleotideTopic(id: string, molecule: Molecule | null): Topic {
  const nucId = id.startsWith("atom:") ? id.split(":").slice(1, 4).join(":") : id.startsWith("nt:") ? id.split(":").slice(0, 3).join(":") : id;
  const nuc = molecule?.nucleotides.find((item) => item.id === nucId);
  const atomName = id.startsWith("atom:") ? id.split(":").slice(4).join(":") : null;
  const base = nuc?.base ?? "A";
  const pair = base === "A" ? "T" : base === "T" ? "A" : base === "G" ? "C" : "G";
  const bonds = hBondCount(base);
  const where = nuc
    ? molecule?.form === "experimental"
      ? `Strand ${nuc.strand}, ${nuc.index + 1} from the 5′ end${nuc.resSeq ? ` (PDB residue ${nuc.resSeq})` : ""}.`
      : `Strand ${nuc.strand}, position ${nuc.index + 1} of the parameterised fragment.`
    : "In the current helix.";
  const title = atomName ? `${atomName} in ${baseName(base)}` : `${baseName(base)} nucleotide`;
  return {
    id: nucId,
    kicker: molecule?.form === "experimental" ? "1BNA coordinate" : "Parameterised nucleotide",
    title,
    summary: atomName
      ? `${atomName} is one atom in this nucleotide. Selecting it does not change the chemistry.`
      : `${baseName(base)} pairs with ${baseName(pair)} using ${bonds} hydrogen-bond indicators in the Watson–Crick pattern.`,
    what: `A DNA nucleotide is a phosphate, a deoxyribose sugar and the base ${baseName(base)}. A nucleoside is the sugar and base without the phosphate.`,
    how: "The base is attached to carbon 1′ of the sugar. The phosphate is on the 5′ side in a chain. The next nucleotide connects through the 3′ oxygen.",
    why: "The base carries the letter of the sequence. The backbone holds the chain together regardless of which letter is attached.",
    who: `${baseName(base)} is a ${base === "A" || base === "G" ? "purine" : "pyrimidine"}. Its partner in DNA is ${baseName(pair)}. Proteins that read DNA recognise the edges of these pairs in the grooves.`,
    where,
    when: "The nucleotide is part of the strand during replication, repair and ordinary cellular life. It is not consumed like a fuel.",
    evidence: molecule?.form === "experimental" ? "experimentally-observed" : "parameterised",
    limitations: [
      nuc?.missingPhosphate
        ? "This 5′ residue has no phosphorus atom in the 1BNA file."
        : "Hydrogen-bond count is the Watson–Crick pattern, not a measurement of duplex stability.",
      molecule?.form === "experimental"
        ? "Atom positions come from the crystal model. Display size is not van der Waals size unless space-fill is on."
        : "Positions are generated. Placeholder spheres are not a chemical refinement.",
    ],
  };
}

export function baseName(base: string): string {
  if (base === "A") return "adenine";
  if (base === "T") return "thymine";
  if (base === "G") return "guanine";
  if (base === "C") return "cytosine";
  if (base === "U") return "uracil";
  return base;
}

export function formBlurb(form: FormId): string {
  if (form === "experimental") return "Experimental coordinates from PDB 1BNA. 12 base pairs, 24 residues, X-ray at 1.90 Å.";
  if (form === "compare") return "Three parameterised helices side by side. None of them is 1BNA.";
  if (form === "B") return "Parameterised B-DNA. Right-handed. Not the 1BNA crystal and not a universal set of constants.";
  if (form === "A") return "Parameterised A-DNA. Right-handed, shorter and wider. Favoured by low water activity, not the usual cellular form.";
  return "Parameterised Z-DNA. Left-handed zigzag sketch. Prefers alternating sequences and negative supercoiling.";
}

export function environmentCopy(input: { temp: number; pH: number; salt: number; water: number; crowding: number; cellKind: CellKind }): string[] {
  const lines = [
    "These sliders do not recalculate the molecule. They only change the explanation.",
    input.cellKind === "eukaryote"
      ? "This path is an animal cell: nuclear chromosomes, chromatin, and a separate mitochondrial genome."
      : "This path is a bacterium: a nucleoid rather than a nucleus, and no eukaryotic histone octamer.",
  ];
  if (input.temp >= 85) {
    lines.push("Many DNA duplexes melt in vitro as the temperature climbs toward the boiling point of water. The melting temperature depends on length, sequence and salt. This model has not been melted.");
  } else if (input.temp <= 10) {
    lines.push("Cooler conditions slow chemistry. They do not, by themselves, switch this view into another helix family.");
  } else {
    lines.push("Physiological temperature for a mammal is near 37 °C. The geometry on screen is not a molecular-dynamics frame at that temperature.");
  }
  if (input.pH < 5 || input.pH > 9) {
    lines.push("Extreme pH can protonate bases and destabilise pairing. The coordinates are unchanged.");
  } else {
    lines.push("Near neutral pH, base pairing is the familiar Watson–Crick pattern. pH here is a label, not a titration.");
  }
  if (input.salt < 20) {
    lines.push("Very low ionic strength weakens shielding of the phosphate charges. Duplexes are less stable. No energy was computed.");
  } else {
    lines.push("Sodium and magnesium ions shield the negative phosphates. Magnesium in particular is a common partner of nucleic acids. Ions are not placed as atoms unless they exist in a loaded structure — 1BNA as used here shows waters, not a full ion atmosphere.");
  }
  if (input.water < 35) {
    lines.push("Lower water activity is one condition associated with A-DNA. You can open the A-DNA model to compare. That is a different parameter set, not a transformation of 1BNA.");
  } else {
    lines.push("In water, B-DNA is the usual double helix. 1BNA is a hydrated crystal; its spine of hydration is famous, and the file's water molecules can be toggled without pretending they are a complete solvent box.");
  }
  if (input.crowding < 30) {
    lines.push("The marker represents a relatively dilute molecular environment. Real cells are crowded with macromolecules, ions and metabolites; this app does not simulate diffusion or binding.");
  } else if (input.crowding > 70) {
    lines.push("A crowded molecular environment changes excluded-volume effects and molecular encounters. This marker is qualitative; it does not calculate a crowding pressure or predict a DNA conformation.");
  } else {
    lines.push("This is a qualitative crowding marker. Cellular macromolecules occupy volume and can influence DNA accessibility and molecular interactions, but no crowding physics is calculated here.");
  }
  return lines;
}

export function teachingNote(seq: string): string {
  return annotateTeaching(seq).note;
}

export function aaLine(protein: string): string {
  return protein
    .split("")
    .map((aa) => (aa === "*" ? "stop" : `${aa} ${AA_NAME[aa] ?? ""}`.trim()))
    .join(" – ");
}
