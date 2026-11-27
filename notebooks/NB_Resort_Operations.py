# %% [markdown]
# # Operation Powder Day — Act 2: Fabric writes, Snowflake reads
# This notebook writes the **operational** data of the *Val Poudreuse* ski resort into the `LH_STATION` lakehouse (Delta tables, `dbo` schema):
# - `lifts`: lift reference data
# - `weather`: daily weather and snow conditions for the 2025-26 season
# - `lift_scans`: lift gate scans (about 720,000 rows) with the measured wait time
# - `calendar`: date dimension for the 2025-26 and 2026-27 seasons
#
# OneLake automatically exposes these Delta tables in **Iceberg** format: Snowflake reads them through a *catalog-linked database*, with no copy.
#
# **During the demo**: run only the "Live lift scans" cell to add scans timestamped "now", then query them from Snowflake.

# %% tags=["parameters"]
mode = "live"   # "init": rebuild the whole season; "live": add scans timestamped now; "calendar": rebuild the calendar only
nb_live = 500

# %%
import datetime as dt
import random
from zoneinfo import ZoneInfo

from pyspark.sql import functions as F

spark.conf.set("spark.sql.parquet.vorder.default", "true")

LIFTS = __LIFTS__
WEIGHTS = {"high": 16, "medium": 9, "low": 4}
CLOSED_IN_STORM = {1, 2, 4, 9}
SEASON_START, SEASON_DAYS = dt.date(2025, 12, 13), 128
lifts_df = spark.createDataFrame([
    (l["id"], l["name"], l["type"], l["sector"], l["base_altitude"], l["top_altitude"], l["top_altitude"] - l["base_altitude"], l["capacity"], l["crowd"])
    for l in LIFTS], "lift_id int, lift_name string, lift_type string, sector string, base_altitude int, top_altitude int, vertical_drop int, capacity_per_hour int, crowd_level string")


def pick_lift(u, storm):
    """Pick a lift according to its usual crowd level; high-altitude lifts are closed during storms."""
    def chain(lifts):
        total, cumul, expr = sum(WEIGHTS[l["crowd"]] for l in lifts), 0.0, None
        for l in lifts:
            cumul += WEIGHTS[l["crowd"]] / total
            expr = F.when(u < cumul, F.lit(l["id"])) if expr is None else expr.when(u < cumul, F.lit(l["id"]))
        return expr.otherwise(F.lit(lifts[-1]["id"]))
    open_lifts = [l for l in LIFTS if l["id"] not in CLOSED_IN_STORM]
    return F.when(storm, chain(open_lifts)).otherwise(chain(LIFTS))


def add_scan_details(df, seed):
    """Add lift, time of day, customer, pass and wait time to a DataFrame of (scan_date, crowd, storm)."""
    # Random draws are materialised as columns: reused inside a CASE WHEN, rand() would be re-drawn in every branch.
    df = df.withColumn("u_lift", F.rand(seed)).withColumn("u_time", F.rand(seed + 1))
    minute = F.when(F.col("u_time") < 0.6, 645 + F.randn(seed + 2) * 50).otherwise(855 + F.randn(seed + 3) * 60)
    df = (df.withColumn("lift_id", pick_lift(F.col("u_lift"), F.col("storm")))
            .withColumn("minute", F.greatest(F.lit(525), F.least(F.lit(1005), minute)).cast("int"))
            .withColumn("customer_id", (F.rand(seed + 4) * 20000 + 1).cast("int"))
            .withColumn("u_pass", F.rand(seed + 5)))
    ski_pass = (F.when(F.col("u_pass") < 0.35, 1).when(F.col("u_pass") < 0.50, 2).when(F.col("u_pass") < 0.60, 3)
                 .when(F.col("u_pass") < 0.78, 4).when(F.col("u_pass") < 0.88, 5).when(F.col("u_pass") < 0.92, 6)
                 .when(F.col("u_pass") < 0.95, 7).otherwise(8))
    df = df.withColumn("pass_id", F.when((ski_pass == 8) & ~F.col("lift_id").isin(1, 6), 1).otherwise(ski_pass))
    df = df.join(F.broadcast(lifts_df.select("lift_id", "crowd_level")), "lift_id")
    base = F.when(F.col("crowd_level") == "high", 9.0).when(F.col("crowd_level") == "medium", 5.0).otherwise(2.0)
    peak = F.when((F.col("minute") >= 600) & (F.col("minute") < 720), 1.6).when((F.col("minute") >= 810) & (F.col("minute") < 900), 1.2).otherwise(0.7)
    wait = base * F.col("crowd") * peak + F.randn(seed + 6) * 2
    return df.withColumn("wait_min", F.round(F.greatest(F.lit(0.0), F.least(F.lit(45.0), wait)), 1))


