#!/usr/bin/env python3
"""Palmy Agent Python agent service.

Architecture (Ji, 2026-12-10): the Expo app talks only to the Fastify +
TypeScript backend (the API gateway in ``backend/``). Fastify calls this
Python service over HTTP for the actual agent work:

- Palmy / Gemini replies            POST /agent/chat
- voice transcription               POST /agent/transcribe
- attachment reading                POST /agent/attachments/read
- WhatsApp send preparation + send  POST /agent/whatsapp/prepare
                                    POST /agent/whatsapp/send
- coding / task planning            POST /agent/plan
- health                            GET  /health  (alias /agent/health)

Clean standard-library Python (no pip installs needed locally or in the
Cloud Run image). Secrets come only from this service's environment:
``GEMINI_API_KEY`` (server-side), or the existing Palmy Agent helper on
this computer (``PALMY_GEMINI_PYTHON`` / ``PALMY_GEMINI_HELPER``), which
also provides the approved WhatsApp route to Ji himself. No API key or
secret is in the app or this repo. If neither is available the routes
answer honestly that the agent is not connected on this server.

Run locally:  python3 agent/main.py        (or: npm run agent)
Listens on AGENT_HOST:AGENT_PORT (default 0.0.0.0:8788). On Cloud Run
the platform sets PORT, which is honoured when AGENT_PORT is unset.
Optional AGENT_SHARED_TOKEN: when set, every /agent/* work call must
send it as the ``x-agent-token`` header (Fastify does this automatically).
``GET /health`` stays token-free so Cloud Run/Docker health probes work;
it only reports connection booleans, never secrets.
"""

from __future__ import annotations

import base64
import binascii
import hmac
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BODY_BYTES = 12 * 1024 * 1024
MAX_MESSAGES = 12
MAX_CHARS_PER_MESSAGE = 4000
MAX_WHATSAPP_CHARS = 3500
HELPER_TIMEOUT_SECONDS = 75

READABLE_MIME = re.compile(
    r"^(image/(png|jpe?g|webp|gif|heic|heif)|application/pdf|text/plain|"
    r"audio/(mpeg|mp3|wav|x-wav|m4a|x-m4a|mp4|aac|ogg|webm|flac))$",
    re.IGNORECASE,
)
AUDIO_MIME = re.compile(
    r"^audio/(mpeg|mp3|wav|x-wav|m4a|x-m4a|mp4|aac|ogg|webm|flac)$",
    re.IGNORECASE,
)

DEFAULT_HELPER_PYTHON = (
    "/home/hatch/workspace/custom-connectors/custom.whatsapp-agent/venv/bin/python"
)
DEFAULT_HELPER_PATH = (
    "/home/hatch/workspace/custom-connectors/custom.whatsapp-agent-palmy-agent/bin/wa.py"
)


class AgentError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def config() -> dict:
    return {
        "host": os.environ.get("AGENT_HOST") or "0.0.0.0",
        "port": int(os.environ.get("AGENT_PORT") or os.environ.get("PORT") or 8788),
        "gemini_api_key": os.environ.get("GEMINI_API_KEY") or "",
        "gemini_model": os.environ.get("GEMINI_MODEL") or "gemini-2.5-flash",
        "helper_python": os.environ.get("PALMY_GEMINI_PYTHON") or DEFAULT_HELPER_PYTHON,
        "helper_path": os.environ.get("PALMY_GEMINI_HELPER") or DEFAULT_HELPER_PATH,
        "shared_token": os.environ.get("AGENT_SHARED_TOKEN") or "",
    }


def helper_available(cfg: dict | None = None) -> bool:
    cfg = cfg or config()
    return os.path.isfile(cfg["helper_python"]) and os.path.isfile(cfg["helper_path"])


def gemini_connected(cfg: dict | None = None) -> bool:
    cfg = cfg or config()
    return bool(cfg["gemini_api_key"]) or helper_available(cfg)


