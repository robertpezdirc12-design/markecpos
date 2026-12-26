import { beforeEach, describe, expect, it } from 'vitest';
import {
  getSyncSnapshot,
  markServerSynced,
  noteCloudWriteFailed,
  noteCloudWriteStarted,
  resetSyncMonitorForTests,
  subscribeSync,
} from '../src/lib/syncMonitor';

function goOffline() {
  window.dispatchEvent(new Event('offline'));
}

function goOnline() {
  window.dispatchEvent(new Event('online'));
}

describe('syncMonitor – vrsta nepotrjenih zapisov', () => {
  beforeEach(() => {
    resetSyncMonitorForTests();
    goOnline();
    resetSyncMonitorForTests();
  });

  it('ob zagonu je povezava zgrajena in vrsta prazna', () => {
    expect(getSyncSnapshot()).toEqual({ online: true, pendingWrites: 0 });
  });

  it('števec raste z vsakim zapisom in ga potrditev strežnika počisti', () => {
    noteCloudWriteStarted();
    noteCloudWriteStarted();
    expect(getSyncSnapshot().pendingWrites).toBe(2);

    markServerSynced();
    expect(getSyncSnapshot().pendingWrites).toBe(0);
  });

  it('odpovedan zapis izpade iz vrste', () => {
    noteCloudWriteStarted();
    noteCloudWriteStarted();
    noteCloudWriteFailed();
    expect(getSyncSnapshot().pendingWrites).toBe(1);
  });

  it('offline potrditev NE počisti vrste – zapisi čakajo na povezavo', () => {
    noteCloudWriteStarted();
    goOffline();
    expect(getSyncSnapshot().online).toBe(false);

    markServerSynced();
    expect(getSyncSnapshot().pendingWrites).toBe(1);

    goOnline();
    expect(getSyncSnapshot().online).toBe(true);
    markServerSynced();
    expect(getSyncSnapshot().pendingWrites).toBe(0);
  });

  it('naročniki so obveščeni o vsaki spremembi stanja', () => {
    const seen: Array<ReturnType<typeof getSyncSnapshot>> = [];
    const unsubscribe = subscribeSync(() => seen.push(getSyncSnapshot()));

    noteCloudWriteStarted();
    goOffline();

    expect(seen).toEqual([
      { online: true, pendingWrites: 1 },
      { online: false, pendingWrites: 1 },
    ]);

    unsubscribe();
  });

  it('odjava naročnika ustavi obveščanje', () => {
    const seen: number[] = [];
    const unsubscribe = subscribeSync(() => seen.push(getSyncSnapshot().pendingWrites));

    unsubscribe();
    noteCloudWriteStarted();
    expect(seen).toEqual([]);
  });
});
