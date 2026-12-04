// 必须最先 import：它会在模块加载时快照「本地是否已有用户数据」，
// 用于判断这次启动是不是从老版本升级上来的（见 lib/whats-new.ts）。
import './lib/whats-new';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { initTheme } from './lib/theme';
import './index.css';

initTheme();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
