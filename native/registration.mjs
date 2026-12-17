import { createHash } from 'node:crypto';
import { posix } from 'node:path';

export const name = 'org.ipplayer.acestream';

// Chrome usa los bytes de la ruta absoluta de la extensión descomprimida.
export function extensionOrigin(folder, platform) {
  const win = platform === 'win32';
  if (win) folder = folder.replace(/^[a-z]:/, drive => drive.toUpperCase());
  const id = createHash('sha256').update(folder, win ? 'utf16le' : 'utf8').digest('hex').slice(0, 32)
    .replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)));
  return `chrome-extension://${id}/`;
}

export function unixPaths(platform, home, configHome) {
  const mac = platform === 'darwin';
  const support = posix.join(home, 'Library/Application Support');
  const config = configHome || posix.join(home, '.config');
  const chrome = mac ? posix.join(support, 'Google/Chrome') : posix.join(config, 'google-chrome');
  return {
    dir: posix.join(mac ? support : posix.join(home, '.local/share'), 'IPPlayer/AceStream'),
    manifest: posix.join(chrome, 'NativeMessagingHosts', name + '.json')
  };
}

export function unixLauncher(...args) {
  const quoted = args.map(arg => "'" + arg.replaceAll("'", "'\\''") + "'");
  return '#!/bin/sh\nexec ' + quoted.join(' ') + '\n';
}
