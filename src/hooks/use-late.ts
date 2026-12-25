import { useEffect, useState } from "react";

const SOON = 400;

// WHY: a chat kept on the device opens within a frame or two. A spinner before that only flickers.
export const useLate = (waiting: boolean) => {
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (!waiting) {
      return;
    }

    const timer = setTimeout(() => {
      setLate(true);
    }, SOON);

    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [waiting]);

  return waiting && late;
};
