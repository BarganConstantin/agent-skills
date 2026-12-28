"""The Git commands that the hattrick skill gives: they must do what its text says."""
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1] / "skills" / "hattrick" / "SKILL.md"


class HattrickCommandTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.repo = Path(folder.name) / "repo"
        self.scratch = Path(folder.name) / "scratch"
        self.repo.mkdir()
        self.git("init", "-q", "-b", "main")
        self.base = self.commit("code.txt", "one\n")

    def git(self, *args, cwd=None, ok=(0,)):
        identity = ("-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false")
        result = subprocess.run(["git", *identity, *args], cwd=cwd or self.repo, capture_output=True, text=True)
        self.assertIn(result.returncode, ok, result.stderr)
        return result

    def commit(self, name, text):
        (self.repo / name).write_text(text, encoding="utf-8")
        self.git("add", name)
        self.git("commit", "-q", "-m", name)
        return self.git("rev-parse", "HEAD").stdout.strip()

    def branch(self, name, file, text):
        self.git("checkout", "-q", "-b", name, self.base)
        return self.commit(file, text)

    def documented(self, start, **values):
        """The command of the skill that starts with these words, with its placeholders filled in."""
        lines = [line.strip() for line in SKILL.read_text(encoding="utf-8").splitlines()]
        found = [line for line in lines if line.startswith(start)]
        self.assertEqual(1, len(found), start)
        words = found[0].split()[1:]
        filled = [re.sub(r"<([a-z-]+)>", lambda match: str(values[match[1].replace("-", "_")]), word) for word in words]
        return filled

    def test_the_check_names_the_files_in_conflict(self):
        first, second = self.branch("a", "code.txt", "two\n"), self.branch("b", "code.txt", "three\n")
        result = self.git(*self.documented("git merge-tree", commit_a=first, commit_b=second), ok=(1,))
        self.assertEqual(["code.txt"], result.stdout.split("\n\n")[0].splitlines()[1:])

    def test_the_check_is_silent_for_branches_that_fit(self):
        first, second = self.branch("a", "a.txt", "a\n"), self.branch("b", "b.txt", "b\n")
        result = self.git(*self.documented("git merge-tree", commit_a=first, commit_b=second))
        self.assertEqual(1, len(result.stdout.splitlines()))

    def test_the_join_holds_both_branches_and_moves_neither(self):
        first, second = self.branch("a", "a.txt", "a\n"), self.branch("b", "b.txt", "b\n")
        self.git(*self.documented("git worktree add", scratch_folder=self.scratch, commit_a=first))
        self.git(*self.documented("git -C", scratch_folder=self.scratch, commit_b=second))
        self.assertTrue((self.scratch / "a.txt").exists() and (self.scratch / "b.txt").exists())
        self.assertEqual("HEAD", self.git("rev-parse", "--abbrev-ref", "HEAD", cwd=self.scratch).stdout.strip())
        self.assertEqual([first, second], self.git("rev-parse", "a", "b").stdout.split())


if __name__ == "__main__":
    unittest.main()
