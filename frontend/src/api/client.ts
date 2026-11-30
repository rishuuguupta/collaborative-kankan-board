import { Task } from "../types/task";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api";

export const CLIENT_ID =
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

let simulateFailure = false;

export function setSimulateFailure(value: boolean): void {
  simulateFailure = value;
}

export function getSimulateFailure(): boolean {
  return simulateFailure;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Client-Id": CLIENT_ID,
    ...(options.headers as Record<string, string>),
  };

  if (simulateFailure && options.method && options.method !== "GET") {
    headers["X-Simulate-Failure"] = "true";
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export async function fetchBoard(): Promise<{ columns: string[]; tasks: Task[] }> {
  return request<{ columns: string[]; tasks: Task[] }>("/board");
}

export async function createTaskApi(payload: {
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  assignee: string;
  status: string;
  position?: number;
}): Promise<{ task: Task; tasks: Task[] }> {
  return request<{ task: Task; tasks: Task[] }>("/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateTaskApi(
  id: string,
  payload: Partial<Omit<Task, "id" | "updatedAt">>
): Promise<{ task: Task; tasks: Task[] }> {
  return request<{ task: Task; tasks: Task[] }>(`/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteTaskApi(
  id: string
): Promise<{ deletedId: string; tasks: Task[] }> {
  return request<{ deletedId: string; tasks: Task[] }>(`/tasks/${id}`, {
    method: "DELETE",
  });
}
