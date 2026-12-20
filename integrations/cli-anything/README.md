# CLI-Anything integration (optional)

Upstream: https://github.com/HKUDS/CLI-Anything. Review the repository and each harness before installing. This is a separate tool registry, not a mandatory production dependency.

In your own Python environment, optionally install the upstream CLI-Hub package using its current installation guide. Then run:

```sh
npm run tools -- hub list
npm run tools -- hub search blender
npm run tools -- hub info NAME
```

The local wrapper forwards discovery commands only. The user or agent installs an individual vetted harness explicitly using upstream instructions. Actual harness capabilities and licences vary; do not assume all GUI actions are supported. No harness executes automatically, and no external package is bundled. Review upstream telemetry settings and disable analytics if preferred. Direct procedural Blender, synthesis and MLT workflows do not require this integration.
