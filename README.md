<p align="center">
  <img src="docs/banner.jpg" alt="Operation Powder Day: Snowflake and Microsoft Fabric share one copy of the data in OneLake" width="100%">
</p>

# Operation Powder Day: Snowflake × Microsoft Fabric

A live demo set in *Val Poudreuse*, a ski resort that does not exist. Snowflake runs the business side (pass sales, customers, promotions, reviews) and Microsoft Fabric runs the mountain (lift gate scans, weather) and the reporting. Both work on one copy of the data in OneLake, and nothing gets copied from one platform to the other. The resort is made up; the accounts, the tables and the numbers on this page are real.

The whole demo, run end to end in Snowsight and Fabric (5 minutes, with the waits sped up):

https://github.com/user-attachments/assets/e70a79cc-189e-4c96-a83b-7be21f08f97f

## Four acts, about ten minutes

| Act | What the audience sees | Measured on this setup |
|---|---|---|
| 1. Snowflake writes, Fabric reads | Snowflake-managed Iceberg tables keep their files in OneLake. Fabric previews them and queries them with T-SQL. | 157,291 pass sales and €33M of revenue, the same rows on both sides |
| 2. Fabric writes, Snowflake reads | A Spark cell writes 500 lift scans. Snowflake reads them as Iceberg and joins them with its own customers. | under 5 s from the Spark write to the Snowflake query |
| 3. AI on both sides | Cortex AI scores 400 skier reviews inside Snowflake. The Fabric data agent then answers questions that mix those scores with Fabric wait times. | 400 reviews scored in about 16 s, about 25 s per agent answer |
| 4. A promo goes live in Power BI | A promotion inserted in Snowflake appears in the Direct Lake report, and nobody clicks refresh. | 15 to 70 s, 23 s on the last run |

## What it looks like

The report *Val Poudreuse - Powder Day Control Room* reads the Snowflake and Fabric tables from OneLake in Direct Lake mode. Act 4 happens on the first page, act 3 on the second.

![Report page 1, Powder Day Control Room: pass revenue and promotions from Snowflake, lift scans and wait times from Fabric](docs/report-control-room.png)

![Report page 2, What skiers say: reviews scored by Snowflake Cortex AI next to the wait times computed in Fabric](docs/report-what-skiers-say.png)

Two decks and a short pitch go with the demo. A script generates both decks in the same "Fabric Notes" style, with the same act names.

| File | What it is |
|---|---|
| [`pitch/Operation-Powder-Day-guide.pptx`](pitch/Operation-Powder-Day-guide.pptx) | Presenter guide, 14 slides with speaker notes: what to click, what to say, what to expect, plan B |
| [`pitch/Operation-Powder-Day-loop.ppsx`](pitch/Operation-Powder-Day-loop.ppsx) | Booth loop, 7 slides that play on their own. The `.pptx` next to it is for edits and the `.mp4` is for a TV |
| [`pitch/Operation-Powder-Day-pitch-en.md`](pitch/Operation-Powder-Day-pitch-en.md) | Mini pitch: the story in 30 seconds and a hook for each act. Also [in French](pitch/Operation-Powder-Day-pitch-fr.md) |
| [`pitch/Operation-Powder-Day-pitch-en.pdf`](pitch/Operation-Powder-Day-pitch-en.pdf) | The same mini pitch as a 4-page PDF to share, with the act images and the links. Also [in French](pitch/Operation-Powder-Day-pitch-fr.pdf) |

<table>
  <tr>
    <td><img src="docs/guide-slides.jpg" alt="Four slides of the presenter guide: title, run of show, act 3, cheat sheet"></td>
    <td><img src="docs/loop-slides.jpg" alt="Four slides of the booth loop: hook, act 2, act 3, act 4"></td>
  </tr>
  <tr>
    <td align="center">Presenter guide</td>
    <td align="center">Booth loop</td>
  </tr>
</table>

## Architecture

![Architecture: who writes, who reads](docs/architecture.png)

