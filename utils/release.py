"""Read release evidence from the source on every invocation. Called by release.sh."""

import argparse
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import urlopen


VERSION = r"v[0-9]{4}\.(?:[1-9]|1[0-2])\.[1-9][0-9]*"
SHA = r"[0-9a-f]{40}"
BUMP = "refs/heads/release/bump-"
REPO = "troioi-vn/meo-mai-moi"


class Blocked(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Blocked(reason)


def run(*args, data=None):
    return subprocess.run(args, input=data, text=True, stdout=subprocess.PIPE,
                          check=True, timeout=60).stdout


def git(*args, **kwargs):
    return run("git", *args, **kwargs).strip()


def api(path):
    return json.loads(run("gh", "api", "--hostname", "github.com", f"repos/{REPO}/{path}"))


def pages(path):
    # A successful, exhaustive listing also catches drafts. An API error, including
    # a 404 for an inaccessible repo, never means that publication is safe.
    page = 1
    while True:
        items = api(f"{path}?per_page=100&page={page}")
        require(isinstance(items, list), f"invalid {path} list")
        yield from items
        if len(items) < 100:
            return
        page += 1


def check_origin():
    # Git refs and API responses must come from the same repository.
    for options in [[], ["--push"]]:
        url = git("remote", "get-url", "--all", *options, "origin").removesuffix(".git")
        require(url in {prefix + REPO for prefix in (
            "https://github.com/", "git@github.com:", "ssh://git@github.com/")},
            f"expected a single github.com/{REPO} origin")


def refs():
    output = git("ls-remote", "origin", "refs/heads/dev", "refs/heads/main",
                 BUMP + "*", "refs/tags/v*")
    return {name: oid for oid, name in (line.split() for line in output.splitlines())}


def version_at(sha):
    file = api(f"contents/backend/config/version.php?ref={sha}")
    source = base64.b64decode(file["content"]).decode()
    versions = re.findall(rf"^\s*'api' => env\('API_VERSION', '({VERSION})'\),", source, re.M)
    require(len(versions) == 1, f"cannot identify version on {sha}")
    return versions[0]


def release_branches(pr):
    head, base = pr["head"], pr["base"]
    return (head["ref"] == "dev" and base["ref"] == "main"
            and (head["repo"] or {}).get("full_name") == base["repo"]["full_name"] == REPO)


def discover(remote):
    dev, main = remote["refs/heads/dev"], remote["refs/heads/main"]
    current, live = version_at(dev), version_at(main)
    print(f"origin/dev {dev} ({current}), origin/main {main} ({live})")
    opened = list(pages("pulls"))
    local = git("for-each-ref", "--format=%(refname)", BUMP + "*").splitlines()
    for branch in sorted(set(local).union(name for name in remote if name.startswith(BUMP))):
        version = branch.removeprefix(BUMP)
        if version == current or f"refs/tags/{version}" in remote:
            continue
        name = branch.removeprefix("refs/heads/")
        prs = [p["number"] for p in opened if p["base"]["ref"] == "dev"
               and p["head"]["label"] == f"{REPO.split('/')[0]}:{name}"]
        action = f"check bump PR #{prs[0]}" if prs else "open a bump PR into dev with T3"
        if branch not in remote:
            action = "local only, inspect before pushing the bump branch"
        print(f"Pending bump {name}: {action}")

    candidates = [p for p in opened if release_branches(p)]
    if not candidates:
        if current != live:
            print(f"Pending on dev: verify {current} at {dev} including e2e, then open dev → main in T3")
        candidates = [p for p in api(f"commits/{main}/pulls")
                      if p["merge_commit_sha"] == main and release_branches(p)]
    numbers = [p["number"] for p in candidates]
    require(len(numbers) == 1, f"ambiguous or missing release PR {numbers}, use status NEW PR")
    return (current if candidates[0]["state"] == "open" else live), numbers[0]


def read_json(service, path):
    key = f"RELEASE_{service}_URL"
    origin = os.getenv(key, "").rstrip("/")
    require(origin, f"set {key}")
    with urlopen(origin + path, timeout=15) as response:
        require(response.status == 200 and response.url == origin + path,
                f"unexpected {service} response or redirect")
        return json.load(response), response.headers


def live_version(service, version):
    data, headers = read_json(service, "/api/version")
    body, header = data["data"]["version"], headers.get_all("X-App-Version", [])
    print(f"{service} live body {body}, X-App-Version {', '.join(header) or 'missing'}")
    require(data["success"] is True and body == version and header == [version],
            f"{service} live version mismatch")


def checks(sha, contexts, pr_created=None):
    # Combined status returns the latest state per context. Never search the
    # history for an older green run when the current one is pending or red.
    result = api(f"commits/{sha}/status?per_page=100")
    require(result["sha"] == sha, f"wrong CI commit for {sha}")
    pipelines = {}
    problems = []
    for context in contexts:
        rows = [r for r in result["statuses"] if r["context"] == "ci/woodpecker/" + context]
        if len(rows) != 1:
            print(f"{context} missing or ambiguous")
            problems.append(context)
            continue
        row = rows[0]
        if context == "pr/test" and row["created_at"] < pr_created:
            print("pr/test predates this release PR")
            problems.append(context)
        url = urlsplit(row["target_url"] or "")
        match = re.fullmatch(r"(/repos/\d+/pipeline/([1-9]\d*))/\d+/?", url.path)
        print(f"{context} {row['state']}: {row.get('description')} ({row['target_url']})")
        if not match or not url.netloc or url.scheme != "https":
            problems.append(context)
            continue
        pipelines[context] = (url.netloc, match[1], match[2])
        if row["state"] != "success":
            problems.append(context)
    pushes = {p for name, p in pipelines.items() if name.startswith("push/")}
    require(len(pushes) <= 1, "test and deploy refer to different push pipelines")
    return pipelines, problems


def report(sha, pipeline):
    directory = f"/dev/{pipeline}-{sha[:7]}/"
    print(f"Checking {directory}payload.json")
    data, _ = read_json("E2E", directory + "payload.json")
    expected = dict(repo=REPO, branch="dev", event="e2e", phase="finish",
                    source="woodpecker", pipeline_number=pipeline, commit_sha=sha)
    require(all(data[k] == v for k, v in expected.items()), "wrong browser report identity")
    require(urlsplit(data["report_url"]).path == directory, "wrong report path")
    keys = ("passed", "failed", "flaky", "skipped", "did_not_run")
    require(all(type(data[k]) is int and data[k] >= 0 for k in keys), "invalid browser counts")
    print(f"e2e {data['status']} on {sha}, deployment_check={data['deployment_check']}:",
          ", ".join(f"{data[k]} {k}" for k in keys), data["report_url"])
    require(data["deployment_check"] == "true" and data["status"] == "success"
            and data["passed"] > 0 and not (data["failed"] or data["flaky"] or data["did_not_run"]),
            "full browser suite did not pass cleanly")


def wait_e2e(sha):
    require(re.fullmatch(SHA, sha), "provide the full dev SHA")
    deadline = time.monotonic() + int(os.getenv("RELEASE_WAIT_TIMEOUT", "1800"))
    while True:
        pipelines, _ = checks(sha, ["push/deploy-dev"])
        if pipelines:
            try:
                return report(sha, pipelines["push/deploy-dev"][2])
            except HTTPError as exc:
                if exc.code != 404:
                    raise
        remaining = deadline - time.monotonic()
        require(remaining > 0, f"no browser report for {sha}")
        time.sleep(min(30, remaining))


def normalized(text):
    return text.replace("\r\n", "\n").rstrip("\n")


def tag_info(version, merge, remote):
    ref = f"refs/tags/{version}"
    local = git("for-each-ref", "--format=%(objectname)", ref)
    oid = remote.get(ref)
    peeled = remote.get(ref + "^{}")
    print(f"Tag {version}: local {local or 'absent'}, origin {oid or 'absent'}, peeled {peeled}")
    require(not oid or (merge and peeled == merge), "remote tag is lightweight or points elsewhere")
    require(not local or not oid or local == oid, "local and remote tag objects differ")
    if local:
        raw = run("git", "cat-file", "tag", local)
        metadata, message = raw.split("\n\n", 1)
        require(metadata.startswith(f"object {merge}\ntype commit\ntag {version}\n"),
                "wrong local annotated tag")
    elif oid:
        tag = api(f"git/tags/{oid}")
        require(tag["sha"] == oid and tag["tag"] == version and tag["object"]["type"] == "commit"
                and tag["object"]["sha"] == merge, "wrong remote annotated tag")
        message = tag["message"]
    else:
        return None
    title, _, notes = normalized(message).partition("\n\n")
    print(f"Annotated tag on {merge}: {title}")
    return local or oid, title, notes


def published(version):
    matches = [r for r in pages("releases") if r["tag_name"] == version]
    if not matches:
        print(f"GitHub Release {version} absent")
        return None
    require(len(matches) == 1, "multiple GitHub Releases")
    release = matches[0]
    print(f"GitHub Release {release['html_url']}, published {release['published_at']}")
    require(release["draft"] is False and release["prerelease"] is False
            and release["published_at"]
            and release["html_url"] == f"https://github.com/{REPO}/releases/tag/{version}",
            "inspect existing draft, prerelease or unexpected release")
    return release


def validate_notes(version, title, notes, body):
    require(title and "\n" not in title and (title == version or title.startswith(version + " ")),
            "expected a one-line RELEASE_TITLE starting with the release version")
    require(notes.strip() and notes == normalized(body), "notes differ from release PR body")


def verify_publication(release, tag):
    require(tag and release["name"] == tag[1] and normalized(release["body"]) == tag[2],
            "published title or notes differ from annotated tag")


def finish(version, merge, body, tag, notes_file, original):
    ref = f"refs/tags/{version}"
    remote = refs()
    require(remote["refs/heads/main"] == merge and remote.get(ref) == original.get(ref),
            "origin changed during verification, check status")
    if not tag:
        require(notes_file, "first tag needs RELEASE_TITLE and NOTES file")
        title = os.getenv("RELEASE_TITLE", "")
        notes = normalized(Path(notes_file).read_text())
        validate_notes(version, title, notes, body)
        git("fetch", "--no-tags", "origin", merge)
        git("tag", "-a", version, merge, "--cleanup=verbatim", "-F", "-",
            data=f"{title}\n\n{notes}\n")
        tag = tag_info(version, merge, remote)
        require(tag and tag[1:] == (title, notes), "check the new local tag")
    oid, title, notes = tag
    if ref not in remote:
        # No force, no automatic following of unrelated annotated tags.
        git("push", "--no-follow-tags", "origin", f"{oid}:{ref}")
        remote = refs()
    require(remote.get(ref) == oid and remote.get(ref + "^{}") == merge
            and remote["refs/heads/main"] == merge, "origin changed, check status")
    release = published(version)
    if not release:
        remote = refs()
        require(remote.get(ref) == oid and remote["refs/heads/main"] == merge,
                "origin changed before publication, check status")
        run("gh", "release", "create", version, "--repo", f"github.com/{REPO}", "--verify-tag",
            "--latest", "--title", title, "--notes-file", "-", data=notes + "\n")
        release = published(version)
        require(release, "publication unconfirmed, check status")
    verify_publication(release, tag)
    print(f"Verified publication for {version}.")


# Record independent failures so an unavailable report does not hide a published
# release or the state of production. A failed read of required evidence blocks writes.
ERRORS = (Blocked, OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError)


def inspect_release(args, remote, version, number):
    require(re.fullmatch(VERSION, version) and number > 0, "expected vYYYY.M.N and PR number")
    pr = api(f"pulls/{number}")
    head = pr["head"]["sha"]
    merge = pr["merge_commit_sha"] if pr["merged"] is True else None
    state = "merged" if merge else pr["state"]
    print(f"Release {version} PR #{number} {state}, dev head {head}, merge {merge}")
    require(pr["number"] == number and release_branches(pr)
            and pr["title"] == f"Release {version}" and re.fullmatch(SHA, head),
            "expected the same-repository dev → main release PR")
    require(version_at(head) == version, "release head version mismatch")
    require(pr["draft"] is False, "release PR is still a draft")
    if merge:
        require(pr["state"] == "closed", "unexpected merged PR state")
        require(re.fullmatch(SHA, merge), "invalid merge SHA")
        commit = api(f"commits/{merge}")
        require(commit["sha"] == merge and len(commit["parents"]) == 2
                and commit["parents"][1]["sha"] == head, "release head is not the second parent")
        tested = api(f"commits/{head}")
        require(tested["sha"] == head and commit["commit"]["tree"]["sha"] == tested["commit"]["tree"]["sha"],
                "merge tree differs from tested dev head")
    else:
        require(pr["state"] == "open" and remote["refs/heads/dev"] == head, "closed or stale release PR")

    failures = []

    def probe(label, fn, *params):
        try:
            return fn(*params)
        except ERRORS as exc:
            print(f"{label} unverified: {exc}")
            failures.append(label)

    tag = probe("tag", tag_info, version, merge, remote)
    release = probe("GitHub Release", published, version)
    if not (pr.get("body") or "").strip():
        failures.append("release PR body must contain the release notes")
    elif tag:
        probe("annotation", validate_notes, version, *tag[1:], pr["body"])
    if release:
        probe("publication", verify_publication, release, tag)
        if f"refs/tags/{version}" not in remote:
            failures.append("published without remote tag")
    dev = probe("dev CI", checks, head, ["pr/test", "push/test", "push/deploy-dev"], pr["created_at"])
    if dev:
        pipelines, problems = dev
        failures.extend(problems)
        if "push/deploy-dev" in pipelines:
            probe("e2e", report, head, pipelines["push/deploy-dev"][2])
    if remote["refs/heads/dev"] != head:
        print(f"dev has moved to {remote['refs/heads/dev']}, live dev is informational only")
        try:
            live_version("DEV", version)
        except ERRORS as exc:
            print(f"Current dev: {exc}")
    else:
        probe("live dev", live_version, "DEV", version)
    if merge:
        if remote["refs/heads/main"] != merge:
            failures.append("main has moved beyond this release")
        prod = probe("production CI", checks, merge, ["push/test", "push/deploy-prod"])
        if prod:
            failures.extend(prod[1])
        probe("production", live_version, "PROD", version)

    require(not failures, "inspect before continuing: " + ", ".join(failures))
    if not merge:
        print("Next: obtain explicit release approval, then merge the verified head via T3")
        require(args.command != "resume", "resume cannot merge a PR")
    elif release:
        print(f"Already published and verified for {version}.")
    elif args.command == "resume":
        finish(version, merge, pr["body"], tag, args.notes, remote)
    else:
        notes = "" if tag else " NOTES"
        print(f"Next after explicit approval: ./utils/release.sh resume {version} {number}{notes} --approved")
        if not tag:
            print("Set RELEASE_TITLE for the first annotated tag.")


def main():
    parser = argparse.ArgumentParser(prog="./utils/release.sh")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("e2e").add_argument("sha", nargs="?")
    status = commands.add_parser("status")
    status.add_argument("version", nargs="?")
    status.add_argument("pr", type=int, nargs="?")
    resume = commands.add_parser("resume", allow_abbrev=False)
    resume.add_argument("version")
    resume.add_argument("pr", type=int)
    resume.add_argument("notes", nargs="?")
    resume.add_argument("--approved", required=True, action="store_true")
    args = parser.parse_args()
    check_origin()
    if args.command == "e2e":
        return wait_e2e(args.sha or refs()["refs/heads/dev"])
    require(bool(args.version) == (args.pr is not None), "provide both NEW and PR")
    remote = refs()
    version, number = (args.version, args.pr) if args.version else discover(remote)
    inspect_release(args, remote, version, number)


if __name__ == "__main__":
    try:
        main()
    except ERRORS as error:
        sys.exit(f"release: {error}")
