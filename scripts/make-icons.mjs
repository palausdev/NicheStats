// Genera los iconos de NicheStats a partir de los SVG del logo (letras «NS» de Jost Bold ya pasadas a trazos,
// así que no hace falta tener la fuente instalada).
//
//   desktop/build/icon.svg → desktop/build/icon.icns (app de macOS) y desktop/build/icon.png (Dock al probar sin empaquetar)
//   public/favicon.svg     → public/favicon.ico (16, 32 y 48 px) y public/apple-touch-icon.png
//
// Uso: make icons   (o node scripts/make-icons.mjs). Necesita macOS por `iconutil`.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSvg = path.join(root, 'desktop/build/icon.svg');
const favSvg = path.join(root, 'public/favicon.svg');

const png = (svg, size) => sharp(svg, { density: Math.max(72, Math.ceil((72 * size) / 100)) }).resize(size, size).png().toBuffer();

// 1. Icono de la app (.icns) con todos los tamaños que pide macOS
const iconset = fs.mkdtempSync(path.join(os.tmpdir(), 'nichestats-')) + '/icon.iconset';
fs.mkdirSync(iconset);
for (const base of [16, 32, 128, 256, 512]) {
  fs.writeFileSync(path.join(iconset, `icon_${base}x${base}.png`), await png(appSvg, base));
  fs.writeFileSync(path.join(iconset, `icon_${base}x${base}@2x.png`), await png(appSvg, base * 2));
}
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(root, 'desktop/build/icon.icns')]);
fs.writeFileSync(path.join(root, 'desktop/build/icon.png'), await png(appSvg, 512));
fs.rmSync(path.dirname(iconset), { recursive: true, force: true });
console.log('✔ desktop/build/icon.icns e icon.png');

// 2. favicon.ico: varios PNG dentro de un ICO (lo admiten todos los navegadores actuales)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map((s) => png(favSvg, s)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e);
  header.writeUInt8(s, e + 1);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
fs.writeFileSync(path.join(root, 'public/favicon.ico'), Buffer.concat([header, ...images]));

// 3. Icono para iOS (fondo opaco, sin esquinas: el sistema las redondea)
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#161618' } })
  .composite([{ input: await png(favSvg, 180) }])
  .flatten({ background: '#161618' })
  .png()
  .toFile(path.join(root, 'public/apple-touch-icon.png'));
console.log('✔ public/favicon.ico y apple-touch-icon.png');
