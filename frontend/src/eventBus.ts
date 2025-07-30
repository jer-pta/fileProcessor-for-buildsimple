import { useEffect } from "react";

export type EventHandler<T> = (t: T) => void;
const listeners = new Map<string, EventHandler<any>[]>();
function subscribe<T>(
  event: string,
  callback: EventHandler<T> 
) {
  if (!listeners.has(event)) {
    listeners.set(event, []);
  }
  listeners.get(event)!.push(callback);
  return () => {
    listeners.set(
      event,
      listeners.get(event)!.filter((cb) => cb !== callback)
    );
  };
}

export function broadcast<T>(event: string, data?: T) {
  if (listeners.has(event)) {
    listeners.get(event)!.forEach((callback) => callback(data));
  }
}

export function useEvent<T>(eventName: string, handler: EventHandler<T>) {
  useEffect(() => {
    const unsubscribe = subscribe(eventName, handler);
    return () => unsubscribe();
  }, [eventName, handler]);
}

