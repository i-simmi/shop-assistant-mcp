import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library does not clean up between tests by itself.
afterEach(() => {
  cleanup();
});
