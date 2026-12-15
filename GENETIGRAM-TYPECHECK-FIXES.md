# GenetiGram TypeScript fixes

Applied source corrections:
- Import `Base` from the canonical `types.ts` module in `GenetiGram.tsx` and `model.ts`.
- Import `Vec3` from the canonical `types.ts` module in `stage-runtime.ts`.
- Type the Stage cleanup callback as `() => void`.
- Add `isolate` to `StageSnapshot`, populate it from Zustand state, and include it in the snapshot key so the stage updates when isolation changes.

Dependency action required after extracting:
```bash
npm install --save-dev @types/three
```
This installs the Three.js declarations and updates both `package.json` and `package-lock.json` together. Then run:
```bash
npm run test
npx tsc --noEmit
npm run build
```

The five existing project tests passed in the available Node.js 22 environment. A full TypeScript check and Vite production build were not run here because the project dependencies were not installed in this environment and the package registry could not be reached.
