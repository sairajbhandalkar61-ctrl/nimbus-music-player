import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';

export const GlassToast: React.FC = () => {
  const toast = usePlayerStore((s) => s.toastNotice);
  const dismiss = usePlayerStore((s) => s.dismissToast);

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          className="fixed bottom-[82px] md:bottom-[76px] left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-24px)] max-w-md px-4 py-3 rounded-[15px] bg-black/75 backdrop-blur-2xl border border-white/10 shadow-2xl flex items-center gap-3 text-white select-none"
        >
          {toast.tone === 'success' && <CheckCircle2 className="w-5 h-5 text-[#1DB954] flex-shrink-0" />}
          {toast.tone === 'error' && <AlertCircle className="w-5 h-5 text-[#CB0447] flex-shrink-0" />}
          {toast.tone === 'info' && <Info className="w-5 h-5 text-[#028ac4] flex-shrink-0" />}

          <span className="flex-1 text-xs sm:text-sm font-urban font-medium text-white/95 leading-snug">
            {toast.message}
          </span>

          <button
            type="button"
            onClick={dismiss}
            className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const AwakeningLoader: React.FC<{ label?: string }> = ({ label = 'AWAKENING' }) => (
  <div className="flex items-center justify-center py-16">
    <div className="phoenix-glass w-56 h-56 rounded-[12px] flex flex-col items-center justify-center gap-5 p-6">
      <div className="relative w-20 h-20 rounded-full border border-white/25 flex items-center justify-center animate-[spin_2.6s_linear_infinite]">
        <div className="w-12 h-12 rounded-full border-2 border-dashed border-[#028ac4]" />
        <div className="absolute w-3.5 h-3.5 rounded-full bg-[#1DB954]" />
      </div>
      <div className="font-geometric text-lg font-bold tracking-[0.26em] text-white animate-pulse">
        {label}
      </div>
    </div>
  </div>
);
