/**
 * app-settings-popover — 右下角「设置」悬浮小窗（多分类菜单）
 *
 * 分类（顶部横向目录，macOS System Settings 风格）：
 *   - 快捷键：列出全部快捷键动作，支持自定义 / 单个重置 / 恢复默认；
 *   - 软件版本：当前版本号 + 打开 GitHub 仓库 / 打开网页版。
 *
 * 挂载于 PanelBar 最右端（右下角），弹窗向上弹出。左侧还有「更新」按钮（UpdateButton）。
 */

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Github, Globe, Info, Keyboard, Loader2, RefreshCw, RotateCcw, Settings, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useShortcutsStore } from '@/stores/use-shortcuts-store';
import { useUpdaterStore } from '@/stores/use-updater-store';
import {
  SHORTCUT_ACTIONS,
  eventToShortcut,
  formatShortcut,
  type ShortcutActionId,
} from '@/lib/shortcuts';
import { GITHUB_REPO_URL, WEB_APP_URL, getAppVersion, openExternal } from '@/lib/app-info';
import { CHANGELOG } from '@/lib/changelog';
import { checkForUpdate } from '@/lib/app-updater';

type TabId = 'shortcuts' | 'about';

const TABS: { id: TabId; label: string; icon: typeof Keyboard }[] = [
  { id: 'shortcuts', label: '快捷键', icon: Keyboard },
  { id: 'about', label: '软件版本', icon: Info },
];

export function AppSettingsPopover() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>('shortcuts');

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 rounded-lg" aria-label="设置" title="设置">
          <Settings className="h-3.5 w-3.5" />
          设置
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={10}
        className="glass-strong scrollbar-thin max-h-[min(72vh,32rem)] w-[23rem] overflow-y-auto rounded-[12px] p-0"
      >
        {/* 标题栏 + 横向目录 */}
        <div className="sticky top-0 z-10 border-b border-border backdrop-blur">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide">
              <Settings className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} />
              设置
            </span>
            <button
              onClick={() => setOpen(false)}
              aria-label="关闭设置"
              className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-ring"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-1 px-3 pb-2.5" role="tablist" aria-label="设置目录">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[6px] text-xs font-medium transition-all focus-ring',
                  tab === t.id
                    ? 'bg-card text-foreground shadow-[0_1px_3px_hsl(var(--foreground)/0.12),0_0_0_0.5px_hsl(var(--foreground)/0.06)]'
                    : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
                )}
              >
                <t.icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 内容 */}
        <div className="px-4 py-3">
          {tab === 'shortcuts' && <ShortcutsTab />}
          {tab === 'about' && <AboutTab />}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ============================ 快捷键分类 ============================ */

