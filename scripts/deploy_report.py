"""Act 4: "fun mode" Power BI report (PBIR format) on the Direct Lake model.

Visuals are color-coded by the engine that owns the data: Snowflake blue for Snowflake tables,
Fabric teal for Fabric tables, purple when a visual mixes both. An illustrated header
(report/StaticResources/RegisteredResources/powderday_header.png, built by report/images/make_images.js)
sits on top of the page.
Writes the files to report/ and deploys the report to the workspace.
Usage: python deploy_report.py [--deploy]
"""
import json
import os
import sys

from common import WORKSPACE_ID, b64, fabric, redact, secrets, save_secret

REPORT_NAME = "Val Poudreuse - Powder Day Control Room"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "report")
SCHEMA = "https://developer.microsoft.com/json-schemas/fabric/item/report/definition"
PAGE = "controlRoom"
HEADER_IMAGE = "powderday_header.png"

# Engine palettes: (accent / border, title text)
SNOWFLAKE = ("#29B5E8", "#11567F")
FABRIC = ("#117865", "#0B4F43")
BOTH = ("#7254A3", "#4B2E7A")
PAGE_BG = "#EEF4F8"


def lit(value):
    return {"expr": {"Literal": {"Value": value}}}


def color(hex_color):
    return {"solid": {"color": lit(f"'{hex_color}'")}}


def resource(name):
    return {"expr": {"ResourcePackageItem": {"PackageName": "RegisteredResources", "PackageType": 1, "ItemName": name}}}


def measure(entity, prop):
    return {"field": {"Measure": {"Expression": {"SourceRef": {"Entity": entity}}, "Property": prop}},
            "queryRef": f"{entity}.{prop}", "nativeQueryRef": prop}


def column(entity, prop):
    return {"field": {"Column": {"Expression": {"SourceRef": {"Entity": entity}}, "Property": prop}},
            "queryRef": f"{entity}.{prop}", "nativeQueryRef": prop, "active": True}


def container_style(engine=None, title=None, background="#FFFFFF", border=True, shadow=False):
    c = {}
    if title:
        c["title"] = [{"properties": {"show": lit("true"), "text": lit(f"'{title}'"), "bold": lit("true"), "fontSize": lit("12D"),
                                      "fontColor": color(engine[1] if engine else "#1F2A37")}}]
    c["background"] = [{"properties": {"show": lit("true" if background else "false"), "color": color(background or "#FFFFFF"), "transparency": lit("0D")}}]
    if border and engine:
        c["border"] = [{"properties": {"show": lit("true"), "color": color(engine[0]), "radius": lit("12D")}}]
    if shadow:
        c["dropShadow"] = [{"properties": {"show": lit("true")}}]
    return c


def visual(name, vtype, pos, roles=None, title=None, engine=None, sort=None, objects=None, style=None):
    x, y, w, h = pos
    v = {"visualType": vtype, "drillFilterOtherVisuals": True}
    if roles:
        v["query"] = {"queryState": {role: {"projections": projs} for role, projs in roles.items()}}
        if sort:
            field, direction = sort
            v["query"]["sortDefinition"] = {"sort": [{"field": field["field"], "direction": direction}], "isDefaultSort": False}
    if objects:
        v["objects"] = objects
    v["visualContainerObjects"] = style if style is not None else container_style(engine, title)
    return {"$schema": f"{SCHEMA}/visualContainer/2.4.0/schema.json", "name": name,
            "position": {"x": x, "y": y, "z": 0, "width": w, "height": h, "tabOrder": 0}, "visual": v}


def card(name, pos, field, title, engine, font_size=28):
    return visual(name, "card", pos, {"Values": [field]}, title, engine, objects={
        "labels": [{"properties": {"color": color(engine[1]), "fontSize": lit(f"{font_size}D")}}],
        "categoryLabels": [{"properties": {"show": lit("false")}}]})


def not_blank(container, entity, prop):
    """Add an "is not blank" visual filter (e.g. today's sales have no weather row)."""
    container["filterConfig"] = {"filters": [{
        "name": f"notBlank{prop.replace(' ', '')}", "type": "Categorical",
        "field": {"Column": {"Expression": {"SourceRef": {"Entity": entity}}, "Property": prop}},
        "filter": {"Version": 2, "From": [{"Name": "t", "Entity": entity, "Type": 0}],
                   "Where": [{"Condition": {"Not": {"Expression": {"In": {
                       "Expressions": [{"Column": {"Expression": {"SourceRef": {"Source": "t"}}, "Property": prop}}],
                       "Values": [[{"Literal": {"Value": "null"}}]]}}}}}]}}]}
    return container


