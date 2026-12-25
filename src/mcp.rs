// 本机 MCP 服务。只绑定 127.0.0.1，供已经打开的设计器把工具调用交给编辑器页面。

use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Read;
use std::sync::atomic::{AtomicU16, AtomicU64, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

const BASE_PORT: u16 = 17321;
const PORT_TRIES: u16 = 10;

pub struct McpState {
    pending: Mutex<HashMap<String, Sender<Value>>>,
    port: AtomicU16,
    seq: AtomicU64,
}

pub fn start(app: AppHandle) {
    let state = Arc::new(McpState {
        pending: Mutex::new(HashMap::new()),
        port: AtomicU16::new(0),
        seq: AtomicU64::new(1),
    });
    app.manage(state.clone());

    std::thread::Builder::new()
        .name("sgl-mcp".into())
        .spawn(move || {
            if let Err(err) = serve(app, state) {
                eprintln!("MCP 服务启动失败: {err}");
            }
        })
        .ok();
}

fn serve(app: AppHandle, state: Arc<McpState>) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let mut last_err = None;
    let mut bound = None;
    for offset in 0..PORT_TRIES {
        let port = BASE_PORT + offset;
        match Server::http(format!("127.0.0.1:{port}")) {
            Ok(server) => {
                bound = Some((port, server));
                break;
            }
            Err(err) => last_err = Some(err),
        }
    }
    let (port, server) = bound.ok_or_else(|| {
        last_err
            .map(|e| e.to_string())
            .unwrap_or_else(|| "无法绑定 MCP 端口".to_string())
    })?;
    state.port.store(port, Ordering::Relaxed);
    let url = format!("http://127.0.0.1:{port}/mcp");
    eprintln!("MCP 服务已启动: {url}");
    let _ = app.emit("mcp-ready", json!({ "url": url }));

    for request in server.incoming_requests() {
        let _ = handle_request(request, &app, &state);
    }
    Ok(())
}

fn handle_request(mut request: Request, app: &AppHandle, state: &McpState) -> Result<(), std::io::Error> {
    let path = request.url().split('?').next().unwrap_or("/");
    if path != "/mcp" {
        return request.respond(text_response(StatusCode(404), "not found"));
    }
    if !origin_allowed(&request) {
        return request.respond(text_response(StatusCode(403), "origin rejected"));
    }
    if request.method() == &Method::Get {
        return request.respond(text_response(StatusCode(405), "use POST"));
    }
    if request.method() != &Method::Post {
        return request.respond(empty_response(StatusCode(202)));
    }

    let mut body = String::new();
    request.as_reader().read_to_string(&mut body)?;
    let message: Value = match serde_json::from_str(&body) {
        Ok(value) => value,
        Err(_) => {
            return request.respond(json_response(
                StatusCode(400),
                json_error(Value::Null, -32700, "JSON 无法解析"),
            ));
        }
    };

    if message.get("id").is_none() {
        return request.respond(empty_response(StatusCode(202)));
    }

    let id = message.get("id").cloned().unwrap_or(Value::Null);
    let method = message.get("method").and_then(Value::as_str).unwrap_or("");
    let result = match method {
        "initialize" => Ok(json!({
            "protocolVersion": "2025-03-26",
            "capabilities": { "tools": { "listChanged": false } },
            "serverInfo": { "name": "sgl-ui-designer-community", "version": "0.2.0" }
        })),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({ "tools": tool_defs() })),
        "tools/call" => call_tool(app, state, message.get("params").cloned().unwrap_or(json!({}))),
        _ => Err((-32601, format!("未知方法: {method}"))),
    };

    let payload = match result {
        Ok(value) => json!({ "jsonrpc": "2.0", "id": id, "result": value }),
        Err((code, message)) => json_error(id, code, &message),
    };
    request.respond(json_response(StatusCode(200), payload))
}

