// Joins clips, narration, music, effects and subtitles into the film: node scripts/assemble.mjs films/NAME/edit.json
// The command itself is src/cli/commands/assemble.ts.
import {start} from './start.mjs';

await start('assemble');
