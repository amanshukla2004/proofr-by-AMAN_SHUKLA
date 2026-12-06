"""Shared helpers: SQLite connection, polite HTTP fetching, domain normalisation."""
import json
import sqlite3
import time
from pathlib import Path
from urllib.parse import urlparse

import requests

HERE = Path(__file__).parent
DB_PATH = HERE / "startups.db"
RAW = HERE / "raw"
RAW.mkdir(exist_ok=True)

UA = "ProofrAssignmentResearchBot/0.1 (student project; polite, low-rate)"
_session = requests.Session()
_session.headers["User-Agent"] = UA
_last_fetch = {}


def connect():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.executescript((HERE / "schema.sql").read_text(encoding="utf-8"))
    return con


def fetch(url, delay=1.5, timeout=20, **kw):
    """GET with a per-host delay so we never hammer a site."""
    host = urlparse(url).netloc
    wait = delay - (time.time() - _last_fetch.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last_fetch[host] = time.time()
    return _session.get(url, timeout=timeout, **kw)


def domain_of(url):
    if not url:
        return None
    if "://" not in url:
        url = "http://" + url
    host = urlparse(url).netloc.lower().split(":")[0]
    return host[4:] if host.startswith("www.") else host or None


def jload(s, default=None):
    try:
        return json.loads(s) if s else (default if default is not None else [])
    except (TypeError, ValueError):
        return default if default is not None else []


def jmerge(old, new):
    """Union of two JSON lists, order kept."""
    out = list(jload(old))
    for x in new or []:
        if x not in out:
            out.append(x)
    return json.dumps(out, ensure_ascii=False)


def split_name(full):
    parts = [p for p in full.replace(".", " ").split() if p]
    if not parts:
        return None, None
    return parts[0], (parts[-1] if len(parts) > 1 else None)


def size_band(n):
    if not n:
        return None
    for hi, band in [(10, "1-10"), (50, "11-50"), (200, "51-200"), (500, "201-500")]:
        if n <= hi:
            return band
    return "500+"
