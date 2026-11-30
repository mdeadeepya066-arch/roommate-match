import React, { useState } from 'react';
import { X, ShieldAlert } from 'lucide-react';
import { FlatListing } from '../types';

interface ReportModalProps {
  listing: FlatListing;
  onClose: () => void;
  onSubmitReport: (reason: string, notes: string, blockListing: boolean) => void;
}

const REPORT_REASONS = [
  'Broker posing as roommate',
  'Misleading rent or photos',
  'Unverified / suspicious profile',
  'Inappropriate behavior in chat',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  listing,
  onClose,
  onSubmitReport,
}) => {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [blockListing, setBlockListing] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitReport(reason, notes.trim(), blockListing);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="report-modal-title" className="font-display text-lg font-bold text-slate-900">
                Report or Block Listing
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{listing.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Reason
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Additional Details (Optional)
            </label>
            <textarea
              id="report-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tell our safety team what happened..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none resize-none"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={blockListing}
              onChange={(e) => setBlockListing(e.target.checked)}
              className="w-4 h-4 accent-violet-700 rounded"
            />
            <span>Hide this listing and block messages from this user</span>
          </label>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              Submit Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
