// CI runners are several times slower than dev machines; every project must opt in because projects do not inherit root test options.
export const timeouts = { testTimeout: 30000, hookTimeout: 30000 };
