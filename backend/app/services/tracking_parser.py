"""Parse Taobao/Cainiao OCR text into tracking records (courier, tracking number, date, receiver, notes)."""
from __future__ import annotations

import re
from datetime import datetime, timedelta

# Courier keywords (Chinese) -> display name. Longer keys first.
COURIER_MAP = {
    "顺心捷达": "顺心捷达 (Shunxin Jieda)",
    "极兔速递": "极兔速递 (J&T Express)",
    "极兔": "极兔速递 (J&T Express)",
    "申通快递": "申通快递 (STO)",
    "申通": "申通快递 (STO)",
    "圆通速递": "圆通速递 (YTO)",
    "圆通": "圆通速递 (YTO)",
    "韵达快运": "韵达快递 (Yunda)",
    "韵达快递": "韵达快递 (Yunda)",
    "韵达": "韵达快递 (Yunda)",
    "中通快递": "中通快递 (ZTO)",
    "中通": "中通快递 (ZTO)",
}
COURIER_ORDER = sorted(COURIER_MAP.keys(), key=len, reverse=True)

TRACKING_PATTERNS = [
    (r"S\d{10,12}", "顺心捷达"),
    (r"JT\d{11,14}", "极兔"),
    (r"YT\d{11,14}", "圆通"),
    (r"77\d{12,15}", "申通"),
    (r"789\d{10,12}", "中通"),
    (r"\d{12,15}", None),
]

DATE_PATTERN_STRICT = re.compile(r"(?:已签收|运输中|派送中)\s*(\d{2}-\d{2}\s+\d{2}:\d{2})")
SUMMARY_TRANSIT = re.compile(r"其中\s*\d*\s*个运输中|运输中\s*>>")
DATE_PATTERN_RELAXED = re.compile(r"(\d{1,2})\s*-\s*(\d{1,2})\s+(\d{1,2})\s*:\s*(\d{2})")
DATE_PATTERN_SPLIT = re.compile(
    r"(\d{1,2})\s*-\s*(\d{1,2})\s*\n\s*(\d{1,2})\s*:\s*(\d{2})", re.MULTILINE
)
DATE_FALLBACK = re.compile(r"(\d{2}-\d{2}\s+\d{2}:\d{2})")

RECEIVER_ADDRESS_KEYWORDS = re.compile(r"[省市区路号街园]")
RECEIVER_PATTERNS = [
    re.compile(r"收货地址[：:]\s*([^\n]+)"),
    re.compile(r"收件地址[：:]\s*([^\n]+)"),
    re.compile(r"送至([^\n]+)"),
    re.compile(r"地址[：:]\s*([^\n]+)"),
    re.compile(r"收货地址[：:]\s*([\s\S]+?)(?=\n\s*\n|导航|订单|您|$)", re.MULTILINE),
    re.compile(r"收件地址[：:]\s*([\s\S]+?)(?=\n\s*\n|导航|订单|您|$)", re.MULTILINE),
]

LOCATION_KEYWORDS = [
    "广州", "佛山市", "仓库", "中转仓库", "CE仓库", "公司收发室", "朋友或同事",
    "广州红星", "公司收发室门口", "中路103号仓",
]

RECEIVER_OCR_NORMALIZE = {
    "脾岗": "鸦岗",
    "有鸦岗": "鸦岗",
    "鸡岗": "鸦岗",
    "安电创意": "安晟创意园",
}

RECEIVER_TRAILING_PHONE = re.compile(r"\s*\d{11}(-\d{4})?\s*$")

ORDER_NUMBER_PATTERN = re.compile(r"^3[012]\d{13,}$")
YUNDA_SHORT_PATTERN = re.compile(r"\d{9,11}")


def find_courier(text: str) -> str:
    for keyword in COURIER_ORDER:
        if keyword in text:
            return COURIER_MAP[keyword]
    return "—"


def infer_courier_from_tracking(tracking_number: str) -> str:
    if not tracking_number or tracking_number == "—":
        return "—"
    t = tracking_number.strip()
    if t.startswith("JT"):
        return "极兔速递 (J&T Express)"
    if t.startswith("YT"):
        return "圆通速递 (YTO)"
    if t.startswith("S") and t[1:].isdigit():
        return "顺心捷达 (Shunxin Jieda)"
    if t.startswith("77") and t[2:].isdigit():
        return "申通快递 (STO)"
    if t.startswith("789") and t[3:].isdigit():
        return "中通快递 (ZTO)"
    if t.isdigit() and len(t) >= 9:
        return "韵达快递 (Yunda)"
    return "—"


