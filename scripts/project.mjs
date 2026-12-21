// Project films declared in JSON: node scripts/project.mjs validate|plan|render|runs|cache …
// The command itself is src/cli/commands/project.ts.
import {start} from './start.mjs';

await start('project');
