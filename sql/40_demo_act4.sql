-- =====================================================================
-- Operation Powder Day - Act 4: the "wow"
-- Launch a promotion in Snowflake; it shows up in the Power BI report
-- (Direct Lake) with no pipeline and no copy: the Iceberg table already lives in OneLake.
-- =====================================================================
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE COMPUTE_WH;
USE DATABASE STATION;
USE SCHEMA PUBLIC;

-- 1. Today's promotion, targeting the busiest lift (lift 1, Glacier Gondola)
INSERT INTO PROMOTIONS (PROMO_ID, PROMO_CODE, PROMO_NAME, DISCOUNT_PCT, LIFT_ID, START_DATE, END_DATE, CREATED_AT, STATUS)
SELECT COALESCE(MAX(PROMO_ID), 0) + 1, 'POWDER', 'Powder happy hour', 20, 1,
       CURRENT_DATE(), DATEADD(day, 2, CURRENT_DATE()), CURRENT_TIMESTAMP()::TIMESTAMP_NTZ(6), 'Active'
FROM PROMOTIONS;

-- 2. (optional) 300 instant sales with this promotion code
INSERT INTO PASS_SALES
SELECT (SELECT MAX(SALE_ID) FROM PASS_SALES) + ROW_NUMBER() OVER (ORDER BY SEQ4()),
       CURRENT_DATE(), CURRENT_TIMESTAMP()::TIMESTAMP_NTZ(6),
       UNIFORM(1, 20000, RANDOM()), 1, 'Mobile app', 1,
       (SELECT MAX(PROMO_ID) FROM PROMOTIONS WHERE PROMO_CODE = 'POWDER'), ROUND(59 * 0.8, 2)
FROM TABLE(GENERATOR(ROWCOUNT => 300));

-- 3. Check on the Snowflake side
SELECT * FROM PROMOTIONS ORDER BY PROMO_ID DESC LIMIT 3;
