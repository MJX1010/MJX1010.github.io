@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo ==============================
echo   Quartz 一键发布
echo ==============================
echo.

for /f %%i in ('git branch --show-current') do set CURRENT_BRANCH=%%i
if /I "%CURRENT_BRANCH%"=="main" (
    echo [ERROR] 请在待合并的发布分支执行，main 受分支保护。
    pause
    exit /b 1
)

echo [STEP] 生成 Unity 知识索引...
python scripts\build_unity_note_index.py
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Unity 知识索引生成失败。
    pause
    exit /b 1
)

echo [STEP] 校验公开源和暂存区...
python scripts\publication_guard.py --sources
if errorlevel 1 exit /b 1

echo [STEP] 执行 Quartz 构建校验...
call npx quartz build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Quartz 构建失败，请先修复后再发布。
    pause
    exit /b 1
)

echo [STEP] 复制收藏中心静态页...
node scripts/publish_collections.mjs
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] 复制收藏中心失败。
    pause
    exit /b 1
)

echo [STEP] 校验待发布页面和实际暂存区...
python scripts\publication_guard.py --artifact public
if errorlevel 1 exit /b 1
python scripts\publication_guard.py --staged
if errorlevel 1 exit /b 1

git diff --cached --quiet --exit-code 2>nul
if %errorlevel% equ 0 (
    echo [INFO] 没有新的已暂存改动，将检查和推送当前发布分支。
) else (
    set "COMMIT_MSG=Publish knowledge base"
    if not "%~1"=="" set "COMMIT_MSG=%~1"
    echo [STEP] 提交改动...
    git commit -m "%COMMIT_MSG%"
    if %errorlevel% neq 0 (
        echo.
        echo [ERROR] git commit 失败，请检查冲突或 Git 配置。
        pause
        exit /b 1
    )
)

echo [STEP] 校验待推送的提交...
python scripts\publication_guard.py --range origin/main..HEAD
if errorlevel 1 exit /b 1

echo [STEP] 推送当前发布分支...
git push --set-upstream origin "HEAD:refs/heads/%CURRENT_BRANCH%"

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] 推送失败，请检查网络、凭据或远程分支状态。
    pause
    exit /b 1
)

echo.
echo [OK] 分支已推送。通过 PR 检查并合并到 main 后，GitHub Actions 会部署。
echo      仓库: https://github.com/MJX1010/MJX1010.github.io
echo      站点: https://mjx1010.github.io
echo.
pause
