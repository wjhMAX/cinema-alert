"""Apply a single owner-authored request against the version shown on mobile."""
import json
import os
import re
from pathlib import Path


def apply(rules, request, revision):
    if request["revision"] != revision:
        raise ValueError("规则已变化，请刷新网页后再试")
    action = request["action"]
    uid = request["id"]
    if not re.fullmatch(r"[\w-]{1,64}", uid):
        raise ValueError("编号无效")
    existing = next((i for i, r in enumerate(rules) if r["id"] == uid), None)
    if (existing is None) != (action == "add"):
        raise ValueError("记录已变化")
    result = list(rules)
    if action == "delete":
        result.pop(existing)
    elif action in ("add", "edit"):
        cid = int(request["cinema"])
        if not 0 < cid < 100000000:
            raise ValueError("影院编号无效")
        row = dict(id=uid, cinema=cid)
        for field in ("movie", "hall"):
            v = request.get(field, "").strip()
            if len(v) > 100 or re.search(r"[\x00-\x1f@<>]", v):
                raise ValueError("片名或厅名无效")
            if v:
                row[field] = v
        if not row.get("movie"):
            raise ValueError("缺少电影")
        if any(r["id"] != uid and all(r.get(k)==row.get(k) for k in ("cinema","movie","hall")) for r in rules):
            raise ValueError("重复的规则")
        if action == "add":
            result.append(row)
        else:
            result[existing] = row
    else:
        raise ValueError("未知操作")
    return result


if __name__ == "__main__":
    import subprocess
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    issue = event["issue"]
    owner = event["repository"]["owner"]["id"]
    if issue["user"]["id"] != owner or event["sender"]["id"] != owner or event["action"] != "opened":
        raise PermissionError()
    req = json.loads(issue["body"].replace("\r\n","\n").split("~~~json\n")[1].split("\n~~~")[0])
    rev = subprocess.check_output(["git","hash-object","rules.json"]).decode().strip()
    path = Path("rules.json")
    rows = apply(json.loads(path.read_text()), req, rev)
    path.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n")
