"""Private model. Select among bounded actions only. Never accept generated facts."""

import json
import os
import urllib.request


def select(facts, choices, stage):
    model = os.getenv("WALTER_MODEL", "qwen3:8b")
    if not model or not choices:
        raise ValueError("disabled")
    port = int(os.getenv("WALTER_MODEL_PORT", "11594"))
    # Only anonymous categorical facts, no messages, documents or commercial terms.
    if stage == "plan":
        rules = (
            "Pick the single most urgent open task for a manufacturing buyer. "
            "When reply is true choose reply, even if a drawing mismatch remains. "
            "Else if near_term_signal is true AND dispatch is available choose dispatch. "
            "Else if drawing_mismatch is true AND drawing is available choose drawing. Else if dates_moved is true and schedule is available choose schedule. "
            "For remaining choices prioritize approvals, contract verification, receipt investigation, waiting for a response, then capacity. "
            "Only choose an available action. You have no permission to transact."
        )
        request = json.dumps({"facts": facts, "choices": choices})
        if facts["reply"]:
            request += " A supplier has answered. Read that response first."
        elif "contract" in choices and "receipt" in choices and len(choices) == 2:
            request += " There is contractual exposure before the routine receiving check."
    elif stage == "strategy":
        rules = (
            "Choose a useful buyer question. A shared origin calls for independent transport capacity. "
            "Request a breakdown if the price basis differs. Check production allocation for a delivery problem. "
            "Protect confidential details. Choose only the supplied strategy name."
        )
        request = json.dumps({"evidence": facts, "possible_question_types": choices})
    else:
        rules = (
            "Independently decide whether a supplier award must be held. Read capacity_verified first. "
            "When capacity_verified is false, always output hold. When true, also output hold if drawing_mismatch or qualification_uncertain is true. "
            "Only output review if capacity_verified is true AND drawing_mismatch is false AND qualification_uncertain is false."
        )
        request = json.dumps(
            {k: facts[k] for k in ("capacity_verified", "drawing_mismatch", "qualification_uncertain")}
        )
    payload = {
        "model": model,
        "stream": False,
        "think": False,
        "keep_alive": "90s",
        "format": {
            "type": "object",
            "properties": {"choice": {"type": "string", "enum": choices}},
            "required": ["choice"],
            "additionalProperties": False,
        },
        "options": {"temperature": 0, "seed": 41, "num_predict": 45, "num_ctx": 2048},
        "messages": [{"role": "system", "content": rules}, {"role": "user", "content": request}],
    }
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}/api/chat",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )

    class Local(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **kw):
            return None

    with urllib.request.build_opener(Local(), urllib.request.ProxyHandler({})).open(req, timeout=22) as r:
        out = json.load(r)
    answer = json.loads(out["message"]["content"])["choice"]
    if answer not in choices:
        raise ValueError("Invalid plan")
    return answer
