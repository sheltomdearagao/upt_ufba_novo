import React, { useEffect, useRef, useState } from 'react';

interface ToastProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ message, type, onClose }) => {
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const duration = 5000; // ms

  useEffect(() => {
    // Trigger enter animation
    const enterTimer = setTimeout(() => setVisible(true), 10);

    // Auto-dismiss with pause on hover
    let timeoutId: any;
    const startTimer = () => {
      timeoutId = setTimeout(() => {
        setVisible(false);
        // Wait for exit transition
        setTimeout(() => onClose(), 250);
      }, duration);
    };

    if (!hovering) startTimer();

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(timeoutId);
    };
  }, [onClose, hovering]);

  useEffect(() => {
    // Animate progress bar
    if (progressRef.current) {
      progressRef.current.style.transition = `width ${duration}ms linear`;
      // Start from full and shrink to 0
      requestAnimationFrame(() => {
        if (progressRef.current) progressRef.current.style.width = '0%';
      });
    }
  }, []);

  const baseClasses =
    'fixed bottom-5 right-5 max-w-sm w-[92vw] sm:w-96 rounded-xl shadow-2xl z-[9999] overflow-hidden';
  const bgClasses = type === 'success'
    ? 'bg-green-600/95 backdrop-blur-sm'
    : 'bg-red-600/95 backdrop-blur-sm';
  const borderClasses = type === 'success' ? 'border-green-500' : 'border-red-500';
  const icon = type === 'success' ? (
    <svg className="w-5 h-5 text-white" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1 1 0 111.42-1.42l2.79 2.79 6.79-6.79a1 1 0 011.42 0z" clipRule="evenodd" />
    </svg>
  ) : (
    <svg className="w-5 h-5 text-white" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-11.5a.75.75 0 00-1.5 0v5a.75.75 0 001.5 0v-5zm0 7a.75.75 0 10-1.5 0 .75.75 0 001.5 0z" clipRule="evenodd" />
    </svg>
  );

  return (
    <div
      className={`${baseClasses} ${bgClasses} border ${borderClasses} text-white text-sm transition-all duration-250 transform ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
      }`}
      role="alert"
      aria-live="polite"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      {/* Progress bar (shrinks to indicate dismiss time) */}
      <div className={`h-1 ${type === 'success' ? 'bg-green-400' : 'bg-red-400'}`} ref={progressRef} style={{ width: '100%' }} />

      <div className="p-4 flex items-start gap-3">
        <div className="mt-0.5 flex-shrink-0">{icon}</div>
        <div className="flex-1">
          <span className="block leading-relaxed">{message}</span>
        </div>
        <button
          onClick={() => {
            setVisible(false);
            setTimeout(() => onClose(), 200);
          }}
          className="ml-2 inline-flex items-center justify-center rounded-md px-2 py-1 bg-white/10 hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/50"
          aria-label="Fechar alerta"
        >
          <svg className="w-4 h-4 text-white" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M5.22 5.22a.75.75 0 011.06 0L10 8.94l3.72-3.72a.75.75 0 111.06 1.06L11.06 10l3.72 3.72a.75.75 0 11-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 11-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 010-1.06z" clipRule="evenodd" />
          </svg>
        </button>
      </div>
    </div>
  );
};
