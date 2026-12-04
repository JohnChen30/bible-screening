/**
 * whats-new.ts — 「更新后首次启动显示更新内容」的状态判定
 *
 * 两种更新路径都要覆盖：
 *   1. 应用内自动更新：安装前打 pending 标记，重启后据此弹窗（最精确）；
 *   2. 手动下载安装包覆盖安装：无标记，但本地记录的旧版本 != 当前版本，据此弹窗。
 * 全新安装（两条都没有）不弹窗。
 *
 * localStorage 在 Tauri WebView 更新重启后会保留，因此可用来跨版本记忆。
 */

const KEY_LAST_VERSION = 'bible-last-app-version';
const KEY_PENDING = 'bible-whats-new-pending';

/** 自动更新安装前调用：标记「下次启动要显示更新内容」 */
export function markUpdatePending(): void {
  try {
    localStorage.setItem(KEY_PENDING, '1');
  } catch {
    /* 隐私模式等写入失败：忽略，退回到版本号对比 */
  }
}

/**
 * 启动时调用一次，判断是否应弹出更新内容，并把当前版本记为「已读」。
 * 返回 true 表示这次是更新后的首次启动。
 */
export function consumeWhatsNew(currentVersion: string): boolean {
  try {
    const last = localStorage.getItem(KEY_LAST_VERSION);
    const pending = localStorage.getItem(KEY_PENDING) === '1';
    localStorage.setItem(KEY_LAST_VERSION, currentVersion);
    localStorage.removeItem(KEY_PENDING);
    // 全新安装：既无旧版本记录、也无更新标记 → 不弹
    if (!last && !pending) return false;
    return last !== currentVersion || pending;
  } catch {
    return false;
  }
}
