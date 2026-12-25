// 构建后处理：把 webview2-com-sys 构建产物中的 x64 WebView2Loader.dll
// 复制到 exe 同目录（target/release），避免运行时报缺少 WebView2Loader.dll。
// 用法：npm run build:win（等价于 tauri build --no-bundle + 本脚本）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(root, 'target', 'release');
const buildDir = path.join(releaseDir, 'build');

function findDll(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const name of fs.readdirSync(dir)) {
    if (!name.startsWith('webview2-com-sys')) continue;
    const pkgDir = path.join(dir, name);
    if (!fs.statSync(pkgDir).isDirectory()) continue;
    // 结构: webview2-com-sys/<hash>/out/x64/WebView2Loader.dll
    for (const hash of fs.readdirSync(pkgDir)) {
      const candidate = path.join(pkgDir, hash, 'out', 'x64', 'WebView2Loader.dll');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

const src = findDll(buildDir);
if (!src) {
  console.error('[copy-webview2-loader] 未找到 WebView2Loader.dll，请先执行 tauri build');
  process.exit(1);
}
const dst = path.join(releaseDir, 'WebView2Loader.dll');
fs.copyFileSync(src, dst);
console.log(`[copy-webview2-loader] 已复制 ${src} -> ${dst}`);
