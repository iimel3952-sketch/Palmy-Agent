"""Offline tests for the Palmy Agent Python agent (no network, no secrets).

Run: python3 -m unittest discover -s agent/tests -v   (or npm run agent:test)
"""

import base64
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import main as agent  # noqa: E402


class HealthTests(unittest.TestCase):
    def test_health_shape_without_secrets(self):
        cfg = {
            "gemini_api_key": "",
            "helper_python": "/nonexistent/python",
            "helper_path": "/nonexistent/wa.py",
        }
        payload = agent.health_payload(cfg)
        self.assertTrue(payload["ok"])
        self.assertEqual(payload["service"], "palmy-agent-python")
        self.assertEqual(payload["runtime"], "python")
        self.assertFalse(payload["connections"]["gemini"])
        self.assertTrue(payload["connections"]["whatsappPreparation"])
        self.assertFalse(payload["connections"]["whatsappSend"])


class AttachmentTests(unittest.TestCase):
    def test_text_attachment_is_read(self):
        data = base64.b64encode(b"hello palmy").decode()
        result = agent.read_attachment("note.txt", "text/plain", data)
        self.assertTrue(result["readableByAgent"])
        self.assertEqual(result["textExcerpt"], "hello palmy")
        self.assertEqual(result["sizeBytes"], 11)

    def test_unknown_type_is_honest(self):
        result = agent.read_attachment("x.zip", "application/zip")
        self.assertFalse(result["readableByAgent"])
        self.assertIn("cannot read", result["note"])


class WhatsAppTests(unittest.TestCase):
    def test_prepare_never_sends(self):
        result = agent.prepare_whatsapp("  hi Ji  ")
        self.assertTrue(result["requiresApproval"])
        self.assertFalse(result["sent"])
        self.assertIn("hi Ji", result["preparedText"])

    def test_prepare_rejects_empty(self):
        with self.assertRaises(agent.AgentError):
            agent.prepare_whatsapp("   ")


class PlanTests(unittest.TestCase):
    def test_plan_flags_approval_steps(self):
        plan = agent.make_plan("Deploy the backend to Cloud Run and publish it")
        self.assertFalse(plan["executed"])
        self.assertTrue(plan["approvalsNeeded"])
        self.assertTrue(plan["steps"])

    def test_plan_rejects_empty_task(self):
        with self.assertRaises(agent.AgentError):
            agent.make_plan("")


class ChatTests(unittest.TestCase):
    def test_prompt_keeps_persona(self):
        prompt = agent.build_prompt(
            "Gemini", [{"role": "user", "content": "hi"}], None
        )
        self.assertIn("Reply as Gemini", prompt)
        self.assertIn("Ji: hi", prompt)

    def test_clean_messages_requires_user_last(self):
        with self.assertRaises(agent.AgentError):
            agent.clean_messages([{"role": "assistant", "content": "hi"}])

    def test_chat_without_connection_is_honest(self):
        cfg = {
            "gemini_api_key": "",
            "gemini_model": "gemini-2.5-flash",
            "helper_python": "/nonexistent/python",
            "helper_path": "/nonexistent/wa.py",
        }
        with self.assertRaises(agent.AgentError) as ctx:
            agent.chat({"mode": "Palmy", "messages": [{"role": "user", "content": "hi"}]}, cfg)
        self.assertEqual(ctx.exception.code, "not_connected")


if __name__ == "__main__":
    unittest.main()
