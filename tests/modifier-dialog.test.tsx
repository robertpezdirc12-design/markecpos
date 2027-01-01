import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModifierDialog } from '../src/components/ModifierDialog';
import { makeMenuItem } from './fixtures';

describe('ModifierDialog – hitre opombe in tipkovnica', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('ob kliku na + Shrani takoj prikaže novo hitro opombo in zazna ujemanje brez šumnikov', async () => {
    const user = userEvent.setup();

    render(
      <ModifierDialog
        isOpen
        item={makeMenuItem({ name: 'Čevapčiči v lepinji' })}
        modifierGroups={[]}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/omaka posebej/i);
    await user.type(input, 'Brez pekočega');
    await user.click(screen.getByRole('button', { name: /\+ shrani/i }));

    // Nova opomba se mora takoj pojaviti kot gumb
    expect(screen.getByRole('button', { name: 'Brez pekočega' })).toBeInTheDocument();

    // Ujemanje brez šumnikov skrije gumb + Shrani
    await user.clear(input);
    await user.type(input, 'brez pekoca');
    expect(screen.getByRole('button', { name: /\+ shrani/i })).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'brez pekocega');
    expect(screen.queryByRole('button', { name: /\+ shrani/i })).not.toBeInTheDocument();
  });

  it('zapre pogovorno okno ob pritisku tipke Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <ModifierDialog
        isOpen
        item={makeMenuItem()}
        modifierGroups={[]}
        onClose={onClose}
        onConfirm={vi.fn()}
      />
    );

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
