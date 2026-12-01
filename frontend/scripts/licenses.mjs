// Writes the licenses of everything the bundle contains next to the bundle, so that they travel
// with it into the crate and into every binary that embeds it.
//
// Add a package here when the app starts importing it at runtime. Build tools aren't listed,
// because none of their code ends up in the bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, '../crates/laravel-rust-admin/dist/THIRD-PARTY-LICENSES.txt');

const bundled = [
  ['react', 'The panel is a React app.'],
  ['react-dom', 'Renders the app.'],
  ['scheduler', 'Part of React.'],
  ['lucide-react', 'The icons.'],
  ['tailwindcss', 'Its reset and its utility classes are in the stylesheet.'],
  ['@fontsource-variable/inter', 'The Inter font files.'],
];

const rule = '-'.repeat(78);
const sections = bundled.map(([name, role]) => {
  const directory = join(root, 'node_modules', name);
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  const license = readFileSync(join(directory, 'LICENSE'), 'utf8').trim();

  return `${rule}\n${manifest.name} ${manifest.version} (${manifest.license})\n${role}\n${rule}\n\n${license}\n`;
});

const header =
  'The files in this directory are built from the software below.\n' +
  'Each is distributed under its own license, which follows.\n';

writeFileSync(output, `${header}\n${sections.join('\n')}`);
console.log(`Wrote the licenses of ${bundled.length} packages to ${output}`);
