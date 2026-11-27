# Operation Powder Day: Snowflake × Microsoft Fabric

A live demo built around a fictional ski resort, *Val Poudreuse*, where Snowflake and Microsoft Fabric share one copy of the data in OneLake.
Snowflake owns the commercial data (sales, customers, promotions, reviews). Fabric owns the operational data (lift gate scans, weather) and the reporting.

Two decks, built by script in the same style and with the same act names:

| File | What it is |
|---|---|
| [`Operation-Powder-Day-guide.pptx`](Operation-Powder-Day-guide.pptx) | Presenter guide, 13 slides with speaker notes: what to click, what to say, plan B |
| [`Operation-Powder-Day-loop.ppsx`](Operation-Powder-Day-loop.ppsx) | Booth loop, 7 slides that play on their own (`.pptx` version next to it for edits) |

## Architecture

![Architecture: who writes, who reads](docs/architecture.png)

```mermaid
flowchart LR
  subgraph SF["Snowflake (Azure Sweden Central)"]
    STATION["STATION database<br/>5 Iceberg tables"]
    VOL["External volume STATION_VOL"]
    FOPS["FABRIC_OPS<br/>catalog-linked database"]
    CI["Catalog integration ONELAKE_LH_STATION<br/>Iceberg REST, vended credentials"]
  end
  subgraph OL["OneLake (one Fabric workspace)"]
    ITEM["Item STATION<br/>Iceberg files + virtual Delta log"]
    LH["Lakehouse LH_STATION<br/>Delta tables + virtual Iceberg metadata"]
    SC["Schema shortcut snowflake"]
  end
  subgraph FB["Microsoft Fabric (F4, Sweden Central)"]
    SQL["SQL analytics endpoint"]
    NB["Notebook NB_Resort_Operations"]
    SM["Semantic model Val Poudreuse<br/>Direct Lake"]
    RPT["Report Powder Day Control Room"]
  end
  STATION -- "Act 1: writes Iceberg" --> VOL --> ITEM
  ITEM -- "Act 1: reads as Delta" --> SQL
  NB -- "Act 2: writes Delta" --> LH
  LH -- "Act 2: reads as Iceberg" --> CI --> FOPS
  LH --- SC
  SC -. "points to" .-> ITEM
  LH -- "Act 4: Direct Lake" --> SM --> RPT

  classDef snow fill:#E4F5FC,stroke:#29B5E8,stroke-width:2px,color:#11567F
  classDef lake fill:#E1F0F6,stroke:#1A7297,stroke-width:2px,color:#0F4C66
  classDef fabric fill:#E2F4EE,stroke:#117865,stroke-width:2px,color:#0B5A4B
  classDef pbi fill:#FFF3CC,stroke:#C99A00,stroke-width:2px,color:#7A5600
  class STATION,VOL,FOPS,CI snow
  class ITEM,LH,SC lake
  class SQL,NB fabric
  class SM,RPT pbi
  style SF fill:#F5FBFE,stroke:#29B5E8,stroke-width:3px,color:#11567F
  style OL fill:#F3F9FB,stroke:#1A7297,stroke-width:3px,color:#0F4C66
  style FB fill:#F3FAF7,stroke:#117865,stroke-width:3px,color:#0B5A4B
  linkStyle 0,1,2 stroke:#11567F,stroke-width:2.5px
  linkStyle 3,4,5 stroke:#117865,stroke-width:2.5px
  linkStyle 6,7 stroke:#1A7297,stroke-width:2px
  linkStyle 8,9 stroke:#C99A00,stroke-width:2.5px
```

Colors follow the deck: Snowflake blue, OneLake teal, Fabric green, Power BI gold. Arrows take the color of the engine that writes in that act.

- **Act 1**: Snowflake writes Iceberg tables through the external volume `STATION_VOL`; the files land in the Fabric item `STATION`. OneLake serves a virtual Delta log, so Fabric reads the same files.
- **Act 2**: Spark writes Delta tables in `LH_STATION`. OneLake publishes virtual Iceberg metadata, and Snowflake reads the tables through the OneLake Iceberg REST catalog (catalog-linked database `FABRIC_OPS`, storage credentials vended by OneLake).
- **Act 4**: the Direct Lake model reads `LH_STATION`, including the schema shortcut `snowflake` to the Snowflake tables, so a row inserted in Snowflake shows up in Power BI.
- **Identities (Entra ID)**: the Snowflake multitenant app writes to OneLake (Contributor on the workspace); the app `Poudreuse-Snowflake-OneLake-IRC` reads the Iceberg REST catalog (client secret); the Fabric connection `Snowflake-Poudreuse` uses the Snowflake service user `SVC_FABRIC_ICEBERG_METADATA`.

