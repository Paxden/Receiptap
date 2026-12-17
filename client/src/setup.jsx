import { createContext, useContext } from 'react';

// Lets any page ask the app to open the company setup screen.
export const SetupContext = createContext({ openSetup: () => {} });
export const useSetup = () => useContext(SetupContext);
