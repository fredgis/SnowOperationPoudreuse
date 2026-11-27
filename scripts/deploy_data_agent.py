"""Act 3, Fabric side: a Fabric data agent over the Val Poudreuse semantic model (draft and published).

The data source lists every visible table, column and measure of the model (taken from deploy_semantic_model.TABLES),
so the agent sees the Fabric wait times and the Snowflake Cortex review scores side by side.
Usage: python deploy_data_agent.py           (then: python test_data_agent.py "Which lifts have long waits and bad reviews?")
"""
import json
import uuid

from common import WORKSPACE_ID, b64, fabric, save_secret, secrets
from deploy_semantic_model import MODEL_NAME, TABLES

AGENT_NAME = "Val Poudreuse data agent"
DESCRIPTION = "Operation Powder Day, act 3: questions in plain English over the Val Poudreuse model (Fabric operations and Snowflake data, Cortex review scores)."

AI_INSTRUCTIONS = """You answer questions about Val Poudreuse, a fictional ski resort used in the Operation Powder Day demo.
Snowflake owns the commercial data (pass sales, customers, promotions, reviews) and Fabric owns the operations (lift gate scans, wait times, weather).
Answer only from the Val Poudreuse semantic model. Every number in an answer must come from a query you ran: never estimate or fill a gap.
Keep answers short: the figures first, then one or two sentences. Name lifts as they appear in Lifts[Lift]."""

SOURCE_INSTRUCTIONS = """How to answer common questions with this model:
- Wait times: the measure [Avg wait (min)] by Lifts[Lift]. It comes from the Fabric lift gate scans.
- What skiers think: [Negative sentiment share], [Negative sentiment reviews] and [Top complaint] from 'Review Insights'. Snowflake Cortex AI scored each review: 'Review Insights'[Sentiment] (AI_SENTIMENT) and 'Review Insights'[Topic] (AI_CLASSIFY).
- Ratings: [Avg rating] (1 to 5).
- Lifts with long waits and bad reviews: compare [Avg wait (min)] and [Negative sentiment share] by Lifts[Lift] in the same query, and show both figures for each lift you name.
- Revenue: [Pass revenue] and [Avg revenue per day]; promotions: the Promotions table and [Latest promotion]."""


def element(kind, name, key, **extra):
    """A selected data source element; the id is stable so redeploying does not change it."""
    return {"id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"{MODEL_NAME}/{key}")), "is_selected": True, "display_name": name,
            "type": f"semantic_model.{kind}", **extra}


def described(obj):
    return {"description": obj["desc"]} if obj.get("desc") else {}


def elements():
    out = []
    for t in TABLES:
        children = [element("column", c["name"], f"{t['name']}/{c['name']}", data_type=c["dtype"], **described(c))
                    for c in t.get("columns", []) if not c.get("hidden")]
        children += [element("measure", m["name"], f"{t['name']}/[{m['name']}]", **described(m)) for m in t.get("measures", [])]
        out.append(element("table", t["name"], t["name"], **described(t), children=children))
    return out


def definition(model_id):
    folder = f"semantic_model-{MODEL_NAME}"
    source = {"$schema": "1.0.0", "artifactId": model_id, "workspaceId": WORKSPACE_ID, "displayName": MODEL_NAME, "type": "semantic_model",
              "userDescription": "Val Poudreuse Direct Lake model: Fabric lift scans and weather, Snowflake sales, promotions and Cortex review scores.",
              "dataSourceInstructions": SOURCE_INSTRUCTIONS, "elements": elements()}
    stage = {"$schema": "1.0.0", "aiInstructions": AI_INSTRUCTIONS}
    files = {"Files/Config/data_agent.json": {"$schema": "2.1.0"},
             "Files/Config/publish_info.json": {"$schema": "1.0.0", "description": DESCRIPTION}}
    for stage_name in ("draft", "published"):
        files[f"Files/Config/{stage_name}/stage_config.json"] = stage
        files[f"Files/Config/{stage_name}/{folder}/datasource.json"] = source
    return {"parts": [{"path": p, "payload": b64(json.dumps(c, ensure_ascii=False)), "payloadType": "InlineBase64"} for p, c in files.items()]}


def main():
    model_id = secrets()["semantic_model_id"]
    body = definition(model_id)
    agents = fabric("GET", f"/workspaces/{WORKSPACE_ID}/dataAgents")["value"]
    agent = next((a for a in agents if a["displayName"] == AGENT_NAME), None)
    if agent:
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/dataAgents/{agent['id']}/updateDefinition", {"definition": body})
        agent_id = agent["id"]
    else:
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/dataAgents", {"displayName": AGENT_NAME, "description": DESCRIPTION, "definition": body})
        agent_id = next(a["id"] for a in fabric("GET", f"/workspaces/{WORKSPACE_ID}/dataAgents")["value"] if a["displayName"] == AGENT_NAME)
    save_secret("data_agent_id", agent_id)
    parts = fabric("POST", f"/workspaces/{WORKSPACE_ID}/dataAgents/{agent_id}/getDefinition", {})["definition"]["parts"]
    print("data agent:", agent_id)
    print("definition parts:", sorted(p["path"] for p in parts))


if __name__ == "__main__":
    main()
