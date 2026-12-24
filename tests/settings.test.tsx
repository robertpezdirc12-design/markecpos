import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsView } from '../src/components/SettingsView';
import { makeOperator, makeSettings } from './fixtures';

describe('SettingsView – ime lokala', () => {
  it('zavrne prazno ime lokala in ne shrani sprememb', async () => {
    const user = userEvent.setup();
    const onSaveSettings = vi.fn();
    const onShowToast = vi.fn();

    render(
      <SettingsView
        settings={makeSettings()}
        operators={[makeOperator()]}
        orders={[]}
        authEmail={null}
        storageBytesUsed={0}
        onSaveSettings={onSaveSettings}
        onSaveOperators={vi.fn()}
        onSyncFiscalQueue={vi.fn(async () => ({ synced: 0, failed: 0 }))}
        onExportCSV={vi.fn()}
        onResetDemoData={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    const nameInput = screen.getByPlaceholderText('Vnesite ime lokala');
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: /shrani spremembe/i }));

    expect(onShowToast).toHaveBeenCalledWith('Vnesite ime lokala.', 'error');
    expect(onSaveSettings).not.toHaveBeenCalled();
  });
});