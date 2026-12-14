import React, { useMemo } from "react";
import { Check, Sparkles, ArrowRight } from "lucide-react";
import { CAREER_TRACKS, INTEREST_KEYWORDS } from "../services/skillGapEngine";

const OptionalCompetencySelector = ({
  selectedPaths = [],
  interestKeywords = [],
  selectedSkills = [],
  onChange,
  onSkipToResults,
}) => {
  const selectedIds = useMemo(
    () => new Set(selectedSkills.map((s) => (typeof s === "string" ? s : s.id))),
    [selectedSkills]
  );

  // Deduplicate relevant competencies for the chosen paths (or all paths if none chosen)
  const relevantCompetencies = useMemo(() => {
    const pathSet = new Set(selectedPaths);
    if (pathSet.size === 0 && interestKeywords.length > 0) {
      INTEREST_KEYWORDS.forEach((kw) => {
        if (interestKeywords.includes(kw.id)) {
          kw.paths.forEach((p) => pathSet.add(p));
        }
      });
    }

    const relevantTracks =
      pathSet.size > 0
        ? CAREER_TRACKS.filter((t) => pathSet.has(t.path_id))
        : CAREER_TRACKS;

    const seen = new Set();
    const list = [];
    relevantTracks.forEach((track) => {
      (track.core_competencies || []).forEach((comp) => {
        if (!seen.has(comp.id)) {
          seen.add(comp.id);
          list.push({ ...comp, trackName: track.name });
        }
      });
    });
    return list;
  }, [selectedPaths, interestKeywords]);

  const toggleSkill = (comp) => {
    if (selectedIds.has(comp.id)) {
      onChange(
        selectedSkills.filter((s) => (typeof s === "string" ? s : s.id) !== comp.id)
      );
    } else {
      onChange([...selectedSkills, { id: comp.id, name: comp.name, level: "Intermediate" }]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Zero-Skill Fast-Pass Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-secondary-500/10 dark:bg-secondary-500/15 border border-secondary-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-secondary-500 text-slate-950 flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles size={18} />
          </div>
          <div>
            <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
              Starting from scratch or switching fields?
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              No problem at all. You do not need any prior skills to get a full beginner-friendly track roadmap.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange([]);
            if (onSkipToResults) onSkipToResults([]);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
        >
          <span>Skip & Build My Roadmap</span>
          <ArrowRight size={14} />
        </button>
      </div>

      {/* Relevant Competency Chips */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Tap any skills you already have <span className="text-slate-400 font-normal">(Optional)</span>
          </h3>
          {selectedSkills.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              Clear ({selectedSkills.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {relevantCompetencies.map((comp) => {
            const active = selectedIds.has(comp.id);
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => toggleSkill(comp)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                  active
                    ? "bg-primary-500 dark:bg-secondary-500 text-white dark:text-slate-950 border-transparent shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary-400"
                }`}
              >
                {active && <Check size={14} strokeWidth={3} />}
                <span>{comp.name}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
          We will mark phases you already know as Fast-Track and let you filter by courses, videos, books, bootcamps, vocational trainings, internships, or fellowships on the next screen.
        </p>
      </div>
    </div>
  );
};

export default OptionalCompetencySelector;
