'use client';

export function RefreshButton({
  onRefresh,
}: Readonly<{ onRefresh: () => void }>) {
  return (
    <button
      type="button"
      className="app-strip-icon-button"
      aria-label="Refresh"
      title="Refresh"
      onClick={onRefresh}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    </button>
  );
}
