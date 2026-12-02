import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { usePlayerStore } from '../../store/usePlayerStore';

export const SongEditModal: React.FC = () => {
  const { editSongTrack, openEditSongTool, updateTrackTagMetadata } = usePlayerStore(
    useShallow((s) => ({
      editSongTrack: s.editSongTrack,
      openEditSongTool: s.openEditSongTool,
      updateTrackTagMetadata: s.updateTrackTagMetadata,
    }))
  );

  const [title, setTitle] = useState('');
  const [album, setAlbum] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('');
  const [artworkUrl, setArtworkUrl] = useState('');

  useEffect(() => {
    if (!editSongTrack) return;
    setTitle(editSongTrack.name || '');
    setAlbum(editSongTrack.album || '');
    setArtist(editSongTrack.artists || '');
    setGenre(editSongTrack.genre || '');
    setArtworkUrl(editSongTrack.artworkUrl || editSongTrack.artwork || '');
  }, [editSongTrack]);

  if (!editSongTrack) return null;

  const handleCoverPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setArtworkUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateTrackTagMetadata(editSongTrack.id, {
      name: title,
      album,
      artists: artist,
      genre,
      artworkUrl: artworkUrl || undefined,
    });
    openEditSongTool(null);
  };

  const fields = [
    { label: 'TITLE', value: title, set: setTitle },
    { label: 'ALBUM', value: album, set: setAlbum },
    { label: 'ARTIST', value: artist, set: setArtist },
    { label: 'GENRE', value: genre, set: setGenre },
  ];

  return (
    <div
      onClick={() => openEditSongTool(null)}
      className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-md flex items-center justify-center p-5 select-none"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="phoenix-glass w-full max-w-sm rounded-[12px] p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-urban font-semibold text-white">Edit File Tags</h3>
          <label className="px-3 py-1.5 rounded-[10px] bg-white/10 hover:bg-white/20 text-xs font-urban text-[#3cb9cd] inline-flex items-center gap-1.5 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Artwork</span>
            <input type="file" accept="image/*" onChange={handleCoverPick} className="hidden" />
          </label>
        </div>

        {fields.map((f) => (
          <div key={f.label} className="space-y-1">
            <label className="block text-[11px] font-urban font-semibold tracking-wider text-zinc-300">
              {f.label}
            </label>
            <input
              type="text"
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[10px] bg-black/45 border border-[#3cb9cd]/70 focus:border-[#3cb9cd] text-sm font-urban text-white outline-none transition-colors"
            />
          </div>
        ))}

        <div className="pt-2 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => openEditSongTool(null)}
            className="px-5 py-2.5 rounded-[12px] text-xs font-urban font-semibold text-white/70 hover:bg-white/10"
          >
            CANCEL
          </button>
          <button
            type="submit"
            className="px-7 py-2.5 rounded-[12px] bg-[#1DB954] hover:brightness-110 text-black font-urban font-bold text-xs tracking-wider"
          >
            DONE
          </button>
        </div>
      </form>
    </div>
  );
};