```mermaid
flowchart LR
  CORTEX["Snowflake Cortex AI<br/>AI_SENTIMENT, AI_CLASSIFY"]
  STATION["Snowflake: STATION database<br/>6 Iceberg tables<br/>external volume STATION_VOL"]
  FOPS["Snowflake: FABRIC_OPS<br/>catalog-linked database<br/>OneLake Iceberg REST catalog"]
  ITEM["OneLake: item STATION<br/>Iceberg files + virtual Delta log"]
  LH["OneLake: lakehouse LH_STATION<br/>Delta tables + virtual Iceberg metadata"]
  SQL["Fabric: SQL analytics endpoint"]
  NB["Fabric: notebook<br/>NB_Resort_Operations"]
  SM["Fabric: semantic model<br/>Val Poudreuse, Direct Lake"]
  RPT["Power BI report<br/>Powder Day Control Room"]
  AGENT["Fabric data agent<br/>Val Poudreuse data agent"]
  CORTEX -- "Act 3: writes scores" --> STATION
  STATION -- "Act 1: writes Iceberg" --> ITEM
  ITEM -- "Act 1: reads as Delta" --> SQL
  NB -- "Act 2: writes Delta" --> LH
  LH -- "Act 2: reads as Iceberg" --> FOPS
  LH -. "shortcut" .-> ITEM
  LH -- "Act 4: Direct Lake" --> SM
  SM --> RPT
  SM -- "Act 3: answers" --> AGENT

  classDef snow fill:#E4F5FC,stroke:#29B5E8,stroke-width:2px,color:#11567F
  classDef lake fill:#E1F0F6,stroke:#1A7297,stroke-width:2px,color:#0F4C66
  classDef fabric fill:#E2F4EE,stroke:#117865,stroke-width:2px,color:#0B5A4B
  classDef pbi fill:#FFF3CC,stroke:#C99A00,stroke-width:2px,color:#7A5600
  classDef ai fill:#EEE7F8,stroke:#7254A3,stroke-width:2px,color:#553C80
  class STATION,FOPS snow
  class ITEM,LH lake
  class SQL,NB fabric
  class SM,RPT pbi
  class CORTEX,AGENT ai
  linkStyle 1,2 stroke:#11567F,stroke-width:2.5px
  linkStyle 3,4 stroke:#117865,stroke-width:2.5px
  linkStyle 5 stroke:#1A7297,stroke-width:2px
  linkStyle 6,7 stroke:#C99A00,stroke-width:2.5px
  linkStyle 0,8 stroke:#7254A3,stroke-width:2.5px
```

The colors follow the decks: Snowflake blue, OneLake teal, Fabric green, Power BI gold and purple for AI. Each arrow takes the color of the engine that writes in that act, and purple for act 3.

In act 1, Snowflake writes Iceberg tables through the external volume `STATION_VOL`, and the files land in the Fabric item `STATION`. OneLake serves a virtual Delta log over them, so Fabric reads the same files. Act 2 goes the other way: Spark writes Delta tables in `LH_STATION`, OneLake publishes virtual Iceberg metadata, and Snowflake reads the tables through the OneLake Iceberg REST catalog (catalog-linked database `FABRIC_OPS`, with storage credentials vended by OneLake).

Act 3 adds one table. Cortex AI reads `REVIEWS` and writes a sentiment and a topic for each review into `REVIEW_INSIGHTS`, a Snowflake-managed Iceberg table like the other five. Fabric picks it up through the schema shortcut, and the data agent answers from the semantic model. In act 4 the Direct Lake model reads `LH_STATION`, shortcut included, which is how a row inserted in Snowflake reaches Power BI.

Three Entra ID identities hold it together. The Snowflake multitenant app writes to OneLake (Contributor on the workspace). The app `Poudreuse-Snowflake-OneLake-IRC` reads the Iceberg REST catalog with a client secret. The Fabric connection `Snowflake-Poudreuse` signs in as the Snowflake service user `SVC_FABRIC_ICEBERG_METADATA`.

## How each platform reads the other's tables

