"""Act 4: Direct Lake semantic model "Val Poudreuse" on LH_STATION.

The lakehouse holds the Fabric tables (dbo schema) and a schema shortcut to the Snowflake Iceberg tables
(snowflake schema). Writes the TMDL files to semantic-model/ and deploys the model.

Usage: python deploy_semantic_model.py [--deploy]
"""
import os
import re
import sys
import time

import requests

from common import WORKSPACE_ID, b64, fabric, redact, secrets, save_secret, token

SKILL = "semantic-model-authoring"
MODEL_NAME = "Val Poudreuse"
DESCRIPTION = "Operation Powder Day - Direct Lake model over Fabric and Snowflake data"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "semantic-model", "definition")
EXPR = "DL_LH_STATION"
DATE_FMT = "yyyy-mm-dd"
EUR = "€#,##0"


def q(name):
    return name if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name) else "'" + name.replace("'", "''") + "'"


def col(name, dtype, source, hidden=False, summarize="none", fmt=None, sort_by=None, category=None, key=False, desc=None):
    return dict(name=name, dtype=dtype, source=source, hidden=hidden, summarize=summarize, fmt=fmt, sort_by=sort_by, category=category, key=key, desc=desc)


def meas(name, expr, fmt=None, folder=None, desc=None):
    return dict(name=name, expr=expr, fmt=fmt, folder=folder, desc=desc)


