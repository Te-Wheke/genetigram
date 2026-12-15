import type { CellKind, DamageId, FormId, PathwayId, ProcessId, Representation, Scale } from "./types";
import type { AssemblyState } from "./types";

export type LessonPatch = {
  scale?: Scale;
  form?: FormId;
  representation?: Representation;
  cellKind?: CellKind;
  panel?: "explore" | "sequence" | "structure" | "processes" | "environment" | "lens";
  workbench?: "molecule" | "context" | "assembly";
  historicalFiber?: boolean;
  selection?: string | null;
  separation?: number;
  process?: { id: ProcessId; step: number; damage: DamageId; pathway: PathwayId } | null;
};

export type LessonRequirement = "base-attached" | "phosphate-attached" | "strands-separated" | "sequence-edited";

export type LessonContext = {
  assembly: AssemblyState;
  separation: number;
  teachingSeq: string;
  lessonBaseline: string | null;
};

export function lessonRequirementMet(requirement: LessonRequirement | undefined, context: LessonContext): boolean {
  if (!requirement) return true;
  switch (requirement) {
    case "base-attached":
      return context.assembly.active && context.assembly.sugarAttached;
    case "phosphate-attached":
      return context.assembly.active && context.assembly.sugarAttached && context.assembly.phosphateAttached;
    case "strands-separated":
      return context.separation >= 0.35;
    case "sequence-edited":
      return context.lessonBaseline !== null && context.teachingSeq !== context.lessonBaseline;
  }
}

export type LessonStep = {
  title: string;
  body: string;
  patch?: LessonPatch;
  requires?: LessonRequirement;
  prompt?: string;
  options?: string[];
  correct?: number;
  explain?: string;
};

export type Lesson = {
  id: string;
  title: string;
  objective: string;
  steps: LessonStep[];
};