Two Fabric items do the work, one per direction. In both, OneLake keeps the files the writer produced and adds the metadata of the other table format next to them. No data is copied.

| Item | Written by | Native format | View added by OneLake | Read by |
|---|---|---|---|---|
| `STATION` (Snowflake database item) | Snowflake | Iceberg | Delta | Fabric: SQL analytics endpoint, Spark, Power BI |
| `LH_STATION` (lakehouse) | Fabric Spark | Delta | Iceberg | Snowflake, through `FABRIC_OPS` |

The Snowflake database item is a OneLake location that only Snowflake writes to. The external volume `STATION_VOL` points at it, so Snowflake stores the Parquet files and the Iceberg metadata of its tables there, and OneLake adds a virtual Delta log that the Fabric engines read. Fabric keeps its list of tables in sync through the Snowflake connection, with a `SHOW ICEBERG TABLES` every 5 minutes (a metadata command that does not wake the warehouse). Snowflake stays the owner of the catalog (`CATALOG = 'SNOWFLAKE'`) and Fabric never writes into the item. It looks like a mirrored database, except that nothing is mirrored: the files Fabric reads are the ones Snowflake wrote.

The lakehouse covers the other direction. Spark writes Delta tables, OneLake publishes Iceberg metadata for them, and Snowflake reads them through the OneLake Iceberg REST catalog as the catalog-linked database `FABRIC_OPS`. There, Fabric owns the tables and Snowflake only reads them.

### Check it from Snowflake

One query lists the Iceberg tables of both Snowflake databases, with who writes them, their source format and where their files sit in OneLake. `->>` is the Snowflake flow operator: it runs `SHOW ICEBERG TABLES`, then the `SELECT` on its result (`$1`).

```sql
-- STATION vs FABRIC_OPS: who writes each Iceberg table, in which format, and where its files sit in OneLake
SHOW ICEBERG TABLES IN ACCOUNT
->> SELECT
      "database_name"                                                   AS snowflake_db,
      "schema_name" || '.' || "name"                                    AS table_name,
      "iceberg_table_type"                                              AS iceberg_type,
      IFF("catalog_name" = 'SNOWFLAKE', 'Snowflake', 'Fabric (Spark)')  AS writer,
      IFF("catalog_name" = 'SNOWFLAKE', 'ICEBERG',
          TRY_PARSE_JSON(TRY_PARSE_JSON(TRY_PARSE_JSON("auto_refresh_status"):currentSnapshotSummary::STRING)
                         :XTABLE_METADATA::STRING):sourceTableFormat::STRING) AS source_format,
      "catalog_name"                                                    AS iceberg_catalog,
      COALESCE(NULLIF("external_volume_name", '<invalid>'), 'none, OneLake vends the credentials') AS external_volume,
      IFF("catalog_name" = 'SNOWFLAKE', 'SnowflakeVolume/' || "base_location",
          REGEXP_SUBSTR(TRY_PARSE_JSON("auto_refresh_status"):currentMetadataFile::STRING, '/Tables/.*')) AS path_in_onelake
    FROM $1
    WHERE "database_name" IN ('STATION', 'FABRIC_OPS')
    ORDER BY snowflake_db DESC, table_name;
```

Result on 30 November 2026:

