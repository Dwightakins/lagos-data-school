"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Plus, Pencil, X } from "lucide-react";

type CourseOption = { id: string; title: string };

type CohortRow = {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  capacity: number | null;
  status: "open" | "in_progress" | "completed";
  enrolled: number;
  cohort_courses: Array<{ course_id: string; courses: { id: string; title: string } | { id: string; title: string }[] | null }>;
};

const STATUS_LABEL: Record<CohortRow["status"], string> = {
  open: "Open for enrollment",
  in_progress: "In progress",
  completed: "Completed",
};

function courseTitles(cohort: CohortRow): string[] {
  return cohort.cohort_courses.map((cc) => {
    const c = cc.courses;
    const course = Array.isArray(c) ? c[0] : c;
    return course?.title ?? "Unknown course";
  });
}

function formatDate(value: string | null): string {
  if (!value) return "Not set";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function CohortsPage() {
  const [cohorts, setCohorts] = useState<CohortRow[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CohortRow | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Form fields
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [capacity, setCapacity] = useState("");
  const [status, setStatus] = useState<CohortRow["status"]>("open");
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function loadCohorts() {
    const res = await fetch("/api/admin/cohorts");
    const d = (await res.json()) as { cohorts?: CohortRow[] };
    setCohorts(d.cohorts ?? []);
    setLoading(false);
  }

  useEffect(() => {
    fetch("/api/admin/cohorts")
      .then((r) => r.json())
      .then((d: { cohorts?: CohortRow[] }) => {
        setCohorts(d.cohorts ?? []);
        setLoading(false);
      });
    fetch("/api/admin/courses")
      .then((r) => r.json())
      .then((d: { courses?: CourseOption[] }) => setCourses(d.courses ?? []));
  }, []);

  function openNew() {
    setEditing(null);
    setName("");
    setStartDate("");
    setEndDate("");
    setCapacity("");
    setStatus("open");
    setCourseIds([]);
    setError("");
    setShowForm(true);
  }

  function openEdit(cohort: CohortRow) {
    setEditing(cohort);
    setName(cohort.name);
    setStartDate(cohort.start_date ?? "");
    setEndDate(cohort.end_date ?? "");
    setCapacity(cohort.capacity?.toString() ?? "");
    setStatus(cohort.status);
    setCourseIds(cohort.cohort_courses.map((cc) => cc.course_id));
    setError("");
    setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Give the cohort a name.");
    if (startDate && endDate && endDate < startDate) return setError("The finish date cannot be before the start date.");

    const payload = {
      name: name.trim(),
      startDate: startDate || null,
      endDate: endDate || null,
      capacity: capacity ? Number(capacity) : null,
      status,
      courseIds,
    };

    setSubmitting(true);
    setError("");
    const res = await fetch(editing ? `/api/admin/cohorts/${editing.id}` : "/api/admin/cohorts", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSubmitting(false);

    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      return setError(d.error ?? "Could not save the cohort.");
    }

    setShowForm(false);
    setLoading(true);
    await loadCohorts();
  }

  function toggleCourse(id: string) {
    setCourseIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  }

  const inputClass = "w-full border border-border rounded-xl px-3 py-2 text-[13px] bg-background focus:outline-none";

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <p className="text-[11px] font-bold text-brand uppercase tracking-[0.28em] mb-1">Admin Panel</p>
          <h1 className="text-[1.75rem] font-bold text-foreground">Cohorts</h1>
          <p className="text-muted-foreground text-[14px] mt-1">
            A cohort has a start and finish date and the courses it runs. Students are placed in a cohort automatically.
          </p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-brand hover:bg-brand/90 text-foreground font-semibold px-4 py-2 rounded-xl text-[13px] transition-colors">
          <Plus className="w-4 h-4" /> New Cohort
        </button>
      </div>

      {showForm && (
        <form onSubmit={save} className="mb-8 bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-foreground">{editing ? `Edit ${editing.name}` : "New cohort"}</h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1">
              <span className="text-[12px] font-semibold text-muted-foreground">Cohort name</span>
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Harmattan 2027" />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-semibold text-muted-foreground">Status</span>
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as CohortRow["status"])}>
                <option value="open">Open for enrollment</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-semibold text-muted-foreground">Start date</span>
              <input type="date" className={inputClass} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-semibold text-muted-foreground">Finish date</span>
              <input type="date" className={inputClass} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] font-semibold text-muted-foreground">Seats (leave empty for no limit)</span>
              <input type="number" min={1} className={inputClass} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-[12px] font-semibold text-muted-foreground">Courses in this cohort</span>
            {courses.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">No courses yet. Create a course first.</p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {courses.map((course) => (
                  <label key={course.id} className="flex items-center gap-2 text-[13px] text-foreground">
                    <input type="checkbox" checked={courseIds.includes(course.id)} onChange={() => toggleCourse(course.id)} />
                    {course.title}
                  </label>
                ))}
              </div>
            )}
          </div>

          {error && <p className="text-[13px] text-red-600">{error}</p>}

          <div className="flex gap-3">
            <button type="submit" disabled={submitting} className="bg-brand hover:bg-brand/90 disabled:opacity-60 text-foreground font-semibold px-4 py-2 rounded-xl text-[13px]">
              {submitting ? "Saving…" : editing ? "Save changes" : "Create cohort"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl text-[13px] text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-muted-foreground text-[14px]">Loading cohorts…</p>
      ) : cohorts.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-10 text-center">
          <CalendarDays className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-foreground font-semibold">No cohorts yet</p>
          <p className="text-muted-foreground text-[13px] mt-1">Create a cohort to start placing students.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {cohorts.map((cohort) => (
            <div key={cohort.id} className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <p className="font-bold text-foreground">{cohort.name}</p>
                <p className="text-[13px] text-muted-foreground">
                  {formatDate(cohort.start_date)} → {formatDate(cohort.end_date)} · {STATUS_LABEL[cohort.status]}
                </p>
                <p className="text-[13px] text-muted-foreground">
                  {cohort.enrolled} enrolled{cohort.capacity ? ` of ${cohort.capacity}` : ""}
                </p>
                <p className="text-[13px] text-foreground">
                  {courseTitles(cohort).length > 0 ? courseTitles(cohort).join(", ") : "No courses attached"}
                </p>
              </div>
              <button onClick={() => openEdit(cohort)} className="flex items-center gap-2 self-start px-3 py-2 rounded-xl border border-border text-[13px] font-semibold hover:bg-muted transition-colors">
                <Pencil className="w-4 h-4" /> Edit
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
