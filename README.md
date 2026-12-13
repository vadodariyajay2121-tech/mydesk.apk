# MyDesk — Cross-Platform Indian Taxation & TDS/TCS Compliance Suite

## Structure
- `frontend/index.html`: Responsive Web / PWA UI (Tailwind + Chart.js + JSZip + jsPDF)
- `backend/server.js`: Node.js + Express API with JWT session revocation, Nodemailer login alerts & TRACES ZIP-to-PDF processing
- `database/schema.sql`: PostgreSQL / Supabase schema (`users`, `login_logs`, `conversion_jobs`, `compliance_tasks`)
- `desktop/`: Electron wrapper for Windows/macOS
- `mobile/`: Capacitor config for Android APK

## Quick Start
1. **Database:** Run `database/schema.sql` in PostgreSQL or Supabase SQL Editor.
2. **Backend:** `cd backend && npm install && DATABASE_URL=... JWT_SECRET=... npm start`
3. **Desktop (Electron):** `cd desktop && npm install && npm start`
4. **Android (Capacitor):** `npx cap add android && npx cap sync && npx cap open android`
