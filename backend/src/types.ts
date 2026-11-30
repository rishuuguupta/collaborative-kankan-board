export type Priority = "low" | "medium" | "high";

export type ColumnStatus = "Backlog" | "Todo" | "In Progress" | "Done";

export const COLUMNS: ColumnStatus[] = ["Backlog", "Todo", "In Progress", "Done"];

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  assignee: string;
  status: ColumnStatus;
  position: number;
  updatedAt: string;
}

export type SSEEventType =
  | "connected"
  | "task:created"
  | "task:updated"
  | "task:deleted"
  | "board:synced";

export interface BoardEvent {
  type: SSEEventType;
  originClientId?: string;
  timestamp: string;
  task?: Task;
  taskId?: string;
  tasks?: Task[];
}
