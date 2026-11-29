import type { RestNotifier } from '@/services/rest-notifier/types';

export interface FakeRestNotifier extends RestNotifier {
  /** `prepare`, `schedule <endsAt>` e `cancel`, em ordem. */
  calls: string[];
  /** Último `endsAt` agendado e ainda não cancelado. */
  scheduled: string | null;
}

export function createFakeRestNotifier(): FakeRestNotifier {
  const fake: FakeRestNotifier = {
    calls: [],
    scheduled: null,
    prepare() {
      fake.calls.push('prepare');
    },
    async schedule(endsAt) {
      fake.calls.push(`schedule ${endsAt}`);
      fake.scheduled = endsAt;
    },
    async cancel() {
      fake.calls.push('cancel');
      fake.scheduled = null;
    },
  };
  return fake;
}
