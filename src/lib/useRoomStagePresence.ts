"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type StagePresence = { handle: string; onStage: boolean };

export function useRoomStagePresence(roomId: string | null, handle: string, onStage: boolean) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const latest = useRef<StagePresence>({ handle, onStage });
  const [members, setMembers] = useState<Record<string, boolean>>({});

  useEffect(() => {
    latest.current = { handle, onStage };
    const channel = channelRef.current;
    if (channel?.state === "joined") void channel.track(latest.current);
  }, [handle, onStage]);

  useEffect(() => {
    if (!supabase || !roomId) {
      setMembers({});
      return;
    }
    const client = supabase;
    const channel = client.channel(`room-stage-${roomId}`, {
      config: { presence: { key: crypto.randomUUID() } },
    });
    channelRef.current = channel;
    channel.on("presence", { event: "sync" }, () => {
      const next: Record<string, boolean> = {};
      for (const entries of Object.values(channel.presenceState<StagePresence>())) {
        for (const entry of entries) {
          if (typeof entry.handle === "string") next[entry.handle] = Boolean(entry.onStage);
        }
      }
      setMembers(next);
    }).subscribe((status) => {
      if (status === "SUBSCRIBED") void channel.track(latest.current);
    });
    return () => {
      if (channelRef.current === channel) channelRef.current = null;
      void client.removeChannel(channel);
      setMembers({});
    };
  }, [roomId]);

  return members;
}
