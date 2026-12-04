/**
 * browse-mode — 滚动 / 翻页浏览方式的统一切换入口
 *
 * 顶栏按钮、底部控件条、设置面板共用同一套逻辑：
 * 切换前保存当前视口顶部那一节作为锚点，切换后回到同一节；
 * 分屏对照不支持翻页，保持滚动并给出提示。
 */

import { useBibleStore } from '@/stores/use-bible-store';
import { useReaderSettingsStore, type BrowseMode } from '@/stores/use-reader-settings-store';
import { setPendingAnchor, usePageStore } from '@/stores/use-page-store';

export const PAGE_NOTICE_EVENT = 'bible-page-notice';

/** 在任何位置发出一条简短提示，由主控台画布下方统一显示 */
export function notifyPage(msg: string): void {
  window.dispatchEvent(new CustomEvent<string>(PAGE_NOTICE_EVENT, { detail: msg }));
}

/**
 * 切换浏览方式。
 * @returns 是否真的切换成功（分屏下切翻页返回 false）
 */
export function switchBrowseMode(target: BrowseMode): boolean {
  const host =
    document.querySelector<HTMLElement>('[data-paged-viewport]') ??
    document.querySelector<HTMLElement>('[data-passage-viewport]') ??
    document.querySelector<HTMLElement>('.scrollbar-thin.overflow-y-auto');
  const first = host?.querySelector<HTMLElement>('[data-vmeta]');
  const vm = first?.getAttribute('data-vmeta');
  setPendingAnchor(vm ? vm.split(':').slice(0, 3).join(':') : null);

  const settings = useReaderSettingsStore.getState();
  if (target === 'paged') {
    if (useBibleStore.getState().compareMode === 'split') {
      notifyPage('分屏对照暂不支持翻页，已保持滚动');
      return false;
    }
    settings.set('browseMode', 'paged');
  } else {
    usePageStore.getState().reset();
    settings.set('browseMode', 'scroll');
  }
  return true;
}
