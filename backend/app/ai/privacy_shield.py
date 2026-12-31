from __future__ import annotations

import re
from typing import Any

from ..persian import to_latin_digits

_DIGIT = r"[0-9۰-۹٠-٩]"

# Mobile numbers: +98 / 0098 / 0 + 9 + 9 digits (Latin, Persian, or Arabic digits, optional separators)
_PHONE_RE = re.compile(
    rf"(?<!{_DIGIT})(?:(?:\+|00|۰۰)?(?:98|۹۸)[-\s]?|[0۰])?[9۹]{_DIGIT}{{2}}[-\s]?{_DIGIT}{{3}}[-\s]?{_DIGIT}{{4}}(?!{_DIGIT})"
)
# Iranian landlines: 021-88776655, ۰۲۱-۸۸۷۷۶۶۵۵, 031-33445566
_LANDLINE_RE = re.compile(
    rf"(?<!{_DIGIT})[0۰][1-8۱-۸]{_DIGIT}[-\s]{_DIGIT}{{4}}[-\s]?{_DIGIT}{{4}}(?!{_DIGIT})"
)
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_IBAN_RE = re.compile(rf"\bIR(?:[-\s]?{_DIGIT}){{24}}\b", re.IGNORECASE)
_CARD_RE = re.compile(
    rf"(?<!{_DIGIT}){_DIGIT}{{4}}[-\s]?{_DIGIT}{{4}}[-\s]?{_DIGIT}{{4}}[-\s]?{_DIGIT}{{4}}(?!{_DIGIT})"
)
# Explicit labeled National ID or Postal Code (10 digits)
_LABELED_NID_RE = re.compile(
    rf"(کد\s*ملی|کدملی|شماره\s*ملی)(\s*[:：\-]?\s*)({_DIGIT}{{10}})"
)
_LABELED_POSTAL_RE = re.compile(
    rf"(کد\s*پستی|کدپستی)(\s*[:：\-]?\s*)({_DIGIT}{{5}}[-\s]?{_DIGIT}{{5}})"
)
# Standalone 10-digit candidate checked with official Iranian National ID mod-11 checksum
_STANDALONE_10D_RE = re.compile(rf"(?<!{_DIGIT})({_DIGIT}{{10}})(?!{_DIGIT})")

# Person names after Persian honorific titles (e.g., "آقای رضا محمدی", "خانم سارا نوری")
_HONORIFIC_PERSON_RE = re.compile(
    r"(?P<prefix>(?:جناب\s+)?آقای|(?:سرکار\s+)?خانم|مهندس|دکتر)\s+"
    r"(?P<name>[\u0600-\u06FF\u200c]{2,20}(?:\s+[\u0600-\u06FF\u200c]{2,20})?)"
)

_TITLE_STOPWORDS = frozenset(
    {
        "فروشگاه",
        "آنلاین",
        "شرکت",
        "نرم‌افزاری",
        "زنجیره‌ای",
        "مدیر",
        "مسئول",
        "کارشناس",
        "همکار",
        "گرامی",
        "عزیز",
        "محترم",
        "مشتری",
        "تأمین‌کننده",
        "تامین‌کننده",
    }
)


def _is_valid_iran_national_id(raw_digits: str) -> bool:
    """Validate 10-digit Iranian National ID using official mod-11 checksum (avoids masking prices)."""
    d = to_latin_digits(raw_digits)
    if len(d) != 10 or not d.isdigit():
        return False
    # Reject repeated digits (0000000000..9999999999) and round financial amounts ending in 00000
    if len(set(d)) == 1 or d.endswith("00000"):
        return False
    check = int(d[9])
    total = sum(int(d[i]) * (10 - i) for i in range(9))
    rem = total % 11
    expected = rem if rem < 2 else 11 - rem
    return check == expected


