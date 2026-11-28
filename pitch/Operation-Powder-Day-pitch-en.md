# Operation Powder Day, the mini pitch

*Version française : [Operation-Powder-Day-pitch-fr.md](Operation-Powder-Day-pitch-fr.md) · PDF to share: [Operation-Powder-Day-pitch-en.pdf](Operation-Powder-Day-pitch-en.pdf)*

## In 30 seconds

Val Poudreuse is a ski resort that does not exist. Its sales team works in Snowflake and its operations team works in Microsoft Fabric. Usually this is where someone builds pipelines to copy data from one side to the other. Here there are none: both platforms read and write the same copy of the data, in OneLake. We show it live in four acts and about ten minutes, on real accounts.

## The story

Val Poudreuse sells lift passes: 157,000 sales this season, €33M in revenue, 20,000 customers. All of that lives in Snowflake, along with the promotions and the skiers' reviews. Up on the mountain, every pass through a lift gate is recorded, more than 720,000 this season, with the wait time and the day's weather. That part is Fabric, which also runs the Power BI reports.

The demo asks one question: how do these two teams work on each other's data without copying it? The answer is two open table formats, Iceberg and Delta, on top of the same files in OneLake.

## Act 1 · Snowflake writes, Fabric reads

<img src="../docs/pitch/act-1.jpg" alt="Snowflake writes Iceberg tables to OneLake and Fabric reads them in place" width="720">

> "Snowflake writes its tables, and they are already in Fabric."

The sales tables are Iceberg tables managed by Snowflake, but their files are stored in OneLake, in a Fabric item called STATION. It is a Snowflake database item: a OneLake location that only Snowflake writes to, where OneLake adds a virtual Delta log next to the Iceberg files so that Fabric can read them. In Fabric we open the sales table, then query it in T-SQL. Both sides show exactly the same rows, and nobody exported anything.

## Act 2 · Fabric writes, Snowflake reads

<img src="../docs/pitch/act-2.jpg" alt="Under 5 seconds from a Spark write in Fabric to a Snowflake query" width="720">

> "Does it work the other way around?"

A Spark notebook adds 500 lift gate scans, stamped with the current time, to a Delta table in the lakehouse. OneLake publishes Iceberg metadata for that table and Snowflake reads it through OneLake's Iceberg REST catalog, so less than 5 seconds later the new scans are in Snowflake's count. A single query then joins Fabric's lift scans with Snowflake's customers: families wait 14 minutes at the Glacier Gondola. The same kind of join shows that a snow day brings in about twice the revenue of a storm day.

## Act 3 · AI on both sides

<img src="../docs/pitch/act-3.jpg" alt="A review scored by Cortex AI in Snowflake, then the answer of the Fabric data agent" width="720">

> "400 skier reviews, and nobody has time to read them."

Cortex AI reads them inside Snowflake and gives each review a sentiment and a topic, in about twenty seconds. The scores land in REVIEW_INSIGHTS, one more Iceberg table in the Snowflake database item, so OneLake gives it a Delta view like the others and the Power BI report and the Fabric data agent can use it right away. We ask the agent which lifts combine long waits and bad reviews. It names the Glacier and Panorama gondolas: 14 minutes of wait and close to one review in two negative. All 44 reviews about breakdowns are negative, by the way.

## Act 4 · A promo goes live in Power BI

<img src="../docs/pitch/act-4.jpg" alt="The Power BI report before and after a promotion is inserted in Snowflake" width="720">

> "We launch a promotion in Snowflake and watch the report."

The report shows the season's latest promotion. In Snowflake we insert "Powder happy hour, -20%" and 300 sales. The insert creates a new Iceberg snapshot, OneLake updates the virtual Delta log, and the Power BI model in Direct Lake picks up the new version by itself, so there is no import and no dataset refresh to wait for. Between 15 and 70 seconds later (about 20 in the recording), the card on the report changes.

## To wrap up

Each team kept its own tool, and no data was copied from one platform to the other during the demo. The resort is made up, but the Snowflake and Fabric accounts are real, and so is every number on screen.

The full demo on video sits at the top of the [README](../README.md).
