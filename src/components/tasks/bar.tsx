import { createContext, useContext } from "react";

export interface Back {
  to: string;
  onPress: () => void;
}

interface Chrome {
  back?: Back | undefined;
}

export const PageChrome = createContext<Chrome>({});
export const useChrome = () => useContext(PageChrome);

export interface Call {
  about: string;
  onPress: () => void;
}
