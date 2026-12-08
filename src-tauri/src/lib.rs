use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::Duration;
use tauri::Emitter;

#[tauri::command]
fn start_oauth_loopback(app: tauri::AppHandle) -> Result<String, String> {
  let listener = TcpListener::bind("127.0.0.1:0")
    .map_err(|e| format!("Falha ao abrir porta local de autenticação: {e}"))?;
  let port = listener
    .local_addr()
    .map_err(|e| format!("Falha ao obter porta local: {e}"))?
    .port();

  let redirect_uri = format!("http://127.0.0.1:{port}/callback");
  let redirect_base = format!("http://127.0.0.1:{port}");

  std::thread::spawn(move || {
    let _ = listener.set_nonblocking(false);
    if let Ok((mut stream, _)) = listener.accept() {
      let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
      let mut buf = [0u8; 4096];
      if let Ok(n) = stream.read(&mut buf) {
        let req = String::from_utf8_lossy(&buf[..n]);
        if let Some(first_line) = req.lines().next() {
          let parts: Vec<&str> = first_line.split_whitespace().collect();
          if parts.len() >= 2 {
            let path_and_query = parts[1];
            let full_url = format!("{redirect_base}{path_and_query}");
            let _ = app.emit("oauth-callback", full_url);
          }
        }
      }

      let html = "<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"UTF-8\"><title>OpenEBD</title><style>body{font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f5f5f7;color:#1d1d1f}div{background:#fff;padding:32px 40px;border-radius:18px;border:1px solid #e5e5ea;text-align:center;max-width:420px}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#5c5c61;margin:0}</style></head><body><div><h1>Login concluído!</h1><p>Você já pode fechar esta aba e voltar para o OpenEBD.</p></div></body></html>";
      let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        html.len(),
        html
      );
      let _ = stream.write_all(response.as_bytes());
      let _ = stream.flush();
    }
  });

  Ok(redirect_uri)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_sql::Builder::default().build())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_deep_link::init())
    .invoke_handler(tauri::generate_handler![start_oauth_loopback])
    .run(tauri::generate_context!())
    .expect("erro ao executar o OpenEBD");
}
