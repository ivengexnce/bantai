#!/usr/bin/env python3
"""
BANTAI Stage-2 + Stage-3 Trainer
Gold SFT -> DPO Preference Alignment -> Merged FP16 Export -> Optional GGUF Quantization
"""

from __future__ import annotations

import argparse
import gc
import hashlib
import json
import logging
import os
import shutil
import subprocess
import sys
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import torch
from datasets import Dataset
from peft import LoraConfig, PeftModel, get_peft_model, prepare_model_for_kbit_training
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    DataCollatorForSeq2Seq,
    EarlyStoppingCallback,
    set_seed,
)
from trl import DPOConfig, DPOTrainer, SFTConfig, SFTTrainer


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger("bantai.trainer")


@dataclass
class ModelConfig:
    base_model: str = "Qwen/Qwen2.5-3B-Instruct"
    trust_remote_code: bool = True
    lora_r: int = 16
    lora_alpha: int = 32
    lora_dropout: float = 0.05
    lora_target_modules: list[str] = field(default_factory=lambda: [
        "q_proj", "k_proj", "v_proj", "o_proj",
        "gate_proj", "up_proj", "down_proj",
    ])
    load_in_4bit: bool = True
    bnb_4bit_quant_type: str = "nf4"
    use_double_quant: bool = True
    use_flash_attention: bool = True


@dataclass
class DataConfig:
    sft_jsonl: str = "./backend/data/learning_datasets/gold_filtered/gold_sft.jsonl"
    dpo_jsonl: str = "./backend/data/learning_datasets/gold_filtered/gold_dpo.jsonl"
    max_seq_len: int = 512
    sft_val_split: float = 0.1
    dpo_val_split: float = 0.1
    deduplicate: bool = True


@dataclass
class SFTStageConfig:
    epochs: int = 3
    per_device_batch: int = 1
    grad_accumulation: int = 8
    lr: float = 2e-4
    lr_scheduler: str = "cosine"
    warmup_fraction: float = 0.08
    weight_decay: float = 0.01
    max_grad_norm: float = 1.0
    neftune_noise_alpha: Optional[float] = 5.0


@dataclass
class DPOAlignConfig:
    enabled: bool = True
    min_rows: int = 4
    epochs: int = 1
    per_device_batch: int = 1
    grad_accumulation: int = 4
    lr: float = 5e-5
    beta: float = 0.1
    loss_type: str = "sigmoid"
    max_grad_norm: float = 1.0


@dataclass
class ExportConfig:
    output_dir: str = "./models/adapters/bantai_v2"
    merge_on_cpu: bool = True
    safe_serialization: bool = True
    run_gguf: bool = False
    gguf_quant_type: str = "Q4_K_M"
    llama_cpp_path: str = "./llama.cpp"


@dataclass
class RunConfig:
    seed: int = 42
    report_to: str = "none"
    run_name: str = "bantai_v2"
    resume_from_checkpoint: Optional[str] = None
    early_stopping_patience: int = 3
    save_total_limit: int = 2
    allow_cpu: bool = False


@dataclass
class BantaiConfig:
    model: ModelConfig = field(default_factory=ModelConfig)
    data: DataConfig = field(default_factory=DataConfig)
    sft: SFTStageConfig = field(default_factory=SFTStageConfig)
    dpo: DPOAlignConfig = field(default_factory=DPOAlignConfig)
    export: ExportConfig = field(default_factory=ExportConfig)
    run: RunConfig = field(default_factory=RunConfig)


