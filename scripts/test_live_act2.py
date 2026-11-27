"""Measure act 2 latency: lift scans written by Fabric -> visible in Snowflake."""
import time

from common import secrets, sf_conn, sf_run
from deploy_notebook import run

SQL = 'SELECT COUNT(*) FROM FABRIC_OPS."dbo"."lift_scans" WHERE "scan_date" = CURRENT_DATE()'

conn = sf_conn()
before = sf_run(SQL, conn=conn, show=False)[0][0]
print("lift scans today before:", before)
run(secrets()["notebook_id"], "live")
t0 = time.time()
while time.time() - t0 < 600:
    n = sf_run(SQL, conn=conn, show=False)[0][0]
    if n > before:
        print(f"visible in Snowflake {int(time.time() - t0)} s after the job ended: {n} lift scans today")
        break
    time.sleep(5)
else:
    print("not visible after 10 min")
conn.close()
