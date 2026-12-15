"""Refresh the Tianjin directory. Retain halls when a cinema has no shows."""
import json
import re
import subprocess
import time
from datetime import date
from pathlib import Path

path = Path("docs/catalog.json")
old = json.loads(path.read_text("utf8")) if path.exists() else {"cinemas": {}}


def get(url):
    return json.loads(subprocess.check_output(["curl", "-fsS", "--max-time", "12", "https://m.maoyan.com/ajax/" + url]))


listing = get("cinemaList?cityId=40&limit=200&offset=0")["cinemas"]
if len(listing) < 50 or not any(c["id"] == 40320 and "梅江" in c["nm"] for c in listing):
    raise ValueError("天津目录不完整")
films = set(m["nm"] for m in get("movieOnInfoList?ci=40")["movieList"])
if not any(c["id"] == 39539 for c in listing):
    listing.append(dict(id=39539, nm="沃美影城CINITY LED（龙湖北宸天街店）",addr="天津北辰区"))
listing.sort(key=lambda c: (bool(old["cinemas"].get(str(c["id"]),[0,0,[]])[2]), (c["id"]+date.today().toordinal()*1117)%41000))
cinemas = {}
errors = 0
for index,c in enumerate(listing):
    cid = str(c["id"])
    halls = set(old["cinemas"].get(cid, [None, None, []])[2])
    if errors < 5 and index < 36:
        try:
            data = get("cinemaDetail?cinemaId=" + cid)["showData"]
            if str(data["cinemaId"]) != cid:
                raise ValueError()
            for movie in data["movies"]:
                films.add(movie["nm"])
                for day in movie["shows"]:
                    for p in day["plist"]:
                        h = re.split(r"[-（(【]", p["th"])[0].strip()
                        if h:
                            halls.add(h)
            errors = 0
        except (KeyError, ValueError, TypeError, subprocess.CalledProcessError):
            errors += 1
        time.sleep(6)
    cinemas[cid] = [c["nm"], c.get("addr",""), sorted(halls)]
if not cinemas["40320"][2]:
    raise ValueError("没有获取到影厅")
path.write_text(json.dumps(dict(cinemas=cinemas, films=sorted(films)), ensure_ascii=False, sort_keys=True), encoding="utf8")
print(len(cinemas),len(films),sum(bool(c[2]) for c in cinemas.values()))
