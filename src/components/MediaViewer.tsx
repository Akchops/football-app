import { useEffect, useState, type ReactNode } from 'react';
import { formatBytes, formatDuration, getMediaBlob, type MediaMeta } from '../store/media';
import { saveMediaToDevice } from '../lib/saveMedia';
import { Spinner } from './ui';

/** Full-screen playback for one photo or clip. */
export function MediaViewer({
  item,
  onClose,
  subtitle,
  actions,
}: {
  item: MediaMeta | null;
  onClose: () => void;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState('');

  useEffect(() => setSaveNote(''), [item]);

  const save = async () => {
    if (!item || saving) return;
    setSaving(true);
    setSaveNote('');
    try {
      const result = await saveMediaToDevice(item);
      if (result === 'downloaded') setSaveNote('Saved to your downloads.');
      else if (result === 'shared') setSaveNote('');
    } catch (error) {
      setSaveNote(error instanceof Error ? error.message : 'Could not save that.');
    } finally {
      setSaving(false);
    }
  };

  // Object URLs exist only while a clip is open, and are revoked on close.
  useEffect(() => {
    if (!item) {
      setUrl(null);
      return;
    }
    let created: string | null = null;
    let cancelled = false;
    void getMediaBlob(item.id).then((blob) => {
      if (!blob || cancelled) return;
      created = URL.createObjectURL(blob);
      setUrl(created);
    });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div className="viewer" onClick={onClose}>
      <div className="viewer-inner" onClick={(e) => e.stopPropagation()}>
        <div className="viewer-head">
          <span>{item.name}</span>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {!url ? (
          <div className="viewer-media viewer-loading" role="status">
            <Spinner />
            <span className="sr-only">Opening {item.kind === 'video' ? 'the clip' : 'the photo'}…</span>
          </div>
        ) : item.kind === 'video' ? (
          <video src={url} controls autoPlay playsInline className="viewer-media" />
        ) : (
          <img src={url} alt={item.name} className="viewer-media" />
        )}

        <p className="muted small">
          {subtitle ? `${subtitle} · ` : ''}
          {formatBytes(item.size)}
          {item.duration ? ` · ${formatDuration(item.duration)}` : ''}
        </p>

        <div className="viewer-actions">
          <button className="ghost-btn" onClick={() => void save()} disabled={saving || !url}>
            {saving ? 'Saving…' : 'Save to phone'}
          </button>
          {actions}
        </div>
        {saveNote && (
          <p className="muted small" role="status">
            {saveNote}
          </p>
        )}
      </div>
    </div>
  );
}

/** One thumbnail in a media grid. */
export function MediaTile({
  item,
  onOpen,
  onDelete,
  caption,
}: {
  item: MediaMeta;
  onOpen: () => void;
  onDelete?: () => void;
  caption?: string;
}) {
  return (
    <div className="media-tile">
      <button className="media-open" onClick={onOpen}>
        {item.thumbnail ? (
          <img src={item.thumbnail} alt={item.name} />
        ) : (
          <span className="media-fallback">{item.kind === 'video' ? '🎬' : '🖼'}</span>
        )}
        {item.kind === 'video' && (
          <span className="media-play" aria-hidden="true">
            ▶
          </span>
        )}
        {item.duration ? <span className="media-duration">{formatDuration(item.duration)}</span> : null}
        {caption && <span className="media-caption">{caption}</span>}
      </button>
      {onDelete && (
        <button className="media-delete" onClick={onDelete} aria-label={`Delete ${item.name}`}>
          ✕
        </button>
      )}
    </div>
  );
}
