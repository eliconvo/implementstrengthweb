"""Keep the original smoke command available after moving coverage to Playwright JS."""
from pathlib import Path
import subprocess

subprocess.run(["node", "tests/accounts.cjs"], cwd=Path(__file__).resolve().parents[1], check=True)
