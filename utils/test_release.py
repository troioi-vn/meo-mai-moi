"""Offline release recovery tests. Run python3 -B utils/test_release.py."""

import base64
import contextlib
from datetime import date
from email.message import Message
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import release


HEAD, MAIN, LATER, TAG = (c * 40 for c in "abcd")
VERSION = "v2030.1.2"
REF = "refs/tags/" + VERSION
TITLE = VERSION + " - Remember the cats"
NOTES = "Original text.\n\n- First\n- Second"
RESUME = ["resume", VERSION, "241", "--approved"]


def statuses(sha, checks):
    return dict(sha=sha, statuses=[
        dict(context="ci/woodpecker/" + name, state="success", created_at="after",
             target_url=f"https://ci.example/repos/5/pipeline/{pipeline}/1")
        for name, pipeline in checks
    ])


class Bump(unittest.TestCase):
    def test_push_only_a_bump_branch_and_leave_checkout_on_dev(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "utils").mkdir()
            script = root / "utils/release.sh"
            script.write_bytes(Path(__file__).with_name("release.sh").read_bytes())
            config = root / "backend/config/version.php"
            config.parent.mkdir(parents=True)
            config.write_text("'api' => env('API_VERSION', 'old'),")
            fake = root / "git"
            fake.write_text("""#!/bin/sh
echo "$*" >> calls
case "$*" in
    'branch --show-current') echo dev ;;
    'rev-parse -q --verify '*) exit 1 ;;
    'rev-parse dev'|'rev-parse origin/dev') echo same ;;
esac
""")
            fake.chmod(0o755)
            today = date.today()
            version = f"v{today.year}.{today.month}.1"
            env = {"PATH": tmp + os.pathsep + os.environ["PATH"]}
            subprocess.run(["bash", script, "bump", version], env=env, check=True, capture_output=True)
            self.assertIn(version, config.read_text())
            lines = (root / "calls").read_text().splitlines()
            branch = f"refs/heads/release/bump-{version}"
            self.assertIn(f"switch -c release/bump-{version}", lines)
            self.assertEqual(lines[-2], "switch dev")
            self.assertEqual([line for line in lines if line.startswith("push ")],
                             [f"push --no-follow-tags origin {branch}:{branch}"])

            # Exercise both format checks independently of the current month's next number.
            for suffix, valid in (("9.2", True), ("10.12", True), ("13.1", False),
                                  ("09.1", False), ("10.0", False)):
                candidate = f"v{today.year}.{suffix}"
                with self.subTest(version=candidate):
                    self.assertEqual(bool(re.fullmatch(release.VERSION, candidate)), valid)
                    result = subprocess.run(["bash", script, "bump", candidate], env=env,
                                            capture_output=True, text=True)
                    # Mock Git has no tags, so a valid counter above one reaches the next-number guard.
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("expected" if valid else "not a vYYYY.M.N version", result.stderr)


