import hashlib
import json
import os
import re
import subprocess
import unicodedata
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.request import Request, urlopen

TZ = timezone(timedelta(hours=8))
REPO = os.getenv("GITHUB_REPOSITORY", "")
OWNER = REPO.split("/")[0]


def api(path, payload=None):
    headers = {"Authorization": "Bearer " + os.environ["GH_TOKEN"]}
    data = json.dumps(payload).encode() if payload else None
    req = Request(f"https://api.github.com/repos/{REPO}/issues{path}", data, headers)
    with urlopen(req, timeout=20) as r:
        return json.load(r)


def history():
    seen = set()
    page = 1
    while True:
        issues = api(f"?state=all&per_page=100&page={page}")
        for item in issues:
            if item["user"]["login"] == "github-actions[bot]":
                seen.update(re.findall(r"<!-- cinema:([a-f0-9]{32}) -->", item["body"] or ""))
        if len(issues) < 100:
            return seen
        page += 1


def fetch(cid):
    url = f"https://m.maoyan.com/ajax/cinemaDetail?cinemaId={cid}"
    raw = subprocess.check_output(["curl", "-fsS", "--max-time", "20", url])
    data = json.loads(raw)["showData"]
    if str(data["cinemaId"]) != str(cid) or not isinstance(data["movies"], list):
        raise ValueError("影院或排片格式不符")
    print(data["cinemaName"], len(data["movies"]), "部影片")
    return data


def norm(s):
    return "".join(unicodedata.normalize("NFKC", s).casefold().split())


def match(rule, data, now):
    hall = norm(rule.get("hall", ""))
    result = set()
    for film in data["movies"]:
        if norm(film["nm"]) != norm(rule["movie"]):
            continue
        for day in film["shows"]:
            for show in day["plist"]:
                name = norm(show["th"])
                if hall and not re.search((r"(?<!\d)" if hall[0].isdigit() else "") + re.escape(hall), name):
                    continue
                stamp = show["dt"] + " " + show["tm"]
                if datetime.fromisoformat(stamp).replace(tzinfo=TZ) <= now:
                    continue
                if show.get("enterShowSeat") != 1 or show.get("forbiddenTip"):
                    continue
                result.add(stamp + " · " + show["th"])
    return sorted(result)


def main():
    live = bool(REPO and os.getenv("GH_TOKEN"))
    if live and os.getenv("TEST_MAIL") == "true":
        api("", {"title": "排片邮件测试", "body": f"@{OWNER} 这是一条测试通知，未触发任何排片规则。"})
        return
    rules = json.loads(Path(__file__).with_name("rules.json").read_text(encoding="utf-8-sig"))
    if len({r["id"] for r in rules}) != len(rules):
        raise ValueError("规则 id 需要唯一")
    seen = history() if live else set()
    cache, failures = {}, []
    for rule in rules:
        cid = int(rule["cinema"])
        key = hashlib.sha256(json.dumps(rule, sort_keys=True).encode()).hexdigest()[:32]
        if key in seen:
            print(rule["id"], "已提醒")
            continue
        try:
            if cid not in cache:
                cache[cid] = fetch(cid)
            data = cache[cid]
            rows = match(rule, data, datetime.now(TZ))
            print(rule["id"], len(rows), "场", rows[:3])
            if live and rows:
                title = f"《{rule['movie']}》有排片 · {data['cinemaName']} · {rule.get('hall') or '不限厅'}"
                body = f"@{OWNER} 发现 {len(rows)} 场，余座和可售状态以购票页为准。\n\n"
                body += "\n".join("- " + row.replace("@", "＠") for row in rows[:50])
                body += f"\n\n[猫眼选座](https://www.maoyan.com/cinema/{cid})\n\n<!-- cinema:{key} -->"
                api("", {"title": title, "body": body})
        except Exception as exc:
            print(rule["id"], type(exc).__name__, str(exc))
            failures.append(rule["id"])
    if failures:
        raise RuntimeError(f"检查失败 {failures}")


if __name__ == "__main__":
    main()