TABLES = [
    dict(name="Lift Scans", schema="dbo", entity="lift_scans",
         desc="Lift gate scans, one row per scan. Written by Fabric (Spark notebook) to LH_STATION.dbo.lift_scans.",
         measures=[
             meas("Lift scans", "COUNTROWS('Lift Scans')", "#,##0", "Lift traffic", "Number of lift gate scans."),
             meas("Lift scans today", "CALCULATE([Lift scans], 'Lift Scans'[Date] = TODAY())", "#,##0", "Lift traffic",
                  "Scans recorded today, added live by the Fabric notebook."),
             meas("Unique skiers", "DISTINCTCOUNT('Lift Scans'[Customer id])", "#,##0", "Lift traffic", "Number of distinct customers scanned at the lifts."),
             meas("Avg wait (min)", "AVERAGE('Lift Scans'[Wait min])", "0.0", "Lift traffic", "Average wait time measured at the gate, in minutes."),
         ],
         columns=[
             col("Date", "dateTime", "scan_date", hidden=True, fmt=DATE_FMT),
             col("Hour", "int64", "scan_hour", fmt="0", desc="Hour of the scan (0-23)."),
             col("Lift id", "int64", "lift_id", hidden=True),
             col("Customer id", "int64", "customer_id", hidden=True),
             col("Pass id", "int64", "pass_id", hidden=True),
             col("Wait min", "double", "wait_min", hidden=True),
         ]),
    dict(name="Pass Sales", schema="snowflake", entity="PASS_SALES",
         desc="Ski pass sales, one row per sale. Snowflake-managed Iceberg table (STATION.PUBLIC.PASS_SALES) stored in OneLake.",
         measures=[
             meas("Pass revenue", "SUM('Pass Sales'[Amount])", EUR, "Sales", "Revenue from ski pass sales, taxes included."),
             meas("Passes sold", "SUM('Pass Sales'[Quantity])", "#,##0", "Sales", "Number of passes sold (one sale can include several passes)."),
             meas("Promo revenue", "CALCULATE([Pass revenue], KEEPFILTERS(NOT ISBLANK('Pass Sales'[Promo id])))", EUR, "Sales",
                  "Revenue from sales that used a promotion code."),
             meas("Promo revenue share", "DIVIDE([Promo revenue], [Pass revenue])", "0.0%", "Sales", "Share of revenue made with a promotion."),
             meas("Average basket", "DIVIDE([Pass revenue], COUNTROWS('Pass Sales'))", "€#,##0.00", "Sales", "Average amount of a sale."),
             meas("Avg revenue per day", "DIVIDE([Pass revenue], DISTINCTCOUNT('Pass Sales'[Date]))", EUR, "Sales",
                  "Average pass revenue per selling day: compares days with different weather fairly."),
         ],
         columns=[
             col("Date", "dateTime", "SALE_DATE", hidden=True, fmt=DATE_FMT),
             col("Customer id", "int64", "CUSTOMER_ID", hidden=True),
             col("Pass id", "int64", "PASS_ID", hidden=True),
             col("Promo id", "int64", "PROMO_ID", hidden=True),
             col("Channel", "string", "CHANNEL", desc="Sales channel: Web, Mobile app, Ticket office or Reseller."),
             col("Quantity", "int64", "QUANTITY", hidden=True),
             col("Amount", "decimal", "AMOUNT", hidden=True),
         ]),
    dict(name="Review Insights", schema="snowflake", entity="REVIEW_INSIGHTS",
         desc="The same reviews, scored by Snowflake Cortex AI in act 3: sentiment (AI_SENTIMENT) and main topic (AI_CLASSIFY). "
              "Snowflake Iceberg table STATION.PUBLIC.REVIEW_INSIGHTS, read in Direct Lake.",
         measures=[
             meas("Reviews scored by Cortex", "COUNTROWS('Review Insights')", "#,##0", "Cortex AI", "Number of reviews scored by Snowflake Cortex AI."),
             meas("Negative sentiment reviews", "CALCULATE([Reviews scored by Cortex], 'Review Insights'[Sentiment] = \"negative\")", "#,##0", "Cortex AI",
                  "Reviews whose overall sentiment is negative according to Cortex AI_SENTIMENT."),
             meas("Negative sentiment share", "DIVIDE([Negative sentiment reviews], [Reviews scored by Cortex])", "0%", "Cortex AI",
                  "Share of reviews with a negative sentiment according to Cortex AI_SENTIMENT."),
             meas("Top complaint",
                  "VAR t = TOPN(1, VALUES('Review Insights'[Topic]), [Negative sentiment reviews], DESC)\nRETURN CONCATENATEX(t, 'Review Insights'[Topic], \", \")",
                  None, "Cortex AI", "Topic with the most negative reviews, according to Cortex AI_CLASSIFY and AI_SENTIMENT."),
         ],
         columns=[
             col("Review id", "int64", "REVIEW_ID", hidden=True),
             col("Date", "dateTime", "REVIEW_DATE", hidden=True, fmt=DATE_FMT),
             col("Lift id", "int64", "LIFT_ID", hidden=True),
             col("Rating", "int64", "RATING", desc="Rating given by the customer, 1 to 5."),
             col("Review", "string", "REVIEW_TEXT", desc="Free text written by the customer."),
             col("Sentiment", "string", "SENTIMENT", desc="Overall sentiment from Snowflake Cortex AI_SENTIMENT: positive, negative, neutral or mixed."),
             col("Topic", "string", "TOPIC", desc="Main topic from Snowflake Cortex AI_CLASSIFY: waiting time, snow and grooming, "
                                                    "breakdowns and closures, staff and service, weather, price and value, comfort and views."),
         ]),
    dict(name="Reviews", schema="snowflake", entity="REVIEWS",
         desc="Customer reviews of the lifts. Snowflake Iceberg table (STATION.PUBLIC.REVIEWS); act 3 scores them with Cortex into Review Insights.",
         measures=[
             meas("Review count", "COUNTROWS(Reviews)", "#,##0", "Satisfaction", "Number of customer reviews."),
             meas("Avg rating", "AVERAGE(Reviews[Rating])", "0.0", "Satisfaction", "Average rating out of 5."),
             meas("Negative reviews", "CALCULATE([Review count], Reviews[Rating] <= 2)", "#,##0", "Satisfaction", "Reviews rated 1 or 2 out of 5."),
         ],
         columns=[
             col("Date", "dateTime", "REVIEW_DATE", hidden=True, fmt=DATE_FMT),
             col("Customer id", "int64", "CUSTOMER_ID", hidden=True),
             col("Lift id", "int64", "LIFT_ID", hidden=True),
             col("Rating", "int64", "RATING", hidden=True),
             col("Review text", "string", "REVIEW_TEXT", desc="Free text written by the customer."),
         ]),
    dict(name="Lifts", schema="dbo", entity="lifts",
         desc="Lift reference data of Val Poudreuse (Fabric).",
         columns=[
             col("Lift id", "int64", "lift_id", hidden=True),
             col("Lift", "string", "lift_name"),
             col("Lift type", "string", "lift_type"),
             col("Sector", "string", "sector"),
             col("Crowd level", "string", "crowd_level", desc="Usual crowd level: high, medium or low."),
             col("Base altitude", "int64", "base_altitude", fmt="#,##0 m"),
             col("Top altitude", "int64", "top_altitude", fmt="#,##0 m"),
             col("Vertical drop", "int64", "vertical_drop", fmt="#,##0 m"),
             col("Capacity per hour", "int64", "capacity_per_hour", fmt="#,##0", desc="Lift capacity in people per hour."),
         ]),
    dict(name="Customers", schema="snowflake", entity="CUSTOMERS",
         desc="Resort customers (Snowflake, STATION.PUBLIC.CUSTOMERS).",
         columns=[
             col("Customer id", "int64", "CUSTOMER_ID", hidden=True),
             col("Segment", "string", "SEGMENT"),
             col("Country", "string", "COUNTRY", category="Country"),
             col("Age band", "string", "AGE_BAND"),
             col("Loyalty member", "boolean", "LOYALTY_MEMBER", desc="True when the customer holds the loyalty card."),
         ]),
    dict(name="Ski Passes", schema="snowflake", entity="SKI_PASSES",
         desc="Ski pass catalog (Snowflake, STATION.PUBLIC.SKI_PASSES).",
         columns=[
             col("Pass id", "int64", "PASS_ID", hidden=True),
             col("Pass", "string", "PASS_NAME"),
             col("Category", "string", "CATEGORY"),
             col("Duration (days)", "int64", "DURATION_DAYS"),
             col("List price", "decimal", "LIST_PRICE", fmt="€#,##0.00"),
         ]),
    dict(name="Promotions", schema="snowflake", entity="PROMOTIONS",
         desc="Commercial promotions (Snowflake, STATION.PUBLIC.PROMOTIONS). Act 4 adds one live from Snowflake.",
         measures=[
             meas("Promotion count", "COUNTROWS(Promotions)", "#,##0", "Promotions", "Number of promotions."),
             meas("Active promotions", "CALCULATE(COUNTROWS(Promotions), Promotions[Status] = \"Active\") + 0", "#,##0", "Promotions",
                  "Promotions whose status is Active."),
             meas("Latest promotion",
                  "VAR latest = TOPN(1, ALL(Promotions), Promotions[Promo id], DESC)\nRETURN MAXX(latest, Promotions[Promotion] & \" · -\" & FORMAT(Promotions[Discount (%)], \"0\") & \"%\")",
                  None, "Promotions", "Name and discount of the most recent promotion, regardless of filters."),
         ],
         columns=[
             col("Promo id", "int64", "PROMO_ID", hidden=True),
             col("Code", "string", "PROMO_CODE"),
             col("Promotion", "string", "PROMO_NAME"),
             col("Discount (%)", "decimal", "DISCOUNT_PCT", fmt="0"),
             col("Lift id", "int64", "LIFT_ID", hidden=True),
             col("Start", "dateTime", "START_DATE", fmt=DATE_FMT),
             col("End", "dateTime", "END_DATE", fmt=DATE_FMT),
             col("Status", "string", "STATUS"),
         ]),
    dict(name="Calendar", schema="dbo", entity="calendar", category="Time",
         desc="Calendar of the 2025-26 and 2026-27 seasons (Fabric).",
         columns=[
             col("Date", "dateTime", "date", key=True, fmt=DATE_FMT),
             col("Year", "int64", "year", fmt="0"),
             col("Month num", "int64", "month_num", hidden=True),
             col("Month", "string", "month", sort_by="Month num"),
             col("Year month", "string", "year_month"),
             col("ISO week", "int64", "iso_week", fmt="0"),
             col("Weekday num", "int64", "weekday_num", hidden=True),
             col("Weekday", "string", "weekday", sort_by="Weekday num"),
             col("Weekend", "boolean", "is_weekend"),
             col("Season", "string", "season"),
             col("Period", "string", "period", desc="Christmas holidays, Winter holidays, Off-peak or Resort closed."),
         ]),
    dict(name="Weather", schema="dbo", entity="weather",
         desc="Daily weather and snow conditions (Fabric).",
         measures=[
             meas("Total fresh snow (cm)", "SUM(Weather[Fresh snow cm])", "#,##0", "Weather", "Total fresh snowfall, in centimeters."),
             meas("Avg snow depth (cm)", "AVERAGE(Weather[Snow depth cm])", "#,##0", "Weather", "Average snow depth at the top, in centimeters."),
         ],
         columns=[
             col("Date", "dateTime", "weather_date", hidden=True, fmt=DATE_FMT),
             col("Conditions", "string", "conditions", desc="Sunny, Cloudy, Snow or Storm."),
             col("Weather", "string", "conditions_label", desc="Conditions with an emoji, for fun visuals."),
             col("Fresh snow cm", "int64", "fresh_snow_cm", hidden=True),
             col("Snow depth cm", "int64", "snow_depth_cm", hidden=True),
             col("Min temp (°C)", "int64", "temp_min_c", fmt="0"),
             col("Max temp (°C)", "int64", "temp_max_c", fmt="0"),
             col("Wind (km/h)", "int64", "wind_kmh", fmt="0"),
             col("High lifts closed", "boolean", "high_lifts_closed"),
         ]),
]

