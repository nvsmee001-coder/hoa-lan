#!/usr/bin/env bash
# Build trước, chuyển dữ liệu sau; chỉ thao tác Compose project hoa-lan-shop.
set -euo pipefail
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$task_root"
if [[ ! -f .env ]]; then echo 'Tạo .env theo .env.compose.example trước.' >&2; exit 1; fi
sudo -v
sudo docker compose config --quiet
sudo docker compose config --format json | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const d=JSON.parse(s);if([d.services.database.environment.POSTGRES_PASSWORD,d.services.app.environment.ADMIN_INITIAL_PASSWORD].some(v=>!v||v.startsWith("CHANGE_ME"))){console.error("Hãy điền mật khẩu thật vào .env trước.");process.exit(1);}});'
sudo docker compose config --format json | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const p=JSON.parse(s).services.app.environment.ADMIN_INITIAL_PASSWORD;if(typeof p!=="string"||p.length<4||p.length>200){console.error("ADMIN_INITIAL_PASSWORD cần từ 4 đến 200 ký tự; có thể dùng 1111.");process.exit(1);}});'
sudo docker compose build app internal
sudo docker compose up -d database app
curl --fail --silent --show-error --retry 20 --retry-connrefused --retry-delay 1 --max-time 10 http://127.0.0.1:3202/api/catalog -o /dev/null

task_imported="$(sudo docker compose exec -T database psql -v ON_ERROR_STOP=1 -U hoa_lan_shop -d hoa_lan_shop -Atqc "SELECT count(*) FROM internal_imports WHERE id='legacy-json-v1'")"
if [[ "$task_imported" == 0 ]]; then
  task_data="$(sudo docker compose config --format json | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const v=JSON.parse(s).services.internal.volumes.find(v=>v.target==="/legacy-data");if(!v||v.type!=="bind")process.exit(1);else console.log(v.source);});')"
  if [[ "$task_data" != /* || ! -f "$task_data/catalog.json" || ! -f "$task_data/admin.json" || ! -f "$task_data/quotes.json" ]]; then
    echo 'LEGACY_DATA_DIR không trỏ vào đủ bộ JSON cũ. Không nhập và không tạo kho thay thế.' >&2; exit 1
  fi
  task_existing="$(sudo docker compose exec -T database psql -v ON_ERROR_STOP=1 -U hoa_lan_shop -d hoa_lan_shop -Atqc 'SELECT (SELECT count(*) FROM orders),(SELECT count(*) FROM admin_audit)')"
  if [[ "$task_existing" != '0|0' ]]; then
    echo 'Database đích đã có đơn hoặc chỉnh sửa. Chưa dừng bản cũ; cần đối chiếu trước khi nhập.' >&2; exit 1
  fi
  sudo docker compose run --rm --no-deps internal node -e 'const fs=require("node:fs");for(const n of ["catalog.json","quotes.json","admin.json"])JSON.parse(fs.readFileSync(process.env.DATA_DIR+"/"+n,"utf8"));console.log("Container đã đọc được bộ JSON nguồn.");'
  bash deploy/stop-legacy-internal.sh
  task_backup="$HOME/backups/hoa-lan-common"
  mkdir -p "$task_backup"
  chmod 700 "$task_backup"
  task_archive="$task_backup/json-before-import-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
  tar -czf "$task_archive" -C "$task_data" .
  echo "Đã sao lưu JSON: $task_archive"
  sudo docker compose run --rm --no-deps internal node scripts/import-internal-data.js
fi
sudo docker compose up -d --no-build internal
curl --fail --silent --show-error --retry 20 --retry-connrefused --retry-delay 1 --max-time 10 http://127.0.0.1:3102/api/catalog -o /dev/null
echo 'Hai ứng dụng đã trả 200 trên cổng 3102 và 3202. PostgreSQL chung nằm trong network riêng.'
sudo docker compose ps
