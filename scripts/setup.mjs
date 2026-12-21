// Runs after install: MapLibre worker files and placeholder photos. Safe to run again.
// The command itself is src/cli/commands/setup.ts.
import {start} from './start.mjs';

await start('setup');