class Recovery(unittest.TestCase):
    def setUp(self):
        self.env = {"RELEASE_WAIT_TIMEOUT": "0"}
        self.remote = {"refs/heads/dev": LATER, "refs/heads/main": MAIN}
        self.local = ""
        self.annotation = f"{TITLE}\n\n{NOTES}\n"
        self.writes = []
        self.interrupt = None
        self.pr = dict(number=241, title=f"Release {VERSION}", body=NOTES.replace("\n", "\r\n"),
                       merged=True, merge_commit_sha=MAIN, state="closed", draft=False, created_at="a",
                       head=dict(sha=HEAD, ref="dev", repo=dict(full_name=release.REPO)),
                       base=dict(ref="main", repo=dict(full_name=release.REPO)))
        self.deploy = statuses(MAIN, [("push/test", 1077), ("push/deploy-prod", 1077)])
        self.dev = statuses(HEAD, [("push/test", 1075), ("push/deploy-dev", 1075), ("pr/test", 1076)])
        self.payload = dict(event="e2e", phase="finish", source="woodpecker", repo=release.REPO,
                            branch="dev", pipeline_number="1075", commit_sha=HEAD,
                            report_url=f"https://reports.example/dev/1075-{HEAD[:7]}/",
                            deployment_check="true", status="success", passed=112, failed=0,
                            flaky=0, skipped=1, did_not_run=0)
        self.header = self.body = VERSION
        self.releases = []
        self.api_data = {
            "contents/backend/config/version.php": dict(content=base64.b64encode(
                f"    'api' => env('API_VERSION', '{VERSION}'),".encode()).decode()),
            "pulls/241": self.pr, "pulls": [],
            f"commits/{MAIN}/pulls": [self.pr],
            f"commits/{MAIN}": dict(sha=MAIN, parents=[{}, {"sha": HEAD}], commit=dict(tree=dict(sha=HEAD))),
            f"commits/{HEAD}": dict(sha=HEAD, commit=dict(tree=dict(sha=HEAD))),
            f"commits/{HEAD}/status": self.dev,
            f"commits/{MAIN}/status": self.deploy,
            "releases": self.releases,
        }
        self.release = dict(tag_name=VERSION, draft=False, prerelease=False, published_at="now",
                            html_url=f"https://github.com/{release.REPO}/releases/tag/{VERSION}",
                            name=TITLE, body=NOTES)

    def push_tag(self):
        self.remote.update({REF: TAG, REF + "^{}": MAIN})
        self.api_data[f"git/tags/{TAG}"] = dict(sha=TAG, tag=VERSION, message=self.annotation,
                                                object=dict(type="commit", sha=MAIN))

    def run_command(self, *args, data=None):
        if args[:2] == ("git", "remote"):
            return f"https://github.com/{release.REPO}.git"
        if args[:2] == ("git", "ls-remote"):
            return "\n".join(f"{v}\t{k}" for k, v in self.remote.items())
        if args[:2] == ("git", "for-each-ref"):
            return self.local if args[-1] == REF else ""
        if args[:3] == ("git", "cat-file", "tag"):
            return f"object {MAIN}\ntype commit\ntag {VERSION}\ntagger test\n\n{self.annotation}"
        if args[:2] == ("gh", "api"):
            path = args[-1].removeprefix(f"repos/{release.REPO}/").split("?")[0]
            response = self.api_data[path]
            if isinstance(response, Exception):
                raise response
            return json.dumps(response)

        if args[:3] == ("git", "tag", "-a"):
            self.assertEqual(args[3:5], (VERSION, MAIN))
            self.assertEqual(data, self.annotation)
            self.local = TAG
        elif args[:2] == ("git", "push"):
            self.assertEqual(args[2:], ("--no-follow-tags", "origin", f"{TAG}:{REF}"))
            self.assertNotIn(REF, self.remote)
            self.push_tag()
        elif args[:3] == ("gh", "release", "create"):
            self.assertEqual(self.remote[REF], TAG)
            self.assertFalse(self.releases)
            self.assertIn("--verify-tag", args)
            self.assertEqual(args[args.index("--title") + 1], TITLE)
            self.assertEqual(data, NOTES + "\n")
            self.releases.append(self.release)
        elif args[:2] != ("git", "fetch"):
            self.fail(f"unexpected command {args}")
        self.writes.append(args[1])
        if args[1] == self.interrupt:
            raise OSError("lost response")
        return ""

    def read(self, service, path):
        if service == "E2E":
            self.assertEqual(path, f"/dev/1075-{HEAD[:7]}/payload.json")
            return self.payload, None
        self.assertEqual(path, "/api/version")
        headers = Message()
        headers["x-app-version"] = self.header
        return dict(success=True, data=dict(version=self.body)), headers

    def cli(self, *args):
        output = io.StringIO()
        with (patch.object(sys, "argv", ["release.sh", *args]),
              patch.dict(os.environ, self.env, clear=True),
              patch.object(release, "run", self.run_command),
              patch.object(release, "read_json", self.read),
              contextlib.redirect_stdout(output), contextlib.redirect_stderr(output)):
            release.main()
        return output.getvalue()

    def blocked(self):
        with self.assertRaises(release.Blocked):
            self.cli(*RESUME)
        self.assertEqual(self.writes, [])

    def test_discovery_uses_pr_head_after_dev_advanced_and_shows_bump(self):
        self.remote[release.BUMP + "v2030.1.3"] = HEAD
        self.push_tag()
        self.releases.append(self.release)
        output = self.cli("status")
        for text in ("Pending bump", HEAD, MAIN, LATER, "112 passed", "1 skipped", "Already published"):
            self.assertIn(text, output)
        self.cli(*RESUME)
        self.assertEqual(self.writes, [])

    def test_ambiguous_discovery(self):
        self.api_data["pulls"] = [self.pr, dict(self.pr, number=242)]
        with self.assertRaisesRegex(release.Blocked, "ambiguous"):
            self.cli("status")
        self.assertEqual(self.writes, [])

    def test_discovery_ignores_forks_and_deleted_repositories(self):
        unrelated = [dict(self.pr, number=number, state="open", head=dict(ref="dev", repo=repo))
                     for number, repo in enumerate([None, dict(full_name="fork/meo-mai-moi")], 242)]
        self.api_data["pulls"] = unrelated
        self.assertIn("PR #241 merged", self.cli("status"))
        self.remote["refs/heads/dev"] = HEAD
        self.pr.update(merged=False, state="open")
        self.api_data["pulls"].append(self.pr)
        self.assertIn("PR #241 open", self.cli("status"))
        self.assertEqual(self.writes, [])

    def test_open_pr_needs_notes_before_merge_guidance(self):
        self.remote["refs/heads/dev"] = HEAD
        self.pr.update(merged=False, state="open")
        for body in (None, "", " \r\n\t"):
            with self.subTest(body=body), patch.dict(self.pr, body=body):
                with self.assertRaisesRegex(release.Blocked, "release notes"):
                    self.cli("status", VERSION, "241")
        self.assertEqual(self.writes, [])

    def test_live_dev_error_only_blocks_while_dev_is_the_release_head(self):
        self.push_tag()
        read = self.read

        def unavailable_dev(service, path):
            if service == "DEV":
                raise OSError("unavailable")
            return read(service, path)

        with patch.object(self, "read", unavailable_dev):
            self.remote["refs/heads/dev"] = HEAD
            self.blocked()
            self.remote["refs/heads/dev"] = LATER
            self.assertIn("Current dev: unavailable", self.cli(*RESUME))
            self.assertEqual(self.writes, ["release"])

    def test_no_approval_or_unmerged_release(self):
        with self.assertRaises(SystemExit):
            self.cli(*RESUME[:-1])
        self.remote["refs/heads/dev"] = HEAD
        self.pr.update(merged=False, state="open")
        self.assertIn("approval", self.cli("status", VERSION, "241"))
        self.blocked()

    def test_initial_publication_then_repeat(self):
        self.blocked()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "notes"
            path.write_text(NOTES)
            self.env["RELEASE_TITLE"] = TITLE
            self.cli(*RESUME[:-1], str(path), "--approved")
        self.cli(*RESUME)
        self.assertEqual(self.writes, ["fetch", "tag", "push", "release"])

    def test_lost_responses_are_recovered_without_repeating_writes(self):
        self.local = TAG
        for step in ("push", "release"):
            self.interrupt = step
            with self.assertRaisesRegex(OSError, "lost response"):
                self.cli(*RESUME)
        self.cli(*RESUME)
        self.assertEqual(self.writes, ["push", "release"])

    def test_local_tag_after_interruption(self):
        self.local = TAG
        self.cli(*RESUME)
        self.assertEqual(self.writes, ["push", "release"])

    def test_remote_only_tag_recovers_text(self):
        self.push_tag()
        self.cli(*RESUME)
        self.assertEqual(self.writes, ["release"])

    def test_wrong_annotation_or_conflicting_tags(self):
        self.local = TAG
        self.push_tag()
        self.annotation = TITLE + "\n\nWrong"
        self.blocked()
        self.annotation = TITLE + "\n\n" + NOTES
        self.remote[REF] = HEAD
        self.blocked()
        self.remote[REF] = TAG
        del self.remote[REF + "^{}"]
        self.blocked()
        self.remote[REF + "^{}"] = LATER
        self.blocked()

    def test_api_errors_and_drafts_are_not_absence(self):
        self.push_tag()
        for response in (OSError("network"), subprocess.CalledProcessError(1, "gh"), None,
                         [dict(self.release, draft=True)], [dict(self.release, body="unexpected")]):
            self.api_data["releases"] = response
            self.blocked()

    def test_mismatched_or_empty_reports(self):
        self.push_tag()
        for field, value in (("commit_sha", LATER), ("pipeline_number", "1079"), ("branch", "main"),
                             ("deployment_check", "false"), ("failed", 1), ("flaky", 1),
                             ("did_not_run", 1), ("skipped", None), ("passed", 0), ("failed", False)):
            with self.subTest(field=field), patch.dict(self.payload, {field: value}):
                self.blocked()
        del self.payload["failed"]
        self.blocked()

    def test_wrong_merge_or_stale_checks(self):
        self.push_tag()
        for obj, changes in (
            (self.pr["head"], {"ref": "feature"}),
            (self.pr, {"draft": True}),
            (self.pr, {"created_at": "later"}),
            (self.remote, {"refs/heads/main": LATER}),
            (self.api_data[f"commits/{MAIN}"]["parents"][1], {"sha": LATER}),
            (self.api_data[f"commits/{HEAD}"]["commit"]["tree"], {"sha": LATER}),
            (self.dev, {"sha": LATER}),
            (self.dev["statuses"][2], {"state": "failure"}),
            (self.deploy["statuses"][0], {"state": "pending"}),
            (self.deploy["statuses"][1], {"target_url": "https://ci.example/repos/5/pipeline/1078/1"}),
            (self.deploy, {"statuses": []}),
        ):
            with self.subTest(changes=changes), patch.dict(obj, changes):
                self.blocked()

    def test_both_live_values_required(self):
        self.push_tag()
        self.body = "old"
        self.blocked()
        self.body, self.header = VERSION, "old"
        self.blocked()

    def test_wait_for_exact_report(self):
        self.cli("e2e", HEAD)
        with patch.object(self, "read", side_effect=HTTPError("", 404, "missing", {}, None)):
            with self.assertRaisesRegex(release.Blocked, "no browser report"):
                self.cli("e2e", HEAD)


if __name__ == "__main__":
    unittest.main()
