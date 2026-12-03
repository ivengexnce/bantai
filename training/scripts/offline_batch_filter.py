#!/usr/bin/env python3
"""
BANTAI Offline Gold Dataset Filter Pipeline

Two-stage offline quality gate before LoRA / DPO fine-tuning:
  1. Code Verifier (Free & Fast): Extracts fenced Python / TypeScript / JavaScript / JSON
     code blocks and validates syntax with `ast.parse` and the TypeScript compiler AST parser.
     Any syntax error drops the example immediately.
  2. LLM-as-a-Judge (Offline Batch): Scores consented, PII-scrubbed turns 1-5 on Accuracy,
     Hinglish/English Clarity, and Absence of Hallucination via local Ollama. Only 4/5 and 5/5
     examples advance into the Gold SFT/DPO datasets.
"""

import argparse
import ast
import json
import os
import re
import shutil
import subprocess
import tempfile
import textwrap
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple


CODE_FENCE_RE = re.compile(r"```([a-zA-Z0-9_+-]*)\s*\n([\s\S]*?)```", re.MULTILINE)
JSON_OBJ_RE = re.compile(r"\{[\s\S]*\}")
UNSCRUBBED_SECRET_RE = re.compile(
    r"(sk-[a-zA-Z0-9_\-]{16,}|ghp_[a-zA-Z0-9_\-]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})"
)

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent
DEFAULT_INPUT = REPO_ROOT / "backend" / "data" / "learning_datasets" / "approved_examples_buffer.jsonl"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "backend" / "data" / "learning_datasets" / "gold_filtered"
TS_VERIFIER_SCRIPT = SCRIPT_DIR / "verify_ts_syntax.mjs"

PYTHON_LANGS = {"python", "py"}
TS_JS_LANGS = {"ts", "typescript", "tsx", "js", "javascript", "jsx"}
JSON_LANGS = {"json"}


@dataclass(frozen=True)
class FilterStats:
    """Summary counts emitted by an offline Gold filter run."""

    total_read: int
    dropped_low_signal: int
    dropped_unscrubbed: int
    dropped_code_syntax: int
    dropped_judge_low: int
    dropped_judge_error: int
    gold_sft_count: int
    gold_dpo_count: int


def extract_code_blocks(markdown_text: str) -> List[Tuple[str, str]]:
    """Extract (language, code) pairs from fenced markdown code blocks."""
    blocks: List[Tuple[str, str]] = []
    for match in CODE_FENCE_RE.finditer(markdown_text or ""):
        lang = (match.group(1) or "").strip().lower()
        code = textwrap.dedent(match.group(2) or "").strip()
        if code:
            blocks.append((lang, code))
    return blocks


def verify_python_syntax(code: str) -> Tuple[bool, Optional[str]]:
    """Validate Python code block syntax using `ast.parse` without executing code."""
    try:
        ast.parse(code)
        return True, None
    except SyntaxError as exc:
        return False, f"Python SyntaxError line {exc.lineno}: {exc.msg}"


def verify_json_syntax(code: str) -> Tuple[bool, Optional[str]]:
    """Validate JSON code block syntax cleanly."""
    try:
        json.loads(code)
        return True, None
    except json.JSONDecodeError as exc:
        return False, f"JSON SyntaxError line {exc.lineno}: {exc.msg}"


def verify_ts_js_blocks_batch(items: List[Dict[str, str]]) -> Dict[str, Tuple[bool, Optional[str]]]:
    """Validate all TypeScript/JavaScript code blocks in a single Node compiler pass."""
    if not items:
        return {}

    node_bin = shutil.which("node")
    if not node_bin:
        raise RuntimeError("Node.js binary not found on PATH; cannot run TypeScript syntax verifier.")
    if not TS_VERIFIER_SCRIPT.exists():
        raise FileNotFoundError(f"Missing TypeScript verifier helper: {TS_VERIFIER_SCRIPT}")

    proc = subprocess.run(
        [node_bin, str(TS_VERIFIER_SCRIPT)],
        input=json.dumps(items),
        text=True,
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"TS verifier failed (exit {proc.returncode}): {proc.stderr.strip()}")

    parsed = json.loads(proc.stdout or "[]")
    results: Dict[str, Tuple[bool, Optional[str]]] = {}
    for entry in parsed:
        errs = entry.get("errors") or []
        results[str(entry["id"])] = (bool(entry.get("ok")), "; ".join(errs) if errs else None)
    return results


