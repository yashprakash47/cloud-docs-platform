import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { BACKDROP_MOTION, MODAL_MOTION, TOAST_MOTION } from './motion';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div className="toast-stack" role="region" aria-label="Notifications" aria-live="polite">
      <AnimatePresence mode="popLayout">
        {toasts.map(toast => (
          <motion.div
            key={toast.id}
            layout
            {...TOAST_MOTION}
            className={`toast-card toast-${toast.variant}`}
            role="status"
          >
            <span className="toast-icon">
              {toast.variant === 'success' ? (
                <CheckCircle2 size={18} strokeWidth={1.75} />
              ) : toast.variant === 'error' ? (
                <AlertCircle size={18} strokeWidth={1.75} />
              ) : (
                <Info size={18} strokeWidth={1.75} />
              )}
            </span>
            <div className="toast-body">
              <span className="toast-title">{toast.title}</span>
              {toast.message && <span className="toast-message">{toast.message}</span>}
            </div>
            <button
              type="button"
              className="toast-close-btn"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmModalProps {
  dialog: ConfirmDialogState | null;
  isBusy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({ dialog, isBusy, onClose, onConfirm }: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          className="modal-backdrop"
          {...BACKDROP_MOTION}
          onClick={() => !isBusy && onClose()}
        >
          <motion.div
            className="modal-card modal-compact confirm-modal"
            {...MODAL_MOTION}
            onClick={e => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
          >
            <div className="confirm-header">
              <div className={`confirm-icon-badge ${dialog.danger ? 'danger' : ''}`}>
                <AlertTriangle size={20} strokeWidth={1.75} />
              </div>
              <div className="confirm-header-text">
                <h3>{dialog.title}</h3>
                <p>{dialog.message}</p>
              </div>
            </div>

            <div className="modal-button-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={onClose}
                disabled={isBusy}
              >
                {dialog.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                className={dialog.danger ? 'btn-danger' : 'btn-primary'}
                onClick={onConfirm}
                disabled={isBusy}
              >
                {isBusy ? 'Processing...' : (dialog.confirmLabel || 'Confirm')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
