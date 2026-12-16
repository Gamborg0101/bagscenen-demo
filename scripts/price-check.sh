#!/usr/bin/env bash
# The webshop price check (docs/administration-workflow.md). The shop needs a staff login (single sign-on), so
# no server logs in: Claude Code runs this on ADMIN's Mac, with a Chrome tab where ADMIN is logged in to the shop.
#   scripts/price-check.sh prepare        prints the JavaScript to run in that tab (parser + catalog from Bagscenen)
#   scripts/price-check.sh report <text>  sends the tab's result to Bagscenen and prints what changed
# Config in ~/.config/bagscenen/: price-check-key (a key from Profil, ADMIN only) and price-check-url
# (Bagscenen's address; default http://localhost:3001, the local test server (scripts/test-server.sh)).
set -euo pipefail
dir=$(cd "$(dirname "$0")" && pwd)
conf="${PRICE_CHECK_CONFIG:-$HOME/.config/bagscenen}"
url=$(cat "$conf/price-check-url" 2>/dev/null || echo "http://localhost:3001")

# The key goes to curl in a header file (mode 600), never on its command line, where `ps` would show it.
auth=""
load_key() {
  auth=$(mktemp "${TMPDIR:-/tmp}/price-check.XXXXXX")
  trap 'rm -f "$auth"' EXIT
  chmod 600 "$auth"
  local key
  key=$(cat "$conf/price-check-key") || exit 1
  printf 'Authorization: Bearer %s\n' "$key" >"$auth"
}

case "${1:-}" in
  prepare)
    load_key
    items=$(curl -sS --fail-with-body -H @"$auth" "$url/api/hjaelper/katalog" | jq -c '[.items[] | {code, webshopPath, option}]')
    cat "$dir/price-check/shop-page.js"
    ITEMS="$items" python3 -I -c 'import os,sys; sys.stdout.write(open(sys.argv[1]).read().replace("__ITEMS__", os.environ["ITEMS"]))' "$dir/price-check/runner.js"
    ;;
  report)
    compact="${2:?give the text the shop tab returned}"
    # The tab's result may come back quoted ("…" or '…') and with stray whitespace around it.
    compact=$(printf '%s' "$compact" | sed -E "1s/^[[:space:]\"']+//; \$s/[[:space:]\"']+\$//")
    value='([0-9]+|nopage|noopt|noprice)'
    if [[ "$compact" =~ ^error:(login|notfound)$ ]]; then
      echo "Webshoppen viste ikke produkterne ($compact, logget ud?). Intet sendt til Bagscenen." >&2
      exit 2
    fi
    if ! [[ "$compact" =~ ^[A-Z0-9_]+:$value(,[A-Z0-9_]+:$value)*$ ]]; then
      echo "Svaret fra webshop-fanen har ikke det forventede format (KODE:pris,KODE:nopage,…). Intet sendt til Bagscenen." >&2
      exit 1
    fi
    # "CODE:70500,CODE:nopage,…" → the JSON the price endpoint takes.
    report=$(jq -Rc 'split(",") | map(split(":") | {code: .[0], v: .[1]}) | {items: map({
        code,
        found: (.v != "nopage"),
        optionFound: (if .v == "noopt" then false elif .v == "nopage" then null else null end),
        priceOre: (.v | tonumber? // null)
      })}' <<<"$compact")
    jq -e '.items | length > 0' >/dev/null <<<"$report"
    load_key
    curl -sS --fail-with-body -H @"$auth" -H "Content-Type: application/json" --data-binary @- "$url/api/hjaelper/priser" <<<"$report"
    echo
    ;;
  *)
    echo "usage: $0 prepare | report <json>" >&2
    exit 1
    ;;
esac