RELATIONSHIPS = [
    ("Lift Scans", "Date", "Calendar", "Date"), ("Lift Scans", "Date", "Weather", "Date"),
    ("Lift Scans", "Lift id", "Lifts", "Lift id"), ("Lift Scans", "Customer id", "Customers", "Customer id"),
    ("Lift Scans", "Pass id", "Ski Passes", "Pass id"),
    ("Pass Sales", "Date", "Calendar", "Date"), ("Pass Sales", "Date", "Weather", "Date"),
    ("Pass Sales", "Customer id", "Customers", "Customer id"), ("Pass Sales", "Pass id", "Ski Passes", "Pass id"),
    ("Pass Sales", "Promo id", "Promotions", "Promo id"), ("Promotions", "Lift id", "Lifts", "Lift id"),
    ("Reviews", "Date", "Calendar", "Date"), ("Reviews", "Lift id", "Lifts", "Lift id"), ("Reviews", "Customer id", "Customers", "Customer id"),
    ("Review Insights", "Date", "Calendar", "Date"), ("Review Insights", "Lift id", "Lifts", "Lift id"),
]


def table_tmdl(t):
    lines = [f"/// {t['desc']}", f"table {q(t['name'])}"]
    if t.get("category"):
        lines.append(f"\tdataCategory: {t['category']}")
    for m in t.get("measures", []):
        lines.append("")
        lines.append(f"\t/// {m['desc']}")
        if "\n" in m["expr"]:
            body = "\n".join("\t\t\t" + l for l in m["expr"].split("\n"))
            lines.append(f"\tmeasure {q(m['name'])} = ```\n{body}\n\t\t\t```")
        else:
            lines.append(f"\tmeasure {q(m['name'])} = {m['expr']}")
        if m["fmt"]:
            lines.append(f"\t\tformatString: {m['fmt']}")
        if m["folder"]:
            lines.append(f"\t\tdisplayFolder: {m['folder']}")
    for c in t["columns"]:
        lines.append("")
        if c["desc"]:
            lines.append(f"\t/// {c['desc']}")
        lines.append(f"\tcolumn {q(c['name'])}")
        lines.append(f"\t\tdataType: {c['dtype']}")
        if c["key"]:
            lines.append("\t\tisKey")
        if c["hidden"]:
            lines.append("\t\tisHidden")
        if c["fmt"]:
            lines.append(f"\t\tformatString: {c['fmt']}")
        if c["category"]:
            lines.append(f"\t\tdataCategory: {c['category']}")
        lines.append(f"\t\tsummarizeBy: {c['summarize']}")
        lines.append(f"\t\tsourceColumn: {c['source']}")
        if c["sort_by"]:
            lines.append(f"\t\tsortByColumn: {q(c['sort_by'])}")
    lines += ["", f"\tpartition {q(t['name'])} = entity", "\t\tmode: directLake", "\t\tsource",
              f"\t\t\tentityName: {t['entity']}", f"\t\t\tschemaName: {t['schema']}", f"\t\t\texpressionSource: {EXPR}", ""]
    return "\n".join(lines)


