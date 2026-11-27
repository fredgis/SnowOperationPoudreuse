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


def measure(entity, prop, label=None):
    p = {"field": {"Measure": {"Expression": {"SourceRef": {"Entity": entity}}, "Property": prop}},
         "queryRef": f"{entity}.{prop}", "nativeQueryRef": prop}
    if label:
        p["displayName"] = label
    return p


# No "active" flag here: in a table visual, once some projections are marked active the others (the measures) are hidden.
def column(entity, prop, label=None):
    p = {"field": {"Column": {"Expression": {"SourceRef": {"Entity": entity}}, "Property": prop}},
         "queryRef": f"{entity}.{prop}", "nativeQueryRef": prop}
    if label:
        p["displayName"] = label
    return p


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


def widths(columns):
    """Fixed table column widths in px, keyed by queryRef."""
    return [{"properties": {"value": lit(f"{w}D")}, "selector": {"metadata": ref}} for ref, w in columns.items()]


NO_TOTALS = [{"properties": {"totals": lit("false")}}]


def top_n(container, entity, prop, by_measure, n):
    """Visual-level Top N filter: keep the n values of entity[prop] with the highest by_measure."""
    container.setdefault("filterConfig", {"filters": []})["filters"].append({
        "name": f"top{prop}", "type": "TopN",
        "field": {"Column": {"Expression": {"SourceRef": {"Entity": entity}}, "Property": prop}},
        "filter": {"Version": 2, "From": [
            {"Name": "subquery", "Expression": {"Subquery": {"Query": {
                "Version": 2, "From": [{"Name": "t", "Entity": entity, "Type": 0}],
                "Select": [{"Column": {"Expression": {"SourceRef": {"Source": "t"}}, "Property": prop}, "Name": "field"}],
                "OrderBy": [{"Direction": 2, "Expression": {"Measure": {"Expression": {"SourceRef": {"Source": "t"}}, "Property": by_measure}}}],
                "Top": n}}}, "Type": 2},
            {"Name": "t", "Entity": entity, "Type": 0}],
            "Where": [{"Condition": {"In": {
                "Expressions": [{"Column": {"Expression": {"SourceRef": {"Source": "t"}}, "Property": prop}}],
                "Table": {"SourceRef": {"Source": "subquery"}}}}}]}})
    return container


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
            ("Snowflake and Fabric share one copy of the data in OneLake", {"fontSize": "11pt", "color": "#E8F7FD"})], transparent),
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
        visual("promotionsTable", "tableEx", (20, 506, 540, 204),
               {"Values": [column("Promotions", "Promotion"), column("Promotions", "Discount (%)", "% off"),
                           column("Promotions", "Start"), column("Promotions", "Status"),
                           measure("Pass Sales", "Promo revenue", "Revenue")]},
               "🏷️ Promotions, live from Snowflake", SNOWFLAKE,
               sort=(column("Promotions", "Start"), "Descending"),
               objects={"columnHeaders": [{"properties": {"backColor": color(SNOWFLAKE[0]), "fontColor": color("#FFFFFF"), "fontSize": lit("10D")}}],
                        "values": [{"properties": {"fontSize": lit("10D")}}],
                        "columnWidth": widths({"Promotions.Promotion": 176, "Promotions.Discount (%)": 62, "Promotions.Start": 90,
                                               "Promotions.Status": 60, "Pass Sales.Promo revenue": 86}),
                        "total": NO_TOTALS}),
        visual("revenueByPass", "clusteredBarChart", (572, 506, 282, 204),
               {"Category": [column("Ski Passes", "Category")], "Y": [revenue]}, "🎟️ Revenue by pass type", SNOWFLAKE,
               sort=(revenue, "Descending"),
               objects={"dataPoint": [{"properties": {"fill": color(SNOWFLAKE[0])}}], "labels": [{"properties": {"show": lit("true")}}],
                        "valueAxis": [{"properties": {"show": lit("false")}}]}),
        card("cardScansToday", (866, 506, 394, 97), measure("Lift Scans", "Lift scans today"), "🔴 LIVE · lift scans today", FABRIC, font_size=30),
        card("cardActivePromos", (866, 613, 394, 97), measure("Promotions", "Active promotions"), "✅ Promotions active right now", SNOWFLAKE, font_size=30),
    ]


