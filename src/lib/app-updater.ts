/**
 * app-updater.ts — 应用自动更新（仅 Tauri 桌面端）
 *
 * 检查更新走 GitHub Releases 的 latest.json。国内直连 github.com 常常超时，
 * Tauri updater 默认使用系统代理（Windows/macOS），所以代理软件 + 系统代理开启时才能通。
 *
 * 由于只在启动时查一次，很容易「刚好赶上网络抖动 / CDN 旧缓存」就错过，
 * 所以检查失败不再静默吞掉，而是把原因交给 UI（设置 → 软件版本里可手动重试）。
 */

import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { markUpdatePending } from './whats-new';

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** 检查结果 */
export type UpdateCheckResult =
  | { status: 'update'; version: string; update: Update }
  | { status: 'latest'; version: string }
  | { status: 'error'; message: string }
  | { status: 'unsupported' };

/** 把底层错误翻译成用户能看懂的一句话 */
function describeUpdateError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  if (/timed?\s?out|timeout|deadline/i.test(raw)) {
    return '连接更新服务器超时。更新源在 GitHub，国内网络需要开启代理后再试。';
  }
  if (/dns|resolve|connect|network|unreachable|refused/i.test(raw)) {
    return '无法连接更新服务器。更新源在 GitHub，国内网络需要开启代理后再试。';
  }
  if (/certificate|tls|ssl|handshake/i.test(raw)) {
    return '与更新服务器建立安全连接失败，可能是网络被拦截。';
  }
  return raw ? `检查更新失败：${raw.slice(0, 140)}` : '检查更新失败，请稍后重试。';
}

/**
 * 检查是否有新版本（带失败原因）。
 * 无更新时 Tauri 返回 null；这里统一成结构化结果，方便 UI 展示。
 */
export async function checkForUpdate(): Promise<UpdateCheckResult> {
  if (!isTauri()) return { status: 'unsupported' };
  try {
    const u = await check();
    if (!u) return { status: 'latest', version: '' };
    return { status: 'update', version: u.version, update: u };
  } catch (e) {
    return { status: 'error', message: describeUpdateError(e) };
  }
}

/** 下载并安装更新，成功后重启应用 */export async function installUpdate(update: Update | null): Promise<boolean> {
  if (!update || !isTauri()) return false;
  try {
    // 必须在安装前打标记：Windows 上安装会直接结束当前进程，
    // downloadAndInstall() 之后的代码往往没机会执行（这正是之前不弹窗的原因之一）。
    markUpdatePending();
    await update.downloadAndInstall();
    // 安装完成 → 重启应用以应用新版本
    await relaunch();
    return true;
  } catch {
    return false;
  }
}
