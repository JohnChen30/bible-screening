/**
 * whats-new.ts — 「更新后首次启动显示更新内容」的状态判定
 *
 * 覆盖三条更新路径：
 *   1. 应用内自动更新：点「更新」时先打 pending 标记（必须在安装前写，安装会直接结束进程）；
 *   2. 手动覆盖安装：本地记录的「已读内容指纹」与当前版本 / 内容不一致；
 *   3. 从还没有本功能的老版本升级：没有已读记录，但本地已有本应用的数据 → 视为升级。
 * 全新安装（既无记录、也无任何本地数据）不弹窗。
 *
 * 「已读内容指纹」= 版本号 + 该版本更新说明的哈希。
 * 这样连「不升版本号、只改内容重发」也能正确弹一次，不会重复弹。
 *
 * 注意：HAD_DATA_AT_BOOT 必须在任何 store 写入默认值之前取快照，
 * 所以本模块要尽量早地被 import（见 main.tsx 的第一条 import）。
 */

import { getReleaseNote } from './changelog';

const KEY_SEEN = 'bible-whats-new-seen';
/** 旧版实现只记录版本号，保留读取以兼容已升级过的用户 */
const KEY_LAST_VERSION = 'bible-last-app-version';
const KEY_PENDING = 'bible-whats-new-pending';
/** 这几个键是功能自身的元数据，不算「用户数据」 */
const META_KEYS = new Set([KEY_SEEN, KEY_LAST_VERSION, KEY_PENDING]);

/** 模块加载瞬间快照：此刻 store 尚未写入默认值，能真实反映「升级前是否已有数据」 */
const HAD_DATA_AT_BOOT = (() => {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || META_KEYS.has(k)) continue;
      if (k.startsWith('bible-')) return true;
    }
  } catch {
    /* 隐私模式等：当作没有数据 */
  }
  return false;
})();

/** 更新说明的内容指纹（版本号 + 标题 + 条目文本） */
function noteFingerprint(version: string): string {
  const note = getReleaseNote(version);
  const raw = note ? `${version}|${note.title}|${note.highlights.join('|')}` : version;
  let h = 5381;
  for (let i = 0; i < raw.length; i++) h = ((h * 33) ^ raw.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** 自动更新安装前调用：标记「下次启动要显示更新内容」 */
export function markUpdatePending(): void {
  try {
    localStorage.setItem(KEY_PENDING, '1');
  } catch {
    /* 写入失败：忽略，退回到版本 / 指纹对比 */
  }
}

/**
 * 启动时调用一次，判断是否应弹出更新内容，并把当前版本记为「已读」。
 * 返回 true 表示这次是更新后的首次启动。
 */
export function consumeWhatsNew(currentVersion: string): boolean {
  try {
    const token = `${currentVersion}#${noteFingerprint(currentVersion)}`;
    const seen = localStorage.getItem(KEY_SEEN) ?? localStorage.getItem(KEY_LAST_VERSION);
    const pending = localStorage.getItem(KEY_PENDING) === '1';

    localStorage.setItem(KEY_SEEN, token);
    localStorage.setItem(KEY_LAST_VERSION, currentVersion);
    localStorage.removeItem(KEY_PENDING);

    if (pending) return true;
    // 从还没有本功能的老版本升级上来：无已读记录，但本地已有用户数据
    if (seen === null) return HAD_DATA_AT_BOOT;
    return seen !== token;
  } catch {
    return false;
  }
}