def verify_records_code_blocks(records: List[Dict[str, Any]]) -> Dict[int, Optional[str]]:
    """
    Verify all Python/TS/JS/JSON code blocks across `records`.
    Returns mapping `{record_index: error_reason}` (None when all blocks are syntactically valid).
    """
    errors: Dict[int, Optional[str]] = {idx: None for idx in range(len(records))}
    ts_batch: List[Dict[str, str]] = []
    ts_owner_map: Dict[str, int] = {}

    for idx, rec in enumerate(records):
        assistant_text = _extract_assistant_text(rec)
        blocks = extract_code_blocks(assistant_text)
        for block_idx, (lang, code) in enumerate(blocks):
            if lang in PYTHON_LANGS:
                ok, reason = verify_python_syntax(code)
                if not ok:
                    errors[idx] = reason
                    break
            elif lang in JSON_LANGS:
                ok, reason = verify_json_syntax(code)
                if not ok:
                    errors[idx] = reason
                    break
            elif lang in TS_JS_LANGS:
                block_id = f"{idx}:{block_idx}"
                ts_batch.append({"id": block_id, "lang": lang, "code": code})
                ts_owner_map[block_id] = idx

    if ts_batch:
        ts_results = verify_ts_js_blocks_batch(ts_batch)
        for block_id, (ok, reason) in ts_results.items():
            owner_idx = ts_owner_map[block_id]
            if not ok and errors[owner_idx] is None:
                errors[owner_idx] = reason or "TypeScript/JavaScript syntax error"

    return errors


def _extract_user_text(record: Dict[str, Any]) -> str:
    for msg in record.get("messages") or []:
        if msg.get("role") == "user":
            return str(msg.get("content") or "")
    return ""


def _extract_assistant_text(record: Dict[str, Any]) -> str:
    for msg in reversed(record.get("messages") or []):
        if msg.get("role") == "assistant":
            return str(msg.get("content") or "")
    return ""


def is_record_scrub_safe(record: Dict[str, Any]) -> bool:
    """Reject records with obvious unredacted secret tokens before batch export or judge calls."""
    combined = f"{_extract_user_text(record)}\n{_extract_assistant_text(record)}\n{record.get('rejectedResponse', '')}"
    return not bool(UNSCRUBBED_SECRET_RE.search(combined))


def build_judge_prompt(user_query: str, assistant_response: str) -> str:
    """Create strict evaluation prompt scoring Accuracy, Hinglish Clarity, and Hallucination Safety (1-5)."""
    return (
        "You are a strict training-data quality judge for an AI coding and Hinglish assistant.\n"
        "Rate the assistant response on a 1-5 integer scale across three criteria:\n"
        "1. accuracy: factual & technical correctness\n"
        "2. clarity: clear, natural Hinglish/English phrasing\n"
        "3. no_hallucination: avoids fabricated APIs, fake files, or made-up claims\n\n"
        "Respond ONLY with valid JSON matching:\n"
        '{"accuracy": 1-5, "clarity": 1-5, "no_hallucination": 1-5, "overall_score": 1-5, "reason": "short note"}\n\n'
        f"USER PROMPT:\n{user_query[:3000]}\n\n"
        f"ASSISTANT RESPONSE:\n{assistant_response[:5000]}"
    )


