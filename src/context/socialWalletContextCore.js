import { createContext, useContext } from 'react';

export const SocialWalletContext = createContext(null);

export const useSocialWallet = () => useContext(SocialWalletContext);
