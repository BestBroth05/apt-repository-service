# 2. TypeScript with esbuild bundling (no Lambda Layers)

- Status: Accepted
- Date: 2026-07-07

## Context

The Lambda functions run on Node.js 22.x and must be maintainable, testable and
"ready to grow" without reorganising folders later. Multiple functions share
cross-cutting code (logging, HTTP helpers, config, future AWS adapters).

We considered:

1. Plain JavaScript (no build step).
2. TypeScript compiled with `tsc`.
3. TypeScript bundled with esbuild via SAM's native `BuildMethod: esbuild`.
4. Sharing code through Lambda Layers.

## Decision

Use **TypeScript** compiled and bundled by **esbuild** (`BuildMethod: esbuild`,
configured per function in `template.yaml` `Metadata.BuildProperties`). Shared
code is imported directly from `src/` and bundled per function via tree-shaking.
We deliberately **do not** use Lambda Layers for internal code.

Key esbuild settings: `Format: cjs`, `Target: node22`, `Sourcemap: true`,
`External: ['@aws-sdk/*']` (the AWS SDK v3 is provided by the runtime). Lambda
runs with `NODE_OPTIONS=--enable-source-maps` for readable stack traces.

CommonJS output is used deliberately: the Lambda Node.js runtime loads a bundled
`index.js` as CommonJS, so emitting ESM would additionally require shipping a
`package.json` with `"type": "module"` (or an `.mjs` file) inside the artifact.
esbuild still bundles and tree-shakes identically regardless of the output format,
so there is no downside for this single-file-per-function setup.

## Consequences

- Type safety and self-documenting interfaces improve maintainability.
- Each function bundles only the code it imports -> small packages, fast cold starts.
- Shared code is used freely without the versioning/operational overhead of Layers.
- A build step exists, but it is owned by SAM and reproducible in CI.
- `CodeUri: .` is used so esbuild can resolve imports across the whole `src/` tree
  from a single root `package.json`; the produced artifact is only the bundle
  (verified: ~2.3 KB `index.js` + source map, no `node_modules`, no AWS SDK).
- `esbuild` is declared as a **runtime dependency** (not a devDependency) so that
  SAM's isolated `sam build` step (which installs only production dependencies)
  can locate it. It is a build-time tool only and is never bundled into the Lambda
  artifact, so it adds no weight to the deployed package.