| snowflake_db | table_name | iceberg_type | writer | source_format | iceberg_catalog | external_volume | path_in_onelake |
|---|---|---|---|---|---|---|---|
| STATION | PUBLIC.CUSTOMERS | MANAGED | Snowflake | ICEBERG | SNOWFLAKE | STATION_VOL | `SnowflakeVolume/STATION/PUBLIC/CUSTOMERS.<suffix>/` |
| STATION | PUBLIC.PASS_SALES | MANAGED | Snowflake | ICEBERG | SNOWFLAKE | STATION_VOL | `SnowflakeVolume/STATION/PUBLIC/PASS_SALES.<suffix>/` |
| STATION | PUBLIC.PROMOTIONS | MANAGED | Snowflake | ICEBERG | SNOWFLAKE | STATION_VOL | `SnowflakeVolume/STATION/PUBLIC/PROMOTIONS.<suffix>/` |
| STATION | PUBLIC.REVIEWS | MANAGED | Snowflake | ICEBERG | SNOWFLAKE | STATION_VOL | `SnowflakeVolume/STATION/PUBLIC/REVIEWS.<suffix>/` |
| STATION | PUBLIC.REVIEW_INSIGHTS | MANAGED | Snowflake | ICEBERG | SNOWFLAKE | STATION_VOL | `SnowflakeVolume/STATION/PUBLIC/REVIEW_INSIGHTS.<suffix>/` |
| STATION | PUBLIC.SKI_PASSES | MANAGED | Snowflake | ICEBERG | SNOWFLAKE | STATION_VOL | `SnowflakeVolume/STATION/PUBLIC/SKI_PASSES.<suffix>/` |
| FABRIC_OPS | dbo.calendar | UNMANAGED | Fabric (Spark) | DELTA | ONELAKE_LH_STATION | none, OneLake vends the credentials | `/Tables/dbo/calendar/metadata/v4.metadata.json` |
| FABRIC_OPS | dbo.lift_scans | UNMANAGED | Fabric (Spark) | DELTA | ONELAKE_LH_STATION | none, OneLake vends the credentials | `/Tables/dbo/lift_scans/metadata/v6.metadata.json` |
| FABRIC_OPS | dbo.lifts | UNMANAGED | Fabric (Spark) | DELTA | ONELAKE_LH_STATION | none, OneLake vends the credentials | `/Tables/dbo/lifts/metadata/v4.metadata.json` |
| FABRIC_OPS | dbo.weather | UNMANAGED | Fabric (Spark) | DELTA | ONELAKE_LH_STATION | none, OneLake vends the credentials | `/Tables/dbo/weather/metadata/v4.metadata.json` |

How to read it:

- `MANAGED` means Snowflake owns the table and its Iceberg catalog (`SNOWFLAKE`). `UNMANAGED` means another catalog owns it, here the OneLake one, reached through the catalog integration `ONELAKE_LH_STATION`.
- `source_format` comes from the Iceberg metadata itself: in each snapshot of a `FABRIC_OPS` table, OneLake records under `XTABLE_METADATA` that it converted the snapshot from a Delta table (`sourceTableFormat = DELTA`).
- `STATION` writes through the external volume `STATION_VOL`, which points at the Snowflake database item. `FABRIC_OPS` has no external volume: with `ACCESS_DELEGATION_MODE = VENDED_CREDENTIALS`, OneLake hands Snowflake short-lived storage credentials along with each table.
- The `STATION` paths are relative to the `SnowflakeVolume` folder of the item. Snowflake adds a random suffix to each table folder, replaced here by `<suffix>`. The `FABRIC_OPS` paths point to the current Iceberg metadata file, next to the Delta table in the `Tables/dbo` folder of the lakehouse. Its version number goes up each time Spark writes to the table.
- `SHOW` alone runs without a warehouse, but the `SELECT` on top of it needs one: `COMPUTE_WH` resumes, then suspends again 60 seconds later.

## What act 3 returns

Query 3 of [`sql/30_demo_act3.sql`](sql/30_demo_act3.sql) counts what skiers complain about, with the topic from `AI_CLASSIFY` and the sentiment from `AI_SENTIMENT`:

| Topic (Cortex) | Reviews | Negative |
|---|---:|---:|
| waiting time | 141 | 40 |
| snow and grooming | 103 | 8 |
| comfort and views | 49 | 0 |
| breakdowns and closures | 44 | 44 |
| staff and service | 31 | 0 |
| weather | 27 | 0 |
| price and value | 5 | 0 |

Query 4 joins those scores with the wait times that Fabric computes from the lift scans. Three lifts stand out. The other seven wait 3 to 8 minutes on average and get 8 to 24% negative reviews.

