-- =====================================================================
-- Operation Powder Day - reset between two demo runs (Snowflake side)
-- Removes the "POWDER" promotion and its sales created in act 4.
-- On the Fabric side, today's live lift scans can simply stay
-- (or run the NB_Resort_Operations notebook with mode = "init").
-- =====================================================================
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE COMPUTE_WH;
USE DATABASE STATION;
USE SCHEMA PUBLIC;

DELETE FROM PASS_SALES WHERE PROMO_ID IN (SELECT PROMO_ID FROM PROMOTIONS WHERE PROMO_CODE = 'POWDER');
DELETE FROM PROMOTIONS WHERE PROMO_CODE = 'POWDER';

SELECT COUNT(*) AS promotions, MAX(PROMO_ID) AS latest_promo_id FROM PROMOTIONS;
