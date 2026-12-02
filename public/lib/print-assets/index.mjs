export { dragonPaths } from './dragon.mjs';

export const PRINT_ASSET_LIBRARY = Object.freeze({
    basePath: '/lib/print-assets',
    fonts: {
        vietnameseSerif: '/lib/print-assets/fonts/NotoSerif-Vietnamese.ttf'
    },
    decorations: {
        dragon: {
            vector: '/lib/print-assets/dragon.svg',
            runtimeModule: '/lib/print-assets/dragon.mjs'
        }
    }
});
