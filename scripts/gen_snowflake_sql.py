"""Generate sql/02_snowflake_station.sql (Snowflake commercial data -> Iceberg tables stored in OneLake).

Prerequisite: FABRIC_OPS exists (link_fabric_catalog.py), because pass sales follow the Fabric weather.
Usage: python gen_snowflake_sql.py [--run [--only sales,reviews]]
"""
import os
import sys

from lifts import LIFTS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "sql", "02_snowflake_station.sql")


def q(s):
    return "'" + s.replace("'", "''") + "'"


POSITIVE = ["Perfect powder this morning under the {L}, incredible!",
            "No queue at all at the {L}, we did lap after lap.",
            "Lovely staff at the bottom of the {L}, thank you!",
            "Breathtaking view from the top of the {L}, a dream day.",
            "Perfectly groomed runs, the {L} is fast and comfortable.",
            "Great family day, the kids loved the {L}.",
            "Bluebird sky and fresh snow, nothing to complain about on the {L}.",
            "Picked up my pass in two minutes on the app, zero queue at the {L}.",
            "Night skiing is awesome, great vibe at the {L}.",
            "Modern and comfortable lift: the {L} is pure luxury."]
NEUTRAL = ["Decent day, a bit crowded at the {L} late in the morning.",
           "Snow got heavy in the afternoon, but the {L} ran fine.",
           "Nothing special, reasonable wait at the {L}.",
           "Good resort, but passes are pricey this season.",
           "Fog at the top of the {L}, average visibility.",
           "Friendly welcome, signage to the {L} could be better.",
           "A bit windy on the {L}, but it stayed open all day.",
           "Nice slopes, manageable queues at the {L}.",
           "OK for a weekend, the {L} was busy around noon.",
           "Average: man-made snow at the bottom, good snow at the top of the {L}."]
NEGATIVE = ["Over 25 minutes of waiting at the {L}, unacceptable.",
            "The {L} broke down twice and we were stuck.",
            "Endless queue at the {L}, nobody managing the crowd.",
            "Overpriced pass to spend the day queuing at the {L}.",
            "Freezing wind and the {L} closed without any announcement.",
            "Pushing and shoving at the bottom of the {L}, tense atmosphere.",
            "Way too crowded, a 30-minute queue for every ride on the {L}.",
            "Icy runs under the {L}, poor grooming.",
            "Broken gates at the {L}, we lost an hour.",
            "Very disappointed: the {L} was closed all afternoon, no compensation."]


def values(rows):
    return ",\n  ".join(rows)


