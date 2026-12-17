import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { aceStreamId, aceStreamUrl, checkAceStream, convertAceStream, stopConverter } from '../js/acestream.js';
import { detectType } from '../js/drm.js';
import { parseChannelList } from '../js/m3u.js';
import { cleanChannel, parseLibraryJSON, toJSON, toM3U } from '../js/library.js';
import { parseProxy } from '../js/proxy.js';
import { parseBoxAddress } from '../js/openwebif.js';
import { decompressGzip, parseXmltv } from '../js/epg.js';

const id = 'a123456789'.repeat(4);
const ace = 'acestream://' + id;

test('AceStream valida el ID antes de contactar con el motor local', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ result: { version: '3.2' } }));
  for (const bad of [ace.slice(0, -1), ace + '0', ace + '?url=x', 'acestream://' + 'z'.repeat(40)]) {
    await assert.rejects(aceStreamUrl(bad), /40 caracteres/);
  }
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(await aceStreamUrl(ace.toUpperCase()), 'http://127.0.0.1:6878/ace/manifest.m3u8?content_id=' + id + '&transcode_ac3=1');
  assert.equal(await aceStreamUrl(ace, 'ts'), 'http://127.0.0.1:6878/ace/getstream?content_id=' + id);
  const hls = await aceStreamUrl(ace);
  assert.equal(aceStreamId(hls), id);
  assert.equal(detectType(hls), 'hls');
  assert.equal(aceStreamId(hls.replace('127.0.0.1', 'example.org')), '');
  assert.equal(aceStreamId(hls.replace(id, 'mal')), '');
  assert.equal(fetch.mock.calls[0].arguments[0], 'http://127.0.0.1:6878/webui/api/service?method=get_version');
  fetch.mock.mockImplementation(async () => Response.json({ error: 'offline' }));
  await assert.rejects(aceStreamUrl(ace), /Ace Stream Engine/);
});

test('Sin mensajería nativa, AceStream explica cómo recargar la extensión', async (t) => {
  globalThis.chrome = { runtime: {} };
  t.after(() => { delete globalThis.chrome; });
  await assert.rejects(convertAceStream(id), /chrome:\/\/extensions/);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ result: { version: '3.2' } }));
  assert.deepEqual(await checkAceStream(), { version: '3.2', installed: true, ffmpeg: undefined });
});

test('El diagnóstico reconoce el motor detenido sin desconectar la reproducción', async (t) => {
  const ports = [];
  globalThis.chrome = { runtime: { connectNative() {
    const port = {
      disconnect: t.mock.fn(), postMessage: t.mock.fn(),
      onDisconnect: { addListener() {} },
      onMessage: { addListener(fn) {
        fn({ port: 1234, path: '/' + 'a'.repeat(36) + '/', installed: true, ffmpeg: true });
      } }
    };
    ports.push(port);
    return port;
  } } };
  t.after(() => { delete globalThis.chrome; });
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  await convertAceStream(id);
  assert.deepEqual(await checkAceStream(), { version: '', installed: true, ffmpeg: true });
  assert.equal(ports[0].disconnect.mock.callCount(), 0);
  assert.equal(ports[1].disconnect.mock.callCount(), 1);
  stopConverter();
  assert.equal(ports[0].postMessage.mock.calls[0].arguments[0], 'stop');
});

test('El auxiliar anuncia un puerto temporal, rechaza enlaces arbitrarios y se cierra con Chrome', async (t) => {
  const helper = fileURLToPath(new URL('../native/acestream.mjs', import.meta.url));
  const child = spawn(process.execPath, [helper], { windowsHide: true, timeout: 5000 });
  t.after(() => child.kill());
  const exit = once(child, 'exit');
  let bytes = Buffer.alloc(0);
  for await (const chunk of child.stdout) {
    bytes = Buffer.concat([bytes, chunk]);
    if (bytes.length >= 4 && bytes.length >= 4 + bytes.readUInt32LE()) break;
  }
  assert.equal(bytes.readUInt32LE(), bytes.length - 4);
  const { port, path, ffmpeg, installed } = JSON.parse(bytes.subarray(4));
  assert.equal(ffmpeg, false);
  assert.equal(typeof installed, 'boolean');
  assert.match(path, /^\/[0-9a-f-]{36}\/$/);
  const base = 'http://127.0.0.1:' + port;
  assert.equal((await fetch(base + '/' + id)).status, 404);
  assert.equal((await fetch(base + path + id + '?url=x')).status, 404);
  child.stdin.end();
  assert.equal((await exit)[0], 0);
});

