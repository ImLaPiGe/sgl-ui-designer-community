// 编辑器页面接收本机 MCP 调用，改的是当前页，画布随 AppState.notify 重画。
import { AppState } from './app.js';
import { SGL_WIDGET_TYPES } from './sgl_api.js';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function cleanProps(props) {
  const out = {};
  if (!props || typeof props !== 'object' || Array.isArray(props)) return out;
  Object.keys(props).forEach(key => {
    if (key === 'id' || key === 'type' || key === '__proto__' || key === 'constructor') return;
    out[key] = props[key];
  });
  return out;
}

function pageSnapshot() {
  const page = AppState.getCurrentPage();
  if (!page) throw new Error('没有打开的页面');
  return {
    ok: true,
    page: { id: page.id, name: page.name, width: page.width, height: page.height },
    screen: {
      width: AppState.project.screen_width,
      height: AppState.project.screen_height
    },
    widgets: page.widgets
  };
}

function runTool(name, args) {
  const page = AppState.getCurrentPage();
  if (!page && name !== 'list_widget_types') throw new Error('请先打开编辑器并选择页面');
  switch (name) {
    case 'list_widget_types':
      return {
        ok: true,
        types: SGL_WIDGET_TYPES.map(item => ({
          type: item.type,
          name: item.name,
          defaultSize: item.defaultSize,
          properties: item.properties
        }))
      };
    case 'list_widgets':
      return pageSnapshot();
    case 'add_widget': {
      const info = SGL_WIDGET_TYPES.find(item => item.type === args.type);
      if (!info) throw new Error('未知控件类型: ' + args.type);
      const [dw, dh] = info.defaultSize;
      const created = AppState.addWidget(
        args.type,
        num(args.x, 0),
        num(args.y, 0),
        num(args.width, dw),
        num(args.height, dh)
      );
      if (!created) throw new Error('添加控件失败');
      const props = cleanProps(args.properties);
      if (Object.keys(props).length) AppState.updateWidget(created.id, props);
      return { ok: true, widget: AppState.getWidget(created.id) };
    }
    case 'update_widget': {
      const widget = AppState.getWidget(args.id);
      if (!widget) throw new Error('找不到控件: ' + args.id);
      const props = cleanProps(args.properties);
      ['x', 'y', 'width', 'height'].forEach(key => {
        if (args[key] != null && args[key] !== '') props[key] = num(args[key], widget[key]);
      });
      if (Object.keys(props).length) {
        AppState.updateWidget(args.id, props);
        const updated = AppState.getWidget(args.id);
        if (updated && updated.type === 'line') {
          AppState.syncLineBounds(updated);
          AppState.notify();
        }
      }
      return { ok: true, widget: AppState.getWidget(args.id) };
    }
    case 'delete_widget': {
      if (!AppState.getWidget(args.id)) throw new Error('找不到控件: ' + args.id);
      AppState.removeWidget(args.id);
      return { ok: true, id: args.id };
    }
    default:
      throw new Error('未知工具: ' + name);
  }
}

function showMcpUrl(url) {
  const el = document.getElementById('status-api');
  if (!el || !url) return;
  el.textContent = 'MCP ' + url;
  el.title = '其他 Agent 连接这个地址。设计器需要停留在编辑器页面。';
}

export function initMcpBridge() {
  if (!window.__TAURI_INTERNALS__) return;

  listen('mcp-call', async (event) => {
    const payload = event.payload || {};
    let result;
    try {
      result = runTool(payload.name, payload.arguments || {});
    } catch (err) {
      result = { ok: false, error: err && err.message ? err.message : String(err) };
    }
    try {
      await invoke('mcp_result', { id: String(payload.id), result });
    } catch (err) {
      console.warn('mcp_result failed', err);
    }
  }).catch(err => console.warn('mcp-call listen failed', err));

  listen('mcp-ready', (event) => {
    showMcpUrl(event.payload && event.payload.url);
  }).catch(() => {});

  invoke('mcp_status')
    .then(showMcpUrl)
    .catch(() => {});
}
