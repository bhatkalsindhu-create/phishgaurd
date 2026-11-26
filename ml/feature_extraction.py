"""Shared deterministic URL feature extraction for ML training and FastAPI inference."""

from __future__ import annotations

import ipaddress
import math
import re
from collections import Counter
from typing import Any
from urllib.parse import parse_qs, urlparse

SUSPICIOUS_KEYWORDS = (
    "login",
    "signin",
    "verify",
    "secure",
    "account",
    "update",
    "confirm",
    "banking",
    "wallet",
    "password",
    "credential",
    "oauth",
    "recover",
    "suspend",
    "billing",
    "invoice",
    "webmail",
)

URL_SHORTENERS = {
    "bit.ly",
    "tinyurl.com",
    "t.co",
    "goo.gl",
    "ow.ly",
    "is.gd",
    "buff.ly",
    "rb.gy",
    "cutt.ly",
    "shorturl.at",
}

SUSPICIOUS_TLDS = {
    "tk",
    "ml",
    "ga",
    "cf",
    "gq",
    "xyz",
    "top",
    "click",
    "zip",
    "work",
    "club",
    "icu",
    "buzz",
    "info",
    "support",
    "cam",
    "ru",
    "az",
    "biz",
}

BRAND_TOKENS = (
    "paypal",
    "microsoft",
    "apple",
    "google",
    "amazon",
    "netflix",
    "chase",
    "wellsfargo",
    "bankofamerica",
    "dropbox",
    "facebook",
    "instagram",
    "linkedin",
    "adobe",
    "binance",
    "coinbase",
)

# Model lexical feature columns computed solely from the URL string (no external HTTP/DNS calls).
# Excludes path_length/slash_count/uses_https collection artifacts that skew Tranco root-only corpora,
# while extract_observed_characteristics() still reports all 16+ observed attributes on /scanner.
MODEL_FEATURE_COLUMNS: list[str] = [
    "domain_length",
    "subdomain_count",
    "has_ip_address",
    "hyphen_count",
    "underscore_count",
    "suspicious_keyword_count",
    "is_shortener",
    "query_param_count",
    "domain_entropy",
    "percent_encoding_count",
    "has_punycode",
    "has_unusual_port",
    "at_symbol_present",
    "double_slash_redirect",
    "digit_ratio",
    "suspicious_tld",
    "brand_in_subdomain",
]

FEATURE_LABELS: dict[str, str] = {
    "url_length": "URL Length",
    "domain_length": "Domain Length",
    "uses_https": "HTTPS Scheme",
    "subdomain_count": "Subdomain Count",
    "has_ip_address": "IP Address Hostname",
    "special_char_count": "Special Character Count",
    "digit_count": "Digit Count",
    "hyphen_count": "Hyphen Count",
    "underscore_count": "Underscore Count",
    "suspicious_keyword_count": "Suspicious Keywords",
    "is_shortener": "URL Shortener Host",
    "query_param_count": "Query Parameter Count",
    "path_depth": "Path Complexity (Depth)",
    "path_length": "Path Length",
    "url_entropy": "Full URL Entropy",
    "domain_entropy": "Domain Entropy",
    "percent_encoding_count": "Percent Encoding Count",
    "has_punycode": "Punycode Presence",
    "has_unusual_port": "Unusual Port Usage",
    "dot_count": "Dot Count",
    "at_symbol_present": "@ Symbol Obfuscation",
    "double_slash_redirect": "Embedded Redirect (//)",
    "digit_ratio": "Digit Density Ratio",
    "special_char_ratio": "Special Character Ratio",
    "suspicious_tld": "High-Risk TLD Signal",
    "brand_in_subdomain": "Brand Token in Subdomain",
}


def shannon_entropy(text: str) -> float:
    if not text:
        return 0.0
    counts = Counter(text)
    n = len(text)
    return round(-sum((c / n) * math.log2(c / n) for c in counts.values()), 4)


def safe_urlparse(raw_url: str):
    normalized = normalize_url_string(raw_url)
    try:
        return urlparse(normalized)
    except ValueError:
        return urlparse(normalized.replace("[", "").replace("]", ""))


def normalize_url_string(raw_url: str) -> str:
    trimmed = raw_url.strip()
    if not re.match(r"^[a-zA-Z][a-zA-Z\d+\-.]*://", trimmed):
        return f"https://{trimmed}"
    return trimmed


def _is_ip_literal(hostname: str) -> bool:
    clean = hostname.strip("[]")
    if not clean:
        return False
    try:
        ipaddress.ip_address(clean)
        return True
    except ValueError:
        return False