def build(lakehouse_id):
    files = {
        "definition/database.tmdl": "database\n\tcompatibilityLevel: 1702\n\tcompatibilityMode: powerBI\n",
        "definition/model.tmdl": "model Model\n\tculture: en-US\n\tdefaultPowerBIDataSourceVersion: powerBI_V3\n\tdiscourageImplicitMeasures\n\tsourceQueryCulture: en-US\n\n"
                                 + "\n".join(f"ref table {q(t['name'])}" for t in TABLES) + "\n",
        "definition/expressions.tmdl": f"expression {EXPR} =\n\t\tlet\n\t\t    Source = AzureStorage.DataLake(\"https://onelake.dfs.fabric.microsoft.com/{WORKSPACE_ID}/{lakehouse_id}\", [HierarchicalNavigation=true])\n\t\tin\n\t\t    Source\n",
        "definition/relationships.tmdl": "\n".join(
            f"relationship '{f} {fc} to {t}'\n\tfromColumn: {q(f)}.{q(fc)}\n\ttoColumn: {q(t)}.{q(tc)}\n" for f, fc, t, tc in RELATIONSHIPS),
    }
    for t in TABLES:
        files[f"definition/tables/{t['name']}.tmdl"] = table_tmdl(t)
    return files


def write_local(files):
    root = os.path.dirname(OUT)
    if os.path.isdir(OUT):
        for dirpath, _, names in os.walk(OUT):
            for n in names:
                os.remove(os.path.join(dirpath, n))
    for path, content in files.items():
        full = os.path.join(root, *path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="\n") as f:
            f.write(redact(content))