def textbox(name, pos, lines, style):
    paragraphs = [{"textRuns": [{"value": text, "textStyle": st}]} for text, st in lines]
    return visual(name, "textbox", pos, objects={"general": [{"properties": {"paragraphs": paragraphs}}]}, style=style)


def image(name, pos, item):
    return visual(name, "image", pos, objects={
        "general": [{"properties": {"imageUrl": resource(item)}}],
        "imageScaling": [{"properties": {"imageScalingType": lit("'Fill'")}}]},
        style={"background": [{"properties": {"show": lit("false")}}], "border": [{"properties": {"show": lit("false")}}],
               "title": [{"properties": {"show": lit("false")}}]})


def chip(name, pos, text, engine):
    style = container_style(engine, None, shadow=False)
    return textbox(name, pos, [(text, {"fontWeight": "bold", "fontSize": "11pt", "color": engine[1]})], style)


def visuals():
    revenue = measure("Pass Sales", "Pass revenue")
    daily = measure("Pass Sales", "Avg revenue per day")
    wait = measure("Lift Scans", "Avg wait (min)")
    transparent = {"background": [{"properties": {"show": lit("false")}}], "border": [{"properties": {"show": lit("false")}}]}
    return [
        image("headerImage", (0, 0, 1280, 96), HEADER_IMAGE),
        textbox("title", (22, 8, 600, 80), [
            ("⛷️ Val Poudreuse · Powder Day Control Room", {"fontWeight": "bold", "fontSize": "20pt", "color": "#FFFFFF"}),
            ("One copy of data · two engines · zero pipelines", {"fontSize": "11pt", "color": "#E8F7FD"})], transparent),
        chip("legendSnowflake", (940, 26, 150, 42), "❄️ Snowflake data", SNOWFLAKE),
        chip("legendFabric", (1102, 26, 156, 42), "🟩 Fabric data", FABRIC),
        card("cardRevenue", (20, 106, 230, 80), revenue, "❄️ Pass revenue", SNOWFLAKE, font_size=24),
        card("cardScans", (262, 106, 230, 80), measure("Lift Scans", "Lift scans"), "🚡 Lift scans", FABRIC, font_size=24),
        card("cardWait", (504, 106, 230, 80), wait, "⏳ Avg wait (min)", FABRIC, font_size=24),
        card("cardRating", (746, 106, 230, 80), measure("Reviews", "Avg rating"), "⭐ Avg review rating", SNOWFLAKE, font_size=24),
        card("cardLatestPromo", (988, 106, 272, 80), measure("Promotions", "Latest promotion"), "🎉 Latest promotion", SNOWFLAKE, font_size=15),
        # 10 lifts: 300 px with the value axis hidden (data labels carry the values) avoids a scrollbar
        visual("waitByLift", "clusteredBarChart", (20, 196, 610, 300),
               {"Category": [column("Lifts", "Lift")], "Y": [wait]}, "🏔️ Where do skiers wait the most? (avg wait, min)", FABRIC,
               sort=(wait, "Descending"),
               objects={"dataPoint": [{"properties": {"fill": color(FABRIC[0])}}], "labels": [{"properties": {"show": lit("true")}}],
                        "categoryAxis": [{"properties": {"fontSize": lit("9D")}}], "valueAxis": [{"properties": {"show": lit("false")}}]}),
        not_blank(visual("revenueByWeather", "clusteredColumnChart", (650, 196, 610, 300),
                         {"Category": [column("Weather", "Weather")], "Y": [daily]}, "🌨️ Powder days sell more passes (avg revenue per day)", BOTH,
                         sort=(daily, "Descending"),
                         objects={"dataPoint": [{"properties": {"fill": color(SNOWFLAKE[0])}}], "labels": [{"properties": {"show": lit("true")}}],
                                  "valueAxis": [{"properties": {"show": lit("false")}}]}),
                  "Weather", "Weather"),
        visual("promotionsTable", "tableEx", (20, 506, 480, 204),
               {"Values": [column("Promotions", "Promotion"), column("Promotions", "Discount (%)"),
                           column("Promotions", "Start"), column("Promotions", "Status"),
                           measure("Pass Sales", "Promo revenue")]},
               "🏷️ Promotions, live from Snowflake", SNOWFLAKE,
               sort=(column("Promotions", "Start"), "Descending"),
               objects={"columnHeaders": [{"properties": {"backColor": color(SNOWFLAKE[0]), "fontColor": color("#FFFFFF"), "fontSize": lit("11D")}}],
                        "values": [{"properties": {"fontSize": lit("11D")}}]}),
        visual("revenueByPass", "clusteredBarChart", (512, 506, 342, 204),
               {"Category": [column("Ski Passes", "Category")], "Y": [revenue]}, "🎟️ Revenue by pass type", SNOWFLAKE,
               sort=(revenue, "Descending"),
               objects={"dataPoint": [{"properties": {"fill": color(SNOWFLAKE[0])}}], "labels": [{"properties": {"show": lit("true")}}],
                        "valueAxis": [{"properties": {"show": lit("false")}}]}),
        card("cardScansToday", (866, 506, 394, 97), measure("Lift Scans", "Lift scans today"), "🔴 LIVE · lift scans today", FABRIC, font_size=30),
        card("cardActivePromos", (866, 613, 394, 97), measure("Promotions", "Active promotions"), "✅ Promotions active right now", SNOWFLAKE, font_size=30),
    ]


