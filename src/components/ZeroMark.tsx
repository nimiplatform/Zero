import React from 'react';
import type { InboxCategory, LabelColor } from '../mail/types';

export function ZeroMark({ className = 'h-5 w-5' }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 191 191"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M38.125 190.625V152.5H0V38.125H38.125V0H152.5V38.125H190.625V152.5H152.5V190.625H38.125ZM38.125 114.375H76.25V150.975H152.5V76.25H114.375V114.375H76.25V76.25H114.375V39.65H38.125V114.375Z"
        fill="currentColor"
      />
    </svg>
  );
}

export const LABEL_DOT_CLASS: Readonly<Record<LabelColor, string>> = {
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  violet: 'bg-violet-500',
  rose: 'bg-rose-500',
  sky: 'bg-sky-500',
  orange: 'bg-orange-500',
  zinc: 'bg-zinc-400',
};

export const LABEL_CHIP_CLASS: Readonly<Record<LabelColor, string>> = {
  blue: 'border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-300',
  emerald: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  amber: 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  violet: 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  rose: 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  sky: 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  orange: 'border-orange-500/25 bg-orange-500/10 text-orange-700 dark:text-orange-300',
  zinc: 'border-zinc-500/25 bg-zinc-500/10 text-zinc-600 dark:text-zinc-300',
};

export const CATEGORY_LABELS: Readonly<Record<InboxCategory, string>> = {
  priority: 'Priority',
  updates: 'Updates',
  newsletters: 'Newsletters',
};

const AVATAR_PALETTE = [
  'bg-blue-500/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300',
  'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-violet-500/15 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  'bg-rose-500/15 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  'bg-sky-500/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
];

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatShortTimestamp(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  const diffDays = Math.round((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Yesterday';

  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatFullTimestamp(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
