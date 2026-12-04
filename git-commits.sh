#!/usr/bin/env bash
# Creates the server history as small, meaningful commits.
# Run once inside this folder after setting your git name/email:
#   git config --global user.name "Your Name"; git config --global user.email "you@example.com"
#   bash git-commits.sh
set -e
[ -d .git ] || git init -b main
c() { msg="$1"; shift; git add -- "$@"; git commit -q -m "$msg" && echo "✔ $msg"; }

c "chore: initialize express server with package config" package.json .gitignore
c "chore: add environment example and vercel config" .env.example vercel.json
c "feat: add lazy MongoDB connection with collection indexes" config/db.js
c "feat: add shared helpers for paging, steps and time slots" utils/helpers.js
c "feat: verify Firebase JWT and role middleware" middleware/auth.js
c "feat: user registration, role and profile endpoints" routes/users.js
c "feat: decorator listing, availability and admin management" routes/decorators.js
c "feat: services CRUD with search, filters and pagination" routes/services.js
c "feat: booking create, update, cancel and decorator workflow" routes/bookings.js
c "feat: Stripe checkout session and payment confirmation" routes/payments.js
c "feat: admin revenue and demand analytics endpoints" routes/analytics.js
c "feat: wire routes, CORS and error handling in index" index.js
c "chore: add seed script for sample services and make-admin helper" scripts/seed.js scripts/make-admin.js
c "docs: add README with features, endpoints and packages" README.md
git add -A && git commit -q -m "chore: add commit helper script" && echo "✔ done"
git log --oneline | wc -l