def parse_judge_score(raw_text: str) -> Tuple[Optional[int], Dict[str, Any]]:
    """Parse integer `overall_score` (1-5) safely from judge model output."""
    match = JSON_OBJ_RE.search(raw_text or "")
    if not match:
        return None, {}
    try:
        payload = json.loads(match.group(0))
        score_val = payload.get("overall_score")
        if score_val is None and all(k in payload for k in ("accuracy", "clarity", "no_hallucination")):
            avg = (float(payload["accuracy"]) + float(payload["clarity"]) + float(payload["no_hallucination"])) / 3.0
            score_val = round(avg)
        if score_val is None:
            return None, payload
        clamped = max(1, min(5, int(round(float(score_val)))))
        return clamped, payload
    except (ValueError, TypeError, json.JSONDecodeError):
        return None, {}


def call_ollama_judge(
    user_query: str,
    assistant_response: str,
    model: str,
    ollama_url: str,
    timeout_sec: int = 60,
) -> Tuple[Optional[int], Dict[str, Any]]:
    """Call local Ollama /api/chat in JSON mode to score a single scrubbed interaction."""
    endpoint = f"{ollama_url.rstrip('/')}/api/chat"
    body = {
        "model": model,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.0},
        "messages": [
            {"role": "system", "content": "Output strict JSON evaluation scores only."},
            {"role": "user", "content": build_judge_prompt(user_query, assistant_response)},
        ],
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
        raw_resp = resp.read().decode("utf-8")
    parsed_resp = json.loads(raw_resp)
    content = (parsed_resp.get("message") or {}).get("content") or ""
    return parse_judge_score(content)