def _row_fingerprint(row: dict) -> str:
    return hashlib.sha256(json.dumps(row, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def deduplicate(rows: list[dict]) -> list[dict]:
    seen, out = set(), []
    for r in rows:
        fp = _row_fingerprint(r)
        if fp not in seen:
            seen.add(fp)
            out.append(r)
    removed = len(rows) - len(out)
    if removed:
        log.info("Deduplication removed %d/%d rows.", removed, len(rows))
    return out


def load_jsonl(path: str) -> list[dict]:
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Dataset not found: {path}")
    rows = []
    with p.open("r", encoding="utf-8") as f:
        for i, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError as e:
                log.warning("Skipping malformed JSON on line %d: %s", i, e)
    log.info("Loaded %d rows from %s", len(rows), path)
    return rows


def vram_summary() -> str:
    if not torch.cuda.is_available():
        return "CUDA unavailable (CPU mode)"
    allocated = torch.cuda.memory_allocated() / 1e9
    reserved = torch.cuda.memory_reserved() / 1e9
    total = torch.cuda.get_device_properties(0).total_memory / 1e9
    return f"{allocated:.2f}GB alloc / {reserved:.2f}GB reserved / {total:.2f}GB total"


def flush_memory():
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.synchronize()


def _compute_dtype() -> torch.dtype:
    if not torch.cuda.is_available():
        return torch.float32
    return torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16


def _has_flash_attn() -> bool:
    try:
        import flash_attn  # noqa: F401
        return True
    except ImportError:
        return False


def _common_prefix_len(a: list[int], b: list[int]) -> int:
    limit = min(len(a), len(b))
    idx = 0
    while idx < limit and a[idx] == b[idx]:
        idx += 1
    return idx


def _render_chat_text(tokenizer, messages: list[dict], add_generation_prompt: bool = False) -> str:
    if not messages:
        return ""
    if getattr(tokenizer, "chat_template", None):
        return tokenizer.apply_chat_template(
            messages,
            tokenize=False,
            add_generation_prompt=add_generation_prompt,
        )
    rendered = "".join(f"<|{m['role']}|>\n{m['content']}\n" for m in messages)
    if add_generation_prompt:
        rendered += "<|assistant|>\n"
    return rendered


def save_config(cfg: BantaiConfig, output_dir: str):
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    cfg_path = os.path.join(output_dir, "bantai_train_config.json")
    with open(cfg_path, "w", encoding="utf-8") as f:
        json.dump(asdict(cfg), f, indent=2)
    log.info("Training config saved to %s", cfg_path)


def build_sft_dataset(raw_rows: list[dict], tokenizer, cfg: DataConfig) -> Dataset:
    """Tokenize multi-turn chat rows and mask non-assistant tokens with -100."""
    if cfg.deduplicate:
        raw_rows = deduplicate(raw_rows)

    records, skipped = [], 0
    for r in raw_rows:
        raw_msgs = r.get("messages")
        if not isinstance(raw_msgs, list) or len(raw_msgs) < 2:
            skipped += 1
            continue

        messages: list[dict] = []
        sys_prompt = (r.get("systemPrompt") or "").strip()
        if sys_prompt and raw_msgs[0].get("role") != "system":
            messages.append({"role": "system", "content": sys_prompt})
        for m in raw_msgs:
            if isinstance(m, dict) and isinstance(m.get("role"), str) and isinstance(m.get("content"), str):
                messages.append({"role": m["role"], "content": m["content"]})

        assistant_indices = [i for i, m in enumerate(messages) if m["role"] == "assistant"]
        if not assistant_indices:
            skipped += 1
            continue

        full_text = _render_chat_text(tokenizer, messages, add_generation_prompt=False)
        input_ids = tokenizer.encode(full_text, add_special_tokens=False)
        if len(input_ids) > cfg.max_seq_len:
            skipped += 1
            continue

        labels = [-100] * len(input_ids)
        for idx in assistant_indices:
            prompt_text = _render_chat_text(tokenizer, messages[:idx], add_generation_prompt=True)
            upto_text = _render_chat_text(tokenizer, messages[: idx + 1], add_generation_prompt=False)
            prompt_ids = tokenizer.encode(prompt_text, add_special_tokens=False) if prompt_text else []
            upto_ids = tokenizer.encode(upto_text, add_special_tokens=False)

            start = _common_prefix_len(prompt_ids, input_ids) if prompt_ids else 0
            end = _common_prefix_len(upto_ids, input_ids)
            for pos in range(start, end):
                labels[pos] = input_ids[pos]

        if not any(lbl != -100 for lbl in labels):
            skipped += 1
            continue

        records.append({
            "input_ids": input_ids,
            "attention_mask": [1] * len(input_ids),
            "labels": labels,
        })

    log.info("SFT dataset: %d kept, %d skipped (too long / malformed).", len(records), skipped)
    if not records:
        raise ValueError("SFT dataset is empty after filtering — check your JSONL schema or --max_seq_len.")
    return Dataset.from_list(records)


def build_dpo_dataset(raw_rows: list[dict], tokenizer, cfg: DataConfig) -> Dataset:
    if cfg.deduplicate:
        raw_rows = deduplicate(raw_rows)

    formatted, skipped = [], 0
    prompt_budget = max(64, cfg.max_seq_len // 2)

    for r in raw_rows:
        prompt = (r.get("prompt") or "").strip()
        chosen = (r.get("chosen") or "").strip()
        rejected = (r.get("rejected") or "").strip()

        if not (prompt and chosen and rejected) or chosen == rejected:
            skipped += 1
            continue

        prompt_msgs: list[dict] = []
        sys_prompt = (r.get("systemPrompt") or "").strip()
        if sys_prompt:
            prompt_msgs.append({"role": "system", "content": sys_prompt})
        prompt_msgs.append({"role": "user", "content": prompt})

        prompt_text = _render_chat_text(tokenizer, prompt_msgs, add_generation_prompt=True)
        if len(tokenizer.encode(prompt_text, add_special_tokens=False)) > prompt_budget:
            skipped += 1
            continue

        formatted.append({"prompt": prompt_text, "chosen": chosen, "rejected": rejected})

    log.info("DPO dataset: %d kept, %d skipped.", len(formatted), skipped)
    return Dataset.from_list(formatted)


def build_tokenizer(cfg: BantaiConfig):
    tokenizer = AutoTokenizer.from_pretrained(
        cfg.model.base_model, trust_remote_code=cfg.model.trust_remote_code
    )
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    tokenizer.padding_side = "right"
    log.info("Tokenizer loaded. Vocab size: %d | Pad token: %s", len(tokenizer), tokenizer.pad_token)
    return tokenizer


def build_base_model(cfg: BantaiConfig):
    cuda_ok = torch.cuda.is_available()
    if not cuda_ok and not cfg.run.allow_cpu:
        raise RuntimeError("CUDA is unavailable; re-run with --allow_cpu for FP32 CPU fallback.")

    kwargs: dict = dict(
        trust_remote_code=cfg.model.trust_remote_code,
        low_cpu_mem_usage=True,
    )

    if cuda_ok and cfg.model.load_in_4bit:
        kwargs["quantization_config"] = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type=cfg.model.bnb_4bit_quant_type,
            bnb_4bit_compute_dtype=_compute_dtype(),
            bnb_4bit_use_double_quant=cfg.model.use_double_quant,
        )
        kwargs["device_map"] = "auto"
        use_fa2 = cfg.model.use_flash_attention and _has_flash_attn()
        if use_fa2:
            kwargs["attn_implementation"] = "flash_attention_2"
            log.info("Flash Attention 2 enabled.")
        else:
            log.info("Using standard SDPA attention.")
    else:
        log.info("Loading model without 4-bit quantization (%s).", "CUDA" if cuda_ok else "CPU FP32")

    model = AutoModelForCausalLM.from_pretrained(cfg.model.base_model, **kwargs)
    model.config.use_cache = False
    if cuda_ok and cfg.model.load_in_4bit:
        model = prepare_model_for_kbit_training(
            model,
            use_gradient_checkpointing=True,
            gradient_checkpointing_kwargs={"use_reentrant": False},
        )
    log.info("Base model loaded. %s", vram_summary())
    return model


def apply_lora(model, cfg: ModelConfig):
    lora_cfg = LoraConfig(
        r=cfg.lora_r,
        lora_alpha=cfg.lora_alpha,
        lora_dropout=cfg.lora_dropout,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=cfg.lora_target_modules,
    )
    model = get_peft_model(model, lora_cfg)
    trainable, total = model.get_nb_trainable_parameters()
    log.info("LoRA applied. Trainable params: %d / %d (%.3f%%)", trainable, total, 100 * trainable / total)
    return model


def _safe_split(dataset: Dataset, val_split: float, seed: int) -> tuple[Dataset, Optional[Dataset]]:
    if val_split <= 0.0 or len(dataset) < 5:
        return dataset, None
    test_count = max(1, int(round(len(dataset) * val_split)))
    if test_count >= len(dataset):
        return dataset, None
    split = dataset.train_test_split(test_size=test_count, seed=seed)
    return split["train"], split["test"]


def run_sft(model, tokenizer, cfg: BantaiConfig):
    log.info("=" * 60)
    log.info("STAGE 1 - Supervised Fine-Tuning (SFT)")
    log.info("=" * 60)

    raw = load_jsonl(cfg.data.sft_jsonl)
    full_ds = build_sft_dataset(raw, tokenizer, cfg.data)
    train_ds, eval_ds = _safe_split(full_ds, cfg.data.sft_val_split, cfg.run.seed)
    has_eval = eval_ds is not None

    cuda_ok = torch.cuda.is_available()
    use_bf16 = cuda_ok and torch.cuda.is_bf16_supported()
    adapter_dir = os.path.join(cfg.export.output_dir, "adapter_sft")

    sft_args = SFTConfig(
        output_dir=os.path.join(cfg.export.output_dir, "sft_ckpt"),
        per_device_train_batch_size=cfg.sft.per_device_batch,
        per_device_eval_batch_size=cfg.sft.per_device_batch,
        gradient_accumulation_steps=cfg.sft.grad_accumulation,
        learning_rate=cfg.sft.lr,
        lr_scheduler_type=cfg.sft.lr_scheduler,
        warmup_steps=cfg.sft.warmup_fraction,
        weight_decay=cfg.sft.weight_decay,
        max_grad_norm=cfg.sft.max_grad_norm,
        num_train_epochs=cfg.sft.epochs,
        bf16=use_bf16,
        fp16=cuda_ok and not use_bf16,
        use_cpu=not cuda_ok,
        optim="paged_adamw_8bit" if (cuda_ok and cfg.model.load_in_4bit) else "adamw_torch",
        eval_strategy="epoch" if has_eval else "no",
        save_strategy="epoch" if has_eval else "no",
        load_best_model_at_end=has_eval,
        metric_for_best_model="eval_loss" if has_eval else None,
        greater_is_better=False if has_eval else None,
        save_total_limit=cfg.run.save_total_limit if has_eval else None,
        logging_steps=10,
        report_to=cfg.run.report_to,
        run_name=f"{cfg.run.run_name}_sft",
        seed=cfg.run.seed,
        dataloader_num_workers=0,
        group_by_length=True,
        max_length=cfg.data.max_seq_len,
        packing=False,
        neftune_noise_alpha=cfg.sft.neftune_noise_alpha,
        dataset_kwargs={"skip_prepare_dataset": True},
    )

    callbacks = []
    if has_eval and cfg.run.early_stopping_patience > 0:
        callbacks.append(EarlyStoppingCallback(early_stopping_patience=cfg.run.early_stopping_patience))

    collator = DataCollatorForSeq2Seq(
        tokenizer=tokenizer,
        pad_to_multiple_of=8,
        label_pad_token_id=-100,
        return_tensors="pt",
    )

    trainer = SFTTrainer(
        model=model,
        args=sft_args,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        processing_class=tokenizer,
        data_collator=collator,
        callbacks=callbacks,
    )
    train_out = trainer.train(resume_from_checkpoint=cfg.run.resume_from_checkpoint)
    eval_metrics = trainer.evaluate() if has_eval else {}

    trainer.model.save_pretrained(adapter_dir)
    tokenizer.save_pretrained(adapter_dir)
    log.info("SFT adapter saved -> %s | %s", adapter_dir, vram_summary())
    return trainer.model, adapter_dir, {
        "train_loss": round(float(train_out.training_loss), 4),
        "eval_loss": round(float(eval_metrics["eval_loss"]), 4) if "eval_loss" in eval_metrics else None,
        "train_examples": len(train_ds),
        "val_examples": len(eval_ds) if eval_ds is not None else 0,
    }


def run_dpo(sft_model, tokenizer, cfg: BantaiConfig) -> tuple[str, dict]:
    sft_adapter_dir = os.path.join(cfg.export.output_dir, "adapter_sft")
    skipped_meta = {"dpo_applied": False, "dpo_examples": 0}

    if not cfg.dpo.enabled:
        log.info("DPO disabled in config - skipping.")
        return sft_adapter_dir, skipped_meta

    if not cfg.data.dpo_jsonl or not os.path.exists(cfg.data.dpo_jsonl):
        log.warning("DPO JSONL not found at %s - skipping DPO.", cfg.data.dpo_jsonl)
        return sft_adapter_dir, skipped_meta

    raw = load_jsonl(cfg.data.dpo_jsonl)
    if len(raw) < cfg.dpo.min_rows:
        log.warning("DPO dataset has %d rows (minimum %d) - skipping.", len(raw), cfg.dpo.min_rows)
        return sft_adapter_dir, skipped_meta

    full_ds = build_dpo_dataset(raw, tokenizer, cfg.data)
    if len(full_ds) < cfg.dpo.min_rows:
        log.warning("Only %d valid DPO rows remain after filtering (minimum %d) - skipping.", len(full_ds), cfg.dpo.min_rows)
        return sft_adapter_dir, skipped_meta

    log.info("=" * 60)
    log.info("STAGE 2 - DPO Preference Alignment")
    log.info("=" * 60)

    train_ds, eval_ds = _safe_split(full_ds, cfg.data.dpo_val_split, cfg.run.seed)
    has_eval = eval_ds is not None
    cuda_ok = torch.cuda.is_available()
    use_bf16 = cuda_ok and torch.cuda.is_bf16_supported()
    dpo_adapter_dir = os.path.join(cfg.export.output_dir, "adapter_dpo")

    dpo_cfg = DPOConfig(
        output_dir=os.path.join(cfg.export.output_dir, "dpo_ckpt"),
        per_device_train_batch_size=cfg.dpo.per_device_batch,
        per_device_eval_batch_size=cfg.dpo.per_device_batch,
        gradient_accumulation_steps=cfg.dpo.grad_accumulation,
        learning_rate=cfg.dpo.lr,
        beta=cfg.dpo.beta,
        loss_type=cfg.dpo.loss_type,
        num_train_epochs=cfg.dpo.epochs,
        max_length=cfg.data.max_seq_len,
        bf16=use_bf16,
        fp16=cuda_ok and not use_bf16,
        use_cpu=not cuda_ok,
        optim="paged_adamw_8bit" if (cuda_ok and cfg.model.load_in_4bit) else "adamw_torch",
        max_grad_norm=cfg.dpo.max_grad_norm,
        eval_strategy="epoch" if has_eval else "no",
        save_strategy="epoch" if has_eval else "no",
        load_best_model_at_end=has_eval,
        metric_for_best_model="eval_loss" if has_eval else None,
        greater_is_better=False if has_eval else None,
        save_total_limit=cfg.run.save_total_limit if has_eval else None,
        logging_steps=10,
        report_to=cfg.run.report_to,
        run_name=f"{cfg.run.run_name}_dpo",
        seed=cfg.run.seed,
    )

    dpo_trainer = DPOTrainer(
        model=sft_model,
        ref_model=None,
        args=dpo_cfg,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        processing_class=tokenizer,
    )
    dpo_trainer.train()
    dpo_trainer.model.save_pretrained(dpo_adapter_dir)
    tokenizer.save_pretrained(dpo_adapter_dir)
    log.info("DPO adapter saved -> %s | %s", dpo_adapter_dir, vram_summary())
    return dpo_adapter_dir, {"dpo_applied": True, "dpo_examples": len(train_ds)}


def merge_and_export(final_adapter_dir: str, cfg: BantaiConfig, tokenizer) -> str:
    log.info("=" * 60)
    log.info("STAGE 3 - Merge Adapter -> Standalone FP16")
    log.info("=" * 60)

    flush_memory()
    merged_dir = os.path.join(cfg.export.output_dir, "merged_fp16")

    base_model = AutoModelForCausalLM.from_pretrained(
        cfg.model.base_model,
        dtype=torch.float16,
        device_map="cpu" if cfg.export.merge_on_cpu else "auto",
        trust_remote_code=cfg.model.trust_remote_code,
        low_cpu_mem_usage=True,
    )
    merged = PeftModel.from_pretrained(base_model, final_adapter_dir).merge_and_unload()

    Path(merged_dir).mkdir(parents=True, exist_ok=True)
    merged.save_pretrained(merged_dir, safe_serialization=cfg.export.safe_serialization)
    tokenizer.save_pretrained(merged_dir)
    _write_model_card(merged_dir, cfg, final_adapter_dir)

    log.info("Merged FP16 model saved -> %s", merged_dir)

    if cfg.export.run_gguf:
        _convert_to_gguf(merged_dir, cfg.export)

    return merged_dir


def _write_model_card(merged_dir: str, cfg: BantaiConfig, adapter_dir: str):
    stage = "SFT+DPO" if "dpo" in adapter_dir else "SFT-only"
    with open(os.path.join(merged_dir, "README.md"), "w", encoding="utf-8") as f:
        f.write(
            f"# BANTAI v2 - {stage}\n\n"
            f"**Base model:** `{cfg.model.base_model}`\n"
            f"**LoRA:** r={cfg.model.lora_r}, alpha={cfg.model.lora_alpha}\n"
            f"**Max seq len:** {cfg.data.max_seq_len}\n\n"
            "| Stage | LR | Epochs | Eff. Batch |\n"
            "|-------|----|--------|------------|\n"
            f"| SFT | {cfg.sft.lr} | {cfg.sft.epochs} | {cfg.sft.per_device_batch * cfg.sft.grad_accumulation} |\n"
        )
        if "dpo" in adapter_dir:
            f.write(
                f"| DPO | {cfg.dpo.lr} | {cfg.dpo.epochs} | {cfg.dpo.per_device_batch * cfg.dpo.grad_accumulation} |\n"
            )


def _find_quantize_bin(llama_cpp_path: str) -> Optional[str]:
    names = ["llama-quantize.exe", "llama-quantize"] if os.name == "nt" else ["llama-quantize"]
    candidates = [
        os.path.join(llama_cpp_path, n) for n in names
    ] + [
        os.path.join(llama_cpp_path, "build", "bin", n) for n in names
    ] + [
        os.path.join(llama_cpp_path, "build", "bin", "Release", n) for n in names
    ]
    for c in candidates:
        if os.path.isfile(c):
            return c
    return shutil.which("llama-quantize")


def _convert_to_gguf(merged_dir: str, cfg: ExportConfig):
    convert_script = os.path.join(cfg.llama_cpp_path, "convert_hf_to_gguf.py")
    if not os.path.isfile(convert_script):
        log.error("convert_hf_to_gguf.py not found at %s - skipping GGUF.", convert_script)
        return

    f16_gguf = os.path.join(cfg.output_dir, "bantai_v2_f16.gguf")
    log.info("Converting merged model to GGUF F16...")
    result = subprocess.run(
        [sys.executable, convert_script, merged_dir, "--outfile", f16_gguf, "--outtype", "f16"],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        log.error("GGUF conversion failed:\n%s", result.stderr)
        return

    quantize_bin = _find_quantize_bin(cfg.llama_cpp_path)
    if not quantize_bin:
        log.warning("llama-quantize binary not found. F16 GGUF left at %s", f16_gguf)
        return

    quant_out = os.path.join(cfg.output_dir, f"bantai_v2_{cfg.gguf_quant_type}.gguf")
    log.info("Quantizing to %s...", cfg.gguf_quant_type)
    result = subprocess.run(
        [quantize_bin, f16_gguf, quant_out, cfg.gguf_quant_type],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        log.error("GGUF quantization failed:\n%s", result.stderr)
    else:
        os.remove(f16_gguf)
        log.info("GGUF model saved -> %s", quant_out)


def build_config_from_args(args: argparse.Namespace) -> BantaiConfig:
    cfg = BantaiConfig()
    cfg.model.base_model = args.base_model
    cfg.model.lora_r = args.lora_r
    cfg.model.lora_alpha = args.lora_r * 2
    cfg.data.sft_jsonl = args.sft_jsonl
    cfg.data.dpo_jsonl = args.dpo_jsonl
    cfg.data.max_seq_len = args.max_seq_len
    cfg.sft.epochs = args.sft_epochs
    cfg.dpo.enabled = not args.skip_dpo
    cfg.export.output_dir = args.output_dir
    cfg.export.run_gguf = args.run_gguf
    cfg.export.llama_cpp_path = args.llama_cpp_path
    cfg.run.report_to = args.report_to
    cfg.run.run_name = args.run_name
    cfg.run.seed = args.seed
    cfg.run.allow_cpu = args.allow_cpu
    return cfg


def main():
    p = argparse.ArgumentParser(description="BANTAI SFT + DPO Trainer")
    p.add_argument("--base_model", default="Qwen/Qwen2.5-3B-Instruct")
    p.add_argument("--sft_jsonl", default="./backend/data/learning_datasets/gold_filtered/gold_sft.jsonl")
    p.add_argument("--dpo_jsonl", default="./backend/data/learning_datasets/gold_filtered/gold_dpo.jsonl")
    p.add_argument("--output_dir", default="./models/adapters/bantai_v2")
    p.add_argument("--sft_epochs", type=int, default=3)
    p.add_argument("--max_seq_len", type=int, default=512)
    p.add_argument("--lora_r", type=int, default=16)
    p.add_argument("--llama_cpp_path", default="./llama.cpp")
    p.add_argument("--skip_dpo", action="store_true")
    p.add_argument("--run_gguf", action="store_true")
    p.add_argument("--allow_cpu", action="store_true")
    p.add_argument("--report_to", default="none", choices=["none", "wandb", "tensorboard"])
    p.add_argument("--run_name", default="bantai_v2")
    p.add_argument("--seed", type=int, default=42)
    args = p.parse_args()

    cfg = build_config_from_args(args)
    set_seed(cfg.run.seed)
    Path(cfg.export.output_dir).mkdir(parents=True, exist_ok=True)
    save_config(cfg, cfg.export.output_dir)

    log.info("BANTAI Trainer starting. %s", vram_summary())
    t0 = time.time()

    tokenizer = build_tokenizer(cfg)
    model = apply_lora(build_base_model(cfg), cfg.model)

    model, _, sft_meta = run_sft(model, tokenizer, cfg)
    final_adapter_dir, dpo_meta = run_dpo(model, tokenizer, cfg)

    del model
    flush_memory()

    merged_dir = merge_and_export(final_adapter_dir, cfg, tokenizer)
    manifest = {
        "status": "COMPLETED",
        "base_model": cfg.model.base_model,
        "adapter_version": cfg.run.run_name,
        "final_adapter_dir": final_adapter_dir,
        "merged_dir": merged_dir,
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "precision": "bf16" if _compute_dtype() == torch.bfloat16 else "fp16",
        **sft_meta,
        **dpo_meta,
    }
    with open(os.path.join(cfg.export.output_dir, "training_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    log.info("All stages complete in %.1f minutes.", (time.time() - t0) / 60)


if __name__ == "__main__":
    main()
