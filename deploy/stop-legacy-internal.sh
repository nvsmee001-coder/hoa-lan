#!/usr/bin/env bash
set -euo pipefail
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
task_pidfile="$HOME/.local/state/hoa-lan/server.pid"
if ! ss -H -ltn 'sport = :3102' | grep -q .; then exit 0; fi
if [[ ! -f "$task_pidfile" ]]; then
  echo '3102 đang dùng nhưng không có PID file. Kiểm tra ss -ltnp; script không kill theo tên.' >&2
  exit 1
fi
task_pid="$(cat "$task_pidfile")"
if [[ ! "$task_pid" =~ ^[1-9][0-9]*$ || ! -d "/proc/$task_pid" ]]; then
  echo 'PID file không còn hợp lệ. Kiểm tra tiến trình giữ cổng 3102.' >&2; exit 1
fi
task_cwd="$(readlink -f "/proc/$task_pid/cwd")"
task_exe="$(readlink -f "/proc/$task_pid/exe")"
task_args="$(tr '\0' ' ' < "/proc/$task_pid/cmdline")"
if [[ "$task_cwd" != "$task_root" || "$(basename "$task_exe")" != node || "$task_args" != *server.js* || "$(stat -c %u "/proc/$task_pid")" != "$(id -u)" ]]; then
  echo 'PID không khớp Node nội bộ trong repo hiện tại. Không dừng tiến trình.' >&2; exit 1
fi
if ! ss -H -ltnp 'sport = :3102' | grep -Fq "pid=$task_pid,"; then
  echo 'PID file không khớp tiến trình đang giữ 3102. Không dừng tiến trình.' >&2; exit 1
fi
if [[ "${1:-}" == --check ]]; then exit 0; fi
kill -TERM "$task_pid"
for task_attempt in {1..20}; do
  if ! ss -H -ltn 'sport = :3102' | grep -q .; then rm -f -- "$task_pidfile"; exit 0; fi
  sleep 1
done
echo 'Cổng 3102 chưa trống. Kiểm tra tiến trình; script không dùng kill -9.' >&2
exit 1
