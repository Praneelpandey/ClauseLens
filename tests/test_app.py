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


def image(name):
    return app.types.Part.from_bytes(data=name.encode(), mime_type="image/jpeg")


def busy(code=503):
    return app.errors.APIError(code, {"error": {"message": "busy"}})


def tool(name, **args):
    return Obj(function_calls=[Obj(name=name, args=args)])


def clause(*evidence):
    return dict(clause_id="A", risk_level="High", category="Deposit",
                financial_exposure_inr=None, plain_language_summary="Check deposit",
                suggested_redline="Refund deposit", contradiction=True,
                evidence=[dict(page=p, quote=q) for p, q in evidence])


class FakeGemma(unittest.TestCase):
    def setUp(self):
        app.transcripts.clear()
        self.sleep = self.enterContext(patch.object(app.time, "sleep"))
        self.http = TestClient(app.app)
        fake = MagicMock()
        self.generate = fake.models.generate_content
        self.enterContext(patch.object(app, "client", return_value=fake))
        fake.__enter__.return_value = fake

    def audit(self, images=("image",)):
        with patch.object(app, "page_images", return_value=list(map(image, images))):
            return self.http.post("/api/audit", files={"files": ("lease.jpg", b"fake")},
                                  data={"language": "English", "kind": "Rental"})

    def ask(self, **extra):
        return self.http.post("/api/ask", json=dict(question="What will four months cost?",
                              clauses=[], pages=["Monthly rent 12000"], **extra))


