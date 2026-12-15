'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { setTransactionAnimalsAction } from '@/app/dashboard/actions';
import { AnimalAssignmentPicker } from '@/components/dashboard/AnimalAssignmentPicker';
import { ModalDialog } from '@/components/ui/ModalPortal';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Transaction } from '@/lib/domain/transactions/transaction.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type TransactionAnimalAssignmentMenuProps = {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['economy'];
  transaction: Transaction;
  animals: Animal[];
  selectedAnimalIds: string[];
  compact?: boolean;
};

export function TransactionAnimalAssignmentMenu({
  locale,
  farmId,
  labels,
  transaction,
  animals,
  selectedAnimalIds,
  compact = false,
}: TransactionAnimalAssignmentMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = `transaction-animal-assignment-title-${transaction.id}`;

  const allowedCategories = ['animals', 'sales', 'veterinary', 'medicine', 'feed'];
  if (!allowedCategories.includes(transaction.category)) {
    return null;
  }

  if (animals.length === 0) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={labels.assignAnimals}
        className={`cursor-pointer list-none min-h-10 whitespace-nowrap rounded-full border border-border text-center font-semibold text-primary hover:bg-muted ${compact ? 'px-1.5 py-1 text-[10px] leading-none sm:min-h-0 sm:px-3 sm:py-1.5 sm:text-sm sm:leading-normal' : 'px-3 py-1.5 text-sm'}`}
      >
        {selectedAnimalIds.length > 0
          ? `${selectedAnimalIds.length} ${selectedAnimalIds.length === 1 ? labels.animalLinkedSingular : labels.animalsLinkedShort}`
          : compact
            ? <><span className="sm:hidden">{labels.assignAnimalsShort}</span><span className="hidden sm:inline">{labels.assignAnimals}</span></>
            : labels.assignAnimals}
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy={titleId}
          onClose={() => setIsOpen(false)}
          panelClassName="max-h-[calc(100vh-2rem)] max-w-[450px] overflow-y-auto"
        >
              <header className="flex items-start justify-between gap-4 border-b border-border p-5">
                <div>
                  <h3 id={titleId} className="text-xl font-bold text-foreground">
                    {labels.assignAnimals}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
                  <span className="sr-only">{labels.close}</span>
                </button>
              </header>
              <div className="p-5">
                <form
                  action={setTransactionAnimalsAction}
                  className="grid gap-5"
                >
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="farmId" value={farmId} />
                  <input type="hidden" name="transactionId" value={transaction.id} />
                  
                  <AnimalAssignmentPicker
                    animals={animals}
                    selectedAnimalIds={selectedAnimalIds}
                    searchPlaceholder={labels.searchAnimals}
                    noMatchesLabel={labels.noAnimalMatches}
                    noNameLabel={labels.noName}
                  />
                  <p className="text-xs leading-5 text-muted-foreground">{labels.equalSplitHelp}</p>
                  
                  <div className="flex flex-wrap gap-2">
                    <button className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">
                      {labels.saveAnimals}
                    </button>
                  </div>
                </form>
              </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
