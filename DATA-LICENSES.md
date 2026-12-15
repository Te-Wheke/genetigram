# Data and dependency licences

## Scientific data

- **PDB 1BNA coordinates:** RCSB Protein Data Bank. RCSB PDB archive data are made available under the **CC0 1.0 Universal** public-domain dedication. Entry: <https://www.rcsb.org/structure/1BNA>. The entry is bundled in `src/data/1bna.pdb` for local operation. The original PDB header and publication details are retained in that file.
- **Educational A-, B- and Z-DNA geometry:** Generated locally from the parameter values in `src/lib/genetics/model.ts`. These are teaching representations, not copied experimental coordinate sets.
- **Application explanations and diagrams:** Original educational content within this project. Schematic status and limitations are shown in the application where relevant.

## Runtime packages and assets

The project uses the package licences distributed with the installed dependencies:

- React and React DOM — MIT.
- Three.js — MIT.
- Zustand — MIT.
- Lucide React — ISC.
- IBM Plex Sans and IBM Plex Mono — SIL Open Font Licence 1.1.
- Vite, TypeScript and the Vite React plugin — consult each package's included licence file.

The project does not bundle `node_modules`; run `npm install` to install the declared dependencies and their licence notices.
