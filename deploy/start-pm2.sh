#!/usr/bin/env bash
set -euo pipefail
umask 077
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$task_root"
if [[ "$(id -un)" != admin1 ]]; then
  echo 'Chạy bằng admin1, không dùng sudo bash hoặc sudo pm2.' >&2; exit 1
fi
mkdir -p "$HOME/.local/state/hoa-lan"
exec 9> "$HOME/.local/state/hoa-lan/deploy.lock"
flock -n 9 || { echo 'Đang có một lần triển khai hoa-lan khác.' >&2; exit 1; }
sudo -v
node scripts/deploy-pm2.js
