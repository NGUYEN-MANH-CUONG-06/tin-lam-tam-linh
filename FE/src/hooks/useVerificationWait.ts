import { useEffect, useState } from "react";

export function useVerificationWait() {
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const left = secondsUntil(deadline, Date.now());
      setRemaining(left);
      if (!left) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  function startWait() {
    setDeadline(Date.now() + 60000);
    setRemaining(60);
  }
  function resetWait() {
    setDeadline(0);
    setRemaining(0);
  }
  return { remaining, startWait, resetWait };
}

export function secondsUntil(deadline: number, now: number) {
  return Math.min(60, Math.max(0, Math.ceil((deadline - now) / 1000)));
}
