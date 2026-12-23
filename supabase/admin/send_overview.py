"""Mails the UBT overview (overview.sql, exported as CSV) to the operator.

Usage: python3 send_overview.py overview.csv
Called by .github/workflows/weekly-report.yml. Standard library only.

The repository is public, and so are its job logs: never print a row, an address or a flag here.
"""
import csv
import os
import smtplib
import ssl
import sys
import time
from email.message import EmailMessage
from html import escape

LABELS = {
    "account": "Account", "activity": "Activity", "created": "Created", "last_login": "Last login",
    "last_write": "Last write", "records": "Records", "live": "Live", "encrypted": "Encrypted",
    "data_mb": "Data (MB)", "limit_used": "Limit used", "flag": "Flag",
}
# Brevo's older name for the same service: on 23 Dec 2026 smtp-relay.brevo.com had no address record.
FALLBACK_HOST = "smtp-relay.sendinblue.com"
CELL = "padding:6px 10px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top"


def build(rows):
    """Returns subject, plain text and HTML. rows[0] is the whole instance, the rest are accounts."""
    total, accounts = rows[0], rows[1:]
    flagged = [r for r in rows if r["flag"]]
    todo = "action needed" if flagged else "nothing to do"
    subject = f"UBT weekly: {len(accounts)} accounts, {todo}"

    facts = [(LABELS[k], total[k] or "–") for k in LABELS if k not in ("account", "flag")]
    actions = [f"{r['account']}: {r['flag']}" for r in flagged] or ["Nothing to do."]

    text = ["TO DO", *actions, "", "WHOLE INSTANCE", *(f"{k}: {v}" for k, v in facts), "", "ACCOUNTS"]
    for r in accounts:
        text += [r["account"] or "–", *(f"  {LABELS[k]}: {r[k] or '–'}" for k in LABELS if k != "account"), ""]

    def cells(tag, values):
        return "".join(f'<{tag} style="{CELL}">{escape(v or "–")}</{tag}>' for v in values)

    html = (
        '<div style="font-family:Arial,sans-serif;font-size:11pt;color:#222">'
        "<p><b>To do</b></p><ul>" + "".join(f"<li>{escape(a)}</li>" for a in actions) + "</ul>"
        "<p><b>Whole instance</b></p><table style=\"border-collapse:collapse\">"
        + "".join(f"<tr>{cells('td', kv)}</tr>" for kv in facts) + "</table>"
        "<p><b>Accounts</b></p><table style=\"border-collapse:collapse;font-size:10pt\">"
        f"<tr>{cells('th', LABELS.values())}</tr>"
        + "".join(f"<tr>{cells('td', [r[k] for k in LABELS])}</tr>" for r in accounts) + "</table></div>"
    )
    return subject, "\n".join(text), html


def connect():
    """Opens the connection. Each round tries both names; rounds are 15, 60 and 180 seconds apart."""
    for wait in (15, 60, 180, None):
        for host in (os.environ["SMTP_HOST"], FALLBACK_HOST):
            try:
                return smtplib.SMTP(host, int(os.environ["SMTP_PORT"]), timeout=60)
            except OSError as e:
                print(f"{host} not reachable ({type(e).__name__}).", flush=True)
        if wait is None:
            sys.exit("No mail server could be reached.")
        time.sleep(wait)


def main():
    with open(sys.argv[1], newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        sys.exit("The overview query returned no rows.")

    msg = EmailMessage()
    msg["Subject"], text, html = build(rows)
    msg["From"] = f"UBT report <{os.environ['REPORT_FROM']}>"
    msg["To"] = os.environ["REPORT_TO"]
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")

    with connect() as s:
        s.starttls(context=ssl.create_default_context())
        s.login(os.environ["SMTP_LOGIN"], os.environ["SMTP_KEY"])
        s.send_message(msg)
    print("Report sent.")


if __name__ == "__main__":
    main()