def build_entity_map(
    workspace: dict[str, Any] | None = None,
    team_members: list[dict[str, Any]] | None = None,
    extra_entities: list[tuple[str, str, str]] | None = None,
) -> list[tuple[str, str, str]]:
    """
    Build deterministic list of (entity_type, original_value, prefix) for PII masking.
    """
    entities: list[tuple[str, str, str]] = []
    seen: set[str] = set()

    def _add(etype: str, val: str, prefix: str) -> None:
        clean = (val or "").strip()
        if len(clean) >= 2 and clean not in seen and not clean.startswith("["):
            entities.append((etype, clean, prefix))
            seen.add(clean)

    if workspace and workspace.get("name"):
        name = workspace["name"].strip()
        _add("کسب‌وکار", name, "ORG")
        for token in name.split():
            clean = token.strip("«»()،.")
            if len(clean) >= 5 and clean not in _TITLE_STOPWORDS and clean not in seen:
                _add("برند", clean, "BRAND")
                break

    members = team_members or (workspace.get("team_members", []) if workspace else [])
    for tm in members:
        m_name = (tm.get("name") or "").strip()
        if m_name:
            _add("عضو تیم", m_name, "MEMBER")
        phone = (tm.get("contact_hint") or "").strip()
        if phone:
            _add("شماره تماس", phone, "PHONE")

    for etype, orig, prefix in (extra_entities or []):
        _add(etype, orig, prefix)

    return entities


class PrivacySession:
    """
    Stateful PII masking session shared across system/history/user prompts of a single LLM call.
    Guarantees:
    - Monotonic unique tokens across all turns (no [PHONE_1] collisions between history & prompt).
    - Every repeated occurrence of the same PII value gets the exact same token.
    - Handles Persian, Arabic, and Latin digits cleanly.
    """

    def __init__(
        self,
        workspace: dict[str, Any] | None = None,
        team_members: list[dict[str, Any]] | None = None,
        extra_entities: list[tuple[str, str, str]] | None = None,
    ) -> None:
        self.reverse_map: dict[str, str] = {}
        self._value_to_token: dict[str, str] = {}
        self._counters: dict[str, int] = {}
        self.masked_log: list[dict[str, str]] = []
        self._known_entities = build_entity_map(workspace, team_members, extra_entities)
        # Longest-first replacement avoids partial-prefix collisions
        self._known_entities.sort(key=lambda item: len(item[1]), reverse=True)

    def _get_or_create_token(self, label: str, original: str, prefix: str) -> str:
        existing = self._value_to_token.get(original)
        if existing:
            return existing
        count = self._counters.get(prefix, 0) + 1
        tok = f"[{prefix}_{count}]"
        while tok in self.reverse_map:
            count += 1
            tok = f"[{prefix}_{count}]"
        self._counters[prefix] = count
        self._value_to_token[original] = tok
        self.reverse_map[tok] = original
        self.masked_log.append({"type": label, "original": original, "token": tok})
        return tok

    def mask(self, text: str) -> str:
        if not text:
            return text

        masked = text

        # 1. Known workspace, team, and operational entities (longest first, all occurrences)
        for etype, orig, prefix in self._known_entities:
            if orig in masked:
                tok = self._get_or_create_token(etype, orig, prefix)
                masked = masked.replace(orig, tok)

        # 2. Pattern-based PII (using re.sub so ALL occurrences are masked consistently)
        def _sub_pattern(pattern: re.Pattern[str], label: str, prefix: str) -> None:
            nonlocal masked

            def _repl(m: re.Match[str]) -> str:
                orig = m.group(0)
                return self._get_or_create_token(label, orig, prefix)

            masked = pattern.sub(_repl, masked)

        _sub_pattern(_EMAIL_RE, "ایمیل", "EMAIL")
        _sub_pattern(_IBAN_RE, "شماره شبا", "IBAN")
        _sub_pattern(_CARD_RE, "شماره کارت", "CARD")
        _sub_pattern(_PHONE_RE, "شماره موبایل", "PHONE")
        _sub_pattern(_LANDLINE_RE, "تلفن ثابت", "TEL")

        # 3. Labeled National ID & Postal Code (preserves exact original separator for lossless unmask)
        def _repl_nid(m: re.Match[str]) -> str:
            lbl, sep, code = m.group(1), m.group(2), m.group(3)
            tok = self._get_or_create_token("کد ملی", code, "NID")
            return f"{lbl}{sep}{tok}"

        masked = _LABELED_NID_RE.sub(_repl_nid, masked)

        def _repl_postal(m: re.Match[str]) -> str:
            lbl, sep, code = m.group(1), m.group(2), m.group(3)
            tok = self._get_or_create_token("کد پستی", code, "POSTAL")
            return f"{lbl}{sep}{tok}"

        masked = _LABELED_POSTAL_RE.sub(_repl_postal, masked)

        # 4. Standalone valid 10-digit Iranian National IDs (checksum verified)
        def _repl_standalone_nid(m: re.Match[str]) -> str:
            code = m.group(1)
            if _is_valid_iran_national_id(code):
                return self._get_or_create_token("کد ملی", code, "NID")
            return code

        masked = _STANDALONE_10D_RE.sub(_repl_standalone_nid, masked)

        # 5. Person names following Persian honorific titles
        def _repl_honorific(m: re.Match[str]) -> str:
            prefix_txt = m.group("prefix")
            name_txt = m.group("name").strip()
            words = name_txt.split()
            if not words or words[0] in _TITLE_STOPWORDS or "[" in name_txt:
                return m.group(0)
            # Keep only 1-2 clean name words, drop trailing stopword if accidentally captured
            if len(words) == 2 and words[1] in _TITLE_STOPWORDS:
                tok = self._get_or_create_token("نام شخص", words[0], "PERSON")
                return f"{prefix_txt} {tok} {words[1]}"
            tok = self._get_or_create_token("نام شخص", name_txt, "PERSON")
            return f"{prefix_txt} {tok}"

        masked = _HONORIFIC_PERSON_RE.sub(_repl_honorific, masked)

        return masked

    def unmask(self, obj: Any) -> Any:
        return unmask_obj(obj, self.reverse_map)


