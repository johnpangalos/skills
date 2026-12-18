"""Per-thread token usage from `claude -p --output-format stream-json --verbose` traces.

    python3 -I usage.py trace.jsonl [trace.jsonl ...]

For each trace and each thread (main, or a subagent by its parent tool_use_id):
the model, the number of model calls, the first call's prompt size (fresh input +
cache write + cache read, i.e. what the thread pays just to start), and summed
fresh input, cache writes, cache reads and output. Also the trace's own cost
split by model from the final result event.
"""

import json
import sys


def threads(path):
    seen = {}
    order = []
    result = None
    for line in open(path, errors="replace"):
        try:
            e = json.loads(line)
        except json.JSONDecodeError:
            continue
        if e.get("type") == "result":
            result = e
        if e.get("type") != "assistant" or not e.get("message", {}).get("usage"):
            continue
        m = e["message"]
        key = m.get("id")
        if key not in seen:
            order.append(key)
        prev = seen.get(key)
        # a message streams as several events; keep the one with the most output
        if prev is None or m["usage"].get("output_tokens", 0) >= prev[2].get("output_tokens", 0):
            seen[key] = (e.get("parent_tool_use_id") or "main", m.get("model"), m["usage"])
    out = {}
    for key in order:
        thread, model, u = seen[key]
        t = out.setdefault(thread, {"model": model, "calls": 0, "first_prompt": None,
                                    "input": 0, "cache_write": 0, "cache_read": 0, "output": 0})
        prompt = u.get("input_tokens", 0) + u.get("cache_creation_input_tokens", 0) + u.get("cache_read_input_tokens", 0)
        if t["first_prompt"] is None:
            t["first_prompt"] = prompt
            t["first_cache_read"] = u.get("cache_read_input_tokens", 0)
        t["calls"] += 1
        t["input"] += u.get("input_tokens", 0)
        t["cache_write"] += u.get("cache_creation_input_tokens", 0)
        t["cache_read"] += u.get("cache_read_input_tokens", 0)
        t["output"] += u.get("output_tokens", 0)
    cost = {}
    if result and result.get("modelUsage"):
        cost = {k: round(v.get("costUSD", 0), 4) for k, v in result["modelUsage"].items()}
    return out, cost, (result or {}).get("total_cost_usd")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        ts, cost, total = threads(p)
        print(f"== {p.rsplit('/', 1)[-1]}  total ${total}  by model {cost}")
        for name, t in ts.items():
            label = "main" if name == "main" else f"sub {name[-6:]}"
            print(f"  {label:11} {t['model']:20} calls {t['calls']:2}  first prompt {t['first_prompt']:6} "
                  f"(cache read {t['first_cache_read']:6})  in {t['input']:6}  cw {t['cache_write']:6}  "
                  f"cr {t['cache_read']:7}  out {t['output']:5}")
