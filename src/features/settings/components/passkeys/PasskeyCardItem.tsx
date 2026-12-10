import React, { useState } from 'react';
import {
  AppleLogo,
  Desktop,
  DeviceMobile,
  Key,
  WindowsLogo,
} from '@phosphor-icons/react';
import { parseDevicePlatform } from '../../utils/device-detection.utils';
import { RenamePasskeyModal } from './RenamePasskeyModal';
import { RevokePasskeyModal } from './RevokePasskeyModal';
import type { PasskeyItem } from '../../types/passkey.types';

interface PasskeyCardItemProps {
  passkey: PasskeyItem;
  onRename: (id: string, newName: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const PasskeyCardItem: React.FC<PasskeyCardItemProps> = ({
  passkey,
  onRename,
  onDelete,
}) => {
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isRevokeOpen, setIsRevokeOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { platform, label } = parseDevicePlatform(passkey.userAgent, passkey.deviceType);

  const renderPlatformIcon = () => {
    switch (platform) {
      case 'apple':
        return <AppleLogo size={16} weight="fill" className="text-fg-primary" />;
      case 'windows':
        return <WindowsLogo size={16} weight="fill" className="text-secondary" />;
      case 'android':
      case 'mobile':
        return <DeviceMobile size={16} weight="duotone" className="text-primary" />;
      case 'key':
        return <Key size={16} weight="duotone" className="text-tertiary" />;
      default:
        return <Desktop size={16} weight="duotone" className="text-fg-secondary" />;
    }
  };

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await onDelete(passkey.id);
      setIsRevokeOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const usedText = passkey.lastUsedAt
    ? `used ${new Date(passkey.lastUsedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })}`
    : `added ${new Date(passkey.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })}`;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 px-3 rounded-md bg-surface-lowest border border-subtle">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-container border border-default">
          {renderPlatformIcon()}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-fg-primary truncate">
            {passkey.name}
          </div>
          <div className="font-mono text-xs text-fg-muted truncate">
            {label} · {usedText}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
        <button
          type="button"
          onClick={() => setIsRenameOpen(true)}
          className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs font-medium text-fg-primary transition-colors cursor-pointer"
        >
          Rename
        </button>
        <button
          type="button"
          onClick={() => setIsRevokeOpen(true)}
          className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:border-error/40 hover:bg-error-container/40 text-xs font-medium text-fg-secondary hover:text-error transition-colors cursor-pointer"
        >
          Revoke
        </button>
      </div>

      <RenamePasskeyModal
        isOpen={isRenameOpen}
        currentName={passkey.name}
        onClose={() => setIsRenameOpen(false)}
        onConfirm={(newName) => onRename(passkey.id, newName)}
      />

      <RevokePasskeyModal
        isOpen={isRevokeOpen}
        onClose={() => setIsRevokeOpen(false)}
        onConfirm={handleDelete}
        passkeyName={passkey.name}
        deviceLabel={label}
        isDeleting={isDeleting}
      />
    </div>
  );
};
