#!/usr/bin/env bash
set -euo pipefail
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
task_available='/etc/nginx/sites-available/dathoa-app'
task_enabled='/etc/nginx/sites-enabled/dathoa-app'
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:3202/api/catalog -o /dev/null
sudo -v
task_config="$(sudo nginx -T 2>&1)"
if printf '%s\n' "$task_config" | grep -Eq '(^|[[:space:]])dathoa\.smee\.vn([[:space:];]|$)'; then
  if sudo grep -Eq 'server_name[^;]*dathoa\.smee\.vn' /etc/nginx/sites-enabled/default; then
    task_node="$(command -v node)"
    sudo "$task_node" "$task_root/scripts/repair-dathoa-proxy.js"
    curl --fail --silent --show-error --max-time 10 --resolve 'dathoa.smee.vn:443:127.0.0.1' https://dathoa.smee.vn/api/catalog -o /dev/null
    echo 'HTTPS dathoa đã proxy sang app. Giữ nguyên chứng chỉ hiện có; không cần chạy lại Certbot.'
    exit 0
  fi
  echo 'Đã có cấu hình dathoa.smee.vn. Đối chiếu vhost hiện tại, không tạo bản trùng.' >&2; exit 1
fi
if sudo test -e "$task_available" || sudo test -L "$task_available" || sudo test -e "$task_enabled" || sudo test -L "$task_enabled"; then
  echo 'Tên file dathoa-app đã tồn tại. Không ghi đè.' >&2; exit 1
fi
sudo install -m 644 "$task_root/deploy/dathoa.smee.vn.nginx.conf" "$task_available"
sudo ln -s "$task_available" "$task_enabled"
if ! sudo nginx -t; then
  sudo rm -f -- "$task_enabled" "$task_available"
  echo 'Nginx không hợp lệ, đã bỏ đúng hai file vừa tạo; chưa reload.' >&2; exit 1
fi
sudo systemctl reload nginx
curl --fail --silent --show-error -H 'Host: dathoa.smee.vn' http://127.0.0.1/api/catalog -o /dev/null
echo 'Vhost HTTP đã đúng. Hoàn tất HTTPS: sudo certbot --nginx -d dathoa.smee.vn --redirect'
