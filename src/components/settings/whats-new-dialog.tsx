/**
 * whats-new-dialog — 更新后首次启动的「本次更新内容」小弹窗
 *
 * 只在主控台（/console）挂载；投影输出窗不显示。
 * 启动判定见 lib/whats-new.ts（应用内更新打标记 + 版本号对比，兼容覆盖安装）。
 * 点右上角 × 关闭即可；关闭后本次版本已记为已读，下次启动不再弹出。
 */

import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getAppVersion } from '@/lib/app-info';
import { getReleaseNote } from '@/lib/changelog';
import { consumeWhatsNew } from '@/lib/whats-new';

export function WhatsNewDialog() {
  const [version, setVersion] = useState<string | null>(null);
  // StrictMode 下 effect 会跑两次；consume 会清标记，第二次会得到 false，
  // 故用 ref 守卫只判定一次，避免弹窗刚出现就被第二次结果关掉。
  const checked = useRef(false);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    void getAppVersion().then((v) => {
      const show = consumeWhatsNew(v);
      if (show) setVersion(v);
    });
  }, []);

  const note = version ? getReleaseNote(version) : null;
  const highlights = note?.highlights ?? [
    `已更新到 v${version ?? ''}，本次更新内容请到「设置 → 软件版本 → 查看更新历史」查看。`,
  ];

  return (
    <Dialog open={version !== null} onOpenChange={(open) => !open && setVersion(null)}>
      <DialogContent className="max-w-md gap-0 p-0">
        <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-accent/[0.12] text-accent">
            <Sparkles className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-[15px]">已更新到 v{version ?? ''}</DialogTitle>
            <DialogDescription className="text-[11px]">
              {note ? `${note.date} · ${note.title}` : '本次更新内容'}
            </DialogDescription>
          </div>
        </div>
        <div className="max-h-[min(56vh,22rem)] overflow-y-auto px-5 py-4">
          <p className="mb-2.5 text-[12px] font-medium text-foreground/85">本次更新内容</p>
          <ul className="space-y-2.5">
            {highlights.map((h, i) => (
              <li key={i} className="flex gap-2.5 text-[12px] leading-relaxed text-foreground/75">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="border-t border-border px-5 py-2.5 text-[10px] text-muted-foreground/60">
          点右上角 × 关闭 · 完整更新历史可在「设置 → 软件版本」查看
        </p>
      </DialogContent>
    </Dialog>
  );
}