class OfflineTests(FakeGemma):
    def test_bad_quote_drops_only_that_evidence(self):
        report = dict(clauses=[clause((1, '"rent" - 12000'), (2, "invented"), (2, "deposit"))])
        pages = {"one": "“RENT”  —\n１２０００", "two": "Deposit"}
        self.generate.side_effect = lambda model, contents, **kw: reply(
            pages[contents[1].inline_data.data.decode()] if isinstance(contents, list) else json.dumps(report))
        data = self.audit(["one", "two"]).json()
        self.assertEqual(data["dropped_evidence"], 1)
        self.assertEqual([e["page"] for e in data["clauses"][0]["evidence"]], [1, 2])
        self.assertTrue(data["clauses"][0]["contradiction"])

    def test_one_page_downgrade_and_empty_clause_removal(self):
        report = dict(clauses=[clause((1, "A"), (1, "B"), (2, "C")), clause((1, "missing"), (0, "A"), (1, ""))])
        self.generate.side_effect = lambda contents, **kw: reply("A B" if isinstance(contents, list) else json.dumps(report))
        data = self.audit().json()
        self.assertEqual(data["dropped_evidence"], 4)
        self.assertEqual(len(data["clauses"]), 1)
        self.assertFalse(data["clauses"][0]["contradiction"])

    def test_prose_wrapped_json(self):
        self.generate.side_effect = lambda contents, **kw: reply(
            "Page" if isinstance(contents, list) else 'Here is the report: ```json\n{"clauses":[]}\n``` Done.')
        self.assertEqual(self.audit().json()["clauses"], [])
        self.assertFalse(any("Correct the previous JSON" in c.kwargs["contents"] for c in self.generate.call_args_list))

    def test_validation_retries_once_with_error(self):
        self.generate.side_effect = [reply("Page")] + [reply("{}")] * 4
        self.assertEqual(self.audit().status_code, 502)
        self.assertIn("Field required", self.generate.call_args.kwargs["contents"])
        self.assertEqual(self.generate.call_count, 5)

    def test_parallel_and_ordered(self):
        barrier = threading.Barrier(3, timeout=5)
        last = threading.Event()

        def respond(model, contents, **kwargs):
            if isinstance(contents, str):
                return reply('{"clauses":[]}')
            self.assertEqual(model, app.VISION)
            page = contents[1].inline_data.data.decode()
            barrier.wait()
            if page == "third":
                last.set()
            else:
                self.assertTrue(last.wait(3))
            return reply(page)

        self.generate.side_effect = respond
        pages = ["first", "second", "third"]
        self.assertEqual(self.audit(pages).json()["pages"], pages)

    def test_early_exit_auto_and_manual(self):
        args = dict(base_amount=12000, escalation_pct=0, lock_in_months=11.0, months_stayed=4.0,
                    security_deposit=30000, deposit_forfeited=True, remaining_rent_payable=True)
        name = "calculate_hidden_costs"
        self.generate.return_value = tool(name, **args)
        result = self.http.post("/api/ask", json=dict(question="What does leaving after 4 months cost me?",
            clauses=[], pages=["Rent 12000, no increase. Leave before 11 months and lose the 30000 "
                               "deposit and pay all remaining rent."])).json()
        self.assertIs(type(result["args"]["months_stayed"]), int)
        for line in ["Rent for months stayed (4): ₹48,000.00", "Forfeited deposit: ₹30,000.00",
                     "Rent for remaining lock-in months (7): ₹84,000.00", "Total commitment: ₹162,000.00",
                     "Extra cost of leaving early: ₹114,000.00"]:
            self.assertIn(line, result["text"])
        for sample in (True, False):
            manual = self.http.post("/api/action", json=dict(action=name, clauses=[], sample=sample, **args))
            self.assertEqual(manual.json()["text"], result["text"])

    def test_cost_defaults_and_anniversary(self):
        legacy = app.calculate_hidden_costs(100, 10, 13)
        self.assertIn("Total commitment: ₹1,310.00", legacy)
        self.assertIn("Additional cost from escalation: ₹10.00", legacy)
        self.assertIn("Full term assumed", legacy)
        self.assertIn("Extra cost of leaving early: ₹110.00",
                      app.calculate_hidden_costs(100, 10, 13, 12, remaining_rent_payable=True))
        self.assertIn("Extra cost of leaving early: ₹0.00",
                      app.calculate_hidden_costs(100, 0, 6, 6, 30000, True, True))
        self.assertIn("Total commitment: ₹78,000.00",
                      app.calculate_hidden_costs(12000, 8, 6, 4, 30000, True))

    def test_missing_deposit_is_not_zero(self):
        result = app.calculate_hidden_costs(100, 0, 6, 4, deposit_forfeited=True)
        for label in ["Forfeited deposit", "Total commitment", "Extra cost of leaving early"]:
            self.assertIn(label + ": Unknown", result)

    def test_month_validation_and_manual_defaults(self):
        args = dict(base_amount=100, escalation_pct=0, lock_in_months=6.0)
        name = "calculate_hidden_costs"
        self.generate.return_value = tool(name, **args)
        self.assertEqual(self.http.post("/api/action", json=dict(action=name, clauses=[], **args)).status_code, 200)
        for invalid in [dict(lock_in_months=6.5), dict(months_stayed=True), dict(months_stayed=-1),
                        dict(deposit_forfeited="false"), dict(security_deposit=-1), dict(extra=True)]:
            self.generate.return_value = tool(name, **(args | invalid))
            self.assertEqual(self.ask().status_code, 422)

    def test_landlord_email_defaults(self):
        self.generate.return_value = tool("draft_negotiation_email", clause_ids=["A"])
        data = self.http.post("/api/ask", json=dict(question="Write to my landlord",
                              pages=["Deposit"], clauses=[clause((1, "Deposit"))])).json()
        self.assertIn("Dear Landlord,", data["text"])
        self.assertIn("Could we clarify", data["text"])

    def test_audit_timings_and_stream(self):
        self.generate.side_effect = lambda contents, **kw: reply("Page" if isinstance(contents, list) else '{"clauses":[]}')
        report = self.audit().json()
        with patch.object(app, "page_images", return_value=[image("image")]):
            stream = self.http.post("/api/audit-stream", files={"files": ("lease.jpg", b"fake")},
                                    data={"language": "English", "kind": "Rental"})
        first, second, final = map(json.loads, stream.iter_lines())
        self.assertEqual([first["active"], second["active"]], ["Transcription", "Agreement review"])
        for data in [report, final]:
            self.assertEqual(data["stages"][0]["model"], app.VISION)
            self.assertIn(data["stages"][1]["model"], (app.AUDIT, app.VISION))
            for stage in data["stages"]:
                self.assertGreaterEqual(stage["seconds"], 0)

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
        for call in self.generate.call_args_list:
            self.assertEqual(call.kwargs["config"]["thinking_config"], {"thinking_level": "minimal"})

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

    def test_transient_errors_recover(self):
        for error in [busy(429), busy(500), busy(), busy(504), TimeoutError(), httpx.ReadTimeout("slow")]:
            self.generate.side_effect = [error, tool("calculate_hidden_costs", base_amount=10, escalation_pct=0, lock_in_months=1)]
            self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(self.sleep.call_count, 6)

    def test_single_503_recovers_on_preferred_model(self):
        page = iter([busy(), reply("Page")])
        primary = iter([busy(), reply('{"clauses":[]}')])

        def respond(model, contents, **kwargs):
            if isinstance(contents, str) and model == app.VISION:
                return reply("{}")
            result = next(page if isinstance(contents, list) else primary)
            if isinstance(result, Exception):
                raise result
            return result

        self.generate.side_effect = respond
        data = self.audit().json()
        self.assertEqual([s["model"] for s in data["stages"]], [app.VISION, app.AUDIT])
        for call in self.generate.call_args_list:
            config = call.kwargs["config"]
            self.assertEqual(config["thinking_config"], {"thinking_level": "minimal"})
            app.types.GenerateContentConfig(**config)

    def test_page_retries_26b_before_last_resort(self):
        for failures, winner in [(11, app.VISION), (12, app.AUDIT)]:
            with self.subTest(failures=failures):
                self.generate.reset_mock()
                self.sleep.reset_mock()
                page = iter([busy()] * failures + [reply("Page")])

                def respond(contents, **kwargs):
                    if isinstance(contents, str):
                        return reply('{"clauses":[]}')
                    result = next(page)
                    if isinstance(result, Exception):
                        raise result
                    return result

                self.generate.side_effect = respond
                data = self.audit([str(failures)]).json()
                self.assertEqual(data["stages"][0]["page_models"], [winner])
                self.assertEqual([call.kwargs["model"] for call in self.generate.call_args_list
                                  if isinstance(call.kwargs["contents"], list)], [app.VISION] * failures + [winner])
                self.assertEqual(self.sleep.call_count, 11)
                self.assertTrue(all(0 < call.args[0] <= 4 for call in self.sleep.call_args_list))

    def test_slow_primary_returns_hedge_without_waiting_for_primary(self):
        release = threading.Event()
        entered = threading.Event()
        prompts = {}

        def respond(model, contents, **kwargs):
            if isinstance(contents, list):
                return reply("Page")
            prompts[model] = contents
            if model == app.AUDIT:
                entered.set()
                if not release.wait(3):
                    raise AssertionError("Response waited for the losing request")
            else:
                self.assertTrue(entered.wait(1))
            return reply('{"clauses":[]}')

        self.generate.side_effect = respond
        try:
            started = app.time.monotonic()
            data = self.audit().json()
            self.assertLess(app.time.monotonic() - started, 2)
            self.assertEqual(data["stages"][-1]["model"], app.VISION)
            self.assertEqual(prompts[app.AUDIT], prompts[app.VISION])
        finally:
            release.set()

    def test_invalid_26b_report_cannot_win(self):
        attempts = []
        repaired = threading.Event()

        def respond(model, contents, **kwargs):
            if isinstance(contents, list):
                return reply("Page")
            attempts.append(model)
            if model == app.AUDIT:
                if attempts.count(model) <= 2:
                    raise busy()
                self.assertTrue(repaired.wait(2))
                return reply('{"clauses":[]}')
            if "Correct the previous JSON" in contents:
                repaired.set()
            return reply("{}")

        self.generate.side_effect = respond
        with patch.object(app.random, "uniform", return_value=0):
            data = self.audit().json()
        self.assertEqual(attempts.count(app.AUDIT), 3)
        self.assertEqual(attempts.count(app.VISION), 2)
        self.assertEqual(data["stages"][-1]["model"], app.AUDIT)

    def test_schema_downgrade_keeps_json_and_validation(self):
        for code in (400, 504):
            self.generate.side_effect = [busy(code), reply("{}"), reply('{"clauses":[]}')]
            result, _ = app.report_candidate(app.client(), app.AUDIT, "Review",
                app.time.monotonic() + 30, threading.Event())
            self.assertEqual(result.clauses, [])
            configs = [c.kwargs["config"] for c in self.generate.call_args_list[-3:]]
            self.assertEqual(configs[0]["response_json_schema"], app.Report.model_json_schema())
            for config in configs:
                self.assertEqual(config["response_mime_type"], "application/json")
                self.assertNotIn("response_schema", config)
            for config in configs[1:]:
                self.assertNotIn("response_json_schema", config)

    def test_26b_uses_json_only_on_retry_and_repair(self):
        self.generate.side_effect = [busy(), reply("{}"), reply('{"clauses":[]}')]
        with patch.object(app.random, "uniform", return_value=0):
            result, model = app.report_candidate(app.client(), app.VISION, "Review",
                app.time.monotonic() + 30, threading.Event())
        self.assertEqual((result.clauses, model), ([], app.VISION))
        for call in self.generate.call_args_list:
            self.assertEqual(call.kwargs["config"]["response_mime_type"], "application/json")
            self.assertNotIn("response_json_schema", call.kwargs["config"])

    def test_failed_audit_reuses_transcript(self):
        self.generate.side_effect = [reply("Page")] + [busy()]*12
        with patch.object(app.random, "uniform", return_value=0), patch.object(app, "REVIEW_ATTEMPTS", 6):
            self.assertEqual(self.audit().status_code, 503)
        self.assertEqual(self.generate.call_count, 13)
        self.generate.side_effect = lambda contents, **kw: reply('{"clauses":[]}')
        self.assertEqual(self.audit().json()["pages"], ["Page"])
        self.assertEqual(sum(isinstance(c.kwargs["contents"], list) for c in self.generate.call_args_list), 1)

    def test_budget_limits_call_and_backoff(self):
        self.generate.side_effect = busy()
        with patch.object(app, "ACTION_SECONDS", .25):
            self.assertEqual(self.ask().status_code, 504)
        self.assertLessEqual(self.generate.call_args.kwargs["config"]["http_options"]["timeout"], 250)
        self.sleep.assert_not_called()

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


