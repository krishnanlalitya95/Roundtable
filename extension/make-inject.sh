#!/bin/sh
set -e
# Builds inject.js: providers.js, stream.js, project-home.js and content.js wrapped in one function, for putting the
# helper into AI tabs that are already open. Wrapped so a second copy in the same tab
# can't clash with names the first copy declared. Run after changing either file.
cd "$(dirname "$0")"
{ echo "// Built by make-inject.sh from providers.js, stream.js, project-home.js and content.js. Don't edit by hand."; echo "(() => {"; cat providers.js; echo; cat stream.js; echo; cat project-home.js; echo; cat content.js; echo "})();"; } > inject.js