def review_filter(container, prop, value):
    """Visual-level filter: 'Review Insights'[prop] = value."""
    container.setdefault("filterConfig", {"filters": []})["filters"].append({
        "name": f"is{prop}", "type": "Categorical",
        "field": {"Column": {"Expression": {"SourceRef": {"Entity": "Review Insights"}}, "Property": prop}},
        "filter": {"Version": 2, "From": [{"Name": "r", "Entity": "Review Insights", "Type": 0}],
                   "Where": [{"Condition": {"In": {
                       "Expressions": [{"Column": {"Expression": {"SourceRef": {"Source": "r"}}, "Property": prop}}],
                       "Values": [[{"Literal": {"Value": f"'{value}'"}}]]}}}]}})
    return container


def visuals_reviews():
    """Page 2 (act 3): the reviews scored by Snowflake Cortex AI, next to the Fabric wait times."""
    scored = measure("Review Insights", "Reviews scored by Cortex")
    negative = measure("Review Insights", "Negative sentiment reviews")
    share = measure("Review Insights", "Negative sentiment share")
    wait = measure("Lift Scans", "Avg wait (min)")
    rating = measure("Reviews", "Avg rating")
    transparent = {"background": [{"properties": {"show": lit("false")}}], "border": [{"properties": {"show": lit("false")}}]}
    header_style = {"columnHeaders": [{"properties": {"backColor": color(BOTH[0]), "fontColor": color("#FFFFFF"), "fontSize": lit("10D")}}],
                    "values": [{"properties": {"fontSize": lit("10D")}}], "total": NO_TOTALS}
    snow_headers = {"columnHeaders": [{"properties": {"backColor": color(SNOWFLAKE[0]), "fontColor": color("#FFFFFF"), "fontSize": lit("10D")}}],
                    "values": [{"properties": {"fontSize": lit("10D"), "wordWrap": lit("true")}}],
                    "columnWidth": widths({"Review Insights.Review": 398, "Review Insights.Topic": 126, "Review Insights.Negative sentiment reviews": 58}),
                    "total": NO_TOTALS}
    hint = container_style(BOTH, None)
    return [
        image("headerImage2", (0, 0, 1280, 96), HEADER_IMAGE),
        textbox("title2", (22, 8, 760, 80), [
            ("💬 What skiers say · scored by Snowflake Cortex AI", {"fontWeight": "bold", "fontSize": "20pt", "color": "#FFFFFF"}),
            ("400 reviews · sentiment from AI_SENTIMENT · topic from AI_CLASSIFY · read in Direct Lake", {"fontSize": "11pt", "color": "#E8F7FD"})],
            transparent),
        chip("legendSnowflake2", (940, 26, 150, 42), "❄️ Snowflake data", SNOWFLAKE),
        chip("legendFabric2", (1102, 26, 156, 42), "🟩 Fabric data", FABRIC),
        card("cardScored", (20, 106, 295, 80), scored, "💬 Reviews scored by Cortex", SNOWFLAKE, font_size=24),
        card("cardNegShare", (335, 106, 295, 80), share, "😟 Negative sentiment", SNOWFLAKE, font_size=24),
        card("cardTopComplaint", (650, 106, 295, 80), measure("Review Insights", "Top complaint"), "😤 Top complaint", SNOWFLAKE, font_size=14),
        card("cardRating2", (965, 106, 295, 80), rating, "⭐ Avg review rating", SNOWFLAKE, font_size=24),
        visual("waitVsReviews", "tableEx", (20, 196, 610, 300),
               {"Values": [column("Lifts", "Lift"), measure("Lift Scans", "Avg wait (min)", "Avg wait (min) · Fabric"),
                           measure("Review Insights", "Negative sentiment share", "Negative reviews · Cortex"),
                           measure("Reviews", "Avg rating", "Avg rating")]},
               "⏳ Long waits (Fabric) and bad reviews (Cortex) by lift", BOTH, sort=(share, "Descending"), objects=header_style),
        visual("topics", "clusteredBarChart", (650, 196, 610, 300),
               {"Category": [column("Review Insights", "Topic")], "Y": [scored, negative]}, "🏷️ What skiers talk about (reviews by topic)", SNOWFLAKE,
               sort=(scored, "Descending"),
               objects={"dataPoint": [{"properties": {"fill": color(SNOWFLAKE[0])}, "selector": {"metadata": "Review Insights.Reviews scored by Cortex"}},
                                      {"properties": {"fill": color("#D9532B")}, "selector": {"metadata": "Review Insights.Negative sentiment reviews"}}],
                        "labels": [{"properties": {"show": lit("true")}}], "legend": [{"properties": {"show": lit("true"), "position": lit("'Top'")}}],
                        "valueAxis": [{"properties": {"show": lit("false")}}]}),
        # Only texts with negative reviews have a value for the measure, so the table needs no sentiment filter.
        top_n(visual("negativeReviews", "tableEx", (20, 506, 610, 204),
                     {"Values": [column("Review Insights", "Review", "Negative review"), column("Review Insights", "Topic", "Topic · Cortex"),
                                 measure("Review Insights", "Negative sentiment reviews", "Reviews")]},
                     "😟 The complaints skiers repeat most (sentiment and topic by Cortex)", SNOWFLAKE, sort=(negative, "Descending"),
                     objects=snow_headers), "Review Insights", "Review", "Negative sentiment reviews", 3),
        review_filter(card("cardBreakdowns", (650, 506, 295, 97), share, "🔧 Negative on breakdowns", SNOWFLAKE, font_size=26),
                      "Topic", "breakdowns and closures"),
        review_filter(card("cardQueues", (965, 506, 295, 97), share, "⏳ Negative on queues", SNOWFLAKE, font_size=26), "Topic", "waiting time"),
        textbox("agentHint", (650, 613, 610, 97), [
            ("🗣️ Then, in Fabric, ask the Val Poudreuse data agent:", {"fontSize": "11pt", "color": BOTH[1]}),
            ("Which lifts have long waits and bad reviews?", {"fontWeight": "bold", "fontSize": "15pt", "color": "#1F2A37"})], hint),
    ]


