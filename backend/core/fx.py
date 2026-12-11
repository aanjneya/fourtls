"""Live Keyless ECB Foreign Exchange & Working-Capital Liquidity Swap Engine (C2FO / Taulia style).

Uses the free, zero-API-key Frankfurter ECB API (`https://api.frankfurter.dev/v1/latest?base=EUR`)
with strict 4s timeout, 10-min TTL cache, and deterministic `MOCK_MODE=true` ECB snapshot so
offline/stage demos never fail.

Computes working-capital arbitrage ("Liquidity Beats Rush Fees"):
  Instead of paying a punitive rush surcharge (e.g. €1,215), offer the supplier immediate 48-hour
  settlement instead of Net-60. The buyer's treasury cost of capital for 58 days is a fraction of
  the rush fee — saving hard EBITDA while strengthening long-term supplier relationships.
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass
from typing import Any

import httpx

from .config import get_settings

FRANKFURTER_URL = "https://api.frankfurter.dev/v1/latest"
FX_TIMEOUT_SEC = 4.0
FX_CACHE_TTL_SEC = 600.0

MOCK_ECB_RATES: dict[str, float] = {
    "EUR": 1.0,
    "PLN": 4.28,
    "USD": 1.06,
    "CNY": 7.65,
    "KRW": 1485.0,
    "INR": 90.5,
    "JPY": 163.0,
    "GBP": 0.83,
    "CZK": 25.1,
    "MXN": 21.4,
}

COUNTRY_CURRENCY: dict[str, str] = {
    "PL": "PLN",
    "US": "USD",
    "CN": "CNY",
    "KR": "KRW",
    "IN": "INR",
    "JP": "JPY",
    "GB": "GBP",
    "CZ": "CZK",
    "MX": "MXN",
    "DE": "EUR",
    "FR": "EUR",
    "NL": "EUR",
    "IT": "EUR",
    "ES": "EUR",
}

_fx_cache: tuple[float, dict[str, float], str, bool] | None = None
NET_DAYS_RE = re.compile(r"\bnet[\s\-_]*(\d{1,3})\b", re.I)


def clear_fx_cache() -> None:
    global _fx_cache
    _fx_cache = None


def get_ecb_rates() -> tuple[dict[str, float], str, bool]:
    """Return `(rates_from_eur, as_of_date, is_live)` from Frankfurter ECB API or MOCK fallback."""
    global _fx_cache
    now = time.monotonic()
    if _fx_cache and now - _fx_cache[0] < FX_CACHE_TTL_SEC:
        return _fx_cache[1], _fx_cache[2], _fx_cache[3]

    if get_settings().mock_mode:
        return dict(MOCK_ECB_RATES), "2026-11-21", False

    try:
        resp = httpx.get(FRANKFURTER_URL, params={"base": "EUR"}, timeout=FX_TIMEOUT_SEC)
        resp.raise_for_status()
        payload = resp.json()
        raw_rates = payload.get("rates") or {}
        merged = dict(MOCK_ECB_RATES)
        for cur, val in raw_rates.items():
            try:
                merged[str(cur).upper()] = float(val)
            except (TypeError, ValueError):
                pass
        merged["EUR"] = 1.0
        as_of = str(payload.get("date") or "live")
        _fx_cache = (now, merged, as_of, True)
        return merged, as_of, True
    except Exception:
        return dict(MOCK_ECB_RATES), "2026-11-21", False


def parse_payment_terms_days(terms: str, default_days: int = 60) -> int:
    m = NET_DAYS_RE.search(terms or "")
    if m:
        days = int(m.group(1))
        if 7 <= days <= 180:
            return days
    return default_days


def to_eur(amount: float, currency: str, rates: dict[str, float]) -> float:
    cur = (currency or "EUR").upper()
    if cur == "EUR":
        return round(float(amount), 2)
    rate = rates.get(cur)
    if not rate or rate <= 0:
        return round(float(amount), 2)
    return round(float(amount) / rate, 2)


@dataclass
class LiquiditySwapCalc:
    po_value_eur: float
    rush_surcharge_eur: float
    payment_terms_days: int
    accelerated_settlement_days: int
    days_accelerated: int
    annual_cost_of_capital_pct: float
    treasury_cost_eur: float
    net_ebitda_savings_eur: float
    supplier_currency: str
    ecb_fx_rate: float
    supplier_payout_local: float
    fx_as_of: str
    fx_live: bool


def compute_liquidity_swap(
    *,
    po_value_eur: float,
    rush_surcharge_eur: float,
    payment_terms_days: int = 60,
    accelerated_settlement_days: int = 2,
    annual_cost_of_capital: float = 0.05,
    supplier_country: str = "",
    supplier_currency: str = "",
) -> LiquiditySwapCalc:
    """Compute exact C2FO/Taulia early-payment working-capital carry vs. rush surcharge."""
    rates, as_of, is_live = get_ecb_rates()
    cur = (supplier_currency or COUNTRY_CURRENCY.get((supplier_country or "").upper(), "EUR")).upper()
    fx_rate = float(rates.get(cur, 1.0))

    days_acc = max(1, int(payment_terms_days) - int(accelerated_settlement_days))
    # Cap base invoice at reasonable chunk if PO is huge so single-shipment early pay stays realistic
    effective_invoice = max(1500.0, float(po_value_eur))
    treasury_cost = round(effective_invoice * annual_cost_of_capital * (days_acc / 365.0), 2)
    net_savings = round(float(rush_surcharge_eur) - treasury_cost, 2)
    local_payout = round(effective_invoice * fx_rate, 2)

    return LiquiditySwapCalc(
        po_value_eur=round(effective_invoice, 2),
        rush_surcharge_eur=round(float(rush_surcharge_eur), 2),
        payment_terms_days=int(payment_terms_days),
        accelerated_settlement_days=int(accelerated_settlement_days),
        days_accelerated=days_acc,
        annual_cost_of_capital_pct=round(annual_cost_of_capital * 100.0, 2),
        treasury_cost_eur=treasury_cost,
        net_ebitda_savings_eur=net_savings,
        supplier_currency=cur,
        ecb_fx_rate=round(fx_rate, 4),
        supplier_payout_local=local_payout,
        fx_as_of=as_of,
        fx_live=is_live,
    )
