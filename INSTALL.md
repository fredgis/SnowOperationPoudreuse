# Install Operation Powder Day in another environment

This guide rebuilds the demo from scratch in your own Microsoft tenant and Snowflake account. Count about two hours the first time. Scripts in `scripts/` do most of the work. The steps they cannot do (identities, consents, the Snowflake database item) are written out below with the exact SQL and clicks.

Keep the object names used here (`STATION`, `FABRIC_OPS`, `LH_STATION`, `COMPUTE_WH`, and so on). The SQL files, the semantic model and the report refer to them.

## 1. What you need

| Where | What |
|---|---|
| Azure | A Fabric capacity (an F4 is enough) and a workspace where you are Admin. Put the capacity in the same Azure region as Snowflake: we used Sweden Central. |
| Snowflake | An account on Azure in that region. Standard edition is enough. You need `ACCOUNTADMIN`. On a trial, Cortex AI (act 3) only works once a credit card is on file; usage still comes out of the free credits first. |
| Entra ID | The right to register an app with a client secret and to grant admin consent to the Snowflake multitenant app. |
| Fabric admin portal | Service principals allowed to use Fabric APIs (the OneLake table API app of step 4 needs it). For act 3: Copilot and Azure OpenAI features, and the data agent item, turned on for your users. |
| Local machine | Windows, Python 3.12, and Node.js 20 or later if you want to rebuild the decks. PowerPoint is only needed for the decks and the booth loop video. |

Python packages:

```powershell
pip install msal msal-extensions requests snowflake-connector-python pymupdf pyodbc "mcp>=2" pillow pywin32
```

For the decks only: `npm install -g pptxgenjs sharp react react-dom react-icons`, then `npm install` in `deck\`.

## 2. Local configuration

The scripts read everything environment specific from `%USERPROFILE%\.poudreuse\`, never from the repo.

1. Copy [`config.example.json`](config.example.json) to `%USERPROFILE%\.poudreuse\config.json` and fill it in:
   - `tenant_id` and `workspace_id`: your Entra tenant and the Fabric workspace;
   - `snowflake_account`: the account identifier, `ORG-ACCOUNT`;
   - `snowflake_user`: your Snowflake user (with `ACCOUNTADMIN`);
   - `fabric_admin`: the account you sign in to Fabric with. The first script run prints a device code to sign in, and the token is then cached with DPAPI.
2. Create `%USERPROFILE%\.poudreuse\secrets.json` containing `{}`. The scripts add the ids of what they create. Steps 3 and 4 tell you which keys to add by hand.
3. The scripts sign in to Snowflake with a key pair (new accounts often reject programmatic access tokens with "Network policy is required"). In Git Bash:

   ```bash
   openssl genrsa 2048 | openssl pkcs8 -topk8 -inform PEM -out poudreuse_rsa_key.p8 -nocrypt
   openssl rsa -in poudreuse_rsa_key.p8 -pubout -out poudreuse_rsa_key.pub
   ```

   Move `poudreuse_rsa_key.p8` to `%USERPROFILE%\.snowflake\keys\`, then in Snowsight run `ALTER USER <your user> SET RSA_PUBLIC_KEY = '<content of the .pub file without the BEGIN and END lines>';`.

## 3. Fabric tables (act 2 data)

1. In the workspace, create a lakehouse named `LH_STATION` with **Lakehouse schemas** checked. Add its id to `secrets.json` as `lakehouse_id` (it is the GUID after `/lakehouses/` in the URL).
2. Deploy the notebook and build the season of operational data:

   ```powershell
   cd scripts
   python deploy_notebook.py --run init
   ```

   This creates the notebook `NB_Resort_Operations` and the Delta tables `dbo.lifts`, `dbo.weather`, `dbo.lift_scans` (about 723,000 rows) and `dbo.calendar`. It takes a few minutes.

## 4. Snowflake reads the Fabric tables

1. In Entra ID, register an app named `Poudreuse-Snowflake-OneLake-IRC` and create a client secret. In the workspace, **Manage access** » add the app as **Contributor**. Add `irc_app_id` and `irc_app_secret` to `secrets.json`.
2. Create the catalog integration and the catalog-linked database:

   ```powershell
   python link_fabric_catalog.py
   ```

   It runs [`sql/01_snowflake_fabric_ops.sql`](sql/01_snowflake_fabric_ops.sql) with your values. Snowflake reaches the lakehouse through the OneLake Iceberg REST catalog (`https://onelake.table.fabric.microsoft.com/iceberg`), and OneLake vends the storage credentials. Check it in Snowsight with `SELECT COUNT(*) FROM FABRIC_OPS."dbo"."lift_scans";`. The Fabric identifiers are lowercase, so keep the double quotes.

