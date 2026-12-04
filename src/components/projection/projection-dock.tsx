/**
 * projection-dock — 投影控件条（嵌入页面布局流）
 *
 * 设计约束（反馈3）：控件必须嵌入面板模块布局、紧贴预览面板底部，
 * 禁止绝对定位 / 悬浮层，确保绝不遮挡任何经文内容。因此本组件以正常
 * 文档流渲染在预览面板下方（console-page 的 flex 列布局中）。
 *
 * 三组控件（从左至右）：
 *   高亮组（左，核心）：已选节数 + 五色 + 下划线 + 清除格式，作用于全部已选经文；
 *   选区/强调组（右）：单选开关 + 强调色（色圈按钮，点击展开调色盘）；
 *   投影组（投影时最右）：黑屏 / 清屏 / 自动滚动 / 打开投影窗口 / 退出投影。
 *   （按反馈精简：去掉「上一节 / 下一节」翻节导航与 ←/→ 快捷键。）
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, CircleOff, Eraser, ExternalLink, Gauge, Palette, Square, Underline, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { type TextHighlight } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PaletteManagerButton } from '@/components/ui/palette-manager-button';
import { usePanelsStore } from '@/stores/use-panels-store';
import { useBibleStore } from '@/stores/use-bible-store';
import { highlightsOf, NO_PANEL, useHighlightsStore, verseKey } from '@/stores/use-highlights-store';
import { suppressSelectionClearFor, useTextSelectionStore } from '@/stores/use-text-selection-store';
import { highlightBg, usePaletteStore } from '@/stores/use-palette-store';
import { useReaderSettingsStore } from '@/stores/use-reader-settings-store';
import { BrowseModeSwitch } from '@/components/reader/browse-mode-switch';

/** 是否运行在 Tauri 桌面端（v2 注入 __TAURI_INTERNALS__） */
const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** 稳定空数组引用 */
const EMPTY_HIGHLIGHTS: TextHighlight[] = [];