def _write_jsonl_atomic(target: Path, rows: List[Dict[str, Any]]) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(target.parent), prefix=".tmp_", suffix=".jsonl")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            for row in rows:
                fh.write(json.dumps(row, ensure_ascii=False) + "\n")
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def run_offline_filter(
    input_path: Path,
    output_dir: Path,
    min_quality_score: float = 0.5,
    judge_min_score: int = 4,
    skip_judge: bool = False,
    judge_model: str = "qwen2.5:14b",
    ollama_url: str = "http://localhost:11434",
    judge_fn: Optional[Callable[[str, str], Tuple[Optional[int], Dict[str, Any]]]] = None,
) -> FilterStats:
    """Run code syntax verifier + LLM-as-a-Judge batch filter and emit Gold SFT/DPO JSONL outputs."""
    if not input_path.exists():
        raise FileNotFoundError(f"Input JSONL buffer not found: {input_path}")

    raw_records: List[Dict[str, Any]] = []
    for line in input_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        raw_records.append(json.loads(line))

    pre_screened: List[Dict[str, Any]] = []
    audit_drops: List[Dict[str, Any]] = []
    dropped_low_signal = 0
    dropped_unscrubbed = 0

    for rec in raw_records:
        score = float(rec.get("qualityScore", 0.0))
        if score < min_quality_score:
            dropped_low_signal += 1
            audit_drops.append({"id": rec.get("id"), "stage": "signal_gate", "reason": f"qualityScore {score} < {min_quality_score}"})
            continue
        if not is_record_scrub_safe(rec):
            dropped_unscrubbed += 1
            audit_drops.append({"id": rec.get("id"), "stage": "pii_guard", "reason": "Unredacted secret/token detected"})
            continue
        pre_screened.append(rec)

    # Stage 1: Fast AST / TypeScript Compiler Syntax Gate
    code_errors = verify_records_code_blocks(pre_screened)
    code_passed: List[Dict[str, Any]] = []
    dropped_code_syntax = 0

    for idx, rec in enumerate(pre_screened):
        err = code_errors.get(idx)
        if err:
            dropped_code_syntax += 1
            audit_drops.append({"id": rec.get("id"), "stage": "code_verifier", "reason": err})
            continue
        code_passed.append(rec)

    # Stage 2: Offline LLM-as-a-Judge (keeps >= 4/5)
    gold_sft: List[Dict[str, Any]] = []
    gold_dpo: List[Dict[str, Any]] = []
    dropped_judge_low = 0
    dropped_judge_error = 0

    active_judge = judge_fn or (
        lambda q, a: call_ollama_judge(q, a, model=judge_model, ollama_url=ollama_url)
    )

    for rec in code_passed:
        if skip_judge:
            enriched = dict(rec)
        else:
            user_q = _extract_user_text(rec)
            assistant_a = _extract_assistant_text(rec)
            try:
                judge_score, judge_detail = active_judge(user_q, assistant_a)
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
                dropped_judge_error += 1
                audit_drops.append({"id": rec.get("id"), "stage": "llm_judge", "reason": f"Judge error: {exc}"})
                continue

            if judge_score is None:
                dropped_judge_error += 1
                audit_drops.append({"id": rec.get("id"), "stage": "llm_judge", "reason": "Judge returned unparseable score"})
                continue

            if judge_score < judge_min_score:
                dropped_judge_low += 1
                audit_drops.append({
                    "id": rec.get("id"),
                    "stage": "llm_judge",
                    "reason": f"Judge score {judge_score} < {judge_min_score}",
                    "details": judge_detail,
                })
                continue

            enriched = {**rec, "judgeScore": judge_score, "judgeDetail": judge_detail}

        gold_sft.append(enriched)
        if enriched.get("rejectedResponse") and float(enriched.get("qualityScore", 0.0)) >= 0.75:
            gold_dpo.append({
                "id": enriched.get("id"),
                "prompt": _extract_user_text(enriched),
                "chosen": _extract_assistant_text(enriched),
                "rejected": enriched["rejectedResponse"],
                "personalityMode": enriched.get("personalityMode", "balanced"),
                "qualityScore": enriched.get("qualityScore"),
                **({"judgeScore": enriched["judgeScore"]} if "judgeScore" in enriched else {}),
            })

    output_dir.mkdir(parents=True, exist_ok=True)
    _write_jsonl_atomic(output_dir / "gold_sft.jsonl", gold_sft)
    _write_jsonl_atomic(output_dir / "gold_dpo.jsonl", gold_dpo)
    _write_jsonl_atomic(output_dir / "rejected_audit.jsonl", audit_drops)

    stats = FilterStats(
        total_read=len(raw_records),
        dropped_low_signal=dropped_low_signal,
        dropped_unscrubbed=dropped_unscrubbed,
        dropped_code_syntax=dropped_code_syntax,
        dropped_judge_low=dropped_judge_low,
        dropped_judge_error=dropped_judge_error,
        gold_sft_count=len(gold_sft),
        gold_dpo_count=len(gold_dpo),
    )

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "inputPath": str(input_path),
        "judgeModel": None if skip_judge else judge_model,
        "minQualityScore": min_quality_score,
        "judgeMinScore": judge_min_score,
        **stats.__dict__,
    }
    (output_dir / "gold_filter_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return stats


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="BANTAI Offline Gold Dataset Code + LLM-Judge Filter")
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="Path to consented JSONL buffer")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR, help="Destination directory for Gold JSONL")
    parser.add_argument("--min-quality-score", type=float, default=0.50, help="Minimum turn qualityScore to evaluate")
    parser.add_argument("--judge-min-score", type=int, default=4, help="Minimum LLM-as-a-Judge score (1-5)")
    parser.add_argument("--judge-model", type=str, default=os.environ.get("BANTAI_JUDGE_MODEL", "qwen2.5:14b"))
    parser.add_argument("--ollama-url", type=str, default=os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434"))
    parser.add_argument("--skip-judge", action="store_true", help="Run Code Verifier + PII gate without calling Ollama")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    stats = run_offline_filter(
        input_path=args.input,
        output_dir=args.output_dir,
        min_quality_score=args.min_quality_score,
        judge_min_score=args.judge_min_score,
        skip_judge=args.skip_judge,
        judge_model=args.judge_model,
        ollama_url=args.ollama_url,
    )
    print(json.dumps(stats.__dict__, indent=2))


if __name__ == "__main__":
    main()