| Lift | Avg wait in min (Fabric) | Negative reviews (Cortex) | Avg rating |
|---|---:|---:|---:|
| Panorama Gondola | 13.5 | 49% | 2.8 |
| Glacier Gondola | 14.3 | 48% | 2.8 |
| Marmots Chairlift | 13.6 | 27% | 3.1 |

The Fabric data agent gets to the same three lifts from the semantic model. Asked *Which lifts have long waits and bad reviews?*, it answered in 24 s (formatting trimmed):

> Lifts with both long waits and relatively bad reviews:
> - Glacier Gondola: avg wait 14.3 min, avg rating 2.80, negative sentiment share 47.7%
> - Panorama Gondola: avg wait 13.5 min, avg rating 2.83, negative sentiment share 48.6%
> - Marmots Chairlift: avg wait 13.6 min, avg rating 3.12, negative sentiment share 27.3%
>
> These three stand out as having the highest waits and the weakest guest sentiment.

## What is deployed

| Where | Object | Role in the demo |
|---|---|---|
| Snowflake account (Standard edition, Azure Sweden Central) | Database `STATION`: Iceberg tables `SKI_PASSES`, `PROMOTIONS`, `CUSTOMERS`, `PASS_SALES`, `REVIEWS`, and `REVIEW_INSIGHTS` written by Cortex AI | Acts 1 and 3: written by Snowflake, stored in OneLake (external volume `STATION_VOL`) |
| Snowflake | Database `FABRIC_OPS` (catalog-linked database, catalog integration `ONELAKE_LH_STATION`) | Acts 2 and 3: reads the Fabric Delta tables as Iceberg, with no copy |
| Snowflake | Resource monitor `POWDER_DAY_CAP` | Spending cap (see [Costs](#costs)) |
| Fabric workspace on an F4 capacity (Sweden Central) | Item `STATION` (type *Snowflake database*) | Act 1: the Snowflake tables seen in Fabric (SQL analytics endpoint) |
| Fabric | Lakehouse `LH_STATION`: schema `dbo` (`lifts`, `lift_scans`, `weather`, `calendar`) + schema shortcut `snowflake` → Snowflake tables | Acts 2, 3 and 4 |
| Fabric | Notebook `NB_Resort_Operations` | Act 2: writes the operational data; "Live lift scans" cell |
| Fabric | Semantic model `Val Poudreuse` (Direct Lake) + report `Val Poudreuse - Powder Day Control Room` (2 pages) | Acts 3 and 4 |
| Fabric | Data agent `Val Poudreuse data agent` (published, reads the semantic model) | Act 3: answers questions in plain English |
| Fabric | Task flow `⛷️ Operation Powder Day` (top of the workspace list view): 7 tasks, one per step of the demo, with the items assigned | Demo map, a good opener |
| Entra ID | App `Poudreuse-Snowflake-OneLake-IRC` (secret valid 1 year); service principal of the Snowflake multitenant app | Snowflake ↔ OneLake authentication |

Nothing environment specific is stored in this repo. The scripts read the tenant, workspace and account names from `%USERPROFILE%\.poudreuse\config.json` (copy [`config.example.json`](config.example.json) there and fill it in). The ids they create and the secrets go to `%USERPROFILE%\.poudreuse\secrets.json`, and the Snowflake RSA key stays in `%USERPROFILE%\.snowflake\keys\poudreuse_rsa_key.p8`. Files the scripts write into the repo (SQL, TMDL, PBIR) get `<PLACEHOLDERS>` instead of real ids.

## Where to click

### Snowflake (Snowsight, <https://app.snowflake.com>, role `ACCOUNTADMIN`)

| To see | Click |
|---|---|
| The Snowflake tables written to OneLake | **Catalog » Database Explorer** » `STATION` » `PUBLIC` » **Iceberg Tables** » `PASS_SALES` (tabs *Columns*, *Data Preview*) |
| The Cortex scores (act 3) | Same path » `REVIEW_INSIGHTS`: one row per review with its `SENTIMENT` and `TOPIC` |
| The OneLake storage location | **Catalog » External data** » tab **External volumes** » `STATION_VOL` |
| The Fabric tables read by Snowflake | **Catalog » Database Explorer** » `FABRIC_OPS` » `dbo` » `lift_scans`, `lifts`, `weather`, `calendar` |
| The link to the OneLake catalog | **Catalog » External data** » tab **Catalog integrations** » `ONELAKE_LH_STATION` |
| Where to run the demo SQL | **Projects » Workspaces** » **+ Add new** » **SQL File**, then paste a file from `sql\` and press **Ctrl+Enter** (one statement) or **Ctrl+Shift+Enter** (all) |
| What just ran | **Monitoring » Query History** |
| The spending cap | **Admin » Cost Management** » tab **Resource Monitors** » `POWDER_DAY_CAP` |

### Fabric (<https://app.fabric.microsoft.com>, an account with the Admin role on the demo workspace)

| To see | Click |
|---|---|
| The demo map (task flow) | Demo workspace in **List view**: the task flow sits above the items. Click a task (for example *❄️ Act 1 · Snowflake writes Iceberg*) to filter the list to its items |
| The Snowflake tables inside Fabric | Demo workspace » item **STATION** (Snowflake database icon) » schema `PUBLIC` » a table for a data preview |
| T-SQL on the Snowflake tables | In item **STATION**, switch to **SQL analytics endpoint** (top right) » **New SQL query** » `SELECT TOP 10 * FROM [PUBLIC].[PASS_SALES];` |
| The Fabric tables and the shortcut | Lakehouse **LH_STATION** » **Tables** » `dbo` (Fabric tables) and `snowflake` (shortcut icon, Snowflake tables) |
| Delta + Iceberg metadata side by side | Lakehouse **LH_STATION** » `dbo` » `lift_scans` » **…** » **View files**: `_delta_log` (Delta) and `metadata` (virtual Iceberg) |
| The live cell of act 2 | Notebook **NB_Resort_Operations** » cell "Live lift scans" » **Run cell** |
| The act 3 report page | Report **Val Poudreuse - Powder Day Control Room** » page **What skiers say** |
| The data agent (act 3) | Demo workspace » **Val Poudreuse data agent** » type a question in the chat box, for example *Which lifts have long waits and bad reviews?* |
| The act 4 report | Report **Val Poudreuse - Powder Day Control Room**, first page |
| The Snowflake connection | **Settings** (gear icon) » **Manage connections and gateways** » `Snowflake-Poudreuse` |

## Demo flow (about 10 min)

**15 min before**: open Snowsight with the SQL files `sql\10_demo_act1.sql`, `sql\20_demo_act2.sql`, `sql\30_demo_act3.sql` and `sql\40_demo_act4.sql`, then the Fabric workspace, the item `STATION`, the report, the data agent, and the notebook `NB_Resort_Operations` with its Spark session already started (run the first three cells).

1. **Act 1: Snowflake writes, Fabric reads (2 min)**
   In Snowsight, run `10_demo_act1.sql`: the tables are Iceberg tables and the external volume points to OneLake.
   In Fabric, open item `STATION`, preview `PASS_SALES`, then run a query on its SQL analytics endpoint.
   Message: *Snowflake writes, the files live in OneLake, and Fabric reads them where they are.*
2. **Act 2: Fabric writes, Snowflake reads (3 min)**
   In the notebook, run the "Live lift scans" cell (500 scans timestamped now).
   In Snowsight, run query 5 of `20_demo_act2.sql`: today's scans show up as soon as the cell ends (measured: under 5 s). Then query 3 (Fabric scans × Snowflake customers) and query 4 (Fabric weather × Snowflake sales: powder days sell the most, storms halve revenue).
   Message: *OneLake exposes the Delta tables as Iceberg, so Snowflake queries them like its own.*
3. **Act 3: AI on both sides (3 min)**
   In Snowsight, run `30_demo_act3.sql`. Query 1 shows Cortex scoring one review, query 2 scores all 400 into `REVIEW_INSIGHTS` (about 20 s, talk over it), and query 4 joins the scores with the Fabric wait times.
   In Fabric, open the report page *What skiers say*, then the **Val Poudreuse data agent**, and ask *Which lifts have long waits and bad reviews?* The answer takes about 25 s.
   Message: *Cortex writes its scores to OneLake, and Power BI and the Fabric agent read them there.*
4. **Act 4: a promo goes live in Power BI (2 min)**
   With the report open, run `40_demo_act4.sql` in Snowsight (promotion "Powder happy hour -20%" + 300 sales).
   Back in the report, the "Latest promotion" card, the promotions table and its revenue column update on their own (measured: 15 to 70 s). If the page has not moved after 90 s, click **Refresh** in the report.
   Message: *Power BI reads the Snowflake Iceberg table directly, so there is nothing to refresh.*

**After each run**: `sql\99_reset_demo.sql` removes the act 4 promotion. Act 3 needs no reset, since query 2 rewrites the same table every time.

## Booth loop

[`pitch/Operation-Powder-Day-loop.ppsx`](pitch/Operation-Powder-Day-loop.ppsx) opens straight into the slideshow: double-click it on the booth laptop, then press **Esc** to stop. It runs in kiosk mode (clicks are ignored and it loops until stopped), and each slide waits 8 to 11 s after its animations, so one loop lasts a bit over a minute. On a TV without PowerPoint, play [`pitch/Operation-Powder-Day-loop.mp4`](pitch/Operation-Powder-Day-loop.mp4) on repeat instead (made by `python loop_kiosk.py --video`).

The seven slides are the cover artwork (also slide 1 of the guide, from `deck/booth/cover.jpg`), the two teams, act 1, act 2, act 3 with a real review scored by Cortex and the real answer of the data agent, act 4 with before and after screenshots of the real report, and an invitation to the live demo. The last slide has a QR code to [Use Snowflake with Iceberg tables in OneLake](https://learn.microsoft.com/fabric/onelake/onelake-iceberg-snowflake) on Microsoft Learn.

The photos are all CC0, by DimiTalen on Wikimedia Commons. The captions on the slides say which resort each one really shows.

| Where | Photo |
|---|---|
| Slide 4 | [Chariande 2 and Chariande Express chairlifts, Samoëns](https://commons.wikimedia.org/wiki/File:Chariande_2_and_Chariande_Express_chairlifts,_Samo%C3%ABns.jpg) |
| Slide 7 | [Roc du Grand Renard and Aiguille Grive, Les Arcs, 2018](https://commons.wikimedia.org/wiki/File:Roc_du_Grand_Renard_and_Aiguille_Grive,_with_TSF_Charmettoger_and_ski_slopes_in_the_foreground,_Les_Arcs,_2018.jpg) |

## Rehearse and check

```powershell
cd scripts
python test_live_act2.py   # measures Fabric -> Snowflake
python test_data_agent.py  # asks the data agent the act 3 question through its MCP endpoint
python test_live_act4.py   # measures Snowflake -> Power BI, then resets
```

## Rebuild the data

These commands rebuild the data in the environment that is already set up. To set the demo up from scratch in another tenant and Snowflake account, follow [INSTALL.md](INSTALL.md).

```powershell
cd scripts
python deploy_notebook.py --run init     # Fabric data (2025-26 season)
python link_fabric_catalog.py            # Snowflake -> FABRIC_OPS (catalog-linked database)
python gen_snowflake_sql.py --run        # Snowflake data (sales follow the Fabric weather)
# in Snowsight, run sql\30_demo_act3.sql once: it creates REVIEW_INSIGHTS and fills it with Cortex AI
python deploy_semantic_model.py --deploy # Direct Lake model
node ..\report\images\make_images.js     # report header illustration (NODE_PATH = global node_modules with sharp)
python deploy_report.py --deploy         # report, 2 pages
python deploy_data_agent.py              # Fabric data agent over the model, published
python deploy_taskflow.py                # task flow with the items assigned (see below)
python export_report_preview.py          # report\preview.pdf + preview.png + preview-p2.png
```

Both decks are generated, then checked by PowerPoint itself (text overflow, overlaps, strokes through text, margins, contrast). They share `deck/notes_kit.js` (style, real font metrics, act names):

```powershell
cd deck
npm install                              # roughjs, opentype.js (pptxgenjs, sharp, react-icons from NODE_PATH)
node build_guide.js                      # pitch\Operation-Powder-Day-guide.pptx
python qa_deck.py --arch                 # renders deck\render\guide\slide-NN.png and docs\architecture.png
node build_loop.js                       # pitch\Operation-Powder-Day-loop.pptx + deck\render\loop\motion.json
python qa_deck.py ..\pitch\Operation-Powder-Day-loop.pptx --render render\loop
python loop_kiosk.py [--video]           # animations, timings, kiosk mode, .ppsx (and an MP4 with --video)
python build_banner.py                   # docs\banner.jpg, the top of the cover artwork deck\booth\cover.jpg
python readme_images.py                  # docs\report-*.png and the two slide montages
python build_pitch_pdf.py                # pitch\Operation-Powder-Day-pitch-en.pdf and -fr.pdf, from the two Markdown pitches
```

On the loop's act 4 slide, `deck\booth\act4-before.png` is a copy of `report\preview.png` taken right after a reset. `act4-after.png` comes from `python export_report_preview.py ..\deck\booth\act4-after` after `python test_live_act4.py --keep`; run `sql\99_reset_demo.sql` afterwards.

Task flows have no public REST API yet: `deploy_taskflow.py` calls the internal endpoint used by the Fabric portal, so it may break when the portal changes. The same flow, without the item assignments, is saved in [`taskflow/operation-powder-day.taskflow.json`](taskflow/operation-powder-day.taskflow.json): in an empty task flow canvas, choose **Import a task flow**, then assign the items by hand (task » **Assign item**).

One-time setup already done (steps 4, 5 and 8 of [INSTALL.md](INSTALL.md)): role `R_ICEBERG_METADATA` and user `SVC_FABRIC_ICEBERG_METADATA`, Fabric connection `Snowflake-Poudreuse`, Snowflake database item `STATION`, external volume `STATION_VOL`, consent of the Snowflake multitenant app (Contributor on the workspace and user of the connection), schema shortcut `snowflake` in `LH_STATION`.

## Costs

- Fabric F4 capacity in Sweden Central: about €0.68 per hour. Pause it between rehearsals (Azure portal). There is no mirroring in this demo, so nothing needs re-seeding after a restart.
- A paused capacity also closes OneLake: Snowflake can no longer write `STATION` or read `FABRIC_OPS`. To keep OneLake open between events, resize the capacity to F0 instead (on-demand billing, in preview): no fixed price, only storage and transactions. Slide 13 of the presenter guide compares the options. Not tested on this environment yet.
- Snowflake: trial account with $400 of credits, 30 days from 2026-11-27. A credit card is on file because Cortex AI needs one on a trial account. Usage still draws on the free credits first, and the card is charged only once they run out or after the trial ends on 2026-12-27.
- So far the whole project has used about 2.7 credits (about $6.50): 2.45 for warehouses and 0.23 for the Cortex AI functions, which includes scoring the 400 reviews several times.
- Snowflake compute: `COMPUTE_WH` (X-Small) suspends itself after 60 s without queries. Nothing needs stopping by hand. The Fabric item `STATION` checks the Snowflake metadata every 5 minutes with `SHOW ICEBERG TABLES`, which runs in the cloud services layer and does not wake the warehouse.
- Spending cap: [`sql/00_cost_cap.sql`](sql/00_cost_cap.sql) puts an account-level resource monitor of 185 credits (about $450 in total at $2.40 per credit, Standard edition in Sweden Central). It emails at 50%, 75% and 90%, then suspends every warehouse at 100%, which also stops Cortex calls since they need a running warehouse. The quota never resets.
