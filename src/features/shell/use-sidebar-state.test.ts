import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useSidebarState } from './use-sidebar-state';

describe('useSidebarState', () => {
  test('defaults to expanded', () => {
    expect(renderHook(() => useSidebarState()).result.current.collapsed).toBe(false);
  });

  test('toggle persists under the documented key', () => {
    const { result } = renderHook(() => useSidebarState());
    act(() => {
      result.current.toggle();
    });
    expect(result.current.collapsed).toBe(true);
    expect(localStorage.getItem('gf.sidebar.collapsed')).toBe('true');
    act(() => {
      result.current.toggle();
    });
    expect(localStorage.getItem('gf.sidebar.collapsed')).toBe('false');
  });

  test.each(['maybe', '1', '{"a":1}', ''])('corrupt value %j reads as expanded', (value) => {
    localStorage.setItem('gf.sidebar.collapsed', value);
    expect(renderHook(() => useSidebarState()).result.current.collapsed).toBe(false);
  });

  test('reads a stored collapsed state', () => {
    localStorage.setItem('gf.sidebar.collapsed', 'true');
    expect(renderHook(() => useSidebarState()).result.current.collapsed).toBe(true);
  });
});
