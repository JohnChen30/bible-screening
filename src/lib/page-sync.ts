/**
 * page-sync.ts — 主控台 → 投影窗口 的翻页同步（轻量通道）
 *
 * 与 scroll-sync.ts 同构：只用一条独立通道传 {index, page, anchor}，
 * 不经过 projection payload，避免每翻一页都触发投影窗全量重渲染。
 *
 * 主控台唯一广播（isMirror=false），投影窗只应用（isMirror=true）；
 * 投影窗后开时主动请求一次当前页，避免停在默认第 1 页。
 */

import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';

export interface PageMessage {
  index: number;
  page: number;
  anchor: string | null;
}

type PageHandler = (msg: PageMessage) => void;

const CHANNEL = 'bible-projection-page';
const PING = '__page_sync_request__';

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

let bc: BroadcastChannel | null = null;
function getBroadcast(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!bc) bc = new BroadcastChannel(CHANNEL);
  return bc;
}

/** 最近一次页状态（投影窗请求时重放） */
const lastPage = new Map<number, PageMessage>();
/** 广播源注册：收到投影窗拉取请求时重播当前页 */
const sources = new Set<() => void>();
let pingBound = false;

function publish(msg: PageMessage): void {
  if (isTauri()) {
    void emit(CHANNEL, msg);
    return;
  }
  getBroadcast()?.postMessage(msg);
}

/** 主控台翻页时广播 */
export function publishPage(index: number, page: number, anchor: string | null): void {
  const msg = { index, page, anchor };
  lastPage.set(index, msg);
  publish(msg);
}

/** 投影窗订阅页状态 */
export function onPage(handler: PageHandler): () => void {
  if (isTauri()) {
    let unlisten: UnlistenFn | undefined;
    let cancelled = false;
    listen<PageMessage>(CHANNEL, (event) => handler(event.payload)).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }
  const channel = getBroadcast();
  if (!channel) return () => {};
  const listener = (e: MessageEvent) => {
    const d = e.data as PageMessage | null;
    if (!d || typeof d.page !== 'number' || PING in (d as unknown as object)) return;
    handler(d);
  };
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}

/** 主控台注册：响应投影窗的当前页拉取 */
export function registerPageSource(replay: () => void): () => void {
  sources.add(replay);
  if (!pingBound) {
    pingBound = true;
    onPageSyncRequest(() => {
      for (const r of sources) r();
    });
  }
  return () => sources.delete(replay);
}

/** 投影窗主动请求当前页 */
export function requestPageSync(): void {
  if (isTauri()) {
    void emit(PING, {});
    return;
  }
  getBroadcast()?.postMessage({ [PING]: true });
}

/** 监听拉取请求 */
export function onPageSyncRequest(handler: () => void): () => void {
  if (isTauri()) {
    let unlisten: UnlistenFn | undefined;
    let cancelled = false;
    listen<unknown>(PING, () => handler()).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }
  const channel = getBroadcast();
  if (!channel) return () => {};
  const listener = (e: MessageEvent) => {
    const d = e.data as Record<string, unknown> | null;
    if (d && PING in d) handler();
  };
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}

/** 读取本窗口已知页状态（投影窗请求前的兜底） */
export function getLastPage(index: number): PageMessage | undefined {
  return lastPage.get(index);
}
