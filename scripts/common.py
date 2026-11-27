"""Shared helpers: Fabric REST calls (Entra ID token) and Snowflake (RSA key pair).

Environment values (tenant, workspace, accounts) live outside the repo in %USERPROFILE%\\.poudreuse\\config.json:
copy config.example.json there and fill it in.
"""
import base64, json, os, re, time, requests
import msal
import msal_extensions

LOCAL_DIR = os.path.join(os.environ["USERPROFILE"], ".poudreuse")
CONFIG_FILE = os.path.join(LOCAL_DIR, "config.json")
SECRETS_FILE = os.path.join(LOCAL_DIR, "secrets.json")
if not os.path.exists(CONFIG_FILE):
    raise SystemExit(f"Missing {CONFIG_FILE}: copy config.example.json there and fill it in.")
CONFIG = json.load(open(CONFIG_FILE, encoding="utf-8"))
TENANT_ID = CONFIG["tenant_id"]
WORKSPACE_ID = CONFIG["workspace_id"]
SF_ACCOUNT = CONFIG["snowflake_account"]
SF_USER = CONFIG["snowflake_user"]
FABRIC_ADMIN = CONFIG["fabric_admin"].lower()
FABRIC = "https://api.fabric.microsoft.com/v1"

# Dedicated token cache for the demo (DPAPI-encrypted), independent from the machine-wide az CLI profile:
# another "az login" on this PC can no longer break the session.
_CACHE = msal_extensions.PersistedTokenCache(msal_extensions.FilePersistenceWithDataProtection(
    os.path.join(os.environ["USERPROFILE"], ".poudreuse", "azcli", "msal_token_cache.bin")))
_APP = msal.PublicClientApplication("04b07795-8ddb-461a-bbee-02f9e1bf7b46",  # Azure CLI public client
                                    authority=f"https://login.microsoftonline.com/{TENANT_ID}", token_cache=_CACHE)


def token(scope="https://api.fabric.microsoft.com/.default"):
    accounts = [a for a in _APP.get_accounts() if a["username"].lower() == FABRIC_ADMIN]
    result = _APP.acquire_token_silent([scope], account=accounts[0]) if accounts else None
    if not result or "access_token" not in result:
        flow = _APP.initiate_device_flow(scopes=[scope])
        print(flow["message"], flush=True)
        result = _APP.acquire_token_by_device_flow(flow)
    if "access_token" not in result:
        raise RuntimeError(f"Token error: {result.get('error_description', result)}")
    return result["access_token"]


def fabric(method, path, body=None, skill="spark-cli", lro=True, ok=(200, 201, 202, 204)):
    url = path if path.startswith("http") else FABRIC + path
    headers = {"Authorization": f"Bearer {token()}", "x-ms-fabric-skill": skill}
    for attempt in range(6):
        r = requests.request(method, url, headers=headers, json=body)
        if r.status_code == 429:
            time.sleep(int(r.headers.get("Retry-After", "10")))
            continue
        break
    if r.status_code not in ok:
        raise RuntimeError(f"{method} {url} -> {r.status_code}: {r.text[:800]}")
    if r.status_code == 202 and lro and r.headers.get("Location"):
        loc = r.headers["Location"]
        while True:
            time.sleep(int(r.headers.get("Retry-After", "5")))
            r = requests.get(loc, headers={"Authorization": f"Bearer {token()}", "x-ms-fabric-skill": skill})
            st = (r.json() or {}).get("status") if r.content else None
            if st in ("Succeeded", "Failed", "Cancelled", "Completed") or r.status_code == 200 and st is None:
                break
        if st == "Failed":
            raise RuntimeError(f"LRO failed: {r.text[:800]}")
        res = requests.get(loc + "/result", headers={"Authorization": f"Bearer {token()}", "x-ms-fabric-skill": skill})
        return res.json() if res.status_code == 200 and res.content else r.json()
    return r.json() if r.content else {}


def b64(obj):
    data = obj if isinstance(obj, (bytes, bytearray)) else (obj if isinstance(obj, str) else json.dumps(obj)).encode("utf-8")
    return base64.b64encode(data).decode()


def secrets():
    return json.load(open(SECRETS_FILE)) if os.path.exists(SECRETS_FILE) else {}


def save_secret(key, value):
    s = secrets(); s[key] = value
    json.dump(s, open(SECRETS_FILE, "w"), indent=2)


def redact(text):
    """Replace every local config or secret value (ids, accounts, keys) with a <PLACEHOLDER> in files written to the repo."""
    values = {**CONFIG, **{k: v for k, v in secrets().items() if isinstance(v, str)}}
    for key, value in sorted(values.items(), key=lambda kv: -len(kv[1])):
        if len(value) >= 6:
            text = re.sub(re.escape(value), f"<{key.upper()}>", text, flags=re.IGNORECASE)
    return text


def sf_conn(role="ACCOUNTADMIN", warehouse="COMPUTE_WH", database=None):
    import snowflake.connector, warnings
    warnings.filterwarnings("ignore")
    key = os.path.join(os.environ["USERPROFILE"], ".snowflake", "keys", "poudreuse_rsa_key.p8")
    return snowflake.connector.connect(account=SF_ACCOUNT, user=SF_USER, role=role, warehouse=warehouse,
                                       database=database, authenticator="SNOWFLAKE_JWT", private_key_file=key,
                                       login_timeout=60, session_parameters={"QUERY_TAG": "operation-poudreuse"})


def sf_run(sql, conn=None, show=True):
    """Run a multi-statement script; return the rows of the last statement."""
    own = conn is None
    conn = conn or sf_conn()
    rows = None
    try:
        for cur in conn.execute_string(sql, remove_comments=True):
            try:
                rows = cur.fetchall()
                if show and rows:
                    cols = [c[0] for c in cur.description]
                    print(f"-- {cur.query.strip().splitlines()[0][:90]}")
                    for row in rows[:20]:
                        print("   ", dict(zip(cols, row)))
            except Exception:
                pass
    finally:
        if own:
            conn.close()
    return rows
