import React from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { ColumnStatus, Task } from "../types/task";
import { TaskCard } from "./TaskCard";

interface KanbanColumnProps {
  status: ColumnStatus;
  tasks: Task[];
  inFlightIds: Set<string>;
  onSelectTask: (task: Task) => void;
  onAddTaskInColumn: (status: ColumnStatus) => void;
}

const COLUMN_ACCENT: Record<ColumnStatus, string> = {
  Backlog: "bg-slate-500",
  Todo: "bg-blue-500",
  "In Progress": "bg-amber-500",
  Done: "bg-emerald-500",
};

export const KanbanColumn: React.FC<KanbanColumnProps> = ({
  status,
  tasks,
  inFlightIds,
  onSelectTask,
  onAddTaskInColumn,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: {
      type: "Column",
      status,
    },
  });

  return (
    <div
      className={`flex flex-col rounded-xl border bg-slate-100/80 transition-colors min-h-[540px] max-h-[calc(100vh-220px)] ${
        isOver ? "border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-200" : "border-slate-200/90"
      }`}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 bg-white/60 rounded-t-xl">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${COLUMN_ACCENT[status]}`} />
          <h2 className="text-sm font-semibold text-slate-800">{status}</h2>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {tasks.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAddTaskInColumn(status)}
          title={`Add task to ${status}`}
          className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={setNodeRef}
        className="flex-1 overflow-y-auto p-3 space-y-2.5"
      >
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              isInFlight={inFlightIds.has(task.id)}
              onClick={onSelectTask}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400">
            Drop tasks here or click +
          </div>
        )}
      </div>
    </div>
  );
};
