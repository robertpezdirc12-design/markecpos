import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EInvoiceSettingsSection } from '../src/components/office/EInvoiceSettingsSection';
import { makeSettings } from './fixtures';

describe('EInvoiceSettingsSection – nezavezanec za DDV', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('ne označi praznega ID za DDV kot obvezne napake, kadar podjetje ni DDV zavezanec', async () => {
    const user = userEvent.setup();

    render(
      <EInvoiceSettingsSection
        settings={makeSettings({ receiptTaxId: '' })}
        onShowToast={vi.fn()}
      />
    );

    const vatCheckbox = screen.getByRole('checkbox', { name: /ddv zavezanec/i });
    if ((vatCheckbox as HTMLInputElement).checked) {
      await user.click(vatCheckbox);
    }

    expect(screen.queryByText(/prazno polje ni veljavno/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Ni obvezno za nezavezance za DDV/i)).toBeInTheDocument();
  });
});
