import type { LogoProvider } from '@comptes/core';
import { createContext, useContext } from 'react';

export const LogoProviderContext = createContext<LogoProvider>('google');
export const useLogoProvider = () => useContext(LogoProviderContext);
