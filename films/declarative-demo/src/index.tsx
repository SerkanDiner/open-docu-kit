// The film entry of this project: the built-in scene types plus its own "credits" type.
import {registerRoot} from 'remotion';
import {projectRoot} from '../../../shared/scenes/ProjectFilm.tsx';
import {Credits} from './Credits.tsx';

registerRoot(projectRoot({credits: Credits}));
