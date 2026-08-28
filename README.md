# Civic Report

Civic Report is a full-stack civic issue reporting platform where citizens can submit complaints, officers can manage assigned cases, and admins can monitor departments, escalations, analytics, and system activity.

Repository: [sumit253-23/civic_report](https://github.com/sumit253-23/civic_report)  
Live backend: [https://civic-report-zxff.onrender.com](https://civic-report-zxff.onrender.com)

## Overview

The project is split into two applications:

- `frontend/` - React + Vite client
- `backend/` - Node.js + Express + MongoDB API

It supports three roles:

- `citizen` - report issues, track complaints, view notifications, manage profile
- `officer` - handle assigned complaints, update status, add remarks, request escalation
- `admin` - manage officers, citizens, departments, complaints, announcements, notifications, and analytics

## Core Features

- JWT-based authentication
- Role-based route protection for citizens, officers, and admins
- Complaint creation with image upload
- Complaint assignment and status tracking
- Escalation flow for unresolved complaints
- Admin dashboards and analytics
- Notifications and announcements
- Password reset via email
- Profile management with profile image upload
- Real-time support through Socket.IO

## Tech Stack

### Frontend

- React 19
- Vite
- React Router
- Axios
- Tailwind CSS
- Recharts
- Socket.IO Client

### Backend

- Node.js
- Express 5
- MongoDB + Mongoose
- JWT
- bcryptjs
- Multer + Cloudinary
- Nodemailer
- Socket.IO

## Project Structure

```text
civic_report/
├─ frontend/
│  ├─ public/
│  └─ src/
│     ├─ components/
│     ├─ layouts/
│     ├─ pages/
│     │  ├─ admin/
│     │  ├─ auth/
│     │  ├─ citizen/
│     │  └─ officer/
│     ├─ services/
│     └─ utils/
└─ backend/
   └─ src/
      ├─ config/
      ├─ controllers/
      ├─ middleware/
      ├─ models/
      ├─ routes/
      ├─ services/
      ├─ utils/
      └─ validators/
```

## Frontend Routes

### Public

- `/`
- `/login`
- `/signup`
- `/forgot-password`
- `/reset-password/:token`
- `/change-password`

### Citizen

- `/dashboard`
- `/report`
- `/track`
- `/my-complaints`
- `/departments`
- `/notifications`
- `/profile`
- `/settings`
- `/support`

### Officer

- `/officer/dashboard`
- `/officer/complaints`
- `/officer/escalation`
- `/officer/notifications`
- `/officer/reports`
- `/officer/tracking`
- `/officer/profile`
- `/officer/settings`
- `/officer/performance`
- `/officer/feedback`

### Admin

- `/admin/dashboard`
- `/admin/officers`
- `/admin/citizens`
- `/admin/departments`
- `/admin/complaints`
- `/admin/escalations`
- `/admin/analytics`
- `/admin/feedback`
- `/admin/announcements`
- `/admin/notifications`
- `/admin/auditlogs`
- `/admin/profile`
- `/admin/settings`

## API Base URL

Local development:

```text
http://localhost:5000/api
```

Production backend:

```text
https://civic-report-zxff.onrender.com/api
```

Health check:

```text
GET https://civic-report-zxff.onrender.com/
```

## Main API Modules

- `/api/auth`
- `/api/complaints`
- `/api/officer`
- `/api/admin`
- `/api/departments`
- `/api/notifications`
- `/api/announcements`
- `/api/audit-logs`
- `/api/feedback`

## Environment Variables

Create a `.env` file inside `backend/` with:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret

CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

EMAIL_HOST=your_email_host
EMAIL_PORT=587
EMAIL_USER=your_email_user
EMAIL_PASS=your_email_password
EMAIL_FROM=your_sender_email

# Optional: enables AI Issue Analysis during complaint creation
GROQ_API_KEY=your_groq_api_key
# Optional: defaults to openai/gpt-oss-20b
GROQ_MODEL=openai/gpt-oss-20b
# Optional: used only for uploaded civic issue image verification
GROQ_VISION_MODEL=qwen/qwen3.6-27b
GROQ_TIMEOUT_MS=20000
```

Create a `.env` file inside `frontend/` with:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

## AI Issue Analysis

Civic Report uses small, direct AI calls to help officers review new reports and help citizens with common support questions. The AI suggestions do not replace a citizen's chosen category, priority, or department.

### How It Works

1. The citizen submits the existing complaint form.
2. The existing `POST /api/complaints/create` controller sends the complaint description to Groq for category, priority, department suggestion, English summary, and Hindi summary.
3. It sends the already-uploaded civic evidence image URL to Groq's vision model for a relevance check.
4. The backend validates AI values before saving them in MongoDB as `aiCategory`, `aiPriority`, `aiSummary`, `aiSummaryHindi`, and `aiDepartment`.
5. A local MongoDB similarity check looks for recent active reports from the same department and marks likely duplicates.
6. The AI result appears in the existing citizen complaint details screen and admin complaint modal. Citizens can also use the AI Support Assistant on the existing Support page.

For issue analysis, the backend sends only the issue description. Image verification sends the public URL of the evidence image because the image is necessary for that feature. The backend does not send the citizen's name, email, phone number, location, authentication token, or any API secret. The chatbot receives only the logged-in citizen's five most recent complaint IDs, categories, departments, priorities, and statuses.

### AI Output Rules

The AI is asked to choose only from these categories:

- `Road`
- `Garbage`
- `Water`
- `Electricity`
- `Streetlight`
- `Other`

The AI priority is limited to `Low`, `Medium`, `High`, or `Critical`, and department suggestion is limited to `Railway`, `Gram Panchayat`, or `Nagar Nigam`. Groq structured JSON output is requested, and the backend validates the response again before it reaches MongoDB.

### Additional AI Features

- **Image verification:** The uploaded image must be verified as a relevant civic issue before its complaint is saved.
- **AI-generated image protection:** The uploaded image must be classified as an original photo before its complaint is saved. AI-generated, unclear, or unavailable verification results are rejected and the temporary Cloudinary upload is removed.
- **Duplicate detection:** Compares description words and the local address with recent active reports in the same department. It stores a score and never blocks complaint submission.
- **Hindi summary:** Stores an AI-generated Hindi version of the short summary.
- **Department suggestion:** Stores an AI suggestion without overwriting the department chosen by the citizen.
- **AI Support Assistant:** The Support page sends a question and minimal metadata from the citizen's own recent complaints to `POST /api/ai/chat`.

### Failure Handling

Text AI analysis is optional. If its API request fails, the complaint uses the following fallback analysis. Image authenticity is strict: if its AI request fails, the complaint is rejected and must be submitted again when verification is available.

```json
{
  "aiCategory": "Other",
  "aiPriority": "Medium",
  "aiSummary": "AI analysis is unavailable. The complaint will be reviewed by the department."
}
```

This keeps classification resilient while ensuring unverified image evidence is never saved as a complaint.

### API Key Security

Add the Groq key only to `backend/.env`:

```env
GROQ_API_KEY=your_groq_api_key
```

`backend/.gitignore` already excludes `.env`. Do not put this key in the React frontend or any `VITE_` environment variable, because Vite values can be visible in the browser.

## Interview Preparation

### Architecture Explanation

`React issue form -> POST /api/complaints/create -> Express complaint controller -> AI service -> Groq API -> JSON validation -> MongoDB -> existing detail/admin UI`

### Why Use an LLM?

Issue descriptions are free-form text. An LLM can consistently turn that text into a small category, an urgency level, and a short officer-friendly summary without building a separate classifier for each category.

### Why Does AI Run on the Backend?

The backend keeps the Groq API key private, limits the data sent to the provider, validates AI output, and provides a fallback without exposing secrets to the browser.

### Why Not LangChain, RAG, Vector Databases, or Fine-Tuning?

These features use direct HTTP calls with small, fixed inputs and outputs. Direct HTTP calls are easier to understand, have fewer dependencies, and solve the requirement without retrieval or multi-step AI orchestration.

### How Does Structured Output Work?

The request provides a JSON schema with required `category`, `priority`, and `summary` fields. Groq constrains the generated response to that shape. The server still performs local allow-list validation before saving.

### How Are Hallucinations and Invalid Responses Handled?

The prompt restricts category and priority values, the JSON schema restricts the response format, and `aiService.js` validates values again. Any invalid output uses the safe fallback instead of being stored.

### How Are API Keys Secured?

The key is read only from `backend/.env`, which is ignored by Git. React never receives the key.

### What Happens If AI Is Unavailable?

The service catches API, timeout, JSON, and validation errors, returns a fallback, and the normal complaint save continues.

### Limitations

The AI can make imperfect classifications or image checks, duplicate detection is simple word/address similarity rather than semantic search, and no AI suggestion replaces a human officer's judgement.

### Future Improvements

Add officer feedback on AI accuracy, image analysis, duplicate-report detection, and analytics on common issue types after collecting enough reviewed complaints.

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/sumit253-23/civic_report.git
cd civic_report
```

### 2. Install frontend dependencies

```bash
cd frontend
npm install
```

### 3. Install backend dependencies

```bash
cd ../backend
npm install
```

## Run Locally

Start the backend:

```bash
cd backend
npm run dev
```

Start the frontend in another terminal:

```bash
cd frontend
npm run dev
```

Frontend default URL:

```text
http://localhost:5173
```

## Available Scripts

### Frontend

```bash
npm run dev
npm run build
npm run preview
npm run lint
```

### Backend

```bash
npm run dev
npm start
```

## Data Notes

- User roles: `citizen`, `officer`, `admin`
- Complaint departments currently used in the backend model:
  - `Railway`
  - `Gram Panchayat`
  - `Nagar Nigam`
- Complaint statuses include:
  - `Pending`
  - `Assigned`
  - `In Progress`
  - `Resolved`
  - `Rejected`
  - `Escalated`

## Deployment Notes

- Frontend is configured as a Vite app and includes `frontend/vercel.json` for SPA rewrites.
- Backend is deployed on Render at `https://civic-report-zxff.onrender.com`.
- Backend CORS currently allows:
  - `http://localhost:5173`
  - `http://localhost:3000`
  - any `*.vercel.app` domain

## Notes

- The frontend automatically uses `https://civic-report-zxff.onrender.com/api` in production when `VITE_API_BASE_URL` is not set.
- The app includes inactivity-based logout after 10 minutes on protected routes.
- Email delivery requires valid SMTP configuration in the backend environment.

## License

This project is currently unlicensed in the repository metadata.
