import { describe, expect, it } from 'vitest';
import * as core from './index';

describe('smoke', () => {
  it('loads the package entry point', () => {
    expect(core).toBeDefined();
  });
});