def find_tracking_number(text: str) -> str:
    for pattern, _ in TRACKING_PATTERNS:
        for m in re.finditer(pattern, text):
            candidate = m.group(0)
            if len(candidate) < 10:
                continue
            if ORDER_NUMBER_PATTERN.match(candidate):
                continue
            return candidate
    if "韵达" in text:
        for m in YUNDA_SHORT_PATTERN.finditer(text):
            candidate = m.group(0)
            if ORDER_NUMBER_PATTERN.match(candidate):
                continue
            if re.match(r"^3[012]\d", candidate):
                continue
            return candidate
    return "—"


def _receiver_valid(snippet: str) -> bool:
    s = snippet.strip()
    if not s:
        return False
    if re.match(r"^\d{10,}", s):
        return False
    digit_count = sum(c.isdigit() for c in s)
    if digit_count > len(s) * 0.5:
        return False
    return True


def _receiver_clean(snippet: str) -> str:
    s = snippet.strip()
    s = re.sub(r"\s+", " ", s).strip()
    s = RECEIVER_TRAILING_PHONE.sub("", s).strip()
    s = re.sub(r"\s*口\s*$", "", s).strip()
    for wrong, right in RECEIVER_OCR_NORMALIZE.items():
        s = s.replace(wrong, right)
    return s


def find_receiver(text: str) -> str:
    for i, pattern in enumerate(RECEIVER_PATTERNS):
        m = pattern.search(text)
        if m:
            snippet = m.group(1).strip()
            if not _receiver_valid(snippet):
                continue
            if i == 3 and not RECEIVER_ADDRESS_KEYWORDS.search(snippet):
                continue
            return _receiver_clean(snippet)
    return "—"


def _normalize_digits_for_date(s: str) -> str:
    while True:
        t = re.sub(r"(\d)\s+(\d)", r"\1\2", s)
        if t == s:
            break
        s = t
    return s


def _normalize_date(m: re.Match) -> str:
    mo, d, h, mi = m.group(1), m.group(2), m.group(3), m.group(4)
    return f"{int(mo):02d}-{int(d):02d} {int(h):02d}:{mi}"


