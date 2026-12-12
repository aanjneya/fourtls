"""Pull public context on operator refresh. No client names, shipment IDs or PO data leave Walter."""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

CACHE = Path(__file__).resolve().parents[1] / "agent-cache"
PORTS = {
    "CNYTN": ("Yantian", 22.57, 114.27),
    "DEHAM": ("Hamburg", 53.54, 9.96),
    "KRPUS": ("Busan", 35.10, 129.04),
    "INNSA": ("Nhava Sheva", 18.95, 72.95),
    "PLPOZ": ("Poznań", 52.41, 16.93),
    "ORD": ("Chicago", 41.98, -87.90),
}
DOCS = {
    "Open-Meteo": "https://open-meteo.com/en/docs",
    "USGS": "https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php",
    "GDACS": "https://www.gdacs.org/feed_reference.aspx",
    "GDELT": "https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/",
    "UN Comtrade": "https://comtrade.un.org/en/api-docs",
    "GLEIF": "https://www.gleif.org/en/lei-data/gleif-api/",
    "Open Supply Hub": "https://info.opensupplyhub.org/api",
    "SEC EDGAR": "https://www.sec.gov/search-filings/edgar-application-programming-interfaces",
    "OpenSanctions": "https://www.opensanctions.org/docs/api/",
    "AISStream": "https://www.aisstream.io/documentation",
    "OpenRouteService": "https://api.heigit.org/",
}
PUBLIC = ("Open-Meteo", "USGS", "GDACS", "GDELT", "UN Comtrade")
REQUIRES = {
    "GLEIF": ("WALTER_PUBLIC_LEI",),
    "Open Supply Hub": ("OSH_TOKEN", "WALTER_FACILITY_ID"),
    "SEC EDGAR": ("EDGAR_USER_AGENT", "WALTER_PUBLIC_CIK"),
    "OpenSanctions": ("OPENSANCTIONS_API_KEY", "WALTER_SCREEN_PUBLIC_NAME"),
    "AISStream": ("AISSTREAM_API_KEY", "WALTER_VESSEL_MMSI"),
    "OpenRouteService": ("ORS_API_KEY",),
}
_lock = threading.Lock()


def utc():
    return datetime.now(timezone.utc)


def context():
    try:
        import certifi

        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **kw):
        return None


def request(url, params=None, headers=None, body=None):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    h = {"Accept": "application/json", "User-Agent": "WalterPilot/1.0 (public data research)"}
    if headers:
        h.update(headers)
    if body is not None:
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, headers=h, data=None if body is None else json.dumps(body).encode())
    opener = urllib.request.build_opener(Direct(), urllib.request.HTTPSHandler(context=context()))
    with opener.open(req, timeout=6) as res:
        data = res.read(6_000_001)
        if len(data) > 6_000_000:
            raise ValueError("oversize")
        return json.loads(data, parse_constant=lambda x: None)


def distance(lat, lon, y, x):
    r = math.radians
    a = math.sin(r(lat - y) / 2) ** 2 + math.cos(r(lat)) * math.cos(r(y)) * math.sin(r(lon - x) / 2) ** 2
    return round(12742 * math.asin(math.sqrt(max(0, min(a, 1)))))


