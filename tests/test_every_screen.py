"""Every Screen: the bundled checker finds planted layout defects and reads profiles."""
import functools
import http.server
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import threading
import unittest

SKILL = pathlib.Path(__file__).resolve().parents[1] / "skills" / "every-screen"
CHECK = SKILL / "scripts" / "check.mjs"
CHROME = [
    os.environ.get("CHROME_PATH", ""),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
]


def node_major():
    node = shutil.which("node")
    if not node:
        return 0
    version = subprocess.run([node, "--version"], capture_output=True, text=True).stdout
    match = re.match(r"v(\d+)", version)
    return int(match[1]) if match else 0


NODE = node_major() >= 22
BROWSER = NODE and any(path and pathlib.Path(path).exists() for path in CHROME)


def check(*args, home=None):
    env = {**os.environ, **({"EVERY_SCREEN_HOME": str(home)} if home else {})}
    return subprocess.run(["node", str(CHECK), *args], capture_output=True, text=True, timeout=120, env=env)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class EveryScreenTests(unittest.TestCase):
    def test_skill_has_no_private_profile_or_host(self):
        self.assertFalse((SKILL / "profiles").exists())
        for path in SKILL.rglob("*"):
            if path.is_file():
                text = path.read_text(encoding="utf-8")
                self.assertNotRegex(text, r"/Users/\w+", path.name)

    @unittest.skipUnless(NODE, "needs Node.js 22+")
    def test_unknown_profile_names_the_known_ones(self):
        with tempfile.TemporaryDirectory() as home:
            profiles = pathlib.Path(home, "profiles")
            profiles.mkdir()
            (profiles / "shop.mjs").write_text("export default {};", encoding="utf-8")
            result = check("missing", home=home)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Known: shop", result.stderr)

    @unittest.skipUnless(BROWSER, "needs Node.js 22+ and Chrome")
    def test_planted_defects_are_found_without_false_alarm(self):
        result = check("--selftest")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("SELFTEST OK", result.stdout)

    @unittest.skipUnless(BROWSER, "needs Node.js 22+ and Chrome")
    def test_profile_checks_each_page_and_writes_sheets(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            page = '<!doctype html><meta name="viewport" content="width=device-width"><h1>{}</h1><a class="go" style="position:absolute;top:{}px">Go</a>'
            (root / "good.html").write_text(page.format("Good", 100), encoding="utf-8")
            (root / "low.html").write_text(page.format("Low", 3000), encoding="utf-8")
            server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=folder))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                (root / "profiles").mkdir()
                (root / "profiles" / "demo.mjs").write_text(
                    "export default { url: 'http://127.0.0.1:%d/good.html', settle: 100,"
                    " firstScreen: { '/good.html': ['.go'], '/low.html': ['.go'] },"
                    " pages: [{ path: '/good.html' }, { path: '/low.html' }] };" % server.server_port,
                    encoding="utf-8",
                )
                result = check("demo", "--devices", "390,1366", "--out", str(root / "out"), home=root)
            finally:
                server.shutdown()
                server.server_close()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("/low.html: below the first screen", result.stdout)
            self.assertNotIn("/good.html: below", result.stdout)
            self.assertEqual(len(list((root / "out").glob("*.jpg"))), 2)


if __name__ == "__main__":
    unittest.main()