def mask_text(
    text: str,
    workspace: dict[str, Any] | None = None,
    team_members: list[dict[str, Any]] | None = None,
    extra_entities: list[tuple[str, str, str]] | None = None,
) -> tuple[str, dict[str, str], list[dict[str, str]]]:
    """
    Replace sensitive Persian/English PII (company, team/person names, phones, landlines,
    emails, IBAN/cards, National IDs, postal codes) with reversible tokens before external LLM calls.
    Returns: (masked_text, reverse_map {token: original}, masked_log[])
    """
    if not text:
        return text, {}, []
    session = PrivacySession(
        workspace=workspace,
        team_members=team_members,
        extra_entities=extra_entities,
    )
    masked = session.mask(text)
    return masked, session.reverse_map, session.masked_log


def unmask_obj(obj: Any, reverse_map: dict[str, str]) -> Any:
    """Recursively restore original PII entities in LLM JSON/text responses."""
    if not reverse_map:
        return obj
    if isinstance(obj, str):
        out = obj
        # Replace longest tokens first for extra safety
        for tok in sorted(reverse_map.keys(), key=len, reverse=True):
            out = out.replace(tok, reverse_map[tok])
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
    first_member = team[0] if team else {
        "name": "امیر کریمی",
        "role": "مدیر فنی",
        "contact_hint": "۰۹۱۲۳۴۵۶۷۸۲",
    }
    first_note = (
        notes[0]["content"]
        if notes
        else "خطای درگاه پرداخت روی صفحه تسویه وب‌سایت مشاهده شده است."
    )
    original_sample = (
        f"کسب‌وکار: {workspace['name']} | مسئول پیگیری: {first_member['name']} "
        f"({first_member.get('contact_hint') or '۰۹۱۲۳۴۵۶۷۸۹'}) | "
        f"تلفن دفتر: ۰۲۱-۸۸۷۷۶۶۵۵ | ایمیل مدیر: ceo@company.ir | گزارش تیم: {first_note}"
    )
    masked_sample, _, entities_masked = mask_text(
        original_sample, workspace=workspace, team_members=team
    )
    return {
        "privacy_masking": bool(workspace.get("privacy_masking", True)),
        "original_sample": original_sample,
        "masked_sample": masked_sample if workspace.get("privacy_masking", True) else original_sample,
        "entities_masked": entities_masked if workspace.get("privacy_masking", True) else [],
    }
