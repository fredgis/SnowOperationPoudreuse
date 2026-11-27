"""Exports the report to report/preview.pdf and renders page 1 to report/preview.png (PNG export is disabled in the tenant)."""
import os
import time

import fitz
import requests

from common import WORKSPACE_ID, secrets, token

OUT = os.path.join(os.path.dirname(__file__), "..", "report")


def main():
    base = f"https://api.powerbi.com/v1.0/myorg/groups/{WORKSPACE_ID}/reports/{secrets()['report_id']}"
    h = {"Authorization": f"Bearer {token('https://analysis.windows.net/powerbi/api/.default')}", "Content-Type": "application/json"}
    export_id = requests.post(f"{base}/ExportTo", headers=h, json={"format": "PDF"}).json()["id"]
    while True:
        time.sleep(5)
        status = requests.get(f"{base}/exports/{export_id}", headers=h).json()
        if status["status"] in ("Succeeded", "Failed"):
            break
    print("export:", status["status"])
    pdf = os.path.join(OUT, "preview.pdf")
    with open(pdf, "wb") as f:
        f.write(requests.get(f"{base}/exports/{export_id}/file", headers=h).content)
    with fitz.open(pdf) as doc:
        doc[0].get_pixmap(dpi=144).save(os.path.join(OUT, "preview.png"))
        print(doc[0].get_text())


if __name__ == "__main__":
    main()
