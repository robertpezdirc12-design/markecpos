import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InternalActModal } from '../src/components/office/InternalActModal';
import { makeSettings } from './fixtures';

describe('ZDavPR VKR compliance copy', () => {
  it('InternalActModal cites Article 10 (2 business days) for breakdown VKR and Article 11 (10th of next month) for permanent VKR', () => {
    render(
      <InternalActModal
        isOpen={true}
        onClose={vi.fn()}
        settings={makeSettings({ vkrSerialNumber: 'VKR-2026-0001' })}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('2 delovnih dneh');
    expect(dialog.textContent).toContain('10. čl. ZDavPR');
    expect(dialog.textContent).toContain('10. dne v mesecu, ki sledi mesecu izdaje');
    expect(dialog.textContent).toContain('11. čl. ZDavPR');
    expect(dialog.textContent).not.toContain('10 delovnih dneh');
  });
});