fn call_tool(app: &AppHandle, state: &McpState, params: Value) -> Result<Value, (i32, String)> {
    let name = params
        .get("name")
        .and_then(Value::as_str)
        .ok_or((-32602, "缺少工具名".to_string()))?;
    let arguments = params.get("arguments").cloned().unwrap_or(json!({}));
    let call_id = state.seq.fetch_add(1, Ordering::Relaxed).to_string();
    let (tx, rx) = mpsc::channel();
    state
        .pending
        .lock()
        .map_err(|_| (-32000, "MCP 状态锁失败".to_string()))?
        .insert(call_id.clone(), tx);

    if let Err(err) = app.emit(
        "mcp-call",
        json!({ "id": call_id, "name": name, "arguments": arguments }),
    ) {
        state.pending.lock().ok().map(|mut map| map.remove(&call_id));
        return Err((-32000, format!("无法通知编辑器: {err}")));
    }

    match rx.recv_timeout(Duration::from_secs(8)) {
        Ok(value) => {
            if value.get("ok").and_then(Value::as_bool) == Some(false) {
                let message = value
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("工具执行失败")
                    .to_string();
                Ok(tool_result(value, true, &message))
            } else {
                let text = serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string());
                Ok(tool_result(value, false, &text))
            }
        }
        Err(_) => {
            state.pending.lock().ok().map(|mut map| map.remove(&call_id));
            Err((
                -32000,
                "编辑器没有响应。请打开设计器并停留在编辑器页面。".to_string(),
            ))
        }
    }
}

fn tool_result(value: Value, is_error: bool, text: &str) -> Value {
    json!({
        "content": [{ "type": "text", "text": text }],
        "structuredContent": value,
        "isError": is_error
    })
}

fn tool_defs() -> Value {
    json!([
        {
            "name": "list_widget_types",
            "description": "列出设计器可以放置的控件类型、中文名、默认尺寸和属性名。",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "list_widgets",
            "description": "读取当前页面的尺寸和全部控件。设计器必须停留在编辑器页面。",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "add_widget",
            "description": "在当前页面添加一个控件。调用后画布立即显示。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "type": { "type": "string", "description": "控件类型，例如 button、label、calendar" },
                    "x": { "type": "number" },
                    "y": { "type": "number" },
                    "width": { "type": "number" },
                    "height": { "type": "number" },
                    "properties": { "type": "object", "description": "覆盖默认属性，例如 text、color。不要设置 id 或 type。" }
                },
                "required": ["type"]
            }
        },
        {
            "name": "update_widget",
            "description": "修改当前页面上已有控件的位置、尺寸或属性。调用后画布立即更新。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "string" },
                    "x": { "type": "number" },
                    "y": { "type": "number" },
                    "width": { "type": "number" },
                    "height": { "type": "number" },
                    "properties": { "type": "object" }
                },
                "required": ["id"]
            }
        },
        {
            "name": "delete_widget",
            "description": "删除当前页面上的一个控件。调用后画布立即更新。",
            "inputSchema": {
                "type": "object",
                "properties": { "id": { "type": "string" } },
                "required": ["id"]
            }
        }
    ])
}

fn origin_allowed(request: &Request) -> bool {
    let Some(origin) = request
        .headers()
        .iter()
        .find(|header| header.field.equiv("Origin"))
        .map(|header| header.value.as_str().trim().to_string())
    else {
        return true;
    };
    origin.is_empty()
        || origin == "null"
        || origin.starts_with("http://127.0.0.1")
        || origin.starts_with("http://localhost")
        || origin.starts_with("https://127.0.0.1")
        || origin.starts_with("https://localhost")
}

fn json_error(id: Value, code: i32, message: &str) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": { "code": code, "message": message }
    })
}

fn json_response(status: StatusCode, value: Value) -> Response<std::io::Cursor<Vec<u8>>> {
    let bytes = serde_json::to_vec(&value).unwrap_or_else(|_| b"{}".to_vec());
    Response::from_data(bytes)
        .with_status_code(status)
        .with_header(header("Content-Type", "application/json"))
}

fn text_response(status: StatusCode, text: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_string(text.to_string())
        .with_status_code(status)
        .with_header(header("Content-Type", "text/plain; charset=utf-8"))
}

fn empty_response(status: StatusCode) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_data(Vec::new()).with_status_code(status)
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid header")
}

#[tauri::command]
pub fn mcp_result(id: String, result: Value, state: tauri::State<'_, Arc<McpState>>) {
    if let Ok(mut pending) = state.pending.lock() {
        if let Some(tx) = pending.remove(&id) {
            let _ = tx.send(result);
        }
    }
}

#[tauri::command]
pub fn mcp_status(state: tauri::State<'_, Arc<McpState>>) -> String {
    let port = state.port.load(Ordering::Relaxed);
    if port == 0 {
        return String::new();
    }
    format!("http://127.0.0.1:{port}/mcp")
}
