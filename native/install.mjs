// Registro del conversor de Google Chrome para el usuario actual.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extensionOrigin, name, unixLauncher, unixPaths } from './registration.mjs';

if (!['win32', 'darwin', 'linux'].includes(process.platform)) throw new Error('Sistema no compatible.');
const win = process.platform === 'win32';
const key = 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\' + name;
const reg = win && join(process.env.SystemRoot, 'System32', 'reg.exe');
const unix = !win && unixPaths(process.platform, homedir(), process.env.CHROME_CONFIG_HOME || process.env.XDG_CONFIG_HOME);
const dir = win ? join(process.env.LOCALAPPDATA, 'IPPlayer', 'AceStream') : unix.dir;
const manifest = win ? join(dir, 'host.json') : unix.manifest;
const launcher = join(dir, win ? 'host.cmd' : 'host.sh');
const script = join(dir, 'acestream.mjs');

if (process.argv[2] === '--remove') {
  const host = JSON.parse(readFileSync(manifest, 'utf8'));
  if (host.name !== name || host.path !== launcher) throw new Error('Registro ajeno a esta instalación.');
  if (win) {
    const current = execFileSync(reg, ['query', key, '/ve'], { encoding: 'utf8' });
    if (!current.trim().endsWith(manifest)) throw new Error('Registro ajeno a esta instalación.');
    execFileSync(reg, ['delete', key, '/f']);
  }
  for (const file of [manifest, launcher, script]) rmSync(file, { force: true });
  console.log('Conversor de IP Player desinstalado.');
} else {
  const ffmpeg = win
    ? execFileSync(join(process.env.SystemRoot, 'System32', 'where.exe'), ['$PATH:ffmpeg.exe'], { encoding: 'utf8' }).split(/\r?\n/)[0]
    : resolve(execFileSync('/bin/sh', ['-c', 'command -v ffmpeg'], { encoding: 'utf8' }).trim());
  const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const origins = [root, ...process.argv.slice(2)].map(folder => extensionOrigin(resolve(folder), process.platform));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  mkdirSync(dirname(manifest), { recursive: true, mode: 0o700 });
  copyFileSync(new URL('acestream.mjs', import.meta.url), script);
  if (win) {
    writeFileSync(launcher, `@"${process.execPath}" "%~dp0acestream.mjs" "${ffmpeg}"\r\n`);
  } else {
    const docker = execFileSync('/bin/sh', ['-c', 'command -v docker || :'], { encoding: 'utf8' }).trim();
    writeFileSync(launcher, unixLauncher(process.execPath, script, ffmpeg, docker));
    chmodSync(launcher, 0o700);
  }
  writeFileSync(manifest, JSON.stringify({
    name, description: 'IP Player · AceStream', type: 'stdio', path: launcher,
    allowed_origins: origins
  }, null, 2));
  if (win) execFileSync(reg, ['add', key, '/ve', '/t', 'REG_SZ', '/d', manifest, '/f']);
  console.log('Conversor de IP Player registrado para', origins.join(', '));
}
