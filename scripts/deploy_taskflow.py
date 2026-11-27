"""Creates (or updates) the "Operation Powder Day" task flow at the top of the demo workspace list view,
with the demo items assigned to their tasks.

Task flows have no public REST API yet: this uses the internal endpoint of the Fabric portal
(metadata/workspaces/{ws}/taskflow202512 on the tenant home cluster). It also writes
taskflow/operation-powder-day.taskflow.json, the portal import format (Workspace » task flow » Import a task flow),
as a fallback that does not depend on the internal API.
Usage: python deploy_taskflow.py [--dry-run]
"""
import json
import os
import sys
import uuid

import requests

from common import WORKSPACE_ID, secrets, token

NAME = "⛷️ Operation Powder Day"
DESCRIPTION = ("Snowflake × Microsoft Fabric live demo: one copy of data, two engines, zero pipelines. "
               "Follow the acts from left to right; select a task to see its items.")
OUT = os.path.join(os.path.dirname(__file__), "..", "taskflow", "operation-powder-day.taskflow.json")

# key, type, name, description, (x, y) on the canvas, item kinds assigned to the task
TASKS = [
    ("snow", "get data", "❄️ Act 1 · Snowflake writes Iceberg",
     "Snowflake writes its Iceberg tables (STATION.PUBLIC) straight into OneLake through the external volume STATION_VOL. "
     "Fabric reads the same files: open the item STATION.", (0, 0), ["SnowflakeDatabase"]),
    ("spark", "prepare data", "⛷️ Act 2 · Spark writes lift data",
     "NB_Resort_Operations writes lifts, lift_scans, weather and calendar as Delta tables. "
     "On stage, run the cell \"Live lift scans\": 500 scans stamped now.", (0, 190), ["SynapseNotebook"]),
    ("lake", "store data", "🏔️ One lake · LH_STATION",
     "Delta tables in dbo + schema shortcut \"snowflake\" to the Snowflake tables. "
     "OneLake also publishes Iceberg metadata, so Snowflake reads dbo with no copy.", (320, 95), ["Lakehouse"]),
    ("model", "analyze and train data", "🧠 Act 4 · Direct Lake model",
     "Semantic model Val Poudreuse in Direct Lake: Fabric tables + Snowflake tables through the shortcut. "
     "No import, no refresh schedule.", (640, 0), ["Model"]),
    ("sfread", "develop", "❄️ Act 2 · Snowflake reads Fabric",
     "In Snowsight: FABRIC_OPS, a catalog-linked database over the OneLake Iceberg REST catalog. "
     "Join Fabric lift scans with Snowflake customers: sql/20_demo_act2.sql.", (640, 190), []),
    ("report", "visualize", "📊 Act 4 · Powder Day Control Room",
     "The fun report. Insert a promotion in Snowflake (sql/40_demo_act4.sql) and watch it land here in 15 to 45 s.",
     (960, 0), ["Report"]),
    ("ai", "analyze and train data", "💬 Act 3 · AI on both sides",
     "Snowflake Cortex AI scores the 400 reviews (sql/30_demo_act3.sql) into REVIEW_INSIGHTS, an Iceberg table in OneLake. "
     "Then ask the Val Poudreuse data agent which lifts have long waits and bad reviews.", (960, 190), ["LLMPlugin"]),
]
EDGES = [("snow", "lake"), ("spark", "lake"), ("lake", "model"), ("lake", "sfread"), ("model", "report"), ("model", "ai"), ("sfread", "ai")]


def cluster(headers):
    r = requests.get("https://api.powerbi.com/powerbi/globalservice/v201606/clusterdetails", headers=headers)
    r.raise_for_status()
    return r.json()["clusterUrl"].rstrip("/")


