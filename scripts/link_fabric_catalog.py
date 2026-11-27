"""Act 2: Snowflake reads the Delta tables of LH_STATION through the OneLake Iceberg REST catalog.

Writes sql/01_snowflake_fabric_ops.sql (ids and secret replaced by placeholders) and runs it with the real values.
"""
import os

from common import TENANT_ID, WORKSPACE_ID, redact, secrets, sf_run

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "sql", "01_snowflake_fabric_ops.sql")


def build_sql(app_id, secret, lakehouse_id):
    return f"""-- =====================================================================
-- Operation Powder Day - Act 2: Fabric writes, Snowflake reads
-- Catalog-linked database FABRIC_OPS -> lakehouse LH_STATION (dbo schema)
-- through the OneLake Iceberg REST Catalog API (credentials vended by OneLake)
-- =====================================================================
USE ROLE ACCOUNTADMIN;

CREATE OR REPLACE CATALOG INTEGRATION ONELAKE_LH_STATION
  CATALOG_SOURCE = ICEBERG_REST
  TABLE_FORMAT = ICEBERG
  REST_CONFIG = (
    CATALOG_URI = 'https://onelake.table.fabric.microsoft.com/iceberg'
    CATALOG_NAME = '{WORKSPACE_ID}/{lakehouse_id}'
    ACCESS_DELEGATION_MODE = VENDED_CREDENTIALS
  )
  REST_AUTHENTICATION = (
    TYPE = OAUTH
    OAUTH_TOKEN_URI = 'https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token'
    OAUTH_CLIENT_ID = '{app_id}'
    OAUTH_CLIENT_SECRET = '{secret}'
    OAUTH_ALLOWED_SCOPES = ('https://storage.azure.com/.default')
  )
  ENABLED = TRUE;

SELECT SYSTEM$VERIFY_CATALOG_INTEGRATION('ONELAKE_LH_STATION');

CREATE OR REPLACE DATABASE FABRIC_OPS
  LINKED_CATALOG = (
    CATALOG = 'ONELAKE_LH_STATION',
    ALLOWED_NAMESPACES = ('dbo')
  )
  COMMENT = 'Operation Powder Day - Delta tables of the Fabric lakehouse LH_STATION, read as Iceberg';

SELECT SYSTEM$CATALOG_LINK_STATUS('FABRIC_OPS');
"""


if __name__ == "__main__":
    s = secrets()
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(redact(build_sql(s["irc_app_id"], s["irc_app_secret"], s["lakehouse_id"])))
    print("written:", os.path.normpath(OUT))
    sf_run(build_sql(s["irc_app_id"], s["irc_app_secret"], s["lakehouse_id"]))