def extract_registrable_domain(raw_url: str) -> str:
    parsed = safe_urlparse(raw_url)
    try:
        host = (parsed.hostname or "").lower()
    except ValueError:
        host = parsed.netloc.split(":")[0].lower()
    if not host:
        return "unknown"
    if _is_ip_literal(host):
        return host
    parts = [p for p in host.split(".") if p]
    if len(parts) >= 2:
        return ".".join(parts[-2:])
    return host


def extract_url_body(raw_url: str) -> str:
    """Return scheme-free, www-stripped hostname for domain character n-gram TF-IDF."""
    parsed = safe_urlparse(raw_url)
    try:
        host = (parsed.hostname or "").lower()
    except ValueError:
        host = parsed.netloc.split(":")[0].lower()
    if host.startswith("www.") and len(host) > 4:
        host = host[4:]
    return host


def extract_feature_vector(raw_url: str) -> dict[str, float]:
    """Compute the numeric lexical feature vector for ML training and inference."""
    normalized = normalize_url_string(raw_url)
    parsed = safe_urlparse(normalized)
    try:
        hostname = (parsed.hostname or "").lower()
    except ValueError:
        hostname = parsed.netloc.split(":")[0].lower()

    path = parsed.path or ""
    query = parsed.query or ""
    url_lower = normalized.lower()

    has_ip = _is_ip_literal(hostname)
    host_parts = [p for p in hostname.split(".") if p]
    tld = host_parts[-1] if len(host_parts) >= 2 and not has_ip else ""
    registrable_root = host_parts[-2] if len(host_parts) >= 2 and not has_ip else hostname

    if has_ip:
        subdomain_count = 0
    elif len(host_parts) > 2:
        subs = host_parts[:-2]
        if subs and subs[0] == "www":
            subs = subs[1:]
        subdomain_count = len(subs)
    else:
        subdomain_count = 0

    subdomain_and_path = f"{'.'.join(host_parts[:-2])}.{path}".lower()
    brand_spoof = int(
        any(b in subdomain_and_path and b not in registrable_root for b in BRAND_TOKENS)
    )

    try:
        port = parsed.port
    except ValueError:
        port = None
    unusual_port = int(port is not None and port not in {80, 443})

    url_len = max(len(normalized), 1)
    digits = sum(c.isdigit() for c in normalized)
    specials = sum(not c.isalnum() for c in normalized)
    percent_enc = len(re.findall(r"%[0-9a-fA-F]{2}", normalized))
    query_params = len(parse_qs(query, keep_blank_values=True))
    path_segments = [s for s in path.split("/") if s]
    keyword_hits = sum(1 for kw in SUSPICIOUS_KEYWORDS if kw in url_lower)

    return {
        "url_length": float(len(normalized)),
        "domain_length": float(len(hostname)),
        "uses_https": float(int(parsed.scheme.lower() == "https")),
        "subdomain_count": float(subdomain_count),
        "has_ip_address": float(int(has_ip)),
        "special_char_count": float(specials),
        "digit_count": float(digits),
        "hyphen_count": float(normalized.count("-")),
        "underscore_count": float(normalized.count("_")),
        "suspicious_keyword_count": float(keyword_hits),
        "is_shortener": float(int(hostname in URL_SHORTENERS)),
        "query_param_count": float(query_params),
        "path_depth": float(len(path_segments)),
        "path_length": float(len(path)),
        "url_entropy": shannon_entropy(normalized),
        "domain_entropy": shannon_entropy(hostname),
        "percent_encoding_count": float(percent_enc),
        "has_punycode": float(int("xn--" in hostname)),
        "has_unusual_port": float(unusual_port),
        "dot_count": float(normalized.count(".")),
        "at_symbol_present": float(int("@" in normalized)),
        "double_slash_redirect": float(int("//" in normalized[8:])),
        "digit_ratio": round(digits / url_len, 4),
        "special_char_ratio": round(specials / url_len, 4),
        "suspicious_tld": float(int(tld in SUSPICIOUS_TLDS)),
        "brand_in_subdomain": float(brand_spoof),
    }


