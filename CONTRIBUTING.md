# Contributing to Exevra

Thanks for helping improve a small, deterministic execution-integrity tool.

## Before opening a change

Keep the scope focused. Exevra validates whether configured test evidence ran; it does not judge test quality, generate tests, host data, or review code. Discuss a change that would expand that boundary before implementing it.

Use Node 22 or later, then run:

```sh
npm ci
npm test
npm run test:coverage
npm run typecheck
npm run verify:bundle
```

The Action bundle in `dist/` is generated from the Action source. When Action code changes, regenerate and include its matching bundle using `npm run bundle`; `verify:bundle` checks the result.

Add or update focused tests for behavior changes. Do not treat a local test run as evidence of a live GitHub Actions run; document that boundary when relevant.

## Build a standalone executable

Use the official Node.js 26 distribution on Linux or macOS (x64 or ARM64). CI pins Node.js 26.15.0. If your distribution omits the runtime license, set `EXEVRA_NODE_LICENSE` to the matching Node.js LICENSE file. macOS builds also use `codesign`.

```sh
npm ci
npm run build:standalone
npm run test:standalone
```

The build writes an archive and SHA-256 checksum to `artifacts/standalone/`. The smoke test extracts the archive and runs the CLI with Node and npm absent from its PATH.

## Pull requests

Explain the execution contract affected, include the checks you ran, and call out any configuration or baseline change. Baseline updates are normal reviewed changes, not an automatic bypass.

By contributing, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Preparing a release

Run `npm version patch --no-git-tag-version` (or use `minor`, `major`, or an explicit stable version) to update package metadata and the versioned Action examples. Review the changes and add accurate release notes to the documentation before opening a pull request. Merging the version change into `main` runs the publish workflow; after its checks and npm publication succeed, it creates the matching `v` tag and GitHub release with generated notes. Dependency-only merges do not create releases.
