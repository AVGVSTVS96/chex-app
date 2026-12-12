import { useEffect, useState } from "react";

export const useNow = (ticking: boolean, until = Infinity) => {
  const [now, setNow] = useState(() => new Date());
  const running = ticking && now.getTime() < until;
  useEffect(() => {
    if (!running) {
      return;
    }

    setNow(new Date());

    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [running]);

  return now;
};
