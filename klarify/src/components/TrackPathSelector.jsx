import React, { useState } from "react";
import {
  BarChart3,
  Code2,
  Briefcase,
  Palette,
  Wrench,
  Sparkles,
  Check,
  Compass,
  HelpCircle,
} from "lucide-react";
import { CAREER_PATHS, INTEREST_KEYWORDS } from "../services/skillGapEngine";

const PATH_ICONS = {
  BarChart3,
  Code2,
  Briefcase,
  Palette,
  Wrench,
  Sparkles,
};

const STARTING_LEVELS = [
  {
    id: "beginner",
    label: "Starting from scratch",
    hint: "No prior experience needed",
  },
  {
    id: "switcher",
    label: "Switching fields",
    hint: "Have background in another area",
  },
  {
    id: "practicing",
    label: "Already have some skills",
    hint: "Ready to level up or specialize",
  },
];

const GOALS = [
  { id: "job_ready", label: "Job-Ready Skill" },
  { id: "internship", label: "Internship / Fellowship" },
  { id: "remote_income", label: "Remote Income" },
  { id: "practical_trade", label: "Practical Trade / Business" },
  { id: "career_switch", label: "Switch Careers" },
];

const TrackPathSelector = ({ value, onChange }) => {
  const {
    selectedPaths = [],
    interestKeywords = [],
    startingLevel = "beginner",
    goal = "job_ready",
  } = value || {};

  const [undecidedMode, setUndecidedMode] = useState(
    interestKeywords.length > 0 && selectedPaths.length === 0
  );

  const togglePath = (pathId) => {
    const exists = selectedPaths.includes(pathId);
    let next;
    if (exists) {
      next = selectedPaths.filter((id) => id !== pathId);
    } else if (selectedPaths.length >= 2) {
      next = [selectedPaths[1], pathId];
    } else {
      next = [...selectedPaths, pathId];
    }
    onChange({ ...value, selectedPaths: next, interestKeywords: [] });
  };

  const toggleKeyword = (kwId) => {
    const exists = interestKeywords.includes(kwId);
    const next = exists
      ? interestKeywords.filter((id) => id !== kwId)
      : [...interestKeywords, kwId].slice(0, 3);
    onChange({ ...value, interestKeywords: next, selectedPaths: [] });
  };

  return (
    <div className="space-y-7">
      {/* 1. Career Path OR Undecided Keywords */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {undecidedMode
                ? "Pick 1 to 3 things you enjoy doing"
                : "Choose 1 or 2 Career Paths"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {undecidedMode
                ? "We will match your natural interests to the best starter tracks."
                : "We recommend complete tracks and roadmaps, not just isolated tools."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUndecidedMode((prev) => !prev)}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto text-xs font-bold text-primary-600 dark:text-secondary-400 hover:underline cursor-pointer"
          >
            {undecidedMode ? (
              <>
                <Compass size={14} />
                <span>Pick a career path directly</span>
              </>
            ) : (
              <>
                <HelpCircle size={14} />
                <span>Not sure yet? Help me choose</span>
              </>
            )}
          </button>
        </div>

        {!undecidedMode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {CAREER_PATHS.map((path) => {
              const Icon = PATH_ICONS[path.icon] || Sparkles;
              const isSelected = selectedPaths.includes(path.id);
              return (
                <button
                  key={path.id}
                  type="button"
                  onClick={() => togglePath(path.id)}
                  className={`relative text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
                    isSelected
                      ? "bg-primary-50/70 dark:bg-primary-950/30 border-primary-500 dark:border-secondary-500 shadow-sm"
                      : "bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? "bg-primary-500 dark:bg-secondary-500 text-white dark:text-slate-950"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Icon size={20} />
                  </div>
                  <div className="min-w-0 flex-1 pr-5">
                    <div className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                      {path.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {path.tagline}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-primary-500 dark:bg-secondary-500 text-white dark:text-slate-950 flex items-center justify-center">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {INTEREST_KEYWORDS.map((kw) => {
              const isSelected = interestKeywords.includes(kw.id);
              return (
                <button
                  key={kw.id}
                  type="button"
                  onClick={() => toggleKeyword(kw.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    isSelected
                      ? "bg-primary-50/70 dark:bg-primary-950/30 border-primary-500 dark:border-secondary-500"
                      : "bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 hover:border-slate-300"
                  }`}
                >
                  <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                    {kw.label}
                  </span>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-primary-500 dark:bg-secondary-500 text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Starting Level */}
      <div>
        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-2.5">
          Where are you starting from?
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {STARTING_LEVELS.map((lvl) => {
            const active = startingLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onChange({ ...value, startingLevel: lvl.id })}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  active
                    ? "bg-primary-50/70 dark:bg-primary-950/30 border-primary-500 dark:border-secondary-500"
                    : "bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                  {lvl.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lvl.hint}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Main Goal */}
      <div>
        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-2.5">
          What is your primary goal?
        </h3>
        <div className="flex flex-wrap gap-2">
          {GOALS.map((g) => {
            const active = goal === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onChange({ ...value, goal: g.id })}
                className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? "bg-primary-500 dark:bg-secondary-500 text-white dark:text-slate-950 border-transparent shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TrackPathSelector;
