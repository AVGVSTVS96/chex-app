import type { TextInputRef } from "@expo/ui";
import { createContext, useContext, useEffect, useRef } from "react";

export const Showing = createContext(true);

export const useField = () => {
  const field = useRef<TextInputRef>(null);
  const showing = useContext(Showing);
  useEffect(() => {
    if (!showing) {
      field.current?.blur();
    }
  }, [showing]);

  return field;
};
