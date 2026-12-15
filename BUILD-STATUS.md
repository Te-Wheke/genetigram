# Build status and verification

## Package state

This is the cleaned standalone GenetiGram source package. The application is a static React/TypeScript/Vite client with a local Three.js renderer and bundled PDB 1BNA coordinates. It contains no Grok workspace folder, authentication library or flow, OAuth/session handling, application database, server middleware, multiplayer service or runtime scientific API.

The browser application still runs client-side, as a web application must. Its only persistent browser storage is device-local lesson completion; its share state is encoded in the URL hash. Neither is an authentication mechanism.

## Checks completed

- Five genetics and education tests pass with Node.js 22 TypeScript type stripping.
- All 14 TypeScript/TSX source files and the Vite configuration pass a TypeScript syntax transpilation check.
- The application CSS parses successfully.
- The offline service-worker generator was exercised against a representative static output and the generated worker passes JavaScript syntax checking.
- The npm lockfile matches the package manifest and contains no Grok, authentication, OAuth, database, multiplayer, Tailwind, TanStack Start or Nitro packages.

## Checks not completed

A full dependency installation, TypeScript semantic type-check and Vite production bundle could not be run in this environment. The local npm cache does not contain the required package tarballs and package-registry access was unavailable. No `dist/` directory or claim of a verified production build is included in this package.

After obtaining the declared dependencies, run:

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run preview
```

The build command generates the static site and a versioned first-party service worker that precaches the generated application files. Browser-level offline verification should be performed against that production output before release.

## Scientific and interaction boundaries

- PDB 1BNA remains a 12-base-pair experimental structure; parameterised A-, B- and Z-DNA models are separate generated teaching representations.
- Biological organisation, chromatin and process paths are schematic where the app says so.
- Temperature, pH, ionic strength, water and crowding controls alter explanatory text only. They are not physical simulations.
- RNA processing, recombination, mutation and regulation are guided explanations, not molecular-kinetics models.
- The sequence consequence classifier describes a small hypothetical teaching fragment. It must not be interpreted as a clinical or organism-level prediction.
