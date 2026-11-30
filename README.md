# Collaborative Kanban Board (MERN Stack)

A real-time collaborative Kanban board built on a **MERN** stack (**MongoDB** via Mongoose, **Express**, **React + TypeScript**, **Node.js**) with **Server-Sent Events (SSE)** for live multi-user updates, optimistic UI updates with automatic rollback, URL-synced search/filters, and conflict-safe real-time event handling.

---

## Tech Stack

- **Database:** MongoDB with Mongoose ODM (auto-seeds sample tasks when the `tasks` collection is empty)
- **Backend:** Node.js, Express, TypeScript
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, `@dnd-kit`, Lucide Icons
- **Real-Time Transport:** Server-Sent Events (`GET /api/events`) with client origin tracking (`X-Client-Id`)

---

## How to Install and Run the Project

### Prerequisites
- **Node.js** v18+ and **npm** v9+
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a **MongoDB Atlas** connection string

### 1. Clone & Configure Environment Variables
```bash
git clone <your-repo-url>
cd collaborative-kanban-board-mern

# Copy environment variable templates
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
Update `MONGODB_URI` in `backend/.env` (or `.env`) if using MongoDB Atlas or a custom host/port.

### 2. Install Dependencies
From the root directory:
```bash
npm run install:all
```

### 3. Run in Development Mode
Start both the Express + MongoDB backend (`http://localhost:4000`) and the React + TypeScript frontend (`http://localhost:5173`) concurrently:
```bash
npm run dev
```
Open `http://localhost:5173` in **two browser tabs or windows** to test real-time collaboration side-by-side.

### Testing Simulated API Failures (Rollback Verification)
- Toggle **"Simulate API Failure"** in the top header bar (sends `X-Simulate-Failure: true` on mutating requests to return `500 Internal Server Error`), or set `SIMULATE_FAILURE_RATE=0.3` in `backend/.env`.

---

## What Is Complete and What Is Not

### Completed
- **Four Fixed Columns in Order:** `Backlog`, `Todo`, `In Progress`, and `Done`, fetched from `GET /api/board`.
- **Full Task CRUD:** Create (`POST /api/tasks`), edit (`PATCH /api/tasks/:id`), and delete (`DELETE /api/tasks/:id`) tasks matching the required `Task` shape (`id`, `title`, `description`, `priority`, `assignee`, `status`, `position`, `updatedAt`) persisted in MongoDB.
- **Drag and Drop:** Reorder tasks within a column and move tasks across columns, persisting `status` and normalized `position` values in MongoDB.
- **Combined Search & Filters:** Title search + priority filter + assignee filter working together (`AND` logic).
- **URL Query State Persistence:** Search (`?q=`), priority (`?priority=`), and assignee (`?assignee=`) stay synced with URL query parameters and restore on refresh.
- **Task Detail Drawer:** Clicking a task opens a slide-over drawer to view and edit `title`, `description`, `priority`, `assignee`, and `status`, or delete the task.
- **Optimistic Updates & Rollback:** Immediate UI changes on drag/drop, create, edit, and delete with state snapshot rollback and error toast alerts when API calls fail.
- **Real-Time Collaboration (`GET /api/events`):** SSE stream pushing `task:created`, `task:updated`, and `task:deleted` events across connected clients without reloading the page.

### Not Included / Out of Scope
- **User Authentication / RBAC:** Assignee names are entered or selected directly without full login/auth flows.
- **Subtasks, Comments & Attachments:** Scoped strictly to the assignment's `Task` model.

---

## How Optimistic Updates and Rollback Are Handled

1. **Snapshot Before Mutation:** Before calling `POST /api/tasks`, `PATCH /api/tasks/:id`, or `DELETE /api/tasks/:id`, the frontend saves a snapshot of current `tasks` and marks the task ID as in-flight (`inFlightRef`).
2. **Immediate UI Update:** Local React state updates right away so drag-and-drop, edits, creations, and deletions feel instant.
3. **Success vs. Failure Resolution:**
   - **On success:** Authoritative tasks from MongoDB replace optimistic state and clear the in-flight marker.
   - **On failure (`4xx`/`5xx`/network error):** State rolls back to the saved snapshot, clears the in-flight marker, and shows an error toast explaining the rollback.

---

## How Real-Time Events Avoid Overwriting Local Changes

1. **Client Origin ID (`X-Client-Id`):** Each browser tab generates a unique `CLIENT_ID` sent on API requests and SSE connections; events with `originClientId === CLIENT_ID` are skipped so a tab doesn't clobber its own local flow.
2. **In-Flight Mutation Lock (`inFlightRef`):** Incoming remote updates for a task currently undergoing a local request are ignored until that request settles.
3. **Active Drawer & Timestamp Guard:**
   - If a task is open in the **Task Detail Drawer** (`selectedTaskIdRef.current === incoming.id`), remote updates do **not** overwrite form inputs while the user types—instead, a banner lets the user choose to load the collaborator's version or save their own changes.
   - For other tasks, `updatedAt` timestamps are compared so stale out-of-order events cannot overwrite newer state.

---

## Coding Agents Used

- **Gemini (AI Coding Assistant):** Used to generate and adapt the MERN (MongoDB/Mongoose, Express, React + TypeScript, Node.js) Kanban board codebase, SSE broadcaster, optimistic rollback logic, and documentation. Reviewed and verified against all assignment requirements.
