/**
 * paged-view — 翻页浏览视图（三屏共用）
 *
 * 用 CSS 多栏做分页：内容按「一栏 = 一页」布进等高列容器，翻页用淡入淡出过渡。
 * 断行断页交给浏览器，字号 / 行距 / 边距 / 画布尺寸变化后自动重排，不需要手工测量每行高度。
 *
 * 页索引同步：主控台（isMirror=false）广播到投影窗；投影窗只应用不广播。
 * 重排锚定：重排前记录当前页起始节，重排后跳回包含该节的页，避免换字号后跳回章首。
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { getLastPage, onPage, publishPage, registerPageSource, requestPageSync, type PageMessage } from '@/lib/page-sync';
import { takePendingAnchor, usePageStore } from '@/stores/use-page-store';
import { useReaderSettingsStore } from '@/stores/use-reader-settings-store';
import type { CompareMode } from '@/lib/types';
import type { MutableRefObject } from 'react';
import {
  makeTitleBlock,
  ParaBlock,
  VerseBlock,
  type FlatItem,
  type PassageTypography,
} from './passage-view';

export type PageAnimation = 'fade';

interface PagedViewProps {
  flat: FlatItem[];
  typography: PassageTypography;
  mode: CompareMode;
  /** 布局指纹：任何影响分页的设置变化都据此重排 */
  layoutKey: string;
  /** 页脚章名候选：key = bookId:chapter */
  chapterSources: { key: string; label: string }[];
  animation: PageAnimation;
  interactive?: boolean;
  highlightedVerses?: string[];
  highlightVersionCodes?: string[];
  selectColor?: string;
  panelId?: string | null;
  onToggleHighlight?: (verse: number, bookId?: number, chapter?: number) => void;
  /** 投影窗 = true：只接收页索引，不广播 */
  isMirror?: boolean;
  /** 主控台把滚动容器 ref 传进来，供选区捕获/复制浮条使用 */
  hostRef?: MutableRefObject<HTMLDivElement | null>;
  className?: string;
}

/** 从 vmeta（bookId:chapter:verse:versionCode）取前三段作为锚点 */
function vmetaAnchor(s: string | null): string | null {
  if (!s) return null;
  return s.split(':').slice(0, 3).join(':') || null;
}

