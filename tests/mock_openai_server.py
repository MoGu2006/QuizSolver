"""Local-only mock of an OpenAI-compatible vision endpoint for extension tests.
It records request metadata and never contacts any external service.
"""
from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

LOG = Path(__file__).resolve().parent / "mock-api-last-request.json"


class Handler(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_POST(self):
        if self.path != "/chat/completions":
            self.send_response(404)
            self.cors()
            self.end_headers()
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        body = json.loads(raw.decode("utf-8"))
        summary = {
            "path": self.path,
            "authorizationScheme": (self.headers.get("Authorization") or "").split(" ")[0],
            "hasBearer": (self.headers.get("Authorization") or "").startswith("Bearer "),
            "model": body.get("model"),
            "stream": body.get("stream"),
            "thinking": body.get("thinking"),
            "response_format": body.get("response_format"),
            "temperature": body.get("temperature"),
            "max_tokens": body.get("max_tokens"),
            "roles": [m.get("role") for m in body.get("messages", [])],
            "parts": [],
        }
        for message in body.get("messages", []):
            content = message.get("content")
            if isinstance(content, list):
                for part in content:
                    if part.get("type") == "text":
                        summary["parts"].append({"type": "text", "chars": len(part.get("text", "")), "prefix": part.get("text", "")[:60]})
                    elif part.get("type") == "image_url":
                        url = (part.get("image_url") or {}).get("url", "")
                        summary["parts"].append({"type": "image_url", "prefix": url[:32], "length": len(url), "isBase64Jpeg": url.startswith("data:image/jpeg;base64,")})
        LOG.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

        if len(body.get("messages", [])) == 2 and isinstance(body["messages"][1].get("content"), str) and "连接成功" in body["messages"][1]["content"]:
            content = "连接成功"
        else:
            content = json.dumps(
                {
                    "type": "judge",
                    "question": "HTTP 协议默认使用 80 端口进行加密传输。",
                    "answers": [{"label": "B", "text": "错"}],
                    "answer_text": "",
                    "explanation": "这是本地模拟 API 返回的固定解析，用于验证扩展的 API 模式和答案面板。",
                    "confidence": 0.91,
                },
                ensure_ascii=False,
            )
        response = {
            "id": "chatcmpl-local-mock",
            "object": "chat.completion",
            "created": 0,
            "model": "deepseek-flash-mock",
            "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 123, "completion_tokens": 45, "total_tokens": 168},
        }
        payload = json.dumps(response, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8766), Handler).serve_forever()
