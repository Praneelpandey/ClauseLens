import json
import threading
import unittest
from types import SimpleNamespace as Obj
from unittest.mock import MagicMock, patch

import httpx
from fastapi.testclient import TestClient

with patch("dotenv.load_dotenv"):
    import app


def reply(text):
    return Obj(text=text, candidates=[Obj(finish_reason="STOP")])


def tool(name, **args):
    return Obj(function_calls=[Obj(name=name, args=args)])


def clause(*evidence):
    return dict(clause_id="A", risk_level="High", category="Deposit",
                financial_exposure_inr=None, plain_language_summary="Check deposit",
                suggested_redline="Refund deposit", contradiction=True,
                evidence=[dict(page=p, quote=q) for p, q in evidence])


class OfflineTests(unittest.TestCase):
    def setUp(self):
        self.http = TestClient(app.app)
        fake = MagicMock()
        self.generate = fake.models.generate_content
        self.enterContext(patch.object(app, "client", return_value=fake))
        fake.__enter__.return_value = fake

    def audit(self, images=("image",)):
        with patch.object(app, "page_images", return_value=images):
            return self.http.post("/api/audit", files={"files": ("lease.jpg", b"fake")},
                                  data={"language": "English", "kind": "Rental"})

    def ask(self, **extra):
        return self.http.post("/api/ask", json=dict(question="What will four months cost?",
                              clauses=[], pages=["Monthly rent 12000"], **extra))

    def test_bad_quote_drops_only_that_evidence(self):
        report = dict(clauses=[clause((1, '"rent" - 12000'), (2, "invented"), (2, "deposit"))])
        pages = {"one": "“RENT”  —\n１２０００", "two": "Deposit"}
        self.generate.side_effect = lambda model, contents, **kw: reply(
            pages[contents[1]] if model == app.VISION else json.dumps(report))
        data = self.audit(["one", "two"]).json()
        self.assertEqual(data["dropped_evidence"], 1)
        self.assertEqual([e["page"] for e in data["clauses"][0]["evidence"]], [1, 2])
        self.assertTrue(data["clauses"][0]["contradiction"])

    def test_one_page_downgrade_and_empty_clause_removal(self):
        report = dict(clauses=[clause((1, "A"), (1, "B"), (2, "C")), clause((1, "missing"), (0, "A"), (1, ""))])
        self.generate.side_effect = [reply("A B"), reply(json.dumps(report))]
        data = self.audit().json()
        self.assertEqual(data["dropped_evidence"], 4)
        self.assertEqual(len(data["clauses"]), 1)
        self.assertFalse(data["clauses"][0]["contradiction"])

    def test_prose_wrapped_json(self):
        self.generate.side_effect = [reply("Page"), reply('Here is the report: ```json\n{"clauses":[]}\n``` Done.')]
        self.assertEqual(self.audit().json()["clauses"], [])
        self.assertEqual(self.generate.call_count, 2)

    def test_validation_retries_once_with_error(self):
        self.generate.side_effect = [reply("Page"), reply("{}"), reply("invalid")]
        self.assertEqual(self.audit().status_code, 502)
        self.assertIn("Field required", self.generate.call_args.kwargs["contents"])
        self.assertEqual(self.generate.call_count, 3)

    def test_parallel_and_ordered(self):
        barrier = threading.Barrier(3, timeout=5)
        last = threading.Event()

        def respond(model, contents, **kwargs):
            if model == app.AUDIT:
                return reply('{"clauses":[]}')
            self.assertEqual(model, app.VISION)
            page = contents[1]
            barrier.wait()
            if page == "third":
                last.set()
            else:
                self.assertTrue(last.wait(3))
            return reply(page)

        self.generate.side_effect = respond
        pages = ["first", "second", "third"]
        self.assertEqual(self.audit(pages).json()["pages"], pages)

    def test_auto_tool_executes(self):
        self.generate.return_value = tool("calculate_hidden_costs", base_amount=12000,
                                          escalation_pct=8, lock_in_months=4)
        data = self.ask().json()
        self.assertIn("48,000.00", data["text"])
        self.assertEqual(data["name"], "calculate_hidden_costs")
        self.assertEqual(data["args"]["lock_in_months"], 4)
        config = self.generate.call_args.kwargs["config"]
        self.assertEqual(config["tool_config"]["function_calling_config"]["mode"], "AUTO")
        self.assertEqual({d["name"] for d in config["tools"][0]["function_declarations"]}, set(app.TOOLS))
        app.types.GenerateContentConfig(**config)

    def test_requested_email_language(self):
        self.generate.side_effect = [
            tool("draft_negotiation_email", recipient="Owner", tone="Firm", clause_ids=["A"], language="Gujarati"),
            reply("નમસ્તે")]
        response = self.http.post("/api/ask", json=dict(question="Write to my landlord in Gujarati",
                                  pages=["Deposit"], clauses=[clause((1, "Deposit"))]))
        self.assertEqual(response.json()["text"], "નમસ્તે")
        self.assertIn("Gujarati", self.generate.call_args.kwargs["contents"])
        self.assertIn("Refund deposit", self.generate.call_args.kwargs["contents"])

    def test_invalid_arguments_rejected(self):
        for call in [tool("calculate_hidden_costs", base_amount=-1, escalation_pct=0, lock_in_months=4),
                     tool("generate_redline_document", clause_ids=["unknown"]),
                     tool("draft_negotiation_email", recipient="Owner", tone="Firm", clause_ids=["A"], extra=True),
                     tool("unknown_tool")]:
            self.generate.return_value = call
            self.assertIn(self.ask().status_code, (422, 502))

    def test_deadline_requires_matching_confirmation(self):
        self.generate.return_value = tool("create_deadline_alert", date="2027-02-01", event_type="Notice")
        self.assertEqual(self.ask().status_code, 422)
        self.assertEqual(self.ask(confirmed_date="2027-02-02").status_code, 422)
        self.assertIn("DTSTART;VALUE=DATE:20270201", self.ask(confirmed_date="2027-02-01").json()["text"])

    @patch.object(app.time, "sleep")
    def test_transient_errors_retry_once(self, sleep):
        for code in (429, 500, 503):
            error = app.errors.APIError(code, {"error": {"message": "busy"}})
            self.generate.side_effect = [error, error]
            self.assertEqual(self.ask().status_code, 503)
        self.assertEqual(sleep.call_count, 3)
        self.assertEqual(self.generate.call_count, 6)

    def test_json_errors(self):
        for exc, status in [(httpx.ReadTimeout("private"), 504), (RuntimeError("private"), 500)]:
            self.generate.side_effect = exc
            response = self.ask()
            self.assertEqual(response.status_code, status)
            self.assertNotIn("private", response.json()["detail"])

    def test_manual_button_preserves_values(self):
        payload = dict(action="calculate_hidden_costs", clauses=[], base_amount=100, lock_in_months=3)
        self.assertIn("300.00", self.http.post("/api/action", json=dict(payload, sample=True)).json()["text"])
        self.generate.assert_not_called()
        self.generate.return_value = tool(payload["action"], base_amount=100, lock_in_months=4, escalation_pct=0)
        self.assertEqual(self.http.post("/api/action", json=payload).status_code, 502)
