// Checks this computer: node scripts/doctor.mjs [--strict-assets]
// The command itself is src/cli/commands/doctor.ts.
import {start} from './start.mjs';

await start('doctor');
