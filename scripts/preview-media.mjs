import { existsSync, cpSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';

// Keep draft media out of public/ even while running a preview and a release simultaneously.
export function preparePreview() {
  const out = './local/preview-public';
  rmSync(out, { recursive: true, force: true });
  cpSync('./public', out, { recursive: true });
  if (!existsSync('drafts')) return out;
  for (const entry of readdirSync('drafts', { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const studio = entry.name === 'studio';
    const src = studio ? 'drafts/studio' : join('drafts', entry.name, 'media');
    const dest = join(out, studio ? '_studio' : '_draft_media/' + entry.name);
    if (!existsSync(src)) continue;
    mkdirSync(dest, {recursive:true});
    for (const file of readdirSync(src, { withFileTypes: true, recursive: true })) {
      if (!file.isFile() || !/^\.(?:png|jpe?g|webp|gif|avif|svg)$/i.test(extname(file.name))) continue;
      const path = join(file.parentPath, file.name);
      cpSync(path, join(dest, path.slice(src.length)));
    }
  }
  return out;
}