class RedThreadTests(FakeGemma):
    PAGE = json.dumps([{"box_2d": [100, 50, 150, 900], "text": "1. Rent is INR 12,000."},
                       {"box_2d": [200, 50, 260, 900], "text": "2. Deposit of INR 30,000 is refundable."}])

    def run_audit(self, terms, page=None):
        report = dict(clauses=[clause((1, "deposit of INR 30,000"))], money_terms=terms)
        self.generate.side_effect = lambda contents, **kw: reply(
            (page or self.PAGE) if isinstance(contents, list) else json.dumps(report))
        return self.audit().json()

    def test_quotes_get_positions(self):
        data = self.run_audit(None)
        self.assertEqual(data["marks"], [[{"page": 1, "box": [200, 50, 260, 900]}]])
        self.assertEqual(data["pages"], ["1. Rent is INR 12,000.\n\n2. Deposit of INR 30,000 is refundable."])

    def test_page_survives_a_long_busy_spell(self):
        failures = [busy()] * 60
        self.generate.side_effect = lambda model, contents, **kw: (
            reply('{"clauses":[]}') if isinstance(contents, str) else self.next_page(failures))
        self.assertEqual(self.audit().status_code, 200)
        self.assertEqual(failures, [])

    def next_page(self, failures):
        if failures:
            raise failures.pop()
        return reply(self.PAGE)

    def test_unusable_positions_keep_the_text(self):
        page = self.PAGE.replace("[200, 50, 260, 900]", "[900, 50, 200, 5000]")
        self.assertIsNone(self.run_audit(None, page)["marks"][0][0]["box"])

    def test_truncated_json_keeps_the_text(self):
        self.assertIn("Deposit of INR 30,000", self.run_audit(None, self.PAGE[:-1])["pages"][0])

    def test_money_terms_must_be_in_the_agreement(self):
        self.assertEqual(self.run_audit(dict(monthly_rent=12000, lock_in_months=11, security_deposit=30000))
                         ["money_terms"]["security_deposit"], 30000)
        self.assertIsNone(self.run_audit(dict(monthly_rent=99999, lock_in_months=11))["money_terms"])
        self.assertIsNone(self.run_audit(dict(monthly_rent=12000, lock_in_months=11, security_deposit=55555))
                          ["money_terms"]["security_deposit"])

    def test_bad_money_terms_do_not_fail_the_report(self):
        data = self.run_audit(dict(monthly_rent="lots"))
        self.assertIsNone(data["money_terms"]); self.assertEqual(len(data["clauses"]), 1)