Microsoft documentation: [Getting started with OneLake table APIs for Iceberg](https://learn.microsoft.com/fabric/onelake/table-apis/iceberg-table-apis-get-started).

## 5. Snowflake writes to OneLake: the Snowflake database item

This follows the "Alternative setup" of [Write Iceberg tables from Snowflake to OneLake](https://learn.microsoft.com/fabric/onelake/snowflake/create-snowflake-database-item), with the names of this demo.

1. In Snowsight, create the role and the service user Fabric connects with:

   ```sql
   USE ROLE ACCOUNTADMIN;
   CREATE ROLE IF NOT EXISTS R_ICEBERG_METADATA;
   CREATE USER IF NOT EXISTS SVC_FABRIC_ICEBERG_METADATA
     TYPE = LEGACY_SERVICE
     LOGIN_NAME = 'SVC_FABRIC_ICEBERG_METADATA'
     PASSWORD = '<STRONG_PASSWORD>'
     MUST_CHANGE_PASSWORD = FALSE
     DEFAULT_ROLE = R_ICEBERG_METADATA;
   GRANT ROLE R_ICEBERG_METADATA TO USER SVC_FABRIC_ICEBERG_METADATA;
   GRANT USAGE ON WAREHOUSE COMPUTE_WH TO ROLE R_ICEBERG_METADATA;
   ```

   `DESC USER SVC_FABRIC_ICEBERG_METADATA` should show `DEFAULT_SECONDARY_ROLES` = `["ALL"]`.

2. Consent to the Snowflake multitenant app, the identity Snowflake uses to write to OneLake. In Snowsight, **Ingestion » Add data » Microsoft OneLake**, enter your tenant id, select **Provide consent**, and copy the multitenant app name it shows. You only need these first steps of that wizard: the item gets created from Fabric below.
3. In Fabric, **Settings » Manage connections and gateways » + New » Cloud connection**:
   - connection name `Snowflake-Poudreuse`, connection type **Snowflake**;
   - server `https://<org>-<account>.snowflakecomputing.com`, warehouse `COMPUTE_WH`;
   - authentication **Snowflake**, user `SVC_FABRIC_ICEBERG_METADATA` and its password, role `R_ICEBERG_METADATA` (under advanced options).

   Then, on that connection, **Manage users** » add the Snowflake multitenant app. In the workspace, **Manage access** » add the same app as **Contributor**. A freshly consented app can take a few minutes to show up in search.
4. Back in Snowsight, create the database and let the Fabric role read it:

   ```sql
   CREATE DATABASE STATION;
   GRANT USAGE ON DATABASE STATION TO ROLE R_ICEBERG_METADATA;
   GRANT MONITOR ON DATABASE STATION TO ROLE R_ICEBERG_METADATA;
   GRANT USAGE ON ALL SCHEMAS IN DATABASE STATION TO ROLE R_ICEBERG_METADATA;
   GRANT USAGE ON FUTURE SCHEMAS IN DATABASE STATION TO ROLE R_ICEBERG_METADATA;
   GRANT SELECT ON ALL ICEBERG TABLES IN DATABASE STATION TO ROLE R_ICEBERG_METADATA;
   GRANT SELECT ON FUTURE ICEBERG TABLES IN DATABASE STATION TO ROLE R_ICEBERG_METADATA;
   ```

5. In the workspace, **New item » Snowflake database**, pick the connection `Snowflake-Poudreuse` and the database `STATION`, and name the item `STATION`. Copy the item id: the second GUID in the URL.
6. In Snowsight, point the database at OneLake:

   ```sql
   CREATE EXTERNAL VOLUME STATION_VOL
     STORAGE_LOCATIONS = ((
       NAME = 'STATION_VOL'
       STORAGE_PROVIDER = 'AZURE'
       STORAGE_BASE_URL = 'azure://onelake.dfs.fabric.microsoft.com/<WORKSPACE_ID>/<STATION_ITEM_ID>/SnowflakeVolume'
       AZURE_TENANT_ID = '<TENANT_ID>'
     ));
   ALTER DATABASE STATION SET EXTERNAL_VOLUME = STATION_VOL;
   GRANT USAGE ON EXTERNAL VOLUME STATION_VOL TO ROLE R_ICEBERG_METADATA;
   GRANT OWNERSHIP ON EXTERNAL VOLUME STATION_VOL TO ROLE R_ICEBERG_METADATA COPY CURRENT GRANTS;
   ```

   If step 2 was skipped, `DESC EXTERNAL VOLUME STATION_VOL` gives the consent URL (`AZURE_CONSENT_URL`) and the app name (`AZURE_MULTI_TENANT_APP_NAME`).

From now on, every Iceberg table created in `STATION` with `CATALOG = 'SNOWFLAKE'` stores its files in OneLake. Fabric lists new tables within a few minutes, because it checks the Snowflake catalog every 5 minutes.

## 6. Snowflake demo data (act 1)

```powershell
python gen_snowflake_sql.py --run
```

It writes [`sql/02_snowflake_station.sql`](sql/02_snowflake_station.sql) and creates the Iceberg tables `SKI_PASSES`, `PROMOTIONS`, `CUSTOMERS` (20,000), `PASS_SALES` (about 157,000) and `REVIEWS` (400) in `STATION.PUBLIC`. Pass sales follow the Fabric weather, so step 4 must be done first.

## 7. Cortex scores (act 3)

On a trial account, add a credit card first (**Admin » Billing**), otherwise the AI functions refuse to run. Then, in Snowsight, run statement 0 and statement 2 of [`sql/30_demo_act3.sql`](sql/30_demo_act3.sql) once. They create `REVIEW_INSIGHTS` and fill it in about 20 seconds.

## 8. Shortcut, model, report, data agent, task flow (act 4)

1. In `LH_STATION`, create a schema shortcut to the Snowflake tables: **Tables » … » New schema shortcut » Microsoft OneLake**, pick the item `STATION`, schema `PUBLIC`, and name the shortcut `snowflake`. The model reads the Snowflake tables through it.
2. Deploy the rest:

   ```powershell
   python deploy_semantic_model.py --deploy   # Direct Lake model "Val Poudreuse"
   node ..\report\images\make_images.js       # report header illustration (NODE_PATH = global node_modules with sharp)
   python deploy_report.py --deploy           # report "Val Poudreuse - Powder Day Control Room", 2 pages
   python deploy_data_agent.py                # "Val Poudreuse data agent", published
   python deploy_taskflow.py                  # task flow with the items assigned
   python export_report_preview.py            # report\preview.pdf and PNGs, to check the pages
   ```

   Task flows have no public API yet, so `deploy_taskflow.py` uses an internal endpoint of the Fabric portal. If it fails, import [`taskflow/operation-powder-day.taskflow.json`](taskflow/operation-powder-day.taskflow.json) in an empty task flow canvas and assign the items by hand.

## 9. Before the first demo

1. Run [`sql/00_cost_cap.sql`](sql/00_cost_cap.sql) after setting the credit quota to your budget: it creates a resource monitor and sets `COMPUTE_WH` to suspend after 60 seconds.
2. In Snowsight, **Projects » Workspaces**, create the files `10_demo_act1.sql`, `20_demo_act2.sql`, `30_demo_act3.sql` and `40_demo_act4.sql`, and paste the matching files from `sql\`. For the act 3 and act 4 files, set the database context to `STATION.PUBLIC`.
3. Rehearse with the [presenter guide](pitch/Operation-Powder-Day-guide.pptx), and run `sql\99_reset_demo.sql` after each run.

## 10. Check that everything works

```powershell
python test_live_act2.py   # Fabric writes 500 scans, Snowflake sees them (under 5 s here)
python test_data_agent.py  # asks the data agent the act 3 question
python test_live_act4.py   # Snowflake inserts a promotion, the Direct Lake model sees it (15 to 70 s here), then resets
```

## Known pitfalls

- Fabric takes 2 to 5 minutes to list tables that Snowflake has just created or dropped. If the SQL analytics endpoint lags behind, refresh its metadata (ribbon of the endpoint, or `POST .../sqlEndpoints/{id}/refreshMetadata`).
- The SQL analytics endpoint leaves out `TIMESTAMP_NTZ` columns (`SALE_TS`, `CREATED_AT`), which is why the model does not use them.
- A service principal granted a moment ago can fail with `PrincipalNotFound` for about a minute. Retry.
- A Direct Lake refresh right after creating a shortcut can fail with "OneLake security configuration has changed". `deploy_semantic_model.py` retries; otherwise wait a minute and run it again.
- The language of a semantic model cannot be changed in place. Delete and recreate it, knowing that deleting a model also deletes its reports.
- New Snowflake accounts reject the legacy `SNOWFLAKE.CORTEX.*` functions. The demo uses `AI_SENTIMENT` and `AI_CLASSIFY`.
- The Fabric item `STATION` runs `SHOW ICEBERG TABLES` in Snowflake every 5 minutes. It is a metadata command and does not wake the warehouse.

## Costs and tear-down

The F4 capacity costs about €0.68 an hour, so pause it in the Azure portal between rehearsals. Snowflake bills the warehouse only while queries run (60 seconds minimum per resume), plus the Cortex calls of act 3. The whole build and a few rehearsals used about 4 credits here.

To remove everything:
- in Fabric, delete the workspace or its items;
- in Snowflake, drop the databases `STATION` and `FABRIC_OPS`, the external volume `STATION_VOL`, the catalog integration `ONELAKE_LH_STATION`, the user `SVC_FABRIC_ICEBERG_METADATA`, the role `R_ICEBERG_METADATA` and the resource monitor `POWDER_DAY_CAP`;
- in Entra ID, delete the app `Poudreuse-Snowflake-OneLake-IRC`, and the enterprise application of the Snowflake multitenant app if nothing else uses it.