def write_scans(df, write_mode):
    (df.withColumn("scan_ts", (F.unix_timestamp(F.col("scan_date").cast("timestamp")) + F.col("minute") * 60 + (F.rand(9) * 60).cast("int")).cast("timestamp"))
       .withColumn("scan_hour", (F.col("minute") / 60).cast("int"))
       .select("scan_id", "scan_ts", "scan_date", "scan_hour", "lift_id", "customer_id", "pass_id", "wait_min")
       .write.format("delta").mode(write_mode).saveAsTable("dbo.lift_scans"))

# %%
# Full season rebuild (mode = "init")
if mode == "init":
    ICONS = {"Snow": "🌨️", "Storm": "🌪️", "Cloudy": "☁️", "Sunny": "☀️"}
    rnd = random.Random(42)
    weather, depth = [], 85
    for i in range(SEASON_DAYS):
        d = SEASON_START + dt.timedelta(days=i)
        r = rnd.random()
        if r < 0.18:
            cond, fresh = "Snow", rnd.randint(10, 45)
        elif r < 0.25:
            cond, fresh = "Storm", rnd.randint(20, 60)
        elif r < 0.55:
            cond, fresh = "Cloudy", rnd.choice([0, 0, 2, 5])
        else:
            cond, fresh = "Sunny", 0
        depth = max(40, depth + fresh - rnd.randint(1, 4))
        tmin = rnd.randint(-18, -5) + i // 25
        wind = rnd.randint(60, 110) if cond == "Storm" else rnd.randint(5, 30)
        weather.append((d, cond, ICONS[cond] + " " + cond, fresh, depth, tmin, tmin + rnd.randint(4, 12), wind, cond == "Storm"))
    weather_df = spark.createDataFrame(weather, "weather_date date, conditions string, conditions_label string, fresh_snow_cm int, snow_depth_cm int, temp_min_c int, temp_max_c int, wind_kmh int, high_lifts_closed boolean")

    def day_weight(d):
        if dt.date(2025, 12, 20) <= d <= dt.date(2026, 1, 4) or dt.date(2026, 2, 7) <= d <= dt.date(2026, 3, 8):
            return 1.0
        return 0.7 if d.isoweekday() >= 6 else 0.38
    weather_factor = {"Snow": 1.1, "Storm": 0.45, "Cloudy": 0.9, "Sunny": 1.05}
    days = [(w[0], int(9000 * day_weight(w[0]) * weather_factor[w[1]]), day_weight(w[0]) / 0.6 * weather_factor[w[1]], w[8]) for w in weather]
    days_df = spark.createDataFrame(days, "scan_date date, nb int, crowd double, storm boolean")
    scans = add_scan_details(days_df.withColumn("i", F.explode(F.sequence(F.lit(1), F.col("nb")))), seed=100)
    # Thursday night skiing on the Grand Bec Chairlift
    night = (days_df.where(F.dayofweek("scan_date") == 5).withColumn("i", F.explode(F.sequence(F.lit(1), F.lit(250))))
             .withColumn("lift_id", F.lit(9)).withColumn("minute", (1080 + F.rand(201) * 180).cast("int"))
             .withColumn("customer_id", (F.rand(202) * 20000 + 1).cast("int")).withColumn("pass_id", F.lit(7))
             .withColumn("wait_min", F.round(F.rand(203) * 4, 1)))
    cols = ["scan_date", "minute", "lift_id", "customer_id", "pass_id", "wait_min"]
    all_scans = scans.select(*cols).unionByName(night.select(*cols)).withColumn("scan_id", F.monotonically_increasing_id())

    lifts_df.write.format("delta").mode("overwrite").option("overwriteSchema", "true").saveAsTable("dbo.lifts")
    weather_df.write.format("delta").mode("overwrite").option("overwriteSchema", "true").saveAsTable("dbo.weather")
    spark.sql("DROP TABLE IF EXISTS dbo.lift_scans")
    write_scans(all_scans, "overwrite")
    print("Season rebuilt:", spark.table("dbo.lift_scans").count(), "lift scans")