export function PagedView({
  flat,
  typography: t,
  mode,
  layoutKey,
  chapterSources,
  interactive = false,
  highlightedVerses = [],
  highlightVersionCodes,
  selectColor,
  panelId,
  onToggleHighlight,
  isMirror = false,
  hostRef,
  className,
}: PagedViewProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const storePage = usePageStore((s) => s.page);
  const [mirrorPage, setMirrorPage] = useState(0);
  // 主控台统一以 store 为页索引源（箭头 / 页脚 / 正文共用）；投影窗用局部索引接收广播。
  const page = isMirror ? mirrorPage : storePage;
  const setPage = useCallback(
    (p: number) => {
      if (isMirror) setMirrorPage(p);
      else usePageStore.getState().setPage(p);
    },
    [isMirror],
  );
  const fadeMs = useReaderSettingsStore((s) => s.pageFadeMs);
  const [count, setCount] = useState(1);
  const chapterRef = useRef(chapterSources[0]?.label ?? '');
  chapterRef.current = chapterSources[0]?.label ?? '';
  const pageRef = useRef(0);
  const setHost = useCallback((node: HTMLDivElement | null) => {
    viewportRef.current = node;
    if (hostRef) hostRef.current = node;
  }, [hostRef]);
  const anchorRef = useRef<string | null>(null);
  pageRef.current = page;

  /* ---------- 投影窗：应用主控台页索引 ---------- */
  useEffect(() => {
    if (!isMirror) return;
    const apply = (m: PageMessage) => {
      if (m.index !== 0) return;
      anchorRef.current = m.anchor ?? anchorRef.current;
      setPage(Math.min(m.page, Math.max(0, count - 1)));
    };
    const off = onPage(apply);
    const last = getLastPage(0);
    if (last) apply(last);
    requestPageSync();
    return off;
  }, [isMirror, count]);

  /* ---------- 分页测量 / 重排锚定 ---------- */
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const tr = trackRef.current;
    if (!vp || !tr) return;
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const w = vp.clientWidth;
      if (w <= 0) return;
      // 一栏 = 一页；列间距为 0，每行的左右 padding 天然成为页内边距
      tr.style.columnWidth = `${w}px`;
      tr.style.columnGap = '0px';
      const trRect = tr.getBoundingClientRect();
      const sentinel = tr.querySelector<HTMLElement>('[data-page-sentinel]');
      let pages = 1;
      if (sentinel) {
        const off = sentinel.getBoundingClientRect().left - trRect.left;
        pages = Math.max(1, Math.round(off / w) + 1);
      }
      setCount((prev) => (prev === pages ? prev : pages));

      const pending = takePendingAnchor();
      const anchor = pending ?? anchorRef.current ?? usePageStore.getState().anchor;
      let next = Math.min(pageRef.current, pages - 1);
      if (anchor) {
        const m = /^(\d+):(\d+):(\d+)/.exec(anchor);
        if (m) {
          const el =
            tr.querySelector<HTMLElement>(`[data-vmeta^="${m[1]}:${m[2]}:${m[3]}:"]`) ??
            tr.querySelector<HTMLElement>(`[data-verse="${m[3]}"]`);
          if (el) {
            const x = el.getBoundingClientRect().left - trRect.left;
            next = Math.min(Math.max(0, Math.round(x / w)), pages - 1);
          }
        }
      }
      if (next !== pageRef.current) setPage(next);
      if (!isMirror) {
        const st = usePageStore.getState();
        if (st.pageCount !== pages || st.chapterLabel !== chapterRef.current) st.setMeta(pages, chapterRef.current);
      }
    };

    measure();
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [flat, layoutKey, isMirror, chapterSources]);

  /* ---------- PPT 式淡入淡出：新页带不透明背景从透明淡入盖住旧页 ----------
     底层旧页始终完整显示，新页层 opacity 0→1 交叉过渡；
     因为新页背景不透明，文字不会消失后再出现（不闪），也不会两层半透明重影。 */
  const animPageRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const tr = trackRef.current;
    const vp = viewportRef.current;
    if (!tr || !vp) return;
    const w = vp.clientWidth || 1;
    const old = animPageRef.current;
    animPageRef.current = page;

    const land = () => {
      tr.style.transition = 'none';
      tr.style.opacity = '1';
      tr.style.transform = `translate3d(${-page * w}px, 0, 0)`;
    };
    if (old === null || old === page || fadeMs <= 0) {
      land();
      return undefined;
    }

    // 底层真实 track 停在旧页，作为淡入期间的底图。
    tr.style.transition = 'none';
    tr.style.opacity = '1';
    tr.style.transform = `translate3d(${-old * w}px, 0, 0)`;

    const vs = getComputedStyle(vp);
    const layer = document.createElement('div');
    layer.setAttribute('data-page-fade', '');
    layer.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:100%;overflow:hidden;z-index:2;pointer-events:none;opacity:0;background-color:${vs.backgroundColor};background-image:${vs.backgroundImage};`;
    const snap = tr.cloneNode(true) as HTMLElement;
    snap.removeAttribute('id');
    snap.style.cssText += `;position:absolute;left:0;top:0;width:${Math.max(count, page + 1) * w}px;height:100%;transform:translate3d(${-page * w}px,0,0);`;
    layer.appendChild(snap);
    vp.appendChild(layer);

    const raf = requestAnimationFrame(() => {
      layer.style.transition = `opacity ${fadeMs}ms ease-in-out`;
      layer.style.opacity = '1';
    });
    const doneTimer = window.setTimeout(() => {
      land();
      layer.remove();
    }, fadeMs + 30);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(doneTimer);
      layer.remove();
    };
  }, [page, fadeMs, count]);

  /* ---------- 锚点捕获 + 广播 ---------- */
  const captureAnchor = useCallback((p: number): string | null => {
    const tr = trackRef.current;
    const vp = viewportRef.current;
    if (!tr || !vp) return null;
    const w = vp.clientWidth;
    const trRect = tr.getBoundingClientRect();
    const els = Array.from(tr.querySelectorAll<HTMLElement>('[data-vmeta]'));
    const first = els.find((el) => {
      const x = el.getBoundingClientRect().left - trRect.left;
      return x >= p * w - 2 && x < (p + 1) * w;
    });
    const a = vmetaAnchor(first?.getAttribute('data-vmeta') ?? null);
    anchorRef.current = a;
    if (a) {
      const m = /^(\d+):(\d+):/.exec(a);
      if (m) {
        const src = chapterSources.find((c) => c.key === `${m[1]}:${m[2]}`);
        if (src) chapterRef.current = src.label;
      }
    }
    return a;
  }, [chapterSources]);

  useEffect(() => {
    if (isMirror) return;
    const anchor = captureAnchor(page);
    usePageStore.getState().setAnchor(anchor);
    const st = usePageStore.getState();
    if (st.pageCount !== count || st.chapterLabel !== chapterRef.current) st.setMeta(count, chapterRef.current);
    publishPage(0, page, anchor);
    return registerPageSource(() => publishPage(0, pageRef.current, anchorRef.current));
  }, [page, count, isMirror, captureAnchor]);

  /* ---------- 交互：翻页热键 / 滚轮 / 触摸 ---------- */
  useEffect(() => {
    if (isMirror || !interactive) return;
    const el = viewportRef.current;
    if (!el) return;
    const go = (delta: number) => {
      const next = Math.min(Math.max(pageRef.current + delta, 0), Math.max(0, count - 1));
      if (next !== pageRef.current) setPage(next);
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (target?.closest?.('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(1); }
      else if (e.key === 'Home') { e.preventDefault(); setPage(0); }
      else if (e.key === 'End') { e.preventDefault(); setPage(Math.max(0, count - 1)); }
    };
    let acc = 0;
    let at = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = Date.now();
      if (now - at < 350) return;
      acc += e.deltaY;
      if (Math.abs(acc) > 60) {
        go(acc > 0 ? 1 : -1);
        acc = 0;
        at = now;
      }
    };
    let tx = 0, ty = 0;
    const onTouchStart = (e: TouchEvent) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; };
    const onTouchEnd = (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      // 已有文字选区时不翻页，避免与拖选打架
      if (window.getSelection()?.isCollapsed === false) return;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [interactive, isMirror, count]);

  const hCodes = highlightVersionCodes ?? [];
  const rowProps = {
    typography: t,
    stacked: mode === 'verse' && hCodes.length > 1,
    interactive,
    highlightedVerses,
    highlightVersionCodes: hCodes,
    selectColor,
    panelId,
    onToggleHighlight,
  };

  return (
    <div
      ref={setHost}
      data-paged-viewport
      data-page={page}
      data-pages={count}
      data-mirror={String(isMirror)}
      className={cn('paged-viewport relative min-h-0 flex-1 overflow-hidden', `paper-${t.texture}`, className)}
    >
      {/* pinned 标题由 PassageView 渲染在翻页区之外，保证栏高 = 视口高 */}
      <div ref={trackRef} className="paged-track" style={{ height: '100%' }}>
        <div className="w-full" style={{ maxWidth: 'none', textAlign: t.verseAlign ?? 'left' }}>
          {flat.map((it) => {
            if (it.type === 'title') {
              return (
                <div key={it.key} data-passage-row className="mx-auto w-full" style={{ maxWidth: 'none' }}>
                  {makeTitleBlock(it.title, it.titleMode, t)}
                </div>
              );
            }
            if (it.type === 'divider') {
              return (
                <div
                  key={it.key}
                  data-passage-row
                  className="passage-divider relative"
                  style={{ marginLeft: 'var(--reader-pad)', marginRight: 'var(--reader-pad)' }}
                />
              );
            }
            return (
              <div
                key={it.key}
                data-passage-row
                style={{ display: 'flow-root', paddingLeft: 'var(--reader-pad)', paddingRight: 'var(--reader-pad)' }}
              >
                {it.row.kind === 'verse' ? (
                  <VerseBlock row={it.row} {...rowProps} />
                ) : (
                  <ParaBlock row={it.row} {...rowProps} />
                )}
              </div>
            );
          })}
        </div>
        <span data-page-sentinel aria-hidden style={{ display: 'inline-block', width: 0, height: 0 }} />
      </div>
    </div>
  );
}
