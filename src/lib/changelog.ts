/**
 * changelog.ts — 内置版本更新历史
 *
 * 供两处使用：
 *   1. 更新后首次启动的「本次更新内容」弹窗（取当前版本条目）；
 *   2. 设置 → 软件版本 → 查看更新历史（列出全部版本）。
 *
 * 每次发版时在这里补一条，并把 version 与 package.json / tauri.conf.json 对齐。
 * 数据内置在前端，无需联网即可查看；老版本用户升级后能看到从 v0.2.0 起的历史。
 */

export interface ReleaseNote {
  /** 版本号，纯数字点分（与 package.json 一致） */
  version: string;
  /** 发布日期（YYYY-MM-DD） */
  date: string;
  /** 一句话主旨 */
  title: string;
  /** 本次更新内容（逐条展示） */
  highlights: string[];
}

/** 更新历史，按版本从新到旧 */
export const CHANGELOG: ReleaseNote[] = [
  {
    version: '0.4.2',
    date: '2026-12-04',
    title: '翻页浏览模式与更新提示',
    highlights: [
      '新增「翻页浏览」：像翻书一样一页一页阅读，底部色圈栏可随时在滚动 / 翻页间切换',
      '翻页动画支持 PPT 式淡入淡出，切换时长可调（120 / 240 / 360 / 520 毫秒），也可选「无动画」',
      '更新完成后首次打开会显示本次更新内容，点右上角 × 即可关闭',
      '设置 → 软件版本 → 点击版本号，可查看每个版本的完整更新历史',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-11-26',
    title: '修复当代译本经文缺失',
    highlights: [
      '修复 USFM 解析器：成对标记保留正文、诗体 / 段落续行不再丢弃、范围节号共用完整文本',
      '当代译本短节从 373 个降到 4 个，31,104 节经文全部补齐',
      '固定译本导入顺序，更新当代译本数据快照与导入报告',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-08',
    title: '自动更新与发布工具',
    highlights: [
      '桌面版启动后自动检查更新，右下角出现「更新」按钮即可一键下载安装并重启',
      '新增一键发布脚本，集成设备码授权、Release 创建与资产上传',
    ],
  },
  {
    version: '0.3.2',
    date: '2026-11-05',
    title: '启动体验优化',
    highlights: [
      '启动默认打开固定的「圣经」面板，启动即最大化',
      '规避 WebView2 偶发白屏问题',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-10-21',
    title: '分屏标注与译本界面重构',
    highlights: [
      '分屏 / 逐节对照：同一节标注跨译本同步',
      '英文译本标题与复制使用英文格式，双语对照复制保留两版',
      '固定「圣经」面板不可关闭，标注长期保存',
      '译本界面重构，对照选择更顺手；默认改为浅色主题与新排版',
      '新增 Ctrl / Cmd + C 复制选中经文',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-10-17',
    title: '经文排版与投影稳定性',
    highlights: [
      '经文改为文档流排版，修复文字重叠',
      '新增应用与安装包图标',
      '标题支持对齐与常驻顶部，投影画面更稳定',
      '重构 Tauri 通信，投影窗口改为独立窗口弹出',
    ],
  },
];

/** 取指定版本的更新说明（找不到时返回 null） */
export function getReleaseNote(version: string): ReleaseNote | null {
  const v = version.replace(/^v/, '').trim();
  return CHANGELOG.find((r) => r.version === v) ?? null;
}
