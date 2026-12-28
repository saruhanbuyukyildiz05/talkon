"use client";

import React, { useEffect, useState } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  StartAudio,
  useLocalParticipant,
  useSpeakingParticipants,
  useParticipants,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent, Track, type RemoteParticipant } from "livekit-client";
import { Mic, Volume2, Wifi } from "lucide-react";

export interface LiveKitParticipantInfo {
  identity: string;
  displayName: string;
  hasMicrophone: boolean;
  isOnStage: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
}

interface LiveKitAudioSessionProps {
  roomId: string;
  username: string;
  isOnStage: boolean;
  isMuted: boolean;
  onActiveSpeakersChange?: (speakingUsernames: string[]) => void;
  onParticipantsChange?: (
    roomId: string,
    participants: LiveKitParticipantInfo[] | null
  ) => void;
}

// Internal component inside LiveKitRoom to manage tracks and speaking states
function AudioTrackController({
  isOnStage,
  isMuted,
  onActiveSpeakersChange,
  onParticipantsChange,
  roomId,
}: {
  isOnStage: boolean;
  isMuted: boolean;
  roomId: string;
  onActiveSpeakersChange?: (speakingUsernames: string[]) => void;
  onParticipantsChange?: (
    roomId: string,
    participants: LiveKitParticipantInfo[] | null
  ) => void;
}) {
  const { localParticipant } = useLocalParticipant();
  const speakingParticipants = useSpeakingParticipants();
  const participants = useParticipants();
  const room = useRoomContext();
  const [stageStates, setStageStates] = useState<Record<string, boolean>>({});
  const [micError, setMicError] = useState<string | null>(null);

  // Publish stage state separately from microphone tracks. Send it again to new arrivals.
  useEffect(() => {
    if (!localParticipant) return;
    const publish = () => {
      const data = new TextEncoder().encode(isOnStage ? "speaker" : "listener");
      localParticipant.publishData(data, { reliable: true, topic: "talkon-stage" }).catch(console.error);
    };
    const receive = (data: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic !== "talkon-stage" || !participant) return;
      const value = new TextDecoder().decode(data);
      if (value !== "speaker" && value !== "listener") return;
      setStageStates((prev) => ({ ...prev, [participant.identity]: value === "speaker" }));
    };
    const disconnect = (participant: RemoteParticipant) => {
      setStageStates((prev) => {
        const next = { ...prev };
        delete next[participant.identity];
        return next;
      });
    };
    room.on(RoomEvent.DataReceived, receive);
    room.on(RoomEvent.Connected, publish);
    room.on(RoomEvent.ParticipantConnected, publish);
    room.on(RoomEvent.ParticipantDisconnected, disconnect);
    publish();
    return () => {
      room.off(RoomEvent.DataReceived, receive);
      room.off(RoomEvent.Connected, publish);
      room.off(RoomEvent.ParticipantConnected, publish);
      room.off(RoomEvent.ParticipantDisconnected, disconnect);
    };
  }, [localParticipant, isOnStage, room]);

  // Control local microphone track based on isOnStage & isMuted
  useEffect(() => {
    if (!localParticipant) return;
    const updateMicrophone = () => {
      if (room.state !== ConnectionState.Connected) return;
      localParticipant.setMicrophoneEnabled(isOnStage && !isMuted).then(() => setMicError(null))
        .catch(() => setMicError("Mikrofon açılamadı. Tarayıcıda mikrofon iznini ve cihazı kontrol edin."));
    };
    room.on(RoomEvent.Connected, updateMicrophone);
    room.on(RoomEvent.Reconnected, updateMicrophone);
    updateMicrophone();
    return () => {
      room.off(RoomEvent.Connected, updateMicrophone);
      room.off(RoomEvent.Reconnected, updateMicrophone);
    };
  }, [localParticipant, isOnStage, isMuted, room]);

  // Report active speakers up to the parent stage
  useEffect(() => {
    if (!onActiveSpeakersChange) return;
    const speakerIds = speakingParticipants.map((p) => p.name || p.identity);
    onActiveSpeakersChange(speakerIds);
  }, [speakingParticipants, onActiveSpeakersChange]);

  useEffect(() => {
    if (!onParticipantsChange) return;
    onParticipantsChange(
      roomId,
      participants.map((participant) => {
        const microphone = participant.getTrackPublication(Track.Source.Microphone);
        return {
          identity: participant.identity,
          displayName: participant.name || participant.identity,
          hasMicrophone: Boolean(microphone),
          isOnStage: participant.identity === localParticipant.identity
            ? isOnStage : stageStates[participant.identity] === true,
          isMuted: microphone?.isMuted ?? true,
          isSpeaking: speakingParticipants.some(
            (speakingParticipant) => speakingParticipant.identity === participant.identity
          ),
        };
      })
    );
  }, [onParticipantsChange, participants, roomId, speakingParticipants, localParticipant, isOnStage, stageStates]);

  return <>
    <RoomAudioRenderer />
    <StartAudio label="Sesi aç" className="rounded-lg bg-purple-600 px-3 py-1 text-white" />
    {micError && <span role="alert" className="text-xs text-rose-300">{micError}</span>}
  </>;
}

