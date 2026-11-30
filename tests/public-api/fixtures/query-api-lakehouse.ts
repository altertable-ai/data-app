import {
  getDataAppTransport,
  installLocalQueryLakehouse,
} from '@altertable/data-app/client';

// Standalone, this stands in for a lakehouse that accepts the whole query input.
if (!getDataAppTransport())
  installLocalQueryLakehouse(window, {
    async queryAllById(queryId, { signal, ...input }) {
      const response = await fetch('/api/query', {
        method: 'POST',
        body: JSON.stringify({ queryId, ...input }),
        signal,
      });
      if (!response.ok) throw new Error('Query failed.');
      return response.json();
    },
  });
