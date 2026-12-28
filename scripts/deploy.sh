#!/usr/bin/env bash
# Build Word Busters and publish it to https://wordbusters.aws-playground.net
# (S3 bucket behind CloudFront). Usage: npm run deploy
#
# Needs an AWS CLI profile allowed to write the bucket; defaults to
# "claude-code" (sign in with: aws login --profile claude-code).
#
# Caching: files in assets/ have content hashes in their names, so they are
# cached for a year; index.html is never cached, so a new deploy is visible
# at once and no CloudFront invalidation is needed.
set -euo pipefail

BUCKET=word-busters-aws-playground
REGION=eu-west-2
SITE=https://wordbusters.aws-playground.net
export AWS_PROFILE="${AWS_PROFILE:-claude-code}"

cd "$(dirname "$0")/.."

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Warning: uncommitted changes; deploying the working tree as it is." >&2
fi

echo "Checking AWS sign-in ($AWS_PROFILE)..."
aws sts get-caller-identity --query Arn --output text

npm run build

# Assets first, so the new index.html never points at files not yet uploaded.
aws s3 sync dist/assets "s3://$BUCKET/assets" --region "$REGION" \
  --cache-control 'public,max-age=31536000,immutable' --only-show-errors
# Other top-level files (icon, dictionary licence; later the web-app manifest): unhashed names, so a
# short cache. Their types are set explicitly where the CLI might guess wrong.
for f in dist/*; do
  name=$(basename "$f")
  [[ -f "$f" && "$name" != index.html ]] || continue
  case "$name" in
    *.webmanifest) type='application/manifest+json' ;;
    *.svg) type='image/svg+xml' ;;
    *.png) type='image/png' ;;
    *) type='' ;;
  esac
  aws s3 cp "$f" "s3://$BUCKET/$name" --region "$REGION" \
    --cache-control 'public,max-age=86400' ${type:+--content-type "$type"} --only-show-errors
done
aws s3 cp dist/index.html "s3://$BUCKET/index.html" --region "$REGION" \
  --cache-control 'no-cache' --content-type 'text/html; charset=utf-8' --only-show-errors

# Drop old hashed assets the new build no longer uses. Safe for players
# mid-game only after their next page load; saves live on the device, not in assets.
aws s3 sync dist/assets "s3://$BUCKET/assets" --region "$REGION" --delete \
  --cache-control 'public,max-age=31536000,immutable' --only-show-errors

code=$(curl -sS -o /dev/null -w '%{http_code}' "$SITE/")
echo "Deployed $(git rev-parse --short HEAD) to $SITE (HTTP $code)"
