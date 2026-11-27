"""T-SQL queries against a Fabric SQL analytics endpoint (Entra ID token)."""
import struct

import pyodbc

from common import token


def query(server, database, sql):
    tok = token("https://database.windows.net/.default").encode("utf-16-le")
    attrs = {1256: struct.pack(f"<I{len(tok)}s", len(tok), tok)}  # SQL_COPT_SS_ACCESS_TOKEN
    cs = (f"Driver={{ODBC Driver 18 for SQL Server}};Server={server},1433;Database={database};"
          "Encrypt=yes;TrustServerCertificate=no;Connection Timeout=60")
    with pyodbc.connect(cs, attrs_before=attrs) as cn:
        cur = cn.cursor()
        cur.execute(sql)
        cols = [c[0] for c in cur.description]
        return [dict(zip(cols, r)) for r in cur.fetchall()]
