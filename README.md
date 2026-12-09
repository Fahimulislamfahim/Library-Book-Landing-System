# Library Book Lending System

Full-stack library book lending system with role-based access (`User` and `admin`).

## Structure

- `backend/` — Node.js, Express, Prisma (SQLite), JWT authentication, and database seed script
- `frontend/` — React + Vite client application

## Quick Start

### Backend
```bash
cd backend
npm install
npx prisma db push
npm run seed
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
