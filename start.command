#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
  node launch.mjs
elif [[ -x /opt/homebrew/bin/node ]]; then
  /opt/homebrew/bin/node launch.mjs
else
  print 'Для запуска нужен Node.js 20 или новее: https://nodejs.org/'
  read 'reply?Нажми Enter, чтобы закрыть окно.'
fi
