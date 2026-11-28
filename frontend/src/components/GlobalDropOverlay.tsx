import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { UploadCloud, Music2 } from 'lucide-react';

interface GlobalDropOverlayProps {
  visible: boolean;
}

export const GlobalDropOverlay: React.FC<GlobalDropOverlayProps> = ({ visible }) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[70] pointer-events-none flex items-center justify-center bg-[#08080a]/80 backdrop-blur-xl p-6"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="w-full max-w-lg rounded-3xl border-2 border-dashed border-[#fa405e]/70 bg-gradient-to-br from-[#fa405e]/15 via-black/60 to-[#8b5cf6]/20 p-8 sm:p-12 text-center shadow-2xl shadow-[#fa405e]/20"
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-[#fa405e] to-[#8b5cf6] flex items-center justify-center shadow-lg shadow-[#fa405e]/30 mb-4">
              <UploadCloud className="w-8 h-8 text-white" />
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              Drop Audio Files Into Nimbus
            </h3>
            <p className="text-xs sm:text-sm text-zinc-300 mt-2 max-w-sm mx-auto leading-relaxed">
              Instant offline import with ID3 tag, duration & embedded cover extraction saved straight to IndexedDB.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono text-zinc-200">
              <Music2 className="w-3.5 h-3.5 text-[#fa405e]" />
              MP3 • FLAC • M4A • WAV • OGG • AAC
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
