#!/bin/sh
# Adds ?v=<version> to the site's CSS and JS URLs in a built copy of the
# site, so browsers fetch every file fresh after a deploy instead of mixing
# a new index.html with old cached scripts (GitHub Pages caches for 10 minutes).
#
# Usage: scripts/stamp-version.sh <site dir> <version>
set -eu
site="$1"
version="$2"
sed -i -e "s#href=\"styles.css\"#href=\"styles.css?v=$version\"#" \
  -e "s#src=\"js/main.js\"#src=\"js/main.js?v=$version\"#" "$site/index.html"
sed -i -E "s#from '(\./[^']+\.js)'#from '\1?v=$version'#" "$site"/js/*.js