## What is deployed

| Where | Object | Role in the demo |
|---|---|---|
| Snowflake account (Standard edition, Azure Sweden Central) | Database `STATION`: Iceberg tables `SKI_PASSES`, `PROMOTIONS`, `CUSTOMERS`, `PASS_SALES`, `REVIEWS` | Act 1: written by Snowflake, **stored in OneLake** (external volume `STATION_VOL`) |
| Snowflake | Database `FABRIC_OPS` (catalog-linked database, catalog integration `ONELAKE_LH_STATION`) | Act 2: reads the Fabric Delta tables as Iceberg, with no copy |
| Fabric workspace on an F4 capacity (Sweden Central) | Item `STATION` (type *Snowflake database*) | Act 1: the Snowflake tables seen in Fabric (SQL analytics endpoint) |
| Fabric | Lakehouse `LH_STATION`: schema `dbo` (`lifts`, `lift_scans`, `weather`, `calendar`) + schema shortcut `snowflake` → Snowflake tables | Acts 2 and 4 |
| Fabric | Notebook `NB_Resort_Operations` | Act 2: writes the operational data; "Live lift scans" cell |
| Fabric | Semantic model `Val Poudreuse` (Direct Lake) + report `Val Poudreuse - Powder Day Control Room` | Act 4 |
| Fabric | Task flow `⛷️ Operation Powder Day` (top of the workspace list view): 7 tasks, one per step of the demo, with the items assigned | Demo map, good opener |
| Entra ID | App `Poudreuse-Snowflake-OneLake-IRC` (secret valid 1 year); service principal of the Snowflake multitenant app | Snowflake ↔ OneLake authentication |

Nothing environment specific is stored in this repo. The scripts read the tenant, workspace and account names from `%USERPROFILE%\.poudreuse\config.json` (copy [`config.example.json`](config.example.json) there and fill it in). The ids they create and the secrets go to `%USERPROFILE%\.poudreuse\secrets.json`, and the Snowflake RSA key stays in `%USERPROFILE%\.snowflake\keys\poudreuse_rsa_key.p8`. Files the scripts write into the repo (SQL, TMDL, PBIR) get `<PLACEHOLDERS>` instead of real ids.

## Where to click

### Snowflake (Snowsight, <https://app.snowflake.com>, role `ACCOUNTADMIN`)

