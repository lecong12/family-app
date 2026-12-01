const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const outputDirectory = path.join(root, 'public', 'js');
const pdfKitDirectory = path.dirname(require.resolve('pdfkit'));
const pdfDataDirectory = path.join(outputDirectory, 'data');

async function buildPdfExporter(entryFile, outputFile) {
    await esbuild.build({
        entryPoints: [path.join(outputDirectory, entryFile)],
        bundle: true,
        platform: 'browser',
        format: 'esm',
        jsx: 'automatic',
        loader: { '.ttf': 'dataurl' },
        outfile: path.join(outputDirectory, outputFile)
    });
}

async function buildPdfExporters() {
    await buildPdfExporter('tree-pdf-export.entry.jsx', 'tree-pdf-export.esm-v5.bundle.js');
    await buildPdfExporter('clan-book-pdf-export.entry.jsx', 'clan-book-pdf-export.esm-v1.bundle.js');
    await buildPdfExporter('pdf-export-legacy.entry.jsx', 'tree-pdf-export.esm-v4.bundle.js');
    await buildPdfExporter('pdf-export-legacy.entry.jsx', 'tree-pdf-export.esm-v3.bundle.js');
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