def weather():
    rows = request(
        "https://api.open-meteo.com/v1/forecast",
        {
            "latitude": ",".join(str(p[1]) for p in PORTS.values()),
            "longitude": ",".join(str(p[2]) for p in PORTS.values()),
            "hourly": "wind_gusts_10m,precipitation",
            "forecast_hours": 48,
            "timezone": "UTC",
            "wind_speed_unit": "kmh",
        },
    )
    if len(rows) != len(PORTS):
        raise ValueError()
    found = {}
    for (code, (_, lat, lon)), row in zip(PORTS.items(), rows):
        if distance(lat, lon, float(row["latitude"]), float(row["longitude"])) > 100:
            raise ValueError()
        h = row["hourly"]
        if (
            not h["time"]
            or abs(
                (datetime.fromisoformat(h["time"][0]).replace(tzinfo=timezone.utc) - utc()).total_seconds()
            )
            > 7500
        ):
            raise ValueError()
        gusts = [v for v in h["wind_gusts_10m"] if isinstance(v, (int, float))]
        rain = [v for v in h["precipitation"] if isinstance(v, (int, float))]
        if len(gusts) < 24 or len(rain) < 24:
            continue
        if not all(math.isfinite(v) and v >= 0 for v in gusts + rain):
            continue
        g, w = round(max(gusts), 1), round(max(rain), 1)
        found[code] = {"gust": g, "rain": w, "review": g >= 65 or w >= 20, "until": h["time"][-1] + "Z"}
    if not found:
        raise ValueError()
    return {"summary": f"{len(found)} transport hubs · 48 h forecast", "ports": found}


def disasters(name):
    if name == "USGS":
        obj = request("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson")
    else:
        today = utc().date()
        obj = request(
            "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH",
            {"fromdate": str(today - timedelta(days=7)), "todate": str(today), "alertlevel": "red;orange"},
        )
    features = obj["features"]
    if not isinstance(features, list):
        raise TypeError()
    found = {}
    for f in features:
        geom = f.get("geometry") or {}
        if geom.get("type") != "Point":
            continue
        x, y = geom["coordinates"][:2]
        p = f["properties"]
        if name == "USGS":
            if not isinstance(p.get("mag"), (int, float)) or p["mag"] < 4.5:
                continue
            age = utc().timestamp() - p["time"] / 1000
            if age < 0 or age > 7 * 86400:
                continue
            label = "M" + str(p["mag"]) + " earthquake"
        else:
            if str(p.get("alertlevel", "")).lower() not in ("red", "orange"):
                continue
            label = str(p.get("eventtype", "event"))[:8] + " · " + p["alertlevel"]
        for code, (_, a, b) in PORTS.items():
            km = distance(a, b, y, x)
            if km <= 250 and (code not in found or found[code]["km"] > km):
                found[code] = {"review": True, "km": km, "label": label}
    return {"ports": found, "summary": f"{len(features)} events checked · {len(found)} hubs within 250 km"}


def articles():
    d = request(
        "https://api.gdeltproject.org/api/v2/doc/doc",
        {
            "query": '("Yantian port" OR "Port of Hamburg" OR "Busan port") (closure OR congestion OR strike OR disruption)',
            "mode": "artlist",
            "maxrecords": 30,
            "format": "json",
            "timespan": "7d",
            "sort": "DateDesc",
        },
    )
    targets = {"CNYTN": "yantian", "DEHAM": "hamburg", "KRPUS": "busan"}
    # Do not feed article text or untrusted URLs to any agent.
    p = {}
    for k, t in targets.items():
        n = len(
            {a.get("domain") for a in d["articles"] if t in a.get("title", "").lower() and a.get("domain")}
        )
        if n:
            p[k] = {"domains": n, "review": n >= 2}
    return {"ports": p, "summary": f"{len(d['articles'])} recent headlines · leads only"}


def trade():
    period = str(utc().year - 2)
    j = request(
        "https://comtradeapi.un.org/public/v1/preview/C/A/HS",
        {
            "reporterCode": 276,
            "period": period,
            "partnerCode": "0,156",
            "cmdCode": "841391",
            "flowCode": "M",
            "partner2Code": 0,
            "customsCode": "C00",
            "motCode": 0,
        },
    )
    values = {
        str(int(r["partnerCode"])): float(r["primaryValue"])
        for r in j["data"]
        if str(r["cmdCode"]) == "841391"
        and str(r["period"]) == period
        and str(r["reporterCode"]) == "276"
        and r.get("flowCode") == "M"
        and r.get("primaryValue") is not None
    }
    if not values.get("0") or "156" not in values or not 0 <= values["156"] <= values["0"]:
        raise ValueError()
    pct = round(100 * values["156"] / values["0"], 1)
    return {
        "share": pct,
        "year": period,
        "summary": f"{period} · China supplied {pct}% of German pump parts imports by value (HS 841391)",
    }


