#!/bin/bash
set -eu
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null || ! python3 -c 'import sys; sys.exit(sys.version_info<(3,10))'; then
  echo "Installer Python 3.10 eller nyere fra python.org og start på nytt."
  exit 1
fi
if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
fi
if ! .venv/bin/python -c 'import cryptography, webauthn; assert webauthn.__version__ == "2.8.0"; assert (46,0,6)<=tuple(map(int,cryptography.__version__.split(".")))<(51,)' 2>/dev/null; then
  .venv/bin/python -m pip install -r requirements.txt
fi
export POCKET_OPEN=1
exec .venv/bin/python server.py
