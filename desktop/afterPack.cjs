// Firma «ad hoc» la app antes de meterla en el .dmg.
// Sin cuenta de Apple Developer no hay firma real, pero sin ninguna firma válida macOS (Apple Silicon)
// dice que la app «está dañada» y no deja abrirla. Con la firma ad hoc sale el aviso normal
// de «desarrollador no identificado» y se abre desde Ajustes → Privacidad y seguridad → Abrir igualmente.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  console.log(`  • firma ad hoc  ${path.basename(app)}`);
};