def corporate(name, env):
    # Only independently configured public identifiers are eligible, never automatic name matching.
    if name == "GLEIF":
        lei = env["WALTER_PUBLIC_LEI"]
        if not re.fullmatch("[A-Z0-9]{20}", lei):
            raise ValueError()
        row = request("https://api.gleif.org/api/v1/lei-records/" + lei)["data"]
        if row["id"] != lei:
            raise ValueError()
        att = row["attributes"]
        status = att["entity"]["status"]
        registered = att["registration"]["status"]
        parents = {}
        for relation in ("direct-parent", "ultimate-parent"):
            if not row.get("relationships", {}).get(relation, {}).get("links", {}).get("lei-record"):
                continue
            # Fixed GLEIF paths only. Never follow an arbitrary URL from a response.
            try:
                parent = request("https://api.gleif.org/api/v1/lei-records/" + lei + "/" + relation)[
                    "data"
                ]
                code = parent.get("id", "")
                if re.fullmatch("[A-Z0-9]{20}", code):
                    parents[relation] = code
            except (OSError, ValueError, TypeError, KeyError, AttributeError):
                continue
        summary = "Public LEI · " + status + " / " + registered
        summary += " · " + (
            " · ".join(k + " " + v for k, v in parents.items())
            if parents
            else "No confirmed parent in response"
        )
        return {
            "summary": summary,
            "parents": parents,
            "review": status != "ACTIVE" or registered != "ISSUED",
        }
    if name == "SEC EDGAR":
        cik = env["WALTER_PUBLIC_CIK"]
        if not re.fullmatch("[0-9]{1,10}", cik) or "@" not in env["EDGAR_USER_AGENT"]:
            raise ValueError()
        row = request(
            "https://data.sec.gov/submissions/CIK" + cik.zfill(10) + ".json",
            headers={"User-Agent": env["EDGAR_USER_AGENT"]},
        )
        if int(cik) != int(row["cik"]):
            raise ValueError()
        r = row["filings"]["recent"]
        i = next(i for i, f in enumerate(r["form"]) if f in ("10-K", "10-Q", "20-F", "8-K"))
        return {"summary": "Latest relevant filing · " + r["form"][i] + " · " + r["filingDate"][i]}
    if name == "Open Supply Hub":
        code = env["WALTER_FACILITY_ID"]
        if not re.fullmatch("[a-zA-Z0-9_-]{5,32}", code):
            raise ValueError()
        row = request(
            "https://opensupplyhub.org/api/facilities/" + code + "/",
            headers={"Authorization": "Token " + env["OSH_TOKEN"]},
        )
        if row.get("id") != code:
            raise ValueError()
        return {"summary": "Facility record found · qualification required"}
    if name == "OpenSanctions":
        doc = request(
            "https://api.opensanctions.org/match/default",
            headers={"Authorization": "ApiKey " + env["OPENSANCTIONS_API_KEY"]},
            body={
                "queries": {
                    "company": {
                        "schema": "Company",
                        "properties": {"name": [env["WALTER_SCREEN_PUBLIC_NAME"]]},
                    }
                }
            },
        )
        result = doc["responses"]["company"]["results"]
        return {
            "summary": str(len(result)) + " possible matches · manual screening required",
            "review": bool(result),
        }
    if name == "OpenRouteService":
        # A public port-to-city reference leg, not a customer's street address.
        row = request(
            "https://api.heigit.org/openrouteservice/v2/directions/driving-hgv",
            headers={"Authorization": env["ORS_API_KEY"]},
            body={"coordinates": [[9.9348, 53.5213], [10.0215, 53.5373]]},
        )
        leg = row["routes"][0]["summary"]
        return {
            "summary": f"Hamburg sample truck leg · {leg['distance'] / 1000:.1f} km · {round(leg['duration'] / 60)} min without live traffic"
        }
    if name == "AISStream":
        from websockets.sync.client import connect

        m = env["WALTER_VESSEL_MMSI"]
        if not re.fullmatch("[0-9]{9}", m):
            raise ValueError()
        with connect(
            "wss://stream.aisstream.io/v0/stream", open_timeout=4, close_timeout=1, ssl=context()
        ) as sock:
            sock.send(
                json.dumps(
                    {
                        "APIKey": env["AISSTREAM_API_KEY"],
                        "BoundingBoxes": [[[-90, -180], [90, 180]]],
                        "FiltersShipMMSI": [m],
                        "FilterMessageTypes": ["PositionReport"],
                    }
                )
            )
            report = json.loads(sock.recv(timeout=5))["Message"]["PositionReport"]
            if str(report["UserID"]) != m:
                raise ValueError()
            return {"summary": f"Vessel report · {report['Sog']:.1f} knots · cargo link unverified"}
    raise ValueError()