def find_date_and_status(text: str) -> tuple[str, str, str]:
    lines = text.split("\n")
    now = datetime.now()
    relative_label = ""

    for i, line in enumerate(lines):
        if "已签收" in line:
            status = "已签收"
        elif "派送中" in line:
            status = "派送中"
        elif "运输中" in line:
            if SUMMARY_TRANSIT.search(line):
                continue
            status = "运输中"
        else:
            continue
        m_rel = re.search(r"(昨天|今天)\s*(\d{1,2})\s*:\s*(\d{2})", line)
        if m_rel:
            label, h, mi = m_rel.group(1), int(m_rel.group(2)), int(m_rel.group(3))
            if label == "昨天":
                d = now - timedelta(days=1)
            else:
                d = now
            date_str = d.strftime("%m-%d") + f" {h:02d}:{mi:02d}"
            return date_str, status, label
        m_strict = DATE_PATTERN_STRICT.search(line)
        if m_strict:
            return m_strict.group(1), status, ""
        line_norm = _normalize_digits_for_date(line)
        m_strict = DATE_PATTERN_STRICT.search(line_norm)
        if m_strict:
            return m_strict.group(1), status, ""
        block = line
        for j in range(1, 4):
            if i + j < len(lines):
                block += "\n" + lines[i + j]
        for single in [line, line + "\n" + (lines[i + 1] if i + 1 < len(lines) else ""), block]:
            norm = _normalize_digits_for_date(single)
            m = DATE_PATTERN_RELAXED.search(norm)
            if m:
                return _normalize_date(m), status, ""
            m = DATE_PATTERN_SPLIT.search(norm)
            if m:
                return _normalize_date(m), status, ""
            m = DATE_FALLBACK.search(norm)
            if m:
                return m.group(1), status, ""

    for label in ("已签收", "运输中", "派送中"):
        idx = text.find(label)
        if idx >= 0:
            rest = text[idx:]
            rest_norm = _normalize_digits_for_date(rest)
            m = DATE_PATTERN_RELAXED.search(rest_norm)
            if m:
                status = "已签收" if label == "已签收" else ("派送中" if label == "派送中" else "运输中")
                return _normalize_date(m), status, ""
            m = DATE_FALLBACK.search(rest_norm)
            if m:
                status = "已签收" if label == "已签收" else ("派送中" if label == "派送中" else "运输中")
                return m.group(1), status, ""

    text_norm = _normalize_digits_for_date(text)
    m = DATE_PATTERN_STRICT.search(text_norm)
    if m:
        date_str = m.group(1)
        status = "已签收" if "已签收" in text else ("派送中" if "派送中" in text else "运输中")
        return date_str, status, ""
    m = DATE_FALLBACK.search(text_norm)
    if m:
        status = "已签收" if "已签收" in text else ("派送中" if "派送中" in text else "运输中")
        return m.group(1), status, ""

    idx_signed = text_norm.find("已签收")
    idx_transit = text_norm.find("运输中")
    idx_delivering = text_norm.find("派送中")
    if idx_signed < 0:
        idx_signed = len(text_norm)
    if idx_transit < 0:
        idx_transit = len(text_norm)
    if idx_delivering < 0:
        idx_delivering = len(text_norm)
    best_date: str | None = None
    best_status = ""
    best_dist = len(text_norm) + 1
    for pattern, normalize in [
        (DATE_PATTERN_RELAXED, _normalize_date),
        (DATE_PATTERN_SPLIT, _normalize_date),
        (DATE_FALLBACK, lambda m: m.group(1)),
    ]:
        for m in pattern.finditer(text_norm):
            if m.lastindex and m.lastindex >= 1:
                try:
                    date_str = normalize(m)
                except (IndexError, ValueError):
                    continue
                pos = m.start()
                dist_s = abs(pos - idx_signed)
                dist_t = abs(pos - idx_transit)
                dist_d = abs(pos - idx_delivering)
                dist = min(dist_s, dist_t, dist_d)
                if dist < best_dist:
                    best_dist = dist
                    best_date = date_str
                    if dist_s <= dist_t and dist_s <= dist_d:
                        best_status = "已签收"
                    elif dist_d <= dist_t:
                        best_status = "派送中"
                    else:
                        best_status = "运输中"
    if best_date:
        return best_date, best_status, ""
    if "已签收" in text:
        return "—", "已签收", ""
    if "派送中" in text:
        return "—", "派送中", ""
    if "运输中" in text:
        for line in lines:
            if "运输中" in line and not SUMMARY_TRANSIT.search(line):
                return "—", "运输中", ""
    return "—", "", ""


def build_notes(
    status: str, text: str, relative_label: str = "", last_arrived: str = ""
) -> str:
    if status == "已签收":
        note = "已签收 (Signed for)"
    elif status == "派送中":
        note = "派送中 (Out for delivery)"
    elif status == "运输中":
        note = "运输中 (In transit)"
    else:
        note = "—"
    if relative_label == "昨天":
        note += " (yesterday)"
    elif relative_label == "今天":
        note += " (today)"
    if status and last_arrived == "—":
        note += "; No date extracted"
    found = [loc for loc in LOCATION_KEYWORDS if loc in text]
    if found:
        note += "; " + ", ".join(found)
    return note


def parse_text(text: str, filename: str) -> dict:
    """Parse OCR text into one record: file, courier, tracking_number, last_arrived, status, receiver, notes."""
    courier = find_courier(text)
    tracking_number = find_tracking_number(text)
    if courier == "—" and tracking_number != "—":
        courier = infer_courier_from_tracking(tracking_number)
    last_arrived, status, relative_label = find_date_and_status(text)
    receiver = find_receiver(text)
    notes = build_notes(status, text, relative_label, last_arrived)
    return {
        "file": filename,
        "courier": courier,
        "tracking_number": tracking_number,
        "last_arrived": last_arrived,
        "status": status,
        "receiver": receiver,
        "notes": notes,
    }
