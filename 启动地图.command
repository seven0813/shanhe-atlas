#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
if [[ ! -f dist/index.html ]]; then
  npm run build
fi
echo "山河与战图将在默认浏览器中打开。浏览结束后可在本窗口按 Control + C 关闭本地服务。"
npm run preview -- --port 4178 --open
