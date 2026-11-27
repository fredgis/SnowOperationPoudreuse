-- =====================================================================
-- Operation Powder Day - Act 3: AI on both sides (Snowflake part)
-- Snowflake Cortex AI reads the 400 lift reviews and adds a sentiment and
-- a topic to each one. The result is an Iceberg table stored in OneLake,
-- so Fabric, Power BI and the Fabric data agent read it with no copy.
-- =====================================================================
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE COMPUTE_WH;
USE DATABASE STATION;
USE SCHEMA PUBLIC;

-- 0. Setup, once: the table that receives the scores (Iceberg, in OneLake)
CREATE ICEBERG TABLE IF NOT EXISTS REVIEW_INSIGHTS (
  REVIEW_ID INT, REVIEW_DATE DATE, LIFT_ID INT, RATING INT, REVIEW_TEXT STRING, SENTIMENT STRING, TOPIC STRING
) CATALOG = 'SNOWFLAKE';

-- 1. Cortex on a single review
SELECT REVIEW_TEXT,
       AI_SENTIMENT(REVIEW_TEXT):categories[0]:sentiment::STRING AS SENTIMENT,
       AI_CLASSIFY(REVIEW_TEXT, ['waiting time', 'snow and grooming', 'breakdowns and closures', 'staff and service',
                                 'weather', 'price and value', 'comfort and views']):labels[0]::STRING AS TOPIC
FROM REVIEWS
WHERE REVIEW_ID = 2;

-- 2. Score all 400 reviews (about 20 s). INSERT OVERWRITE keeps the table, Fabric just sees a new snapshot.
INSERT OVERWRITE INTO REVIEW_INSIGHTS
SELECT REVIEW_ID, REVIEW_DATE, LIFT_ID, RATING, REVIEW_TEXT,
       AI_SENTIMENT(REVIEW_TEXT):categories[0]:sentiment::STRING,
       AI_CLASSIFY(REVIEW_TEXT, ['waiting time', 'snow and grooming', 'breakdowns and closures', 'staff and service',
                                 'weather', 'price and value', 'comfort and views']):labels[0]::STRING
FROM REVIEWS;

-- 3. What skiers complain about
SELECT TOPIC, COUNT(*) AS REVIEWS, COUNT_IF(SENTIMENT = 'negative') AS NEGATIVE
FROM REVIEW_INSIGHTS
GROUP BY TOPIC
ORDER BY NEGATIVE DESC;

-- 4. Cortex scores (Snowflake) x wait times (Fabric): lifts with long waits and bad reviews
SELECT l."lift_name" AS LIFT,
       w.AVG_WAIT_MIN,
       ROUND(100 * COUNT_IF(i.SENTIMENT = 'negative') / COUNT(*)) AS NEGATIVE_PCT,
       ROUND(AVG(i.RATING), 1) AS AVG_RATING
FROM REVIEW_INSIGHTS i
JOIN FABRIC_OPS."dbo"."lifts" l ON l."lift_id" = i.LIFT_ID
JOIN (SELECT "lift_id", ROUND(AVG("wait_min"), 1) AS AVG_WAIT_MIN
      FROM FABRIC_OPS."dbo"."lift_scans" GROUP BY "lift_id") w ON w."lift_id" = i.LIFT_ID
GROUP BY l."lift_name", w.AVG_WAIT_MIN
ORDER BY NEGATIVE_PCT DESC;
