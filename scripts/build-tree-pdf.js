const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const outputDirectory = path.join(root, 'public', 'js');
const pdfKitDirectory = path.dirname(require.resolve('pdfkit'));
const pdfDataDirectory = path.join(outputDirectory, 'data');

async function buildTreePdf() {
    await esbuild.build({
        entryPoints: [path.join(outputDirectory, 'tree-pdf-export.jsx')],
        bundle: true,
        platform: 'browser',
        format: 'esm',
        jsx: 'automatic',
        loader: { '.ttf': 'dataurl' },
        outfile: path.join(outputDirectory, 'tree-pdf-export.esm-v4.bundle.js')
    });

    fs.mkdirSync(pdfDataDirectory, { recursive: true });
    fs.copyFileSync(
        path.join(pdfKitDirectory, 'data', 'sRGB_IEC61966_2_1.icc'),
        path.join(pdfDataDirectory, 'sRGB_IEC61966_2_1.icc')
    );
}

buildTreePdf().catch(error => {
    console.error('Failed to build the React-PDF tree exporter:', error);
    process.exitCode = 1;
});
