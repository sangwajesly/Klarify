import React from "react";
import { ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import SEOHead from "./SEOHead";

const FAQBlock = ({ faqs, title = "Frequently Asked Questions" }) => {
  const [openIndex, setOpenIndex] = React.useState(null);

  const toggleFaq = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <div className="w-full">
      <SEOHead
        structuredData={faqSchema}
        title={title}
        description={`Answers to common questions about ${title}`}
      />
      <div className="max-w-3xl mx-auto px-2 sm:px-4">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mb-6 sm:mb-8 text-center tracking-tight">
          {title}
        </h2>

        <div className="space-y-3">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;
            return (
              <div
                key={index}
                className={`rounded-2xl border transition-all duration-300 ${
                  isOpen
                    ? "bg-white dark:bg-slate-900 border-primary-500/25 dark:border-secondary-500/30 shadow-[0_8px_24px_-8px_rgba(31,59,143,0.10)]"
                    : "bg-white/75 dark:bg-slate-900/60 border-slate-200/50 dark:border-slate-800/70 hover:bg-white dark:hover:bg-slate-900"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(index)}
                  className="w-full flex items-center justify-between px-5 py-4 sm:px-6 sm:py-5 text-left gap-4 focus:outline-none group cursor-pointer"
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${index}`}
                >
                  <h3 className="text-sm md:text-base font-bold text-slate-800 dark:text-slate-100 group-hover:text-primary-600 dark:group-hover:text-secondary-400 transition-colors">
                    {faq.question}
                  </h3>
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all duration-300 ${
                      isOpen
                        ? "bg-primary-500/10 dark:bg-secondary-500/15 text-primary-600 dark:text-secondary-400 rotate-180"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 group-hover:text-slate-600"
                    }`}
                  >
                    <ChevronDown size={16} aria-hidden="true" />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={`faq-answer-${index}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-5 sm:px-6 sm:pb-5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed pr-8">
                        {faq.answer}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default FAQBlock;
