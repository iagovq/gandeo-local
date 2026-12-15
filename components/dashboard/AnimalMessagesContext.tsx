'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { AnimalMessages } from '@/lib/i18n/animal-messages';

const AnimalMessagesContext = createContext<AnimalMessages | null>(null);

export function AnimalMessagesProvider({ messages, children }: { messages: AnimalMessages; children: ReactNode }) {
  return <AnimalMessagesContext.Provider value={messages}>{children}</AnimalMessagesContext.Provider>;
}

export function useAnimalMessages() {
  const messages = useContext(AnimalMessagesContext);
  if (!messages) throw new Error('AnimalMessagesProvider is required');
  return messages;
}
