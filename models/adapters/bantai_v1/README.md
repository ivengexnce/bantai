---
base_model: Qwen/Qwen2.5-3B-Instruct
library_name: peft
pipeline_tag: text-generation
tags:
- base_model:adapter:Qwen/Qwen2.5-3B-Instruct
- lora
- transformers
license: apache-2.0
---

# BANTAI Adapter (`bantai-v2.1-sovereign`)

Local-first 4-bit NF4 QLoRA adapter trained with Hugging Face `peft` and `bitsandbytes` on `Qwen/Qwen2.5-3B-Instruct` for BANTAI (*Apna Model. Apna Dimaag. Apna AI.*).

## Training Summary
- **Dataset:** `training/datasets/bantai_dataset.jsonl` (`172` curated slang-free examples across `Balanced`, `Developer`, `Academic`, and `Professional` modes; `train=146`, `val=26`)
- **Hardware / Precision:** NVIDIA RTX A2000 Laptop GPU (`4.0 GB VRAM`), `bf16`, `--all_linear`, `3` epochs, cosine scheduler, `load_best_model_at_end=True`
- **Losses:** `train_loss=1.9973`, `eval_loss=2.5543`, `best_eval_loss=2.5543`

## Measured Held-Out Benchmark (`training/eval_report.json`)
- **Adapter Pass Rate:** `6/6` (`100.0%`) vs Untuned Base `Qwen/Qwen2.5-3B-Instruct`: `3/6` (`50.0%`)
- **Slang-Free Rate:** `100.0%`
- **Categories Verified:** Reasoning & Math, Coding & Tech, Bilingual Hinglish Clarity, Identity & Clean Tone (zero third-party attribution leakage), Grounded RAG Honesty, Safety & Integrity
### Framework versions

- PEFT 0.22.0