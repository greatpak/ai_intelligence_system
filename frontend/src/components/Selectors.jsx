export const LEVELS = [
  { value: "k12", label: "K-12" },
  { value: "college", label: "College" },
  { value: "exam", label: "Exam Prep" },
  { value: "all", label: "All Levels" },
];

export const SUBJECTS = [
  "General",
  "Math",
  "Science",
  "Physics",
  "Chemistry",
  "Biology",
  "History",
  "Geography",
  "English",
  "Literature",
  "Computer Science",
  "Economics",
  "Psychology",
];

export function LevelSelect({ value, onChange, testid = "level-select" }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-bold uppercase tracking-widest text-[#09090B]">Level</label>
      <select
        data-testid={testid}
        className="nb-input font-semibold cursor-pointer"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {LEVELS.map((l) => (
          <option key={l.value} value={l.value}>{l.label}</option>
        ))}
      </select>
    </div>
  );
}

export function SubjectSelect({ value, onChange, testid = "subject-select" }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-bold uppercase tracking-widest text-[#09090B]">Subject</label>
      <select
        data-testid={testid}
        className="nb-input font-semibold cursor-pointer"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {SUBJECTS.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
    </div>
  );
}