def health_payload(cfg: dict | None = None) -> dict:
    cfg = cfg or config()
    connected = gemini_connected(cfg)
    return {
        "ok": True,
        "service": "palmy-agent-python",
        "runtime": "python",
        "framework": "python-stdlib",
        "connections": {
            "palmy": connected,
            "gemini": connected,
            "voiceTranscription": connected,
            "attachmentReading": True,
            "whatsappPreparation": True,
            "whatsappSend": helper_available(cfg),
            "codingPlanning": True,
        },
        "capabilities": [
            "chat",
            "transcribe",
            "attachment-reading",
            "whatsapp-prepare",
            "whatsapp-send",
            "coding-task-planning",
        ],
    }


# --------------------------------------------------------------------------
# Attachment reading
# --------------------------------------------------------------------------

def decode_base64(value: object) -> bytes:
    if not isinstance(value, str) or not value:
        raise AgentError(400, "bad_request", "Attachment data is missing.")
    try:
        return base64.b64decode(value, validate=False)
    except (binascii.Error, ValueError):
        raise AgentError(400, "bad_request", "Attachment data is not valid base64.")


def read_attachment(name: object, mime_type: object, data_b64: object = None) -> dict:
    """Describe an attachment; extract text for text/plain. Never stores it."""
    safe_name = str(name or "attachment").strip()[:200] or "attachment"
    mime = str(mime_type or "").strip()[:120]
    readable = bool(READABLE_MIME.match(mime))
    result: dict = {
        "ok": True,
        "name": safe_name,
        "mimeType": mime,
        "readableByAgent": readable,
        "sizeBytes": None,
        "textExcerpt": None,
        "note": (
            "Included with the chat prompt so the agent can look at/read it."
            if readable
            else "The agent cannot read this file type yet. It stays attached on the iPhone only."
        ),
    }
    if data_b64:
        raw = decode_base64(data_b64)
        result["sizeBytes"] = len(raw)
        if mime.lower() == "text/plain":
            result["textExcerpt"] = raw.decode("utf-8", errors="replace")[:4000]
    return result


# --------------------------------------------------------------------------
# Gemini / helper (server-side only)
# --------------------------------------------------------------------------

def run_helper(args: list[str], cfg: dict) -> dict:
    try:
        proc = subprocess.run(
            [cfg["helper_python"], cfg["helper_path"], *args],
            capture_output=True,
            text=True,
            timeout=HELPER_TIMEOUT_SECONDS,
            env=os.environ.copy(),
        )
    except subprocess.TimeoutExpired:
        raise AgentError(502, "agent_timeout", "Palmy agent timed out.")
    except OSError as exc:
        raise AgentError(502, "agent_failed", f"Reply helper could not start: {exc}")
    try:
        data = json.loads((proc.stdout or "").strip())
    except (json.JSONDecodeError, ValueError):
        data = None
    if isinstance(data, dict):
        return data
    if "unknown command" in (proc.stdout or "").lower():
        raise AgentError(
            501,
            "not_connected",
            "The server-side Palmy helper on this computer does not support that yet.",
        )
    raise AgentError(502, "agent_failed", "Palmy reply server returned no reply.")


def ask_helper(prompt: str, media: dict | None, cfg: dict) -> str:
    tmp_file = None
    try:
        if media:
            fd, tmp_file = tempfile.mkstemp(prefix="palmy-attach-")
            with os.fdopen(fd, "wb") as fh:
                fh.write(decode_base64(media["base64"]))
            data = run_helper(["ask-media", prompt, tmp_file, media["mimeType"]], cfg)
        else:
            data = run_helper(["ask", prompt], cfg)
    finally:
        if tmp_file:
            try:
                os.unlink(tmp_file)
            except OSError:
                pass
    reply = data.get("reply")
    if isinstance(reply, str) and reply.strip():
        return reply.strip()
    error = data.get("error")
    if isinstance(error, str) and error.strip():
        raise AgentError(502, "agent_failed", error.strip())
    raise AgentError(502, "agent_failed", "Palmy reply server returned no reply.")


