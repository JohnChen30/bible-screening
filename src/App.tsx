import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ConsolePage } from '@/routes/console-page';
import { OutputPage } from '@/components/projection/output-page';
import { checkForUpdate } from '@/lib/app-updater';
import { useUpdaterStore } from '@/stores/use-updater-store';

/**
 * App — 路由
 *   /console  主控台（Miller Columns + 阅读区 + 投影控制）
 *   /output   投影输出（无边框全屏，仅经文；桌面端由 Tauri 第二窗口承载）
 */
export default function App() {
  // 启动时检查一次更新（仅 Tauri 桌面端）；失败原因写入 store，可在设置里看到并手动重试
  useEffect(() => {
    let cancelled = false;
    void checkForUpdate().then((r) => {
      if (cancelled) return;
      const s = useUpdaterStore.getState();
      s.setUpdate(r.status === 'update' ? r.update : null);
      s.setLastCheck(r);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Routes>
      <Route path="/console" element={<ConsolePage />} />
      <Route path="/output" element={<OutputPage />} />
      <Route path="*" element={<Navigate to="/console" replace />} />
    </Routes>
  );
}
