@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0" || goto fail

echo 知芽家庭学习馆
echo 请在家中使用这份启动器，确认电脑和手机已连接同一台路由器。
echo.
where docker.exe >nul 2>&1
if errorlevel 1 goto engine
if defined DOCKER_HOST goto context
set "ENGINE_PIPE="
for /f "delims=" %%D in ('docker context inspect --format "{{.Endpoints.docker.Host}}"') do set "ENGINE_PIPE=%%D"
if /i not "%ENGINE_PIPE:~0,8%"=="npipe://" goto context

set "ZHIYA_ARCH="
for /f "delims=" %%D in ('docker info --format "{{.OSType}}/{{.Architecture}}"') do (
    if /i "%%D"=="linux/x86_64" set "ZHIYA_ARCH=amd64"
    if /i "%%D"=="linux/amd64" set "ZHIYA_ARCH=amd64"
    if /i "%%D"=="linux/aarch64" set "ZHIYA_ARCH=arm64"
    if /i "%%D"=="linux/arm64" set "ZHIYA_ARCH=arm64"
)
if not defined ZHIYA_ARCH goto engine
if not exist "zhiya-%ZHIYA_ARCH%.tar" goto unpack
if not exist "content\series\mobile-game-performance.md" goto unpack
if not exist "compose.yaml" goto unpack

echo 正在识别家庭网卡，请稍候…
set "ZHIYA_HOME_IP="
set "CHOOSE_ADDRESS="
for /f "delims=" %%I in ('powershell.exe -NoLogo -NoProfile -NonInteractive -Command "Get-NetIPConfiguration -ErrorAction Stop | Where-Object { $_.NetAdapter.Status -eq 'Up' -and $_.NetAdapter.HardwareInterface -and $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress } | Where-Object { $_ -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } | Sort-Object -Unique"') do (
    if defined ZHIYA_HOME_IP set "CHOOSE_ADDRESS=yes"
    set "ZHIYA_HOME_IP=%%I"
    echo   候选地址 %%I
)
if /i "%~1"=="choose" set "CHOOSE_ADDRESS=yes"
if defined CHOOSE_ADDRESS set "ZHIYA_HOME_IP="
if not defined ZHIYA_HOME_IP set /p "ZHIYA_HOME_IP=请输入上面与手机同网的电脑 IPv4 地址："
powershell.exe -NoLogo -NoProfile -NonInteractive -Command "$ip=$env:ZHIYA_HOME_IP; $parsed=$null; if(-not [Net.IPAddress]::TryParse($ip,[ref]$parsed) -or $parsed.ToString() -ne $ip -or $ip -notmatch '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' -or -not (Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred -IPAddress $ip -ErrorAction SilentlyContinue)) { exit 1 }"
if errorlevel 1 goto address

echo 正在载入离线镜像…
docker load --input "zhiya-%ZHIYA_ARCH%.tar"
if errorlevel 1 goto fail
echo 正在启动家庭学习馆，首次启动需要一点时间…
docker compose --project-name zhiya-home -f compose.yaml up -d --wait --wait-timeout 90 learning
if errorlevel 1 goto fail
docker compose --project-name zhiya-home -f compose.yaml cp learning:/data/family-qr.png ./family-qr.png
if errorlevel 1 goto fail
if not exist "family-qr.png" goto fail

echo 家中电脑 http://127.0.0.1:8787/
echo 两部手机首次连接请分别扫描同目录的 family-qr.png。
start "" "%~dp0family-qr.png"
exit /b 0

:engine
echo 请先打开 Docker Desktop，等待 Linux 容器引擎就绪，再双击 Start.cmd。
goto stop
:context
echo 请先在 Docker Desktop 选择本机的 Linux 容器引擎。
goto stop
:unpack
echo 需要完整解压与这台电脑匹配的安装包，保留镜像文件和 content 目录。
goto stop
:address
echo 地址无效。请在家里的电脑上重新运行 Start.cmd choose，填写本机的内网 IPv4 地址。
goto stop
:fail
echo 启动未完成。请根据上面的错误检查 Docker、家庭网络和端口 8787、8788。
:stop
pause
exit /b 1
