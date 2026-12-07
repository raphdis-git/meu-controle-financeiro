import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const v2 = new URL('../', import.meta.url);
const output = new URL('web-v2/', root);
const { containerEnv } = JSON.parse(readFileSync(new URL('.devcontainer/devcontainer.json', root), 'utf8'));

execFileSync('npm', ['run', 'build'], {
  cwd: fileURLToPath(v2),
  env: { ...process.env, ...containerEnv },
  stdio: 'inherit',
});

const index = readFileSync(new URL('dist/index.html', v2), 'utf8');
if (!index.includes('./assets/')) throw new Error('O build não contém os arquivos esperados para o GitHub Pages.');

mkdirSync(output, { recursive: true });
const assets = new URL('assets/', output);
rmSync(assets, { recursive: true, force: true });
cpSync(new URL('dist/assets/', v2), assets, { recursive: true });
writeFileSync(new URL('index.html', root), index.replaceAll('./assets/', './web-v2/assets/'));
