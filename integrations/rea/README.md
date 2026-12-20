# Optional REA integration

[REA](https://github.com/morluto/rea) (MIT) gives compatible coding agents an MCP/CLI tool for authorized software investigation. Open Docu Kit renders films independently; REA is **not** an asset downloader, rendering dependency or required service.

Use Node.js 22.23.4+ in the 22 series, 24.22.1+ in the 24 series, or 26.12.1+ (per REA 7.1.0). Open Docu Kit's basic Asset Studio works with Node 20+.

From a trusted directory outside the project or target:

```sh
npx rea-agents@7.1.0 setup
```

Review the setup plan, choose your installed coding agent, approve only desired configuration changes and restart it. This may download npm packages; no external AI API key is required by this integration. Optional native providers have their own licences and requirements. See [upstream setup](https://github.com/morluto/rea/blob/main/docs/getting-started/installation.md). Alternatively, adapt [mcp.example.json](mcp.example.json) to your client's supported MCP format; do not overwrite other servers.

Example task: ask the agent to inspect your own animation demo, identify how its camera interpolates between keyframes, report evidence and implement an original, reusable camera component for a new film. Keep investigations limited to material you own or have permission to analyze. Don't use REA to bypass access controls, extract proprietary assets or automate prohibited site access. Do not commit private evidence or target binaries.