def extract_observed_characteristics(raw_url: str) -> list[dict[str, Any]]:
    """Return all 16 required observed URL characteristics for display on /scanner."""
    vec = extract_feature_vector(raw_url)
    return [
        {
            "key": "url_length",
            "label": "URL Length",
            "value": int(vec["url_length"]),
            "riskSignal": "high" if vec["url_length"] > 100 else "medium" if vec["url_length"] > 65 else "low",
            "description": "Total character count of the normalized URL string.",
        },
        {
            "key": "domain_length",
            "label": "Domain Length",
            "value": int(vec["domain_length"]),
            "riskSignal": "medium" if vec["domain_length"] > 35 else "low",
            "description": "Character length of the hostname segment.",
        },
        {
            "key": "uses_https",
            "label": "HTTPS Scheme Usage",
            "value": bool(vec["uses_https"]),
            "riskSignal": "low" if vec["uses_https"] else "high",
            "description": "Indicates HTTPS transport in the URL string; HTTPS alone does not prove site legitimacy.",
        },
        {
            "key": "subdomain_count",
            "label": "Number of Subdomains",
            "value": int(vec["subdomain_count"]),
            "riskSignal": "high" if vec["subdomain_count"] >= 3 else "medium" if vec["subdomain_count"] == 2 else "low",
            "description": "Subdomain depth excluding standard 'www' prefix.",
        },
        {
            "key": "has_ip_address",
            "label": "IP Address as Hostname",
            "value": bool(vec["has_ip_address"]),
            "riskSignal": "high" if vec["has_ip_address"] else "low",
            "description": "Detects raw IPv4 or IPv6 literals used instead of a domain name.",
        },
        {
            "key": "special_char_count",
            "label": "Special Character Count",
            "value": int(vec["special_char_count"]),
            "riskSignal": "medium" if vec["special_char_count"] > 16 else "low",
            "description": "Count of punctuation and delimiter characters across the URL.",
        },
        {
            "key": "digit_count",
            "label": "Number of Digits",
            "value": int(vec["digit_count"]),
            "riskSignal": "medium" if vec["digit_count"] > 10 else "low",
            "description": "Count of numeric characters embedded in host, path, or query.",
        },
        {
            "key": "hyphens_underscores",
            "label": "Hyphens & Underscores",
            "value": f"{int(vec['hyphen_count'])} hyphens / {int(vec['underscore_count'])} underscores",
            "riskSignal": "medium" if (vec["hyphen_count"] + vec["underscore_count"]) >= 4 else "low",
            "description": "Combined hyphen and underscore occurrences often used in lookalike domains.",
        },
        {
            "key": "suspicious_keyword_count",
            "label": "Suspicious Keywords",
            "value": int(vec["suspicious_keyword_count"]),
            "riskSignal": "high" if vec["suspicious_keyword_count"] >= 2 else "medium" if vec["suspicious_keyword_count"] == 1 else "low",
            "description": "Frequency of credential/urgency terms (login, verify, secure, update, etc.).",
        },
        {
            "key": "is_shortener",
            "label": "URL Shortener Hostname",
            "value": bool(vec["is_shortener"]),
            "riskSignal": "medium" if vec["is_shortener"] else "low",
            "description": "Matches well-known link shortening services that obscure final destinations.",
        },
        {
            "key": "query_param_count",
            "label": "Query Parameters",
            "value": int(vec["query_param_count"]),
            "riskSignal": "medium" if vec["query_param_count"] >= 3 else "low",
            "description": "Number of key-value parameters appended after '?'.",
        },
        {
            "key": "path_depth",
            "label": "Path Complexity",
            "value": f"{int(vec['path_depth'])} segments ({int(vec['path_length'])} chars)",
            "riskSignal": "medium" if vec["path_depth"] >= 4 else "low",
            "description": "Directory nesting depth and path character length.",
        },
        {
            "key": "url_entropy",
            "label": "Character Entropy",
            "value": f"URL {vec['url_entropy']:.2f} / Host {vec['domain_entropy']:.2f}",
            "riskSignal": "medium" if vec["domain_entropy"] > 3.9 else "low",
            "description": "Shannon entropy measuring lexical randomness in domain and URL.",
        },
        {
            "key": "percent_encoding_count",
            "label": "Percent Encoding",
            "value": int(vec["percent_encoding_count"]),
            "riskSignal": "medium" if vec["percent_encoding_count"] > 0 else "low",
            "description": "Hexadecimal '%XX' encoded character sequences.",
        },
        {
            "key": "has_punycode",
            "label": "Punycode (IDN)",
            "value": bool(vec["has_punycode"]),
            "riskSignal": "high" if vec["has_punycode"] else "low",
            "description": "Detects 'xn--' internationalized domain labels used in homograph attacks.",
        },
        {
            "key": "has_unusual_port",
            "label": "Unusual Port Usage",
            "value": bool(vec["has_unusual_port"]),
            "riskSignal": "high" if vec["has_unusual_port"] else "low",
            "description": "Flags explicit network ports other than standard HTTP (80) or HTTPS (443).",
        },
    ]
