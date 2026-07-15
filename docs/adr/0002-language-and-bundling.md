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

Key esbuild settings: `Format: cjs`, `Target: node22`, `Sourcemap: true`. Lambda
runs with `NODE_OPTIONS=--enable-source-maps` for readable stack traces.

CommonJS output is used deliberately: the Lambda Node.js runtime loads a bundled
`index.js` as CommonJS, so emitting ESM would additionally require shipping a
`package.json` with `"type": "module"` (or an `.mjs` file) inside the artifact.
esbuild still bundles and tree-shakes identically regardless of the output format,
so there is no downside for this single-file-per-function setup.

### AWS SDK: bundled, not runtime-provided

Milestone 1 marked `@aws-sdk/*` as `External` (the runtime provides the SDK).
From milestone 2 the functions actually call the SDK
(`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`,
`@aws-sdk/cloudfront-signer`, `@aws-sdk/client-secrets-manager`), and we
deliberately **bundle** them (declared as runtime `dependencies`, no `External`):

- **Determinism / reproducibility.** The customer runs the exact, version-pinned
  SDK we tested against, independent of the runtime's bundled SDK version (which
  AWS updates over time).
- **No "is it in the runtime?" ambiguity** for helper packages such as
  `s3-request-presigner` / `cloudfront-signer`, avoiding a class of runtime-only
  import failures (we already hit one with ESM output).

The trade-off is larger bundles (~0.4-0.6 MB of tree-shaken JS per function
instead of a few KB) and a marginally higher cold start, which is acceptable for
a firmware-delivery service that is not latency critical.

## Consequences

- Type safety and self-documenting interfaces improve maintainability.
- Each function bundles only the code it imports -> small packages, fast cold starts.
- Shared code is used freely without the versioning/operational overhead of Layers.
- A build step exists, but it is owned by SAM and reproducible in CI.
- `CodeUri: .` is used so esbuild can resolve imports across the whole `src/` tree
  from a single root `package.json`; the produced artifact is a single bundled
  `index.js` (+ source map) with no `node_modules` -- ~0.4-0.6 MB now that the
  AWS SDK is bundled in.
- `esbuild` is declared as a **runtime dependency** (not a devDependency) so that
  SAM's isolated `sam build` step (which installs only production dependencies)
  can locate it. It is a build-time tool only and is never bundled into the Lambda
  artifact, so it adds no weight to the deployed package.
