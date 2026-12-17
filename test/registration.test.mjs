import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extensionOrigin, unixLauncher, unixPaths } from '../native/registration.mjs';

test('El ID de Chrome depende de los bytes de la ruta en cada sistema', () => {
  assert.equal(extensionOrigin('e:\\ip-player', 'win32'), 'chrome-extension://agcbkdbkpdbbedpdnihbecdejfoiknie/');
  assert.equal(extensionOrigin('/Users/Alex/IP Player', 'darwin'), 'chrome-extension://ecbnifmpigeigdiolmadifobakbppmib/');
  assert.equal(extensionOrigin('/home/alex/vídeo', 'linux'), 'chrome-extension://ijkhkfkaljiefcoipofjkdbhmfannmlc/');
});

test('Chrome encuentra el manifiesto por usuario en macOS y Linux', () => {
  const file = 'NativeMessagingHosts/org.ipplayer.acestream.json';
  assert.equal(unixPaths('darwin', '/Users/Alex').manifest, '/Users/Alex/Library/Application Support/Google/Chrome/' + file);
  assert.equal(unixPaths('linux', '/home/alex').manifest, '/home/alex/.config/google-chrome/' + file);
  assert.equal(unixPaths('linux', '/home/alex', '/custom').manifest, '/custom/google-chrome/' + file);
  assert.equal(unixLauncher('/bin/node', "/a b/o'k/$x"), "#!/bin/sh\nexec '/bin/node' '/a b/o'\\''k/$x'\n");
});

test('El instalador registra, ejecuta y retira el auxiliar en un HOME temporal', {
  skip: process.platform === 'win32'
}, t => {
  const home = mkdtempSync(join(tmpdir(), "IP Player d'Álex-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { HOME: home, PATH: home + ':/usr/bin:/bin' };
  writeFileSync(join(home, 'ffmpeg'), '#!/bin/sh\necho "libx264 aac"\n', { mode: 0o700 });
  const installer = fileURLToPath(new URL('../native/install.mjs', import.meta.url));
  const { manifest } = unixPaths(process.platform, home);
  execFileSync(process.execPath, [installer], { env });
  const host = JSON.parse(readFileSync(manifest, 'utf8'));
  const reply = execFileSync(host.path, [], { env, input: '', timeout: 5000 });
  assert.equal(reply.readUInt32LE(), reply.length - 4);
  assert.equal(JSON.parse(reply.subarray(4)).ffmpeg, true);
  execFileSync(process.execPath, [installer, '--remove'], { env });
  assert.ok(!existsSync(manifest) && !existsSync(host.path));
});
