# URLx — URL Shortener (GraphQL + Prisma + Auth + Analytics)

A resume-ready URL shortener with a clean React UI, GraphQL API, PostgreSQL (Prisma), JWT auth, rate limiting, and basic click analytics.

---

## ✨ Features

- Short links with optional **custom aliases**
- **Auth**: signup / login with **JWT + bcrypt**, links tied to the owner
- **Alias validation** (3–30 chars, `a–z 0–9 -`; reserved routes blocked)
- **Rate limiting** per GraphQL operation (in-memory)
- **Analytics**: per-day click time series + total clicks
- Redirect logging (`ClickEvent` rows)
- **React UI**: create link, debounced alias check, “Copy” & “Analytics” buttons, login/signup modal

---

## 🧱 Tech Stack

- **Backend:** Node.js, Express, Apollo Server (GraphQL), Prisma ORM, PostgreSQL, bcryptjs, jsonwebtoken
- **Frontend:** React (Vite), Apollo Client, React Router, Recharts
- **Language:** JavaScript (ESM); **TypeScript not required**

---

## 📦 Repo Layout

URLx/
├─ api/ # Node + Apollo Server + Prisma
│ ├─ index.js
│ ├─ prisma/
│ │ └─ schema.prisma
│ └─ .env # you create this (DO NOT COMMIT)
└─ web/ # React + Apollo Client (Vite)
├─ src/
│ ├─ App.jsx
│ ├─ lib/apollo.js
│ └─ components/
└─ .env # you create this (DO NOT COMMIT)


## ✅ Requirements

- **Node.js** ≥ **22.12** (Vite also works on Node ≥ 20.19, but 22.x recommended)
- **npm** (bundled with Node)
- **PostgreSQL** (local Docker or managed provider like **Neon** / **Supabase**)
- **Git**

---

Create a free database at neon.tech.

Copy the connection string (usually ends with ?sslmode=require).

Put it into api/.env as DATABASE_URL=....


Backend Setup
cd api
npm install

# make your real env file
cp .env.example .env
# edit .env to set DATABASE_URL, JWT_SECRET, FRONTEND_ORIGIN

# apply DB schema & generate Prisma client
npx prisma db push
npx prisma generate

# run the server
node index.js


Frontend setup
cd web
npm install

cp .env.example .env
# ensure VITE_API_URL=http://localhost:4000/graphql

npm run dev
