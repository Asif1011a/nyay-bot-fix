import { BookOpenText, FileText, FolderOpen, MessageSquareText, type LucideIcon } from 'lucide-react';

/** `short` is for the phone bar, where a long word does not fit. */
export const NAV: { to: string; label: string; short?: string; icon: LucideIcon }[] = [
  { to: '/ask', label: 'Ask', icon: MessageSquareText },
  { to: '/cases', label: 'Cases', icon: FolderOpen },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/library', label: 'Law library', short: 'Law', icon: BookOpenText },
];