def build(model_id):
    files = {
        "definition.pbir": {"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
                            "version": "4.0", "datasetReference": {"byConnection": {"connectionString": f"semanticmodelid={model_id}"}}},
        "definition/version.json": {"$schema": f"{SCHEMA}/versionMetadata/1.0.0/schema.json", "version": "2.0.0"},
        "definition/report.json": {"$schema": f"{SCHEMA}/report/3.1.0/schema.json", "themeCollection": {},
                                   "resourcePackages": [{"name": "RegisteredResources", "type": "RegisteredResources",
                                                         "items": [{"name": HEADER_IMAGE, "path": HEADER_IMAGE, "type": "Image"}]}]},
        "definition/pages/pages.json": {"$schema": f"{SCHEMA}/pagesMetadata/1.0.0/schema.json", "pageOrder": [PAGE], "activePageName": PAGE},
        f"definition/pages/{PAGE}/page.json": {"$schema": f"{SCHEMA}/page/2.0.0/schema.json", "name": PAGE, "displayName": "Powder Day Control Room",
                                               "displayOption": "FitToPage", "height": 720, "width": 1280,
                                               "objects": {"background": [{"properties": {"color": color(PAGE_BG), "transparency": lit("0D")}}]}},
    }
    for i, v in enumerate(visuals()):
        v["position"]["z"] = v["position"]["tabOrder"] = i * 1000
        files[f"definition/pages/{PAGE}/visuals/{v['name']}/visual.json"] = v
    return files


def write_local(files):
    if os.path.isdir(os.path.join(OUT, "definition")):
        for dirpath, _, names in os.walk(os.path.join(OUT, "definition"), topdown=False):
            for n in names:
                os.remove(os.path.join(dirpath, n))
            os.rmdir(dirpath)
    for path, content in files.items():
        full = os.path.join(OUT, *path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="\n") as f:
            f.write(redact(json.dumps(content, ensure_ascii=False, indent=2)))


def deploy(files):
    parts = [{"path": p, "payload": b64(json.dumps(c, ensure_ascii=False)), "payloadType": "InlineBase64"} for p, c in files.items()]
    with open(os.path.join(OUT, "StaticResources", "RegisteredResources", HEADER_IMAGE), "rb") as f:
        parts.append({"path": f"StaticResources/RegisteredResources/{HEADER_IMAGE}", "payload": b64(f.read()), "payloadType": "InlineBase64"})
    reports = fabric("GET", f"/workspaces/{WORKSPACE_ID}/reports")["value"]
    existing = next((r for r in reports if r["id"] == secrets().get("report_id") or r["displayName"] == REPORT_NAME), None)
    if existing:
        rid = existing["id"]
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/reports/{rid}/updateDefinition", {"definition": {"format": "PBIR", "parts": parts}})
        fabric("PATCH", f"/workspaces/{WORKSPACE_ID}/items/{rid}", {"displayName": REPORT_NAME, "description": "Operation Powder Day - act 4 report"})
    else:
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/reports", {"displayName": REPORT_NAME, "description": "Operation Powder Day - act 4 report",
                                                               "definition": {"format": "PBIR", "parts": parts}})
        rid = next(r["id"] for r in fabric("GET", f"/workspaces/{WORKSPACE_ID}/reports")["value"] if r["displayName"] == REPORT_NAME)
    save_secret("report_id", rid)
    return rid


if __name__ == "__main__":
    files = build(secrets()["semantic_model_id"])
    write_local(files)
    print("PBIR written to", os.path.normpath(OUT))
    if "--deploy" in sys.argv:
        rid = deploy(files)
        print("report:", rid)
        print(f"https://app.fabric.microsoft.com/groups/{WORKSPACE_ID}/reports/{rid}")