export function ProjectionDock() {
  const isProjecting = usePanelsStore((s) => s.isProjecting);
  const blackout = usePanelsStore((s) => s.blackout);
  const cleared = usePanelsStore((s) => s.cleared);
  const autoScroll = usePanelsStore((s) => s.autoScroll);
  const toggleBlackout = usePanelsStore((s) => s.toggleBlackout);
  const clearScreen = usePanelsStore((s) => s.clearScreen);
  const setAutoScroll = usePanelsStore((s) => s.setAutoScroll);
  const paged = useReaderSettingsStore((s) => s.browseMode) === 'paged';
  const stopProjection = usePanelsStore((s) => s.stopProjection);

  const books = useBibleStore((s) => s.books);
  const activeVersionIds = useBibleStore((s) => s.activeVersionIds);

  // ---- 选区 / 强调色状态（工具栏常驻，始终可用） ----
  const singleSelectMode = usePanelsStore((s) => s.singleSelectMode);
  const setSingleSelectMode = usePanelsStore((s) => s.setSingleSelectMode);
  const selectColor = usePanelsStore((s) => s.selectColor);
  const setSelectColor = usePanelsStore((s) => s.setSelectColor);
  const highlightedVerses = usePanelsStore((s) => s.highlightedVerses);
  const hasSel = highlightedVerses.length > 0;
  /** 可自定义色板（管理按钮可逐个调整色圈颜色） */
  const highlightColors = usePaletteStore((s) => s.palettes.highlight);
  const accentColors = usePaletteStore((s) => s.palettes.accent);

  const primary = activeVersionIds[0];
  const activePanelId = usePanelsStore((s) => s.activePanelId);
  const panelId = activePanelId ?? NO_PANEL;
  const byPanel = useHighlightsStore((s) => s.byPanel);
  const highlightsMap = highlightsOf(byPanel, activePanelId);
  const addHighlight = useHighlightsStore((s) => s.add);
  const updateHighlight = useHighlightsStore((s) => s.update);
  const removeHighlight = useHighlightsStore((s) => s.remove);
  const clearPanel = useHighlightsStore((s) => s.clearPanel);
  const clearHighlightedVerses = usePanelsStore((s) => s.clearHighlightedVerses);

  /** 取某节经文长度（用于整节高亮区间判定） */
  const verseLengthOf = (vc: string, b: number, c: number, v: number) => {
    const data = useBibleStore.getState().dataCache[vc];
    const bk = books.find((bb) => bb.id === b);
    const ch = data?.[bk?.osis ?? '']?.[String(c)];
    return ch?.[String(v)]?.length ?? 0;
  };

  /** 光标拖选的字符区间（优先作为高亮目标）；空则退回整节已选经文 */
  const pendingRanges = useTextSelectionStore((s) => s.ranges);
  const hasPending = pendingRanges.length > 0;
  const clearPending = useTextSelectionStore((s) => s.clear);

  /**
   * 点击「高亮 / 下划线」等效果按钮时，仅在 mousedown→click 这一瞬间保住拖选快照
   * （pendingRanges），让 applyHighlight 能读到选区并应用；应用完立即收起焦点。
   * 不做 preventDefault：让原生选区照常折叠（用户要求：加完效果焦点就消失）。
   */
  const keepSelection = () => {
    suppressSelectionClearFor();
  };

  /**
   * 应用格式后收起「选择焦点」：清掉文字选区快照 + 原生选区 + 整节强调色，
   * 但**不动**已写入的高亮/下划线。用户要求：加完效果即取消选择，
   * 这样可以直接去选别的经文，且原来那节的高亮/下划线仍然保留。
   */
  const clearSelectionAfterApply = () => {
    clearPending();
    window.getSelection()?.removeAllRanges();
    clearHighlightedVerses();
  };

  /** 光标拖选的目标区间（按「版本 + 节」定位，逐版本应用） */
  const rangeTargets: { key: string; start: number; end: number }[] = hasPending
    ? pendingRanges.map((r) => ({ key: verseKey(r.versionCode, r.bookId, r.chapter, r.verse), start: r.start, end: r.end }))
    : [];
  const hasTarget = rangeTargets.length > 0 || hasSel;

  /**
   * 整节目标：跨「所有活动译本」同步写入 / 切换。
   * 分屏 / 逐节对照下，同一节会渲染在多个译本上；若只写当前主译本，另一栏就不会出现标注。
   * 这里对每个译本按自身节长度各写一份整节区间（0..len），并统一判定：
   * 任一同节整节标注即视为已存在 → 全局取消；否则全部设为该效果。这样两栏能同开同关。
   */
  const applyVerseLevel = (effect: 'highlight' | 'underline', bg: string | null) => {
    const codes = activeVersionIds.length ? activeVersionIds : primary ? [primary] : [];
    for (const k of highlightedVerses) {
      const [b, c, v] = k.split(':').map(Number);
      const entries = codes.map((vc) => {
        const key = verseKey(vc, b, c, v);
        const len = verseLengthOf(vc, b, c, v);
        const list = highlightsMap[key] ?? EMPTY_HIGHLIGHTS;
        // len===0 = 该译本数据尚未加载：此时写入会产出 0..0 的无效空标注
        // （固定「圣经」面板上还会被持久化），故找不到有效整节标注。
        const whole = len > 0 ? list.find((h) => h.start === 0 && h.end === len) : undefined;
        return { vc, key, len, whole };
      });
      const wholes = entries.filter((e) => e.whole);

      if (effect === 'highlight') {
        const allSame = wholes.length > 0 && wholes.every((e) => e.whole!.color === bg);
        if (allSame) {
          // 再点同色 → 取消所有译本上的整节高亮
          wholes.forEach((e) => removeHighlight(panelId, e.key, e.whole!.id));
        } else {
          for (const e of entries) {
            if (e.whole) {
              if (e.whole.color !== bg) updateHighlight(panelId, e.key, e.whole.id, { color: bg });
            } else if (e.len > 0) {
              // 译本数据未加载（len===0）时跳过，避免写入 0..0 的无效空标注
              addHighlight(panelId, e.key, { start: 0, end: e.len, color: bg, underline: false });
            }
          }
        }
      } else {
        const anyUnderline = wholes.some((e) => e.whole!.underline);
        if (anyUnderline) {
          wholes
            .filter((e) => e.whole!.underline)
            .forEach((e) => {
              if (e.whole!.color) updateHighlight(panelId, e.key, e.whole!.id, { underline: false });
              else removeHighlight(panelId, e.key, e.whole!.id);
            });
        } else {
          for (const e of entries) {
            if (e.whole) updateHighlight(panelId, e.key, e.whole.id, { underline: true });
            else if (e.len > 0) {
              // 译本数据未加载（len===0）时跳过，避免写入 0..0 的无效空标注
              addHighlight(panelId, e.key, { start: 0, end: e.len, color: null, underline: true });
            }
          }
        }
      }
    }
  };

  /** 5 色调色盘：作用于「文字选区」或「整节已选经文」。再点同色 → 取消该高亮（切换） */
  const applyHighlight = (color: string) => {
    if (!primary || !hasTarget) return;
    // 色板存底色 hex，渲染时按固定不透明度叠加（color-mix），不改文字颜色
    const bg = highlightBg(color);
    if (rangeTargets.length > 0) {
      for (const t of rangeTargets) {
        const existing = highlightsMap[t.key] ?? EMPTY_HIGHLIGHTS;
        const tgt = existing.find((h) => h.start === t.start && h.end === t.end);
        if (tgt && tgt.color === bg) removeHighlight(panelId, t.key, tgt.id);
        else if (tgt) updateHighlight(panelId, t.key, tgt.id, { color: bg });
        else addHighlight(panelId, t.key, { start: t.start, end: t.end, color: bg, underline: false });
      }
    } else {
      applyVerseLevel('highlight', bg);
    }
    clearSelectionAfterApply();
  };

  /** 下划线：作用于「文字选区」或「整节已选经文」。再点 → 取消下划线（切换） */
  const applyUnderline = () => {
    if (!primary || !hasTarget) return;
    if (rangeTargets.length > 0) {
      for (const t of rangeTargets) {
        const existing = highlightsMap[t.key] ?? EMPTY_HIGHLIGHTS;
        const tgt = existing.find((h) => h.start === t.start && h.end === t.end);
        if (!tgt) addHighlight(panelId, t.key, { start: t.start, end: t.end, color: null, underline: true });
        else if (tgt.underline) {
          if (tgt.color) updateHighlight(panelId, t.key, tgt.id, { underline: false });
          else removeHighlight(panelId, t.key, tgt.id);
        } else updateHighlight(panelId, t.key, tgt.id, { underline: true });
      }
    } else {
      applyVerseLevel('underline', null);
    }
    clearSelectionAfterApply();
  };

  /** 清除格式：清掉「此页」的全部格式——高亮（含整节 / 选区）、下划线、选中态，并清掉光标选区快照 */
  const clearAllFormats = () => {
    clearPanel(panelId);
    clearHighlightedVerses();
    clearPending();
  };

  /** 本页是否存在任何可清除的格式（高亮桶非空 / 有选中经文 / 有光标选区） */
  const hasAnyFormat =
    highlightedVerses.length > 0 || Object.keys(highlightsMap).length > 0 || hasPending;

  /** 按钮按下态判定用的目标：选区逐版本；整节则展开到所有译本（与跨版本应用保持一致） */
  const stateTargets: { key: string; start: number; end: number }[] = hasPending
    ? rangeTargets
    : hasSel
      ? highlightedVerses.flatMap((k) => {
          const [b, c, v] = k.split(':').map(Number);
          const codes = activeVersionIds.length ? activeVersionIds : primary ? [primary] : [];
          return codes
            .map((vc) => ({ key: verseKey(vc, b, c, v), start: 0, end: verseLengthOf(vc, b, c, v) }))
            .filter((t) => t.end > 0); // 数据未加载（len=0）的译本无有效区间，不参与按下态判定
        })
      : [];

  /** 目标区间是否带下划线 → 按钮按下态 */
  const anyUnderline =
    hasTarget &&
    stateTargets.some((t) => {
      const existing = highlightsMap[t.key] ?? EMPTY_HIGHLIGHTS;
      return existing.some((h) => h.start === t.start && h.end === t.end && h.underline);
    });

  /** 目标区间是否已是某色高亮（全部命中）→ 色圈按下态 */
  const isColorActive = (color: string) => {
    const bg = highlightBg(color);
    return (
      hasTarget &&
      stateTargets.every((t) => {
        const existing = highlightsMap[t.key] ?? EMPTY_HIGHLIGHTS;
        return existing.some((h) => h.start === t.start && h.end === t.end && h.color === bg);
      })
    );
  };

  const [accentOpen, setAccentOpen] = useState(false);

  /**
   * 「未选择经文」强调提示：无选区时点击高亮工具（色圈 / 下划线），
   * 计数 +1 作为动画重播 key，让状态文案抖动 + 短暂变红，提示用户先选经文。
   */
  const [nudge, setNudge] = useState(0);
  const nudgeNoTarget = () => setNudge((n) => n + 1);

  return (
    <div data-projection-dock className="shrink-0 border-t border-border bg-card/40 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {/* ============ 高亮组（左侧，核心工具）：状态胶囊 + 五色一体框 + 下划线 + 清除格式 ============ */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="高亮工具">
          {/* 状态文案胶囊：固定宽度 + 数字等宽（tabular-nums），字数变化不引起右侧控件跳动 */}
          <span
            key={nudge}
            className={cn(
              'inline-flex h-7 w-[7rem] shrink-0 items-center whitespace-nowrap rounded-lg border border-border bg-background px-2.5 text-left text-[11px] tabular-nums text-foreground/70',
              nudge > 0 && 'status-nudge',
            )}
          >
            {hasPending
              ? `已选文字 ${pendingRanges.reduce((a, r) => a + (r.end - r.start), 0)} 字`
              : hasSel
                ? `已选 ${highlightedVerses.length} 节`
                : '未选择经文'}
          </span>
          {/* 取消选区按钮常驻占位（无选区时 invisible 隐藏但仍占位，避免出现/消失引起跳动） */}
          <button
            title="取消文字选区（改回整节高亮）"
            aria-label="取消文字选区"
            onClick={clearPending}
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-ring',
              !hasPending && 'invisible',
            )}
          >
            <CircleOff className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
          {/* 五色高亮一体框：标题区「高亮」+ 五色圈 + 色板管理，整体同浏览方式规范 */}
          <div className="flex h-7 shrink-0 items-center overflow-hidden rounded-lg border border-border bg-background">
            <span className="flex h-full shrink-0 select-none items-center border-r border-border bg-foreground/[0.035] px-2.5 text-[11px] text-muted-foreground">
              高亮
            </span>
            <div className="flex items-center gap-1 px-2">
              {/* 五色高亮：作用于目标区间（光标选区优先，否则整节）；再点同色去掉 */}
              {highlightColors.map((c, i) => (
                <button
                  key={i}
                  title={`高亮 ${i + 1}（${hasPending ? '作用于选区文字' : '作用于已选经文'}；再点同色去掉）`}
                  aria-label={`高亮-${i + 1}`}
                  aria-pressed={isColorActive(c)}
                  onMouseDown={keepSelection}
                  onClick={() => (hasTarget ? applyHighlight(c) : nudgeNoTarget())}
                  className={cn(
                    'h-5 w-5 shrink-0 rounded-full ring-1 ring-inset ring-black/10 transition-transform hover:scale-115 focus-ring',
                    !hasTarget && 'opacity-40',
                    isColorActive(c) && 'ring-2 ring-offset-1 ring-offset-card ring-foreground/70',
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
              {/* 色板管理：彩虹圆圈 + 齿轮，逐个调整色圈颜色 */}
              <PaletteManagerButton palette="highlight" side="top" />
            </div>
          </div>
          {/* 下划线：带边框独立控件 */}
          <button
            title={`下划线（${hasPending ? '作用于选区文字' : '作用于已选经文'}；再点去掉）`}
            aria-label="下划线"
            aria-pressed={anyUnderline}
            onMouseDown={keepSelection}
            onClick={() => (hasTarget ? applyUnderline() : nudgeNoTarget())}
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background transition-colors hover:bg-foreground/5 hover:text-foreground focus-ring',
              !hasTarget && 'opacity-40',
              anyUnderline ? 'bg-accent/15 text-accent' : 'text-muted-foreground',
            )}
          >
            <Underline className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
          {/* 清除此页所有格式：高亮（整节 / 选区）、下划线、选中态 */}
          <button
            title="清除此页所有格式（高亮、下划线、选中）"
            aria-label="清除格式"
            disabled={!hasAnyFormat}
            onClick={clearAllFormats}
            className="flex h-7 shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-2 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-ring disabled:opacity-40 disabled:pointer-events-none"
          >
            <Eraser className="h-3.5 w-3.5" strokeWidth={1.8} />
            清除格式
          </button>
        </div>

        {/* ============ 右侧：单选模式 + 强调色 + 浏览方式，统一一体框规范 ============ */}
        <div className="ml-auto flex flex-wrap items-center gap-x-2 gap-y-2">
          {/* 单选 / 多选模式：带边框独立控件 */}
          <button
            title="单选模式：点击只选中一节（选择别的节原强调色消失）；关闭为多选"
            aria-pressed={singleSelectMode}
            onClick={() => setSingleSelectMode(!singleSelectMode)}
            className={cn(
              'flex h-7 shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-2 text-[11px] font-medium transition-colors focus-ring',
              singleSelectMode ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground',
            )}
          >
            {/* 圆形复选框：描边沿用按钮外框的 border 色，未选中也常显；选中后填勾，勾跟随文字色 */}
            <span
              aria-hidden
              className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-border transition-colors"
            >
              {singleSelectMode && <Check className="h-2.5 w-2.5" strokeWidth={3.2} />}
            </span>
            单选
          </button>
          {/* 强调色一体框：标题区「强调色」+ 色圈，整体同浏览方式规范。
              注意：调色盘是内部绝对定位面板，故此处不用 overflow-hidden。 */}
          <div className="relative flex h-7 shrink-0 items-center rounded-lg border border-border bg-background">
            <span className="flex h-full shrink-0 select-none items-center rounded-l-lg border-r border-border bg-foreground/[0.035] px-2.5 text-[11px] text-muted-foreground">
              强调色
            </span>
            <div className="flex items-center px-2">
              <button
                title="强调色（选中经文颜色，点击展开）"
                aria-label="强调色"
                aria-expanded={accentOpen}
                onClick={() => setAccentOpen((o) => !o)}
                className="flex h-6 w-6 items-center justify-center rounded-full ring-1 ring-inset ring-black/15 transition-transform hover:scale-110 focus-ring"
                style={{ backgroundColor: selectColor }}
              >
                <ChevronDown className="h-3 w-3 text-white/85 mix-blend-difference" strokeWidth={3} />
              </button>
            </div>
            {accentOpen && (
              <>
                {/* 点击空白处关闭 */}
                <div className="fixed inset-0 z-40" onClick={() => setAccentOpen(false)} />
                <div className="absolute bottom-full right-0 z-50 mb-2 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-lg">
                  <Palette className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.8} />
                  {accentColors.map((c, i) => (
                    <button
                      key={i}
                      title={`强调色 ${c}`}
                      aria-label={`强调色-${c}`}
                      onMouseDown={keepSelection}
                      onClick={() => {
                        setSelectColor(c);
                        setAccentOpen(false);
                      }}
                      className="h-5 w-5 rounded-full ring-1 ring-inset ring-black/10 transition-transform hover:scale-115 focus-ring"
                      style={{
                        backgroundColor: c,
                        outline: selectColor.toLowerCase() === c.toLowerCase() ? '2px solid hsl(var(--foreground) / 0.55)' : undefined,
                      }}
                    />
                  ))}
                  {/* 色板管理：逐个调整强调色圈（取代原「自定义」取色按钮） */}
                  <PaletteManagerButton palette="accent" side="top" />
                </div>
              </>
            )}
          </div>
          {/* 浏览方式：一体框分段控件，靠右 */}
          <BrowseModeSwitch />
        </div>

        {/* ============ 投影组（投影时显示，最右侧） ============ */}
        {isProjecting && (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              正在投影
            </span>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={blackout}
              className={cn(
                'gap-1.5 rounded-xl',
                blackout &&
                  'border-red-500/40 bg-red-500/10 text-red-400 hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-400',
              )}
              onClick={toggleBlackout}
            >
              <CircleOff className="h-3.5 w-3.5" />
              黑屏
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={cleared}
              className={cn(
                'gap-1.5 rounded-xl',
                cleared &&
                  'border-accent/40 bg-accent/10 text-accent hover:border-accent/50 hover:bg-accent/15 hover:text-accent',
              )}
              onClick={clearScreen}
            >
              <Eraser className="h-3.5 w-3.5" />
              清屏
            </Button>
            {/* 自动滚动 5 档 */}
            <div className="flex items-center gap-1.5 rounded-xl bg-muted/50 px-2.5 py-1">
              <Gauge className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.8} />
              {[1, 2, 3, 4, 5].map((speed) => (
                <button
                  key={speed}
                  title={paged ? '翻页模式下不使用自动滚动' : `自动滚动 ${speed} 档${autoScroll === speed ? '（点击停止）' : ''}`}
                  aria-label={`自动滚动-${speed}`}
                  disabled={paged}
                  onClick={() => setAutoScroll(autoScroll === speed ? 0 : speed)}
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-medium transition-all focus-ring disabled:cursor-not-allowed disabled:opacity-30',
                    autoScroll === speed
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-foreground/[0.06] text-muted-foreground hover:bg-foreground/10 hover:text-foreground',
                  )}
                >
                  {speed}
                </button>
              ))}
            </div>
            {/* 打开投影窗口：仅网页预览显示（浏览器里以新标签页打开 /output）。
                桌面端投影窗口由 Tauri 动态创建（WebviewWindow），无需此入口，故隐藏。 */}
            {!isTauri() && (
              <Link
                to="/output"
                target="_blank"
                rel="noreferrer"
                className="flex h-8 items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-medium text-accent-foreground shadow-sm transition-opacity hover:opacity-90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                打开投影窗口
              </Link>
            )}
            <Button variant="ghost" size="sm" className="gap-1.5 rounded-xl text-muted-foreground" onClick={stopProjection}>
              <Square className="h-3 w-3" />
              退出投影
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