export const LiveKitAudioSession: React.FC<LiveKitAudioSessionProps> = ({
  roomId,
  username,
  isOnStage,
  isMuted,
  onActiveSpeakersChange,
  onParticipantsChange,
}) => {
  const [token, setToken] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [tokenContext, setTokenContext] = useState<string | null>(null);
  const context = `${roomId}:${username}:${participantId}:${isOnStage}`;

  useEffect(() => {
    setParticipantId(crypto.randomUUID());
  }, []);

  useEffect(() => {
    if (!participantId) return;
    const currentParticipantId = participantId;
    let isCancelled = false;

    async function fetchToken() {
      onParticipantsChange?.(roomId, null);
      try {
        const res = await fetch(
          `/api/livekit-token?room=${encodeURIComponent(roomId)}&username=${encodeURIComponent(
            username
          )}&participantId=${encodeURIComponent(currentParticipantId)}&canPublish=${isOnStage}`
        );
        const data = await res.json();

        if (isCancelled) return;

        if (data.isConfigured && data.token && data.url) {
          setToken(data.token);
          setTokenContext(context);
          setLivekitUrl(data.url);
          setIsConfigured(true);
        } else {
          setIsConfigured(false);
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn("Could not fetch LiveKit token:", err);
          setIsConfigured(false);
        }
      }
    }

    fetchToken();

    return () => {
      isCancelled = true;
    };
  }, [roomId, username, participantId, isOnStage, onParticipantsChange, context]);

  if (isConfigured === null) {
    return null;
  }

  if (isConfigured && tokenContext !== context) return <span className="text-xs text-neutral-400">Ses bağlantısı yenileniyor…</span>;

  if (!isConfigured || !token || !livekitUrl) {
    return (
      <div className="flex items-center justify-between text-[11px] px-3 py-1.5 bg-neutral-900/60 border border-neutral-800 rounded-xl text-neutral-400">
        <span className="flex items-center gap-1.5">
          <Wifi className="w-3.5 h-3.5 text-amber-400" />
          <span>Ses Altyapısı: Simülasyon Modu</span>
        </span>
        <span className="text-[10px] text-neutral-500">
          LiveKit anahtarları eklendiğinde tam WebRTC devreye girer
        </span>
      </div>
    );
  }

  return (
    <LiveKitRoom
      key={tokenContext}
      token={token}
      serverUrl={livekitUrl}
      connect={true}
      audio={false}
      video={false}
      className="flex items-center justify-between text-[11px] px-3 py-1.5 bg-emerald-950/30 border border-emerald-900/50 rounded-xl text-emerald-300"
    >
      <div className="flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
        <span className="font-semibold text-emerald-200">LiveKit Canlı WebRTC Bağlı</span>
      </div>

      <div className="flex items-center gap-2 text-[10px] text-emerald-400">
        <Volume2 className="w-3.5 h-3.5 animate-pulse" />
        <span>HD Canlı Ses Aktif</span>
      </div>

      <AudioTrackController
        roomId={roomId}
        isOnStage={isOnStage}
        isMuted={isMuted}
        onActiveSpeakersChange={onActiveSpeakersChange}
        onParticipantsChange={onParticipantsChange}
      />
    </LiveKitRoom>
  );
};
