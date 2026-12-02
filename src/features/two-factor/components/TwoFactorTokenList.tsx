import React, { useEffect, useRef, useState } from 'react';
import { PaginationBar } from '../../../shared/components/pagination';
import { useViewportPageSize } from '../../../shared/hooks';
import { TwoFactorTokenItem } from '../types/two-factor.types';
import { TwoFactorTokenRow } from './TwoFactorTokenRow';

interface TwoFactorTokenListProps {
  tokens: TwoFactorTokenItem[];
  nowMs: number;
  isLoading: boolean;
  onSelectToken: (item: TwoFactorTokenItem) => void;
}

export const TwoFactorTokenList: React.FC<TwoFactorTokenListProps> = ({
  tokens,
  nowMs,
  isLoading,
  onSelectToken,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageSize = useViewportPageSize({
    containerRef,
    rowHeight: 50,
    mobileRowHeight: 68,
    headerReserve: 36,
    footerReserve: 40,
    minRows: 4,
    maxRows: 24,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(tokens.length / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const safePage = Math.min(currentPage, totalPages);
  const visibleTokens = tokens.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  return (
    <div
      ref={containerRef}
      className="relative flex-1 flex flex-col justify-between rounded-lg bg-surface-low border border-default overflow-hidden"
    >
      <div className="flex-1 flex flex-col">
        {/* Table Header */}
        <div className="hidden sm:grid sm:grid-cols-12 items-center gap-3 border-b border-default bg-surface-lowest px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-fg-secondary">
          <div className="col-span-6 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
            <span>Service | Account</span>
          </div>
          <div className="col-span-4 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            <span>Live 2FA Code</span>
          </div>
          <div className="col-span-2 flex items-center justify-end gap-1.5 text-right">
            <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />
            <span>Action</span>
          </div>
        </div>

        {/* Token Rows */}
        {tokens.length === 0 ? (
          <div className="px-4 py-14 text-center text-xs text-fg-muted">
            {isLoading
              ? 'Loading 2FA authenticators...'
              : 'No 2FA authenticators yet. Click "New 2FA" to add one.'}
          </div>
        ) : (
          <div className="divide-y divide-default">
            {visibleTokens.map((item) => (
              <TwoFactorTokenRow
                key={item.id}
                item={item}
                nowMs={nowMs}
                onSelect={onSelectToken}
              />
            ))}
          </div>
        )}
      </div>

      {tokens.length > 0 && (
        <PaginationBar
          currentPage={safePage}
          totalItems={tokens.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemLabel="authenticators"
        />
      )}
    </div>
  );
};
