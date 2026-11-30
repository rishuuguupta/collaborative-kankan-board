import mongoose, { Document, Schema } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { COLUMNS, ColumnStatus, Priority, Task } from "./types.js";

interface TaskDocument extends Document {
  _id: string;
  title: string;
  description: string;
  priority: Priority;
  assignee: string;
  status: ColumnStatus;
  position: number;
  updatedAt: string;
}

const TaskSchema = new Schema<TaskDocument>(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    assignee: { type: String, default: "" },
    status: { type: String, enum: COLUMNS, default: "Backlog" },
    position: { type: Number, required: true, default: 0 },
    updatedAt: { type: String, required: true },
  },
  {
    versionKey: false,
  }
);

TaskSchema.index({ status: 1, position: 1 });

const TaskModel = mongoose.model<TaskDocument>("Task", TaskSchema);

function toTask(doc: TaskDocument): Task {
  return {
    id: doc._id,
    title: doc.title,
    description: doc.description,
    priority: doc.priority,
    assignee: doc.assignee,
    status: doc.status,
    position: doc.position,
    updatedAt: doc.updatedAt,
  };
}

async function seedIfEmpty(): Promise<void> {
  const count = await TaskModel.countDocuments();
  if (count > 0) return;

  const now = new Date().toISOString();
  const seeds: Task[] = [
    {
      id: uuidv4(),
      title: "Design real-time SSE event protocol",
      description: "Define payload structure for task:created, task:updated, and task:deleted with client origin IDs.",
      priority: "high",
      assignee: "Aarav",
      status: "Done",
      position: 0,
      updatedAt: now,
    },
    {
      id: uuidv4(),
      title: "Implement optimistic drag-and-drop rollback",
      description: "Capture state snapshots prior to PATCH /api/tasks/:id and revert cleanly if server returns 500.",
      priority: "high",
      assignee: "Maya",
      status: "In Progress",
      position: 0,
      updatedAt: now,
    },
    {
      id: uuidv4(),
      title: "Sync search and filter state with URL query params",
      description: "Ensure q, priority, and assignee persist across browser reloads without cluttering history.",
      priority: "medium",
      assignee: "Rohan",
      status: "Todo",
      position: 0,
      updatedAt: now,
    },
    {
      id: uuidv4(),
      title: "Add keyboard shortcuts for quick task creation",
      description: "Allow pressing 'N' outside inputs to focus the new task modal.",
      priority: "low",
      assignee: "Priya",
      status: "Backlog",
      position: 0,
      updatedAt: now,
    },
    {
      id: uuidv4(),
      title: "Conflict resolution banner in Task Detail Drawer",
      description: "Notify active editors when another user modifies the open task remotely instead of clobbering inputs.",
      priority: "medium",
      assignee: "Maya",
      status: "Todo",
      position: 1,
      updatedAt: now,
    },
  ];

  await TaskModel.insertMany(
    seeds.map((s) => ({
      _id: s.id,
      title: s.title,
      description: s.description,
      priority: s.priority,
      assignee: s.assignee,
      status: s.status,
      position: s.position,
      updatedAt: s.updatedAt,
    }))
  );
}

export async function connectDatabase(mongoUri: string): Promise<void> {
  await mongoose.connect(mongoUri);
  await seedIfEmpty();
}

export async function getAllTasks(): Promise<Task[]> {
  const docs = await TaskModel.find({}).sort({ position: 1, updatedAt: 1 }).exec();
  return docs.map(toTask);
}

export async function getTaskById(id: string): Promise<Task | null> {
  const doc = await TaskModel.findById(id).exec();
  return doc ? toTask(doc) : null;
}

async function normalizeColumnPositions(status: ColumnStatus): Promise<void> {
  const docs = await TaskModel.find({ status }).sort({ position: 1, updatedAt: 1 }).exec();
  await Promise.all(
    docs.map((doc, idx) => {
      doc.position = idx;
      return doc.save();
    })
  );
}

export async function createTask(input: {
  title: string;
  description?: string;
  priority?: Priority;
  assignee?: string;
  status?: ColumnStatus;
  position?: number;
}): Promise<Task> {
  const status: ColumnStatus = COLUMNS.includes(input.status as ColumnStatus)
    ? (input.status as ColumnStatus)
    : "Backlog";

  const existingInCol = await TaskModel.find({ status }).sort({ position: 1 }).exec();
  const targetPos =
    typeof input.position === "number"
      ? Math.max(0, Math.min(Math.floor(input.position), existingInCol.length))
      : existingInCol.length;

  const now = new Date().toISOString();
  const id = uuidv4();

  await TaskModel.create({
    _id: id,
    title: input.title.trim(),
    description: (input.description ?? "").trim(),
    priority: (["low", "medium", "high"].includes(input.priority as string)
      ? input.priority
      : "medium") as Priority,
    assignee: (input.assignee ?? "").trim(),
    status,
    position: targetPos - 0.5,
    updatedAt: now,
  });

  await normalizeColumnPositions(status);
  const created = await getTaskById(id);
  return created!;
}

export async function updateTask(
  id: string,
  updates: Partial<Omit<Task, "id" | "updatedAt">>
): Promise<{ updatedTask: Task; affectedTasks: Task[] } | null> {
  const existing = await TaskModel.findById(id).exec();
  if (!existing) return null;

  const oldStatus = existing.status;
  const nextTitle = updates.title !== undefined ? updates.title.trim() : existing.title;
  const nextDescription =
    updates.description !== undefined ? updates.description.trim() : existing.description;
  const nextPriority: Priority =
    updates.priority && ["low", "medium", "high"].includes(updates.priority)
      ? updates.priority
      : existing.priority;
  const nextAssignee =
    updates.assignee !== undefined ? updates.assignee.trim() : existing.assignee;
  const nextStatus: ColumnStatus =
    updates.status && COLUMNS.includes(updates.status) ? updates.status : existing.status;

  const now = new Date().toISOString();
  const statusChanged = nextStatus !== oldStatus;

  existing.title = nextTitle;
  existing.description = nextDescription;
  existing.priority = nextPriority;
  existing.assignee = nextAssignee;
  existing.status = nextStatus;
  existing.updatedAt = now;

  if (typeof updates.position === "number") {
    existing.position = Math.max(0, Math.floor(updates.position)) - 0.5;
  } else if (statusChanged) {
    const destCount = await TaskModel.countDocuments({ status: nextStatus });
    existing.position = destCount;
  }

  await existing.save();

  const colsToNormalize = new Set<ColumnStatus>([oldStatus, nextStatus]);
  for (const col of colsToNormalize) {
    await normalizeColumnPositions(col);
  }

  const updatedDoc = await TaskModel.findById(id).exec();
  const allTasks = await getAllTasks();
  return {
    updatedTask: toTask(updatedDoc!),
    affectedTasks: allTasks,
  };
}

export async function deleteTask(id: string): Promise<{ deleted: boolean; status?: ColumnStatus }> {
  const existing = await TaskModel.findByIdAndDelete(id).exec();
  if (!existing) return { deleted: false };

  await normalizeColumnPositions(existing.status);
  return { deleted: true, status: existing.status };
}
