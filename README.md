# StyleDecor – Server

REST API for **StyleDecor**, a smart home & ceremony decoration booking system. It handles users and roles, decoration services, bookings, decorator assignment, the on-site project workflow, Stripe payments and admin analytics.

Live site: https://style-decor-client-kappa.vercel.app
Live API: https://style-decor-server-wine.vercel.app

## Purpose
Local decoration businesses lose customers to walk-in queues and manual scheduling. This API powers online booking, decorator availability, on-site project tracking and payments for StyleDecor.

## Key Features
- Firebase ID-token (JWT) verification on every protected route
- Role-based access: **admin**, **decorator**, **user** (admin/decorator middleware)
- Services CRUD with search by name, category filter, budget range (min–max), sorting and pagination
- Booking create / update / cancel, with time-slot validation and server-side price calculation
- Slot availability by date, based on the number of active decorators
- Admin assigns decorators only after payment, with clash detection for the same date and slot
- Step-by-step project status: Assigned → Planning Phase → Materials Prepared → On the Way to Venue → Setup in Progress → Completed
- Stripe Checkout (BDT); transactions stored with idempotent confirmation
- Decorator earnings summary (40% share) and payment history
- Admin analytics: revenue, monthly revenue, service demand histogram, category demand, status breakdown

## API Overview
| Method | Endpoint | Access |
|---|---|---|
| POST | `/users` | logged in |
| GET | `/users/role`, `/users/profile` | logged in |
| PATCH | `/users/profile` | logged in |
| GET | `/users` | admin |
| PATCH | `/users/:id/make-decorator` | admin |
| GET | `/decorators`, `/decorators/top`, `/availability?date=` | public |
| GET/POST | `/admin/decorators` | admin |
| PATCH/DELETE | `/admin/decorators/:id`, `/admin/decorators/:id/status` | admin |
| GET | `/services`, `/services/featured`, `/services/categories`, `/services/:id` | public |
| POST/PATCH/DELETE | `/services`, `/services/:id` | admin |
| POST | `/bookings` | logged in |
| GET | `/bookings/my`, `/bookings/:id` | logged in |
| PATCH | `/bookings/:id`, `/bookings/:id/cancel` | owner |
| GET | `/admin/bookings` | admin |
| PATCH | `/admin/bookings/:id/assign` | admin |
| GET | `/decorator/projects`, `/decorator/today`, `/decorator/earnings` | decorator |
| PATCH | `/decorator/projects/:id/status` | decorator |
| POST | `/payments/checkout-session` | logged in |
| PATCH | `/payments/confirm?session_id=` | logged in |
| GET | `/payments/my` | logged in |
| GET | `/admin/payments`, `/admin/stats` | admin |
| GET | `/stats/public` | public |

## NPM Packages
| Package | Use |
|---|---|
| express | HTTP server & routing |
| cors | Cross-origin requests from the client |
| dotenv | Environment variables |
| mongodb | Database driver |
| firebase-admin | Verifying Firebase ID tokens (JWT) |
| stripe | Checkout sessions & payment verification |
| nodemon (dev) | Auto reload in development |

## Run Locally
```bash
npm install
cp .env.example .env   # fill in values
npm run seed           # optional: sample services
npm run dev
```
Make an admin after registering on the client:
```bash
node scripts/make-admin.js admin@styledecor.com
```

## Environment Variables
See `.env.example`. All MongoDB, Stripe and Firebase Admin credentials are read from `.env`; none are committed.

## Deploy (Vercel)
`vercel --prod`, then add every `.env` value in the Vercel project settings. Set `CLIENT_URLS` to your live client URL(s), or CORS will block requests.
