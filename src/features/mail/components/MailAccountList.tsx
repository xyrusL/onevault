import React, { useEffect, useRef, useState } from 'react';
import { PaginationBar } from '../../../shared/components/pagination';
import { useViewportPageSize } from '../../../shared/hooks';
import { AccountServiceDetectionSummary } from '../types/mail-service-detector.types';
import { MailAccountItem } from '../types/mail.types';
import { MailAccountRow } from './MailAccountRow';

interface MailAccountListProps {
  accounts: MailAccountItem[];
  detectedSummaries?: Map<string, AccountServiceDetectionSummary>;
  isLoading: boolean;
  searchQuery?: string;
  emptyMessage?: string;
  onSelectAccount: (item: MailAccountItem) => void;
  onOpenInbox: (item: MailAccountItem) => void;
  onOpenActivity?: (item: MailAccountItem) => void;
  onOpenNote?: (item: MailAccountItem) => void;
}

export const MailAccountList: React.FC<MailAccountListProps> = ({
  accounts,
  detectedSummaries,
  isLoading,
  searchQuery = '',
  emptyMessage,
  onSelectAccount,
  onOpenInbox,
  onOpenActivity,
  onOpenNote,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageSize = useViewportPageSize({
    containerRef,
    rowHeight: 48,
    mobileRowHeight: 58,
    headerReserve: 36,
    mobileHeaderReserve: 0,
    footerReserve: 40,
    mobileFooterReserve: 62,
    minRows: 4,
    maxRows: 24,
    rowSelector: '[data-table-row]',
  });
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(accounts.length / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const safePage = Math.min(currentPage, totalPages);
  const visibleAccounts = accounts.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  return (
    <div
      ref={containerRef}
      className="relative flex-1 flex flex-col justify-between rounded-lg bg-surface-low border border-default overflow-hidden"
    >
      <div className="flex-1 flex flex-col">
        {/* Table Header — Desktop Only */}
        <div className="hidden sm:grid sm:grid-cols-12 items-center gap-3 border-b border-default bg-surface-lowest px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-fg-secondary">
          <div className="col-span-6 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
            <span>Email Address</span>
          </div>
          <div className="col-span-3 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            <span>Forward To</span>
          </div>
          <div className="col-span-3 flex items-center justify-end gap-1.5 text-right">
            <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />
            <span>Action</span>
          </div>
        </div>

        {/* Mail Rows */}
        {accounts.length === 0 ? (
          <div className="px-4 py-14 text-center text-xs text-fg-muted">
            {isLoading
              ? 'Loading mailboxes...'
              : searchQuery.trim()
                ? `No email addresses matching "${searchQuery.trim()}".`
                : emptyMessage || 'No email addresses yet. Click "New Email" to create one.'}
          </div>
        ) : (
          <div className="divide-y divide-default">
            {visibleAccounts.map((item, index) => (
              <MailAccountRow
                key={`${item.id}_p${safePage}_${index}`}
                item={item}
                summary={detectedSummaries?.get(item.id)}
                onSelect={onSelectAccount}
                onOpenInbox={onOpenInbox}
                onOpenActivity={onOpenActivity}
                onOpenNote={onOpenNote}
              />
            ))}
          </div>
        )}
      </div>

      {accounts.length > 0 && (
        <PaginationBar
          currentPage={safePage}
          totalItems={accounts.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemLabel="addresses"
        />
      )}
    </div>
  );
};