# %%
# Calendar for the 2025-26 and 2026-27 seasons (date dimension of the Power BI model)
if mode in ("init", "calendar"):
    HOLIDAYS = [(dt.date(2025, 12, 20), dt.date(2026, 1, 4), "Christmas holidays"), (dt.date(2026, 2, 7), dt.date(2026, 3, 8), "Winter holidays"),
                (dt.date(2026, 12, 19), dt.date(2027, 1, 3), "Christmas holidays"), (dt.date(2027, 2, 6), dt.date(2027, 3, 7), "Winter holidays")]

    def calendar_row(d):
        season = "2025-26" if d < dt.date(2026, 7, 1) else "2026-27"
        is_open = dt.date(2025, 12, 13) <= d <= dt.date(2026, 4, 19) or dt.date(2026, 11, 28) <= d <= dt.date(2027, 4, 25)
        period = next((p for start, end, p in HOLIDAYS if start <= d <= end), "Off-peak" if is_open else "Resort closed")
        return (d, d.year, d.month, d.strftime("%B"), f"{d.year}-{d.month:02d}", d.isocalendar()[1], d.strftime("%A"), d.isoweekday(), d.isoweekday() >= 6, season, period)

    cal_days = [dt.date(2025, 12, 1) + dt.timedelta(days=i) for i in range((dt.date(2027, 4, 30) - dt.date(2025, 12, 1)).days + 1)]
    (spark.createDataFrame([calendar_row(d) for d in cal_days],
                           "date date, year int, month_num int, month string, year_month string, iso_week int, weekday string, weekday_num int, is_weekend boolean, season string, period string")
          .write.format("delta").mode("overwrite").option("overwriteSchema", "true").saveAsTable("dbo.calendar"))
    print("Calendar:", len(cal_days), "days")

# %%
# Live lift scans: add nb_live scans timestamped "now" (Paris time)
if mode == "live":
    now = dt.datetime.now(ZoneInfo("Europe/Paris")).replace(tzinfo=None)
    start = now - dt.timedelta(minutes=10)
    live = (spark.range(nb_live)
            .withColumn("scan_date", F.lit(now.date()))
            .withColumn("crowd", F.lit(1.4)).withColumn("storm", F.lit(False)))
    live = add_scan_details(live, seed=int(now.timestamp()) % 100000)
    live = (live.withColumn("minute", F.lit(start.hour * 60 + start.minute) + (F.rand(11) * 10).cast("int"))
                .withColumn("scan_id", F.lit(int(now.timestamp() * 1000)) * 1000 + F.col("id")))
    write_scans(live, "append")
    print(f"{nb_live} lift scans added for {now:%Y-%m-%d} between {start:%H:%M} and {now:%H:%M}")

# %%
display(spark.sql("""
    SELECT 'lifts' AS table_name, COUNT(*) AS row_count FROM dbo.lifts
    UNION ALL SELECT 'weather', COUNT(*) FROM dbo.weather
    UNION ALL SELECT 'calendar', COUNT(*) FROM dbo.calendar
    UNION ALL SELECT 'lift_scans', COUNT(*) FROM dbo.lift_scans
    UNION ALL SELECT 'lift_scans today', COUNT(*) FROM dbo.lift_scans WHERE scan_date = current_date()
"""))
