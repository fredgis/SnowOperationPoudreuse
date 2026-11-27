-- =====================================================================
-- Operation Powder Day - spending cap on the Snowflake account
-- About $450 in total: 185 credits at $2.40 (Standard edition, Azure
-- Sweden Central), plus the ~2 credits used before this monitor existed.
-- The quota never resets (FREQUENCY = NEVER). At 100 % the warehouses
-- suspend and cannot resume, so no query runs anymore (Cortex AI
-- functions included, since they need a running warehouse).
-- To lift it: ALTER RESOURCE MONITOR POWDER_DAY_CAP SET CREDIT_QUOTA = <more>;
-- =====================================================================
USE ROLE ACCOUNTADMIN;

CREATE OR REPLACE RESOURCE MONITOR POWDER_DAY_CAP
  WITH CREDIT_QUOTA = 185
  FREQUENCY = NEVER
  START_TIMESTAMP = IMMEDIATELY
  TRIGGERS
    ON 50 PERCENT DO NOTIFY
    ON 75 PERCENT DO NOTIFY
    ON 90 PERCENT DO NOTIFY
    ON 100 PERCENT DO SUSPEND
    ON 105 PERCENT DO SUSPEND_IMMEDIATE;

ALTER ACCOUNT SET RESOURCE_MONITOR = POWDER_DAY_CAP;

-- Each resume is billed for at least 60 s, so a short idle time keeps the demo warehouse cheap.
ALTER WAREHOUSE COMPUTE_WH SET AUTO_SUSPEND = 60;

SHOW RESOURCE MONITORS LIKE 'POWDER_DAY_CAP';
