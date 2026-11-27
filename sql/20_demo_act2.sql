-- =====================================================================
-- Operation Powder Day - Act 2 demo queries (run in Snowsight)
-- The "dbo".* tables are Delta tables written by Fabric (LH_STATION),
-- read by Snowflake as Iceberg tables, with no copy.
-- =====================================================================
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE COMPUTE_WH;

-- 1. The Fabric tables, seen from Snowflake
SHOW ICEBERG TABLES IN DATABASE FABRIC_OPS;

-- 2. A peek at the lift gate scans (written by a Fabric Spark notebook)
SELECT * FROM FABRIC_OPS."dbo"."lift_scans" ORDER BY "scan_ts" DESC LIMIT 10;

-- 3. The "wow" query: Fabric data (lift scans, lifts) joined with
--    Snowflake customers, in a single SQL statement
SELECT c.SEGMENT                       AS customer_segment,
       l."lift_name"                   AS lift,
       COUNT(*)                        AS scans,
       ROUND(AVG(s."wait_min"), 1)     AS avg_wait_min
FROM FABRIC_OPS."dbo"."lift_scans" s
JOIN FABRIC_OPS."dbo"."lifts"      l ON l."lift_id"   = s."lift_id"
JOIN STATION.PUBLIC.CUSTOMERS      c ON c.CUSTOMER_ID = s."customer_id"
WHERE c.SEGMENT = 'Family'
GROUP BY 1, 2
ORDER BY avg_wait_min DESC
LIMIT 5;

-- 4. Powder days (Fabric weather) vs pass sales (Snowflake)
SELECT w."conditions_label"                                   AS weather,
       COUNT(DISTINCT p.SALE_DATE)                            AS days,
       ROUND(SUM(p.AMOUNT) / COUNT(DISTINCT p.SALE_DATE), 0)  AS avg_revenue_per_day_eur
FROM STATION.PUBLIC.PASS_SALES p
JOIN FABRIC_OPS."dbo"."weather" w ON w."weather_date" = p.SALE_DATE
GROUP BY 1
ORDER BY avg_revenue_per_day_eur DESC;

-- 5. Live: today's lift scans (run again after the "Live lift scans"
--    cell of the NB_Resort_Operations notebook)
SELECT COUNT(*) AS lift_scans_today, MAX("scan_ts") AS last_scan
FROM FABRIC_OPS."dbo"."lift_scans"
WHERE "scan_date" = CURRENT_DATE();