def one(name, env):
    if not all(env.get(k) for k in REQUIRES.get(name, ())):
        return {"state": "setup", "summary": "Needs " + ", ".join(REQUIRES[name])}
    try:
        start = time.monotonic()
        result = (
            {
                "Open-Meteo": weather,
                "USGS": lambda: disasters(name),
                "GDACS": lambda: disasters(name),
                "GDELT": articles,
                "UN Comtrade": trade,
            }.get(name)
            or (lambda: corporate(name, env))
        )()
        return dict(
            **result, state="checked", asof=utc().isoformat(), ms=round(1000 * (time.monotonic() - start))
        )
    except Exception as e:  # noqa: BLE001 - drivers fail independently, only the error class may leave this adapter.
        error = "HTTP " + str(e.code) if isinstance(e, urllib.error.HTTPError) else type(e).__name__
        return {"state": "unavailable", "summary": "No usable response · " + error}


def scope(name, env):
    # A cached company record or vessel position must not follow a changed identifier.
    keys = [key for key in REQUIRES.get(name, ()) if key.startswith("WALTER_")]
    if not keys:
        return ""
    return hashlib.sha256(json.dumps([env.get(key, "") for key in keys]).encode()).hexdigest()


def feeds(refresh=False, folder=None, env=None):
    folder = folder or CACHE
    env = os.environ if env is None else env
    with _lock:
        fn = folder / "feeds.json"
        try:
            old = json.loads(fn.read_text())
        except (OSError, ValueError):
            old = {}
        now = utc().timestamp()
        checks = {}
        todo = []
        for name in DOCS:
            row = old.get(name, {}) if isinstance(old, dict) else {}
            if not isinstance(row, dict) or row.get("_scope", "") != scope(name, env):
                row = {}
            ttl = 86400 if name == "UN Comtrade" else 900
            age = now - row.get("attempt", 0) if isinstance(row.get("attempt"), (int, float)) else ttl
            fresh = 0 <= age < ttl and row.get("state") in ("checked", "unavailable")
            if not all(env.get(k) for k in REQUIRES.get(name, ())):
                checks[name] = one(name, env)
            elif fresh:
                checks[name] = row
            elif refresh:
                todo.append(name)
            else:
                checks[name] = {
                    **row,
                    "state": "stale" if row else "idle",
                    "summary": "Refresh to check this source",
                }
        if todo:
            with ThreadPoolExecutor(max_workers=5) as pool:
                for name, result in zip(todo, pool.map(lambda n: one(n, env), todo)):
                    checks[name] = dict(**result, attempt=now, _scope=scope(name, env))
            folder.mkdir(mode=0o700, parents=True, exist_ok=True)
            out = fn.with_suffix(".next")
            out.write_text(json.dumps(checks))
            out.replace(fn)
        return [
            dict(name=name, doc=DOCS[name], **{k: v for k, v in checks[name].items() if k != "_scope"})
            for name in DOCS
        ]


if __name__ == "__main__":
    for x in feeds(True):
        print(x["name"], x["state"], x["summary"])
