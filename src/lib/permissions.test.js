import { describe, expect, it } from 'vitest';
import { isReviewer } from './permissions';

describe('permissions', () => {
  it('recognizes a reviewer role', () => {
    expect(isReviewer(['ROLE_REVIEWER'])).toBe(true);
    expect(isReviewer(['ROLE_RECEPTIONIST'])).toBe(false);
    expect(isReviewer([])).toBe(false);
  });

  it('is not fooled by a role appearing as a substring of another', () => {
    expect(isReviewer(['ROLE_REVIEWER_COORDINATOR'])).toBe(false);
  });
});
