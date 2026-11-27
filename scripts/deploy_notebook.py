"""Deploy notebooks/NB_Resort_Operations.py to Fabric (ipynb format) and optionally run it.

Usage: python deploy_notebook.py [--run init|live|calendar]
"""
import json
import os
import sys
import time

import requests

from common import WORKSPACE_ID, b64, fabric, secrets, save_secret, token
from lifts import LIFTS

SKILL = "spark-cli"
NAME = "NB_Resort_Operations"
DESCRIPTION = "Operation Powder Day - operational resort data written by Fabric (act 2)"
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "notebooks", NAME + ".py")


def to_ipynb(src_text, lakehouse_id):
    cells, cur, kind, tags = [], [], None, []

    def flush():
        if kind is None:
            return
        lines = cur[:]
        while lines and not lines[-1].strip():
            lines.pop()
        if kind == "markdown":
            lines = [l[2:] if l.startswith("# ") else l.lstrip("#") for l in lines]
        src = [l + "\n" for l in lines[:-1]] + lines[-1:]
        cell = {"cell_type": kind, "source": src, "metadata": {"tags": tags} if tags else {}}
        if kind == "code":
            cell.update({"outputs": [], "execution_count": None})
        cells.append(cell)

    for line in src_text.replace("__LIFTS__", json.dumps(LIFTS, ensure_ascii=False)).splitlines():
        if line.startswith("# %%"):
            flush()
            cur, kind = [], "markdown" if "[markdown]" in line else "code"
            tags = ["parameters"] if "parameters" in line else []
        else:
            cur.append(line)
    flush()
    return {
        "nbformat": 4, "nbformat_minor": 5, "cells": cells,
        "metadata": {
            "kernel_info": {"name": "synapse_pyspark"},
            "kernelspec": {"name": "synapse_pyspark", "display_name": "Synapse PySpark", "language": "Python"},
            "language_info": {"name": "python"},
            "microsoft": {"language": "python", "language_group": "synapse_pyspark"},
            "dependencies": {"lakehouse": {"default_lakehouse": lakehouse_id, "default_lakehouse_name": "LH_STATION",
                                           "default_lakehouse_workspace_id": WORKSPACE_ID,
                                           "known_lakehouses": [{"id": lakehouse_id}]}},
        },
    }


def deploy():
    s = secrets()
    nb = to_ipynb(open(SRC, encoding="utf-8").read(), s["lakehouse_id"])
    definition = {"format": "ipynb", "parts": [{"path": "notebook-content.ipynb", "payload": b64(json.dumps(nb, ensure_ascii=False)), "payloadType": "InlineBase64"}]}
    notebooks = fabric("GET", f"/workspaces/{WORKSPACE_ID}/notebooks", skill=SKILL)["value"]
    existing = next((n for n in notebooks if n["id"] == s.get("notebook_id") or n["displayName"] == NAME), None)
    if existing:
        nb_id = existing["id"]
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/notebooks/{nb_id}/updateDefinition", {"definition": definition}, skill=SKILL)
        if existing["displayName"] != NAME or existing.get("description") != DESCRIPTION:
            fabric("PATCH", f"/workspaces/{WORKSPACE_ID}/items/{nb_id}", {"displayName": NAME, "description": DESCRIPTION}, skill=SKILL)
    else:
        nb_id = fabric("POST", f"/workspaces/{WORKSPACE_ID}/notebooks", {"displayName": NAME, "description": DESCRIPTION, "definition": definition}, skill=SKILL)["id"]
    save_secret("notebook_id", nb_id)
    print("notebook:", nb_id)
    return nb_id


def run(nb_id, mode):
    base = f"https://api.fabric.microsoft.com/v1/workspaces/{WORKSPACE_ID}/items/{nb_id}/jobs/instances"
    h = {"Authorization": f"Bearer {token()}", "x-ms-fabric-skill": SKILL}
    recent = requests.get(base, headers=h).json().get("value", [])
    active = [j for j in recent if j["status"] in ("NotStarted", "InProgress")]
    if active:
        loc = f"{base}/{active[0]['id']}"
        print("job already running, monitoring:", active[0]["id"])
    else:
        r = requests.post(base + "?jobType=RunNotebook", headers=h, json={"executionData": {"parameters": {"mode": {"value": mode, "type": "string"}}}})
        r.raise_for_status()
        loc = r.headers["Location"]
        print("job started:", loc.rsplit("/", 1)[-1])
    t0 = time.time()
    while True:
        time.sleep(20)
        j = requests.get(loc, headers={"Authorization": f"Bearer {token()}", "x-ms-fabric-skill": SKILL}).json()
        print(f"  [{int(time.time() - t0)}s] {j.get('status')}")
        if j.get("status") in ("Completed", "Failed", "Cancelled", "Deduped"):
            if j.get("failureReason"):
                print("  failure:", json.dumps(j["failureReason"], ensure_ascii=False)[:800])
            return j.get("status")


if __name__ == "__main__":
    nb_id = deploy()
    if "--run" in sys.argv:
        run(nb_id, sys.argv[sys.argv.index("--run") + 1])
