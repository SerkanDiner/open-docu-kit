# ADR 0004: monorepo deferred

Status: accepted (2026-12-21)

## Context

The roadmap mentions possible packages: a scene engine, a CLI, a renderer, an SDK, plugins, maybe an editor UI. A monorepo with workspace packages is one way to hold them.

## Decision

Do not create workspace packages now. The repository is one package, `open-docu-kit`, with no consumers other than its own commands.

Splitting now would add `package.json` files, internal versioning, build or export configuration and cross-package type references for code that has one user. Every boundary a package would give is already enforced by the architecture test.

## When to revisit

Any of these makes a split worth its cost:

- A second consumer of a module, outside this repository (for example an SDK used by another app).
- A module that must be versioned or published on its own (a scene schema used by an editor).
- Code with different runtime targets that should not share dependencies (a browser editor UI next to the Node.js tooling).
- Plugins developed outside the core.

`../MONOREPO_MIGRATION.md` describes the steps.
