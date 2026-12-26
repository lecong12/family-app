import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(root, 'public', 'js');
const pdfKitDirectory = path.dirname(require.resolve('pdfkit'));
const pdfDataDirectory = path.join(outputDirectory, 'data');

async function buildPdfExporter(entryFile, outputFile) {
    await build({
        configFile: false,
        root,
        base: './',
        publicDir: false,
        plugins: [
            nodePolyfills({
                include: ['buffer', 'stream', 'util'],
                globals: {
                    Buffer: true,
                    global: true,
                    process: true
                }
            })
        ],
        esbuild: {
            jsx: 'automatic'
        },
        build: {
            target: 'es2020',
            outDir: outputDirectory,
            emptyOutDir: false,
            sourcemap: false,
            minify: 'esbuild',
            assetsInlineLimit: 10_000_000,
            commonjsOptions: {
                include: [/node_modules/, /tree-pdf-pages\.js$/],
                transformMixedEsModules: true
            },
            lib: {
                entry: path.join(outputDirectory, entryFile),
                formats: ['es'],
                fileName: () => outputFile
            },
            rollupOptions: {
                output: {
                    inlineDynamicImports: true,
                    assetFileNames: 'pdf-export-assets/[name]-[hash][extname]'
                }
            }
        }
    });
}

async function buildPdfExporters() {
    await buildPdfExporter('tree-pdf-export-v2.entry.jsx', 'tree-pdf-export-v2.bundle.js');
    await buildPdfExporter('relations-profile-pdf-export.entry.jsx', 'relations-profile-pdf-export.bundle.js');
    await buildPdfExporter('clan-book-pdf-export.entry.jsx', 'clan-book-pdf-export.esm-v4.bundle.js');
    await buildPdfExporter(
        'traditional-genealogy-v2/export.entry.jsx',
        'traditional-genealogy-v2.bundle.js'
    );

    // Asset paths must remain source-driven: assets.mjs is loaded directly at PDF runtime.
    const traditionalAssetsPath = path.join(
        outputDirectory,
        'traditional-genealogy-v2',
        'assets.mjs'
    );
    const traditionalAssets = fs.readFileSync(traditionalAssetsPath, 'utf8');
    if (!traditionalAssets.includes("kind: 'vector-scroll'")) {
        throw new Error('Traditional assets.mjs is missing the vector cuốn thư artwork.');
    }
    if (!traditionalAssets.includes("src: '/mascot/dragon-traditional.jpeg'")) {
        throw new Error('Traditional assets.mjs is missing the dragon pair artwork path.');
    }

    const traditionalBundlePath = path.join(outputDirectory, 'traditional-genealogy-v2.bundle.js');
    const traditionalBundle = fs.readFileSync(traditionalBundlePath, 'utf8');
    if (traditionalBundle.includes('/mascot/dragon-moon.png')) {
        throw new Error('Traditional PDF bundle still references the obsolete dragon-moon artwork.');
    }

    fs.mkdirSync(pdfDataDirectory, { recursive: true });
    fs.copyFileSync(
        path.join(pdfKitDirectory, 'data', 'sRGB_IEC61966_2_1.icc'),
        path.join(pdfDataDirectory, 'sRGB_IEC61966_2_1.icc')
    );
}

buildPdfExporters().catch(error => {
    console.error('Failed to build the React-PDF exporters:', error);
    process.exitCode = 1;
});
