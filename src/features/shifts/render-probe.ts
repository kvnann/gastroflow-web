/** Lets a test count how often each grid cell renders; unset in the app. */
export const renderProbe: { onCell: ((cellKey: string) => void) | undefined } = {
  onCell: undefined,
};
