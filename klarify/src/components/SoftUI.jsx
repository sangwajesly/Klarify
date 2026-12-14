import React, { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

/**
 * Smoothly fades images in once loaded to prevent abrupt pop-in.
 */
export const SoftImage = ({ src, alt = "", className = "", ...props }) => {
  const [loaded, setLoaded] = useState(false);

  return (
    <img
      src={src}
      alt={alt}
      loading={props.loading || "lazy"}
      decoding="async"
      onLoad={() => setLoaded(true)}
      className={`transition-opacity duration-500 ease-out ${
        loaded ? "opacity-100" : "opacity-0"
      } ${className}`}
      {...props}
    />
  );
};

/**
 * Shimmer skeleton cards matching Klarify's 16:9 Guide cards.
 */
export const GuideCardSkeletonGrid = ({ count = 6 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-white/90 dark:bg-slate-900/90 rounded-3xl border border-slate-200/50 dark:border-slate-800/70 overflow-hidden shadow-xs"
      >
        <div className="aspect-video w-full soft-skeleton rounded-none" />
        <div className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-4 w-20 soft-skeleton rounded-full" />
            <div className="h-4 w-14 soft-skeleton rounded-full" />
          </div>
          <div className="h-5 w-11/12 soft-skeleton rounded-lg" />
          <div className="h-5 w-3/4 soft-skeleton rounded-lg" />
          <div className="space-y-1.5 pt-1">
            <div className="h-3.5 w-full soft-skeleton rounded-md" />
            <div className="h-3.5 w-5/6 soft-skeleton rounded-md" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/**
 * Soft in-app confirmation modal replacing native window.confirm().
 */
export const SoftConfirmModal = ({
  open,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger", // "danger" | "primary"
  loading = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
          onClick={loading ? undefined : onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 shadow-2xl p-6"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  tone === "danger"
                    ? "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400"
                    : "bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-secondary-400"
                }`}
              >
                <AlertTriangle size={20} />
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <h3 className="text-base font-extrabold text-slate-900 dark:text-white mb-1.5">
              {title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
              {message}
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer ${
                  tone === "danger"
                    ? "bg-red-600 hover:bg-red-500 text-white shadow-sm shadow-red-600/20"
                    : "bg-primary-500 hover:bg-primary-600 text-white shadow-sm shadow-primary-500/20"
                }`}
              >
                {loading ? "Working..." : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
