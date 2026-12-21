# ADR 0005: Turborepo (and Nx, Bazel, Lerna) deferred

Status: accepted (2026-12-21)

## Context

Build orchestrators cache and parallelise tasks across many workspace packages.

## Decision

Do not add Turborepo or any other build orchestrator.

- There is one package (ADR 0004) and no build step (ADR 0002), so there is nothing to orchestrate.
- The full check (`pnpm check`: Biome, three type checks, about 90 unit tests) takes about 10 seconds. A task cache would save less than it costs to configure and explain.
- The expensive work is rendering frames, which a task runner's cache does not help with; a content-addressed render cache inside the kit is the right tool for that, and it is planned.

## When to revisit

When there are several workspace packages whose checks take long enough that running only the affected ones matters (minutes, not seconds), or when packages need a build step with a dependency order.
