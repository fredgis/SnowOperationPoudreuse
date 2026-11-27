-- =====================================================================
-- Operation Powder Day - Act 1 demo queries (run in Snowsight)
-- Snowflake writes Iceberg tables whose data and metadata live in OneLake.
-- =====================================================================
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE COMPUTE_WH;

-- 1. The commercial tables are Snowflake-managed Iceberg tables
SHOW ICEBERG TABLES IN DATABASE STATION;

-- 2. ...stored in Microsoft OneLake: look at STORAGE_BASE_URL (onelake.dfs.fabric.microsoft.com)
DESC EXTERNAL VOLUME STATION_VOL;

-- 3. Where exactly does a table live? (metadata file path in OneLake)
SELECT SYSTEM$GET_ICEBERG_TABLE_INFORMATION('STATION.PUBLIC.PASS_SALES');

-- 4. A business query on the Snowflake side
SELECT s.PASS_NAME, COUNT(*) AS sales, SUM(p.AMOUNT) AS revenue_eur
FROM STATION.PUBLIC.PASS_SALES p
JOIN STATION.PUBLIC.SKI_PASSES s ON s.PASS_ID = p.PASS_ID
GROUP BY 1
ORDER BY revenue_eur DESC;
