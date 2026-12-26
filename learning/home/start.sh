#!/bin/sh
set -eu
cd "$(dirname "$0")"

die() { echo "$1" >&2; exit 1; }
command -v docker >/dev/null || die "请先启动家庭主机的 Docker。"
case "${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}" in
  unix://*) ;;
  *) die "请使用主机的本地 Docker 引擎。" ;;
esac

case "$(docker info --format '{{.OSType}}/{{.Architecture}}')" in
  linux/amd64|linux/x86_64) ZHIYA_ARCH=amd64 ;;
  linux/arm64|linux/aarch64) ZHIYA_ARCH=arm64 ;;
  *) die "当前 Docker 主机架构不在安装包支持范围内。" ;;
esac

# 自动识别默认路由的地址，多网卡的 NAS 可手动指定家庭接口。
ZHIYA_HOME_IP=${1:-}
if [ -z "$ZHIYA_HOME_IP" ]; then
  if [ "$(uname -s)" = "Darwin" ]; then
    interface=$(route -n get default | awk '/interface:/{print $2; exit}')
    ZHIYA_HOME_IP=$(ipconfig getifaddr "$interface" || true)
  elif command -v ip >/dev/null; then
    interface=$(ip -4 route show default | awk '/default/{for (i=1;i<NF;i++) if ($i=="dev"){print $(i+1); exit}}')
    if [ -n "$interface" ]; then
      ZHIYA_HOME_IP=$(ip -4 -o addr show dev "$interface" scope global | awk '{split($4,a,"/"); print a[1]; exit}')
    fi
  fi
fi
printf '%s\n' "$ZHIYA_HOME_IP" | awk -F. '
  NR > 1 || NF != 4 {exit 1}
  {for(i=1;i<=4;i++) if ($i !~ /^(0|[1-9][0-9]?[0-9]?)$/ || $i>255) exit 1}
  !($1==10 || ($1==192 && $2==168) || ($1==172 && $2>=16 && $2<=31)) {exit 1}
' || die '请执行 sh start.sh 加上本机的家庭 IPv4 地址。'
export ZHIYA_ARCH ZHIYA_HOME_IP
archive="zhiya-$ZHIYA_ARCH.tar"
[ -f "$archive" ] || die "缺少 $archive，请解压对应架构的离线包。"
docker load --input "$archive"
docker compose --project-name zhiya-home -f compose.yaml up -d --wait --wait-timeout 90 learning
docker compose --project-name zhiya-home -f compose.yaml cp learning:/data/family-qr.png ./family-qr.png
printf '手机入口 http://%s:8788/ ，两部手机首次都请扫描同目录的 family-qr.png。\n' "$ZHIYA_HOME_IP"
if [ "$(uname -s)" = "Darwin" ]; then open ./family-qr.png; fi