| To see | Click |
|---|---|
| The Snowflake tables written to OneLake | **Catalog » Database Explorer** » `STATION` » `PUBLIC` » **Iceberg Tables** » `PASS_SALES` (tabs *Columns*, *Data Preview*) |
| The OneLake storage location | **Catalog » External data** » tab **External volumes** » `STATION_VOL` |
| The Fabric tables read by Snowflake | **Catalog » Database Explorer** » `FABRIC_OPS` » `dbo` » `lift_scans`, `lifts`, `weather`, `calendar` |
| The link to the OneLake catalog | **Catalog » External data** » tab **Catalog integrations** » `ONELAKE_LH_STATION` |
| Where to run the demo SQL | **Projects » Workspaces** » **+ Add new** » **SQL File**, then paste a file from `sql\` and press **Ctrl+Enter** (one statement) or **Ctrl+Shift+Enter** (all) |
| What just ran | **Monitoring » Query History** |

### Fabric (<https://app.fabric.microsoft.com>, an account with the Admin role on the demo workspace)

| To see | Click |
|---|---|
| The demo map (task flow) | Demo workspace in **List view**: the task flow sits above the items. Click a task (for example *❄️ Act 1 · Snowflake writes Iceberg*) to filter the list to its items |
| The Snowflake tables inside Fabric | Demo workspace » item **STATION** (Snowflake database icon) » schema `PUBLIC` » a table for a data preview |
| T-SQL on the Snowflake tables | In item **STATION**, switch to **SQL analytics endpoint** (top right) » **New SQL query** » `SELECT TOP 10 * FROM [PUBLIC].[PASS_SALES];` |
| The Fabric tables and the shortcut | Lakehouse **LH_STATION** » **Tables** » `dbo` (Fabric tables) and `snowflake` (shortcut icon, Snowflake tables) |
| Delta + Iceberg metadata side by side | Lakehouse **LH_STATION** » `dbo` » `lift_scans` » **…** » **View files**: `_delta_log` (Delta) and `metadata` (virtual Iceberg) |
| The live cell of act 2 | Notebook **NB_Resort_Operations** » cell "Live lift scans" » **Run cell** |
| The act 4 report | Report **Val Poudreuse - Powder Day Control Room** |
| The Snowflake connection | **Settings** (gear icon) » **Manage connections and gateways** » `Snowflake-Poudreuse` |

## Demo flow (about 9 min)

**15 min before**: open Snowsight with SQL files `sql\10_demo_act1.sql`, `sql\20_demo_act2.sql` and `sql\40_demo_act4.sql`, the Fabric workspace, the item `STATION`, the report, and the notebook `NB_Resort_Operations` with its Spark session already started (run the first three cells).

1. **Act 1: Snowflake writes, Fabric reads (2 min)**
   In Snowsight, run `10_demo_act1.sql`: the tables are Iceberg tables and the external volume points to OneLake.
   In Fabric, open item `STATION`, preview `PASS_SALES`, then run a query on its SQL analytics endpoint.
   Message: *Snowflake writes, the data lives in OneLake, Fabric reads it with no copy and no pipeline.*
2. **Act 2: Fabric writes, Snowflake reads (3 min)**
   In the notebook, run the "Live lift scans" cell (500 scans timestamped now).
   In Snowsight, run query 5 of `20_demo_act2.sql`: today's scans show up as soon as the cell ends (measured: under 5 s). Then query 3 (Fabric scans × Snowflake customers) and query 4 (Fabric weather × Snowflake sales: powder days sell the most, storms halve revenue).
   Message: *OneLake exposes Delta tables as Iceberg; Snowflake queries them like its own tables.*
3. **Act 3: AI on both sides**: coming next (requires Cortex AI on the Snowflake account, i.e. a credit card on the trial). The `REVIEWS` table is ready.
4. **Act 4: a promo goes live in Power BI (2 min)**
   With the report open, run `40_demo_act4.sql` in Snowsight (promotion "Powder happy hour -20%" + 300 sales).
   Back to the report: the "Latest promotion" card, the promotions table and the promo revenue update with no pipeline and no dataset refresh (measured: 15 to 70 s; click **Refresh** in the report if the page has not moved after 90 s).
   Message: *No copy: Power BI reads the Snowflake Iceberg table directly.*

**After each run**: `sql\99_reset_demo.sql` (removes the act 4 promotion).

## Booth loop

`Operation-Powder-Day-loop.ppsx` opens straight into the slideshow: double-click it on the booth laptop, then press **Esc** to stop. It runs in kiosk mode (clicks are ignored, it loops until stopped), and each slide waits 7 to 10 s after its animations, so one loop lasts a bit over a minute. On a TV without PowerPoint, play `Operation-Powder-Day-loop.mp4` on repeat instead (made by `python loop_kiosk.py --video`).

The seven slides: the hook, the two teams, act 1, act 2, act 4 with before and after screenshots of the real report, the measured numbers, and an invitation to the live demo with a QR code to [Use Snowflake with Iceberg tables in OneLake](https://learn.microsoft.com/fabric/onelake/onelake-iceberg-snowflake) on Microsoft Learn.

Photos (all CC0, by DimiTalen on Wikimedia Commons; the captions on the slides say which resort each one really shows):

| Slide | Photo |
|---|---|
| 1 | [Val Thorens and Vallon du Lou from Pointe de la Masse](https://commons.wikimedia.org/wiki/File:Val_Thorens_and_Vallon_du_Lou_from_Pointe_de_la_Masse.jpg) |
| 4 | [Chariande 2 and Chariande Express chairlifts, Samoëns](https://commons.wikimedia.org/wiki/File:Chariande_2_and_Chariande_Express_chairlifts,_Samo%C3%ABns.jpg) |
| 6 | [Looking down the Mandarines slope, Megève, 2025](https://commons.wikimedia.org/wiki/File:Looking_down_the_Mandarines_slope,_Meg%C3%A8ve,_2025.jpg) |
| 7 | [Roc du Grand Renard and Aiguille Grive, Les Arcs, 2018](https://commons.wikimedia.org/wiki/File:Roc_du_Grand_Renard_and_Aiguille_Grive,_with_TSF_Charmettoger_and_ski_slopes_in_the_foreground,_Les_Arcs,_2018.jpg) |

## Rehearse and check

```powershell
cd scripts
python test_live_act2.py   # measures Fabric -> Snowflake
python test_live_act4.py   # measures Snowflake -> Power BI, then resets
```

## Rebuild the data

```powershell
cd scripts
python deploy_notebook.py --run init     # Fabric data (2025-26 season)
python link_fabric_catalog.py            # Snowflake -> FABRIC_OPS (catalog-linked database)
python gen_snowflake_sql.py --run        # Snowflake data (sales follow the Fabric weather)
python deploy_semantic_model.py --deploy # Direct Lake model
node ..\report\images\make_images.js     # report header illustration (NODE_PATH = global node_modules with sharp)
python deploy_report.py --deploy         # report
python deploy_taskflow.py                # task flow with the items assigned (see below)
python export_report_preview.py          # report\preview.pdf + preview.png
```

Both decks are generated, then checked by PowerPoint itself (text overflow, overlaps, strokes through text, margins, contrast). They share `deck/notes_kit.js` (style, real font metrics, act names):

```powershell
cd deck
npm install                              # roughjs, opentype.js (pptxgenjs, sharp, react-icons from NODE_PATH)
node build_guide.js                      # Operation-Powder-Day-guide.pptx
python qa_deck.py --arch                 # renders deck\render\guide\slide-NN.png and docs\architecture.png
node build_loop.js                       # Operation-Powder-Day-loop.pptx + deck\render\loop\motion.json
python qa_deck.py ..\Operation-Powder-Day-loop.pptx --render render\loop
python loop_kiosk.py [--video]           # animations, timings, kiosk mode, .ppsx (and an MP4 with --video)
```

The two report screenshots on the loop's act 4 slide come from `python export_report_preview.py ..\deck\booth\act4-before` and, after `python test_live_act4.py --keep`, `...\act4-after` (then run `sql\99_reset_demo.sql`).

Task flows have no public REST API yet: `deploy_taskflow.py` calls the internal endpoint used by the Fabric portal, so it may break when the portal changes. The same flow, without the item assignments, is saved in [`taskflow/operation-powder-day.taskflow.json`](taskflow/operation-powder-day.taskflow.json): in an empty task flow canvas, choose **Import a task flow**, then assign the items by hand (task » **Assign item**).

One-time setup already done (see the [Microsoft documentation](https://learn.microsoft.com/fabric/onelake/snowflake/create-snowflake-database-item)): role `R_ICEBERG_METADATA` and user `SVC_FABRIC_ICEBERG_METADATA`, Fabric connection `Snowflake-Poudreuse`, Snowflake database item `STATION`, external volume `STATION_VOL`, consent of the Snowflake multitenant app (Contributor on the workspace and user of the connection), schema shortcut `snowflake` in `LH_STATION`.

## Costs

- Fabric F4 capacity in Sweden Central: about €0.68 per hour. Pause it between rehearsals (Azure portal). There is no mirroring in this demo, so no re-seeding after a restart.
- Snowflake: trial account ($400, 30 days from 2026-11-27). Add a credit card for act 3 (Cortex) and to avoid suspension after 2026-12-27. With a card on file, usage keeps drawing on the free credits first; the card is charged only once they run out or the trial ends.
- Spending cap: [`sql/00_cost_cap.sql`](sql/00_cost_cap.sql) puts an account-level resource monitor of 185 credits (about $450 in total at $2.40 per credit, Standard edition in Sweden Central). It emails at 50, 75 and 90 %, then suspends every warehouse at 100 %, which also stops Cortex calls since they need a running warehouse. The quota never resets.
