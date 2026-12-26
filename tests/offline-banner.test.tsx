import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { OfflineBanner } from '../src/components/OfflineBanner';
import {
  noteCloudWriteStarted,
  resetSyncMonitorForTests,
} from '../src/lib/syncMonitor';

function goOffline() {
  window.dispatchEvent(new Event('offline'));
}

function goOnline() {
  window.dispatchEvent(new Event('online'));
}

describe('OfflineBanner – stanja pasice', () => {
  beforeEach(() => {
    goOnline();
    resetSyncMonitorForTests();
  });

  it('online in brez vrste: ne prikaže se nič', () => {
    const { container } = render(<OfflineBanner />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offline: pasica o localnem delovanju in števcu vrste', () => {
    noteCloudWriteStarted();
    noteCloudWriteStarted();
    goOffline();

    render(<OfflineBanner />);

    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Brez povezave — delaš na lokalnih podatkih');
    expect(banner).toHaveTextContent('V vrsti: 2 spremembi');
    expect(banner).toHaveTextContent('Samodejna sinhronizacija ob vrnitvi povezave.');
  });

  it('offline brez vrste: pasica brez števca', () => {
    goOffline();

    render(<OfflineBanner />);

    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Brez povezave — delaš na lokalnih podatkih');
    expect(banner).not.toHaveTextContent('V vrsti:');
  });

  it('ponovno povezano: pasica o sinhronizaciji v toku', () => {
    noteCloudWriteStarted();
    noteCloudWriteStarted();
    noteCloudWriteStarted();
    goOffline();
    goOnline();

    render(<OfflineBanner />);

    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Ponovno povezano — sinhroniziram 3 spremembe.');
  });

  it('prehod povezave med živim prikazom osveži pasico', () => {
    const { container } = render(<OfflineBanner />);
    expect(container).toBeEmptyDOMElement();

    act(() => {
      goOffline();
    });

    expect(screen.getByRole('status')).toHaveTextContent('Brez povezave');

    act(() => {
      goOnline();
    });

    expect(container).toBeEmptyDOMElement();
  });
});
