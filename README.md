---
title: GenetiGram
emoji: 🧬
colorFrom: blue
colorTo: purple
sdk: static
app_file: index.html
pinned: false
thumbnail: "https://huggingface.co/spaces/TheWheke/genetigram/resolve/main/og.jpg"
---



# GenetiGram

GenetiGram is an interactive educational application for exploring DNA as a molecule and as part of biological systems. It is built for local use, offline-capable static hosting, and free educational access.

## What is included

- Experimental B-DNA coordinates from PDB entry **1BNA**, bundled locally.
- Generated, parameterised A-DNA, B-DNA and Z-DNA teaching models.
- Sequence, complementary-strand, reverse-complement and translation tools.
- Biological organisation views, from cells and nuclei/nucleoids to chromosomes, chromatin, nucleosomes and DNA.
- Explanatory process paths for replication, transcription, RNA processing, translation, repair, recombination, mutation and regulation.
- Environmental context controls for temperature, pH, ionic strength, water activity and macromolecular crowding. These controls change explanations; they do not perform molecular dynamics.
- Eight staged guided activities covering nucleotide construction, helix pairing, biological organisation, chromatin, replication, gene expression, repair and mutation.
- Molecular measurements, device-local lesson progress and shareable URL state.

## Requirements

- Node.js 22 or later.
- npm 10 or later.

## Run locally

```bash
npm install
npm run dev
```

Vite prints the local address. Open that address in a modern browser with WebGL support for the interactive 3D stage.

## Verify and build

```bash
npm test
npm run typecheck
npm run build
npm run preview
```

The production output is written to `dist/`. It is a static site and can be hosted on any ordinary HTTPS static file host, or served from `localhost`. No application server, account, sign-in, OAuth flow, remote database, multiplayer service or runtime scientific API is required.

The production build generates a first-party service worker that precaches the application shell and bundled assets. After the first successful load, the application can reopen while disconnected. For a fully local workflow, install dependencies once, build the app, and serve `dist/` using a local static file server. Service workers require HTTPS or a secure local context such as `localhost`; opening `index.html` directly as a `file://` URL is not supported.

## Scientific interpretation

The 1BNA structure is an experimental X-ray model of a 12-base-pair DNA duplex containing 24 nucleotide residues. It is not a 24-base-pair crystal. The A-, B- and Z-DNA alternatives are parameterised educational models and are not additional experimental structures.

Biological scale views and process paths are explicitly schematic. Environmental sliders alter explanatory text only. They do not predict structural transitions, binding energies, gene expression or molecular motion.

The application distinguishes experimentally observed, experimentally derived, established, parameterised, approximate, schematic, hypothetical, unavailable and unknown information. A missing source is not automatically evidence that a fact is unknown.

## Project structure

```text
src/
  components/geneti/   React interface and Three.js stage
  data/                Bundled experimental structure data
  lib/genetics/        Sequence, PDB, molecular model, content and state modules
  main.tsx             Browser entry point
  styles.css           Application styles and theme
public/                Static icons and social preview image
```

## Licensing

See [LICENSE](./LICENSE) for application source code and [DATA-LICENSES.md](./DATA-LICENSES.md) for scientific data and bundled third-party packages.