export const LESSONS: Lesson[] = [
  {
    id: "nucleotide",
    title: "Build a nucleotide",
    objective: "Assemble phosphate, deoxyribose and a base, and distinguish a nucleoside from a nucleotide.",
    steps: [
      {
        title: "Identify the three components",
        body: "The workbench shows a phosphate, a five-carbon deoxyribose sugar and a nitrogenous base. The shapes are schematic, not atomic structures.",
        patch: { workbench: "assembly", panel: "explore", scale: "helix" },
      },
      {
        title: "Make a nucleoside",
        body: "Attach the base to the sugar. A base linked to a sugar is a nucleoside. Use the action button below, then continue.",
        requires: "base-attached",
        prompt: "Which components make a nucleoside?",
        options: ["Sugar and base", "Sugar and phosphate", "Base and phosphate", "Three phosphate groups"],
        correct: 0,
        explain: "A nucleoside consists of a nitrogenous base and a pentose sugar. It does not include phosphate.",
      },
      {
        title: "Add the phosphate",
        body: "Attach a phosphate group to complete the nucleotide. The phosphate is part of the negatively charged backbone in DNA.",
        requires: "phosphate-attached",
        prompt: "What changes when phosphate is added to a nucleoside?",
        options: ["It becomes a nucleotide", "It becomes an amino acid", "It becomes a base pair", "It becomes a chromosome"],
        correct: 0,
        explain: "Adding one or more phosphate groups makes a nucleotide. In a DNA chain, adjacent nucleotides are joined through phosphodiester linkages.",
      },
      {
        title: "Connect the chemistry to the strand",
        body: "In DNA, the sugar-phosphate backbone is covalent and directional. The base identity varies and carries sequence information.",
        prompt: "Which linkage joins neighbouring nucleotides in a DNA strand?",
        options: ["Phosphodiester linkage", "Hydrogen bond between sugars", "Peptide bond", "Ionic bond between bases"],
        correct: 0,
        explain: "Phosphodiester bonds connect the 3′ oxygen of one sugar to the 5′ phosphate of the next nucleotide.",
      },
    ],
  },
  {
    id: "pairs",
    title: "Construct and separate a DNA helix",
    objective: "Recognise base pairing, antiparallel strands and the limits of interpreting hydrogen-bond marks.",
    steps: [
      {
        title: "Inspect an experimental duplex",
        body: "Open the deposited 1BNA structure. It contains a 12-base-pair duplex and 24 nucleotide residues. Those are different counts.",
        patch: { form: "experimental", representation: "teaching", scale: "helix", workbench: "molecule", panel: "lens", selection: "nt:A:0", separation: 0 },
        prompt: "How many base pairs are in PDB 1BNA?",
        options: ["12 base pairs", "24 base pairs", "24 strands", "1.90 base pairs"],
        correct: 0,
        explain: "There are 12 pairs. Each of the two strands contains 12 nucleotide residues, for 24 residues in total. 1.90 Å is the reported diffraction resolution.",
      },
      {
        title: "Separate the strands",
        body: "Open Structure and move the strand-separation control. The displayed separation is an interaction aid; measurement still uses the model coordinates.",
        patch: { panel: "structure", separation: 0 },
        requires: "strands-separated",
      },
      {
        title: "Read the pairing pattern",
        body: "Select a base pair. A·T has two Watson–Crick hydrogen-bond indicators and G·C has three in this simplified view. Stacking and the molecular environment also contribute to stability.",
        patch: { panel: "explore", selection: "nt:A:1", separation: 0 },
        prompt: "How many Watson–Crick hydrogen-bond indicators are shown for a G·C pair?",
        options: ["Two", "Three", "Four", "It is always the same as A·T"],
        correct: 1,
        explain: "The canonical G·C pattern has three hydrogen bonds. Hydrogen-bond count alone is not a complete measure of duplex stability.",
      },
      {
        title: "Check strand direction",
        body: "Follow the end labels on both backbones. The chains are antiparallel: one runs 5′ to 3′ while the partner runs 3′ to 5′ in the same spatial direction.",
        prompt: "What does antiparallel mean here?",
        options: ["The two strands have opposite 5′→3′ directions", "Both strands run 5′→3′ in the same direction", "The bases alternate purine and pyrimidine", "The strands have different genetic codes"],
        correct: 0,
        explain: "Each strand has its own chemical polarity. The paired duplex aligns them in opposite directions.",
      },
    ],
  },
  {
    id: "scales",
    title: "Navigate biological organisation",
    objective: "Move between cell compartments and chromosomes without treating a bacterial nucleoid as a nucleus.",
    steps: [
      {
        title: "Start with a eukaryotic cell",
        body: "The cell view is schematic. Select or descend into the nucleus to explore where most nuclear DNA is organised.",
        patch: { cellKind: "eukaryote", scale: "cell", workbench: "context", panel: "explore", form: "experimental" },
      },
      {
        title: "Move through the nucleus",
        body: "A eukaryotic nucleus contains chromosomes. Chromosomes consist of DNA associated with proteins and other components; they are not naked helices scaled up.",
        patch: { cellKind: "eukaryote", scale: "nucleus", workbench: "context", selection: "nucleus" },
        prompt: "Which structure organises most eukaryotic genomic DNA?",
        options: ["Chromosomes in the nucleus", "Ribosomes", "The cell membrane", "The extracellular matrix"],
        correct: 0,
        explain: "Most eukaryotic genomic DNA is organised into nuclear chromosomes. Mitochondria and chloroplasts have separate genomes in organisms that contain them.",
      },
      {
        title: "Compare a bacterial cell",
        body: "Switch to a bacterium. Its chromosome occupies a nucleoid region, which has no surrounding nuclear membrane. Bacterial genomes and their organisation vary widely.",
        patch: { cellKind: "prokaryote", scale: "nucleoid", workbench: "context", panel: "environment", selection: "nucleoid" },
        prompt: "Where is the bacterial chromosome represented in this comparison?",
        options: ["In a nucleoid without a nuclear membrane", "Inside a eukaryotic nucleus", "Only inside mitochondria", "Wrapped on a eukaryotic histone octamer"],
        correct: 0,
        explain: "The nucleoid is a region of the bacterial cell where the chromosome is organised. It is not a membrane-bound nucleus.",
      },
    ],
  },
  {
    id: "chromatin",
    title: "Examine chromatin organisation",
    objective: "Connect nucleosomes to chromosomes and distinguish established structure from historical fibre diagrams.",
    steps: [
      {
        title: "Inspect a nucleosome",
        body: "The nucleosome core is a DNA–histone complex. The model is schematic and does not display experimental histone coordinates.",
        patch: { cellKind: "eukaryote", scale: "nucleosome", workbench: "context", historicalFiber: false, panel: "explore", selection: "histone" },
        prompt: "Approximately how much DNA is wrapped around the nucleosome core particle?",
        options: ["About 147 base pairs", "About 12 base pairs", "Exactly 30 base pairs", "One complete human chromosome"],
        correct: 0,
        explain: "The canonical nucleosome core particle has about 147 base pairs of DNA wrapped around a histone octamer. Linker DNA and variants add further context.",
      },
      {
        title: "Move out to chromatin",
        body: "Chromatin is a dynamic DNA–protein organisation. Its structure varies with genomic region, cell type and activity; it is not just a uniform string of identical beads.",
        patch: { scale: "chromatin", workbench: "context", historicalFiber: false, selection: "chromatin" },
      },
      {
        title: "Evaluate the 30-nm fibre drawing",
        body: "The regular 30-nm fibre is a historical model often used in textbooks. It should not be presented as the universal structure of chromatin inside living cells.",
        patch: { scale: "chromatin", workbench: "context", historicalFiber: true, selection: "chromatin" },
        prompt: "How should the regular 30-nm fibre be treated in this application?",
        options: ["As a historical or schematic model", "As the measured structure of every nucleus", "As a form of Z-DNA", "As the bacterial nucleoid"],
        correct: 0,
        explain: "Chromatin in cells is heterogeneous and dynamic. A regular 30-nm fibre is not a universal in-cell architecture.",
      },
    ],
  },
  {
    id: "replicate",
    title: "Follow DNA replication",
    objective: "Follow semiconservative replication and understand why both daughter strands are synthesised 5′ to 3′.",
    steps: [
      {
        title: "Begin with a closed duplex",
        body: "The process is illustrated on a short parameterised teaching helix. It is not a claim that the deposited 1BNA crystal is replicating.",
        patch: { form: "B", scale: "helix", workbench: "molecule", representation: "teaching", panel: "processes", process: { id: "replication", step: 0, damage: "mismatch", pathway: "mmr" } },
      },
      {
        title: "Open a replication region",
        body: "Helicase separates the parental strands at a replication fork. The app marks the open region but does not simulate helicase movement.",
        patch: { process: { id: "replication", step: 2, damage: "mismatch", pathway: "mmr" } },
      },
      {
        title: "Establish the fork directions",
        body: "Each parental strand is a template. DNA polymerases extend a new strand by adding to a 3′ end, so synthesis proceeds 5′ to 3′.",
        patch: { process: { id: "replication", step: 3, damage: "mismatch", pathway: "mmr" } },
        prompt: "In which direction do DNA polymerases extend a new DNA strand?",
        options: ["5′ to 3′", "3′ to 5′", "Both directions on the same strand", "Direction does not matter"],
        correct: 0,
        explain: "DNA polymerases add to the 3′ hydroxyl end. The new strand therefore grows 5′ to 3′.",
      },
      {
        title: "Examine leading-strand synthesis",
        body: "The leading strand can be extended continuously in the direction of fork movement in the usual fork diagram.",
        patch: { process: { id: "replication", step: 4, damage: "mismatch", pathway: "mmr" } },
      },
      {
        title: "Examine lagging-strand synthesis",
        body: "The lagging strand is made discontinuously as Okazaki fragments. Primers provide the 3′ ends that polymerases extend.",
        patch: { process: { id: "replication", step: 5, damage: "mismatch", pathway: "mmr" } },
        prompt: "Why are Okazaki fragments needed?",
        options: ["The lagging strand is still made 5′ to 3′, away from the moving fork", "DNA polymerase copies that strand 3′ to 5′", "Adenine cannot pair at a fork", "The DNA becomes left-handed"],
        correct: 0,
        explain: "The antiparallel template orientation means lagging-strand synthesis occurs in short pieces, each made 5′ to 3′. Primers are removed and fragments are joined by other enzymes.",
      },
      {
        title: "Check the outcome",
        body: "Replication is semiconservative: each daughter duplex contains one parental strand and one newly synthesised strand. This view illustrates the concept, not a complete fork chemistry.",
        prompt: "What does semiconservative replication mean?",
        options: ["Each daughter DNA duplex contains one old strand and one new strand", "Both old strands remain together in one daughter", "Both strands are newly synthesised in each daughter", "Only one strand is copied"],
        correct: 0,
        explain: "Each daughter duplex inherits one parental strand paired with a newly synthesised complementary strand.",
      },
    ],
  },
  {
    id: "express",
    title: "Trace DNA to protein",
    objective: "Keep transcription, RNA processing and translation as distinct stages of gene expression.",
    steps: [
      {
        title: "Start with a gene region",
        body: "The displayed fragment is hypothetical. Its short ORF is a teaching sequence, not a characterised gene from an organism.",
        patch: { form: "B", scale: "helix", workbench: "molecule", panel: "processes", process: { id: "transcription", step: 0, damage: "mismatch", pathway: "mmr" } },
      },
      {
        title: "Transcribe an RNA copy",
        body: "RNA polymerase uses one DNA strand as a template and synthesises RNA 5′ to 3′. RNA contains uracil (U) where DNA uses thymine (T).",
        patch: { process: { id: "transcription", step: 4, damage: "mismatch", pathway: "mmr" } },
        prompt: "Which DNA strand is read by RNA polymerase during transcription?",
        options: ["The template strand", "Both strands at once as one sequence", "The amino-acid chain", "The ribosome"],
        correct: 0,
        explain: "RNA polymerase reads the template strand and builds a complementary RNA transcript. The coding strand resembles the RNA sequence except that DNA has T where RNA has U.",
      },
      {
        title: "Process a eukaryotic pre-mRNA",
        body: "Many eukaryotic pre-mRNAs receive a 5′ cap, have introns removed by splicing, and receive a processed 3′ end. These steps vary across genes and organisms.",
        patch: { process: { id: "rna-processing", step: 4, damage: "mismatch", pathway: "mmr" } },
        prompt: "What happens to introns during many eukaryotic pre-mRNA splicing events?",
        options: ["They are removed and exons are joined", "They become amino acids directly", "They are copied into DNA", "They are converted into histones"],
        correct: 0,
        explain: "The spliceosome removes introns from many pre-mRNAs and joins exons. Alternative splicing can produce different RNA isoforms.",
      },
      {
        title: "Translate the mature message",
        body: "Ribosomes read mRNA codons. Transfer RNAs help deliver amino acids, which are joined to form a polypeptide. Translation happens on RNA, not directly on DNA.",
        patch: { process: { id: "translation", step: 4, damage: "mismatch", pathway: "mmr" } },
      },
      {
        title: "Read the hypothetical ORF",
        body: "The current teaching sequence is translated with the standard genetic code. It is a short exercise and not evidence for a real gene or protein function.",
        patch: { panel: "sequence" },
        prompt: "What does ATG AAA CCG TTT TAG encode before the stop codon?",
        options: ["Met–Lys–Pro–Phe", "Met–Phe–Pro–Lys", "A protein of 24 amino acids", "An Okazaki fragment"],
        correct: 0,
        explain: "ATG is the start codon in this example, AAA encodes lysine, CCG proline, TTT phenylalanine, and TAG is a stop codon.",
      },
    ],
  },
  {
    id: "repair",
    title: "Compare DNA repair pathways",
    objective: "Relate different types of DNA damage to different repair mechanisms without treating all repair as one pathway.",
    steps: [
      {
        title: "Start with a damaged duplex",
        body: "Select a damage class and read the pathway explanation. The marker is schematic; no covalent bond is cut in this view.",
        patch: { form: "B", panel: "processes", workbench: "molecule", scale: "helix", process: { id: "repair", step: 0, damage: "dimer", pathway: "ner" } },
      },
      {
        title: "Recognise bulky distortion",
        body: "Nucleotide excision repair is a common pathway for bulky helix-distorting lesions such as UV-induced pyrimidine dimers. Open the pathway controls to compare alternatives.",
        patch: { process: { id: "repair", step: 1, damage: "dimer", pathway: "ner" } },
        prompt: "Which pathway is the illustrative match for a UV pyrimidine dimer?",
        options: ["Nucleotide excision repair", "Mismatch repair", "Ribosome decoding", "Histone octamer assembly"],
        correct: 0,
        explain: "Nucleotide excision repair recognises bulky, helix-distorting lesions. Mismatch repair handles replication mismatches, while base-excision repair handles many small base lesions.",
      },
      {
        title: "Compare other damage classes",
        body: "Mismatch repair, base-excision repair, nucleotide-excision repair and double-strand-break repair recognise different kinds of problems. Their details vary among organisms.",
        patch: { process: { id: "repair", step: 2, damage: "uracil", pathway: "ber" } },
      },
      {
        title: "Check pathway specificity",
        body: "Double-strand breaks may be repaired by homologous recombination or non-homologous end joining. These pathways have different template requirements and possible outcomes.",
        patch: { process: { id: "repair", step: 3, damage: "dsb", pathway: "hr" } },
        prompt: "Which pathway uses a homologous DNA sequence as a repair template?",
        options: ["Homologous recombination", "Nucleotide excision repair", "Translation", "RNA splicing"],
        correct: 0,
        explain: "Homologous recombination uses a homologous DNA molecule as a template. Non-homologous end joining joins broken ends without that same template requirement.",
      },
    ],
  },
  {
    id: "mutate",
    title: "Examine DNA mutations",
    objective: "Distinguish substitutions, insertions, deletions and coding consequences from unsupported claims about harm.",
    steps: [
      {
        title: "Edit the teaching sequence",
        body: "Select a base in the sequence strip and use the sequence panel's edit controls to substitute one letter. Experimental 1BNA coordinates are protected; changes apply only to the separate teaching fragment.",
        patch: { form: "B", panel: "sequence", workbench: "molecule", scale: "helix", process: null, selection: "nt:A:8" },
        requires: "sequence-edited",
      },
      {
        title: "Read the substitution consequence",
        body: "The application compares the teaching translation before and after the edit. Silent, missense and nonsense describe coding consequences; none is a diagnosis.",
        patch: { panel: "sequence", process: { id: "mutation", step: 1, damage: "mismatch", pathway: "mmr" } },
        prompt: "What is a synonymous (silent) coding substitution?",
        options: ["A base change that does not change the encoded amino acid", "A deletion of an entire chromosome", "A change that always causes disease", "An insertion that must cause a frameshift"],
        correct: 0,
        explain: "Several codons can encode the same amino acid. A synonymous change may still influence splicing, expression or other processes, so 'silent' does not mean biologically irrelevant.",
      },
      {
        title: "Compare insertions and deletions",
        body: "Try an insertion or deletion in a coding region, then compare with one before the ORF. The app classifies only the small teaching fragment and cannot infer clinical consequences.",
        patch: { panel: "sequence", process: { id: "mutation", step: 2, damage: "mismatch", pathway: "mmr" } },
        prompt: "What is the usual reading-frame consequence of a coding insertion of one base?",
        options: ["A frameshift downstream of the insertion", "No possible effect", "A change to the DNA helix handedness", "A guaranteed beneficial change"],
        correct: 0,
        explain: "A coding insertion or deletion not divisible by three usually shifts the reading frame downstream. The impact depends on the actual sequence and context.",
      },
      {
        title: "Separate molecular effect from organism outcome",
        body: "A mutation's consequences depend on where it occurs, what it changes, how the sequence is expressed and the organism's context. Variants may be harmful, neutral or occasionally beneficial in a particular environment.",
        patch: { panel: "processes", process: { id: "mutation", step: 3, damage: "mismatch", pathway: "mmr" } },
        prompt: "Can a sequence consequence alone determine whether a mutation is harmful?",
        options: ["No; biological context and evidence are needed", "Yes; every mutation is harmful", "Yes; every missense change is harmless", "Only the DNA helix form determines it"],
        correct: 0,
        explain: "The sequence classifier reports a limited molecular consequence. Organism-level effects require additional evidence about gene function, regulation, development and environment.",
      },
    ],
  },
];
