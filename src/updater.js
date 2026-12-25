// ============ 应用更新检查模块（社区版） ============
// 只检查本社区仓库（ImLaPiGe/sgl-ui-designer-community）的 GitHub Release，
// 不自动下载安装：发现新版本后引导用户前往 Release 页面手动下载。
import { getVersion } from '@tauri-apps/api/app';
import { open } from '@tauri-apps/plugin-shell';
import { showToast } from './app.js';

// 启动时是否自动静默检查更新：默认关闭，避免启动时联网打扰
const AUTO_CHECK_ON_STARTUP = false;

const REPO_OWNER = 'ImLaPiGe';
const REPO_NAME = 'sgl-ui-designer-community';
const RELEASE_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const RELEASE_PAGE = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;

let _checking = false; // 防止并发检查
let _logger = null; // 外部注入的日志回调（如编辑器控制台 logMessage）

/**
 * 注入日志回调，检查结果将输出到该回调（如编辑器控制台）
 * 不注入时回退到 showToast
 * @param {(msg: string, type?: string) => void} fn
 */
export function setLogger(fn) {
  _logger = typeof fn === 'function' ? fn : null;
}

/**
 * 统一消息通知：优先用注入的 logger，否则回退到 toast
 */
function notify(msg, type = 'info') {
  if (_logger) {
    _logger(msg, type);
  } else {
    showToast(msg, type === 'info' ? '' : type);
  }
}

/**
 * 比较两个语义化版本号
 * @returns {number} v1 > v2 返回 1，v1 < v2 返回 -1，相等返回 0
 */
function compareVersions(v1, v2) {
  const a = String(v1).replace(/^v/i, '').split('-')[0].split('.');
  const b = String(v2).replace(/^v/i, '').split('-')[0].split('.');
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const na = parseInt(a[i] || '0', 10);
    const nb = parseInt(b[i] || '0', 10);
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  const hasPre1 = String(v1).includes('-');
  const hasPre2 = String(v2).includes('-');
  if (hasPre1 && !hasPre2) return -1;
  if (!hasPre1 && hasPre2) return 1;
  return 0;
}

/**
 * 从 GitHub API 获取最新 release 信息；仓库还没有发布任何 Release 时返回 null
 */
async function fetchLatestRelease() {
  const resp = await fetch(RELEASE_API, {
    headers: { 'Accept': 'application/vnd.github+json' }
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`GitHub API 返回 ${resp.status}`);
  }
  return await resp.json();
}

/**
 * 检查更新
 * @param {boolean} silent - true: 静默检查（仅日志），false: 手动触发，无新版本也给反馈
 * @returns {Promise<{hasUpdate: boolean, latest: string|null, current: string|null}>}
 */
export async function checkForUpdates(silent = false) {
  if (silent && !AUTO_CHECK_ON_STARTUP) {
    return { hasUpdate: false, latest: null, current: null, skipped: true };
  }
  if (_checking) {
    return { hasUpdate: false, latest: null, current: null, skipped: true };
  }
  _checking = true;

  try {
    let currentVersion = '0.0.0';
    try {
      currentVersion = await getVersion();
    } catch (_) { /* 非 Tauri 环境（开发预览）兜底 */ }

    const log = (msg, type) => {
      if (silent) { if (_logger) _logger(msg, type); }
      else notify(msg, type);
    };

    log(`正在检查社区版更新（当前版本 v${currentVersion}）...`, 'info');
    const release = await fetchLatestRelease();
    if (!release) {
      log(`社区仓库尚未发布 Release（当前 v${currentVersion}），暂无可检查的更新`, 'info');
      return { hasUpdate: false, latest: null, current: currentVersion };
    }

    const latestTag = release.tag_name || '0.0.0';
    const hasUpdate = compareVersions(latestTag, currentVersion) > 0;

    if (hasUpdate) {
      log(`发现新版本 ${latestTag}（当前 v${currentVersion}）`, 'success');
      const releaseNotes = (release.body || '').split(/\r?\n/).slice(0, 8).join('\n');
      let msg = `发现新版本 ${latestTag}（当前 v${currentVersion}）\n`;
      if (releaseNotes) msg += `\n更新说明：\n${releaseNotes}\n`;
      msg += `\n点击"确定"打开 Release 页面下载，点击"取消"暂不更新。`;
      if (window.confirm(msg)) {
        open(RELEASE_PAGE).catch(() => {
          showToast('打开下载页面失败，请手动访问：' + RELEASE_PAGE, 'error');
        });
      }
    } else {
      log(`已是最新版本（v${currentVersion}）`, 'success');
    }
    return { hasUpdate, latest: latestTag, current: currentVersion };
  } catch (err) {
    const errMsg = err && err.message ? err.message : String(err);
    if (silent) { if (_logger) _logger('检查更新失败：' + errMsg, 'error'); }
    else notify('检查更新失败：' + errMsg, 'error');
    console.error('[updater] 检查更新失败:', err);
    return { hasUpdate: false, latest: null, current: null, error: String(err) };
  } finally {
    _checking = false;
  }
}

/**
 * 启动时自动检查更新（静默模式）
 */
export function autoCheckOnStartup() {
  if (!AUTO_CHECK_ON_STARTUP) return;
  setTimeout(() => {
    checkForUpdates(true).catch(() => {});
  }, 1500);
}