test('Las listas de ejemplo y AceStream conservan EPG, DRM, proxy, tipo y catch-up al exportar', async () => {
  const sample = await readFile(new URL('../sample/ejemplos.m3u', import.meta.url), 'utf8');
  const list = parseChannelList(sample + '\n#EXTINF:-1 group-title="A, B",Directo\n' + ace, 'https://example.org/lista.m3u');
  assert.equal(list.epg, 'https://example.org/guia.xml.gz');
  assert.equal(list.channels.length, 11);
  assert.equal(list.channels.at(-1).group, 'A, B');
  assert.equal(list.channels.at(-1).url, ace);
  assert.equal(list.channels[4].drm.system, 'clearkey');
  assert.equal(list.channels[7].drm.system, 'widevine');
  assert.equal(list.channels[1].catchup.days, 3);
  assert.equal(list.channels[9].proxy.url, 'socks5://127.0.0.1:1080');
  list.channels.push({ url: 'https://example.org/video', type: 'ts', headers: { Referer: 'https://example.org/' } });
  for (const copy of [parseChannelList(toM3U(list)), parseLibraryJSON(toJSON(list))]) {
    assert.equal(copy.epg, list.epg);
    assert.deepEqual(copy.channels.map(cleanChannel), list.channels.map(cleanChannel));
  }
});

test('Rechaza respuestas inválidas sin confundirlas con canales', () => {
  for (const text of ['', '#EXTM3U', 'Forbidden', '<html>error</html>', '#EXTM3U\n#EXT-X-TARGETDURATION:4\n1.ts']) {
    assert.throws(() => parseChannelList(text, 'https://example.org/list'));
  }
  assert.throws(() => parseLibraryJSON('[{"url":"  "}]'), /no contiene canales/);
  assert.throws(() => parseLibraryJSON('{mal'), /entrada válida/);
  assert.equal(parseLibraryJSON('#EXTM3U'), null);
});

test('Reconoce los formatos y tolera escapes incorrectos en una URL', () => {
  for (const [url, type] of [[ace, 'acestream'], ['x.mpd', 'dash'], ['x.m3u8', 'hls'], ['x.ism/Manifest', 'mss'],
    ['x.mp4', 'progressive'], ['x.ts', 'ts'], ['http://box/file?file=%ZZ', 'auto'],
    ['http://localhost:6878/ace/getstream?id=' + id, 'ts']]) {
    assert.equal(detectType(url), type);
  }
  assert.equal(detectType('x.ts', 'dash'), 'dash');
  const bouquet = '#SERVICE 4097:0:1:0:0:0:0:0:0:0:' + encodeURIComponent(ace);
  assert.equal(parseChannelList(bouquet).channels[0].url, ace);
  assert.equal(parseBoxAddress('[::1]:8080').host, '::1');
});

test('Solo la guía de ejemplo incluida se ajusta al día actual', async () => {
  const file = new URL('../sample/guia.xml.gz', import.meta.url);
  const data = await readFile(file);
  const xml = await decompressGzip(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const original = parseXmltv(xml, 'https://example.org/sample/guia.xml.gz');
  assert.equal(original.programs.get('bbb-hls')[0].start, Date.UTC(2026, 10, 7));
  const guide = parseXmltv(xml, file.href);
  const now = Date.now();
  assert.ok(guide.programs.get('angel-dash').some(p => p.start <= now && p.stop > now));
});

test('El proxy conserva el puerto explícito y descarta puertos inválidos', () => {
  assert.equal(parseProxy('socks5://localhost:80').port, 80);
  assert.equal(parseProxy('https://localhost').port, 443);
  assert.throws(() => parseProxy('http://localhost:0'));
});

test('Un fallo de escritura no impide reintentar el guardado del texto M3U', async (t) => {
  const writes = [];
  globalThis.chrome = { storage: { local: { set: async (data) => {
    writes.push(data);
    if (writes.length === 1) throw new Error('storage');
  } } } };
  t.after(() => { delete globalThis.chrome; });
  const { savePlaylists } = await import('../js/storage.js');
  const list = [{ id: 'one', source: 'text', text: ace }];
  await assert.rejects(savePlaylists(list), /storage/);
  await savePlaylists(list);
  await savePlaylists(list);
  assert.equal(writes[1]['pltext:one'], ace);
  assert.equal(writes[2]['pltext:one'], undefined);
  assert.equal(writes[2].playlists[0].text, undefined);
});
