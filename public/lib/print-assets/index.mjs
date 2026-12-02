export { dragonPaths } from './dragon.mjs';

export const TRADITIONAL_HEADER_ARTWORK = Object.freeze({
    src: '/lib/print-assets/dragon-moon.png',
    width: 800,
    height: 500,
    maxWidthMm: 480
});

export const PRINT_ASSET_LIBRARY = Object.freeze({
    basePath: '/lib/print-assets',
    fonts: {
        vietnameseSerif: '/lib/print-assets/fonts/NotoSerif-Vietnamese.ttf'
    },
    decorations: {
        hoanhPhi: {
            raster: TRADITIONAL_HEADER_ARTWORK.src,
            width: TRADITIONAL_HEADER_ARTWORK.width,
            height: TRADITIONAL_HEADER_ARTWORK.height
        },
        dragon: {
            vector: '/lib/print-assets/dragon.svg',
            runtimeModule: '/lib/print-assets/dragon.mjs'
        },
        watermarks: {
            dragon: '/lib/print-assets/watermarks/dragon.png',
            phoenix: '/lib/print-assets/watermarks/phoenix.png'
        }
    }
});
