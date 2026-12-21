// Runs the pipeline with the stand-in renderer in its own process, for the signal and hard-kill tests:
//   node run-project.ts PROJECT.json STATE_DIR [--hang-at FRAME --marker FILE] [--resume ID|latest]
// Exits like the CLI: 0, 1 for an error, 130/143 when interrupted.
import {ToolError} from '../../../src/core/errors.ts';
import {interruptedExitCode} from '../../../src/files/output.ts';
import {renderProject} from '../../../src/pipeline/render-project.ts';
import {fakeDeps, options} from './fake-renderer.ts';

const [file = '', stateDir = '', ...rest] = process.argv.slice(2);
const opt = (name: string) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};
const hang = opt('--hang-at');
try {
  const s = await renderProject(
    options(file, stateDir, {resume: opt('--resume') ?? null}),
    fakeDeps({calls: [], hangAt: hang === undefined ? undefined : Number(hang), marker: opt('--marker')}),
  );
  console.log(JSON.stringify({runId: s.runId, rendered: s.rendered, reused: s.reused, output: s.output}));
} catch (e) {
  console.error(e instanceof ToolError ? `${e.message}\n${e.hint ?? ''}` : e);
  process.exitCode = interruptedExitCode() || 1;
}