def ask_gemini_direct(prompt: str, media: dict | None, cfg: dict) -> str:
    parts: list[dict] = [{"text": prompt}]
    if media:
        parts.append(
            {"inlineData": {"mimeType": media["mimeType"], "data": media["base64"]}}
        )
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{cfg['gemini_model']}:generateContent"
    )
    request = urllib.request.Request(
        url,
        data=json.dumps({"contents": [{"parts": parts}]}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": cfg["gemini_api_key"],
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=HELPER_TIMEOUT_SECONDS) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = json.loads(exc.read().decode("utf-8")).get("error", {}).get("message", "")
        except Exception:
            detail = ""
        raise AgentError(502, "agent_failed", detail or f"Gemini answered HTTP {exc.code}.")
    except OSError as exc:
        raise AgentError(502, "agent_failed", f"Could not reach Gemini: {exc}")
    candidates = data.get("candidates") or []
    text = ""
    if candidates:
        text = "".join(
            part.get("text", "")
            for part in candidates[0].get("content", {}).get("parts", [])
        ).strip()
    if not text:
        raise AgentError(502, "agent_failed", "Gemini returned no reply.")
    return text


def ask(prompt: str, media: dict | None, cfg: dict) -> str:
    if not gemini_connected(cfg):
        raise AgentError(
            503,
            "not_connected",
            "Live replies are not connected on this server. Start the Python "
            "agent on the computer that has the Palmy helper (npm run agent), "
            "or set GEMINI_API_KEY in the Python agent environment.",
        )
    run = (
        (lambda: ask_gemini_direct(prompt, media, cfg))
        if cfg["gemini_api_key"]
        else (lambda: ask_helper(prompt, media, cfg))
    )
    try:
        return run()
    except AgentError as exc:
        # Gemini sometimes answers 503 "high demand" — one honest retry.
        if re.search(r"503|high demand", exc.message, re.IGNORECASE):
            time.sleep(2.5)
            return run()
        raise


# --------------------------------------------------------------------------
# Agent work: chat, transcription, WhatsApp preparation, planning
# --------------------------------------------------------------------------

def build_prompt(persona: str, messages: list[dict], attachment: dict | None) -> str:
    lines = [
        f"{persona if m['role'] == 'assistant' else 'Ji'}: {m['content']}"
        for m in messages
    ]
    note = ""
    if attachment:
        note = (
            f"Ji attached a file ({attachment.get('name') or 'attachment'}, "
            f"{attachment['mimeType']}). It is included with this prompt — "
            "look at/read it and answer about it."
        )
    if persona == "Gemini":
        instruction = (
            "Continue this Gemini chat in the Palmy Agent app. Reply as Gemini "
            "to the last message from Ji. Be brief, direct, and useful. Do not "
            "claim Palmy, WhatsApp, ChatGPT, or Grok answered."
        )
    else:
        instruction = (
            "Continue this Palmy Agent chat in the app. Reply as Palmy to the "
            "last message from Ji. Be brief, direct, and useful. Do not claim "
            "WhatsApp, ChatGPT, or Grok answered — they are not connected yet."
        )
    return "\n".join([instruction, note, "", *lines, "", f"{persona}:"])


def clean_messages(raw: object) -> list[dict]:
    messages = []
    if isinstance(raw, list):
        for item in raw:
            if (
                isinstance(item, dict)
                and item.get("role") in ("user", "assistant")
                and isinstance(item.get("content"), str)
                and item["content"].strip()
            ):
                messages.append(
                    {
                        "role": item["role"],
                        "content": item["content"].strip()[:MAX_CHARS_PER_MESSAGE],
                    }
                )
    messages = messages[-MAX_MESSAGES:]
    if not messages or messages[-1]["role"] != "user":
        raise AgentError(400, "bad_request", "Agent needs a message from Ji to answer.")
    return messages


def clean_media(raw: object, persona: str) -> dict | None:
    if not isinstance(raw, dict) or not raw.get("base64"):
        return None
    mime = str(raw.get("mimeType") or "")
    if not READABLE_MIME.match(mime):
        raise AgentError(
            415,
            "unsupported_attachment",
            f"{persona} cannot read {mime or 'that file type'} yet. "
            "It stays attached on your iPhone only.",
        )
    return {
        "base64": raw["base64"],
        "mimeType": mime,
        "name": str(raw.get("name") or "attachment")[:200],
    }


def chat(payload: dict, cfg: dict) -> dict:
    persona = "Gemini" if str(payload.get("mode") or "").lower() == "gemini" else "Palmy"
    messages = clean_messages(payload.get("messages"))
    media = clean_media(payload.get("attachment"), persona)
    if media:
        # Attachment reading step: validate/describe before it joins the prompt.
        read_attachment(media["name"], media["mimeType"], media["base64"])
    reply = ask(build_prompt(persona, messages, media), media, cfg)
    return {"reply": reply, "agent": "python", "mode": persona}


def transcribe(payload: dict, cfg: dict) -> dict:
    mime = str(payload.get("mimeType") or "")
    if not payload.get("base64") or not AUDIO_MIME.match(mime):
        raise AgentError(
            400, "bad_request", "Voice transcription needs recorded audio from the app."
        )
    media = {"base64": payload["base64"], "mimeType": mime}
    if cfg["gemini_api_key"]:
        transcript = ask(
            "Transcribe this audio exactly. Reply with the transcript only.", media, cfg
        )
        return {"transcript": transcript, "agent": "python"}
    if not helper_available(cfg):
        raise AgentError(
            503, "not_connected", "Voice transcription is not connected on this server yet."
        )
    tmp_file = None
    try:
        fd, tmp_file = tempfile.mkstemp(prefix="palmy-voice-")
        with os.fdopen(fd, "wb") as fh:
            fh.write(decode_base64(media["base64"]))
        data = run_helper(["transcribe", tmp_file, mime], cfg)
        if not data.get("transcript") and re.search(
            r"503|high demand", str(data.get("error") or ""), re.IGNORECASE
        ):
            time.sleep(2.5)
            data = run_helper(["transcribe", tmp_file, mime], cfg)
    finally:
        if tmp_file:
            try:
                os.unlink(tmp_file)
            except OSError:
                pass
    transcript = data.get("transcript")
    if isinstance(transcript, str) and transcript.strip():
        return {"transcript": transcript.strip(), "agent": "python"}
    error = data.get("error")
    raise AgentError(
        502,
        "transcribe_failed",
        error.strip() if isinstance(error, str) and error.strip()
        else "Transcription returned nothing.",
    )


def prepare_whatsapp(text: object) -> dict:
    """Prepare (never send) a WhatsApp message; Ji approves before any send."""
    clean = str(text or "").strip()
    if not clean:
        raise AgentError(400, "bad_request", "WhatsApp mode needs a message to send.")
    prepared = clean[:MAX_WHATSAPP_CHARS]
    return {
        "ok": True,
        "preparedText": f"From Palmy Agent app (WhatsApp mode):\n{prepared}",
        "characters": len(prepared),
        "truncated": len(clean) > MAX_WHATSAPP_CHARS,
        "requiresApproval": True,
        "sent": False,
    }


def send_whatsapp(payload: dict, cfg: dict) -> dict:
    prepared = prepare_whatsapp(payload.get("text"))
    if not helper_available(cfg):
        raise AgentError(
            503,
            "not_connected",
            "WhatsApp is not connected on this server (the approved Palmy "
            "Agent WhatsApp route is not here). Nothing was sent.",
        )
    # Approved Palmy Agent WhatsApp route: notify sends to Ji himself. The
    # app confirms with Ji before Fastify ever calls this.
    proc = subprocess.run(
        [cfg["helper_python"], cfg["helper_path"], "notify", prepared["preparedText"]],
        capture_output=True,
        text=True,
        timeout=HELPER_TIMEOUT_SECONDS,
        env=os.environ.copy(),
    )
    if proc.returncode != 0:
        raise AgentError(
            502, "whatsapp_failed", "WhatsApp send failed on the server — nothing was sent."
        )
    return {"ok": True, "detail": "Sent to you on WhatsApp via Palmy Agent.", "agent": "python"}


_APPROVAL_WORDS = re.compile(
    r"\b(deploy|publish|spend|pay|billing|send|post|delete|upload|release)\b",
    re.IGNORECASE,
)


def make_plan(task: object, context: object = None) -> dict:
    """Deterministic coding/task plan — no model call, no fake execution."""
    clean = str(task or "").strip()
    if not clean:
        raise AgentError(400, "bad_request", "Planning needs a task to plan.")
    lower = clean.lower()
    steps = [
        "Read the existing code/files for this task before changing anything.",
        "Make the smallest change that does exactly what was asked; keep existing features working.",
    ]
    if re.search(r"\b(bug|fix|error|broken|crash)\b", lower):
        steps.insert(1, "Reproduce the problem first and note the exact error.")
        steps.append("Re-test the exact failing case after the fix.")
    if re.search(r"\b(website|site|app|screen|page|ui|design)\b", lower):
        steps.append("Check the result on a phone-sized screen as well as desktop.")
    if re.search(r"\b(api|backend|server|database|login|sign[- ]?in)\b", lower):
        steps.append("Keep secrets server-side only (env/Secret Manager); never in the app or repo.")
        steps.append("Test the health/connection status honestly — no fake connected state.")
    steps.append("Run typecheck/tests and report exactly what passed and what is still blocked.")
    approvals = []
    if _APPROVAL_WORDS.search(clean):
        approvals.append(
            "This task mentions deploying/publishing/sending/spending — get Ji's "
            "approval before that step runs."
        )
    return {
        "ok": True,
        "agent": "python",
        "task": clean[:500],
        "context": str(context).strip()[:500] if context else None,
        "steps": steps,
        "verification": [
            "App + backend typecheck",
            "Python agent tests",
            "Health check shows Fastify + Python agent status",
        ],
        "approvalsNeeded": approvals,
        "executed": False,
    }


# --------------------------------------------------------------------------
# HTTP server
# --------------------------------------------------------------------------

class Handler(BaseHTTPRequestHandler):
    server_version = "PalmyAgentPython/1.0"

    def log_message(self, fmt: str, *args: object) -> None:
        # Method + path + status only — never bodies, prompts, or secrets.
        sys.stderr.write(f"{self.command} {self.path}\n")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY_BYTES:
            raise AgentError(413, "too_large", "That is too large for the Palmy agent (about 8 MB max).")
        raw = self.rfile.read(length) if length else b"{}"
        try:
            data = json.loads(raw.decode("utf-8") or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise AgentError(400, "bad_request", "Agent got a bad request.")
        return data if isinstance(data, dict) else {}

    def _check_token(self, cfg: dict) -> None:
        token = cfg["shared_token"]
        if token and not hmac.compare_digest(
            self.headers.get("x-agent-token") or "", token
        ):
            raise AgentError(401, "unauthorized", "Python agent token missing or wrong.")

    def do_GET(self) -> None:  # noqa: N802 (http.server API)
        cfg = config()
        try:
            if self.path in ("/health", "/agent/health"):
                # Token-free on purpose: Cloud Run/Docker health probes.
                self._send_json(200, health_payload(cfg))
            else:
                raise AgentError(404, "not_found", "No such Python agent route.")
        except AgentError as exc:
            self._send_json(exc.status, {"error": exc.message, "code": exc.code})

    def do_POST(self) -> None:  # noqa: N802 (http.server API)
        cfg = config()
        routes = {
            "/agent/chat": lambda p: chat(p, cfg),
            "/agent/transcribe": lambda p: transcribe(p, cfg),
            "/agent/attachments/read": lambda p: read_attachment(
                p.get("name"), p.get("mimeType"), p.get("base64")
            ),
            "/agent/whatsapp/prepare": lambda p: prepare_whatsapp(p.get("text")),
            "/agent/whatsapp/send": lambda p: send_whatsapp(p, cfg),
            "/agent/plan": lambda p: make_plan(p.get("task"), p.get("context")),
        }
        try:
            handler = routes.get(self.path)
            if handler is None:
                raise AgentError(404, "not_found", "No such Python agent route.")
            self._check_token(cfg)
            self._send_json(200, handler(self._read_json()))
        except AgentError as exc:
            self._send_json(exc.status, {"error": exc.message, "code": exc.code})
        except Exception:  # never leak internals/secrets to the caller
            self._send_json(
                500, {"error": "Python agent hit a problem.", "code": "server_error"}
            )


def main() -> None:
    cfg = config()
    server = ThreadingHTTPServer((cfg["host"], cfg["port"]), Handler)
    print(
        f"Palmy Agent Python agent on http://{cfg['host']}:{cfg['port']} — "
        f"Gemini/Palmy replies: {'connected' if gemini_connected(cfg) else 'NOT connected'}, "
        f"WhatsApp send route: {'connected' if helper_available(cfg) else 'NOT connected'}",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
