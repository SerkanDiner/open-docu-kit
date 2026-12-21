// The default entry of a project film: the built-in scene types only. A project with its own scene types
// has its own src/index.tsx (see films/declarative-demo).
import {registerRoot} from 'remotion';
import {projectRoot} from './ProjectFilm.tsx';

registerRoot(projectRoot());
