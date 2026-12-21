// This project's own scene type, checked by Node before rendering. Its component is in Credits.tsx and is
// registered in index.tsx. No React here: Node loads this file.
import {defineSceneType, objectWith, text} from '../../../shared/scenes/contract.ts';

export type CreditsProps = {title: string};

export const sceneTypes = {
  // Draws a bar showing how much of the whole film has played, so it depends on its place in the timeline.
  credits: defineSceneType<CreditsProps>({
    renderScope: 'timeline-dependent',
    assets: () => [],
    parseProps(input, path, problems) {
      const o = objectWith(input, path, problems, ['title']);
      if (!o) return undefined;
      const title = text(o, 'title', path, problems, {max: 80});
      return title === undefined ? undefined : {title};
    },
  }),
};
