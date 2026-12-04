/**
 * use-page-store — 翻页浏览模式的页状态（主控台唯一驱动源）
 *
 * 只保存「当前页 / 总页数 / 章名 / 锚点节」，供画布外侧的箭头与页脚读取。
 * 正文的排版与渲染仍由 PassageView / PagedView 负责，本 store 不参与经文数据。
 */

import { create } from 'zustand';

export interface PageState {
  /** 章内页索引（0 起） */
  page: number;
  /** 本章总页数 */
  pageCount: number;
  /** 页脚左侧章名（随当前页更新） */
  chapterLabel: string;
  /** 当前页起始节锚点：bookId:chapter:verse，重排后据此跳回原节所在页 */
  anchor: string | null;
  setPage: (page: number) => void;
  setMeta: (pageCount: number, chapterLabel: string) => void;
  setAnchor: (anchor: string | null) => void;
  reset: () => void;
}

export const usePageStore = create<PageState>((set) => ({
  page: 0,
  pageCount: 1,
  chapterLabel: '',
  anchor: null,
  setPage: (page) => set({ page: Math.max(0, page) }),
  setMeta: (pageCount, chapterLabel) => set({ pageCount: Math.max(1, pageCount), chapterLabel }),
  setAnchor: (anchor) => set({ anchor }),
  reset: () => set({ page: 0, pageCount: 1, chapterLabel: '', anchor: null }),
}));

/**
 * 跨「滚动 ↔ 翻页」切换的临时锚点：切换时组件会重挂载，
 * 用模块级变量把视口顶部那一节带到新视图，切换后立刻消费清空。
 */
let pendingAnchor: string | null = null;
export const setPendingAnchor = (a: string | null) => { pendingAnchor = a; };
export const takePendingAnchor = (): string | null => {
  const a = pendingAnchor;
  pendingAnchor = null;
  return a;
};