PAGES = [("controlRoom", "Powder Day Control Room", visuals), ("whatSkiersSay", "What skiers say", visuals_reviews)]


def build(model_id):
    files = {
        "definition.pbir": {"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
                            "version": "4.0", "datasetReference": {"byConnection": {"connectionString": f"semanticmodelid={model_id}"}}},
        "definition/version.json": {"$schema": f"{SCHEMA}/versionMetadata/1.0.0/schema.json", "version": "2.0.0"},
        "definition/report.json": {"$schema": f"{SCHEMA}/report/3.1.0/schema.json", "themeCollection": {},
                                   "resourcePackages": [{"name": "RegisteredResources", "type": "RegisteredResources",
                                                         "items": [{"name": HEADER_IMAGE, "path": HEADER_IMAGE, "type": "Image"}]}]},
        "definition/pages/pages.json": {"$schema": f"{SCHEMA}/pagesMetadata/1.0.0/schema.json",
                                        "pageOrder": [p for p, _, _ in PAGES], "activePageName": PAGES[0][0]},
    }
    for page, display, make in PAGES:
        files[f"definition/pages/{page}/page.json"] = {
            "$schema": f"{SCHEMA}/page/2.0.0/schema.json", "name": page, "displayName": display,
            "displayOption": "FitToPage", "height": 720, "width": 1280,
            "objects": {"background": [{"properties": {"color": color(PAGE_BG), "transparency": lit("0D")}}]}}
        for i, v in enumerate(make()):
            v["position"]["z"] = v["position"]["tabOrder"] = i * 1000
            files[f"definition/pages/{page}/visuals/{v['name']}/visual.json"] = v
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
