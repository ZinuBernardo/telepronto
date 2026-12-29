import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Recording } from '../types/telepronto';
import { buildRecordingFilename } from '../utils/audioMixer';
import { PT_COPY, STUDIO_PREVIEW_PORTRAIT_URL } from '../utils/copy';
import {
  isNativeMediaExportAvailable,
  saveBlobToGalleryNative,
  shareBlobsNative,
} from '../utils/nativeMedia';
import { AudioMixPanel } from './AudioMixPanel';
import { ConfirmDialog } from './ConfirmDialog';

interface ReviewScreenProps {
  recording: Recording;
  blob: Blob | null;
  savedFromBackground: boolean;
  onBack: () => void;
  onOpenGallery: () => void;
  onRecordAgain: () => void;
  onDelete: () => void;
  onMixedVideo: (payload: {
    blob: Blob;
    mimeType: string;
    durationSec: number;
    musicLabel: string;
  }) => void;
}

export function ReviewScreen({
  recording,
  blob,
  savedFromBackground,
  onBack,
  onRecordAgain,
  onDelete,
  onMixedVideo,
}: ReviewScreenProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(
    savedFromBackground ? PT_COPY.recorder.backgroundSaved : null,
  );

  const fileName = buildRecordingFilename(recording.scriptTitle, recording.mimeType);
  const hasPlayableBlob = Boolean(blob && blob.size > 0 && recording.blobUrl);

  const triggerDownload = () => {
    if (!recording.blobUrl) return;
    const link = document.createElement('a');
    link.href = recording.blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleSave = async () => {
    if (!hasPlayableBlob || !blob) {
      setFeedback(PT_COPY.review.missingVideoBody);
      return;
    }
    if (busyAction) return;
    setFeedback(null);

    // Inside the Android APK, blob downloads do not work in the WebView:
    // save through the native MediaStore plugin into the gallery instead.
    if (isNativeMediaExportAvailable()) {
      setBusyAction('save');
      try {
        const saved = await saveBlobToGalleryNative(
          blob,
          fileName,
          recording.mimeType || blob.type || 'video/mp4',
        );
        setFeedback(saved ? PT_COPY.review.savedToGallery : PT_COPY.review.saveError);
      } catch {
        setFeedback(PT_COPY.review.saveError);
      } finally {
        setBusyAction(null);
      }
      return;
    }

    triggerDownload();
    setFeedback(PT_COPY.review.savedSuccess);
  };

  const handleShare = async () => {
    if (!hasPlayableBlob || !blob) {
      setFeedback(PT_COPY.review.missingVideoBody);
      return;
    }
    if (busyAction) return;
    setFeedback(null);
    const mimeType = recording.mimeType || blob.type || 'video/webm';

    // Inside the Android APK, navigator.share is unavailable in the WebView:
    // open the native Android share sheet with the video file instead.
    if (isNativeMediaExportAvailable()) {
      setBusyAction('share');
      try {
        const shared = await shareBlobsNative(
          [{ blob, fileName, mimeType }],
          recording.scriptTitle || 'TelePronto',
        );
        if (!shared) setFeedback(PT_COPY.review.shareError);
      } catch {
        setFeedback(PT_COPY.review.shareError);
      } finally {
        setBusyAction(null);
      }
      return;
    }

    try {
      const file = new File([blob], fileName, { type: mimeType });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          title: recording.scriptTitle,
          files: [file],
        });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }
    triggerDownload();
    setFeedback(PT_COPY.review.shareFallback);
  };

  return (
    <div
      data-testid="review-screen"
      className="min-h-[100dvh] bg-[#111312] text-white flex flex-col"
    >
      {/* Flat Top Bar matching mockup: Back + "O teu vídeo" | "Apagar" in #C4271B */}
      <header className="sticky top-0 z-20 w-full bg-[#111312] pt-safe">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-2 sm:px-6">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={PT_COPY.review.back}
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <h1 className="text-[19px] font-semibold tracking-[-0.015em] text-white truncate">
              {PT_COPY.review.title}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex min-h-[48px] items-center justify-center rounded-[12px] px-3 text-[15px] font-semibold text-[#C4271B] hover:bg-white/10 cursor-pointer shrink-0"
          >
            {PT_COPY.review.delete}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-4 pb-safe sm:px-6">
        {/* Vertical Video Stage */}
        <div className="mt-2 w-full max-w-[380px] flex-1 min-h-[340px] max-h-[62dvh] overflow-hidden rounded-[16px] bg-[#1B1E1C] flex items-center justify-center">
          {hasPlayableBlob ? (
            <video
              data-testid="review-video-player"
              src={recording.blobUrl}
              controls
              playsInline
              poster={recording.isDemoPreview ? STUDIO_PREVIEW_PORTRAIT_URL : undefined}
              className="h-full w-full object-contain bg-black"
            />
          ) : (
            <div className="px-6 text-center">
              <h2 className="text-[17px] font-semibold text-white">
                {PT_COPY.review.missingVideoTitle}
              </h2>
              <p className="mt-2 text-[14px] text-white/70">{PT_COPY.review.missingVideoBody}</p>
            </div>
          )}
        </div>

        {/* Actions matching mockup */}
        <div className="mt-4 w-full max-w-[380px] pb-5 space-y-3">
          {feedback && (
            <div
              role="status"
              className="rounded-[12px] border border-white/15 bg-[#1B1E1C] px-4 py-3 text-[13.5px] text-white"
            >
              {feedback}
            </div>
          )}

          {/* Primary full-width white button: 56px, 14px radius */}
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasPlayableBlob || busyAction !== null}
            className="flex h-14 w-full items-center justify-center rounded-[14px] bg-white px-6 text-[16px] font-semibold text-[#151716] transition-colors hover:bg-[#ECEAE4] cursor-pointer disabled:opacity-45"
          >
            {busyAction === 'save' ? PT_COPY.review.saving : PT_COPY.review.save}
          </button>

          {/* Secondary side-by-side outlined buttons: 48px, 14px radius */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onRecordAgain}
              disabled={busyAction !== null}
              className="flex h-12 items-center justify-center rounded-[14px] border border-white/25 bg-transparent px-4 text-[15px] font-medium text-white transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-45"
            >
              {PT_COPY.review.recordAgain}
            </button>

            <button
              type="button"
              onClick={handleShare}
              disabled={!hasPlayableBlob || busyAction !== null}
              className="flex h-12 items-center justify-center rounded-[14px] border border-white/25 bg-transparent px-4 text-[15px] font-medium text-white transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-45"
            >
              {busyAction === 'share' ? PT_COPY.review.preparing : PT_COPY.review.share}
            </button>
          </div>

          <p className="pt-1 text-center text-[12px] text-white/60">
            {recording.isDemoPreview ? PT_COPY.review.demoNote : PT_COPY.review.cleanNote}
          </p>

          {hasPlayableBlob && (
            <div className="pt-2">
              <AudioMixPanel
                videoBlob={blob}
                hasExistingMusic={recording.hasBackgroundMusic}
                existingMusicLabel={recording.musicLabel}
                onMixed={onMixedVideo}
              />
            </div>
          )}
        </div>
      </main>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={PT_COPY.review.deleteTitle}
        body={PT_COPY.review.deleteBody}
        confirmLabel={PT_COPY.review.deleteConfirm}
        cancelLabel={PT_COPY.home.cancel}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete();
        }}
      />
    </div>
  );
}
