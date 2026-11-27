-- =====================================================================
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
    CATALOG_NAME = '<WORKSPACE_ID>/<LAKEHOUSE_ID>'
    ACCESS_DELEGATION_MODE = VENDED_CREDENTIALS
  )
  REST_AUTHENTICATION = (
    TYPE = OAUTH
    OAUTH_TOKEN_URI = 'https://login.microsoftonline.com/<TENANT_ID>/oauth2/v2.0/token'
    OAUTH_CLIENT_ID = '<IRC_APP_ID>'
    OAUTH_CLIENT_SECRET = '<IRC_APP_SECRET>'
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
