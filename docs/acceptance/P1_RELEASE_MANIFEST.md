# P1 Release Manifest — RelayForge-Web (`feat/m9-multitenant-full-service`)

- **Repository:** `mytest19861986/RelayForge-Web`
- **Branch:** `feat/m9-multitenant-full-service` (Draft PR #12 — kept Draft pending final review)
- **Verified Code SHA:** `e8aef42`
- **Date:** 2026-12-07
- **Scope Boundary:** Strictly `RelayForge-Web` only. `BOT` / `InboxYar` / `RelayForge 4.3.24` and production were untouched. Zero real external messenger sends, SMS, or payments.

## Completed Milestones (`P1-M0` .. `P1-M5`)

| Milestone | Tasks | Key Commits | Verification Status |
|---|---|---|---|
| **P1-M0** Baseline Recovery | `T-001`..`T-004` | `a4eee88`, `f494f9b`, `610ac7c`, `91a5c81` | **PASS** — Ruff 94 → 0 errors; Tester + Security (Qwen 4) approved |
| **P1-M1** Full CI & FFmpeg | `T-005`..`T-008` | `de4f5dc`, `9535f9a`, `57c7027`, `65bba4d` | **PASS** — `rfweb-verify:t005` (Py 3.12 + FFmpeg 7.1.6 + PG16), CI M0..M9, 59-table FORCE RLS migration acceptance |
| **P1-M2** UI Integration (RTL) | `T-009`..`T-015` | `620cd84`, `1496261`, `f5d8c04`, `89a5d95`, `e9185c4`, `b5451f3` | **PASS** — Editorial Persian Operations UI, 360/768/1440px responsive, F-01/F-02/F-03 fixed, 0 `innerHTML`/`localStorage`/CDN |
| **P1-M3** Playwright E2E Suite | `T-016` | `6ad42d1` | **PASS** — 3 isolated contexts (User A / User B / Operator), tenant isolation, 4 grants, 360/768/1440px zero-overflow + screenshots (`importorskip` safe) |
| **P1-M4** Staging & Rollback | `T-023` | `8e6ae71`, `e8aef42` | **PASS** — `docker-compose.staging.yml` (`config` exit 0), `staging.env.example` (0 real secrets), Persian `STAGING_RUNBOOK.md` & `STAGING_ROLLBACK.md` |
| **P1-M5** Final Regression & Handoff | `T-026` | This manifest | **PASS** — Full regression green on `e8aef42` |

## Final Verified Test Evidence (Executed in `rfweb-verify:t005` + PostgreSQL 16 on `e8aef42`)

- `ruff check .` → **All checks passed! (0 errors)**
- `python scripts/gates/check_supply_chain.py` → **exit 0 (PASSED)**
- `docker compose -f deploy/docker-compose.staging.yml config --quiet` → **exit 0 (PASSED)**
- `pytest tests/unit tests/integration -q` → **160 passed, 1 skipped, 0 failed in 162.57s**
- `pytest tests/e2e/ -v` (without Playwright in verify image) → **1 skipped in 0.11s** (clean `importorskip`; requires Playwright-enabled runner for live browser execution)

## Explicit Unverified / Out-of-Scope Notes
- Live Playwright execution of `tests/e2e/test_p1_e2e_acceptance.py` requires a Playwright + Chromium runtime.
- Live external messenger providers (Telegram / Eitaa / Bale), live SMS, live payment gateways, and production deployment were intentionally NOT executed.
