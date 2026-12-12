#!/usr/bin/env bash
# Compatibility entry point: production now uses PM2, not app containers.
set -euo pipefail
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
exec bash "$task_root/deploy/start-pm2.sh"