class ReviewSurvivesBusyTests(FakeGemma):
    def test_review_outlasts_many_503s(self):
        failures = [busy()] * 40

        def respond(contents, **kwargs):
            if isinstance(contents, list):
                return reply("Page")
            if failures:
                failures.pop()
                raise busy()
            return reply('{"clauses":[]}')

        self.generate.side_effect = respond
        with patch.object(app.random, "uniform", return_value=0):
            self.assertEqual(self.audit().status_code, 200)

    def test_balance_needs_a_real_quote(self):
        row = dict(topic="Notice", you="3 months", other="7 days", favours="other", page=1, quote="Rent 12000")
        report = dict(clauses=[], balance=[row, {**row, "quote": "invented"}, {**row, "favours": "nobody"}, "junk"])
        self.generate.side_effect = lambda contents, **kw: reply(
            "Rent 12000" if isinstance(contents, list) else json.dumps(report))
        self.assertEqual([r["topic"] for r in self.audit().json()["balance"]], ["Notice"])


class RehearseTests(FakeGemma):
    def send(self, *history):
        return self.http.post("/api/rehearse", json=dict(kind="Rental", language="English",
            clauses=[clause((1, "deposit"))], history=[dict(role=r, text=x) for r, x in history]))

    def test_reply_tip_and_known_clauses_only(self):
        self.generate.side_effect = [reply("oops"), reply(json.dumps(
            dict(reply="Fine.", tip="Get it in writing.", agreed_clause_ids=["A", "Z", "A"])))]
        data = self.send(("you", "Refund my deposit")).json()
        self.assertEqual((data["reply"], data["agreed_clause_ids"]), ("Fine.", ["A"]))

    def test_user_must_speak_last(self):
        self.assertEqual(self.send(("you", "Hi"), ("other", "Hello")).status_code, 422)
        self.generate.assert_not_called()

    def test_unreadable_reply_is_reported(self):
        self.generate.side_effect = [reply("no"), reply("no")]
        self.assertEqual(self.send(("you", "Hi")).status_code, 502)


class EscalationPeriodTest(unittest.TestCase):
    def test_half_yearly_increase(self):
        result = app.calculate_hidden_costs(12000, 10, 11, 4, 30000, True, True, escalation_every_months=6)
        self.assertIn("\u20b990,000.00", result)
        self.assertIn("\u20b9168,000.00", result)
        self.assertIn("every 6 months", result)


