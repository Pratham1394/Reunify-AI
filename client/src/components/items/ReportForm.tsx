import { useRef, useState } from 'react';
import { Lock, Upload, AlertCircle, CheckCircle2, Mic, Square } from 'lucide-react';
import { api } from '../../services/api';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const CATEGORIES = [
  'Electronics',
  'Wallets & Bags',
  'Keys & IDs',
  'Jewelry & Watches',
  'Clothing & Accessories',
  'Documents & Books',
  'Other',
];

const LOCATIONS = [
  'Main Library - 2nd Floor',
  'Student Union Cafeteria',
  'Engineering Block A',
  'Sports Complex & Gym',
  'Central Metro Gate 2',
  'Science Auditorium',
  'Campus Bus Stop',
];

interface ReportFormProps {
  mode: 'lost' | 'found';
  onSubmitted: (result: { matchesCreated: number; topScore: number | null }) => void;
}

export function ReportForm({ mode, onSubmitted }: ReportFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [locationName, setLocationName] = useState(LOCATIONS[0]);
  const [occurredAt, setOccurredAt] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageAlt, setImageAlt] = useState('');
  const [privateQuestion, setPrivateQuestion] = useState('');
  const [privateAnswer, setPrivateAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<'en-US' | 'hi-IN'>('en-US');
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : undefined;
  const speechSupported = typeof speechCtor === 'function';

  const startVoiceInput = () => {
    if (!speechSupported) {
      setVoiceNote('Speech recognition is not supported in this browser. Please type your description below.');
      return;
    }
    setVoiceNote(null);
    const Recognition = speechCtor as new () => BrowserSpeechRecognition;
    const recognition = new Recognition();
    recognition.lang = voiceLang;
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (transcript) {
        setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = (ev) => {
      setVoiceNote(`Voice input stopped (${ev.error}). You can continue typing normally.`);
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const stopVoiceInput = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const handleFileChange = (file: File | null) => {
    setImageFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      setImagePreview(url);
    } else {
      setImagePreview(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (title.trim().length < 3) {
      setError('Item name must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Description must be at least 10 characters for accurate AI matching.');
      return;
    }
    if (mode === 'lost' && (!privateQuestion.trim() || !privateAnswer.trim())) {
      setError('Please provide a private distinguishing question and secret answer for ownership verification.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('type', mode);
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('description', description.trim());
      fd.append('locationName', locationName);
      fd.append('occurredAt', new Date(occurredAt).toISOString());
      if (imageFile) {
        fd.append('image', imageFile);
        fd.append('imageAlt', imageAlt.trim() || title.trim());
      }
      if (mode === 'lost') {
        fd.append('privateQuestion', privateQuestion.trim());
        fd.append('privateAnswer', privateAnswer.trim());
      }

      const res = await api.createItem(fd);
      setSuccessMsg(
        `${mode === 'lost' ? 'Lost' : 'Found'} report saved! Agent pipeline evaluated candidates and found ${res.pipelineResult.matchesCreated} match(es).`
      );
      setTitle('');
      setDescription('');
      setImageFile(null);
      setImagePreview(null);
      setImageAlt('');
      setPrivateQuestion('');
      setPrivateAnswer('');
      onSubmitted(res.pipelineResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="report-form-heading" className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-6">
        <span
          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            mode === 'lost' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          {mode === 'lost' ? 'Lost Item Intake' : 'Found Item Intake'}
        </span>
        <h1 id="report-form-heading" className="mt-2 text-2xl font-bold text-slate-900">
          {mode === 'lost' ? 'Report a Lost Item' : 'Report a Found Item'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitting triggers the 8-agent pipeline: Intake, Vision, Description, Context, Match Orchestrator, and Notification Agents.
        </p>
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="item-title" className="block text-sm font-medium text-slate-800">
              Item Name <span className="text-rose-600">*</span>
            </label>
            <input
              id="item-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Black Leather Wallet"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm"
            />
          </div>

          <div>
            <label htmlFor="item-category" className="block text-sm font-medium text-slate-800">
              Category <span className="text-rose-600">*</span>
            </label>
            <select
              id="item-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="item-description" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Detailed Description <span className="text-rose-600">*</span>
            </label>
            <div className="flex items-center gap-2">
              <label htmlFor="voice-lang" className="sr-only">
                Voice dictation language
              </label>
              <select
                id="voice-lang"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as 'en-US' | 'hi-IN')}
                disabled={isListening}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="en-US">English (EN)</option>
                <option value="hi-IN">Hindi (HI)</option>
              </select>

              {isListening ? (
                <button
                  type="button"
                  onClick={stopVoiceInput}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <Square className="h-3 w-3" aria-hidden="true" />
                  Stop Listening
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceInput}
                  aria-label="Dictate description with microphone"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Mic className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  Dictate
                </button>
              )}
            </div>
          </div>

          {isListening && (
            <p role="status" className="mt-1 text-xs font-medium text-blue-600 dark:text-blue-400">
              Listening ({voiceLang === 'hi-IN' ? 'Hindi' : 'English'})... Speak clearly, then click Stop Listening.
            </p>
          )}
          {voiceNote && (
            <p role="status" className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              {voiceNote}
            </p>
          )}

          <textarea
            id="item-description"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include color, brand, size, material, and visible marks..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="item-location" className="block text-sm font-medium text-slate-800">
              Location <span className="text-rose-600">*</span>
            </label>
            <select
              id="item-location"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm"
            >
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="item-time" className="block text-sm font-medium text-slate-800">
              {mode === 'lost' ? 'When was it lost?' : 'When was it found?'} <span className="text-rose-600">*</span>
            </label>
            <input
              id="item-time"
              type="datetime-local"
              required
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm"
            />
          </div>
        </div>

        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
          <label htmlFor="item-image" className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
            <Upload className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <span>Upload Item Photo (JPEG, PNG, WebP, max 5 MB)</span>
          </label>
          <input
            id="item-image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            className="mt-2 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
          />
          {imagePreview && (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <img
                src={imagePreview}
                alt={imageAlt || 'Uploaded item preview'}
                className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
              />
              <div className="flex-1">
                <label htmlFor="image-alt" className="block text-xs font-medium text-slate-700">
                  Image Alt Text (for accessibility)
                </label>
                <input
                  id="image-alt"
                  type="text"
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Describe the photo briefly"
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {mode === 'lost' && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950">
              <Lock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>Private Distinguishing Attributes (Never Shown Publicly)</span>
            </div>
            <p className="text-xs text-indigo-900/80">
              Used by the Ownership Verification Agent to challenge claimants. Your secret answer is hashed server-side and never sent to public feeds.
            </p>
            <div>
              <label htmlFor="private-question" className="block text-xs font-medium text-indigo-950">
                Verification Question <span className="text-rose-600">*</span>
              </label>
              <input
                id="private-question"
                type="text"
                required
                value={privateQuestion}
                onChange={(e) => setPrivateQuestion(e.target.value)}
                placeholder="e.g., What sticker or engraving is inside the item?"
                className="mt-1 w-full rounded-md border border-indigo-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="private-answer" className="block text-xs font-medium text-indigo-950">
                Secret Answer <span className="text-rose-600">*</span>
              </label>
              <input
                id="private-answer"
                type="text"
                required
                value={privateAnswer}
                onChange={(e) => setPrivateAnswer(e.target.value)}
                placeholder="e.g., Blue library sticker"
                className="mt-1 w-full rounded-md border border-indigo-200 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Running AI Agents...' : `Submit ${mode === 'lost' ? 'Lost' : 'Found'} Report`}
          </button>
        </div>
      </form>
    </section>
  );
}
