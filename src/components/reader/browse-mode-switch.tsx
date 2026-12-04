/**
 * browse-mode-switch — 底部控件条的一体框浏览方式切换
 *
 * 与底栏其他控件同一规范：左侧「浏览方式」标题区 + 右侧两键分段控件，
 * 整体包在一个带边框的圆角框里。文字在左、图标在右，两个选项常驻显示，
 * 点击后高亮块滑到另一侧。翻页键点开后弹出动画时长设置（淡入淡出）。
 */

import { useState } from 'react';
import { BookOpen, ScrollText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { switchBrowseMode } from '@/lib/browse-mode';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useReaderSettingsStore } from '@/stores/use-reader-settings-store';

const ITEMS = [
  { value: 'scroll', label: '滚动', icon: ScrollText },
  { value: 'paged', label: '翻页', icon: BookOpen },
] as const;

/** 翻页过渡档位（毫秒）：0 = 无动画 */
const FADE_STEPS = [
  { ms: 0, label: '无动画' },
  { ms: 120, label: '120' },
  { ms: 240, label: '240' },
  { ms: 360, label: '360' },
  { ms: 520, label: '520' },
] as const;

export function BrowseModeSwitch({ className }: { className?: string }) {
  const browseMode = useReaderSettingsStore((s) => s.browseMode);
  const pageFadeMs = useReaderSettingsStore((s) => s.pageFadeMs);
  const setReaderSetting = useReaderSettingsStore((s) => s.set);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div
      className={cn('flex shrink-0 items-center overflow-hidden rounded-lg border border-border bg-background', className)}
      role="group"
      aria-label="浏览方式"
    >
      {/* 标题区：与底栏其他控件同一观感 */}
      <span className="flex h-7 shrink-0 select-none items-center border-r border-border bg-foreground/[0.035] px-2.5 text-[11px] text-muted-foreground">
        浏览方式
      </span>
      <div className="relative flex items-center bg-foreground/[0.05] p-[2px]">
        {/* 滑动高亮块：宽度 = 单键宽度，位移正好一个键 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[2px] top-[2px] h-6 w-[calc(50%-2px)] rounded-[5px] bg-card shadow-[0_1px_3px_hsl(var(--foreground)/0.12),0_0_0_0.5px_hsl(var(--foreground)/0.06)] transition-transform duration-200 ease-out"
          style={{ transform: browseMode === 'paged' ? 'translateX(100%)' : 'translateX(0)' }}
        />
        {ITEMS.map((item) => {
          const active = browseMode === item.value;
          const Icon = item.icon;
          const button = (
            <button
              key={item.value}
              type="button"
              title={item.value === 'paged' ? '翻页浏览（点击展开动画设置）' : '滚动浏览'}
              aria-label={item.value === 'paged' ? '翻页浏览' : '滚动浏览'}
              aria-pressed={active}
              onClick={() => {
                if (item.value === 'scroll') setSettingsOpen(false);
                switchBrowseMode(item.value);
              }}
              className={cn(
                'relative z-10 flex h-6 w-14 shrink-0 items-center justify-center gap-1 rounded-[5px] text-[11px] transition-colors focus-ring',
                active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
            </button>
          );
          if (item.value === 'scroll') return button;
          return (
            <Popover key={item.value} open={settingsOpen} onOpenChange={setSettingsOpen}>
              <PopoverTrigger asChild>{button}</PopoverTrigger>
              <PopoverContent side="top" align="end" sideOffset={10} className="w-72 rounded-xl p-3">
                <div className="text-[12px] font-medium text-foreground">翻页动画</div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">翻页动画时长（毫秒）</div>
                <div className="mt-2 flex gap-1 rounded-[7px] bg-foreground/[0.06] p-[2px]">
                  {FADE_STEPS.map((step) => (
                    <button
                      key={step.ms}
                      type="button"
                      aria-pressed={pageFadeMs === step.ms}
                      title={step.ms === 0 ? '无动画（直接切换）' : `${step.ms} 毫秒`}
                      onClick={() => setReaderSetting('pageFadeMs', step.ms)}
                      className={cn(
                        'h-6 flex-1 rounded-[5px] text-[11px] font-medium tabular-nums transition-all focus-ring',
                        pageFadeMs === step.ms
                          ? 'bg-card text-foreground shadow-[0_1px_3px_hsl(var(--foreground)/0.12)]'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground/70">
                  无动画直接切换；其余数值越小越快，主控台与投影窗同时生效。
                </p>
              </PopoverContent>
            </Popover>
          );
        })}
      </div>
    </div>
  );
}
