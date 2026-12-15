export type CalendarEventType = 'treatment' | 'birth' | 'heat' | 'weight' | 'alert' | 'custom';

export type CalendarEvent = {
  id: string;
  farmId: string;
  type: CalendarEventType;
  title: string;
  description?: string;
  date: string;
  time?: string | null;
  href: string;
};
