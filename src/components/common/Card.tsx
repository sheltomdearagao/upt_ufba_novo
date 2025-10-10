import React from 'react';

interface CardProps {
  children: React.ReactNode;
  title?: string;
  icon?: string; // name of icon from Icons.tsx
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, title, icon, className }) => {
  return (
    <div className={`bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200/70 dark:border-gray-700 overflow-hidden ${className || ''}`}>
      {(title || icon) && (
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center gap-2">
          {icon && (
            // lazy inline icon import to avoid new exports
            <span className="w-5 h-5 text-blue-600">
              {/* simple placeholder icon shape */}
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <circle cx="12" cy="12" r="10" />
              </svg>
            </span>
          )}
          {title && <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{title}</h3>}
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
};
