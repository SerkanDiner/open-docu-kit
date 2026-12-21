# Continuous integration

Four tiers, cheapest first. Each runs without secrets and publishes nothing; artifacts are kept only when a job
fails, for 3 days (Tier 4: 7 days, always, because its reports are the evidence).

| Tier | Workflow | When | Where | What |
|---|---|---|---|---|
| 1 | `ci.yml` | every push to a branch of this repository; pull requests from forks | Linux x64, Node 24 | Biome, types, unit tests, doctor, FFmpeg integration tests (including the simulated GPU, fallback, cache and resume tests), Python tool tests. No real render. |
| 2 | `render.yml` | a push to `main` (merges), `release/**` branches and `v*` tags (release candidates), by hand | Linux x64, Node 24 and 26 | integration tests, the doctor with browser probes (in the job summary), the smoke test: real Remotion renders, the cache, Ctrl+C and resume, the default GPU-first engine and its CPU fallback, leftover browsers. By hand: the whole 8-second demo too. Dependency audit (report only). |
| 3 | `platforms.yml` | by hand; Mondays | Linux x64 and arm64, Windows x64 and arm64, macOS arm64 and x64, Docker (`node:24-bookworm`) x64 and arm64; Node 24 | unit and integration tests, the doctor with probes, the smoke test. The evidence behind [platform-support.md](platform-support.md). |
| 4 | `gpu.yml` | by hand only | a self-hosted runner with a graphics card | the doctor with probes, then the demo rendered twice with the GPU required (`--acceleration gpu` or one stage). |

Rules:

- **Docs-only changes render nothing.** A push to `main` that changes only `docs/`, Markdown files or `LICENSE`
  skips Tier 2. Tier 1 still runs (it is cheap and keeps every commit checked).
- **Release candidates cannot skip it.** `release/**` branches, `v*` tags and manual runs always run Tier 2,
  whatever changed.
- A newer push cancels the older run of the same branch or pull request; a tag's run is never cancelled.
- Every job has a time limit. pnpm's store is cached by `actions/setup-node`; Remotion's browser is cached per
  platform and lockfile, so it is downloaded once.
- A pull request from a fork runs Tier 1 only; same-repository branches are checked on push, so one commit is not
  checked twice.

Hosted runners have no usable GPU: Tiers 1–3 exercise the CPU fallback in reality and the GPU paths with a
simulated card and encoder. **A simulated GPU proves the decisions, not the hardware.** Real GPU evidence comes only
from Tier 4 on a machine with the card, or from a run on a developer's computer recorded in a report.

Tier 4 needs a self-hosted runner registered with the labels you pass (default `["self-hosted","gpu"]`), Node 24,
pnpm, and an FFmpeg with the hardware encoder. It runs only when someone with write access starts it, never for
pull requests, so code from forks never reaches that machine.

Runner labels change over time (`macos-15-intel`, `windows-11-arm` and `ubuntu-24.04-arm` are GitHub's at the time
of writing); a Tier 3 job that fails because its label is gone needs the label updated, not the platform marked
unsupported.