def workspace_items(base, headers):
    """List-view items as {kind: {artifactType, artifactUniqueId, artifactObjectId}} (uniqueId = "<type>:<id>")."""
    items = {}
    r = requests.get(f"{base}/metadata/workspaces/{WORKSPACE_ID}/artifacts", headers=headers)
    r.raise_for_status()
    for a in r.json():
        if not a.get("parentArtifactObjectId"):
            items[a["artifactType"]] = {"artifactType": a["artifactType"], "artifactUniqueId": f"{a['artifactType']}:{a['objectId']}",
                                        "artifactObjectId": a["objectId"]}
    model_id = secrets()["semantic_model_id"]
    r = requests.get(f"{base}/metadata/gallery/SharedDatasets", headers=headers)
    r.raise_for_status()
    model = next(d["model"] for d in r.json() if d["model"]["dbName"].lower() == model_id.lower())
    items["Model"] = {"artifactType": "Model", "artifactUniqueId": f"Model:{model['id']}", "artifactObjectId": model_id}
    report_id = secrets()["report_id"]
    items["Report"] = {"artifactType": "Report", "artifactUniqueId": f"Report:{report_id}", "artifactObjectId": report_id}
    return items


def build(items, flow_id=None, previous=None):
    old = {t["name"]: t["id"] for t in (previous or {}).get("tasks", [])}
    ids = {key: old.get(name, str(uuid.uuid4())) for key, _, name, *_ in TASKS}
    tasks = [{"id": ids[key], "type": ttype, "name": name, "description": desc, "loc": f"{x} {y}",
              "items": [items[kind] for kind in kinds]}
             for key, ttype, name, desc, (x, y), kinds in TASKS]
    edges = [{"id": str(uuid.uuid4()), "source": ids[s], "target": ids[t], "fromPort": "right", "toPort": "left"} for s, t in EDGES]
    return {"id": flow_id or str(uuid.uuid4()), "name": NAME, "description": DESCRIPTION, "tasks": tasks, "edges": edges}


def write_import_file(flow):
    """Portal import format: no items, no positions (the importer rejects extra properties)."""
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    doc = {"name": flow["name"], "description": flow["description"],
           "tasks": [{k: t[k] for k in ("type", "id", "name", "description")} for t in flow["tasks"]],
           "edges": [{"source": e["source"], "target": e["target"]} for e in flow["edges"]]}
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)


def main():
    headers = {"Authorization": f"Bearer {token('https://analysis.windows.net/powerbi/api/.default')}", "Content-Type": "application/json"}
    base = cluster(headers)
    url = f"{base}/metadata/workspaces/{WORKSPACE_ID}"
    items = workspace_items(base, headers)
    existing = requests.get(f"{url}/taskflow202602", headers=headers)
    existing.raise_for_status()
    current = next((f for f in existing.json() or [] if f["taskFlow"].get("name") == NAME), None)
    flow = build(items, current["taskFlow"]["id"] if current else None, current["taskFlow"] if current else None)
    write_import_file(flow)
    print("import file:", os.path.normpath(OUT))
    if "--dry-run" in sys.argv:
        print(json.dumps(flow, ensure_ascii=False, indent=2))
        return
    if current:
        r = requests.put(f"{url}/taskflow202512/{current['resourceId']}", headers={**headers, "If-Match": current["etag"]}, json=flow)
    else:
        r = requests.post(f"{url}/taskflow202512", headers=headers, json=flow)
    print("update" if current else "create", r.status_code, r.text[:300] if not r.ok else "")
    r.raise_for_status()
    saved = next(f for f in requests.get(f"{url}/taskflow202602", headers=headers).json() if f["taskFlow"].get("name") == NAME)
    for t in saved["taskFlow"]["tasks"]:
        print(f"  {t['type']:<24} {t['name']:<40} items: {', '.join(i['artifactUniqueId'].split(':')[0] for i in t.get('items', [])) or '-'}")
    print("edges:", len(saved["taskFlow"]["edges"]))


if __name__ == "__main__":
    main()
