"""Exports the report to PDF and renders each page to PNG (PNG export is disabled in the tenant).

Usage: python export_report_preview.py [base]   (default base: report/preview; writes <base>.pdf, <base>.png, <base>-p2.png...)
"""
import os
import sys
import time

import fitz
import requests

from common import WORKSPACE_ID, secrets, token

DEFAULT = os.path.join(os.path.dirname(__file__), "..", "report", "preview")


def main(base=DEFAULT):
    url = f"https://api.powerbi.com/v1.0/myorg/groups/{WORKSPACE_ID}/reports/{secrets()['report_id']}"
    h = {"Authorization": f"Bearer {token('https://analysis.windows.net/powerbi/api/.default')}", "Content-Type": "application/json"}
    export_id = requests.post(f"{url}/ExportTo", headers=h, json={"format": "PDF"}).json()["id"]
    while True:
        time.sleep(5)
        status = requests.get(f"{url}/exports/{export_id}", headers=h).json()
        if status["status"] in ("Succeeded", "Failed"):
            break
    print("export:", status["status"])
    with open(base + ".pdf", "wb") as f:
        f.write(requests.get(f"{url}/exports/{export_id}/file", headers=h).content)
    with fitz.open(base + ".pdf") as doc:
        for i, page in enumerate(doc):
            page.get_pixmap(dpi=144).save(base + (".png" if i == 0 else f"-p{i + 1}.png"))
            print(page.get_text())


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT)
