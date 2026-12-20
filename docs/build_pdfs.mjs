import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDoc1Platform } from './src/doc1_platform.mjs';
import { buildDoc2Api } from './src/doc2_api.mjs';
import { buildDoc3Database } from './src/doc3_database.mjs';
import { buildDoc4OpsSecurity } from './src/doc4_ops_security.mjs';
import { buildDoc5Governance } from './src/doc5_governance.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_HTML_DIR = path.join(ROOT, '.playwright-cli', 'docs_html');

fs.mkdirSync(OUT_HTML_DIR, { recursive: true });

const logoPath = path.join(ROOT, 'public', 'assets', 'aistudio', 'BurMeal_logo_d7564f40.png');
let logoDataUri = '';
if (fs.existsSync(logoPath)) {
  const b64 = fs.readFileSync(logoPath).toString('base64');
  logoDataUri = `data:image/png;base64,${b64}`;
}

export const DOC_MANIFEST = [
  {
    key: 'doc1',
    html: 'doc1_platform.html',
    pdf: 'BurMeal_Platform_Documentation.pdf',
    builder: buildDoc1Platform,
  },
  {
    key: 'doc2',
    html: 'doc2_api.html',
    pdf: 'BurMeal_API_Reference.pdf',
    builder: buildDoc2Api,
  },
  {
    key: 'doc3',
    html: 'doc3_database.html',
    pdf: 'BurMeal_Database_Storage_Guide.pdf',
    builder: buildDoc3Database,
  },
  {
    key: 'doc4',
    html: 'doc4_ops_security.html',
    pdf: 'BurMeal_Deployment_Security_Operations.pdf',
    builder: buildDoc4OpsSecurity,
  },
  {
    key: 'doc5',
    html: 'doc5_governance.html',
    pdf: 'BurMeal_Platform_Governance_Roadmap.pdf',
    builder: buildDoc5Governance,
  },
];

for (const doc of DOC_MANIFEST) {
  const html = doc.builder(logoDataUri);
  const outPath = path.join(OUT_HTML_DIR, doc.html);
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Generated HTML: ${path.relative(ROOT, outPath)} (${html.length.toLocaleString()} bytes)`);
}

console.log('\nNext step: render PDFs via headless Chromium:');
console.log('  playwright-cli open --browser=chromium about:blank');
console.log('  playwright-cli run-code ... page.pdf({ path, format: "A4", printBackground: true, preferCSSPageSize: true })');
