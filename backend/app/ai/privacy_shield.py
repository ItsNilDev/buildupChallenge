from __future__ import annotations

import re
from typing import Any

from ..persian import to_latin_digits

_PHONE_RE = re.compile(r"(?:\+98|0098|0)?9[0-9۰-۹٠-٩]{9}\b")
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_IBAN_RE = re.compile(r"\bIR[0-9۰-۹]{24}\b", re.IGNORECASE)
_CARD_RE = re.compile(r"\b[0-9۰-۹]{4}[- ]?[0-9۰-۹]{4}[- ]?[0-9۰-۹]{4}[- ]?[0-9۰-۹]{4}\b")


def build_entity_map(
    workspace: dict[str, Any] | None = None,
    team_members: list[dict[str, Any]] | None = None,
) -> list[tuple[str, str, str]]:
    """
    Build deterministic list of (entity_type, original_value, token) for PII masking.
    """
    entities: list[tuple[str, str, str]] = []
    seen: set[str] = set()

    if workspace and workspace.get("name"):
        name = workspace["name"].strip()
        entities.append(("کسب‌وکار", name, "[ORG_1]"))
        seen.add(name)
        # Also mask the short brand name inside quotes or last token (e.g. کالامارکت)
        for token in name.split():
            clean = token.strip("«»()")
            if len(clean) >= 5 and clean not in {"فروشگاه", "آنلاین", "شرکت", "نرم‌افزاری", "زنجیره‌ای"} and clean not in seen:
                entities.append(("برند", clean, "[BRAND_1]"))
                seen.add(clean)
                break

    members = team_members or (workspace.get("team_members", []) if workspace else [])
    for idx, tm in enumerate(members, start=1):
        m_name = (tm.get("name") or "").strip()
        if m_name and m_name not in seen:
            entities.append(("عضو تیم", m_name, f"[MEMBER_{idx}]"))
            seen.add(m_name)
        phone = (tm.get("contact_hint") or "").strip()
        if phone and phone not in seen:
            entities.append(("شماره تماس", phone, f"[PHONE_{idx}]"))
            seen.add(phone)

    return entities


def mask_text(
    text: str,
    workspace: dict[str, Any] | None = None,
    team_members: list[dict[str, Any]] | None = None,
) -> tuple[str, dict[str, str], list[dict[str, str]]]:
    """
    Replace sensitive Persian/English PII (company, team names, phones, emails, IBAN/cards)
    with reversible tokens before sending to any external LLM.
    Returns: (masked_text, reverse_map {token: original}, masked_log[])
    """
    if not text:
        return text, {}, []

    masked = text
    reverse_map: dict[str, str] = {}
    masked_log: list[dict[str, str]] = []

    # 1. Known workspace & team entities (longest first)
    entities = build_entity_map(workspace, team_members)
    entities.sort(key=lambda item: len(item[1]), reverse=True)
    for etype, orig, tok in entities:
        if orig and orig in masked:
            masked = masked.replace(orig, tok)
            reverse_map[tok] = orig
            masked_log.append({"type": etype, "original": orig, "token": tok})

    # 2. Pattern-based PII (phones, emails, IBAN, bank cards)
    def _mask_regex(pattern: re.Pattern[str], label: str, prefix: str) -> None:
        nonlocal masked
        counter = 1
        for m in list(pattern.finditer(masked)):
            orig = m.group(0)
            if orig in reverse_map.values():
                continue
            tok = f"[{prefix}_{counter}]"
            while tok in reverse_map:
                counter += 1
                tok = f"[{prefix}_{counter}]"
            masked = masked.replace(orig, tok, 1)
            reverse_map[tok] = orig
            masked_log.append({"type": label, "original": orig, "token": tok})
            counter += 1

    _mask_regex(_EMAIL_RE, "ایمیل", "EMAIL")
    _mask_regex(_IBAN_RE, "شماره شبا", "IBAN")
    _mask_regex(_CARD_RE, "شماره کارت", "CARD")
    _mask_regex(_PHONE_RE, "شماره موبایل", "PHONE")

    return masked, reverse_map, masked_log


def unmask_obj(obj: Any, reverse_map: dict[str, str]) -> Any:
    """Recursively restore original PII entities in LLM JSON/text responses."""
    if not reverse_map:
        return obj
    if isinstance(obj, str):
        out = obj
        for tok, orig in reverse_map.items():
            out = out.replace(tok, orig)
        return out
    if isinstance(obj, list):
        return [unmask_obj(item, reverse_map) for item in obj]
    if isinstance(obj, dict):
        return {k: unmask_obj(v, reverse_map) for k, v in obj.items()}
    return obj


def build_privacy_preview(
    workspace: dict[str, Any],
    notes: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build a clear live preview for Settings UI showing exact payload masked before LLM."""
    team = workspace.get("team_members", [])
    first_member = team[0] if team else {"name": "امیر کریمی", "role": "مدیر فنی", "contact_hint": "09123456782"}
    first_note = (
        notes[0]["content"]
        if notes
        else "خطای درگاه پرداخت روی صفحه تسویه وب‌سایت مشاهده شده است."
    )
    original_sample = (
        f"کسب‌وکار: {workspace['name']} | مسئول پیگیری: {first_member['name']} "
        f"({first_member.get('contact_hint') or '09123456789'}) | "
        f"ایمیل مدیر: ceo@company.ir | گزارش تیم: {first_note}"
    )
    masked_sample, _, entities_masked = mask_text(original_sample, workspace=workspace, team_members=team)
    return {
        "privacy_masking": bool(workspace.get("privacy_masking", True)),
        "original_sample": original_sample,
        "masked_sample": masked_sample if workspace.get("privacy_masking", True) else original_sample,
        "entities_masked": entities_masked if workspace.get("privacy_masking", True) else [],
    }
