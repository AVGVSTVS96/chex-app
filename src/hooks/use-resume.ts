import { useIsFocused } from "expo-router";
import { useEffect } from "react";
import { Settings } from "react-native";

export const useRemember = (path: string | undefined) => {
  const focused = useIsFocused();

  useEffect(() => {
    if (focused && path !== undefined && Settings.get("ChexLocation") !== path) {
      Settings.set({ ChexLocation: path });
    }
  }, [focused, path]);
};
