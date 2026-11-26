"""Email phishing analyzer combining rule-based text indicators with ML URL inference."""

from __future__ import annotations

import re
from typing import Any

from backend.app.services.ml_service import MlInferenceService, redact_url

URL_EXTRACT_REGEX = re.compile(r"https?://[^\s<>\"'()]+", re.IGNORECASE)

URGENCY_PHRASES = (
    "urgent",
    "immediately",
    "within 24 hours",
    "account suspended",
    "verify your account",
    "action required",
    "unauthorized login",
    "final notice",
    "locked",
    "expire",
)

SENSITIVE_REQUEST_PHRASES = (
    "password",
    "passcode",
    "one-time password",
    "otp",
    "pin",
    "social security",
    "credit card",
    "cvv",
    "bank account",
    "login credentials",
    "seed phrase",
    "private key",
)

IMPERSONATION_BRANDS = (
    "paypal",
    "microsoft",
    "apple",
    "google",
    "amazon",
    "bank of america",
    "chase",
    "netflix",
    "dhl",
    "fedex",
    "irs",
)


def _extract_domain(email_addr: str | None) -> str | None:
    if not email_addr or "@" not in email_addr:
        return None
    return email_addr.strip().rsplit("@", 1)[-1].lower().strip(">")


def analyze_email_content(
    *,
    sender_email: str | None,
    reply_to_email: str | None,
    subject: str,
    body: str,
    ml_service: MlInferenceService,
) -> dict[str, Any]:
    combined_text = f"{subject}\n{body}".lower()
    rule_indicators: list[dict[str, str]] = []

    matched_urgency = [p for p in URGENCY_PHRASES if p in combined_text]
    if matched_urgency:
        rule_indicators.append(
            {
                "category": "Rule-Based: Urgency Language",
                "severity": "high" if len(matched_urgency) >= 2 else "medium",
                "detail": f"Detected urgency phrases: {', '.join(matched_urgency[:5])}.",
            }
        )

    matched_sensitive = [p for p in SENSITIVE_REQUEST_PHRASES if p in combined_text]
    if matched_sensitive:
        rule_indicators.append(
            {
                "category": "Rule-Based: Credential / Sensitive Data Request",
                "severity": "high",
                "detail": f"Detected references to sensitive fields: {', '.join(matched_sensitive[:5])}.",
            }
        )

    sender_domain = _extract_domain(sender_email)
    reply_domain = _extract_domain(reply_to_email)
    if sender_domain and reply_domain and sender_domain != reply_domain:
        rule_indicators.append(
            {
                "category": "Rule-Based: Sender / Reply-To Mismatch",
                "severity": "high",
                "detail": f"Sender domain ({sender_domain}) differs from Reply-To domain ({reply_domain}).",
            }
        )

    matched_brands = [b for b in IMPERSONATION_BRANDS if b in combined_text]
    if matched_brands and sender_domain:
        unmatched = [b for b in matched_brands if b.replace(" ", "") not in sender_domain]
        if unmatched:
            rule_indicators.append(
                {
                    "category": "Rule-Based: Potential Brand Impersonation",
                    "severity": "high",
                    "detail": f"Text mentions {', '.join(unmatched)} while sender domain is '{sender_domain}'.",
                }
            )

    raw_urls = []
    seen_urls = set()
    for match in URL_EXTRACT_REGEX.findall(body):
        cleaned = match.rstrip(".,;:!?")
        if cleaned not in seen_urls:
            seen_urls.add(cleaned)
            raw_urls.append(cleaned)
        if len(raw_urls) >= 15:
            break

    url_predictions: list[dict[str, Any]] = []
    phishing_url_count = 0
    for url in raw_urls:
        try:
            res = ml_service.analyze_url(url, scan_type="email")
            if res["prediction"] == "Phishing":
                phishing_url_count += 1
            url_predictions.append(
                {
                    "redactedUrl": res["redactedUrl"],
                    "hostname": res["hostname"],
                    "prediction": res["prediction"],
                    "riskScore": res["riskScore"],
                    "riskLevel": res["riskLevel"],
                    "phishingProbability": res["phishingProbability"],
                    "valid": True,
                }
            )
        except Exception as exc:  # noqa: BLE001
            url_predictions.append(
                {
                    "redactedUrl": redact_url(url),
                    "hostname": "invalid",
                    "prediction": "Invalid",
                    "riskScore": 0,
                    "riskLevel": "Unknown",
                    "phishingProbability": 0.0,
                    "valid": False,
                    "error": str(exc),
                }
            )

    if phishing_url_count > 0 or len(rule_indicators) >= 2:
        overall_assessment = "High Phishing Risk Observed"
    elif len(rule_indicators) == 1 or len(raw_urls) > 0:
        overall_assessment = "Suspicious Indicators Present — Review Carefully"
    else:
        overall_assessment = "No Strong Email Rule or URL Indicators Detected"

    recommendations = [
        "Verify the sender's identity through a known official phone number or trusted portal bookmark.",
        "Never reply with passwords, OTP codes, or banking details even if the email claims urgency.",
        "Note: Rule-based text indicators are heuristic checks; only extracted URLs are evaluated by the trained URL ML model.",
    ]

    return {
        "overallAssessment": overall_assessment,
        "extractedUrlCount": len(raw_urls),
        "phishingUrlCount": phishing_url_count,
        "urlAnalyses": url_predictions,
        "ruleIndicators": rule_indicators,
        "recommendations": recommendations,
        "privacyNotice": "Full email body was inspected transiently and was not persisted to the database.",
    }
