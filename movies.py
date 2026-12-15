"""Tianjin film directory, independent of a cinema's existing showtimes."""
import json
import re
import subprocess
import time
from pathlib import Path

PATH = Path("docs/movies.json")
EXCLUDE = re.compile("赛事|联赛|锦标赛|世界杯|影院直播|演唱会|音乐会|电竞|体育直播|巡回演出|总决赛|体育比赛")


def fetch(endpoint):
    raw = subprocess.check_output(["curl", "-fsS", "--retry", "2", "--retry-all-errors",
                                   "--max-time", "10", "https://m.maoyan.com/ajax/" + endpoint])
    return json.loads(raw)


def update():
    old = json.loads(PATH.read_text("utf8")) if PATH.exists() else []
    cache = {f["id"]: f for f in old}
    result = {}
    for hot, endpoint, key in [(True, "movieOnInfoList?ci=40", "movieList"),
                               (False, "comingList?ci=40&token=&limit=10", "coming")]:
        page = fetch(endpoint)
        items = {m["id"]: m for m in page[key]}
        if not items:
            raise ValueError("片单为空")
        order = list(dict.fromkeys([*page.get("movieIds", []), *items]))
        missing = [i for i in order if i not in items]
        batches = list(range(0, len(missing), 10))
        for start in batches:
            ids = ",".join(map(str, missing[start:start+10]))
            time.sleep(0.6)
            try:
                data = fetch("moreComingList?ci=40&token=&limit=10&movieIds=" + ids)
                items.update({m["id"]: m for m in data["coming"]})
            except (ValueError, KeyError, subprocess.CalledProcessError):
                if batches.count(start) == 1:
                    batches.append(start)
                    continue
                print("缺页，回退到上次目录", start)
        for mid in order:
            if mid in result:
                continue
            if mid not in items:
                if mid in cache:
                    result[mid] = cache[mid]
                continue
            m = items[mid]
            if EXCLUDE.search(m["nm"]):
                continue
            date = m.get("rt") or ""
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",date):
                date = ""
            poster = m.get("img") or ""
            if not re.match(r"https://p\d+\.pipi\.cn/",poster):
                poster = ""
            wish = m.get("wish")
            if type(wish) is not int or wish < 0:
                wish = cache.get(mid, {}).get("wish")
            result[mid] = dict(id=mid, name=m["nm"], date=date, poster=poster, wish=wish,
                               released=bool(hot and m.get("globalReleased")))
    films = list(result.values())
    if len(films) < max(15, len(old)*0.75):
        raise ValueError("目录不完整，保留原片单")
    PATH.write_text(json.dumps(films,ensure_ascii=False,indent=1)+"\n",encoding="utf8")
    print(len(films), "部电影")


if __name__ == "__main__":
    update()
