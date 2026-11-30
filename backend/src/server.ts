import cors from "cors";
import dotenv from "dotenv";
import express, { NextFunction, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { connectDatabase, createTask, deleteTask, getAllTasks, updateTask } from "./db.js";
import { broadcastEvent, getConnectedClientsCount, registerSSEClient } from "./sse.js";
import { COLUMNS, ColumnStatus, Priority } from "./types.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/collaborative_kanban";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:5173";
const ENV_FAILURE_RATE = Number(process.env.SIMULATE_FAILURE_RATE || 0);

app.use(
  cors({
    origin: CORS_ORIGIN.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json());

function maybeSimulateFailure(req: Request, res: Response, next: NextFunction): void {
  const forceFail = req.header("X-Simulate-Failure") === "true";
  const randomFail = ENV_FAILURE_RATE > 0 && Math.random() < ENV_FAILURE_RATE;

  if (forceFail || randomFail) {
    setTimeout(() => {
      res.status(500).json({
        error: "Simulated server failure: unable to persist changes. Rolling back.",
      });
    }, 250);
    return;
  }
  next();
}

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    connectedClients: getConnectedClientsCount(),
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/board", async (_req: Request, res: Response) => {
  try {
    const tasks = await getAllTasks();
    res.json({
      columns: COLUMNS,
      tasks,
    });
  } catch (err) {
    console.error("GET /api/board error:", err);
    res.status(500).json({ error: "Failed to fetch board from database." });
  }
});

app.get("/api/events", (req: Request, res: Response) => {
  const clientId = (req.query.clientId as string) || uuidv4();
  registerSSEClient(clientId, res);
});

app.post("/api/tasks", maybeSimulateFailure, async (req: Request, res: Response) => {
  try {
    const { title, description, priority, assignee, status, position } = req.body as {
      title?: string;
      description?: string;
      priority?: Priority;
      assignee?: string;
      status?: ColumnStatus;
      position?: number;
    };

    if (!title || typeof title !== "string" || !title.trim()) {
      res.status(400).json({ error: "Task title is required." });
      return;
    }

    if (status && !COLUMNS.includes(status)) {
      res.status(400).json({ error: `Invalid status. Must be one of: ${COLUMNS.join(", ")}` });
      return;
    }

    const createdTask = await createTask({
      title,
      description,
      priority,
      assignee,
      status,
      position,
    });

    const originClientId = req.header("X-Client-Id") || undefined;
    const allTasks = await getAllTasks();

    broadcastEvent({
      type: "task:created",
      originClientId,
      timestamp: new Date().toISOString(),
      task: createdTask,
      tasks: allTasks,
    });

    res.status(201).json({ task: createdTask, tasks: allTasks });
  } catch (err) {
    console.error("POST /api/tasks error:", err);
    res.status(500).json({ error: "Failed to create task." });
  }
});

app.patch("/api/tasks/:id", maybeSimulateFailure, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, description, priority, assignee, status, position } = req.body as {
      title?: string;
      description?: string;
      priority?: Priority;
      assignee?: string;
      status?: ColumnStatus;
      position?: number;
    };

    if (title !== undefined && (!title || typeof title !== "string" || !title.trim())) {
      res.status(400).json({ error: "Task title cannot be empty." });
      return;
    }

    if (status !== undefined && !COLUMNS.includes(status)) {
      res.status(400).json({ error: `Invalid status. Must be one of: ${COLUMNS.join(", ")}` });
      return;
    }

    const result = await updateTask(id, {
      title,
      description,
      priority,
      assignee,
      status,
      position,
    });

    if (!result) {
      res.status(404).json({ error: "Task not found." });
      return;
    }

    const originClientId = req.header("X-Client-Id") || undefined;
    const allTasks = await getAllTasks();

    broadcastEvent({
      type: "task:updated",
      originClientId,
      timestamp: new Date().toISOString(),
      task: result.updatedTask,
      tasks: allTasks,
    });

    res.json({ task: result.updatedTask, tasks: allTasks });
  } catch (err) {
    console.error("PATCH /api/tasks/:id error:", err);
    res.status(500).json({ error: "Failed to update task." });
  }
});

app.delete("/api/tasks/:id", maybeSimulateFailure, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { deleted } = await deleteTask(id);

    if (!deleted) {
      res.status(404).json({ error: "Task not found." });
      return;
    }

    const originClientId = req.header("X-Client-Id") || undefined;
    const allTasks = await getAllTasks();

    broadcastEvent({
      type: "task:deleted",
      originClientId,
      timestamp: new Date().toISOString(),
      taskId: id,
      tasks: allTasks,
    });

    res.json({ deletedId: id, tasks: allTasks });
  } catch (err) {
    console.error("DELETE /api/tasks/:id error:", err);
    res.status(500).json({ error: "Failed to delete task." });
  }
});

connectDatabase(MONGODB_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    app.listen(PORT, () => {
      console.log(`MERN Kanban API & SSE server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err);
    process.exit(1);
  });
