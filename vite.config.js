import { statSync } from 'node:fs';

/** Start fetching the game's code while the map is still coming down. */
const early = {
  name: 'early-code',
  transformIndexHtml: { order: 'post', handler: (_, { bundle }) => Object.values(bundle ?? {}).filter((c) => c.type === 'chunk' && c.isDynamicEntry).map((c) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${c.fileName}` }, injectTo: 'head' })) },
};

export default {
  plugins: [early],
  base: './', // relative paths, so the game also works from a sub-folder such as user.github.io/rrrr/
  define: { __MAP_BYTES__: statSync(new URL('./src/map.json', import.meta.url)).size }, // for the progress bar
  build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
};
