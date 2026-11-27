"""Measure act 4 latency: promotion inserted in Snowflake -> visible in the Power BI Direct Lake model.

Usage: python test_live_act4.py [--keep]   (--keep: do not reset at the end)
"""
import os
import sys
import time

import requests

from common import WORKSPACE_ID, secrets, sf_run, token

HERE = os.path.dirname(os.path.abspath(__file__))
PBI = "https://api.powerbi.com/v1.0/myorg"


def dax(query):
    mid = secrets()["semantic_model_id"]
    h = {"Authorization": f"Bearer {token('https://analysis.windows.net/powerbi/api/.default')}", "Content-Type": "application/json"}
    r = requests.post(f"{PBI}/groups/{WORKSPACE_ID}/datasets/{mid}/executeQueries", headers=h, json={"queries": [{"query": query}]})
    r.raise_for_status()
    return r.json()["results"][0]["tables"][0]["rows"]


def reframe():
    mid = secrets()["semantic_model_id"]
    h = {"Authorization": f"Bearer {token('https://analysis.windows.net/powerbi/api/.default')}", "Content-Type": "application/json"}
    requests.post(f"{PBI}/groups/{WORKSPACE_ID}/datasets/{mid}/refreshes", headers=h, json={"type": "full"}).raise_for_status()


def sql_file(name):
    return open(os.path.join(HERE, "..", "sql", name), encoding="utf-8").read()


Q = 'EVALUATE ROW("latest", [Latest promotion], "promotions", [Promotion count], "promo_revenue_today", CALCULATE([Promo revenue], Calendar[Date] = TODAY()))'

if __name__ == "__main__":
    sf_run(sql_file("99_reset_demo.sql"), show=False)
    print("before:", dax(Q)[0])
    t0 = time.time()
    sf_run(sql_file("40_demo_act4.sql").split("-- 3.")[0], show=False)
    print(f"promotion inserted in Snowflake ({time.time() - t0:.0f} s)")
    t0, reframed = time.time(), False
    while time.time() - t0 < 900:
        row = dax(Q)[0]
        if "powder" in str(row.get("[latest]", "")).lower():
            print(f"visible in Power BI after {time.time() - t0:.0f} s {'(after a manual reframe)' if reframed else '(automatic)'}:", row)
            break
        if not reframed and time.time() - t0 > 300:
            print("not visible after 5 min: manual reframe of the model")
            reframe()
            reframed = True
        time.sleep(10)
    else:
        print("not visible after 15 min")
    if "--keep" not in sys.argv:
        sf_run(sql_file("99_reset_demo.sql"), show=False)
        print("reset done")
