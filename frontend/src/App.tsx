import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import {
  AlertCircle,
  FilterX,
  Plus,
  Radio,
  Search,
  ShieldAlert,
  WifiOff,
} from "lucide-react";
import {
  API_BASE_URL,
  CLIENT_ID,
  createTaskApi,
  deleteTaskApi,
  fetchBoard,
  setSimulateFailure,
  updateTaskApi,
} from "./api/client";
import { CreateTaskModal } from "./components/CreateTaskModal";
import { KanbanColumn } from "./components/KanbanColumn";
import { TaskCard } from "./components/TaskCard";
import { TaskDetailDrawer } from "./components/TaskDetailDrawer";
import { useUrlFilters } from "./hooks/useUrlFilters";
import { BoardEvent, COLUMNS, ColumnStatus, Priority, Task } from "./types/task";

interface ToastMessage {
  id: string;
  text: string;
  type: "error" | "info";
}

export function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [failMode, setFailMode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createDefaultStatus, setCreateDefaultStatus] = useState<ColumnStatus>("Backlog");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [remoteConflictTask, setRemoteConflictTask] = useState<Task | null>(null);

  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null);
  const dragStartSnapshotRef = useRef<Task[] | null>(null);

  const [inFlightIds, setInFlightIds] = useState<Set<string>>(new Set());
  const inFlightRef = useRef<Set<string>>(new Set());
  const selectedTaskIdRef = useRef<string | null>(null);
  selectedTaskIdRef.current = selectedTaskId;

  const { filters, updateFilter, clearFilters } = useUrlFilters();

  const addToast = useCallback((text: string, type: "error" | "info" = "error") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const markInFlight = useCallback((id: string, active: boolean) => {
    const next = new Set(inFlightRef.current);
    if (active) next.add(id);
    else next.delete(id);
    inFlightRef.current = next;
    setInFlightIds(next);
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchBoard()
      .then((data) => {
        if (mounted) {
          setTasks(data.tasks);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          addToast(err.message || "Failed to load board");
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [addToast]);

  useEffect(() => {
    const eventSource = new EventSource(`${API_BASE_URL}/events?clientId=${CLIENT_ID}`);

    eventSource.onopen = () => setSseConnected(true);
    eventSource.onerror = () => setSseConnected(false);

    eventSource.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data) as BoardEvent;
        if (event.type === "connected") {
          setSseConnected(true);
          return;
        }

        if (event.originClientId === CLIENT_ID) {
          return;
        }

        if (event.type === "task:created" && event.task) {
          setTasks((prev) => {
            if (prev.some((t) => t.id === event.task!.id)) return prev;
            return event.tasks ?? [...prev, event.task!];
          });
        } else if (event.type === "task:updated" && event.task) {
          const incoming = event.task;

          if (inFlightRef.current.has(incoming.id)) {
            return;
          }

          if (selectedTaskIdRef.current === incoming.id) {
            setRemoteConflictTask(incoming);
          }

          setTasks((prev) => {
            const incomingMap = new Map((event.tasks ?? [incoming]).map((t) => [t.id, t]));
            return prev.map((localTask) => {
              if (inFlightRef.current.has(localTask.id)) return localTask;
              const remoteVersion = incomingMap.get(localTask.id);
              if (!remoteVersion) return localTask;
              if (new Date(remoteVersion.updatedAt) < new Date(localTask.updatedAt)) {
                return localTask;
              }
              return remoteVersion;
            });
          });
        } else if (event.type === "task:deleted" && event.taskId) {
          if (inFlightRef.current.has(event.taskId)) return;

          if (selectedTaskIdRef.current === event.taskId) {
            setSelectedTaskId(null);
            setRemoteConflictTask(null);
            addToast("The task you were viewing was deleted by another user.", "info");
          }

          setTasks((prev) => prev.filter((t) => t.id !== event.taskId));
        }
      } catch {
        // Ignore malformed frames
      }
    };

    return () => {
      eventSource.close();
    };
  }, [addToast]);

  const handleToggleFailMode = () => {
    const next = !failMode;
    setFailMode(next);
    setSimulateFailure(next);
    addToast(
      next
        ? "Failure simulation ON: mutations will fail and roll back."
        : "Failure simulation OFF: normal API persistence resumed.",
      "info"
    );
  };

  const assignees = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.assignee.trim()) set.add(t.assignee.trim());
    });
    return Array.from(set).sort();
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (query && !t.title.toLowerCase().includes(query)) return false;
      if (filters.priority && t.priority !== filters.priority) return false;
      if (filters.assignee && t.assignee !== filters.assignee) return false;
      return true;
    });
  }, [tasks, filters]);

  const tasksByColumn = useMemo(() => {
    const map: Record<ColumnStatus, Task[]> = {
      Backlog: [],
      Todo: [],
      "In Progress": [],
      Done: [],
    };
    for (const task of filteredTasks) {
      const col = (COLUMNS.includes(task.status as ColumnStatus)
        ? task.status
        : "Backlog") as ColumnStatus;
      map[col].push(task);
    }
    for (const col of COLUMNS) {
      map[col].sort((a, b) => a.position - b.position);
    }
    return map;
  }, [filteredTasks]);

  const handleCreateTask = async (payload: {
    title: string;
    description: string;
    priority: Priority;
    assignee: string;
    status: ColumnStatus;
  }) => {
    const tempId = `temp-${Date.now()}`;
    const colTasks = tasks.filter((t) => t.status === payload.status);
    const optimisticTask: Task = {
      id: tempId,
      title: payload.title,
      description: payload.description,
      priority: payload.priority,
      assignee: payload.assignee,
      status: payload.status,
      position: colTasks.length,
      updatedAt: new Date().toISOString(),
    };

    const snapshot = [...tasks];
    markInFlight(tempId, true);
    setTasks((prev) => [...prev, optimisticTask]);

    try {
      const res = await createTaskApi(payload);
      markInFlight(tempId, false);
      setTasks(res.tasks);
    } catch (err: any) {
      markInFlight(tempId, false);
      setTasks(snapshot);
      addToast(err.message || "Failed to create task. Rolled back.");
    }
  };

  const handleUpdateTask = async (
    id: string,
    updates: Partial<Omit<Task, "id" | "updatedAt">>
  ) => {
    const snapshot = [...tasks];
    markInFlight(id, true);

    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, ...updates, updatedAt: new Date().toISOString() }
          : t
      )
    );

    try {
      const res = await updateTaskApi(id, updates);
      markInFlight(id, false);
      setTasks(res.tasks);
      setRemoteConflictTask(null);
    } catch (err: any) {
      markInFlight(id, false);
      setTasks(snapshot);
      addToast(err.message || "Failed to update task. Rolled back.");
    }
  };

  const handleDeleteTask = async (id: string) => {
    const snapshot = [...tasks];
    markInFlight(id, true);
    setTasks((prev) => prev.filter((t) => t.id !== id));

    try {
      const res = await deleteTaskApi(id);
      markInFlight(id, false);
      setTasks(res.tasks);
    } catch (err: any) {
      markInFlight(id, false);
      setTasks(snapshot);
      addToast(err.message || "Failed to delete task. Rolled back.");
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id);
    if (task) {
      setActiveDragTask(task);
      dragStartSnapshotRef.current = tasks.map((t) => ({ ...t }));
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const activeTask = tasks.find((t) => t.id === activeId);
    if (!activeTask) return;

    const isOverColumn = COLUMNS.includes(overId as ColumnStatus);
    const overTask = tasks.find((t) => t.id === overId);

    const targetStatus: ColumnStatus = isOverColumn
      ? (overId as ColumnStatus)
      : overTask
      ? (overTask.status as ColumnStatus)
      : (activeTask.status as ColumnStatus);

    if (activeTask.status !== targetStatus) {
      setTasks((prev) => {
        const updated = prev.map((t) =>
          t.id === activeId ? { ...t, status: targetStatus } : t
        );
        const result: Task[] = [];
        for (const col of COLUMNS) {
          const colItems = updated
            .filter((t) => t.status === col)
            .sort((a, b) => a.position - b.position);
          colItems.forEach((item, idx) => {
            result.push({ ...item, position: idx });
          });
        }
        return result;
      });
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragTask(null);

    const snapshot = dragStartSnapshotRef.current;
    dragStartSnapshotRef.current = null;

    if (!over || !snapshot) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const currentTask = tasks.find((t) => t.id === activeId);
    const originalTask = snapshot.find((t) => t.id === activeId);
    if (!currentTask || !originalTask) return;

    const targetStatus = currentTask.status as ColumnStatus;
    const colTasks = tasks
      .filter((t) => t.status === targetStatus)
      .sort((a, b) => a.position - b.position);

    const oldIndex = colTasks.findIndex((t) => t.id === activeId);
    const overIndex = colTasks.findIndex((t) => t.id === overId);

    let reorderedCol = colTasks;
    if (oldIndex !== -1 && overIndex !== -1 && oldIndex !== overIndex) {
      reorderedCol = arrayMove(colTasks, oldIndex, overIndex);
    }

    const finalPosition = reorderedCol.findIndex((t) => t.id === activeId);

    setTasks((prev) => {
      const others = prev.filter((t) => t.status !== targetStatus);
      const indexedCol = reorderedCol.map((item, idx) => ({
        ...item,
        position: idx,
        updatedAt: item.id === activeId ? new Date().toISOString() : item.updatedAt,
      }));
      return [...others, ...indexedCol];
    });

    if (
      originalTask.status === targetStatus &&
      originalTask.position === finalPosition
    ) {
      return;
    }

    markInFlight(activeId, true);
    try {
      const res = await updateTaskApi(activeId, {
        status: targetStatus,
        position: finalPosition,
      });
      markInFlight(activeId, false);
      setTasks(res.tasks);
    } catch (err: any) {
      markInFlight(activeId, false);
      setTasks(snapshot);
      addToast(err.message || "Failed to move task. Reverted to previous position.");
    }
  };

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const hasActiveFilters = Boolean(
    filters.search || filters.priority || filters.assignee
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white shadow-sm">
              K
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                Collaborative Kanban Board (MERN)
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                {sseConnected ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                    <Radio className="h-3.5 w-3.5 animate-pulse" />
                    Live Sync Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                    <WifiOff className="h-3.5 w-3.5" />
                    Reconnecting...
                  </span>
                )}
                <span>•</span>
                <span>{tasks.length} total tasks</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleFailMode}
              title="Simulate 500 API errors to verify optimistic rollback"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                failMode
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              {failMode ? "API Failure Mode: ON" : "Simulate API Failure"}
            </button>

            <button
              type="button"
              onClick={() => {
                setCreateDefaultStatus("Backlog");
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 bg-slate-50/70">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
                placeholder="Search tasks by title..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <select
              aria-label="Filter by priority"
              value={filters.priority}
              onChange={(e) => updateFilter("priority", e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              <option value="">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>

            <select
              aria-label="Filter by assignee"
              value={filters.assignee}
              onChange={(e) => updateFilter("assignee", e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              <option value="">All Assignees</option>
              {assignees.map((person) => (
                <option key={person} value={person}>
                  {person}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <FilterX className="h-3.5 w-3.5" />
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {COLUMNS.map((col) => (
              <div
                key={col}
                className="h-[520px] animate-pulse rounded-xl border border-slate-200 bg-slate-200/50 p-4"
              />
            ))}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              {COLUMNS.map((status) => (
                <KanbanColumn
                  key={status}
                  status={status}
                  tasks={tasksByColumn[status]}
                  inFlightIds={inFlightIds}
                  onSelectTask={(task) => {
                    setRemoteConflictTask(null);
                    setSelectedTaskId(task.id);
                  }}
                  onAddTaskInColumn={(colStatus) => {
                    setCreateDefaultStatus(colStatus);
                    setIsCreateOpen(true);
                  }}
                />
              ))}
            </div>

            <DragOverlay>
              {activeDragTask ? (
                <TaskCard task={activeDragTask} onClick={() => {}} isOverlay />
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </main>

      <CreateTaskModal
        isOpen={isCreateOpen}
        defaultStatus={createDefaultStatus}
        onClose={() => setIsCreateOpen(false)}
        onCreate={handleCreateTask}
      />

      <TaskDetailDrawer
        task={selectedTask}
        remoteConflictTask={remoteConflictTask}
        onAcceptRemote={(remoteTask) => {
          setTasks((prev) =>
            prev.map((t) => (t.id === remoteTask.id ? remoteTask : t))
          );
          setRemoteConflictTask(null);
        }}
        onClose={() => {
          setSelectedTaskId(null);
          setRemoteConflictTask(null);
        }}
        onSave={handleUpdateTask}
        onDelete={handleDeleteTask}
      />

      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm shadow-lg ${
              toast.type === "error"
                ? "border-rose-200 bg-rose-600 text-white"
                : "border-slate-700 bg-slate-800 text-white"
            }`}
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{toast.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