function ShortcutsTab() {
  const bindings = useShortcutsStore((s) => s.bindings);
  const setBinding = useShortcutsStore((s) => s.setBinding);
  const resetBinding = useShortcutsStore((s) => s.resetBinding);
  const resetAll = useShortcutsStore((s) => s.resetAll);

  const [recording, setRecording] = useState<ShortcutActionId | null>(null);

  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecording(null);
        return;
      }
      const keys = eventToShortcut(e);
      if (keys) {
        setBinding(recording, keys);
        setRecording(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recording, setBinding]);

  useEffect(() => {
    if (!recording) return;
    const t = window.setTimeout(() => setRecording(null), 3000);
    return () => window.clearTimeout(t);
  }, [recording]);

  return (
    <>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] leading-relaxed text-muted-foreground/70">
          点「自定义」后按下新组合键绑定；Esc 取消。立即生效。
        </p>
        <button
          onClick={resetAll}
          className="flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-ring"
          title="恢复全部默认快捷键"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
          恢复默认
        </button>
      </div>

      <div className="space-y-1.5">
        {SHORTCUT_ACTIONS.map((a) => {
          const isRec = recording === a.id;
          return (
            <div
              key={a.id}
              className={cn(
                'flex items-center justify-between rounded-md px-2.5 py-2 transition-colors',
                isRec ? 'bg-accent/[0.08] ring-1 ring-inset ring-accent/30' : 'hover:bg-foreground/[0.04]',
              )}
            >
              <span className="text-[13px] text-foreground/85">{a.label}</span>
              <span className="flex items-center gap-1.5">
                <kbd
                  className={cn(
                    'min-w-[3rem] rounded border px-1.5 py-0.5 text-center text-[11px] font-medium tabular-nums',
                    isRec
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-border bg-foreground/[0.03] text-foreground/75',
                  )}
                >
                  {isRec ? '按下新键…' : formatShortcut(bindings[a.id])}
                </kbd>
                <button
                  onClick={() => setRecording(isRec ? null : a.id)}
                  className={cn(
                    'flex h-6 items-center rounded-md px-2 text-[11px] transition-colors focus-ring',
                    isRec ? 'text-accent' : 'text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground',
                  )}
                >
                  {isRec ? '取消' : '自定义'}
                </button>
                <button
                  onClick={() => resetBinding(a.id)}
                  aria-label={`重置 ${a.label}`}
                  title="重置为默认"
                  className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/60 transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-ring"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ============================ 软件版本分类 ============================ */

function AboutTab() {
  const [version, setVersion] = useState('…');
  const [showHistory, setShowHistory] = useState(false);
  const lastCheck = useUpdaterStore((s) => s.lastCheck);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    void getAppVersion().then(setVersion);
  }, []);

  // 网页版没有自动更新，相关 UI 一律不渲染
  const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

  /** 手动检查：结果写回全局状态，成功后右下角会出现「更新」按钮 */
  const runCheck = async () => {
    setChecking(true);
    const r = await checkForUpdate();
    const s = useUpdaterStore.getState();
    s.setLastCheck(r);
    s.setUpdate(r.status === 'update' ? r.update : null);
    setChecking(false);
  };

  /** 只在有实际结果时给一行提示；网页版不显示 */
  const checkHint = (() => {
    if (!isDesktop || !lastCheck) return null;
    switch (lastCheck.status) {
      case 'update':
        return `发现新版本 v${lastCheck.version}，点右下角「更新」安装。`;
      case 'latest':
        return '已是最新版本。';
      case 'error':
        return lastCheck.message;
      default:
        return null;
    }
  })();

  const checkFailed = lastCheck?.status === 'error';

  // 点击版本号进入更新历史视图
  if (showHistory) {
    return (
      <div className="space-y-2">
        <button
          onClick={() => setShowHistory(false)}
          className="flex items-center gap-1 rounded-md px-1 py-0.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground focus-ring"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          返回
        </button>
        <p className="px-1 text-[11px] leading-relaxed text-muted-foreground/70">
          每个版本的更新内容，按时间从新到旧排列。
        </p>
        <div className="space-y-2">
          {CHANGELOG.map((note, i) => {
            const current = `v${note.version}` === `v${version}`;
            return (
              <div
                key={note.version}
                className={cn(
                  'rounded-[10px] p-3 ring-1 ring-inset',
                  current ? 'bg-accent/[0.07] ring-accent/35' : 'bg-foreground/[0.035] ring-foreground/[0.06]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <span className="text-[13px] font-semibold tabular-nums text-foreground/90">v{note.version}</span>
                    {current && (
                      <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">当前版本</span>
                    )}
                    {i === 0 && !current && (
                      <span className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] text-muted-foreground">最新</span>
                    )}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground/70">{note.date}</span>
                </div>
                <p className="mt-1 text-[11px] font-medium text-foreground/75">{note.title}</p>
                <ul className="mt-2 space-y-1.5">
                  {note.highlights.map((h, j) => (
                    <li key={j} className="flex gap-2 text-[11px] leading-relaxed text-muted-foreground">
                      <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-accent/60" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* 当前版本：点击查看更新历史；桌面版在右侧直接放「检查更新」 */}
      <div className="rounded-[10px] bg-foreground/[0.035] ring-1 ring-inset ring-foreground/[0.06]">
        <div className="flex items-center gap-2 px-3 py-2.5">
          <button
            onClick={() => setShowHistory(true)}
            title="查看更新历史"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left focus-ring"
          >
            <span className="shrink-0 text-[13px] text-foreground/85">当前版本</span>
            <span className="tabular-nums text-xs text-muted-foreground">v{version}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
          </button>
          {isDesktop && (
            <button
              onClick={() => void runCheck()}
              disabled={checking}
              title="立即检查是否有新版本"
              className="flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-ring disabled:opacity-60"
            >
              {checking ? (
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.8} />
              ) : (
                <RefreshCw className="h-3 w-3" strokeWidth={1.8} />
              )}
              检查更新
            </button>
          )}
        </div>
        {checkHint && (
          <p
            className={cn(
              'px-3 pb-2 text-[11px] leading-relaxed',
              checkFailed ? 'text-accent/85' : 'text-muted-foreground/70',
            )}
          >
            {checkHint}
          </p>
        )}
      </div>

      {/* 外链 */}
      <div className="space-y-1.5">
        <AboutLink
          icon={Github}
          title="打开 GitHub 仓库"
          desc="查看源码、反馈问题、下载最新安装包"
          onClick={() => openExternal(GITHUB_REPO_URL)}
        />
        <AboutLink
          icon={Globe}
          title="打开网页版"
          desc="无需安装，在浏览器中使用（保留投影窗口预览）"
          onClick={() => openExternal(WEB_APP_URL)}
        />
      </div>

      {isDesktop && (
        <p className="px-0.5 pt-1 text-[11px] leading-relaxed text-muted-foreground/60">
          更新源在 GitHub，国内网络需要开启代理；检查失败时多为网络原因，可换代理后重试。
        </p>
      )}
    </div>
  );
}

function AboutLink({
  icon: Icon,
  title,
  desc,
  onClick,
}: {
  icon: typeof Github;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[10px] bg-foreground/[0.035] px-3 py-2.5 text-left ring-1 ring-inset ring-foreground/[0.06] transition-colors hover:bg-foreground/[0.06] focus-ring"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-foreground/85">{title}</span>
        <span className="block truncate text-[11px] text-muted-foreground/70">{desc}</span>
      </span>
    </button>
  );
}