def build_sql():
    lifts_v = values([f"({l['id']}, {q(l['name'])})" for l in LIFTS])
    pos_v = values([f"({i}, {q(t)})" for i, t in enumerate(POSITIVE)])
    neu_v = values([f"({i}, {q(t)})" for i, t in enumerate(NEUTRAL)])
    neg_v = values([f"({i}, {q(t)})" for i, t in enumerate(NEGATIVE)])
    busy = ",".join(str(l["id"]) for l in LIFTS if l["crowd"] == "high")
    return f"""-- =====================================================================
-- Operation Powder Day - Act 1: Snowflake writes, Fabric reads
-- Database STATION: Snowflake-managed Iceberg tables stored in OneLake
-- (Fabric item "STATION" of type Snowflake database)
-- =====================================================================
USE ROLE ACCOUNTADMIN;
USE WAREHOUSE COMPUTE_WH;
USE DATABASE STATION;
USE SCHEMA PUBLIC;

-- Passes catalog
CREATE OR REPLACE ICEBERG TABLE SKI_PASSES (
  PASS_ID INT, PASS_NAME STRING, CATEGORY STRING, DURATION_DAYS INT, LIST_PRICE NUMBER(10,2)
) CATALOG = 'SNOWFLAKE';
INSERT INTO SKI_PASSES VALUES
  (1, 'Adult day pass', 'Day', 1, 59.00),
  (2, 'Child day pass', 'Day', 1, 47.00),
  (3, 'Half-day pass', 'Day', 1, 45.00),
  (4, 'Adult 6-day pass', 'Week', 6, 299.00),
  (5, 'Child 6-day pass', 'Week', 6, 239.00),
  (6, 'Season pass', 'Season', 140, 899.00),
  (7, 'Night skiing', 'Night', 1, 25.00),
  (8, 'Pedestrian', 'Pedestrian', 1, 22.00);

-- Promotions (the act 4 "wow" adds one live)
CREATE OR REPLACE ICEBERG TABLE PROMOTIONS (
  PROMO_ID INT, PROMO_CODE STRING, PROMO_NAME STRING, DISCOUNT_PCT NUMBER(5,2), LIFT_ID INT,
  START_DATE DATE, END_DATE DATE, CREATED_AT TIMESTAMP_NTZ(6), STATUS STRING
) CATALOG = 'SNOWFLAKE';
INSERT INTO PROMOTIONS VALUES
  (1, 'XMAS25', 'Family Christmas', 10, NULL, '2025-12-20', '2026-01-04', '2025-12-01 09:00:00', 'Ended'),
  (2, 'GLACIER', 'First tracks on the Glacier', 15, 1, '2026-01-10', '2026-01-31', '2026-01-05 09:00:00', 'Ended'),
  (3, 'FEBRUARY', 'February holidays', 5, NULL, '2026-02-07', '2026-03-08', '2026-01-25 09:00:00', 'Ended'),
  (4, 'NIGHT', 'Thursday night skiing', 30, 9, '2026-01-08', '2026-03-26', '2026-01-02 09:00:00', 'Ended'),
  (5, 'SPRING', 'Spring skiing', 25, NULL, '2026-03-21', '2026-04-19', '2026-03-10 09:00:00', 'Ended');

-- Customers (20,000)
CREATE OR REPLACE ICEBERG TABLE CUSTOMERS (
  CUSTOMER_ID INT, SEGMENT STRING, COUNTRY STRING, AGE_BAND STRING, LOYALTY_MEMBER BOOLEAN, SIGNUP_DATE DATE
) CATALOG = 'SNOWFLAKE';
INSERT INTO CUSTOMERS
SELECT ROW_NUMBER() OVER (ORDER BY SEQ4()),
  CASE WHEN r1 < 40 THEN 'Family' WHEN r1 < 60 THEN 'Solo' WHEN r1 < 75 THEN 'Friends group'
       WHEN r1 < 85 THEN 'Corporate' WHEN r1 < 90 THEN 'School' ELSE 'Local / seasonal' END,
  CASE WHEN r2 < 55 THEN 'France' WHEN r2 < 67 THEN 'Belgium' WHEN r2 < 77 THEN 'United Kingdom' WHEN r2 < 85 THEN 'Netherlands'
       WHEN r2 < 90 THEN 'Switzerland' WHEN r2 < 94 THEN 'Germany' WHEN r2 < 97 THEN 'Italy' ELSE 'Spain' END,
  CASE WHEN r3 < 15 THEN '18-25' WHEN r3 < 40 THEN '26-35' WHEN r3 < 75 THEN '36-50' WHEN r3 < 93 THEN '51-65' ELSE '65+' END,
  r4 < 30,
  DATEADD(day, r5, '2019-01-01'::DATE)
FROM (SELECT UNIFORM(0, 99, RANDOM(11)) r1, UNIFORM(0, 99, RANDOM(12)) r2, UNIFORM(0, 99, RANDOM(13)) r3,
             UNIFORM(0, 99, RANDOM(14)) r4, UNIFORM(0, 2526, RANDOM(15)) r5
      FROM TABLE(GENERATOR(ROWCOUNT => 20000)));

-- Sales: ski pass sales for the 2025-26 season (~157,000 rows)
-- Daily volume follows the weather written by Fabric (FABRIC_OPS, act 2): powder days sell the most.
CREATE OR REPLACE ICEBERG TABLE PASS_SALES (
  SALE_ID BIGINT, SALE_DATE DATE, SALE_TS TIMESTAMP_NTZ(6), CUSTOMER_ID INT, PASS_ID INT,
  CHANNEL STRING, QUANTITY INT, PROMO_ID INT, AMOUNT NUMBER(12,2)
) CATALOG = 'SNOWFLAKE';
INSERT INTO PASS_SALES
WITH base AS (
  SELECT DATEADD(day, UNIFORM(0, 127, RANDOM(21)), '2025-12-13'::DATE) AS dt,
         UNIFORM(0, 99, RANDOM(22)) w, UNIFORM(25200, 64800, RANDOM(23)) sec, UNIFORM(1, 20000, RANDOM(24)) customer_id,
         UNIFORM(0, 99, RANDOM(25)) rp_pass, UNIFORM(0, 99, RANDOM(26)) rc, UNIFORM(0, 99, RANDOM(27)) rq,
         UNIFORM(0, 99, RANDOM(28)) rp, SEQ8() AS k
  FROM TABLE(GENERATOR(ROWCOUNT => 260000))
), kept AS (
  SELECT b.* FROM base b
  LEFT JOIN FABRIC_OPS."dbo"."weather" w ON w."weather_date" = b.dt
  WHERE b.w < CASE WHEN b.dt BETWEEN '2025-12-20' AND '2026-01-04' OR b.dt BETWEEN '2026-02-07' AND '2026-03-08' THEN 95
                   WHEN DAYOFWEEKISO(b.dt) IN (6, 7) THEN 70 ELSE 38 END
              * COALESCE(CASE w."conditions" WHEN 'Snow' THEN 1.4 WHEN 'Sunny' THEN 1.0
                                             WHEN 'Cloudy' THEN 0.85 WHEN 'Storm' THEN 0.45 END, 1)
), typed AS (
  SELECT k, dt, sec, customer_id, rp,
    CASE WHEN rp_pass < 35 THEN 1 WHEN rp_pass < 50 THEN 2 WHEN rp_pass < 60 THEN 3 WHEN rp_pass < 78 THEN 4
         WHEN rp_pass < 88 THEN 5 WHEN rp_pass < 90 THEN 6 WHEN rp_pass < 95 THEN 7 ELSE 8 END AS pass_id,
    CASE WHEN rc < 45 THEN 'Web' WHEN rc < 65 THEN 'Mobile app' WHEN rc < 95 THEN 'Ticket office' ELSE 'Reseller' END AS channel,
    CASE WHEN rq < 55 THEN 1 WHEN rq < 80 THEN 2 WHEN rq < 92 THEN 3 ELSE 4 END AS qty
  FROM kept
), promo AS (
  SELECT t.*, p.PROMO_ID, p.DISCOUNT_PCT
  FROM typed t
  LEFT JOIN PROMOTIONS p
    ON t.dt BETWEEN p.START_DATE AND p.END_DATE AND t.rp < 20
   AND (p.PROMO_CODE <> 'NIGHT' OR t.pass_id = 7)
  QUALIFY ROW_NUMBER() OVER (PARTITION BY t.k ORDER BY p.DISCOUNT_PCT DESC NULLS LAST) = 1
)
SELECT ROW_NUMBER() OVER (ORDER BY dt, sec, k) AS SALE_ID, dt,
       DATEADD(second, sec, dt::TIMESTAMP_NTZ)::TIMESTAMP_NTZ(6), customer_id, pr.pass_id, channel,
       IFF(pr.pass_id = 6, 1, qty), PROMO_ID,
       ROUND(IFF(pr.pass_id = 6, 1, qty) * s.LIST_PRICE * (1 - COALESCE(DISCOUNT_PCT, 0) / 100), 2)
FROM promo pr JOIN SKI_PASSES s ON s.PASS_ID = pr.pass_id;

-- Reviews: customer reviews (ready for act 3: Cortex sentiment analysis)
CREATE OR REPLACE ICEBERG TABLE REVIEWS (
  REVIEW_ID INT, REVIEW_DATE DATE, CUSTOMER_ID INT, LIFT_ID INT, RATING INT, REVIEW_TEXT STRING
) CATALOG = 'SNOWFLAKE';
INSERT INTO REVIEWS
WITH lifts AS (SELECT column1 AS id, column2 AS name FROM VALUES
  {lifts_v}),
pos AS (SELECT column1 AS i, column2 AS t FROM VALUES
  {pos_v}),
neu AS (SELECT column1 AS i, column2 AS t FROM VALUES
  {neu_v}),
neg AS (SELECT column1 AS i, column2 AS t FROM VALUES
  {neg_v}),
base AS (
  SELECT ROW_NUMBER() OVER (ORDER BY SEQ4()) AS id, UNIFORM(0, 127, RANDOM(31)) d, UNIFORM(1, 20000, RANDOM(32)) c,
         UNIFORM(1, 10, RANDOM(33)) l, UNIFORM(0, 99, RANDOM(34)) s, UNIFORM(0, 9, RANDOM(35)) k
  FROM TABLE(GENERATOR(ROWCOUNT => 400))
), scored AS (
  SELECT b.*, CASE WHEN b.l IN ({busy}) THEN IFF(b.s < 35, 'pos', IFF(b.s < 55, 'neu', 'neg'))
                   ELSE IFF(b.s < 60, 'pos', IFF(b.s < 85, 'neu', 'neg')) END AS tone
  FROM base b
)
SELECT s.id, DATEADD(day, s.d, '2025-12-13'::DATE), s.c, s.l,
       CASE s.tone WHEN 'pos' THEN 5 - MOD(s.k, 2) WHEN 'neu' THEN 3 ELSE 1 + MOD(s.k, 2) END,
       REPLACE(CASE s.tone WHEN 'pos' THEN pos.t WHEN 'neu' THEN neu.t ELSE neg.t END, '{{L}}', lifts.name)
FROM scored s JOIN lifts ON lifts.id = s.l
LEFT JOIN pos ON pos.i = s.k LEFT JOIN neu ON neu.i = s.k LEFT JOIN neg ON neg.i = s.k;

-- Check row counts
SELECT 'SKI_PASSES' AS table_name, COUNT(*) AS row_count FROM SKI_PASSES
UNION ALL SELECT 'PROMOTIONS', COUNT(*) FROM PROMOTIONS
UNION ALL SELECT 'CUSTOMERS', COUNT(*) FROM CUSTOMERS
UNION ALL SELECT 'PASS_SALES', COUNT(*) FROM PASS_SALES
UNION ALL SELECT 'REVIEWS', COUNT(*) FROM REVIEWS;
"""


if __name__ == "__main__":
    sql = build_sql()
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(sql)
    print("written:", os.path.normpath(OUT))
    if "--run" in sys.argv:
        from common import sf_run
        if "--only" in sys.argv:
            # Sections: Passes, Promotions, Customers, Sales, Reviews, Check (each starts with a blank line + comment)
            wanted = sys.argv[sys.argv.index("--only") + 1].lower().split(",")
            head, *sections = sql.split("\n\n-- ")
            sql = head + "".join("\n\n-- " + s for s in sections if s.split()[0].lower() in wanted)
        sf_run(sql)