PBISM = {"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json",
         "version": "4.2", "settings": {"qnaEnabled": True}}


def deploy(files):
    parts = [{"path": "definition.pbism", "payload": b64(PBISM), "payloadType": "InlineBase64"}]
    parts += [{"path": p, "payload": b64(c), "payloadType": "InlineBase64"} for p, c in files.items()]
    existing = [m for m in fabric("GET", f"/workspaces/{WORKSPACE_ID}/semanticModels", skill=SKILL)["value"] if m["displayName"] == MODEL_NAME]
    if existing:
        model_id = existing[0]["id"]
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/semanticModels/{model_id}/updateDefinition", {"definition": {"format": "TMDL", "parts": parts}}, skill=SKILL)
        fabric("PATCH", f"/workspaces/{WORKSPACE_ID}/items/{model_id}", {"description": DESCRIPTION}, skill=SKILL)
    else:
        fabric("POST", f"/workspaces/{WORKSPACE_ID}/semanticModels", {"displayName": MODEL_NAME, "description": DESCRIPTION, "definition": {"format": "TMDL", "parts": parts}}, skill=SKILL)
        model_id = next(m["id"] for m in fabric("GET", f"/workspaces/{WORKSPACE_ID}/semanticModels", skill=SKILL)["value"] if m["displayName"] == MODEL_NAME)
    save_secret("semantic_model_id", model_id)
    return model_id


def refresh(model_id):
    pbi = "https://api.powerbi.com/v1.0/myorg"
    h = {"Authorization": f"Bearer {token('https://analysis.windows.net/powerbi/api/.default')}", "Content-Type": "application/json"}
    r = requests.post(f"{pbi}/groups/{WORKSPACE_ID}/datasets/{model_id}/refreshes", headers=h, json={"type": "full"})
    print("refresh:", r.status_code, r.text[:300])
    for _ in range(40):
        time.sleep(10)
        hist = requests.get(f"{pbi}/groups/{WORKSPACE_ID}/datasets/{model_id}/refreshes?$top=1", headers=h).json()["value"][0]
        if hist["status"] != "Unknown":
            print("  status:", hist["status"], hist.get("serviceExceptionJson", "")[:600])
            return hist["status"]


if __name__ == "__main__":
    files = build(secrets()["lakehouse_id"])
    write_local(files)
    print("TMDL written to", os.path.normpath(os.path.dirname(OUT)))
    if "--deploy" in sys.argv:
        mid = deploy(files)
        print("model:", mid)
        for attempt in range(6):
            if refresh(mid) == "Completed":
                break
            time.sleep(60)
