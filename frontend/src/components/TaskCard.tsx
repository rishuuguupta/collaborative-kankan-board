import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, User, Clock } from "lucide-react";
import { Task } from "../types/task";

interface TaskCardProps {
  task: Task;
  isInFlight?: boolean;
  onClick: (task: Task) => void;
  isOverlay?: boolean;
}

const PRIORITY_BADGE: Record<Task["priority"], string> = {
  high: "bg-rose-100 text-rose-800 border-rose-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  isInFlight = false,
  onClick,
  isOverlay = false,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: "Task",
      task,
    },
    disabled: isOverlay,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isDragging && !isOverlay) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="h-28 rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/50"
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => onClick(task)}
      className={`group relative rounded-lg border bg-white p-3.5 shadow-sm transition-all cursor-pointer select-none ${
        isOverlay
          ? "rotate-2 shadow-xl border-indigo-400 ring-2 ring-indigo-200"
          : "border-slate-200 hover:border-indigo-300 hover:shadow-md"
      } ${isInFlight ? "opacity-75 ring-1 ring-indigo-300" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${
            PRIORITY_BADGE[task.priority]
          }`}
        >
          {task.priority}
        </span>

        <button
          type="button"
          aria-label="Drag task"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="rounded p-1 text-slate-400 opacity-60 hover:bg-slate-100 hover:text-slate-600 group-hover:opacity-100 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </div>

      <h3 className="mt-2 text-sm font-semibold text-slate-900 line-clamp-2">
        {task.title}
      </h3>

      {task.description && (
        <p className="mt-1 text-xs text-slate-500 line-clamp-2">
          {task.description}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
        <div className="flex items-center gap-1.5 truncate">
          <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span className="truncate font-medium text-slate-700">
            {task.assignee || "Unassigned"}
          </span>
        </div>

        <div className="flex items-center gap-1 text-[11px] text-slate-400 shrink-0">
          {isInFlight ? (
            <span className="text-indigo-600 font-medium animate-pulse">Saving...</span>
          ) : (
            <>
              <Clock className="h-3 w-3" />
              <span>
                {new Date(task.updatedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
